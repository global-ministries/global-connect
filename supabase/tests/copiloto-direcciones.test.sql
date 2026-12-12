-- T5 (odd/tasks/copiloto.md, S4-S5, data part) — the directors' copiloto
-- reads, migration 20261208420000_copiloto_direcciones.sql:
-- dream_team_areas_resumen, proximo_paso_resumen, ninos_programas_serie,
-- gdv_segmentos_resumen.
--
-- Covers:
--   a. Audience: admin and pastor get all four ('iglesia'); a Dream Team
--      director (Experiencia, Niños, Próximo Paso) the first three
--      ('dream_team'); the Dirección de Grupos de Vida (director grant on the
--      Grupos de Vida root) the first three ('dream_team') and the segments
--      ('direccion_gdv'); the director general only the segments
--      ('director_general'); a plain member and a call without session get
--      sin_autoridad (42501) from all four.
--   b. Admin and pastor: the fixture's rows exactly (Dream Team áreas, GdV
--      segments) or what the fixture adds (Próximo Paso, Niños, numbers taken
--      before and after the fixture); the pastor reads what the admin reads.
--   c. Director general limited to his segment; Dirección de GdV = every group.
--   d. Directors limited to their subtree: Experiencia (X1) never sees the
--      other dirección (Y1); Niños (X2) only X2-X3; the Próximo Paso taller
--      numbers only for whoever directs its node. The X1 row matches the
--      director's own dream_team_pendientes_resumen and cobertura_urgentes.
--   e. Counts only: exact key sets; no person's name or id in any payload.
--   f. Catalog: definer, stable, empty search_path, one signature; EXECUTE for
--      authenticated only (the helper for nobody); anon gets 42501.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state is written as the connection role. Before the migration every case
-- fails (42883, RED) but a7, a check of the fixture itself. Staging must hold
-- the taller 'proximo-paso' (and its node) and the Grupos de Vida root (a7).
--
-- Dates: H = talleres_hoy() (H - 7 is in the last complete week, H - 14 in
-- the one before); F = ninos_hoy(); D0 = the last Sunday up to F.
--
-- People (usuario n, «ZZ CdP»; account for 1-8, 10, 12, 14, 16):
--   1 ADMIN · 2 PASTOR · 3 DG (director-general, segment A) · 4 EXP
--   (dream_team.direct on X1, servicio director in X1, turno TD) · 5 MIEMBRO ·
--   6 GDV (dream_team.direct on the Grupos de Vida root) · 7 NIN
--   (dream_team.direct on X2) · 8 PP (dream_team.direct on the Próximo Paso
--   node) · 10 activo in X5, turno TD (en orden) · 11 postulado in X5, no
--   account · 12 activo in X3, no cédula · 13 activo in Y2 · 14 en_orientacion
--   in X3, Próximo Paso marked · 15 activo in X3 and postulado in X5, no
--   account · 16 activo in X4, no turno · 21-26 children K1-K6 · 30-39 GdV
--   members · 41-47 Próximo Paso participants.
-- Tree: X1 Experiencia → X2 Niños (salón SA1 waumba) → X3 Salones (salón SA2
--   upstreet); X1 → X4 DPS → X5 Producción (turno TD today, min 3). Y1 Otra →
--   Y2 Otra DPS, Y3 Niños 2 (salón SA3 upstreet).
-- Niños (child, salón, days before D0): K1 SA1 14 and 0 · K2 SA1 0 · K3 SA2 0
--   (two turnos) · K4 SA2 7 · K5 SA3 14, SA1 0 · K6 SA1 3 (weekday) and 0.
-- Próximo Paso (the real taller): EP1 abierta (41 pendiente, 42 aprobado, 43
--   retirado), EP2 en curso (44-47 aprobado); certificados 44 now, 45 five
--   days ago, 46 revoked, 47 forty days ago.
-- Grupos de Vida: G1 (A) H-7 3/4, H-14 1/2 · G2 (A) H-7 1/3 · G3 (B) H-7 2/2 ·
--   G4 (A, inactive) H-7 1/1 · G5 (B) no report · G6 (C) no report.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cd_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_cd_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;
CREATE TEMP TABLE t_cd_base (k text PRIMARY KEY, v jsonb) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cd_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0b20000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'ca' THEN 'a003' WHEN 'eq' THEN 'a004'
                       WHEN 'ro' THEN 'a005' WHEN 'se' THEN 'a006' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'ev' THEN 'a00b' WHEN 'tu' THEN 'a00c' WHEN 'sa' THEN 'a00d'
                       WHEN 'oc' THEN 'a012' WHEN 'ed' THEN 'a013' WHEN 'co' THEN 'a014' WHEN 'in' THEN 'a016'
                       WHEN 'ce' THEN 'a017' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v::date FROM t_cd_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT v::uuid FROM t_cd_ctx WHERE k = p_k;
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

-- The four RPCs called without arguments by person p_n:
-- 'fn:alcance' or 'fn:SQLSTATE message', comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.audiencia(p_n int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_fn text;
  v_r jsonb;
  v_out text[] := ARRAY[]::text[];
BEGIN
  FOREACH v_fn IN ARRAY ARRAY['dream_team_areas_resumen', 'proximo_paso_resumen', 'ninos_programas_serie',
                              'gdv_segmentos_resumen'] LOOP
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
  SELECT v FROM t_cd_base WHERE k = p_k;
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

-- a minus b for the given numeric keys of two objects, '|'-joined.
CREATE OR REPLACE FUNCTION pg_temp.delta(a jsonb, b jsonb, p_claves text[]) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN a ? 'error' THEN a::text WHEN b ? 'error' THEN b::text ELSE (
    SELECT string_agg(((a ->> k)::int - (b ->> k)::int)::text, '|' ORDER BY o)
      FROM unnest(p_claves) WITH ORDINALITY AS u(k, o)) END;
$$;

-- Áreas: per item (those whose equipo is LIKE p_filtro, all when NULL), in
-- payload order, 'equipo/nivel/padre:personas|servidores_activos|
-- personas_en_orden|porcentaje_en_orden|sin_cuenta|por_activar|
-- por_activar_sin_proximo_paso|turnos_sin_cubrir|puestos|puestos_cubiertos|
-- porcentaje_cobertura' («ZZ Cd » cut, NULL = '-'), ';'-joined.
CREATE OR REPLACE FUNCTION pg_temp.areas(p jsonb, p_filtro text DEFAULT NULL) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(replace(r ->> 'equipo', 'ZZ Cd ', '') || '/' || (r ->> 'nivel') || '/'
                      || coalesce((SELECT replace(e.label, 'ZZ Cd ', '') FROM public.dream_team_equipos e
                                    WHERE e.id = (r ->> 'padre_id')::uuid), '-') || ':'
                      || array_to_string(ARRAY[r ->> 'personas', r ->> 'servidores_activos', r ->> 'personas_en_orden',
                                               r ->> 'porcentaje_en_orden', r ->> 'sin_cuenta', r ->> 'por_activar',
                                               r ->> 'por_activar_sin_proximo_paso', r ->> 'turnos_sin_cubrir',
                                               r ->> 'puestos', r ->> 'puestos_cubiertos',
                                               r ->> 'porcentaje_cobertura'], '|', '-'),
                      ';' ORDER BY o)
      FROM jsonb_array_elements(p -> 'equipos') WITH ORDINALITY AS x(r, o)
     WHERE p_filtro IS NULL OR r ->> 'equipo' LIKE p_filtro) END;
$$;

-- Niños: per Sunday 'primera_vez[programa ninos:checkins:primera_vez;…]', most recent first.
CREATE OR REPLACE FUNCTION pg_temp.prog(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg((w ->> 'primera_vez') || '['
                      || (SELECT string_agg((t ->> 'programa') || ' ' || (t ->> 'ninos') || ':' || (t ->> 'checkins') || ':'
                                            || (t ->> 'primera_vez'), ';' ORDER BY q)
                            FROM jsonb_array_elements(w -> 'por_programa') WITH ORDINALITY AS z(t, q)) || ']', ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'domingos') WITH ORDINALITY AS x(w, o)) END;
$$;

-- Niños, a minus b in the same shape (programs matched by position).
CREATE OR REPLACE FUNCTION pg_temp.prog_delta(a jsonb, b jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN a ? 'error' THEN a::text WHEN b ? 'error' THEN b::text ELSE (
    SELECT string_agg(((x.w ->> 'primera_vez')::int - (y.w ->> 'primera_vez')::int) || '['
                      || (SELECT string_agg((t ->> 'programa') || ' '
                                            || ((t ->> 'ninos')::int - (u ->> 'ninos')::int) || ':'
                                            || ((t ->> 'checkins')::int - (u ->> 'checkins')::int) || ':'
                                            || ((t ->> 'primera_vez')::int - (u ->> 'primera_vez')::int), ';' ORDER BY q)
                            FROM jsonb_array_elements(x.w -> 'por_programa') WITH ORDINALITY AS z(t, q)
                            JOIN jsonb_array_elements(y.w -> 'por_programa') WITH ORDINALITY AS z2(u, q2) ON q2 = q)
                      || ']', ',' ORDER BY x.o)
      FROM jsonb_array_elements(a -> 'domingos') WITH ORDINALITY AS x(w, o)
      JOIN jsonb_array_elements(b -> 'domingos') WITH ORDINALITY AS y(w, o) ON y.o = x.o) END;
$$;

-- GdV: the fixture segments in payload order, 'segmento:grupos:porcentaje' (NULL = '-').
CREATE OR REPLACE FUNCTION pg_temp.segs(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(replace(s ->> 'segmento', 'ZZ Cd ', '') || ':' || (s ->> 'grupos') || ':'
                      || coalesce(s ->> 'porcentaje', '-'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'segmentos') WITH ORDINALITY AS x(s, o)
     WHERE s ->> 'segmento' LIKE 'ZZ Cd %') END;
$$;

-- ── fixture 1: people and roles (as the connection role) ─────────────

INSERT INTO t_cd_ctx (k, v) VALUES
  ('h', public.talleres_hoy()::text),
  ('f', public.ninos_hoy()::text),
  ('d0', (public.ninos_hoy() - extract(dow FROM public.ninos_hoy())::int)::text),
  ('zona', coalesce(nullif(current_setting('app.zona_horaria', true), ''), 'America/Caracas')),
  ('pp_taller', (SELECT t.id::text FROM public.talleres t WHERE t.slug = 'proximo-paso' LIMIT 1)),
  ('pp_nodo', (SELECT t.dream_team_equipo_id::text FROM public.talleres t WHERE t.slug = 'proximo-paso' LIMIT 1)),
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1));

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-cd-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16]) AS n;

-- ficha: c = complete, s = without cédula.
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', x.n), CASE WHEN x.cuenta THEN pg_temp.id('au', x.n) END, 'ZZ CdP', 'U' || x.n,
       CASE WHEN x.cuenta THEN 'zz-cd-' || x.n || '@example.test' END,
       CASE WHEN x.n <> 12 THEN '98762' || lpad(x.n::text, 3, '0') END,
       '0414778' || lpad(x.n::text, 4, '0'),
       CASE WHEN x.n BETWEEN 21 AND 26 THEN DATE '2019-05-01' ELSE DATE '1990-05-17' END,
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM (SELECT n, n = ANY (ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16]) AS cuenta
          FROM (SELECT generate_series(1, 16) UNION ALL SELECT generate_series(21, 26)
                UNION ALL SELECT generate_series(30, 39) UNION ALL SELECT generate_series(41, 47)) AS s(n)
         WHERE n <> 9) x;

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'pastor'), (3, 'director-general')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

-- ── baseline: the admin's numbers before the rest of the fixture ─────

INSERT INTO t_cd_base (k, v) VALUES
  ('pp', pg_temp.llamar(1, 'SELECT public.proximo_paso_resumen()')),
  ('ninos', pg_temp.llamar(1, 'SELECT public.ninos_programas_serie()'));

-- ── fixture 2: Dream Team tree, servicios, grants, turnos ────────────

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Cd Campus 1', 'ZZCD1');

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Cd Experiencia'), (2, 1, 'ninos', 'ZZ Cd Niños'),
               (3, 2, 'ninos', 'ZZ Cd Salones'), (4, 1, 'dps', 'ZZ Cd DPS'), (5, 4, 'dps', 'ZZ Cd Producción'),
               (11, 0, 'experiencia', 'ZZ Cd Otra'), (12, 11, 'dps', 'ZZ Cd Otra DPS'),
               (13, 11, 'ninos', 'ZZ Cd Niños 2')) AS v(n, p, experiencia, label);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 1), 'ZZ Cd Director', 'director', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 3), 'ZZ Cd Voluntario', 'voluntario', true),
  (pg_temp.id('ro', 3), pg_temp.id('eq', 4), 'ZZ Cd Voluntario', 'voluntario', true),
  (pg_temp.id('ro', 4), pg_temp.id('eq', 5), 'ZZ Cd Voluntario', 'voluntario', true),
  (pg_temp.id('ro', 5), pg_temp.id('eq', 12), 'ZZ Cd Voluntario', 'voluntario', true);

-- TD: weekly today (the coverage turno); TN1/TN2 Niños on Sundays.
INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', v.n), pg_temp.id('ca', 1), v.nombre, v.dia, v.hora::time, 950 + v.n, true, 'semanal'
  FROM (VALUES (1, 'ZZ Cd TD', extract(dow FROM pg_temp.d('f'))::smallint, '09:00'),
               (2, 'ZZ Cd TN1', 0::smallint, '09:00'), (3, 'ZZ Cd TN2', 0::smallint, '11:00')) AS v(n, nombre, dia, hora);

-- dream_team_servicio_turnos_validar needs the person's main campus, the
-- campus of TD: EXP (4) and person 10 get C1.
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM unnest(ARRAY[4, 10]) AS n;

-- The listing first (it prunes assignments): X5 needs 3 on TD.
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id, min_servidores)
VALUES (pg_temp.id('eq', 5), pg_temp.id('tu', 1), 3);

-- (servicio, persona, equipo, rol, estado).
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', v.s), pg_temp.id('us', v.n), pg_temp.id('eq', v.e), pg_temp.id('ro', v.r),
       v.estado::public.dream_team_estado, timestamptz '2020-01-01 12:00+00',
       'admin_asignacion'::public.dream_team_transicion_motivo
  FROM (VALUES (4, 4, 1, 1, 'activo'), (10, 10, 5, 4, 'activo'), (11, 11, 5, 4, 'postulado'),
               (12, 12, 3, 2, 'activo'), (13, 13, 12, 5, 'activo'), (14, 14, 3, 2, 'en_orientacion'),
               (15, 15, 3, 2, 'activo'), (115, 15, 5, 4, 'postulado'), (16, 16, 4, 3, 'activo'))
       AS v(s, n, e, r, estado);
INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', n), pg_temp.id('tu', 1), 'semanal', NULL FROM unnest(ARRAY[4, 10]) AS n;

-- Person 14 did Próximo Paso (the manual mark).
INSERT INTO public.personas_proximo_paso (usuario_id, marcado_por) VALUES (pg_temp.id('us', 14), pg_temp.id('us', 1));

-- Only the grants the fixture needs.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 47) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', x.n), 'dream_team.direct', 'dream_team', 'equipo', x.scope::text
  FROM (VALUES (4, pg_temp.id('eq', 1)), (6, pg_temp.ctx('gdv_raiz')), (7, pg_temp.id('eq', 2)),
               (8, pg_temp.ctx('pp_nodo'))) AS x(n, scope)
 -- A missing staging node must never become a global (NULL scope) grant; a7 reports it.
 WHERE x.scope IS NOT NULL;

-- ── fixture 3: Niños ─────────────────────────────────────────────────

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'waumba', 'ZZ Cd SA1', 20, 1, 1, -100),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 3), 'upstreet', 'ZZ Cd SA2', 20, 1, 1, -99),
  (pg_temp.id('sa', 3), pg_temp.id('ca', 1), pg_temp.id('eq', 13), 'upstreet', 'ZZ Cd SA3', 20, 1, 1, -98);
INSERT INTO public.ninos_fichas (usuario_id, grado) SELECT pg_temp.id('us', n), 1 FROM generate_series(21, 26) AS n;
-- (child, salón, turno, days before D0).
INSERT INTO public.ninos_checkins (nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_at, salida_at)
SELECT pg_temp.id('us', 20 + x.k), pg_temp.id('sa', x.s), pg_temp.id('tu', x.t), pg_temp.id('ca', 1),
       pg_temp.d('d0') - x.dias, gen_random_uuid(), '1234', (pg_temp.d('d0') - x.dias) + TIME '10:00',
       (pg_temp.d('d0') - x.dias) + TIME '11:00'
  FROM (VALUES (1, 1, 2, 14), (1, 1, 2, 0), (2, 1, 2, 0), (3, 2, 2, 0), (3, 2, 3, 0), (4, 2, 2, 7),
               (5, 3, 2, 14), (5, 1, 2, 0), (6, 1, 2, 3), (6, 1, 2, 0)) AS x(k, s, t, dias);

-- ── fixture 4: Próximo Paso (the real taller and node) ───────────────

INSERT INTO public.operating_core_events (id, kind, estado, title, start_date, visibility_scope, metadata)
SELECT pg_temp.id('oc', n), 'workshop', 'active', 'ZZ Cd Evento ' || n, pg_temp.d('h'), 'talleres_crecimiento', '{}'::jsonb
  FROM generate_series(1, 2) AS n;
-- (edición, inicio, cierre, fin as days from H): EP1 abierta, EP2 en curso.
INSERT INTO public.taller_ediciones (
  id, operating_core_event_id, taller_id, tipo, link_type, modalidad_inscripcion, estado,
  nombre_snapshot, sesiones_snapshot, duracion_estimada_minutos_snapshot, modalidad_inscripcion_snapshot,
  fecha_inicio, cierre_inscripcion, fecha_fin
)
SELECT pg_temp.id('ed', x.n), pg_temp.id('oc', x.n), pg_temp.ctx('pp_taller'), 'individual', NULL, 'permanente_custom',
       'abierto', x.nombre, 1, 90, 'permanente_custom', pg_temp.d('h') + x.inicio, pg_temp.d('h') + x.cierre,
       pg_temp.d('h') + x.fin
  FROM (VALUES (1, 'ZZ Cd EP1', 8, 5, 40), (2, 'ZZ Cd EP2', -10, -12, 30)) AS x(n, nombre, inicio, cierre, fin);
INSERT INTO public.talleres_crecimiento_cohortes (id, taller_id, dream_team_equipo_id, edicion, started_at)
SELECT pg_temp.id('co', n), pg_temp.id('ed', n), pg_temp.ctx('pp_nodo'), 'ZZ Cd Cohorte ' || n,
       (pg_temp.d('h') - 10)::timestamptz
  FROM generate_series(1, 2) AS n;
-- (inscripción = participant n, edición, estado).
INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, estado, grupo_id)
SELECT pg_temp.id('in', x.n), pg_temp.id('ed', x.ed), pg_temp.id('co', x.ed), pg_temp.id('us', 40 + x.n), x.estado, NULL
  FROM (VALUES (1, 1, 'pendiente'), (2, 1, 'aprobado'), (3, 1, 'retirado'), (4, 2, 'aprobado'), (5, 2, 'aprobado'),
               (6, 2, 'aprobado'), (7, 2, 'aprobado')) AS x(n, ed, estado);
-- Certificados (their avisos trigger is not under test: replica for this insert).
SET LOCAL session_replication_role = replica;
INSERT INTO public.taller_certificados (id, inscripcion_id, codigo_verificacion, taller_id, persona_id,
                                        nombre_taller_snapshot, nombre_participante_snapshot, fecha_completitud, revocado_at)
SELECT pg_temp.id('ce', x.n), pg_temp.id('in', x.i), 'ZZCD00000000000' || x.n, pg_temp.id('ed', 2), pg_temp.id('us', 40 + x.i),
       'ZZ Cd Taller', 'ZZ CdP U' || (40 + x.i), now() - make_interval(days => x.dias),
       CASE WHEN x.revocado THEN now() END
  FROM (VALUES (1, 4, 0, false), (2, 5, 5, false), (3, 6, 0, true), (4, 7, 40, false)) AS x(n, i, dias, revocado);
SET LOCAL session_replication_role = origin;

-- ── fixture 5: Grupos de Vida ────────────────────────────────────────

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ Cd Seg A'), (pg_temp.id('sg', 2), 'ZZ Cd Seg B'), (pg_temp.id('sg', 3), 'ZZ Cd Seg C');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Cd Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa');
-- Created long ago: they run every week of the window (S8 leaves a group out of the weeks before it existed).
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion)
SELECT pg_temp.id('gr', x.n), 'ZZ Cd G' || x.n, pg_temp.id('te', 1), pg_temp.id('sg', x.sg), x.activo, 'aprobado', false,
       TIMESTAMPTZ '2000-01-01 00:00:00+00'
  FROM (VALUES (1, 1, true), (2, 1, true), (3, 2, true), (4, 1, false), (5, 2, true), (6, 3, true)) AS x(n, sg, activo);
INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 3), pg_temp.id('sg', 1), 'segmento');
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), 'Miembro'::public.enum_rol_grupo, 'activo', pg_temp.d('h') - 100, NULL
  FROM (VALUES (1, 30), (1, 31), (1, 32), (1, 33), (2, 34), (2, 35), (2, 36), (3, 37), (3, 38), (4, 39)) AS m(g, u);
-- (evento, grupo, days before H).
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', e.n), pg_temp.id('gr', e.g), pg_temp.d('h') - e.dias, false, 0
  FROM (VALUES (1, 1, 7), (2, 1, 14), (3, 2, 7), (5, 3, 7), (6, 4, 7)) AS e(n, g, dias);
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia)
SELECT pg_temp.id('ev', a.ev), pg_temp.id('us', a.u), a.p, CASE WHEN a.p THEN 'presente' ELSE 'ausente' END
  FROM (VALUES (1, 30, false), (1, 31, true), (1, 32, true), (1, 33, true), (2, 31, true), (2, 32, false),
               (3, 34, true), (3, 35, false), (3, 36, false), (5, 37, true), (5, 38, true), (6, 39, true)) AS a(ev, u, p);

-- ── a. audience ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: admin gets all four for the whole church',
  $q$SELECT pg_temp.audiencia(1)$q$,
  'dream_team_areas_resumen:iglesia,proximo_paso_resumen:iglesia,ninos_programas_serie:iglesia,'
  || 'gdv_segmentos_resumen:iglesia');
SELECT pg_temp.assert_eq('a2: so does the pastor',
  $q$SELECT pg_temp.audiencia(2)$q$,
  'dream_team_areas_resumen:iglesia,proximo_paso_resumen:iglesia,ninos_programas_serie:iglesia,'
  || 'gdv_segmentos_resumen:iglesia');
SELECT pg_temp.assert_eq('a3: the director general gets the segments only',
  $q$SELECT pg_temp.audiencia(3)$q$,
  'dream_team_areas_resumen:42501 sin_autoridad,proximo_paso_resumen:42501 sin_autoridad,'
  || 'ninos_programas_serie:42501 sin_autoridad,gdv_segmentos_resumen:director_general');
SELECT pg_temp.assert_eq('a4: the Experiencia, Niños and Próximo Paso directors get their ministries, not GdV',
  $q$SELECT pg_temp.audiencia(4) || ' / ' || pg_temp.audiencia(7) || ' / ' || pg_temp.audiencia(8)$q$,
  (SELECT string_agg(x, ' / ')
     FROM (SELECT 'dream_team_areas_resumen:dream_team,proximo_paso_resumen:dream_team,'
                  || 'ninos_programas_serie:dream_team,gdv_segmentos_resumen:42501 sin_autoridad' AS x
             FROM generate_series(1, 3)) s));
SELECT pg_temp.assert_eq('a5: the Dirección de Grupos de Vida reads the segments as direccion_gdv',
  $q$SELECT pg_temp.audiencia(6)$q$,
  'dream_team_areas_resumen:dream_team,proximo_paso_resumen:dream_team,ninos_programas_serie:dream_team,'
  || 'gdv_segmentos_resumen:direccion_gdv');
SELECT pg_temp.assert_eq('a6: a plain member and no session get sin_autoridad everywhere',
  $q$SELECT pg_temp.audiencia(5) || ' / ' || pg_temp.audiencia(NULL)$q$,
  (SELECT string_agg(x, ' / ')
     FROM (SELECT 'dream_team_areas_resumen:42501 sin_autoridad,proximo_paso_resumen:42501 sin_autoridad,'
                  || 'ninos_programas_serie:42501 sin_autoridad,gdv_segmentos_resumen:42501 sin_autoridad' AS x
             FROM generate_series(1, 2)) s));
SELECT pg_temp.assert_eq('a7: staging holds the Próximo Paso taller, its node and the Grupos de Vida root',
  $q$SELECT (pg_temp.ctx('pp_taller') IS NOT NULL) || '|' || (pg_temp.ctx('pp_nodo') IS NOT NULL) || '|'
            || (pg_temp.ctx('gdv_raiz') IS NOT NULL)$q$,
  'true|true|true');

-- ── b/d. Dream Team por área ─────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: the Experiencia director gets his subtree X1 only, depth first, each item counting its subtree',
  $q$SELECT pg_temp.areas(pg_temp.llamar(4, 'SELECT public.dream_team_areas_resumen()'))$q$,
  'Experiencia/0/-:7|5|2|29|2|3|2|1|3|1|33'
  || ';DPS/1/Experiencia:4|2|1|25|2|2|2|1|3|1|33'
  || ';Producción/2/DPS:3|1|1|33|2|2|2|1|3|1|33'
  || ';Niños/1/Experiencia:3|2|0|0|1|1|0|-|-|-|-'
  || ';Salones/2/Niños:3|2|0|0|1|1|0|-|-|-|-');
SELECT pg_temp.assert_eq('d2: … and his X1 row is his own dream_team_pendientes_resumen and cobertura_urgentes',
  $q$SELECT (SELECT concat_ws('|', r ->> 'personas', r ->> 'personas_en_orden', r ->> 'porcentaje_en_orden',
                              r ->> 'sin_cuenta', r ->> 'por_activar', r ->> 'turnos_sin_cubrir')
               FROM jsonb_array_elements(pg_temp.llamar(4, 'SELECT public.dream_team_areas_resumen()') -> 'equipos') r
              WHERE r ->> 'nivel' = '0')
            || ' / '
            || (SELECT concat_ws('|', p ->> 'personas_total', p ->> 'personas_en_orden', p ->> 'porcentaje',
                                 p ->> 'sin_cuenta', p ->> 'por_activar')
                  FROM (SELECT pg_temp.llamar(4, 'SELECT to_jsonb(r) FROM public.dream_team_pendientes_resumen() r') AS p) x)
            || '|' || (pg_temp.llamar(4, 'SELECT to_jsonb(public.dream_team_cobertura_urgentes())'))::text$q$,
  '7|2|29|2|3|1 / 7|2|29|2|3|1');
SELECT pg_temp.assert_eq('d3: the Niños director gets X2-X3 only, with no Dream Team coverage (Niños has its own)',
  $q$SELECT pg_temp.areas(pg_temp.llamar(7, 'SELECT public.dream_team_areas_resumen()'))$q$,
  'Niños/0/-:3|2|0|0|1|1|0|-|-|-|-;Salones/1/Niños:3|2|0|0|1|1|0|-|-|-|-');
SELECT pg_temp.assert_eq('b1: the admin reads X1 as the director and Y1 too (coverage scope without minimums: 0 puestos)',
  $q$SELECT pg_temp.areas(pg_temp.llamar(1, 'SELECT public.dream_team_areas_resumen()'), 'ZZ Cd %')$q$,
  'Experiencia/0/-:7|5|2|29|2|3|2|1|3|1|33'
  || ';DPS/1/Experiencia:4|2|1|25|2|2|2|1|3|1|33'
  || ';Producción/2/DPS:3|1|1|33|2|2|2|1|3|1|33'
  || ';Niños/1/Experiencia:3|2|0|0|1|1|0|-|-|-|-'
  || ';Salones/2/Niños:3|2|0|0|1|1|0|-|-|-|-'
  || ';Otra/0/-:1|1|0|0|1|0|0|0|0|0|-'
  || ';Niños 2/1/Otra:0|0|0|-|0|0|0|-|-|-|-'
  || ';Otra DPS/1/Otra:1|1|0|0|1|0|0|0|0|0|-');
SELECT pg_temp.assert_eq('b2: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('dream_team_areas_resumen')$q$, 'igual');

-- ── b/d. Próximo Paso ────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d4: the Experiencia director (node not his) gets no taller numbers; 11 and 15 lack the mark (14 has it)',
  $q$SELECT pg_temp.llamar(4, 'SELECT public.proximo_paso_resumen()')::text$q$,
  jsonb_build_object('alcance', 'dream_team', 'ediciones', NULL, 'terminados_30_dias', NULL,
                     'voluntarios_sin_marca', 2)::text);
SELECT pg_temp.assert_eq('d5: the Niños director: only X2-X3, where the one por activar has the mark',
  $q$SELECT pg_temp.llamar(7, 'SELECT public.proximo_paso_resumen()')::text$q$,
  jsonb_build_object('alcance', 'dream_team', 'ediciones', NULL, 'terminados_30_dias', NULL,
                     'voluntarios_sin_marca', 0)::text);
SELECT pg_temp.assert_eq('b3: the admin lists EP1 (abierta) with 2 inscritos (pendiente + aprobado), not EP2 (en curso)',
  format($q$WITH j AS (SELECT pg_temp.llamar(1, 'SELECT public.proximo_paso_resumen()') AS j)
            SELECT coalesce((SELECT (x ->> 'fecha_inicio') || ':' || (x ->> 'inscritos')
                               FROM jsonb_array_elements(j.j -> 'ediciones') x WHERE x ->> 'edicion_id' = %L), 'falta')
                   || '/' || (SELECT count(*) FROM jsonb_array_elements(j.j -> 'ediciones') x
                               WHERE x ->> 'edicion_id' = %L)
              FROM j$q$, pg_temp.id('ed', 1), pg_temp.id('ed', 2)),
  to_char(pg_temp.d('h') + 8, 'YYYY-MM-DD') || ':2/0');
SELECT pg_temp.assert_eq('b4: the fixture adds 2 terminados (now, 5 days; not revoked, not 40 days) and 2 voluntarios sin marca',
  $q$SELECT pg_temp.delta(pg_temp.llamar(1, 'SELECT public.proximo_paso_resumen()'), pg_temp.base('pp'),
                          ARRAY['terminados_30_dias', 'voluntarios_sin_marca'])$q$,
  '2|2');
SELECT pg_temp.assert_eq('d6: the Próximo Paso node''s director reads the admin''s taller numbers',
  $q$SELECT jsonb_build_array(a -> 'ediciones', a -> 'terminados_30_dias')
            = jsonb_build_array(p -> 'ediciones', p -> 'terminados_30_dias')
            AND jsonb_typeof(p -> 'ediciones') = 'array'
       FROM (SELECT pg_temp.llamar(1, 'SELECT public.proximo_paso_resumen()') AS a,
                    pg_temp.llamar(8, 'SELECT public.proximo_paso_resumen()') AS p) x$q$,
  'true');
SELECT pg_temp.assert_eq('b5: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('proximo_paso_resumen')$q$, 'igual');

-- ── b/d. Niños por programa ──────────────────────────────────────────

SELECT pg_temp.assert_eq('d7: the Experiencia director: SA1 (waumba) and SA2 (upstreet) per Sunday; primera vez = first check-in ever',
  $q$SELECT pg_temp.prog(pg_temp.llamar(4, 'SELECT public.ninos_programas_serie()'))$q$,
  '2[waumba 4:4:1;upstreet 1:2:1],1[waumba 0:0:0;upstreet 1:1:1],1[waumba 1:1:1;upstreet 0:0:0]'
  || repeat(',0[waumba 0:0:0;upstreet 0:0:0]', 5));
SELECT pg_temp.assert_eq('d8: the Sundays are those of ninos_iglesia_serie; p_semanas 2 gives two',
  $q$SELECT (SELECT string_agg(w ->> 'fecha', ',' ORDER BY o)
               FROM jsonb_array_elements(pg_temp.llamar(4, 'SELECT public.ninos_programas_serie()') -> 'domingos')
                    WITH ORDINALITY AS x(w, o))
            || ' / ' || pg_temp.prog(pg_temp.llamar(4, 'SELECT public.ninos_programas_serie(2)'))$q$,
  (SELECT string_agg(to_char(pg_temp.d('d0') - 7 * k, 'YYYY-MM-DD'), ',' ORDER BY k) FROM generate_series(0, 7) AS k)
  || ' / 2[waumba 4:4:1;upstreet 1:2:1],1[waumba 0:0:0;upstreet 1:1:1]');
SELECT pg_temp.assert_eq('b6: the fixture adds SA3 too for the admin (K5 new at D0-14 in upstreet)',
  $q$SELECT pg_temp.prog_delta(pg_temp.llamar(1, 'SELECT public.ninos_programas_serie()'), pg_temp.base('ninos'))$q$,
  '2[waumba 4:4:1;upstreet 1:2:1],1[waumba 0:0:0;upstreet 1:1:1],2[waumba 1:1:1;upstreet 1:1:1]'
  || repeat(',0[waumba 0:0:0;upstreet 0:0:0]', 5));
SELECT pg_temp.assert_eq('b7: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('ninos_programas_serie')$q$, 'igual');

-- ── b/c. Grupos de Vida por segmento ─────────────────────────────────

SELECT pg_temp.assert_eq('b8: the admin, per group and week over 4 weeks (S8): A 75+50+33 of 8 (G4 inactive), B 100 of 8, C no report 0',
  $q$SELECT pg_temp.segs(pg_temp.llamar(1, 'SELECT public.gdv_segmentos_resumen()'))$q$,
  'Seg A:2:20,Seg B:2:13,Seg C:1:0');
SELECT pg_temp.assert_eq('b9: p_semanas 1 keeps the last complete week (A 75 and 33 → 54, B 100 and 0 → 50); 0 and NULL are bounded',
  $q$SELECT pg_temp.segs(pg_temp.llamar(1, 'SELECT public.gdv_segmentos_resumen(1)')) || ' / '
            || pg_temp.segs(pg_temp.llamar(1, 'SELECT public.gdv_segmentos_resumen(0)')) || ' / '
            || pg_temp.segs(pg_temp.llamar(1, 'SELECT public.gdv_segmentos_resumen(NULL)'))$q$,
  'Seg A:2:54,Seg B:2:50,Seg C:1:0 / Seg A:2:54,Seg B:2:50,Seg C:1:0 / Seg A:2:20,Seg B:2:13,Seg C:1:0');
SELECT pg_temp.assert_eq('c1: the director general gets his segment A and nothing else',
  $q$SELECT (SELECT string_agg(replace(s ->> 'segmento', 'ZZ Cd ', '') || ':' || (s ->> 'grupos') || ':'
                               || coalesce(s ->> 'porcentaje', '-'), ',')
               FROM jsonb_array_elements(pg_temp.llamar(3, 'SELECT public.gdv_segmentos_resumen()') -> 'segmentos') s)$q$,
  'Seg A:2:20');
SELECT pg_temp.assert_eq('c2: the Dirección de Grupos de Vida reads every segment, as the admin',
  $q$SELECT (a -> 'segmentos') = (g -> 'segmentos')
       FROM (SELECT pg_temp.llamar(1, 'SELECT public.gdv_segmentos_resumen()') AS a,
                    pg_temp.llamar(6, 'SELECT public.gdv_segmentos_resumen()') AS g) x$q$,
  'true');
SELECT pg_temp.assert_eq('b10: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('gdv_segmentos_resumen')$q$, 'igual');

-- ── e. counts only ───────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: exact key sets',
  $q$SELECT concat_ws(' ; ',
       pg_temp.claves(ar), pg_temp.claves_filas(ar -> 'equipos'),
       pg_temp.claves(pp), pg_temp.claves_filas(pp -> 'ediciones'),
       pg_temp.claves(n), pg_temp.claves_filas(n -> 'domingos'), pg_temp.claves_filas(n -> 'domingos' -> 0 -> 'por_programa'),
       pg_temp.claves(g), pg_temp.claves_filas(g -> 'segmentos'))
       FROM (SELECT pg_temp.llamar(4, 'SELECT public.dream_team_areas_resumen()') AS ar,
                    pg_temp.llamar(1, 'SELECT public.proximo_paso_resumen()') AS pp,
                    pg_temp.llamar(4, 'SELECT public.ninos_programas_serie()') AS n,
                    pg_temp.llamar(3, 'SELECT public.gdv_segmentos_resumen()') AS g) x$q$,
  'alcance,equipos'
  || ' ; equipo,equipo_id,nivel,padre_id,personas,personas_en_orden,por_activar,por_activar_sin_proximo_paso,'
  || 'porcentaje_cobertura,porcentaje_en_orden,puestos,puestos_cubiertos,servidores_activos,sin_cuenta,turnos_sin_cubrir'
  || ' ; alcance,ediciones,terminados_30_dias,voluntarios_sin_marca ; edicion_id,fecha_inicio,inscritos'
  || ' ; alcance,domingos ; en_receso,fecha,por_programa,primera_vez ; checkins,ninos,primera_vez,programa'
  || ' ; alcance,segmentos ; grupos,porcentaje,segmento,segmento_id');
SELECT pg_temp.assert_eq('e2: no person''s name or id in any payload (admin, DG, directors)',
  $q$WITH p AS (
       SELECT string_agg(pg_temp.llamar(x.n, 'SELECT public.' || x.f || '()')::text, ' ') AS t
         FROM (VALUES (1, 'dream_team_areas_resumen'), (1, 'proximo_paso_resumen'), (1, 'ninos_programas_serie'),
                      (1, 'gdv_segmentos_resumen'), (3, 'gdv_segmentos_resumen'), (4, 'dream_team_areas_resumen'),
                      (4, 'proximo_paso_resumen'), (4, 'ninos_programas_serie'), (6, 'gdv_segmentos_resumen'),
                      (7, 'dream_team_areas_resumen'), (8, 'proximo_paso_resumen')) AS x(n, f))
     SELECT (p.t LIKE '%"error"%' OR p.t LIKE '%ZZ CdP%' OR p.t LIKE '%"nombre"%' OR p.t LIKE '%"apellido"%'
             OR EXISTS (SELECT 1 FROM generate_series(1, 47) AS n WHERE p.t LIKE '%' || pg_temp.id('us', n) || '%'))::text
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
        AND p.proname IN ('copiloto_equipos_pendientes', 'dream_team_areas_resumen', 'proximo_paso_resumen',
                          'ninos_programas_serie', 'gdv_segmentos_resumen')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'copiloto_equipos_pendientes||t|s|search_path=""|f|f|f'
  || ' ; dream_team_areas_resumen||t|s|search_path=""|t|f|f'
  || ' ; gdv_segmentos_resumen|p_semanas integer|t|s|search_path=""|t|f|f'
  || ' ; ninos_programas_serie|p_semanas integer|t|s|search_path=""|t|f|f'
  || ' ; proximo_paso_resumen||t|s|search_path=""|t|f|f');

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
       FROM unnest(ARRAY['dream_team_areas_resumen', 'gdv_segmentos_resumen', 'ninos_programas_serie',
                         'proximo_paso_resumen']) AS f$q$,
  'dream_team_areas_resumen:42501,gdv_segmentos_resumen:42501,ninos_programas_serie:42501,proximo_paso_resumen:42501');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_cd_failures);
END;
$$;
