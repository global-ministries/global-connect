-- Legacy screens T1 (odd/tasks/legacy-screens-anti-ai.md, S1: "Weekly report
-- \"Grupos con Reunión\" shows \"/ 0\": SUM over no rows returns NULL →
-- COALESCE the numerator") — migration
-- 20261214100000_reporte_semanal_conteos_sin_null.sql:
-- obtener_reporte_semanal_asistencia returns 0, never NULL, for
-- kpis_globales.total_reuniones_registradas and total_grupos_con_reunion.
--
-- Covers (kpis as 'reuniones|grupos_con_reunion|grupos_activos', a JSON null
-- printed 'null'):
--   n. A normal week keeps its figures (n1 p_incluir_todos = false, n2 true):
--      pins that the COALESCE moves nothing when there are rows.
--   r. A week where every visible group is in receso (r1, r2) and a caller
--      with no visible active group (r3): 0|0|0. RED on 20261208480000:
--      'null|null|0' (SUM over no rows).
--   e. Active groups without any meeting: p_incluir_todos = false (e1) 0|0|2,
--      RED on 20261208480000 'null|0|2'; p_incluir_todos = true (e2) 0|0|2
--      already (pins it).
--
-- Run against STAGING, after applying 20261214100000, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state is written as the connection role.
--
-- Dates are fixed in 2001 so no staging receso touches them (a0): N =
-- 2001-03-05 (normal week), E = 2001-03-12 (no meeting), R = 2001-03-19 (Seg
-- in receso, the fixture's own segment only). Every event is on a weekday of
-- its week.
--
-- People (usuario n, «ZZ RsnP», apellido 'U' || n; account for 1-2):
--   1 DE (director de etapa of G1, G2) · 2 DG0 (director-general without
--   segments: no visible group) · 3-5 GdV members.
-- Grupos de Vida (Seg 1): G1 (u3, u4) week N: Wed u3 present, u4 absent; Fri
--   both present. G2 (u5) week N: Wed u5 present.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_rsn_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_rsn_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0b80000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'b001' WHEN 'us' THEN 'b002' WHEN 'sg' THEN 'b007' WHEN 'te' THEN 'b008'
                       WHEN 'gr' THEN 'b009' WHEN 'ev' THEN 'b00b' WHEN 'sl' THEN 'b00d' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- What p_sql returns to person p_n as authenticated; {"error": SQLSTATE,
-- "msg": SQLERRM} on error. p_sql must not call pg_temp.
CREATE OR REPLACE FUNCTION pg_temp.llamar(p_n int, p_sql text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_res jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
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

-- Person p_n's weekly report of the week of p_dia (p_incluir_todos = p_todos), kpis
-- 'reuniones|grupos_con_reunion|grupos_activos' ('null' for a JSON null), the error otherwise.
CREATE OR REPLACE FUNCTION pg_temp.conteos(p_n int, p_dia date, p_todos boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := pg_temp.llamar(p_n, format('SELECT public.obtener_reporte_semanal_asistencia(%L::uuid, %L::date, %L::boolean)',
                                        pg_temp.id('au', p_n), p_dia, p_todos));
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  RETURN concat_ws('|', coalesce(p -> 'kpis_globales' ->> 'total_reuniones_registradas', 'null'),
                   coalesce(p -> 'kpis_globales' ->> 'total_grupos_con_reunion', 'null'),
                   coalesce(p -> 'kpis_globales' ->> 'total_grupos_activos', 'null'));
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

SELECT pg_temp.assert_eq('a0: staging holds no Grupos de Vida receso from 2001-02-26 to 2001-03-25',
  $q$SELECT count(*)::text FROM public.recesos r
      WHERE r.ambito = 'grupos_vida' AND r.fecha_inicio <= DATE '2001-03-25' AND r.fecha_fin >= DATE '2001-02-26'$q$,
  '0');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-rsn-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 2) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 2 THEN pg_temp.id('au', n) END, 'ZZ RsnP', 'U' || n,
       CASE WHEN n <= 2 THEN 'zz-rsn-' || n || '@example.test' END,
       '98769' || lpad(n::text, 3, '0'), '0414784' || lpad(n::text, 4, '0'), DATE '1990-05-17',
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM generate_series(1, 5) AS n;

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 2), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'director-general';

-- Only what the fixture grants.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 5) n);

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Rsn Seg 1');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Rsn Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion)
SELECT pg_temp.id('gr', n), 'ZZ Rsn G' || n, pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
       DATE '2000-01-01'::timestamptz
  FROM generate_series(1, 2) AS n;
-- DE: director de etapa of G1 and G2 (the roles trigger gives director-etapa).
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 1), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id)
SELECT pg_temp.id('sl', 1), pg_temp.id('gr', n) FROM generate_series(1, 2) AS n;
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), 'Miembro'::public.enum_rol_grupo, 'activo', DATE '2001-01-01', NULL
  FROM (VALUES (1, 3), (1, 4), (2, 5)) AS m(g, u);
-- Week N only: G1 on Wednesday and Friday, G2 on Wednesday.
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes) VALUES
  (pg_temp.id('ev', 1), pg_temp.id('gr', 1), DATE '2001-03-07', false, 0),
  (pg_temp.id('ev', 2), pg_temp.id('gr', 1), DATE '2001-03-09', false, 0),
  (pg_temp.id('ev', 3), pg_temp.id('gr', 2), DATE '2001-03-07', false, 0);
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia)
SELECT pg_temp.id('ev', a.ev), pg_temp.id('us', a.u), a.p, CASE WHEN a.p THEN 'presente' ELSE 'ausente' END
  FROM (VALUES (1, 3, true), (1, 4, false), (2, 3, true), (2, 4, true), (3, 5, true)) AS a(ev, u, p);
-- Week R: the fixture's segment in receso the whole week (gdv_semana_en_receso: >= 4 days).
INSERT INTO public.recesos (ambito, fecha_inicio, fecha_fin, motivo, segmento_id) VALUES
  ('grupos_vida', DATE '2001-03-19', DATE '2001-03-25', 'ZZ Rsn receso', pg_temp.id('sg', 1));

SELECT pg_temp.assert_eq('a1: DE holds director-etapa, DG0 director-general',
  $q$SELECT string_agg(u.apellido || ':' || rs.nombre_interno, ' ' ORDER BY u.apellido)
       FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
       JOIN public.usuarios u ON u.id = ur.usuario_id
      WHERE u.nombre = 'ZZ RsnP' AND rs.nombre_interno IN ('director-etapa', 'director-general')$q$,
  'U1:director-etapa U2:director-general');

-- ── n. a normal week keeps its figures ───────────────────────────────

SELECT pg_temp.assert_eq('n1: DE, week N, p_incluir_todos = false: 3 meetings, 2 groups with a meeting, 2 active',
  $q$SELECT pg_temp.conteos(1, DATE '2001-03-05', false)$q$, '3|2|2');
SELECT pg_temp.assert_eq('n2: DE, week N, p_incluir_todos = true: same counts',
  $q$SELECT pg_temp.conteos(1, DATE '2001-03-05', true)$q$, '3|2|2');

-- ── r. no active group that week: 0, not NULL ────────────────────────

SELECT pg_temp.assert_eq('r1: DE, week R (every visible group in receso), p_incluir_todos = true: 0|0|0',
  $q$SELECT pg_temp.conteos(1, DATE '2001-03-19', true)$q$, '0|0|0');
SELECT pg_temp.assert_eq('r2: DE, week R (every visible group in receso), p_incluir_todos = false: 0|0|0',
  $q$SELECT pg_temp.conteos(1, DATE '2001-03-19', false)$q$, '0|0|0');
SELECT pg_temp.assert_eq('r3: DG0 (no visible active group), week N: 0|0|0',
  $q$SELECT pg_temp.conteos(2, DATE '2001-03-05', true)$q$, '0|0|0');

-- ── e. active groups without any meeting ─────────────────────────────

SELECT pg_temp.assert_eq('e1: DE, week E, p_incluir_todos = false: 0 meetings (not NULL), 0 groups with a meeting, 2 active',
  $q$SELECT pg_temp.conteos(1, DATE '2001-03-12', false)$q$, '0|0|2');
SELECT pg_temp.assert_eq('e2: DE, week E, p_incluir_todos = true: 0|0|2',
  $q$SELECT pg_temp.conteos(1, DATE '2001-03-12', true)$q$, '0|0|2');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_rsn_failures);
END;
$$;
