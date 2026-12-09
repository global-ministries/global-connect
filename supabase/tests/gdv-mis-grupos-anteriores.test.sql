-- T3 (odd/tasks/gdv-lider-miembro.md, S4, S5) — gdv_mis_grupos_anteriores(),
-- migration 20261208200100_gdv_mis_grupos_anteriores.sql: "qué fue de mi grupo
-- anterior": for each past group of the caller, its name, temporada, whether
-- it still runs, whether it was eliminado and who leads it today (names only).
--
-- Covers:
--   a. Past groups of the caller, by name: a group whose temporada ended, an
--      inactive group, an eliminado group, a running group the caller left
--      (fecha_salida) and a running group where the caller's row is
--      inactivo. sigue_activo is true only for a group activo, not eliminado
--      and with its temporada not ended.
--   b. lideres: the current Líderes of the group (fecha_salida IS NULL, estado
--      activo), "nombre apellido", by name; never a Líder who left, a Colíder
--      or a Miembro.
--   c. A group where the caller is a current member is not listed; a person
--      with no past group gets no row.
--   d. No parameters; definer, stable, empty search_path; the result has no
--      contact column; authenticated may execute, anon and PUBLIC may not;
--      anon gets 42501.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. The function is called
-- under SET LOCAL ROLE authenticated with request.jwt.claim.sub set to the
-- fixture auth id. Before the migration every case fails (42883, RED).
--
-- People (usuario n = auth n, fictitious "ZZ Ga"):
--   1 YO   Miembro of G1 (current), G2 (temporada ended), G3 (inactive),
--          G4 (eliminado), left G5 (running), inactivo in G6 (running)
--   2 LA   current Líder of G2 and G5
--   3 LB   current Líder of G2
--   4 LS   Líder of G5 who left
--   5 CO   current Colíder of G5
--   6 SOLO current Miembro of G1 only
--   7 NADA no group

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ga_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ga_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e7c40000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c401' WHEN 'us' THEN 'c402' WHEN 'gr' THEN 'c403'
                       WHEN 'sg' THEN 'c404' WHEN 'te' THEN 'c405' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- What public.gdv_mis_grupos_anteriores() returns to person p_n as
-- authenticated, one 'nombre|temporada|sigue_activo|eliminado|lider, lider|id ok'
-- per row ('id ok' when grupo_id is the id of the group 'ZZ Ga Gn'), rows by
-- name joined with ' ; ', '' for no row, 'error <SQLSTATE>' on error.
-- The group ids are read before SET LOCAL ROLE: authenticated has no USAGE on
-- this session's pg_temp schema, so pg_temp.id() cannot be named in the query
-- that runs as authenticated (42501).
CREATE OR REPLACE FUNCTION pg_temp.anteriores(p_n int)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_ids uuid[] := ARRAY(SELECT pg_temp.id('gr', n) FROM generate_series(1, 6) AS n ORDER BY n);
  v_res text;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(string_agg(
           concat_ws('|', r.nombre, coalesce(r.temporada, ''), r.sigue_activo::text, r.eliminado::text,
                     array_to_string(r.lideres, ', '),
                     CASE WHEN r.grupo_id = v_ids[right(r.nombre, 1)::int] THEN 'id ok' ELSE 'id ' || r.grupo_id END),
           ' ; ' ORDER BY r.nombre), '')
    INTO v_res
    FROM public.gdv_mis_grupos_anteriores() r;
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
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-ga-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 7) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, telefono, estado_civil, genero)
SELECT pg_temp.id('us', p.n), pg_temp.id('au', p.n), 'ZZ Ga', p.tag, 'zz-ga-' || p.n || '@example.test', '0414000000' || p.n,
       'Soltero', 'Femenino'
  FROM (VALUES (1, 'YO'), (2, 'LA'), (3, 'LB'), (4, 'LS'), (5, 'CO'), (6, 'SOLO'), (7, 'NADA')) AS p(n, tag);

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Ga Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Ga Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Ga Temporada pasada', DATE '2000-01-01', DATE '2001-12-31', false, 'finalizada');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado)
SELECT pg_temp.id('gr', g.n), 'ZZ Ga G' || g.n, pg_temp.id('te', g.te), pg_temp.id('sg', 1), g.activo, 'aprobado', g.eliminado
  FROM (VALUES (1, 1, true, false), (2, 2, true, false), (3, 1, false, false), (4, 1, true, true),
               (5, 1, true, false), (6, 1, true, false)) AS g(n, te, activo, eliminado);

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, m.estado, m.salida
  FROM (VALUES (1, 1, 'Miembro', 'activo', NULL::timestamptz),
               (2, 1, 'Miembro', 'activo', NULL),
               (3, 1, 'Miembro', 'activo', NULL),
               (4, 1, 'Miembro', 'activo', NULL),
               (5, 1, 'Miembro', 'activo', now() - interval '30 days'),
               (6, 1, 'Miembro', 'inactivo', NULL),
               (2, 2, 'Líder', 'activo', NULL),
               (2, 3, 'Líder', 'activo', NULL),
               (5, 2, 'Líder', 'activo', NULL),
               (5, 4, 'Líder', 'activo', now() - interval '60 days'),
               (5, 5, 'Colíder', 'activo', NULL),
               (1, 6, 'Miembro', 'activo', NULL)) AS m(g, u, rol, estado, salida);

-- ── a/b. past groups and their current leaders ───────────────────────

SELECT pg_temp.assert_eq('a1: every past group, what became of it and who leads it today',
  $q$SELECT pg_temp.anteriores(1)$q$,
  'ZZ Ga G2|ZZ Ga Temporada pasada|false|false|ZZ Ga LA, ZZ Ga LB|id ok'
  || ' ; ZZ Ga G3|ZZ Ga Temporada|false|false||id ok'
  || ' ; ZZ Ga G4|ZZ Ga Temporada|false|true||id ok'
  || ' ; ZZ Ga G5|ZZ Ga Temporada|true|false|ZZ Ga LA|id ok'
  || ' ; ZZ Ga G6|ZZ Ga Temporada|true|false||id ok');

-- ── c. current groups and no group ───────────────────────────────────

SELECT pg_temp.assert_eq('c1: a current member gets nothing for that group', $q$SELECT pg_temp.anteriores(6)$q$, '');
SELECT pg_temp.assert_eq('c2: a person with no group gets no row', $q$SELECT pg_temp.anteriores(7)$q$, '');

-- ── d. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: no parameters, result, definer, stable, empty search_path, grants',
  $q$SELECT concat_ws('|', pg_get_function_identity_arguments(p.oid), pg_get_function_result(p.oid), p.prosecdef,
                      p.provolatile, array_to_string(p.proconfig, ','),
                      has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                      has_function_privilege('anon', p.oid, 'EXECUTE'),
                      EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))
       FROM pg_proc p WHERE p.oid = 'public.gdv_mis_grupos_anteriores()'::regprocedure$q$,
  -- concat_ws prints booleans with their output function: t / f.
  '|TABLE(grupo_id uuid, nombre text, temporada text, sigue_activo boolean, eliminado boolean, lideres text[])'
  || '|t|s|search_path=""|t|f|f');

CREATE OR REPLACE FUNCTION pg_temp.como_anon() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  SET LOCAL ROLE anon;
  PERFORM * FROM public.gdv_mis_grupos_anteriores();
  RESET ROLE;
  RETURN 'executed';
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN SQLSTATE;
END;
$$;
SELECT pg_temp.assert_eq('d2: anon cannot execute', $q$SELECT pg_temp.como_anon()$q$, '42501');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_ga_failures);
END;
$$;
