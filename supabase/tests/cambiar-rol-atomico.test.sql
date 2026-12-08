-- T3 (odd/tasks/seguridad-fase-0.md, S5) — «Cambiar rol» in one transaction:
-- public.cambiar_rol_usuarios(p_auth_id, p_usuario_ids, p_rol), migration
-- 20261208110000_cambiar_rol_atomico.sql.
--
-- Covers:
--   a. The admin changes two people to Pastor: their managed roles (miembro,
--      lider, pastor, director-etapa, director-general, admin) are replaced by
--      exactly one pastor row each; a role outside that set stays; a third
--      person is untouched. Same semantics as the route had.
--   b. Atomic: a call that fails half way (a repeated id → usuario_roles_unico,
--      23505; an unknown person → the usuario FK, 23503) changes nobody. Before
--      this migration the route had already deleted the roles at that point.
--   c. Who is refused (42501 sin_autoridad, nothing changes): a pastor, a
--      leader, the admin's session passing another p_auth_id, someone passing
--      the admin's p_auth_id, a session without a person, no session, and
--      service_role without a person; anon cannot execute.
--   d. Invalid rol (22023, nothing changes): a name outside the six, NULL, a
--      catalog role outside the six (rol_invalido); one of the six missing from
--      roles_sistema (rol_no_encontrado).
--   e. Privileges: SECURITY DEFINER with an empty search_path, executable by
--      authenticated only (not anon, not PUBLIC).
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state checks run as the connection role.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Ra"):
--   1 ADM admin · 2 PAS pastor · 3 LID lider
--   People without an account: 10 P10 lider + director-etapa + zz-otro (a
--   catalog role outside the six, created here), 11 P11 miembro,
--   12 P12 director-general.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ra_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_ra_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ra_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.assert_raises(p_case text, p_sql text, p_sqlstate text, p_message text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ', got none');
EXCEPTION
  WHEN OTHERS THEN
    IF SQLSTATE <> p_sqlstate OR (p_message IS NOT NULL AND SQLERRM <> p_message) THEN
      PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ' ' || coalesce(p_message, '') || ', got ' || SQLSTATE || ' ' || SQLERRM);
    END IF;
END;
$$;

-- Runs a call; an error is a failure.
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
  SELECT v FROM t_ra_ctx WHERE k = p_key;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('ca7b0000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c001' WHEN 'us' THEN 'c002' WHEN 'ro' THEN 'c003' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', '', true),
         set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- The RPC with fixture numbers: acting as auth p_as for usuarios p_us.
CREATE OR REPLACE FUNCTION pg_temp.cambiar(p_as int, p_us int[], p_rol text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.cambiar_rol_usuarios(
    pg_temp.id('au', p_as),
    (SELECT array_agg(pg_temp.id('us', n) ORDER BY o) FROM unnest(p_us) WITH ORDINALITY AS x(n, o)),
    p_rol);
END;
$$;

-- A person's roles: nombre_interno, sorted.
CREATE OR REPLACE FUNCTION pg_temp.roles_de(p_us int) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(rs.nombre_interno, ',' ORDER BY rs.nombre_interno COLLATE "C"), '-')
    FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
   WHERE ur.usuario_id = pg_temp.id('us', p_us);
$$;

-- Every fixture person's roles.
CREATE OR REPLACE FUNCTION pg_temp.huella() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(n || '=' || pg_temp.roles_de(n), ' ' ORDER BY n)
    FROM unnest(ARRAY[1, 2, 3, 10, 11, 12]) AS n;
$$;

-- ── fixture ─────────────────────────────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'ra-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 3) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Ra', 'U' || n, 'ra-' || n || '@example.test', 'Soltero', 'Femenino'
  FROM generate_series(1, 3) AS n;
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZ Ra', 'P' || n, 'No especificado', 'Femenino'
  FROM generate_series(10, 12) AS n;

INSERT INTO public.roles_sistema (id, nombre_interno, nombre_visible)
VALUES (pg_temp.id('ro', 1), 'zz-otro', 'ZZ Otro');

-- Whatever a trigger gave the new people is replaced by the fixture roles.
DELETE FROM public.usuario_roles ur
 WHERE ur.usuario_id IN (SELECT pg_temp.id('us', n) FROM unnest(ARRAY[1, 2, 3, 10, 11, 12]) AS n);
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'pastor'), (3, 'lider'), (10, 'lider'), (10, 'director-etapa'),
               (10, 'zz-otro'), (11, 'miembro'), (12, 'director-general')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

GRANT INSERT, SELECT ON t_ra_failures, t_ra_ctx TO authenticated, anon, service_role;
DO $$
DECLARE
  v_f regprocedure;
BEGIN
  FOR v_f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = pg_my_temp_schema() LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, anon, service_role', v_f);
  END LOOP;
END;
$$;

SELECT pg_temp.assert_eq('fixture: the roles are in place', $q$SELECT pg_temp.huella()$q$,
  '1=admin 2=pastor 3=lider 10=director-etapa,lider,zz-otro 11=miembro 12=director-general');

-- ── c. who is refused ───────────────────────────────────────────────

INSERT INTO t_ra_ctx (k, v) VALUES ('c.antes', pg_temp.huella());
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('c: a pastor is refused',
  $q$SELECT pg_temp.cambiar(2, ARRAY[11], 'lider')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: someone passing the admin''s p_auth_id is refused',
  $q$SELECT pg_temp.cambiar(1, ARRAY[11], 'lider')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('c: a leader is refused',
  $q$SELECT pg_temp.cambiar(3, ARRAY[3], 'admin')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('c: the admin''s session passing another p_auth_id is refused',
  $q$SELECT pg_temp.cambiar(2, ARRAY[11], 'lider')$q$, '42501', 'sin_autoridad');
SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', 99)::text, true);
SELECT pg_temp.assert_raises('c: a session without a person is refused',
  $q$SELECT pg_temp.cambiar(99, ARRAY[11], 'lider')$q$, '42501', 'sin_autoridad');
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT pg_temp.assert_raises('c: no session is refused',
  $q$SELECT pg_temp.cambiar(1, ARRAY[11], 'lider')$q$, '42501', 'sin_autoridad');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role', 'service_role', true),
       set_config('request.jwt.claims', '{"role":"service_role"}', true);
-- 42501 either way: sin_autoridad, or no EXECUTE where service_role has no
-- default grant on new functions.
SELECT pg_temp.assert_raises('c: service_role without a person is refused',
  $q$SELECT pg_temp.cambiar(1, ARRAY[11], 'lider')$q$, '42501');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_raises('c: anon cannot execute it',
  format('SELECT public.cambiar_rol_usuarios(%L::uuid, ARRAY[%L::uuid], %L)', pg_temp.id('au', 1), pg_temp.id('us', 11), 'lider'),
  '42501', 'permission denied for function cambiar_rol_usuarios');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refused calls changed nothing', $q$SELECT pg_temp.huella()$q$, pg_temp.ctx('c.antes'));

-- ── d. invalid rol ──────────────────────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('d: a name outside the six is rol_invalido',
  $q$SELECT pg_temp.cambiar(1, ARRAY[11], 'superadmin')$q$, '22023', 'rol_invalido');
SELECT pg_temp.assert_raises('d: NULL is rol_invalido',
  $q$SELECT pg_temp.cambiar(1, ARRAY[11], NULL)$q$, '22023', 'rol_invalido');
SELECT pg_temp.assert_raises('d: a catalog role outside the six is rol_invalido',
  $q$SELECT pg_temp.cambiar(1, ARRAY[11], 'zz-otro')$q$, '22023', 'rol_invalido');
RESET ROLE;
SELECT pg_temp.assert_eq('d: the invalid calls changed nothing', $q$SELECT pg_temp.huella()$q$, pg_temp.ctx('c.antes'));

-- ── b. atomic: a failing call changes nobody ────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('b: a repeated id fails on usuario_roles_unico',
  $q$SELECT pg_temp.cambiar(1, ARRAY[12, 11, 12], 'lider')$q$, '23505');
SELECT pg_temp.assert_raises('b: an unknown person fails on the usuario FK',
  $q$SELECT pg_temp.cambiar(1, ARRAY[12, 98], 'lider')$q$, '23503');
RESET ROLE;
SELECT pg_temp.assert_eq('b: after the failed calls 11 and 12 keep their roles', $q$SELECT pg_temp.huella()$q$, pg_temp.ctx('c.antes'));

-- ── a. the admin changes two people ─────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.ok('a: the admin changes 10 and 11 to pastor', $q$SELECT pg_temp.cambiar(1, ARRAY[10, 11], 'pastor')$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('a: the managed roles are replaced by one pastor row; miembro, zz-otro and the others stay',
  $q$SELECT pg_temp.huella()$q$,
  '1=admin 2=pastor 3=lider 10=pastor,zz-otro 11=miembro,pastor 12=director-general');

-- ── e. privileges ───────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e: authenticated executes it, anon and PUBLIC do not; SECURITY DEFINER, empty search_path',
  $q$SELECT string_agg(p.oid::regprocedure::text || '=' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
                        || '|' || has_function_privilege('anon', p.oid, 'EXECUTE')
                        || '|' || has_function_privilege('public', p.oid, 'EXECUTE')
                        || '|' || (p.prosecdef AND p.proconfig @> ARRAY['search_path=""']), ', ')
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'cambiar_rol_usuarios'$q$,
  'cambiar_rol_usuarios(uuid,uuid[],text)=true|false|false|true');

-- ── d. a role of the six missing from the catalog (last: renames it) ──

UPDATE public.roles_sistema SET nombre_interno = 'zz-miembro-renombrado' WHERE nombre_interno = 'miembro';
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('d: a role of the six missing from roles_sistema is rol_no_encontrado',
  $q$SELECT pg_temp.cambiar(1, ARRAY[12], 'miembro')$q$, '22023', 'rol_no_encontrado');
RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_ra_failures);
END;
$$;
