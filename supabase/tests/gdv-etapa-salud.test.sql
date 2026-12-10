-- T1 (odd/tasks/director-etapa.md, S1 and S5) — gdv_etapa_salud(p_semanas),
-- migration 20261208320000_gdv_etapa_salud.sql: the health of the groups
-- linked to the caller as director de etapa, counts only.
--
-- Covers:
--   a. Scope: DE1 gets only the running groups linked to her etapas (G1 and
--      G2 through SL1, G7 through SL3; G1 is linked through both and comes
--      once), not G3 (same segment, linked to DE2), nor her inactive (G4),
--      eliminado (G5) or ended-temporada (G6) groups, whose visitors and new
--      members stay out of the totals. DE2 gets only G3.
--   b. Counts per group, per complete week (most recent first): porcentaje =
--      presentes / marks of the week's events (a «no hubo reunión» event is a
--      report without attendance, its marks ignored; the current week is not
--      a complete week), con_reporte, semanas_sin_reporte (consecutive from
--      the last week), baja_asistencia (last week < 50), visitantes_semana
--      (conteo_visitantes of events dated today - 6 .. today: today - 7 is
--      out) and nuevos_semana (current members assigned on or after
--      today - 6: today - 7, a member who left and an inactive one are out).
--      The week's «semana» is its Monday. Totals add them up.
--   c. p_semanas: default 4; 2 gives two weeks (and bounds
--      semanas_sin_reporte); 0 gives 1; 100 gives 12.
--   d. Exact key sets (top, group, week, totales); no person's name or id.
--   e. A member without links, an admin without links and a call without
--      session get {"grupos": [], "totales": all 0}.
--   f. Catalog: one integer parameter, definer, stable, empty search_path;
--      authenticated may execute, anon and PUBLIC may not; anon gets 42501.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. The function is called
-- under SET LOCAL ROLE authenticated with request.jwt.claim.sub set to the
-- fixture auth id. Before the migration every case fails (42883, RED).
--
-- Dates: H = public.talleres_hoy() (the function's day). H - 7, H - 14 and
-- H - 28 always fall in complete weeks 1, 2 and 4; H - 21 in week 3.
--
-- People (usuario n = auth n, fictitious "ZZ EsP"):
--   1 DE1 (SL1 in segment S1, SL3 in S2) · 2 DE2 (SL2 in S1) · 3 NADA,
--   Miembro of G1 · 4 ADM, admin without links · 10-28 members.
-- Groups ("ZZ EsG Gn", temporada T running unless said):
--   G1 S1 ← SL1, SL3. Marks: H-7 3/4 (5 visitors), H-14 1/2, H-28 «no hubo
--      reunión» with 1 mark, H-6 2 visitors and no marks, H 3 visitors and
--      0/2 marks. Members 10-13 and 3 old; 14 at H-2, 15 at H-6, 16 at H-7,
--      17 at H-1 who left, 18 at H-1 inactive.
--   G2 S1 ← SL1. H-7 1/3.
--   G3 S1 ← SL2. H-7 2/2, H 9 visitors. 25 new at H-3.
--   G4 S1 ← SL1, inactive: H 50 visitors, 26 new at H-1.
--   G5 S1 ← SL1, eliminado: H 30 visitors.
--   G6 S1 ← SL1, temporada ended: H 40 visitors.
--   G7 S2 ← SL3. H-21 2/2.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_es_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_es_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e7de0000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'de01' WHEN 'us' THEN 'de02' WHEN 'gr' THEN 'de03'
                       WHEN 'sg' THEN 'de04' WHEN 'te' THEN 'de05' WHEN 'sl' THEN 'de06'
                       WHEN 'ev' THEN 'de07' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.hoy() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT public.talleres_hoy();
$$;

-- What public.gdv_etapa_salud(...) returns to person p_n (NULL = no session) as
-- authenticated; without p_semanas the default is used. {"error": SQLSTATE} on
-- error.
CREATE OR REPLACE FUNCTION pg_temp.salud(p_n int, p_semanas int DEFAULT NULL, p_con_semanas boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_res jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', CASE WHEN p_n IS NULL THEN '' ELSE pg_temp.id('au', p_n)::text END, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  IF p_con_semanas THEN
    v_res := public.gdv_etapa_salud(p_semanas);
  ELSE
    v_res := public.gdv_etapa_salud();
  END IF;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN jsonb_build_object('error', SQLSTATE);
END;
$$;

-- One 'Gn|weeks|semanas_sin_reporte|baja|visitantes|nuevos|id ok' per group
-- (weeks = 'porcentaje:con_reporte' most recent first, '-' for null), groups
-- joined with ' ; ', '' for none; the error object as text.
CREATE OR REPLACE FUNCTION pg_temp.grupos(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE coalesce(string_agg(
           concat_ws('|', replace(g ->> 'nombre', 'ZZ EsG ', ''),
                     (SELECT string_agg(coalesce(w ->> 'porcentaje', '-') || ':' || (w ->> 'con_reporte'), ',' ORDER BY o)
                        FROM jsonb_array_elements(g -> 'asistencia') WITH ORDINALITY AS x(w, o)),
                     g ->> 'semanas_sin_reporte', g ->> 'baja_asistencia', g ->> 'visitantes_semana',
                     g ->> 'nuevos_semana',
                     CASE WHEN (g ->> 'grupo_id')::uuid = pg_temp.id('gr', right(g ->> 'nombre', 1)::int)
                          THEN 'id ok' ELSE 'id ' || (g ->> 'grupo_id') END),
           ' ; ' ORDER BY o), '') END
    FROM jsonb_array_elements(CASE WHEN p ? 'error' THEN '[]'::jsonb ELSE p -> 'grupos' END) WITH ORDINALITY AS y(g, o);
$$;

-- 'grupos|con_baja_asistencia|sin_reporte|visitantes_semana|nuevos_semana'.
CREATE OR REPLACE FUNCTION pg_temp.totales(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text
              ELSE concat_ws('|', p -> 'totales' ->> 'grupos', p -> 'totales' ->> 'con_baja_asistencia',
                             p -> 'totales' ->> 'sin_reporte', p -> 'totales' ->> 'visitantes_semana',
                             p -> 'totales' ->> 'nuevos_semana') END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-es-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 4) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 4 THEN pg_temp.id('au', n) END, 'ZZ EsP', 'P' || n,
       'zz-es-' || n || '@example.test', 'Soltero', 'Femenino'
  FROM (SELECT generate_series(1, 4) UNION ALL SELECT generate_series(10, 28)) AS s(n);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 4), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ EsG Segmento 1'),
  (pg_temp.id('sg', 2), 'ZZ EsG Segmento 2');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ EsG Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ EsG Temporada pasada', DATE '2000-01-01', DATE '2001-12-31', false, 'finalizada');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado)
SELECT pg_temp.id('gr', x.n), 'ZZ EsG G' || x.n, pg_temp.id('te', x.te), pg_temp.id('sg', x.sg), x.activo, 'aprobado', x.eliminado
  FROM (VALUES (1, 1, 1, true, false), (2, 1, 1, true, false), (3, 1, 1, true, false), (4, 1, 1, false, false),
               (5, 1, 1, true, true), (6, 2, 1, true, false), (7, 1, 2, true, false)) AS x(n, te, sg, activo, eliminado);

INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 1), 'director_etapa'),
  (pg_temp.id('sl', 2), pg_temp.id('sg', 1), pg_temp.id('us', 2), 'director_etapa'),
  (pg_temp.id('sl', 3), pg_temp.id('sg', 2), pg_temp.id('us', 1), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id)
SELECT pg_temp.id('sl', l.sl), pg_temp.id('gr', l.g)
  FROM (VALUES (1, 1), (1, 2), (1, 4), (1, 5), (1, 6), (3, 1), (3, 7), (2, 3)) AS l(sl, g);

-- Members: (group, usuario, rol, estado, days before H assigned, left).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, m.estado,
       pg_temp.hoy() - m.dias, CASE WHEN m.salio THEN now() END
  FROM (VALUES (1, 10, 'Líder', 'activo', 100, false), (1, 11, 'Miembro', 'activo', 100, false),
               (1, 12, 'Miembro', 'activo', 100, false), (1, 13, 'Miembro', 'activo', 100, false),
               (1, 3, 'Miembro', 'activo', 100, false),
               (1, 14, 'Miembro', 'activo', 2, false), (1, 15, 'Miembro', 'activo', 6, false),
               (1, 16, 'Miembro', 'activo', 7, false), (1, 17, 'Miembro', 'activo', 1, true),
               (1, 18, 'Miembro', 'inactivo', 1, false),
               (2, 20, 'Líder', 'activo', 100, false), (2, 21, 'Miembro', 'activo', 100, false),
               (2, 22, 'Miembro', 'activo', 100, false),
               (3, 23, 'Líder', 'activo', 100, false), (3, 24, 'Miembro', 'activo', 100, false),
               (3, 25, 'Miembro', 'activo', 3, false),
               (4, 26, 'Miembro', 'activo', 1, false),
               (7, 27, 'Líder', 'activo', 100, false), (7, 28, 'Miembro', 'activo', 100, false))
       AS m(g, u, rol, estado, dias, salio);

-- Events: (event, group, days before H, no_hubo_reunion, conteo_visitantes).
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', e.ev), pg_temp.id('gr', e.g), pg_temp.hoy() - e.dias, e.no_hubo, e.vis
  FROM (VALUES (1, 1, 7, false, 5), (2, 1, 14, false, 0), (3, 1, 28, true, 0), (4, 1, 0, false, 3),
               (11, 1, 6, false, 2),
               (5, 2, 7, false, 0),
               (6, 3, 7, false, 0), (7, 3, 0, false, 9),
               (8, 4, 0, false, 50), (9, 6, 0, false, 40), (12, 5, 0, false, 30),
               (10, 7, 21, false, 0)) AS e(ev, g, dias, no_hubo, vis);

INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia)
SELECT pg_temp.id('ev', a.ev), pg_temp.id('us', a.u), a.p, CASE WHEN a.p THEN 'presente' ELSE 'ausente' END
  FROM (VALUES (1, 10, true), (1, 11, true), (1, 12, true), (1, 13, false),
               (2, 10, true), (2, 11, false),
               (3, 10, false),
               (4, 10, false), (4, 11, false),
               (5, 20, true), (5, 21, false), (5, 22, false),
               (6, 23, true), (6, 24, true),
               (10, 27, true), (10, 28, true)) AS a(ev, u, p);

SELECT pg_temp.assert_eq('fixture: groups as name:activo:eliminado:temporada ended',
  $q$SELECT string_agg(g.nombre || ':' || g.activo || ':' || g.eliminado || ':' || (t.fecha_fin < CURRENT_DATE), ' ' ORDER BY g.nombre)
       FROM public.grupos g JOIN public.temporadas t ON t.id = g.temporada_id
      WHERE g.nombre LIKE 'ZZ EsG G%'$q$,
  'ZZ EsG G1:true:false:false ZZ EsG G2:true:false:false ZZ EsG G3:true:false:false ZZ EsG G4:false:false:false '
  || 'ZZ EsG G5:true:true:false ZZ EsG G6:true:false:true ZZ EsG G7:true:false:false');

-- ── a/b. scope and counts ────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1/b1: DE1 gets G1, G2 and G7 (G1 once) with their weekly attendance and counts',
  $q$SELECT pg_temp.grupos(pg_temp.salud(1))$q$,
  'G1|75:true,50:true,-:false,-:true|0|false|5|2|id ok'
  || ' ; G2|33:true,-:false,-:false,-:false|0|true|0|0|id ok'
  || ' ; G7|-:false,-:false,100:true,-:false|2|false|0|0|id ok');
SELECT pg_temp.assert_eq('a2/b2: DE1 totals leave out G3, G4, G5 and G6',
  $q$SELECT pg_temp.totales(pg_temp.salud(1))$q$, '3|1|1|5|2');
SELECT pg_temp.assert_eq('a3: DE2 gets only G3',
  $q$SELECT pg_temp.grupos(pg_temp.salud(2)) || ' / ' || pg_temp.totales(pg_temp.salud(2))$q$,
  'G3|100:true,-:false,-:false,-:false|0|false|9|1|id ok / 1|0|0|9|1');
SELECT pg_temp.assert_eq('b3: «semana» is the Monday of each complete week, most recent first',
  $q$SELECT string_agg(w ->> 'semana', ',' ORDER BY o)
       FROM jsonb_array_elements(pg_temp.salud(1) -> 'grupos' -> 0 -> 'asistencia') WITH ORDINALITY AS x(w, o)$q$,
  (SELECT string_agg(to_char(date_trunc('week', pg_temp.hoy()::timestamp)::date - 7 * k, 'YYYY-MM-DD'), ',' ORDER BY k)
     FROM generate_series(1, 4) AS k));

-- ── c. p_semanas ─────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: p_semanas 2 gives two weeks and bounds semanas_sin_reporte',
  $q$SELECT pg_temp.grupos(pg_temp.salud(1, 2, true))$q$,
  'G1|75:true,50:true|0|false|5|2|id ok'
  || ' ; G2|33:true,-:false|0|true|0|0|id ok'
  || ' ; G7|-:false,-:false|2|false|0|0|id ok');
SELECT pg_temp.assert_eq('c2: p_semanas 0 gives 1 week, 100 gives 12',
  $q$SELECT jsonb_array_length(pg_temp.salud(1, 0, true) -> 'grupos' -> 0 -> 'asistencia') || '/'
            || jsonb_array_length(pg_temp.salud(1, 100, true) -> 'grupos' -> 0 -> 'asistencia')$q$,
  '1/12');

-- ── d. contract ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: exact key sets (top / group / week / totales)',
  $q$WITH j AS (SELECT pg_temp.salud(1) AS j)
     SELECT (SELECT string_agg(k, ',' ORDER BY k) FROM j, jsonb_object_keys(j.j) AS k) || ' / '
         || (SELECT string_agg(DISTINCT k, ',' ORDER BY k) FROM j, jsonb_array_elements(j.j -> 'grupos') g, jsonb_object_keys(g) AS k) || ' / '
         || (SELECT string_agg(DISTINCT k, ',' ORDER BY k)
               FROM j, jsonb_array_elements(j.j -> 'grupos') g, jsonb_array_elements(g -> 'asistencia') w, jsonb_object_keys(w) AS k) || ' / '
         || (SELECT string_agg(k, ',' ORDER BY k) FROM j, jsonb_object_keys(j.j -> 'totales') AS k)$q$,
  'grupos,totales / asistencia,baja_asistencia,grupo_id,nombre,nuevos_semana,semanas_sin_reporte,visitantes_semana'
  || ' / con_reporte,porcentaje,semana / con_baja_asistencia,grupos,nuevos_semana,sin_reporte,visitantes_semana');
SELECT pg_temp.assert_eq('d2: no person''s name or id in the result',
  $q$WITH j AS (SELECT pg_temp.salud(1)::text AS t)
     SELECT (j.t LIKE '%error%' OR j.t LIKE '%ZZ EsP%'
             OR EXISTS (SELECT 1 FROM generate_series(1, 28) AS n WHERE j.t LIKE '%' || pg_temp.id('us', n) || '%'))::text
       FROM j$q$,
  'false');

-- ── e. nothing to show ───────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: a member without links, an admin without links and no session get the empty result',
  $q$SELECT pg_temp.salud(3)::text || ' / ' || pg_temp.salud(4)::text || ' / ' || pg_temp.salud(NULL)::text$q$,
  (SELECT string_agg(x, ' / ') FROM (SELECT '{"grupos": [], "totales": {"grupos": 0, "sin_reporte": 0, "nuevos_semana": 0, "visitantes_semana": 0, "con_baja_asistencia": 0}}'::jsonb::text AS x
                                      FROM generate_series(1, 3)) s));

-- ── f. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('f1: one integer parameter, definer, stable, empty search_path, grants',
  $q$SELECT concat_ws('|', pg_get_function_identity_arguments(p.oid), p.prosecdef, p.provolatile,
                      array_to_string(p.proconfig, ','),
                      has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                      has_function_privilege('anon', p.oid, 'EXECUTE'),
                      EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))
       FROM pg_proc p WHERE p.oid = 'public.gdv_etapa_salud(integer)'::regprocedure$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'p_semanas integer|t|s|search_path=""|t|f|f');

CREATE OR REPLACE FUNCTION pg_temp.como_anon() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  SET LOCAL ROLE anon;
  PERFORM public.gdv_etapa_salud();
  RESET ROLE;
  RETURN 'executed';
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN SQLSTATE;
END;
$$;
SELECT pg_temp.assert_eq('f2: anon cannot execute', $q$SELECT pg_temp.como_anon()$q$, '42501');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_es_failures);
END;
$$;
