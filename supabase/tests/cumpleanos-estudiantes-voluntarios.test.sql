-- T3 (odd/tasks/ninos-estudiantes-rol.md, S6) — proximos_cumpleanos_mis_personas(p_dias)
-- with tipo 'estudiante' and 'voluntario'
-- (20261208310000_cumpleanos_estudiantes_voluntarios.sql).
--
-- Covers:
--   s. estudiante: a student (active miembro) sees the other active miembros
--      of their own group, contexto the group; not another group, not a
--      visitante, not a retired membership, not a person without birth date,
--      never themselves. A visitante sees nobody.
--   l. leader: an active lider with a current period sees the miembros of the
--      group they lead; a closed period gives nobody.
--   h. higher roles, by estudiantes_nivel_en_campus: the entrenador sees every
--      group of their sub-área in their campus, not another sub-área nor
--      another campus; a dream_team.direct on Estudiantes sees every sub-área
--      of their campus, not another campus.
--   v. voluntario: an active servicio sees the other active servicios of the
--      same equipo, contexto the equipo label; not another equipo, not a
--      servicio en_pausa; a caller whose only servicio is en_pausa sees
--      nobody. A dream_team.direct on an area sees the active volunteers of
--      its active subtree, not an archived equipo nor another area. p_dias
--      bounds it (60 lets the far one in).
--   g. grupo_vida unchanged: the caller's Grupo de Vida rows are as before;
--      a person who comes by two tipos gets one row per tipo.
--   n. no role, a session without a person: no row.
--   e. signature, result columns (no birth date or year), definer, stable,
--      empty search_path, grants unchanged; every proxima is within
--      [today, today + p_dias]; anon gets 42501.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. The function is called
-- under SET LOCAL ROLE authenticated with request.jwt.claim.sub set to the
-- fixture auth id. Before the migration (only grupo_vida rows) the s, l, h
-- and v cases fail (RED).
--
-- People (usuario n = auth n, fictitious "ZZ Cv", apellido = tag; students
-- born today + 5 fifteen years ago, everyone else thirty years ago):
--   1 EST1  miembro of G1                    2 EST2  miembro of G1
--   3 EST3  visitante of G1                  4 EST4  miembro of G2
--   5 EST5  retired miembro of G1            6 EST6  miembro of G3 (Inside Out)
--   7 EST7  miembro of G9 (campus C2)        8 EST8  miembro of G1, no birth date
--  10 LID   lider of Transit › Chicas, current period of G1
--  11 LIDX  lider of Transit › Chicas, closed period of G2
--  12 ENT   entrenador of Transit › Chicas
--  13 COORD dream_team.direct on ZZ Cv Estudiantes
--  14 NADA  no role
--  20 VOLA  Sonido, activo; Miembro of GV1    21 VOLB  Sonido, activo; Miembro of GV1
--  22 VOLC  Luces, activo                     23 VOLD  Sonido, en_pausa
--  24 VOLE  Hospitalidad, activo              25 DIR   director of Producción + dream_team.direct on it
--  26 VOLP  Sonido, only en_pausa             27 VOLF  Sonido, activo, birthday today + 45
--  28 VOLX  Archivada (inactive equipo under Producción), activo
--  30 GVO   Miembro of GV1 only
-- Everyone in campus C1 except EST7 (C2). Tree: 1 Experiencia › 2 Estudiantes ›
-- 3 Transit (6 Grupos de Chicas) | 4 Inside Out (8 Grupos de Chicas);
-- 10 Producción › 11 Sonido | 12 Luces | 15 Archivada (inactive); 14 Hospitalidad.
-- Groups: G1, G2 Transit › Chicas C1; G3 Inside Out › Chicas C1; G9 Transit › Chicas C2.
-- Grupo de Vida GV1 (running temporada): VOLA, VOLB, GVO.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cv_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cv_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e8c50000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c501' WHEN 'us' THEN 'c502' WHEN 'ca' THEN 'c503' WHEN 'eq' THEN 'c504'
                       WHEN 'ro' THEN 'c505' WHEN 'se' THEN 'c506' WHEN 'gr' THEN 'c507' WHEN 'gv' THEN 'c508'
                       WHEN 'sg' THEN 'c509' WHEN 'te' THEN 'c50a' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.hoy() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (now() AT TIME ZONE 'America/Caracas')::date;
$$;

-- What public.proximos_cumpleanos_mis_personas(p_dias) returns to person p_n
-- as authenticated, only the rows of p_tipo (NULL: every row), one
-- 'apellido|contexto|actual|tipo|hoy+N' per row by apellido and tipo, joined
-- with ' ; '; '' for no row, 'error <SQLSTATE>' on error.
CREATE OR REPLACE FUNCTION pg_temp.cumpleanos(p_n int, p_tipo text DEFAULT NULL, p_dias int DEFAULT 30)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_hoy date := pg_temp.hoy();
  v_res text;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(string_agg(
           concat_ws('|', r.apellido, coalesce(r.contexto, ''), r.actual::text, coalesce(r.tipo, ''),
                     'hoy+' || (r.proxima - v_hoy)),
           ' ; ' ORDER BY r.apellido, r.tipo), '')
    INTO v_res
    FROM public.proximos_cumpleanos_mis_personas(p_dias) r
   WHERE p_tipo IS NULL OR r.tipo = p_tipo;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- Whether person p_n gets rows with p_dias and every one is within [today, today + p_dias]: 'true' / 'false'.
CREATE OR REPLACE FUNCTION pg_temp.en_rango(p_n int, p_dias int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_hoy date := pg_temp.hoy();
  v_res boolean;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) > 0 AND bool_and(r.proxima BETWEEN v_hoy AND v_hoy + p_dias)
    INTO v_res
    FROM public.proximos_cumpleanos_mis_personas(p_dias) r;
  RESET ROLE;
  RETURN v_res::text;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ Cv Campus 1', 'ZZCV1'),
  (pg_temp.id('ca', 2), 'ZZ Cv Campus 2', 'ZZCV2');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-cv-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 20, 21, 22, 23, 24, 25, 26, 27, 28, 30]) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', p.n), pg_temp.id('au', p.n), 'ZZ Cv', p.tag, 'zz-cv-' || p.n || '@example.test', 'Soltero', 'Femenino',
       CASE WHEN p.n = 8 THEN NULL
            WHEN p.n < 10 THEN ((pg_temp.hoy() + 5) - interval '15 years')::date
            WHEN p.n = 27 THEN ((pg_temp.hoy() + 45) - interval '30 years')::date
            ELSE ((pg_temp.hoy() + 5) - interval '30 years')::date END
  FROM (VALUES (1, 'EST1'), (2, 'EST2'), (3, 'EST3'), (4, 'EST4'), (5, 'EST5'), (6, 'EST6'), (7, 'EST7'), (8, 'EST8'),
               (10, 'LID'), (11, 'LIDX'), (12, 'ENT'), (13, 'COORD'), (14, 'NADA'),
               (20, 'VOLA'), (21, 'VOLB'), (22, 'VOLC'), (23, 'VOLD'), (24, 'VOLE'), (25, 'DIR'), (26, 'VOLP'),
               (27, 'VOLF'), (28, 'VOLX'), (30, 'GVO')) AS p(n, tag);
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', CASE WHEN n = 7 THEN 2 ELSE 1 END), true
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 20, 21, 22, 23, 24, 25, 26, 27, 28, 30]) AS n
ON CONFLICT DO NOTHING;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, v.activo
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Cv Experiencia', true), (2, 1, 'estudiantes', 'ZZ Cv Estudiantes', true),
               (3, 2, 'estudiantes', 'ZZ Cv Transit', true), (4, 2, 'estudiantes', 'ZZ Cv Inside Out', true),
               (6, 3, 'estudiantes', 'Grupos de Chicas', true), (8, 4, 'estudiantes', 'Grupos de Chicas', true),
               (10, 0, 'dps', 'ZZ Cv Producción', true), (11, 10, 'dps', 'ZZ Cv Sonido', true),
               (12, 10, 'dps', 'ZZ Cv Luces', true), (15, 10, 'dps', 'ZZ Cv Archivada', false),
               (14, 0, 'dps', 'ZZ Cv Hospitalidad', true)) AS v(n, p, experiencia, label, activo);
INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 6), 'lider', 'lider', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 6), 'entrenador', 'lider', true),
  (pg_temp.id('ro', 10), pg_temp.id('eq', 10), 'Director', 'director', true),
  (pg_temp.id('ro', 11), pg_temp.id('eq', 11), 'Voluntario', 'voluntario', true),
  (pg_temp.id('ro', 12), pg_temp.id('eq', 12), 'Voluntario', 'voluntario', true),
  (pg_temp.id('ro', 14), pg_temp.id('eq', 14), 'Voluntario', 'voluntario', true),
  (pg_temp.id('ro', 15), pg_temp.id('eq', 15), 'Voluntario', 'voluntario', true);

-- Servicio n belongs to person n: (equipo, rol, estado).
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', v.n), pg_temp.id('us', v.n), pg_temp.id('eq', v.e), pg_temp.id('ro', v.r), v.est::public.dream_team_estado,
       timestamptz '2020-01-01 12:00+00' + make_interval(mins => v.n), 'admin_asignacion'
  FROM (VALUES (10, 6, 1, 'activo'), (11, 6, 1, 'activo'), (12, 6, 2, 'activo'),
               (20, 11, 11, 'activo'), (21, 11, 11, 'activo'), (22, 12, 12, 'activo'), (23, 11, 11, 'en_pausa'),
               (24, 14, 14, 'activo'), (25, 10, 10, 'activo'), (26, 11, 11, 'en_pausa'), (27, 11, 11, 'activo'),
               (28, 15, 15, 'activo')) AS v(n, e, r, est);

-- Only the grants the fixture needs.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 30) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 13), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 25), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 10)::text);

INSERT INTO public.estudiantes_escala (campus_id, numero, etiqueta, ambito_id)
SELECT pg_temp.id('ca', c), n, n || 'º', pg_temp.id('eq', CASE WHEN n <= 3 THEN 3 ELSE 4 END)
  FROM generate_series(1, 2) AS c, generate_series(1, 6) AS n;
INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'ZZ Cv G1', 1),
  (pg_temp.id('gr', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'ZZ Cv G2', 2),
  (pg_temp.id('gr', 3), pg_temp.id('ca', 1), pg_temp.id('eq', 8), 'ZZ Cv G3', 4),
  (pg_temp.id('gr', 9), pg_temp.id('ca', 2), pg_temp.id('eq', 6), 'ZZ Cv G9', 1);
INSERT INTO public.estudiantes_grupo_lideres (grupo_id, servicio_id, desde, hasta, cerrado_por) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('se', 10), timestamptz '2026-01-01 12:00+00', NULL, NULL),
  (pg_temp.id('gr', 2), pg_temp.id('se', 11), timestamptz '2025-01-01 12:00+00', timestamptz '2025-06-01 12:00+00', pg_temp.id('us', 13));
INSERT INTO public.estudiantes_grupo_miembros (grupo_id, persona_id, estado, desde, activo, retirado_at)
SELECT pg_temp.id('gr', v.g), pg_temp.id('us', v.n), v.estado, DATE '2026-01-04', v.activo,
       CASE WHEN NOT v.activo THEN now() END
  FROM (VALUES (1, 1, 'miembro', true), (1, 2, 'miembro', true), (1, 3, 'visitante', true), (2, 4, 'miembro', true),
               (1, 5, 'miembro', false), (3, 6, 'miembro', true), (9, 7, 'miembro', true),
               (1, 8, 'miembro', true)) AS v(g, n, estado, activo);

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Cv Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Cv TN', pg_temp.hoy(), pg_temp.hoy() + 100, true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gv', 1), 'ZZ Cv GV1', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false);
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gv', 1), pg_temp.id('us', n), 'Miembro'::public.enum_rol_grupo, 'activo', pg_temp.hoy() - 60, NULL
  FROM unnest(ARRAY[20, 21, 30]) AS n;

-- ── s. estudiante: the student ───────────────────────────────────────

SELECT pg_temp.assert_eq('s1: a student sees the other miembros of their group, not another group, a visitante, a retired one nor one without birth date',
  $q$SELECT pg_temp.cumpleanos(1, 'estudiante')$q$,
  'EST2|ZZ Cv G1|true|estudiante|hoy+5');
SELECT pg_temp.assert_eq('s2: the classmate sees the caller back',
  $q$SELECT pg_temp.cumpleanos(2, 'estudiante')$q$,
  'EST1|ZZ Cv G1|true|estudiante|hoy+5');
SELECT pg_temp.assert_eq('s3: a visitante sees nobody',
  $q$SELECT pg_temp.cumpleanos(3)$q$,
  '');
SELECT pg_temp.assert_eq('s4: a student alone in their group sees nobody',
  $q$SELECT pg_temp.cumpleanos(7)$q$,
  '');

-- ── l. leader ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('l1: the leader sees the miembros of the group they lead, not another group',
  $q$SELECT pg_temp.cumpleanos(10, 'estudiante')$q$,
  'EST1|ZZ Cv G1|true|estudiante|hoy+5 ; EST2|ZZ Cv G1|true|estudiante|hoy+5');
SELECT pg_temp.assert_eq('l2: a closed leader period gives no student',
  $q$SELECT pg_temp.cumpleanos(11, 'estudiante')$q$,
  '');

-- ── h. higher roles in scope ─────────────────────────────────────────

SELECT pg_temp.assert_eq('h1: the entrenador sees every group of their sub-área in their campus, not Inside Out nor campus 2',
  $q$SELECT pg_temp.cumpleanos(12, 'estudiante')$q$,
  'EST1|ZZ Cv G1|true|estudiante|hoy+5 ; EST2|ZZ Cv G1|true|estudiante|hoy+5 ; EST4|ZZ Cv G2|true|estudiante|hoy+5');
SELECT pg_temp.assert_eq('h2: a direct on Estudiantes sees every sub-área of their campus, not campus 2',
  $q$SELECT pg_temp.cumpleanos(13, 'estudiante')$q$,
  'EST1|ZZ Cv G1|true|estudiante|hoy+5 ; EST2|ZZ Cv G1|true|estudiante|hoy+5 ; '
  || 'EST4|ZZ Cv G2|true|estudiante|hoy+5 ; EST6|ZZ Cv G3|true|estudiante|hoy+5');
SELECT pg_temp.assert_eq('h3: a Dream Team director of another area sees no student',
  $q$SELECT pg_temp.cumpleanos(25, 'estudiante')$q$,
  '');

-- ── v. voluntario ────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('v1: a volunteer sees the active teammates of their equipo, not another equipo nor one en_pausa',
  $q$SELECT pg_temp.cumpleanos(20, 'voluntario')$q$,
  'VOLB|ZZ Cv Sonido|true|voluntario|hoy+5');
SELECT pg_temp.assert_eq('v2: p_dias 60 adds the teammate whose birthday is in 45 days',
  $q$SELECT pg_temp.cumpleanos(20, 'voluntario', 60)$q$,
  'VOLB|ZZ Cv Sonido|true|voluntario|hoy+5 ; VOLF|ZZ Cv Sonido|true|voluntario|hoy+45');
SELECT pg_temp.assert_eq('v3: a volunteer alone in their equipo sees nobody',
  $q$SELECT pg_temp.cumpleanos(24)$q$,
  '');
SELECT pg_temp.assert_eq('v4: a servicio en_pausa sees no teammate',
  $q$SELECT pg_temp.cumpleanos(26)$q$,
  '');
SELECT pg_temp.assert_eq('v5: the area director sees the active volunteers of their subtree, not an archived equipo nor another area',
  $q$SELECT pg_temp.cumpleanos(25, 'voluntario')$q$,
  'VOLA|ZZ Cv Sonido|true|voluntario|hoy+5 ; VOLB|ZZ Cv Sonido|true|voluntario|hoy+5 ; '
  || 'VOLC|ZZ Cv Luces|true|voluntario|hoy+5');

-- ── g. grupo_vida unchanged, one row per tipo ────────────────────────

SELECT pg_temp.assert_eq('g1: the Grupo de Vida rows are as before',
  $q$SELECT pg_temp.cumpleanos(20, 'grupo_vida')$q$,
  'GVO|ZZ Cv GV1|true|grupo_vida|hoy+5 ; VOLB|ZZ Cv GV1|true|grupo_vida|hoy+5');
SELECT pg_temp.assert_eq('g2: a person who comes by two tipos gets one row per tipo, never the caller',
  $q$SELECT pg_temp.cumpleanos(20)$q$,
  'GVO|ZZ Cv GV1|true|grupo_vida|hoy+5 ; VOLB|ZZ Cv GV1|true|grupo_vida|hoy+5 ; VOLB|ZZ Cv Sonido|true|voluntario|hoy+5');
SELECT pg_temp.assert_eq('g3: a Grupo de Vida member with no servicio gets only grupo_vida rows',
  $q$SELECT pg_temp.cumpleanos(30)$q$,
  'VOLA|ZZ Cv GV1|true|grupo_vida|hoy+5 ; VOLB|ZZ Cv GV1|true|grupo_vida|hoy+5');

-- ── n. nobody ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('n1: a person with no group nor servicio gets no row', $q$SELECT pg_temp.cumpleanos(14)$q$, '');
SELECT pg_temp.assert_eq('n2: a session without a person gets no row', $q$SELECT pg_temp.cumpleanos(99)$q$, '');

-- ── e. catalog, no year, anon ────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: signature, result, definer, stable, empty search_path, grants',
  $q$SELECT concat_ws('|', pg_get_function_identity_arguments(p.oid), pg_get_function_result(p.oid), p.prosecdef,
                      p.provolatile, array_to_string(p.proconfig, ','),
                      has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                      has_function_privilege('anon', p.oid, 'EXECUTE'),
                      EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))
       FROM pg_proc p WHERE p.oid = 'public.proximos_cumpleanos_mis_personas(integer)'::regprocedure$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'p_dias integer|TABLE(usuario_id uuid, nombre text, apellido text, proxima date, tipo text, contexto text, actual boolean)'
  || '|t|s|search_path=""|t|f|f');
SELECT pg_temp.assert_eq('e2: every row is a next birthday within [today, today + p_dias], never the birth year',
  $q$SELECT concat_ws(' ', pg_temp.en_rango(13, 30), pg_temp.en_rango(25, 30), pg_temp.en_rango(20, 60))$q$,
  'true true true');

CREATE OR REPLACE FUNCTION pg_temp.como_anon() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  SET LOCAL ROLE anon;
  PERFORM * FROM public.proximos_cumpleanos_mis_personas(30);
  RESET ROLE;
  RETURN 'executed';
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN SQLSTATE;
END;
$$;
SELECT pg_temp.assert_eq('e3: anon cannot execute', $q$SELECT pg_temp.como_anon()$q$, '42501');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_cv_failures);
END;
$$;
