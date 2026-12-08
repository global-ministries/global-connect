-- T2 (odd/tasks/roles-derivados.md, S6) — data repair of the derived roles,
-- migration 20261208130000_roles_derivados_reparacion.sql, through
-- public.roles_derivados_reparar(uuid[]) (the function the migration runs).
--
-- Covers:
--   (a) An active Líder (S3) of an active group without 'lider' gets it; one
--       who has it keeps one row; a Colíder, a Líder of an inactive group and
--       a Líder who left get nothing.
--   (b) The listed people lose 'lider' and keep or get 'miembro'; their other
--       roles stay; nobody else changes.
--   Backup: every row inserted ('insertada') or deleted ('borrada') is in
--   usuario_roles_respaldo_20261208, and only those.
--   Guards (nothing changes): an empty or NULL list, a NULL id, an id without
--   'lider', an id that qualifies under S3 (also mixed with a valid id) and a
--   second run with the same ids raise.
--   Privileges: nobody but the owner executes the function; the backup table
--   has RLS enabled, no policy, and no privilege for anon or authenticated.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Part (a) runs over the
-- whole database there; the checks only read the fixture people ("ZZ Rr").
--
-- People:
--   1 QA  Líder of G1 (active) without lider   2 QH  Líder of G1 with lider
--   3 CO  Colíder of G1 without lider          4 IN  Líder of G2 (inactive) without lider
--   5 SA  Líder of G1 who left, without lider
--   6 Q1  listed: lider + pastor, no miembro, no group
--   7 Q2  listed: lider + miembro, Líder of G1 who left
--   8 Q3  listed: lider, Colíder of G1

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_rr_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_rr_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_rr_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

-- Expects an error with this SQLSTATE whose message contains p_like.
CREATE OR REPLACE FUNCTION pg_temp.assert_raises(p_case text, p_sql text, p_sqlstate text, p_like text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ', got none');
EXCEPTION
  WHEN OTHERS THEN
    IF SQLSTATE <> p_sqlstate OR position(p_like IN SQLERRM) = 0 THEN
      PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ' containing ' || p_like || ', got ' || SQLSTATE || ' ' || SQLERRM);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.ok(p_case text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'unexpected error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_key text) RETURNS text LANGUAGE sql AS $$
  SELECT v FROM t_rr_ctx WHERE k = p_key;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('de7e0000-0000-4000-%s-%s',
           CASE p_kind WHEN 'us' THEN 'c002' WHEN 'gr' THEN 'c003' WHEN 'sg' THEN 'c004' WHEN 'te' THEN 'c005' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- The repair with fixture numbers (NULL elements stay NULL).
CREATE OR REPLACE FUNCTION pg_temp.reparar(p_us int[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.roles_derivados_reparar(
    (SELECT coalesce(array_agg(CASE WHEN n IS NULL THEN NULL ELSE pg_temp.id('us', n) END ORDER BY o), '{}'::uuid[])
       FROM unnest(p_us) WITH ORDINALITY AS x(n, o)));
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.roles_de(p_us int) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(rs.nombre_interno, ',' ORDER BY rs.nombre_interno COLLATE "C"), '-')
    FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
   WHERE ur.usuario_id = pg_temp.id('us', p_us);
$$;

-- Every fixture person's roles.
CREATE OR REPLACE FUNCTION pg_temp.huella() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(n || '=' || pg_temp.roles_de(n), ' ' ORDER BY n) FROM generate_series(1, 8) AS n;
$$;

-- The backup rows of the fixture people: n:accion:rol, sorted.
CREATE OR REPLACE FUNCTION pg_temp.respaldo() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(x.n || ':' || b.accion || ':' || b.rol, ' ' ORDER BY x.n, b.accion, b.rol), '-')
    FROM public.usuario_roles_respaldo_20261208 b
    JOIN generate_series(1, 8) AS x(n) ON pg_temp.id('us', x.n) = b.usuario_id;
$$;

-- ── fixture ─────────────────────────────────────────────────────────

INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZ Rr', 'P' || n, 'No especificado', 'Femenino'
  FROM generate_series(1, 8) AS n;

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Rr Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Rr 2096', DATE '2096-01-01', DATE '2096-12-31', true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gr', 1), 'ZZ Rr G1 activo',   pg_temp.id('te', 1), pg_temp.id('sg', 1), true,  'aprobado', false),
  (pg_temp.id('gr', 2), 'ZZ Rr G2 inactivo', pg_temp.id('te', 1), pg_temp.id('sg', 1), false, 'aprobado', false);

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 1), 'Líder',   NULL,  'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 2), 'Líder',   NULL,  'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 3), 'Colíder', NULL,  'activo'),
  (pg_temp.id('gr', 2), pg_temp.id('us', 4), 'Líder',   NULL,  'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 5), 'Líder',   now(), 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 7), 'Líder',   now(), 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 8), 'Colíder', NULL,  'activo');

-- Whatever the sync trigger gave is replaced by the fixture roles: 1 lacks
-- lider although it qualifies (the drift (a) repairs).
DELETE FROM public.usuario_roles ur
 WHERE ur.usuario_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 8) AS n);
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (2, 'lider'), (6, 'lider'), (6, 'pastor'), (7, 'lider'), (7, 'miembro'), (8, 'lider')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

SELECT pg_temp.assert_eq('fixture: the roles are in place', $q$SELECT pg_temp.huella()$q$,
  '1=- 2=lider 3=- 4=- 5=- 6=lider,pastor 7=lider,miembro 8=lider');
SELECT pg_temp.assert_eq('fixture: no backup row for the fixture people', $q$SELECT pg_temp.respaldo()$q$, '-');

-- ── guards ──────────────────────────────────────────────────────────

INSERT INTO t_rr_ctx (k, v) VALUES ('antes', pg_temp.huella());
SELECT pg_temp.assert_raises('guard: an empty list raises',
  $q$SELECT pg_temp.reparar(ARRAY[]::int[])$q$, 'P0001', 'IDS: completar antes de aplicar');
SELECT pg_temp.assert_raises('guard: a NULL list raises',
  $q$SELECT public.roles_derivados_reparar(NULL)$q$, 'P0001', 'IDS: completar antes de aplicar');
SELECT pg_temp.assert_raises('guard: a NULL id raises',
  $q$SELECT pg_temp.reparar(ARRAY[6, NULL])$q$, 'P0001', 'NULL');
SELECT pg_temp.assert_raises('guard: an id without lider raises',
  $q$SELECT pg_temp.reparar(ARRAY[6, 3])$q$, 'P0001', pg_temp.id('us', 3)::text);
SELECT pg_temp.assert_raises('guard: an active Líder of an active group raises',
  $q$SELECT pg_temp.reparar(ARRAY[2])$q$, 'P0001', pg_temp.id('us', 2)::text);
SELECT pg_temp.assert_raises('guard: an active Líder mixed with a valid id raises',
  $q$SELECT pg_temp.reparar(ARRAY[6, 7, 8, 2])$q$, 'P0001', pg_temp.id('us', 2)::text);
SELECT pg_temp.assert_eq('guard: the refused calls changed nothing', $q$SELECT pg_temp.huella()$q$, pg_temp.ctx('antes'));
SELECT pg_temp.assert_eq('guard: the refused calls backed nothing up', $q$SELECT pg_temp.respaldo()$q$, '-');

-- ── the repair ──────────────────────────────────────────────────────

SELECT pg_temp.ok('the repair runs with 6, 7 and 8', $q$SELECT pg_temp.reparar(ARRAY[6, 7, 8])$q$);

SELECT pg_temp.assert_eq('(a) and (b): the fixture roles after the repair', $q$SELECT pg_temp.huella()$q$,
  '1=lider 2=lider 3=- 4=- 5=- 6=miembro,pastor 7=miembro 8=miembro');
SELECT pg_temp.assert_eq('(a): the active Líder that had lider keeps one row',
  format($q$SELECT count(*)::text FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
             WHERE ur.usuario_id = %L AND rs.nombre_interno = 'lider'$q$, pg_temp.id('us', 2)), '1');
SELECT pg_temp.assert_eq('backup: exactly the rows inserted and deleted', $q$SELECT pg_temp.respaldo()$q$,
  '1:insertada:lider 6:borrada:lider 6:insertada:miembro 7:borrada:lider 8:borrada:lider 8:insertada:miembro');
SELECT pg_temp.assert_eq('backup: a deleted row keeps its usuario_roles id and rol_id',
  format($q$SELECT count(*)::text FROM public.usuario_roles_respaldo_20261208 b
             JOIN public.roles_sistema rs ON rs.id = b.rol_id AND rs.nombre_interno = 'lider'
            WHERE b.accion = 'borrada' AND b.usuario_id = %L AND b.usuario_rol_id IS NOT NULL$q$, pg_temp.id('us', 6)), '1');
SELECT pg_temp.assert_eq('backup: an inserted row is the row now in usuario_roles',
  format($q$SELECT count(*)::text FROM public.usuario_roles_respaldo_20261208 b
             JOIN public.usuario_roles ur ON ur.id = b.usuario_rol_id AND ur.usuario_id = b.usuario_id AND ur.rol_id = b.rol_id
            WHERE b.accion = 'insertada' AND b.usuario_id = %L$q$, pg_temp.id('us', 1)), '1');

INSERT INTO t_rr_ctx (k, v) VALUES ('despues', pg_temp.huella());
SELECT pg_temp.assert_raises('guard: a second run with the same ids raises',
  $q$SELECT pg_temp.reparar(ARRAY[6, 7, 8])$q$, 'P0001', pg_temp.id('us', 6)::text);
SELECT pg_temp.assert_eq('guard: the second run changed nothing', $q$SELECT pg_temp.huella()$q$, pg_temp.ctx('despues'));

-- ── privileges ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('the function: invoker, empty search_path, no EXECUTE for authenticated, anon, service_role or PUBLIC',
  $q$SELECT (NOT p.prosecdef AND p.proconfig @> ARRAY['search_path=""'])
             || '|' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
             || '|' || has_function_privilege('anon', p.oid, 'EXECUTE')
             || '|' || has_function_privilege('service_role', p.oid, 'EXECUTE')
             || '|' || has_function_privilege('public', p.oid, 'EXECUTE')
       FROM pg_proc p WHERE p.oid = 'public.roles_derivados_reparar(uuid[])'::regprocedure$q$,
  'true|false|false|false|false');

SELECT pg_temp.assert_eq('the backup table: RLS enabled, no policy, no privilege for anon or authenticated',
  $q$SELECT c.relrowsecurity
             || '|' || (SELECT count(*) FROM pg_policy pol WHERE pol.polrelid = c.oid)
             || '|' || has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
             || '|' || has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
       FROM pg_class c WHERE c.oid = 'public.usuario_roles_respaldo_20261208'::regclass$q$,
  'true|0|false|false');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_rr_failures);
END;
$$;
