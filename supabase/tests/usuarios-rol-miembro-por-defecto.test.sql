-- 20261208100000_usuarios_rol_miembro_por_defecto.sql — every person is a
-- member. The deferred trigger usuarios_rol_miembro_por_defecto runs at commit;
-- this suite fires it early with SET CONSTRAINTS … IMMEDIATE after each step.
--
-- Covers:
--   1. A new person with no role gets 'miembro'.
--   2. A person whose creating function gave 'miembro' keeps exactly one row.
--   3. A person whose creating function gave another role keeps only that role.
--   4. Nothing is added before the trigger fires.
--   5. A person deleted in the same transaction does not fail the commit.
--   6. A new person with a session account (auth_id) also gets 'miembro'.
--   7. authenticated cannot execute the trigger function.
--   8. After the migration nobody is left without a role.
--
-- Run against STAGING inside BEGIN…ROLLBACK; fixtures live under e6000000-...
-- and nombre 'ZZ Rm'. The suite ends with a SELECT of the failing cases and
-- raises them, so a run that returns no error passed.

BEGIN;
SET LOCAL search_path TO pg_temp, public;
CREATE TEMP TABLE t_f (c text) ON COMMIT DROP;
CREATE OR REPLACE FUNCTION pg_temp.eq(p_case text, p_actual text, p_expected text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_f SELECT p_case || ': expected ' || coalesce(p_expected, 'NULL') || ', got ' || coalesce(p_actual, 'NULL')
   WHERE p_actual IS DISTINCT FROM p_expected;
$$;
CREATE OR REPLACE FUNCTION pg_temp.roles_de(p uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(r.nombre_interno, ',' ORDER BY r.nombre_interno), '')
    FROM public.usuario_roles ur JOIN public.roles_sistema r ON r.id = ur.rol_id
   WHERE ur.usuario_id = p;
$$;

SELECT pg_temp.eq('the trigger exists',
  (SELECT count(*)::text FROM pg_trigger WHERE tgrelid = 'public.usuarios'::regclass AND tgname = 'usuarios_rol_miembro_por_defecto'), '1');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) VALUES
  ('e6000000-0000-4000-8000-000000000106', 'authenticated', 'authenticated', 'zzrm-cuenta@example.test', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

-- 1 and 4: no role.
INSERT INTO public.usuarios (id, nombre, apellido, genero, estado_civil) VALUES
  ('e6000000-0000-4000-8000-000000000001', 'ZZ Rm', 'N1', 'Otro', 'Soltero');
SELECT pg_temp.eq('nothing is added before the trigger fires', pg_temp.roles_de('e6000000-0000-4000-8000-000000000001'), '');

-- 2: the creating function gave 'miembro'.
INSERT INTO public.usuarios (id, nombre, apellido, genero, estado_civil) VALUES
  ('e6000000-0000-4000-8000-000000000002', 'ZZ Rm', 'N2', 'Otro', 'Soltero');
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT 'e6000000-0000-4000-8000-000000000002', r.id FROM public.roles_sistema r WHERE r.nombre_interno = 'miembro';

-- 3: the creating function gave another role.
INSERT INTO public.usuarios (id, nombre, apellido, genero, estado_civil) VALUES
  ('e6000000-0000-4000-8000-000000000003', 'ZZ Rm', 'N3', 'Otro', 'Soltero');
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT 'e6000000-0000-4000-8000-000000000003', r.id FROM public.roles_sistema r WHERE r.nombre_interno = 'lider';

-- 5: deleted before the trigger fires.
INSERT INTO public.usuarios (id, nombre, apellido, genero, estado_civil) VALUES
  ('e6000000-0000-4000-8000-000000000005', 'ZZ Rm', 'N5', 'Otro', 'Soltero');
DELETE FROM public.usuarios WHERE id = 'e6000000-0000-4000-8000-000000000005';

-- 6: with an account.
INSERT INTO public.usuarios (id, nombre, apellido, genero, estado_civil, auth_id) VALUES
  ('e6000000-0000-4000-8000-000000000006', 'ZZ Rm', 'N6', 'Otro', 'Soltero', 'e6000000-0000-4000-8000-000000000106');

SET CONSTRAINTS usuarios_rol_miembro_por_defecto IMMEDIATE;

SELECT pg_temp.eq('a new person with no role gets miembro', pg_temp.roles_de('e6000000-0000-4000-8000-000000000001'), 'miembro');
SELECT pg_temp.eq('miembro given by the creating function is kept once', pg_temp.roles_de('e6000000-0000-4000-8000-000000000002'), 'miembro');
SELECT pg_temp.eq('another role given by the creating function is kept alone', pg_temp.roles_de('e6000000-0000-4000-8000-000000000003'), 'lider');
SELECT pg_temp.eq('a person deleted in the same transaction gets no row',
  (SELECT count(*)::text FROM public.usuario_roles WHERE usuario_id = 'e6000000-0000-4000-8000-000000000005'), '0');
SELECT pg_temp.eq('a new person with an account gets miembro', pg_temp.roles_de('e6000000-0000-4000-8000-000000000006'), 'miembro');

-- 7.
SELECT pg_temp.eq('authenticated cannot execute the trigger function',
  has_function_privilege('authenticated', 'public.usuarios_asignar_rol_miembro_por_defecto()', 'EXECUTE')::text, 'false');
SELECT pg_temp.eq('anon cannot execute the trigger function',
  has_function_privilege('anon', 'public.usuarios_asignar_rol_miembro_por_defecto()', 'EXECUTE')::text, 'false');

-- 8.
SELECT pg_temp.eq('nobody is left without a role',
  (SELECT count(*)::text FROM public.usuarios u
    WHERE NOT EXISTS (SELECT 1 FROM public.usuario_roles ur WHERE ur.usuario_id = u.id)), '0');

SELECT c AS failing FROM t_f;
-- The Supabase MCP returns only the first result set: raise the failures too.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM t_f) THEN
    RAISE EXCEPTION 'FAILING: %', (SELECT string_agg(c, ' | ') FROM t_f);
  END IF;
END $$;
ROLLBACK;
