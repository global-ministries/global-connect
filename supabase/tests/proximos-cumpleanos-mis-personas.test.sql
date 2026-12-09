-- T3 (odd/tasks/gdv-lider-miembro.md, S4, S6) — proximos_cumpleanos_mis_personas(p_dias),
-- migration 20261208200000_proximos_cumpleanos_mis_personas.sql: the upcoming
-- birthdays of the people of the caller's Grupos de Vida, current and past,
-- labelled by tipo, never the year and never the caller.
--
-- Covers:
--   a. Current group: the other current members (any rol) of a group where
--      the caller is a current member come with actual true and the group as
--      contexto; tipo 'grupo_vida'; proxima is the date of the next birthday.
--      A member marked inactivo, a person without fecha_nacimiento, the caller
--      and a birthday after p_dias are left out; p_dias 60 lets the far one in.
--   b. Past group where the caller was Miembro or Colíder (S6): only when the
--      group's temporada is one of the last two temporadas; there, only the
--      people whose membership overlapped in time with the caller's. A group
--      of an older temporada gives nobody (also an inactive group where the
--      caller was Colíder).
--   c. Past group where the caller was Líder (S6): no temporada limit, the
--      people who were members while they led; whoever left before is out.
--   d. A person in a current and a past group of the caller is listed once,
--      as current. A group eliminado gives nobody. A person with no group
--      gets no row.
--   e. Signature p_dias integer; definer, stable, empty search_path; the
--      result has no birth date or year; authenticated may execute, anon and
--      PUBLIC may not; anon gets 42501.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. The function is called
-- under SET LOCAL ROLE authenticated with request.jwt.claim.sub set to the
-- fixture auth id. Before the migration every case fails (42883, RED).
--
-- "Today" is the Caracas date, as the function. Fixture temporadas start on
-- the last days so they are the two most recent ones (checked by the fixture
-- case): TN running (starts today), TP ended yesterday, TO older (ended two
-- days ago).
--
-- People (usuario n = auth n, fictitious "ZZ Cm", apellido = tag; every
-- birthday is today + 5 unless said otherwise):
--   1 YO   the caller: Miembro of G1 (TN, running), G2 (TP, ended), G3 (TO,
--          ended); Líder of G4 (TO, ended) since today-3; Miembro of G5 (TN,
--          running) from today-9 until it left today-5; Miembro of G6
--          (eliminado); Colíder of G7 (TO, inactive)
--   2 P02  current Miembro of G1                   → actual
--   3 P03  Miembro of G2                           → anterior (last 2 temporadas)
--   4 P04  Miembro of G3                           → out (older temporada)
--   5 P05  Miembro of G4 since today-30            → anterior (caller was Líder)
--   6 P06  joined G5 today-4, after the caller left → out (no overlap)
--   7 P07  in G5 from today-30 to today-8          → anterior (overlap)
--   8 P08  in G5 from today-30 to today-10         → out (left before)
--   9 P09  current Miembro of G1 and Miembro of G2 → once, actual, G1
--  10 P10  Miembro of G1 with estado 'inactivo'    → out
--  11 P11  Miembro of G6 (eliminado)               → out
--  12 P12  Miembro of G7                           → out (older temporada)
--  13 P13  current Miembro of G1, no birth date    → out
--  14 P14  current Miembro of G1, birthday today+45 → only with p_dias 60
--  15 P15  in G4 from today-30 to today-20         → out (left before the caller led)
--  16 NADA no group

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cm_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cm_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e7c30000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c301' WHEN 'us' THEN 'c302' WHEN 'gr' THEN 'c303'
                       WHEN 'sg' THEN 'c304' WHEN 'te' THEN 'c305' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.hoy() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (now() AT TIME ZONE 'America/Caracas')::date;
$$;

-- What public.proximos_cumpleanos_mis_personas(p_dias) returns to person p_n
-- as authenticated, one 'apellido|contexto|actual|tipo|proxima' per row
-- (actual 'true'/'false'; proxima 'hoy+N' relative to today in Caracas), rows by apellido joined with
-- ' ; ', '' for no row, 'error <SQLSTATE>' on error.
CREATE OR REPLACE FUNCTION pg_temp.cumpleanos(p_n int, p_dias int DEFAULT 30)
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
           ' ; ' ORDER BY r.apellido), '')
    INTO v_res
    FROM public.proximos_cumpleanos_mis_personas(p_dias) r;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-cm-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 16) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', p.n), pg_temp.id('au', p.n), 'ZZ Cm', p.tag, 'zz-cm-' || p.n || '@example.test', 'Soltero', 'Femenino',
       CASE p.n WHEN 13 THEN NULL
                WHEN 14 THEN ((pg_temp.hoy() + 45) - interval '30 years')::date
                ELSE ((pg_temp.hoy() + 5) - interval '30 years')::date END
  FROM (VALUES (1, 'YO'), (2, 'P02'), (3, 'P03'), (4, 'P04'), (5, 'P05'), (6, 'P06'), (7, 'P07'), (8, 'P08'),
               (9, 'P09'), (10, 'P10'), (11, 'P11'), (12, 'P12'), (13, 'P13'), (14, 'P14'), (15, 'P15'),
               (16, 'NADA')) AS p(n, tag);

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Cm Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Cm TN', pg_temp.hoy(), pg_temp.hoy() + 100, true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Cm TP', pg_temp.hoy() - 1, pg_temp.hoy() - 1, false, 'finalizada'),
  (pg_temp.id('te', 3), 'ZZ Cm TO', pg_temp.hoy() - 2, pg_temp.hoy() - 2, false, 'finalizada');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado)
SELECT pg_temp.id('gr', g.n), 'ZZ Cm G' || g.n, pg_temp.id('te', g.te), pg_temp.id('sg', 1), g.activo, 'aprobado', g.eliminado
  FROM (VALUES (1, 1, true, false), (2, 2, true, false), (3, 3, true, false), (4, 3, true, false),
               (5, 1, true, false), (6, 1, true, true), (7, 3, false, false)) AS g(n, te, activo, eliminado);

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, m.estado,
       pg_temp.hoy() - m.desde, CASE WHEN m.hasta IS NULL THEN NULL ELSE (pg_temp.hoy() - m.hasta)::timestamptz END
  FROM (VALUES (1, 1, 'Miembro', 'activo', 60, NULL::int),
               (2, 1, 'Miembro', 'activo', 60, NULL),
               (3, 1, 'Miembro', 'activo', 60, NULL),
               (4, 1, 'Líder', 'activo', 3, NULL),
               (5, 1, 'Miembro', 'activo', 9, 5),
               (6, 1, 'Miembro', 'activo', 60, NULL),
               (7, 1, 'Colíder', 'activo', 60, NULL),
               (1, 2, 'Miembro', 'activo', 60, NULL),
               (2, 3, 'Miembro', 'activo', 60, NULL),
               (3, 4, 'Miembro', 'activo', 60, NULL),
               (4, 5, 'Miembro', 'activo', 30, NULL),
               (5, 6, 'Miembro', 'activo', 4, NULL),
               (5, 7, 'Miembro', 'activo', 30, 8),
               (5, 8, 'Miembro', 'activo', 30, 10),
               (1, 9, 'Miembro', 'activo', 60, NULL),
               (2, 9, 'Miembro', 'activo', 60, NULL),
               (1, 10, 'Miembro', 'inactivo', 60, NULL),
               (6, 11, 'Miembro', 'activo', 60, NULL),
               (7, 12, 'Miembro', 'activo', 60, NULL),
               (1, 13, 'Miembro', 'activo', 60, NULL),
               (1, 14, 'Miembro', 'activo', 60, NULL),
               (4, 15, 'Miembro', 'activo', 30, 20)) AS m(g, u, rol, estado, desde, hasta);

SELECT pg_temp.assert_eq('fixture: the two most recent temporadas started by today are TN and TP',
  $q$SELECT string_agg(nombre, ' ' ORDER BY fecha_inicio DESC)
       FROM (SELECT t.nombre, t.fecha_inicio FROM public.temporadas t
              WHERE t.fecha_inicio <= pg_temp.hoy()
              ORDER BY t.fecha_inicio DESC, t.fecha_fin DESC, t.id LIMIT 2) x$q$,
  'ZZ Cm TN ZZ Cm TP');

-- ── a. current group ─────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: the caller gets current and past people, labelled, never themselves',
  $q$SELECT pg_temp.cumpleanos(1)$q$,
  'P02|ZZ Cm G1|true|grupo_vida|hoy+5 ; P03|ZZ Cm G2|false|grupo_vida|hoy+5 ; '
  || 'P05|ZZ Cm G4|false|grupo_vida|hoy+5 ; P07|ZZ Cm G5|false|grupo_vida|hoy+5 ; '
  || 'P09|ZZ Cm G1|true|grupo_vida|hoy+5');
SELECT pg_temp.assert_eq('a2: p_dias 60 adds the birthday in 45 days',
  $q$SELECT position('P14|ZZ Cm G1|true|grupo_vida|hoy+45' IN pg_temp.cumpleanos(1, 60)) > 0$q$,
  'true');
SELECT pg_temp.assert_eq('a3: a current groupmate sees the caller (and not themselves)',
  $q$SELECT pg_temp.cumpleanos(2)$q$,
  'P09|ZZ Cm G1|true|grupo_vida|hoy+5 ; YO|ZZ Cm G1|true|grupo_vida|hoy+5');

-- ── b. past group, caller Miembro or Colíder ─────────────────────────

SELECT pg_temp.assert_eq('b1: nobody of an older temporada (G3, G7) and nobody without overlap (P06, P08)',
  $q$SELECT (position('P04' IN pg_temp.cumpleanos(1, 60)) + position('P12' IN pg_temp.cumpleanos(1, 60))
             + position('P06' IN pg_temp.cumpleanos(1, 60)) + position('P08' IN pg_temp.cumpleanos(1, 60)))::text$q$,
  '0');

-- ── c. past group, caller Líder ──────────────────────────────────────

SELECT pg_temp.assert_eq('c1: the past Líder gets who was a member while they led, not who left before',
  $q$SELECT (position('P05|ZZ Cm G4' IN pg_temp.cumpleanos(1)) > 0) || ' ' || (position('P15' IN pg_temp.cumpleanos(1, 60)) > 0)$q$,
  'true false');

-- ── d. duplicates, eliminado, inactive, no group ─────────────────────

SELECT pg_temp.assert_eq('d1: no inactive member, no eliminado group, no person without birth date',
  $q$SELECT (position('P10' IN pg_temp.cumpleanos(1, 60)) + position('P11' IN pg_temp.cumpleanos(1, 60))
             + position('P13' IN pg_temp.cumpleanos(1, 60)))::text$q$,
  '0');
SELECT pg_temp.assert_eq('d2: a person with no group gets no row', $q$SELECT pg_temp.cumpleanos(16)$q$, '');

-- ── e. catalog ───────────────────────────────────────────────────────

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
SELECT pg_temp.assert_eq('e2: anon cannot execute', $q$SELECT pg_temp.como_anon()$q$, '42501');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_cm_failures);
END;
$$;
