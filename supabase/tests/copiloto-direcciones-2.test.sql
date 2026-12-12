-- T5 (odd/tasks/copiloto.md, S4-S5, remaining data) — migration
-- 20261208430000_copiloto_direcciones_2.sql: gdv_iglesia_salud with the
-- direccion_gdv audience, uno_a_uno_segmentos_resumen and
-- talleres_por_taller_resumen.
--
-- Covers:
--   a. Audience: admin and pastor get all three ('iglesia'); the director
--      general GdV health only ('director_general', unchanged); the Dirección
--      de Grupos de Vida (director grant on the Grupos de Vida root) GdV
--      health and 1 a 1 per segmento ('direccion_gdv') and Talleres
--      ('dream_team'); someone who is both director general and Dirección de
--      GdV keeps 'director_general' in GdV health (additive) and reads 1 a 1
--      per segmento as 'direccion_gdv'; the Conexión director Talleres only
--      ('dream_team'); a plain member and a call without session get
--      sin_autoridad (42501) from all three.
--   b. GdV health: the director general's payload is the one of
--      20261208410000 (his segment only); the Dirección de GdV reads exactly
--      the admin's payload but alcance, with and without p_segmento.
--   c. 1 a 1 per segmento: the Dirección de GdV counts his own chain per
--      segmento (atrasados first) and once in totales, which match his
--      uno_a_uno_iglesia_resumen; the admin counts every leader of the
--      fixture segments, including the directors general; a Dirección de GdV
--      without a GdV chain gets nothing (never widened).
--   d. Talleres per taller: the Conexión director gets his talleres only
--      (grupos activos, participantes aprobados, asistencia without
--      no_aplica nor cancelled sesiones nor cancelled grupos); with nobody in
--      two talleres, participantes add up to his talleres_iglesia_resumen
--      inscritos_activos (both count distinct persons since 20261208450000;
--      copiloto-conteos-distintos covers a person in two talleres); the admin
--      also gets the other dirección's taller; a taller with no active grupo
--      is not listed.
--   e. Counts only: exact key sets; no person's name or id in any payload.
--   f. Catalog: definer, stable, empty search_path, one signature; EXECUTE for
--      authenticated only (the helper for nobody); anon gets 42501.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state is written as the connection role. Before the migration the cases of
-- the two new RPCs fail (42883) and so do those of the Dirección de GdV in
-- GdV health (42501), RED; a4 (a check of the fixture), b1, b5 and the
-- director general's parts of a1 stay green (they pin the existing behavior).
-- Staging must hold the Grupos de Vida root (a4).
--
-- Dates: H = talleres_hoy() (H - 7 is in the last complete week).
--
-- People (usuario n, «ZZ Cd2P»; account for 1-7):
--   1 ADMIN · 2 PASTOR · 3 DG (director-general, segment A) · 4 CON
--   (dream_team.direct on X1 Conexión) · 5 MIEMBRO · 6 GDV
--   (dream_team.direct on the Grupos de Vida root; director general of A and
--   B in who leads whom, without the role) · 7 DUAL (director-general role,
--   segment C, and dream_team.direct on the Grupos de Vida root) · 20 DE-A ·
--   21 DE-B (directores de etapa) · 22 L1 (G1) · 23 L2 (G2) · 24 L3 (G3) ·
--   30-35 GdV members · 41-49 talleres participants P1-P9.
-- Grupos de Vida: segments A (G1, G2), B (G3, G4), C (no group). Last
--   complete week: G1 2/3 presentes · G2 1/3 · G3 3/3 · G4 no report.
--   Who leads whom: DG and GDV → DE-A; GDV → DE-B; DE-A → L1, L2; DE-B → L3;
--   each Lx → its members. 1 a 1: DE-A → L1 and L1 → member realizado an
--   hour ago; L2 → member agendado in three days.
-- Tree: X1 Conexión → X2 Talleres (TA) → X3 Taller B (TB), X4 Taller D (TD);
--   Y1 Otra → Y2 Talleres 2 (TC). A taller has its own equipo
--   (talleres_dream_team_equipo_id_uniq: one taller per equipo); each cohorte
--   is on its taller's equipo.
-- Talleres (grupo: inscripciones; sesiones with marks):
--   TA: TGA1 activo: P1, P2 aprobado, P3 retirado; s1 P1 presente, P2
--   ausente; s2 P1, P2 presente; s3 P1 no_aplica. TGA2 activo: P4 aprobado;
--   s1 P4 ausente; s2 cancelada P4 presente. TGA3 cancelado: P5 aprobado; s1
--   P5 presente. TB: TGB1 activo: P6 aprobado, no sesión; P7 pendiente sin
--   grupo. TC: TGC1 activo: P8, P9 aprobado; s1 P8 presente, P9 ausente.
--   TD: TGD1 cancelado only.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cd2_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_cd2_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cd2_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0b30000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'eq' THEN 'a004' WHEN 'sg' THEN 'a007'
                       WHEN 'te' THEN 'a008' WHEN 'gr' THEN 'a009' WHEN 'sl' THEN 'a00a' WHEN 'ev' THEN 'a00b'
                       WHEN 'ta' THEN 'a011' WHEN 'oc' THEN 'a012' WHEN 'ed' THEN 'a013' WHEN 'co' THEN 'a014'
                       WHEN 'tg' THEN 'a015' WHEN 'in' THEN 'a016' WHEN 'uo' THEN 'a019' WHEN 'ts' THEN 'a01a' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v::date FROM t_cd2_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT v::uuid FROM t_cd2_ctx WHERE k = p_k;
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

-- The three RPCs called without arguments by person p_n:
-- 'fn:alcance' or 'fn:SQLSTATE message', comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.audiencia(p_n int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_fn text;
  v_r jsonb;
  v_out text[] := ARRAY[]::text[];
BEGIN
  FOREACH v_fn IN ARRAY ARRAY['gdv_iglesia_salud', 'uno_a_uno_segmentos_resumen', 'talleres_por_taller_resumen'] LOOP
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

-- p without its alcance (to compare two audiences' data).
CREATE OR REPLACE FUNCTION pg_temp.datos(p jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p ELSE p - 'alcance' END;
$$;

-- 1 a 1: the fixture segments in payload order, 'segmento:lideres:al_dia:atrasados'
-- («ZZ Cd2 » cut), 'none' without any.
CREATE OR REPLACE FUNCTION pg_temp.segs(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE coalesce((
    SELECT string_agg(replace(s ->> 'segmento', 'ZZ Cd2 ', '') || ':' || (s ->> 'lideres') || ':' || (s ->> 'al_dia')
                      || ':' || (s ->> 'atrasados'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'segmentos') WITH ORDINALITY AS x(s, o)
     WHERE s ->> 'segmento' LIKE 'ZZ Cd2 %'), 'none') END;
$$;

-- 1 a 1: 'lideres|al_dia|atrasados' of totales.
CREATE OR REPLACE FUNCTION pg_temp.tot(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text
              ELSE concat_ws('|', p -> 'totales' ->> 'lideres', p -> 'totales' ->> 'al_dia',
                             p -> 'totales' ->> 'atrasados') END;
$$;

-- Talleres: the fixture talleres in payload order, 'taller:grupos:participantes:asistencia'
-- («ZZ Cd2 » cut, NULL = '-'), 'none' without any.
CREATE OR REPLACE FUNCTION pg_temp.talls(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE coalesce((
    SELECT string_agg(replace(t ->> 'taller', 'ZZ Cd2 ', '') || ':' || (t ->> 'grupos') || ':' || (t ->> 'participantes')
                      || ':' || coalesce(t ->> 'asistencia', '-'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'talleres') WITH ORDINALITY AS x(t, o)
     WHERE t ->> 'taller' LIKE 'ZZ Cd2 %'), 'none') END;
$$;

-- ── fixture 1: people and roles (as the connection role) ─────────────

INSERT INTO t_cd2_ctx (k, v) VALUES
  ('h', public.talleres_hoy()::text),
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1));

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-cd2-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 7) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 7 THEN pg_temp.id('au', n) END, 'ZZ Cd2P', 'U' || n,
       CASE WHEN n <= 7 THEN 'zz-cd2-' || n || '@example.test' END,
       '98763' || lpad(n::text, 3, '0'), '0414779' || lpad(n::text, 4, '0'), DATE '1990-05-17',
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM (SELECT generate_series(1, 7) UNION ALL SELECT generate_series(20, 24)
        UNION ALL SELECT generate_series(30, 35) UNION ALL SELECT generate_series(41, 49)) AS s(n);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'pastor'), (3, 'director-general'), (7, 'director-general')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

-- ── fixture 2: Dream Team tree and grants ────────────────────────────

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Cd2 Conexión'), (2, 1, 'talleres_crecimiento', 'ZZ Cd2 Talleres'),
               (3, 2, 'talleres_crecimiento', 'ZZ Cd2 Taller B'), (4, 2, 'talleres_crecimiento', 'ZZ Cd2 Taller D'),
               (11, 0, 'experiencia', 'ZZ Cd2 Otra'), (12, 11, 'talleres_crecimiento', 'ZZ Cd2 Talleres 2'))
       AS v(n, p, experiencia, label);

-- Only the grants the fixture needs.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 49) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', x.n), 'dream_team.direct', 'dream_team', 'equipo', x.scope::text
  FROM (VALUES (4, pg_temp.id('eq', 1)), (6, pg_temp.ctx('gdv_raiz')), (7, pg_temp.ctx('gdv_raiz'))) AS x(n, scope)
 -- A missing staging root must never become a global (NULL scope) grant; a4 reports it.
 WHERE x.scope IS NOT NULL;

-- ── fixture 3: Grupos de Vida and 1 a 1 ──────────────────────────────

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ Cd2 Seg A'), (pg_temp.id('sg', 2), 'ZZ Cd2 Seg B'), (pg_temp.id('sg', 3), 'ZZ Cd2 Seg C');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Cd2 Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa');
-- Created long ago: they run every week of the window (S8 leaves a group out of the weeks before it existed).
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion)
SELECT pg_temp.id('gr', x.n), 'ZZ Cd2 G' || x.n, pg_temp.id('te', 1), pg_temp.id('sg', x.sg), true, 'aprobado', false,
       TIMESTAMPTZ '2000-01-01 00:00:00+00'
  FROM (VALUES (1, 1), (2, 1), (3, 2), (4, 2)) AS x(n, sg);
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 20), 'director_etapa'),
  (pg_temp.id('sl', 2), pg_temp.id('sg', 2), pg_temp.id('us', 21), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1)), (pg_temp.id('sl', 1), pg_temp.id('gr', 2)),
  (pg_temp.id('sl', 2), pg_temp.id('gr', 3));
INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 3), pg_temp.id('sg', 1), 'segmento'),
  (pg_temp.id('us', 6), pg_temp.id('sg', 1), 'segmento'),
  (pg_temp.id('us', 6), pg_temp.id('sg', 2), 'segmento'),
  (pg_temp.id('us', 7), pg_temp.id('sg', 3), 'segmento');
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, 'activo', pg_temp.d('h') - 100, NULL
  FROM (VALUES (1, 22, 'Líder'), (1, 30, 'Miembro'), (1, 31, 'Miembro'),
               (2, 23, 'Líder'), (2, 32, 'Miembro'), (2, 33, 'Miembro'),
               (3, 24, 'Líder'), (3, 34, 'Miembro'), (3, 35, 'Miembro')) AS m(g, u, rol);
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', g), pg_temp.id('gr', g), pg_temp.d('h') - 7, false, 0 FROM generate_series(1, 3) AS g;
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia)
SELECT pg_temp.id('ev', a.ev), pg_temp.id('us', a.u), a.p, CASE WHEN a.p THEN 'presente' ELSE 'ausente' END
  FROM (VALUES (1, 22, true), (1, 30, true), (1, 31, false),
               (2, 23, true), (2, 32, false), (2, 33, false),
               (3, 24, true), (3, 34, true), (3, 35, true)) AS a(ev, u, p);

-- (1 a 1, estado, hours from now, líder, dirigido).
INSERT INTO public.uno_a_uno (id, estado, fecha_hora, realizado_en)
SELECT pg_temp.id('uo', x.n), x.estado, now() + make_interval(hours => x.horas),
       CASE WHEN x.estado = 'realizado' THEN now() + make_interval(hours => x.horas) END
  FROM (VALUES (1, 'realizado', -1), (2, 'realizado', -1), (3, 'agendado', 72)) AS x(n, estado, horas);
INSERT INTO public.uno_a_uno_personas (uno_a_uno_id, usuario_id, lado)
SELECT pg_temp.id('uo', x.n), pg_temp.id('us', x.u), x.lado
  FROM (VALUES (1, 20, 'lider'), (1, 22, 'dirigido'), (2, 22, 'lider'), (2, 30, 'dirigido'),
               (3, 23, 'lider'), (3, 32, 'dirigido')) AS x(n, u, lado);

-- ── fixture 4: Talleres ──────────────────────────────────────────────

INSERT INTO public.talleres (id, slug, nombre, dream_team_equipo_id, tipo, vinculo, regimen, cadencia_dias, cierre_inscripcion_offset_dias)
SELECT pg_temp.id('ta', x.n), 'zz-cd2-' || x.n, 'ZZ Cd2 Taller ' || x.letra, pg_temp.id('eq', x.equipo), 'individual', NULL,
       'cadencia', 7, -3
  FROM (VALUES (1, 'A', 2), (2, 'B', 3), (3, 'C', 12), (4, 'D', 4)) AS x(n, letra, equipo);
INSERT INTO public.operating_core_events (id, kind, estado, title, start_date, visibility_scope, metadata)
SELECT pg_temp.id('oc', n), 'workshop', 'active', 'ZZ Cd2 Evento ' || n, pg_temp.d('h'), 'talleres_crecimiento', '{}'::jsonb
  FROM generate_series(1, 4) AS n;
-- Edición n of taller n, en curso.
INSERT INTO public.taller_ediciones (
  id, operating_core_event_id, taller_id, tipo, link_type, modalidad_inscripcion, estado,
  nombre_snapshot, sesiones_snapshot, duracion_estimada_minutos_snapshot, modalidad_inscripcion_snapshot,
  fecha_inicio, cierre_inscripcion, fecha_fin
)
SELECT pg_temp.id('ed', n), pg_temp.id('oc', n), pg_temp.id('ta', n), 'individual', NULL, 'permanente_custom', 'abierto',
       'ZZ Cd2 E' || n, 6, 90, 'permanente_custom', pg_temp.d('h') - 20, pg_temp.d('h') - 22, pg_temp.d('h') + 30
  FROM generate_series(1, 4) AS n;
INSERT INTO public.talleres_crecimiento_cohortes (id, taller_id, dream_team_equipo_id, edicion, started_at)
SELECT pg_temp.id('co', x.n), pg_temp.id('ed', x.n), pg_temp.id('eq', x.equipo), 'ZZ Cd2 Cohorte ' || x.n,
       (pg_temp.d('h') - 20)::timestamptz
  FROM (VALUES (1, 2), (2, 3), (3, 12), (4, 4)) AS x(n, equipo);
INSERT INTO public.taller_grupos (id, cohorte_id, nombre, capacidad, estado)
SELECT pg_temp.id('tg', x.n), pg_temp.id('co', x.co), 'ZZ Cd2 ' || x.nombre, 20, x.estado
  FROM (VALUES (1, 1, 'TGA1', 'activo'), (2, 1, 'TGA2', 'activo'), (3, 1, 'TGA3', 'cancelado'),
               (4, 2, 'TGB1', 'activo'), (5, 3, 'TGC1', 'activo'), (6, 4, 'TGD1', 'cancelado')) AS x(n, co, nombre, estado);
-- (inscripción = participant n, edición, estado, grupo).
INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, estado, grupo_id)
SELECT pg_temp.id('in', x.n), pg_temp.id('ed', x.ed), pg_temp.id('co', x.ed), pg_temp.id('us', 40 + x.n), x.estado,
       CASE WHEN x.g IS NULL THEN NULL ELSE pg_temp.id('tg', x.g) END
  FROM (VALUES (1, 1, 'aprobado', 1), (2, 1, 'aprobado', 1), (3, 1, 'retirado', 1), (4, 1, 'aprobado', 2),
               (5, 1, 'aprobado', 3), (6, 2, 'aprobado', 4), (7, 2, 'pendiente', NULL), (8, 3, 'aprobado', 5),
               (9, 3, 'aprobado', 5)) AS x(n, ed, estado, g);
-- (sesión, grupo, número, days before H); new sesiones start programada.
INSERT INTO public.taller_sesiones (id, grupo_id, numero, fecha_programada, estado)
SELECT pg_temp.id('ts', x.n), pg_temp.id('tg', x.g), x.numero, pg_temp.d('h') - x.dias, 'programada'
  FROM (VALUES (1, 1, 1, 14), (2, 1, 2, 7), (3, 1, 3, 0), (4, 2, 1, 7), (5, 2, 2, 0), (6, 3, 1, 7), (7, 5, 1, 7))
       AS x(n, g, numero, dias);
UPDATE public.taller_sesiones SET estado = 'cancelada' WHERE id = pg_temp.id('ts', 5);
-- (sesión, inscripción, estado).
INSERT INTO public.taller_asistencias (sesion_id, inscripcion_id, persona_id, estado)
SELECT pg_temp.id('ts', x.s), pg_temp.id('in', x.i), pg_temp.id('us', 40 + x.i), x.estado
  FROM (VALUES (1, 1, 'presente'), (1, 2, 'ausente'), (2, 1, 'presente'), (2, 2, 'presente'), (3, 1, 'no_aplica'),
               (4, 4, 'ausente'), (5, 4, 'presente'), (6, 5, 'presente'), (7, 8, 'presente'), (7, 9, 'ausente'))
       AS x(s, i, estado);

-- ── a. audience ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: admin and pastor get all three for the whole church; the DG GdV health only',
  $q$SELECT pg_temp.audiencia(1) || ' / ' || pg_temp.audiencia(2) || ' / ' || pg_temp.audiencia(3)$q$,
  'gdv_iglesia_salud:iglesia,uno_a_uno_segmentos_resumen:iglesia,talleres_por_taller_resumen:iglesia / '
  || 'gdv_iglesia_salud:iglesia,uno_a_uno_segmentos_resumen:iglesia,talleres_por_taller_resumen:iglesia / '
  || 'gdv_iglesia_salud:director_general,uno_a_uno_segmentos_resumen:42501 sin_autoridad,'
  || 'talleres_por_taller_resumen:42501 sin_autoridad');
SELECT pg_temp.assert_eq('a2: the Dirección de GdV reads GdV as direccion_gdv; the dual keeps director_general in GdV health',
  $q$SELECT pg_temp.audiencia(6) || ' / ' || pg_temp.audiencia(7)$q$,
  'gdv_iglesia_salud:direccion_gdv,uno_a_uno_segmentos_resumen:direccion_gdv,talleres_por_taller_resumen:dream_team / '
  || 'gdv_iglesia_salud:director_general,uno_a_uno_segmentos_resumen:direccion_gdv,'
  || 'talleres_por_taller_resumen:dream_team');
SELECT pg_temp.assert_eq('a3: the Conexión director gets Talleres only; a plain member and no session nothing',
  $q$SELECT pg_temp.audiencia(4) || ' / ' || pg_temp.audiencia(5) || ' / ' || pg_temp.audiencia(NULL)$q$,
  'gdv_iglesia_salud:42501 sin_autoridad,uno_a_uno_segmentos_resumen:42501 sin_autoridad,'
  || 'talleres_por_taller_resumen:dream_team'
  || (SELECT string_agg(x, '')
        FROM (SELECT ' / gdv_iglesia_salud:42501 sin_autoridad,uno_a_uno_segmentos_resumen:42501 sin_autoridad,'
                     || 'talleres_por_taller_resumen:42501 sin_autoridad' AS x
                FROM generate_series(1, 2)) s));
SELECT pg_temp.assert_eq('a4: staging holds the Grupos de Vida root',
  $q$SELECT (pg_temp.ctx('gdv_raiz') IS NOT NULL)::text$q$, 'true');

-- ── b. Grupos de Vida health ─────────────────────────────────────────

SELECT pg_temp.assert_eq('b1: the director general still gets his segment A only: G1 sano, G2 en riesgo; 67 % and 33 % → 50 (S8)',
  $q$SELECT pg_temp.gdv_tot(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud()')) || ' / '
            || pg_temp.gdv_sem(pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud(2)'))$q$,
  'director_general|2|1|0|1 / 50:3:2,0:0:0');
SELECT pg_temp.assert_eq('b2: the Dirección de GdV reads exactly the admin''s payload but alcance (default and p_semanas 3)',
  $q$SELECT (pg_temp.datos(pg_temp.llamar(6, 'SELECT public.gdv_iglesia_salud()'))
             = pg_temp.datos(pg_temp.llamar(1, 'SELECT public.gdv_iglesia_salud()')))::text || '|'
            || (pg_temp.datos(pg_temp.llamar(6, 'SELECT public.gdv_iglesia_salud(3)'))
                = pg_temp.datos(pg_temp.llamar(1, 'SELECT public.gdv_iglesia_salud(3)')))::text || '|'
            || coalesce(pg_temp.llamar(6, 'SELECT public.gdv_iglesia_salud()') ->> 'error', 'ok')$q$,
  'true|true|ok');
SELECT pg_temp.assert_eq('b3: p_segmento narrows the Dirección de GdV to any segment: B (G3 sano 100 %, G4 sin reporte 0 % → 50), A',
  format($q$SELECT pg_temp.gdv_tot(pg_temp.llamar(6, %L)) || ' / ' || pg_temp.gdv_sem(pg_temp.llamar(6, %L))
              || ' / ' || pg_temp.gdv_tot(pg_temp.llamar(6, %L))$q$,
         format('SELECT public.gdv_iglesia_salud(8, %L::uuid)', pg_temp.id('sg', 2)),
         format('SELECT public.gdv_iglesia_salud(1, %L::uuid)', pg_temp.id('sg', 2)),
         format('SELECT public.gdv_iglesia_salud(8, %L::uuid)', pg_temp.id('sg', 1))),
  'direccion_gdv|2|1|1|0 / 50:3:1 / direccion_gdv|2|1|0|1');
SELECT pg_temp.assert_eq('b4: … the admin''s numbers for B',
  format($q$SELECT (pg_temp.datos(pg_temp.llamar(6, %1$L)) = pg_temp.datos(pg_temp.llamar(1, %1$L)))::text$q$,
         format('SELECT public.gdv_iglesia_salud(8, %L::uuid)', pg_temp.id('sg', 2))),
  'true');
SELECT pg_temp.assert_eq('b5: the dual (director general of C, Dirección de GdV) keeps his DG scope: C has no group',
  $q$SELECT pg_temp.gdv_tot(pg_temp.llamar(7, 'SELECT public.gdv_iglesia_salud()'))$q$,
  'director_general|0|0|0|0');
SELECT pg_temp.assert_eq('b6: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('gdv_iglesia_salud')$q$, 'igual');

-- ── c. 1 a 1 per segmento ────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: the Dirección de GdV''s chain: B (DE-B, L3 atrasados) first, A (DE-A, L1 al día; L2 atrasado)',
  $q$SELECT pg_temp.segs(j) || ' / ' || pg_temp.tot(j)
       FROM (SELECT pg_temp.llamar(6, 'SELECT public.uno_a_uno_segmentos_resumen()') AS j) x$q$,
  'Seg B:2:0:2,Seg A:3:2:1 / 5|2|3');
SELECT pg_temp.assert_eq('c2: … only fixture segments, and totales are his uno_a_uno_iglesia_resumen',
  $q$SELECT jsonb_array_length(j -> 'segmentos') || ' / '
            || pg_temp.tot(j) || ' = '
            || concat_ws('|', u ->> 'lideres', u ->> 'al_dia', u ->> 'atrasados')
       FROM (SELECT pg_temp.llamar(6, 'SELECT public.uno_a_uno_segmentos_resumen()') AS j,
                    pg_temp.llamar(6, 'SELECT public.uno_a_uno_iglesia_resumen()') AS u) x$q$,
  '2 / 5|2|3 = 5|2|3');
SELECT pg_temp.assert_eq('c3: the admin counts every leader of the fixture segments, the directors general included',
  $q$SELECT pg_temp.segs(pg_temp.llamar(1, 'SELECT public.uno_a_uno_segmentos_resumen()'))$q$,
  'Seg A:5:2:3,Seg B:3:0:3');
SELECT pg_temp.assert_eq('c4: a Dirección de GdV without a GdV chain gets no segment (never widened)',
  $q$SELECT pg_temp.llamar(7, 'SELECT public.uno_a_uno_segmentos_resumen()')::text$q$,
  jsonb_build_object('alcance', 'direccion_gdv', 'totales', jsonb_build_object('lideres', 0, 'al_dia', 0, 'atrasados', 0),
                     'segmentos', '[]'::jsonb)::text);
SELECT pg_temp.assert_eq('c5: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('uno_a_uno_segmentos_resumen')$q$, 'igual');

-- ── d. Talleres per taller ───────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: the Conexión director: TA 2 grupos, 3 participantes, 3 of 5; TB without marks; TD not listed',
  $q$SELECT pg_temp.talls(j) || ' / ' || coalesce(j ->> 'asistencia', '-') || ' / ' || jsonb_array_length(j -> 'talleres')
       FROM (SELECT pg_temp.llamar(4, 'SELECT public.talleres_por_taller_resumen()') AS j) x$q$,
  'Taller A:2:3:60,Taller B:1:1:- / 60 / 2');
SELECT pg_temp.assert_eq('d2: … with nobody in two talleres, his participantes add up to his talleres_iglesia_resumen inscritos_activos',
  $q$SELECT (SELECT sum((t ->> 'participantes')::int) FROM jsonb_array_elements(j -> 'talleres') t)::text || ' = '
            || (r ->> 'inscritos_activos')
       FROM (SELECT pg_temp.llamar(4, 'SELECT public.talleres_por_taller_resumen()') AS j,
                    pg_temp.llamar(4, 'SELECT public.talleres_iglesia_resumen()') AS r) x$q$,
  '4 = 4');
SELECT pg_temp.assert_eq('d3: the admin also gets TC of the other dirección',
  $q$SELECT pg_temp.talls(pg_temp.llamar(1, 'SELECT public.talleres_por_taller_resumen()'))$q$,
  'Taller A:2:3:60,Taller B:1:1:-,Taller C:1:2:50');
SELECT pg_temp.assert_eq('d4: the Dirección de GdV (another subtree) gets none of them',
  $q$SELECT pg_temp.talls(pg_temp.llamar(6, 'SELECT public.talleres_por_taller_resumen()'))$q$,
  'none');
SELECT pg_temp.assert_eq('d5: the pastor reads what the admin reads',
  $q$SELECT pg_temp.igual('talleres_por_taller_resumen')$q$, 'igual');

-- ── e. counts only ───────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: exact key sets (GdV health por_semana adds grupos_activos, S8)',
  $q$SELECT concat_ws(' ; ',
       pg_temp.claves(g), pg_temp.claves(g -> 'totales'), pg_temp.claves_filas(g -> 'por_semana'),
       pg_temp.claves(d), pg_temp.claves(d -> 'totales'), pg_temp.claves_filas(d -> 'por_semana'),
       pg_temp.claves(u), pg_temp.claves(u -> 'totales'), pg_temp.claves_filas(u -> 'segmentos'),
       pg_temp.claves(t), pg_temp.claves_filas(t -> 'talleres'))
       FROM (SELECT pg_temp.llamar(6, 'SELECT public.gdv_iglesia_salud()') AS g,
                    pg_temp.llamar(3, 'SELECT public.gdv_iglesia_salud()') AS d,
                    pg_temp.llamar(6, 'SELECT public.uno_a_uno_segmentos_resumen()') AS u,
                    pg_temp.llamar(4, 'SELECT public.talleres_por_taller_resumen()') AS t) x$q$,
  'alcance,por_semana,totales ; en_riesgo,grupos,requieren_atencion,sanos ; en_receso,grupos_activos,grupos_con_reporte,porcentaje,presentes,reunidos_en_receso,semana'
  || ' ; alcance,por_semana,totales ; en_riesgo,grupos,requieren_atencion,sanos ; en_receso,grupos_activos,grupos_con_reporte,porcentaje,presentes,reunidos_en_receso,semana'
  || ' ; alcance,segmentos,totales ; al_dia,atrasados,lideres ; al_dia,atrasados,lideres,segmento,segmento_id'
  || ' ; alcance,asistencia,talleres ; asistencia,grupos,participantes,taller,taller_id');
SELECT pg_temp.assert_eq('e2: no person''s name or id in any payload (admin, DG, directors)',
  $q$WITH p AS (
       SELECT string_agg(pg_temp.llamar(x.n, 'SELECT public.' || x.f || '()')::text, ' ') AS t
         FROM (VALUES (1, 'gdv_iglesia_salud'), (1, 'uno_a_uno_segmentos_resumen'), (1, 'talleres_por_taller_resumen'),
                      (3, 'gdv_iglesia_salud'), (4, 'talleres_por_taller_resumen'), (6, 'gdv_iglesia_salud'),
                      (6, 'uno_a_uno_segmentos_resumen'), (7, 'uno_a_uno_segmentos_resumen')) AS x(n, f))
     SELECT (p.t LIKE '%"error"%' OR p.t LIKE '%ZZ Cd2P%' OR p.t LIKE '%"nombre"%' OR p.t LIKE '%"apellido"%'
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
        AND p.proname IN ('copiloto_es_direccion_gdv', 'gdv_iglesia_salud', 'uno_a_uno_segmentos_resumen',
                          'talleres_por_taller_resumen')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'copiloto_es_direccion_gdv||t|s|search_path=""|f|f|f'
  || ' ; gdv_iglesia_salud|p_semanas integer, p_segmento uuid|t|s|search_path=""|t|f|f'
  || ' ; talleres_por_taller_resumen||t|s|search_path=""|t|f|f'
  || ' ; uno_a_uno_segmentos_resumen||t|s|search_path=""|t|f|f');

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
       FROM unnest(ARRAY['gdv_iglesia_salud', 'talleres_por_taller_resumen', 'uno_a_uno_segmentos_resumen']) AS f$q$,
  'gdv_iglesia_salud:42501,talleres_por_taller_resumen:42501,uno_a_uno_segmentos_resumen:42501');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_cd2_failures);
END;
$$;
