-- T3 (odd/tasks/copiloto.md, S1-S3, S4 scope) — the copiloto's church-wide
-- reads, migration 20261208410000_copiloto_resumenes.sql: gdv_iglesia_salud,
-- dream_team_iglesia_resumen, ninos_iglesia_serie, estudiantes_iglesia_serie,
-- talleres_iglesia_resumen, soporte_resumen, uno_a_uno_iglesia_resumen.
--
-- Covers:
--   a. Audience: admin and pastor get every one ('iglesia'); the director
--      general only Grupos de Vida ('director_general') and 1 a 1 ('cadena');
--      the Dream Team director Dream Team, Niños, Estudiantes, Talleres
--      ('dream_team') and 1 a 1 ('cadena'); a plain member, a GdV leader and a
--      call without session get sin_autoridad (42501) from all seven.
--   b. Admin totals: on top of the staging data, each fixture row adds exactly
--      what the rule says (numbers taken before and after the fixture); the
--      pastor reads the same as the admin; Dream Team and 1 a 1 are the
--      existing reads unchanged (dream_team_pendientes_resumen,
--      dream_team_cobertura_urgentes, uno_a_uno_supervision_lideres).
--   c. Director general limited to his segment (gdv_dg_grupos_visibles):
--      sanos / requieren atención / en riesgo of the last complete week,
--      weekly trend, p_segmento and p_semanas; his 1 a 1 chain only.
--   d. Dream Team director limited to his subtree (X1): the other direction
--      (Y1) never counts in Dream Team, Niños, Estudiantes or Talleres.
--   e. Counts only: exact key sets; no person's name or id in any payload.
--   f. Catalog: definer, stable, empty search_path, one signature; EXECUTE for
--      authenticated only (the helper for nobody); anon gets 42501.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id
-- (pg_temp ids are computed before the role changes); state is written as the
-- connection role. Before the migration every case fails (42883, RED) but a6,
-- a check of the fixture itself.
--
-- Dates: H = talleres_hoy() (H - 7 is in the last complete week); F =
-- ninos_hoy(); D0 = the last Sunday up to F.
--
-- People (usuario n = auth n for 1-9, «ZZ CpP»):
--   1 ADMIN · 2 PASTOR · 3 DG (director-general, segment S1) · 4 DTD (Dream
--   Team director: dream_team.direct on X1, servicio director in X1) ·
--   5 MIEMBRO of G1 · 6 L1 Líder of G1 · 7 L2 Líder of G2 · 8 DE director de
--   etapa of S1 (G1, G2) · 9 V líder in X6 · 10 W voluntario in X6 (no
--   cédula, no account) · 11 O voluntario in Y2 · 12 Q postulado in X6 (empty
--   ficha) · 13-16 GdV members · 21-24 children K1-K4 · 31-34 students E1-E4 ·
--   41-49 talleres participants P1-P9.
-- Tree: X1 Experiencia → X2 Niños (salón S1), X3 Transit → X4 Grupos de
--   Chicas (GE1), X5 Talleres (taller TA), X6 Producción (turno TD, min 5).
--   Y1 Conexión → Y2 Niños 2 (salón S2), Y3 Inside Out → Y4 Grupos de Chicas
--   (GE2), Y5 Talleres 2 (taller TB).
-- Grupos de Vida: G1 (S1) H-7 3/4 presentes · G2 (S1) H-7 1/3 · G3 (S2) no
--   report · G4 (S1, inactive) H-7 1/1 · G5 (S1) no report. 1 a 1: L1 → MIEMBRO
--   realizado two days ago.
-- Niños (salón, turno, fecha): K1 S1 TN1 D0, K2 S1 TN1 D0, K1 S1 TN2 D0,
--   K3 S1 TN1 D0-7, K1 S1 TN1 D0-14, K4 S1 TN1 D0-3 (not a Sunday), K4 S2 TN1 D0.
-- Estudiantes presente marks: GE1 D0 TE1 E1, E2 (E3 ausente); GE1 D0 TE2 E1,
--   E3; GE1 D0-7 TE1 E2; GE1 D0-1 TE1 E1 (not a Sunday); GE2 D0 TE1 E4.
-- Talleres: EA1 (TA, abierta), EA2 (TA, en curso), EB1 (TB, abierta).
--   Inscripciones: EA2 aprobado in TGA ×2, retirado in TGA, aprobado in TGC
--   (cancelado), aprobado sin grupo; EA1 pendiente, aprobado sin grupo; EB1
--   pendiente, aprobado in TGB. Certificados: EA2 this month, EA2 last month,
--   EA2 this month revoked, EB1 this month.
-- Soporte: received unassigned, in_progress assigned, resolved, closed.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cp_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_cp_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;
CREATE TEMP TABLE t_cp_base (k text PRIMARY KEY, v jsonb) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cp_failures(case_name) VALUES (p_case || ': ' || p_detail);
$$;

CREATE OR REPLACE FUNCTION pg_temp.assert_eq(p_case text, p_sql text, p_expected text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_actual text;
BEGIN
  EXECUTE p_sql INTO v_actual;
  IF v_actual IS DISTINCT FROM p_expected THEN
    PERFORM pg_temp.fail(p_case, 'expected ' || coalesce(p_expected, 'NULL') || ', got ' || coalesce(v_actual, 'NULL'));
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'expected ' || coalesce(p_expected, 'NULL') || ', got error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('c0b10000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'ca' THEN 'a003' WHEN 'eq' THEN 'a004'
                       WHEN 'ro' THEN 'a005' WHEN 'se' THEN 'a006' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'sl' THEN 'a00a' WHEN 'ev' THEN 'a00b' WHEN 'tu' THEN 'a00c'
                       WHEN 'sa' THEN 'a00d' WHEN 'eg' THEN 'a00f' WHEN 'rn' THEN 'a010' WHEN 'ta' THEN 'a011'
                       WHEN 'oc' THEN 'a012' WHEN 'ed' THEN 'a013' WHEN 'co' THEN 'a014' WHEN 'tg' THEN 'a015'
                       WHEN 'in' THEN 'a016' WHEN 'ce' THEN 'a017' WHEN 'tk' THEN 'a018' WHEN 'uo' THEN 'a019' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v::date FROM t_cp_ctx WHERE k = p_k;
$$;

-- What p_sql returns to person p_n (NULL = no session) as authenticated;
-- {"error": SQLSTATE, "msg": SQLERRM} on error. p_sql must not call pg_temp.
CREATE OR REPLACE FUNCTION pg_temp.llamar(p_n int, p_sql text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_res jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', CASE WHEN p_n IS NULL THEN '' ELSE pg_temp.id('au', p_n)::text END, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  EXECUTE p_sql INTO v_res;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN jsonb_build_object('error', SQLSTATE, 'msg', SQLERRM);
END;
$$;

-- The seven RPCs called without arguments by person p_n:
-- 'fn:alcance' or 'fn:SQLSTATE message', comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.audiencia(p_n int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_fn text;
  v_r jsonb;
  v_out text[] := ARRAY[]::text[];
BEGIN
  FOREACH v_fn IN ARRAY ARRAY['gdv_iglesia_salud', 'dream_team_iglesia_resumen', 'ninos_iglesia_serie',
                              'estudiantes_iglesia_serie', 'talleres_iglesia_resumen', 'soporte_resumen',
                              'uno_a_uno_iglesia_resumen'] LOOP
    v_r := pg_temp.llamar(p_n, 'SELECT public.' || v_fn || '()');
    v_out := v_out || (v_fn || ':' || CASE WHEN v_r ? 'error' THEN (v_r ->> 'error') || ' ' || (v_r ->> 'msg')
                                           ELSE coalesce(v_r ->> 'alcance', 'null') END);
  END LOOP;
  RETURN array_to_string(v_out, ',');
END;
$$;

-- 'igual' when the pastor (2) gets exactly the admin's (1) payload of p_fn();
-- the admin's error, or both payloads, otherwise.
CREATE OR REPLACE FUNCTION pg_temp.igual(p_fn text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_admin jsonb := pg_temp.llamar(1, 'SELECT public.' || p_fn || '()');
  v_pastor jsonb := pg_temp.llamar(2, 'SELECT public.' || p_fn || '()');
BEGIN
  RETURN CASE WHEN v_admin ? 'error' THEN v_admin::text
              WHEN v_admin = v_pastor THEN 'igual'
              ELSE v_pastor::text || ' <> ' || v_admin::text END;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.base(p_k text) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT v FROM t_cp_base WHERE k = p_k;
$$;

-- The keys of a jsonb object, sorted and comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(p) k)
              ELSE coalesce(p::text, 'NULL') END;
$$;

-- The distinct key sets of the objects of a jsonb array, '|'-joined.
CREATE OR REPLACE FUNCTION pg_temp.claves_filas(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT string_agg(DISTINCT pg_temp.claves(x), '|') FROM jsonb_array_elements(p) x;
$$;

-- gdv: 'alcance|grupos|sanos|requieren_atencion|en_riesgo'.
CREATE OR REPLACE FUNCTION pg_temp.gdv_tot(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text
              ELSE concat_ws('|', p ->> 'alcance', p -> 'totales' ->> 'grupos', p -> 'totales' ->> 'sanos',
                             p -> 'totales' ->> 'requieren_atencion', p -> 'totales' ->> 'en_riesgo') END;
$$;

-- gdv: 'porcentaje:presentes:grupos_con_reporte' per week, most recent first.
CREATE OR REPLACE FUNCTION pg_temp.gdv_sem(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(coalesce(w ->> 'porcentaje', '-') || ':' || (w ->> 'presentes') || ':' || (w ->> 'grupos_con_reporte'),
                      ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'por_semana') WITH ORDINALITY AS x(w, o)) END;
$$;

-- Niños: 'ninos:checkins' per Sunday, most recent first.
CREATE OR REPLACE FUNCTION pg_temp.ninos(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg((w ->> 'ninos') || ':' || (w ->> 'checkins'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'domingos') WITH ORDINALITY AS x(w, o)) END;
$$;

-- Niños, a minus b per Sunday: 'ninos:checkins'.
CREATE OR REPLACE FUNCTION pg_temp.ninos_delta(a jsonb, b jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN a ? 'error' THEN a::text WHEN b ? 'error' THEN b::text ELSE (
    SELECT string_agg(((x.w ->> 'ninos')::int - (y.w ->> 'ninos')::int) || ':'
                      || ((x.w ->> 'checkins')::int - (y.w ->> 'checkins')::int), ',' ORDER BY x.o)
      FROM jsonb_array_elements(a -> 'domingos') WITH ORDINALITY AS x(w, o)
      JOIN jsonb_array_elements(b -> 'domingos') WITH ORDINALITY AS y(w, o) ON y.o = x.o) END;
$$;

-- The 'fecha' of each Sunday, comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.fechas(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(w ->> 'fecha', ',' ORDER BY o) FROM jsonb_array_elements(p -> 'domingos') WITH ORDINALITY AS x(w, o)) END;
$$;

-- Estudiantes: 'presentes[TURNO:presentes;…]' per Sunday (only the fixture
-- turnos, «ZZ Cp » cut), most recent first.
CREATE OR REPLACE FUNCTION pg_temp.est(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg((w ->> 'presentes') || '['
                      || coalesce((SELECT string_agg(replace(t ->> 'turno', 'ZZ Cp ', '') || ':' || (t ->> 'presentes'), ';' ORDER BY q)
                                     FROM jsonb_array_elements(w -> 'por_turno') WITH ORDINALITY AS z(t, q)
                                    WHERE t ->> 'turno' LIKE 'ZZ Cp %'), '') || ']', ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'domingos') WITH ORDINALITY AS x(w, o)) END;
$$;

-- Estudiantes, a minus b presentes per Sunday.
CREATE OR REPLACE FUNCTION pg_temp.est_delta(a jsonb, b jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN a ? 'error' THEN a::text WHEN b ? 'error' THEN b::text ELSE (
    SELECT string_agg(((x.w ->> 'presentes')::int - (y.w ->> 'presentes')::int)::text, ',' ORDER BY x.o)
      FROM jsonb_array_elements(a -> 'domingos') WITH ORDINALITY AS x(w, o)
      JOIN jsonb_array_elements(b -> 'domingos') WITH ORDINALITY AS y(w, o) ON y.o = x.o) END;
$$;

-- a minus b for the given numeric keys of two objects, '|'-joined.
CREATE OR REPLACE FUNCTION pg_temp.delta(a jsonb, b jsonb, p_claves text[]) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN a ? 'error' THEN a::text WHEN b ? 'error' THEN b::text ELSE (
    SELECT string_agg(((a ->> k)::int - (b ->> k)::int)::text, '|' ORDER BY o)
      FROM unnest(p_claves) WITH ORDINALITY AS u(k, o)) END;
$$;

-- What dream_team_iglesia_resumen must return to person p_n: their
-- dream_team_pendientes_resumen as is, with the given activos and turnos.
CREATE OR REPLACE FUNCTION pg_temp.dt_esperado(p_n int, p_alcance text, p_activos int, p_turnos int)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := pg_temp.llamar(p_n, 'SELECT to_jsonb(r) FROM public.dream_team_pendientes_resumen() r');
BEGIN
  RETURN jsonb_build_object(
    'alcance', p_alcance, 'servidores_activos', p_activos, 'personas', r -> 'personas_total',
    'personas_en_orden', r -> 'personas_en_orden', 'porcentaje_en_orden', r -> 'porcentaje',
    'pendientes', jsonb_build_object(
      'areas_sin_servidores', r -> 'areas_sin_servidores', 'sin_cedula', r -> 'sin_cedula',
      'fecha_nacimiento', r -> 'fecha_nacimiento', 'sin_telefono', r -> 'sin_telefono',
      'genero_estado_civil', r -> 'genero_estado_civil', 'sin_cuenta', r -> 'sin_cuenta',
      'invitaciones_vencidas', r -> 'invitaciones_vencidas', 'por_activar', r -> 'por_activar',
      'sin_turno', r -> 'sin_turno', 'solicitudes', r -> 'solicitudes'),
    'turnos_sin_cubrir', p_turnos);
END;
$$;

-- ── fixture 1: people and roles (as the connection role) ─────────────

INSERT INTO t_cp_ctx (k, v) VALUES
  ('h', public.talleres_hoy()::text),
  ('f', public.ninos_hoy()::text),
  ('d0', (public.ninos_hoy() - extract(dow FROM public.ninos_hoy())::int)::text),
  ('zona', coalesce(nullif(current_setting('app.zona_horaria', true), ''), 'America/Caracas'));

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-cp-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 9) AS n;

-- ficha: c = complete, s = without cédula, v = empty (estado civil No especificado).
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', x.n), CASE WHEN x.n <= 9 THEN pg_temp.id('au', x.n) END, 'ZZ CpP', 'U' || x.n,
       CASE WHEN x.n <= 9 THEN 'zz-cp-' || x.n || '@example.test' END,
       CASE WHEN x.ficha = 'c' THEN '98761' || lpad(x.n::text, 3, '0') END,
       CASE WHEN x.ficha <> 'v' THEN '0414777' || lpad(x.n::text, 4, '0') END,
       CASE WHEN x.ficha = 'v' THEN NULL WHEN x.n BETWEEN 21 AND 24 THEN DATE '2019-05-01' ELSE DATE '1990-05-17' END,
       (CASE WHEN x.ficha = 'v' THEN 'No especificado' ELSE 'Soltero' END)::public.enum_estado_civil,
       'Femenino'::public.enum_genero
  FROM (SELECT n, CASE n WHEN 10 THEN 's' WHEN 12 THEN 'v' ELSE 'c' END AS ficha
          FROM (SELECT generate_series(1, 16) UNION ALL SELECT generate_series(21, 24)
                UNION ALL SELECT generate_series(31, 34) UNION ALL SELECT generate_series(41, 49)) AS s(n)) x;

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'pastor'), (3, 'director-general')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

-- ── baseline: the admin's numbers before the rest of the fixture ─────

INSERT INTO t_cp_base (k, v) VALUES
  ('gdv', pg_temp.llamar(1, 'SELECT public.gdv_iglesia_salud()')),
  ('dt', pg_temp.llamar(1, 'SELECT public.dream_team_iglesia_resumen()')),
  ('ninos', pg_temp.llamar(1, 'SELECT public.ninos_iglesia_serie()')),
  ('est', pg_temp.llamar(1, 'SELECT public.estudiantes_iglesia_serie()')),
  ('tal', pg_temp.llamar(1, 'SELECT public.talleres_iglesia_resumen()')),
  ('sop', pg_temp.llamar(1, 'SELECT public.soporte_resumen()'));

-- ── fixture 2: Dream Team tree, servicios, grants, turnos ────────────

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Cp Campus 1', 'ZZCP1');

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Cp Experiencia'), (2, 1, 'ninos', 'ZZ Cp Niños'),
               (3, 1, 'estudiantes', 'ZZ Cp Transit'), (4, 3, 'estudiantes', 'Grupos de Chicas'),
               (5, 1, 'talleres_crecimiento', 'ZZ Cp Talleres'), (6, 1, 'experiencia', 'ZZ Cp Producción'),
               (11, 0, 'experiencia', 'ZZ Cp Conexión'), (12, 11, 'ninos', 'ZZ Cp Niños 2'),
               (13, 11, 'estudiantes', 'ZZ Cp Inside Out'), (14, 13, 'estudiantes', 'Grupos de Chicas'),
               (15, 11, 'talleres_crecimiento', 'ZZ Cp Talleres 2')) AS v(n, p, experiencia, label);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 1), 'ZZ Cp Director', 'director', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 6), 'ZZ Cp Líder', 'lider', true),
  (pg_temp.id('ro', 3), pg_temp.id('eq', 6), 'ZZ Cp Voluntario', 'voluntario', true),
  (pg_temp.id('ro', 4), pg_temp.id('eq', 12), 'ZZ Cp Voluntario', 'voluntario', true);

-- TD: weekly today (the coverage turno); TN1/TN2 Niños and TE1/TE2
-- Estudiantes on Sundays.
INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', v.n), pg_temp.id('ca', 1), v.nombre, v.dia, v.hora::time, 900 + v.n, true, 'semanal'
  FROM (VALUES (1, 'ZZ Cp TD', extract(dow FROM pg_temp.d('f'))::smallint, '09:00'),
               (2, 'ZZ Cp TN1', 0::smallint, '09:00'), (3, 'ZZ Cp TN2', 0::smallint, '11:00'),
               (4, 'ZZ Cp TE1', 0::smallint, '09:30'), (5, 'ZZ Cp TE2', 0::smallint, '11:30')) AS v(n, nombre, dia, hora);

-- dream_team_servicio_turnos_validar needs the person's main campus, and the
-- turno must be one of that campus (dream_team_turnos_del_equipo): DTD and V
-- get C1, the campus of TD.
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM unnest(ARRAY[4, 9]) AS n;

-- The listing first (it prunes assignments): X6 needs 5 on TD.
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id, min_servidores)
VALUES (pg_temp.id('eq', 6), pg_temp.id('tu', 1), 5);

-- Servicio n belongs to person n: (n, equipo, rol, estado).
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', v.n), pg_temp.id('us', v.n), pg_temp.id('eq', v.e), pg_temp.id('ro', v.r),
       v.estado::public.dream_team_estado, timestamptz '2020-01-01 12:00+00',
       'admin_asignacion'::public.dream_team_transicion_motivo
  FROM (VALUES (4, 1, 1, 'activo'), (9, 6, 2, 'activo'), (10, 6, 3, 'activo'), (11, 12, 4, 'activo'),
               (12, 6, 3, 'postulado')) AS v(n, e, r, estado);
INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', n), pg_temp.id('tu', 1), 'semanal', NULL FROM unnest(ARRAY[4, 9]) AS n;

-- Only the grant the fixture needs.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 49) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 4), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 1)::text);

-- ── fixture 3: Niños ─────────────────────────────────────────────────

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'upstreet', 'ZZ Cp S1', 20, 1, 1, -100),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 12), 'upstreet', 'ZZ Cp S2', 20, 1, 1, -99);
INSERT INTO public.ninos_fichas (usuario_id, grado) SELECT pg_temp.id('us', n), 1 FROM generate_series(21, 24) AS n;
-- (child, salón, turno, days before D0).
INSERT INTO public.ninos_checkins (nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_at, salida_at)
SELECT pg_temp.id('us', 20 + x.k), pg_temp.id('sa', x.s), pg_temp.id('tu', x.t), pg_temp.id('ca', 1),
       pg_temp.d('d0') - x.dias, gen_random_uuid(), '1234', (pg_temp.d('d0') - x.dias) + TIME '10:00',
       (pg_temp.d('d0') - x.dias) + TIME '11:00'
  FROM (VALUES (1, 1, 2, 0), (2, 1, 2, 0), (1, 1, 3, 0), (3, 1, 2, 7), (1, 1, 2, 14), (4, 1, 2, 3),
               (4, 2, 2, 0)) AS x(k, s, t, dias);

-- ── fixture 4: Estudiantes ───────────────────────────────────────────

INSERT INTO public.estudiantes_escala (campus_id, numero, etiqueta, ambito_id) VALUES
  (pg_temp.id('ca', 1), 1, '1º', pg_temp.id('eq', 3)),
  (pg_temp.id('ca', 1), 2, '2º', pg_temp.id('eq', 13));
INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio) VALUES
  (pg_temp.id('eg', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 4), 'ZZ Cp GE1', 1),
  (pg_temp.id('eg', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 14), 'ZZ Cp GE2', 2);
-- (reunión, grupo, turno, days before D0).
INSERT INTO public.estudiantes_reuniones (id, grupo_id, fecha, turno_id)
SELECT pg_temp.id('rn', x.r), pg_temp.id('eg', x.g), pg_temp.d('d0') - x.dias, pg_temp.id('tu', x.t)
  FROM (VALUES (1, 1, 4, 0), (2, 1, 5, 0), (3, 1, 4, 7), (4, 1, 4, 1), (5, 2, 4, 0)) AS x(r, g, t, dias);
INSERT INTO public.estudiantes_asistencias (reunion_id, persona_id, estado, era_visitante)
SELECT pg_temp.id('rn', x.r), pg_temp.id('us', 30 + x.e), x.estado, false
  FROM (VALUES (1, 1, 'presente'), (1, 2, 'presente'), (1, 3, 'ausente'), (2, 1, 'presente'), (2, 3, 'presente'),
               (3, 2, 'presente'), (4, 1, 'presente'), (5, 4, 'presente')) AS x(r, e, estado);

-- ── fixture 5: Talleres ──────────────────────────────────────────────

INSERT INTO public.talleres (id, slug, nombre, dream_team_equipo_id, tipo, vinculo, regimen, cadencia_dias, cierre_inscripcion_offset_dias) VALUES
  (pg_temp.id('ta', 1), 'zz-cp-a', 'ZZ Cp Taller A', pg_temp.id('eq', 5), 'individual', NULL, 'cadencia', 7, -3),
  (pg_temp.id('ta', 2), 'zz-cp-b', 'ZZ Cp Taller B', pg_temp.id('eq', 15), 'individual', NULL, 'cadencia', 7, -3);
INSERT INTO public.operating_core_events (id, kind, estado, title, start_date, visibility_scope, metadata)
SELECT pg_temp.id('oc', n), 'workshop', 'active', 'ZZ Cp Evento ' || n, pg_temp.d('h'), 'talleres_crecimiento', '{}'::jsonb
  FROM generate_series(1, 3) AS n;
-- (edición, taller, inicio, cierre, fin as days from H): EA1 abierta, EA2 en curso, EB1 abierta.
INSERT INTO public.taller_ediciones (
  id, operating_core_event_id, taller_id, tipo, link_type, modalidad_inscripcion, estado,
  nombre_snapshot, sesiones_snapshot, duracion_estimada_minutos_snapshot, modalidad_inscripcion_snapshot,
  fecha_inicio, cierre_inscripcion, fecha_fin
)
SELECT pg_temp.id('ed', x.n), pg_temp.id('oc', x.n), pg_temp.id('ta', x.taller), 'individual', NULL, 'permanente_custom', 'abierto',
       x.nombre, 6, 90, 'permanente_custom', pg_temp.d('h') + x.inicio, pg_temp.d('h') + x.cierre, pg_temp.d('h') + x.fin
  FROM (VALUES (1, 1, 'ZZ Cp EA1', 8, 5, 40), (2, 1, 'ZZ Cp EA2', -10, -12, 30), (3, 2, 'ZZ Cp EB1', 8, 5, 40))
       AS x(n, taller, nombre, inicio, cierre, fin);
INSERT INTO public.talleres_crecimiento_cohortes (id, taller_id, dream_team_equipo_id, edicion, started_at)
SELECT pg_temp.id('co', x.n), pg_temp.id('ed', x.n), pg_temp.id('eq', x.equipo), 'ZZ Cp Cohorte ' || x.n,
       (pg_temp.d('h') - 10)::timestamptz
  FROM (VALUES (1, 5), (2, 5), (3, 15)) AS x(n, equipo);
INSERT INTO public.taller_grupos (id, cohorte_id, nombre, capacidad, estado) VALUES
  (pg_temp.id('tg', 1), pg_temp.id('co', 2), 'ZZ Cp TGA', 20, 'activo'),
  (pg_temp.id('tg', 2), pg_temp.id('co', 2), 'ZZ Cp TGC', 20, 'cancelado'),
  (pg_temp.id('tg', 3), pg_temp.id('co', 3), 'ZZ Cp TGB', 20, 'activo');
-- (inscripción = participant n, edición, estado, grupo).
INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, estado, grupo_id)
SELECT pg_temp.id('in', x.n), pg_temp.id('ed', x.ed), pg_temp.id('co', x.ed), pg_temp.id('us', 40 + x.n), x.estado,
       CASE WHEN x.g IS NULL THEN NULL ELSE pg_temp.id('tg', x.g) END
  FROM (VALUES (1, 2, 'aprobado', 1), (2, 2, 'aprobado', 1), (3, 2, 'retirado', 1), (4, 2, 'aprobado', 2),
               (5, 2, 'aprobado', NULL), (6, 1, 'pendiente', NULL), (7, 1, 'aprobado', NULL),
               (8, 3, 'pendiente', NULL), (9, 3, 'aprobado', 3)) AS x(n, ed, estado, g);
-- Certificados (their avisos trigger is not under test: replica for this insert).
SET LOCAL session_replication_role = replica;
INSERT INTO public.taller_certificados (id, inscripcion_id, codigo_verificacion, taller_id, persona_id,
                                        nombre_taller_snapshot, nombre_participante_snapshot, fecha_completitud, revocado_at)
SELECT pg_temp.id('ce', x.n), pg_temp.id('in', x.i), 'ZZCP00000000000' || x.n, pg_temp.id('ed', x.ed), pg_temp.id('us', 40 + x.i),
       'ZZ Cp Taller', 'ZZ CpP U' || (40 + x.i),
       CASE WHEN x.mes_pasado
            THEN ((date_trunc('month', pg_temp.d('h'))::date - 1) + TIME '12:00') AT TIME ZONE (SELECT v FROM t_cp_ctx WHERE k = 'zona')
            ELSE now() END,
       CASE WHEN x.revocado THEN now() END
  FROM (VALUES (1, 1, 2, false, false), (2, 2, 2, true, false), (3, 5, 2, false, true), (4, 9, 3, false, false))
       AS x(n, i, ed, mes_pasado, revocado);
SET LOCAL session_replication_role = origin;

-- ── fixture 6: Grupos de Vida and 1 a 1 ──────────────────────────────

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ Cp Segmento 1'),
  (pg_temp.id('sg', 2), 'ZZ Cp Segmento 2');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Cp Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado)
SELECT pg_temp.id('gr', x.n), 'ZZ Cp G' || x.n, pg_temp.id('te', 1), pg_temp.id('sg', x.sg), x.activo, 'aprobado', false
  FROM (VALUES (1, 1, true), (2, 1, true), (3, 2, true), (4, 1, false), (5, 1, true)) AS x(n, sg, activo);
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 8), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1)), (pg_temp.id('sl', 1), pg_temp.id('gr', 2));
INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 3), pg_temp.id('sg', 1), 'segmento');
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, 'activo', pg_temp.d('h') - 100, NULL
  FROM (VALUES (1, 6, 'Líder'), (1, 5, 'Miembro'), (1, 13, 'Miembro'), (1, 15, 'Miembro'),
               (2, 7, 'Líder'), (2, 14, 'Miembro'), (2, 16, 'Miembro')) AS m(g, u, rol);
-- L1's 'lider' role, whether or not the role trigger already wrote it.
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 6), rs.id
  FROM public.roles_sistema rs
 WHERE rs.nombre_interno = 'lider'
   AND NOT EXISTS (SELECT 1 FROM public.usuario_roles ur WHERE ur.usuario_id = pg_temp.id('us', 6) AND ur.rol_id = rs.id);
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', e.g), pg_temp.id('gr', e.g), pg_temp.d('h') - 7, false, 0
  FROM (VALUES (1), (2), (4)) AS e(g);
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia)
SELECT pg_temp.id('ev', a.ev), pg_temp.id('us', a.u), a.p, CASE WHEN a.p THEN 'presente' ELSE 'ausente' END
  FROM (VALUES (1, 6, true), (1, 5, true), (1, 13, true), (1, 15, false),
               (2, 7, true), (2, 14, false), (2, 16, false),
               (4, 13, true)) AS a(ev, u, p);

INSERT INTO public.uno_a_uno (id, estado, fecha_hora, realizado_en)
VALUES (pg_temp.id('uo', 1), 'realizado', now() - interval '2 days', now() - interval '2 days');
INSERT INTO public.uno_a_uno_personas (uno_a_uno_id, usuario_id, lado) VALUES
  (pg_temp.id('uo', 1), pg_temp.id('us', 6), 'lider'),
  (pg_temp.id('uo', 1), pg_temp.id('us', 5), 'dirigido');

-- ── fixture 7: Soporte ───────────────────────────────────────────────

INSERT INTO public.support_tickets (id, reporter_usuario_id, assignee_usuario_id, status, category, title, description, closed_at)
SELECT pg_temp.id('tk', x.n), pg_temp.id('us', 5), CASE WHEN x.asignado THEN pg_temp.id('us', 1) END, x.status,
       'zz', 'ZZ Cp ticket ' || x.n, 'ZZ Cp ticket de prueba', CASE WHEN x.status = 'closed' THEN now() END
  FROM (VALUES (1, 'received', false), (2, 'in_progress', true), (3, 'resolved', false), (4, 'closed', false))
       AS x(n, status, asignado);

-- ── a. audience ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: admin gets every read for the whole church',
  $q$SELECT pg_temp.audiencia(1)$q$,
  'gdv_iglesia_salud:iglesia,dream_team_iglesia_resumen:iglesia,ninos_iglesia_serie:iglesia,'
  || 'estudiantes_iglesia_serie:iglesia,talleres_iglesia_resumen:iglesia,soporte_resumen:iglesia,'
  || 'uno_a_uno_iglesia_resumen:iglesia');
SELECT pg_temp.assert_eq('a2: so does the pastor',
  $q$SELECT pg_temp.audiencia(2)$q$,
  'gdv_iglesia_salud:iglesia,dream_team_iglesia_resumen:iglesia,ninos_iglesia_serie:iglesia,'
  || 'estudiantes_iglesia_serie:iglesia,talleres_iglesia_resumen:iglesia,soporte_resumen:iglesia,'
  || 'uno_a_uno_iglesia_resumen:iglesia');
SELECT pg_temp.assert_eq('a3: the director general gets Grupos de Vida and his 1 a 1 chain only',
  $q$SELECT pg_temp.audiencia(3)$q$,
  'gdv_iglesia_salud:director_general,dream_team_iglesia_resumen:42501 sin_autoridad,'
  || 'ninos_iglesia_serie:42501 sin_autoridad,estudiantes_iglesia_serie:42501 sin_autoridad,'
  || 'talleres_iglesia_resumen:42501 sin_autoridad,soporte_resumen:42501 sin_autoridad,'
  || 'uno_a_uno_iglesia_resumen:cadena');
SELECT pg_temp.assert_eq('a4: the Dream Team director gets his ministries and his 1 a 1 chain, not GdV nor Soporte',
  $q$SELECT pg_temp.audiencia(4)$q$,
  'gdv_iglesia_salud:42501 sin_autoridad,dream_team_iglesia_resumen:dream_team,ninos_iglesia_serie:dream_team,'
  || 'estudiantes_iglesia_serie:dream_team,talleres_iglesia_resumen:dream_team,soporte_resumen:42501 sin_autoridad,'
  || 'uno_a_uno_iglesia_resumen:cadena');
SELECT pg_temp.assert_eq('a5: a plain member, a GdV leader and no session get sin_autoridad everywhere',
  $q$SELECT pg_temp.audiencia(5) || ' / ' || pg_temp.audiencia(6) || ' / ' || pg_temp.audiencia(NULL)$q$,
  (SELECT string_agg(x, ' / ')
     FROM (SELECT 'gdv_iglesia_salud:42501 sin_autoridad,dream_team_iglesia_resumen:42501 sin_autoridad,'
                  || 'ninos_iglesia_serie:42501 sin_autoridad,estudiantes_iglesia_serie:42501 sin_autoridad,'
                  || 'talleres_iglesia_resumen:42501 sin_autoridad,soporte_resumen:42501 sin_autoridad,'
                  || 'uno_a_uno_iglesia_resumen:42501 sin_autoridad' AS x
             FROM generate_series(1, 3)) s));
SELECT pg_temp.assert_eq('a6: the fixture leader really is a GdV leader (role lider), not a director',
  $q$SELECT string_agg(rs.nombre_interno, ',' ORDER BY rs.nombre_interno COLLATE "C")
       FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
      WHERE ur.usuario_id = pg_temp.id('us', 6) AND rs.nombre_interno IN ('admin', 'pastor', 'director-general', 'lider')$q$,
  'lider');

-- ── b/c. Grupos de Vida ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: the DG sees G1 (sano), G2 (en riesgo) and G5 (sin reporte) of his segment',
  $q$SELECT pg_temp.gdv_tot(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud()'))$q$,
  'director_general|3|1|1|1');
SELECT pg_temp.assert_eq('c2: … with 8 complete weeks, most recent first (4 of 7 present the last one)',
  $q$SELECT pg_temp.gdv_sem(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud()'))$q$,
  '57:4:2,-:0:0,-:0:0,-:0:0,-:0:0,-:0:0,-:0:0,-:0:0');
SELECT pg_temp.assert_eq('c3: «semana» is the Monday of each complete week',
  $q$SELECT string_agg(w ->> 'semana', ',' ORDER BY o)
       FROM jsonb_array_elements(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud()') -> 'por_semana')
            WITH ORDINALITY AS x(w, o)$q$,
  (SELECT string_agg(to_char(date_trunc('week', pg_temp.d('h')::timestamp)::date - 7 * k, 'YYYY-MM-DD'), ',' ORDER BY k)
     FROM generate_series(1, 8) AS k));
SELECT pg_temp.assert_eq('c4: p_semanas 2 gives two weeks; 0 gives 1, 100 gives 12, NULL gives 8',
  $q$SELECT pg_temp.gdv_sem(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud(2)')) || ' / '
            || jsonb_array_length(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud(0)') -> 'por_semana') || '/'
            || jsonb_array_length(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud(100)') -> 'por_semana') || '/'
            || jsonb_array_length(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud(NULL)') -> 'por_semana')$q$,
  '57:4:2,-:0:0 / 1/12/8');
SELECT pg_temp.assert_eq('c5: p_segmento S1 keeps the DG''s groups; S2 (not his) gives none',
  format($q$SELECT pg_temp.gdv_tot(pg_temp.llamar(3, %L)) || ' / ' || pg_temp.gdv_tot(pg_temp.llamar(3, %L))
              || ' / ' || pg_temp.gdv_sem(pg_temp.llamar(3, %L))$q$,
         format('SELECT public.gdv_iglesia_salud(8, %L::uuid)', pg_temp.id('sg', 1)),
         format('SELECT public.gdv_iglesia_salud(8, %L::uuid)', pg_temp.id('sg', 2)),
         format('SELECT public.gdv_iglesia_salud(1, %L::uuid)', pg_temp.id('sg', 2))),
  'director_general|3|1|1|1 / director_general|0|0|0|0 / -:0:0');
SELECT pg_temp.assert_eq('b1: the admin with p_segmento S2 gets exactly G3 (sin reporte)',
  format($q$SELECT pg_temp.gdv_tot(pg_temp.llamar(1, %L)) || ' / ' || pg_temp.gdv_sem(pg_temp.llamar(1, %L))$q$,
         format('SELECT public.gdv_iglesia_salud(8, %L::uuid)', pg_temp.id('sg', 2)),
         format('SELECT public.gdv_iglesia_salud(1, %L::uuid)', pg_temp.id('sg', 2))),
  'iglesia|1|0|1|0 / -:0:0');
SELECT pg_temp.assert_eq('b2: the fixture adds G1, G2, G3 and G5 to the admin''s totals (G4 is inactive)',
  $q$WITH a AS (SELECT pg_temp.llamar(1, 'SELECT public.gdv_iglesia_salud()') AS j)
     SELECT pg_temp.delta(a.j -> 'totales', pg_temp.base('gdv') -> 'totales',
                          ARRAY['grupos', 'sanos', 'requieren_atencion', 'en_riesgo'])
            || ' / ' || pg_temp.delta(a.j -> 'por_semana' -> 0, pg_temp.base('gdv') -> 'por_semana' -> 0,
                                      ARRAY['presentes', 'grupos_con_reporte'])
       FROM a$q$,
  '4|1|2|1 / 4|2');
SELECT pg_temp.assert_eq('b3: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('gdv_iglesia_salud')$q$, 'igual');

-- ── b/d. Dream Team ──────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: the Dream Team director gets his subtree X1 only (not O in Y2)',
  $q$SELECT pg_temp.llamar(4, 'SELECT public.dream_team_iglesia_resumen()')::text$q$,
  jsonb_build_object(
    'alcance', 'dream_team', 'servidores_activos', 3, 'personas', 4, 'personas_en_orden', 2,
    'porcentaje_en_orden', 50,
    'pendientes', jsonb_build_object('areas_sin_servidores', 3, 'sin_cedula', 2, 'fecha_nacimiento', 1,
                                     'sin_telefono', 1, 'genero_estado_civil', 1, 'sin_cuenta', 2,
                                     'invitaciones_vencidas', 0, 'por_activar', 1, 'sin_turno', 2, 'solicitudes', 0),
    'turnos_sin_cubrir', 1)::text);
SELECT pg_temp.assert_eq('b4: the admin gets dream_team_pendientes_resumen as is, 4 more servidores activos and 1 more uncovered turno',
  $q$SELECT pg_temp.llamar(1, 'SELECT public.dream_team_iglesia_resumen()')::text$q$,
  (SELECT pg_temp.dt_esperado(1, 'iglesia', (pg_temp.base('dt') ->> 'servidores_activos')::int + 4,
                              (pg_temp.base('dt') ->> 'turnos_sin_cubrir')::int + 1)::text));
SELECT pg_temp.assert_eq('b5: the pastor gets his own dream_team_pendientes_resumen and the admin''s activos and turnos',
  $q$SELECT pg_temp.llamar(2, 'SELECT public.dream_team_iglesia_resumen()')::text$q$,
  (SELECT pg_temp.dt_esperado(2, 'iglesia', (pg_temp.base('dt') ->> 'servidores_activos')::int + 4,
                              (pg_temp.base('dt') ->> 'turnos_sin_cubrir')::int + 1)::text));

-- ── b/d. Niños ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d2: the Dream Team director counts S1 only, per Sunday (D0: K1 twice, K2; not K4 of S2 nor the weekday)',
  $q$SELECT pg_temp.ninos(pg_temp.llamar(4, 'SELECT public.ninos_iglesia_serie()'))$q$,
  '2:3,1:1,1:1,0:0,0:0,0:0,0:0,0:0');
SELECT pg_temp.assert_eq('d3: the Sundays are D0, D0-7, …, each a Sunday; p_semanas 2 gives two',
  $q$SELECT pg_temp.fechas(pg_temp.llamar(4, 'SELECT public.ninos_iglesia_serie()')) || ' / '
            || pg_temp.ninos(pg_temp.llamar(4, 'SELECT public.ninos_iglesia_serie(2)'))$q$,
  (SELECT string_agg(to_char(pg_temp.d('d0') - 7 * k, 'YYYY-MM-DD'), ',' ORDER BY k) FROM generate_series(0, 7) AS k)
  || ' / 2:3,1:1');
SELECT pg_temp.assert_eq('b6: the fixture adds K1, K2, K4 (D0), K3 (D0-7) and K1 (D0-14) to the admin''s Sundays',
  $q$SELECT pg_temp.ninos_delta(pg_temp.llamar(1, 'SELECT public.ninos_iglesia_serie()'), pg_temp.base('ninos'))$q$,
  '3:4,1:1,1:1,0:0,0:0,0:0,0:0,0:0');
SELECT pg_temp.assert_eq('b7: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('ninos_iglesia_serie')$q$, 'igual');

-- ── b/d. Estudiantes ─────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d4: the Dream Team director counts GE1 only, per Sunday and turno (people once per Sunday)',
  $q$SELECT pg_temp.est(pg_temp.llamar(4, 'SELECT public.estudiantes_iglesia_serie()'))$q$,
  '3[TE1:2;TE2:2],1[TE1:1],0[],0[],0[],0[],0[],0[]');
SELECT pg_temp.assert_eq('d5: … every item of por_turno is a fixture turno for him',
  $q$WITH j AS (SELECT pg_temp.llamar(4, 'SELECT public.estudiantes_iglesia_serie()') AS j)
     SELECT CASE WHEN j.j ? 'error' THEN j.j::text ELSE (
              SELECT count(*)::text
                FROM jsonb_array_elements(j.j -> 'domingos') w, jsonb_array_elements(w -> 'por_turno') t
               WHERE t ->> 'turno' NOT LIKE 'ZZ Cp TE_') END
       FROM j$q$,
  '0');
SELECT pg_temp.assert_eq('b8: the admin gets E1-E4 at D0 (TE1 3, TE2 2) and E2 at D0-7',
  $q$SELECT pg_temp.est_delta(pg_temp.llamar(1, 'SELECT public.estudiantes_iglesia_serie()'), pg_temp.base('est'))
            || ' / ' || pg_temp.est(pg_temp.llamar(1, 'SELECT public.estudiantes_iglesia_serie(2)'))$q$,
  (SELECT '4,1,0,0,0,0,0,0 / '
          || ((pg_temp.base('est') -> 'domingos' -> 0 ->> 'presentes')::int + 4) || '[TE1:3;TE2:2],'
          || ((pg_temp.base('est') -> 'domingos' -> 1 ->> 'presentes')::int + 1) || '[TE1:1]'));
SELECT pg_temp.assert_eq('b9: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('estudiantes_iglesia_serie')$q$, 'igual');

-- ── b/d. Talleres ────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d6: the Dream Team director counts taller A only',
  $q$SELECT pg_temp.llamar(4, 'SELECT public.talleres_iglesia_resumen()')::text$q$,
  jsonb_build_object('alcance', 'dream_team', 'ediciones_abiertas', 1, 'inscritos_activos', 2,
                     'inscripciones_por_aprobar', 1, 'aprobados_sin_grupo', 2, 'certificados_del_mes', 1)::text);
SELECT pg_temp.assert_eq('b10: the fixture adds both talleres to the admin''s counts',
  $q$SELECT pg_temp.delta(pg_temp.llamar(1, 'SELECT public.talleres_iglesia_resumen()'), pg_temp.base('tal'),
                          ARRAY['ediciones_abiertas', 'inscritos_activos', 'inscripciones_por_aprobar',
                                'aprobados_sin_grupo', 'certificados_del_mes'])$q$,
  '2|3|2|2|2');
SELECT pg_temp.assert_eq('b11: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('talleres_iglesia_resumen')$q$, 'igual');

-- ── b. Soporte ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('b12: two more open tickets for the admin, one of them unassigned',
  $q$SELECT pg_temp.delta(pg_temp.llamar(1, 'SELECT public.soporte_resumen()'), pg_temp.base('sop'),
                          ARRAY['abiertos', 'sin_asignar'])$q$,
  '2|1');
SELECT pg_temp.assert_eq('b13: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('soporte_resumen')$q$, 'igual');

-- ── b/c/d. 1 a 1 ─────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c6: the DG''s chain: DE and L2 atrasados, L1 al día',
  $q$SELECT pg_temp.llamar(3, 'SELECT public.uno_a_uno_iglesia_resumen()')::text$q$,
  jsonb_build_object('alcance', 'cadena', 'lideres', 3, 'al_dia', 1, 'atrasados', 2)::text);
SELECT pg_temp.assert_eq('d7: the Dream Team director''s chain: V atrasado',
  $q$SELECT pg_temp.llamar(4, 'SELECT public.uno_a_uno_iglesia_resumen()')::text$q$,
  jsonb_build_object('alcance', 'cadena', 'lideres', 1, 'al_dia', 0, 'atrasados', 1)::text);
-- S6 (20261208450000): distinct persons (usuario_id), atrasado in any of their filas.
SELECT pg_temp.assert_eq('b14: admin and pastor get the distinct leaders of their own uno_a_uno_supervision_lideres',
  $q$SELECT pg_temp.llamar(1, 'SELECT public.uno_a_uno_iglesia_resumen()')::text || ' / '
            || pg_temp.llamar(2, 'SELECT public.uno_a_uno_iglesia_resumen()')::text$q$,
  (SELECT pg_temp.llamar(1, $s$SELECT jsonb_build_object('alcance', 'iglesia', 'lideres', count(*)::int,
                                  'al_dia', (count(*) FILTER (WHERE NOT p.atrasado))::int,
                                  'atrasados', (count(*) FILTER (WHERE p.atrasado))::int)
                                FROM (SELECT l.usuario_id, bool_or(coalesce(l.atrasado, false)) AS atrasado
                                        FROM public.uno_a_uno_supervision_lideres() l
                                       GROUP BY l.usuario_id) p$s$)::text
          || ' / '
          || pg_temp.llamar(2, $s$SELECT jsonb_build_object('alcance', 'iglesia', 'lideres', count(*)::int,
                                  'al_dia', (count(*) FILTER (WHERE NOT p.atrasado))::int,
                                  'atrasados', (count(*) FILTER (WHERE p.atrasado))::int)
                                FROM (SELECT l.usuario_id, bool_or(coalesce(l.atrasado, false)) AS atrasado
                                        FROM public.uno_a_uno_supervision_lideres() l
                                       GROUP BY l.usuario_id) p$s$)::text));

-- ── e. counts only ───────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: exact key sets',
  $q$SELECT concat_ws(' ; ',
       pg_temp.claves(g), pg_temp.claves(g -> 'totales'), pg_temp.claves_filas(g -> 'por_semana'),
       pg_temp.claves(dt), pg_temp.claves(dt -> 'pendientes'),
       pg_temp.claves(n), pg_temp.claves_filas(n -> 'domingos'),
       pg_temp.claves(e), pg_temp.claves_filas(e -> 'domingos'), pg_temp.claves_filas(e -> 'domingos' -> 0 -> 'por_turno'),
       pg_temp.claves(t), pg_temp.claves(s), pg_temp.claves(u))
       FROM (SELECT pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud()') AS g,
                    pg_temp.llamar(4, 'SELECT public.dream_team_iglesia_resumen()') AS dt,
                    pg_temp.llamar(4, 'SELECT public.ninos_iglesia_serie()') AS n,
                    pg_temp.llamar(4, 'SELECT public.estudiantes_iglesia_serie()') AS e,
                    pg_temp.llamar(4, 'SELECT public.talleres_iglesia_resumen()') AS t,
                    pg_temp.llamar(1, 'SELECT public.soporte_resumen()') AS s,
                    pg_temp.llamar(3, 'SELECT public.uno_a_uno_iglesia_resumen()') AS u) x$q$,
  'alcance,por_semana,totales ; en_riesgo,grupos,requieren_atencion,sanos ; grupos_con_reporte,porcentaje,presentes,semana'
  || ' ; alcance,pendientes,personas,personas_en_orden,porcentaje_en_orden,servidores_activos,turnos_sin_cubrir'
  || ' ; areas_sin_servidores,fecha_nacimiento,genero_estado_civil,invitaciones_vencidas,por_activar,sin_cedula,sin_cuenta,'
  || 'sin_telefono,sin_turno,solicitudes'
  || ' ; alcance,domingos ; checkins,fecha,ninos'
  || ' ; alcance,domingos ; fecha,por_turno,presentes ; presentes,turno,turno_id'
  || ' ; alcance,aprobados_sin_grupo,certificados_del_mes,ediciones_abiertas,inscripciones_por_aprobar,inscritos_activos'
  || ' ; abiertos,alcance,sin_asignar ; al_dia,alcance,atrasados,lideres');
SELECT pg_temp.assert_eq('e2: no person''s name or id in any payload (admin, DG, Dream Team director)',
  $q$WITH p AS (
       SELECT string_agg(pg_temp.llamar(x.n, 'SELECT public.' || x.f || '()')::text, ' ') AS t
         FROM (VALUES (1, 'gdv_iglesia_salud'), (1, 'dream_team_iglesia_resumen'), (1, 'ninos_iglesia_serie'),
                      (1, 'estudiantes_iglesia_serie'), (1, 'talleres_iglesia_resumen'), (1, 'soporte_resumen'),
                      (1, 'uno_a_uno_iglesia_resumen'), (3, 'gdv_iglesia_salud'), (3, 'uno_a_uno_iglesia_resumen'),
                      (4, 'dream_team_iglesia_resumen'), (4, 'ninos_iglesia_serie'), (4, 'estudiantes_iglesia_serie'),
                      (4, 'talleres_iglesia_resumen'), (4, 'uno_a_uno_iglesia_resumen')) AS x(n, f))
     SELECT (p.t LIKE '%"error"%' OR p.t LIKE '%ZZ CpP%' OR p.t LIKE '%nombre%' OR p.t LIKE '%apellido%'
             OR EXISTS (SELECT 1 FROM generate_series(1, 49) AS n WHERE p.t LIKE '%' || pg_temp.id('us', n) || '%'))::text
       FROM p$q$,
  'false');

-- ── f. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('f1: definer, stable, empty search_path, authenticated only, one signature each',
  $q$SELECT string_agg(concat_ws('|', p.proname, pg_get_function_identity_arguments(p.oid), p.prosecdef,
                                 p.provolatile::text, array_to_string(p.proconfig, ','),
                                 has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                                 has_function_privilege('anon', p.oid, 'EXECUTE'),
                                 EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')),
                       ' ; ' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('copiloto_equipos_dirigidos', 'gdv_iglesia_salud', 'dream_team_iglesia_resumen',
                          'ninos_iglesia_serie', 'estudiantes_iglesia_serie', 'talleres_iglesia_resumen',
                          'soporte_resumen', 'uno_a_uno_iglesia_resumen')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'copiloto_equipos_dirigidos||t|s|search_path=""|f|f|f'
  || ' ; dream_team_iglesia_resumen||t|s|search_path=""|t|f|f'
  || ' ; estudiantes_iglesia_serie|p_semanas integer|t|s|search_path=""|t|f|f'
  || ' ; gdv_iglesia_salud|p_semanas integer, p_segmento uuid|t|s|search_path=""|t|f|f'
  || ' ; ninos_iglesia_serie|p_semanas integer|t|s|search_path=""|t|f|f'
  || ' ; soporte_resumen||t|s|search_path=""|t|f|f'
  || ' ; talleres_iglesia_resumen||t|s|search_path=""|t|f|f'
  || ' ; uno_a_uno_iglesia_resumen||t|s|search_path=""|t|f|f');

CREATE OR REPLACE FUNCTION pg_temp.como_anon(p_fn text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  SET LOCAL ROLE anon;
  EXECUTE 'SELECT public.' || p_fn || '()';
  RESET ROLE;
  RETURN 'executed';
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN SQLSTATE;
END;
$$;
SELECT pg_temp.assert_eq('f2: anon cannot execute any of them',
  $q$SELECT string_agg(f || ':' || pg_temp.como_anon(f), ',' ORDER BY f COLLATE "C")
       FROM unnest(ARRAY['dream_team_iglesia_resumen', 'estudiantes_iglesia_serie', 'gdv_iglesia_salud',
                         'ninos_iglesia_serie', 'soporte_resumen', 'talleres_iglesia_resumen',
                         'uno_a_uno_iglesia_resumen']) AS f$q$,
  'dream_team_iglesia_resumen:42501,estudiantes_iglesia_serie:42501,gdv_iglesia_salud:42501,ninos_iglesia_serie:42501,'
  || 'soporte_resumen:42501,talleres_iglesia_resumen:42501,uno_a_uno_iglesia_resumen:42501');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_cp_failures);
END;
$$;
