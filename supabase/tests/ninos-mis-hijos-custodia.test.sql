-- H3 (odd/tasks/mis-hijos-unificado.md, L12; S2 and the F3-0 custody rule
-- «a restricted person can neither see nor operate the child») — «Mis hijos»
-- leaves out a child the caller matches an active custody restriction of
-- (20261208250000_ninos_mis_hijos_custodia.sql).
--
-- Covers:
--   a. ninos_mis_hijos keeps SECURITY DEFINER, an empty search_path, one
--      signature and its grants (authenticated yes, anon / PUBLIC no).
--   b. The restricted linked parent no longer gets K1 from ninos_mis_hijos
--      (still gets their other child K2); the unrestricted parent of K1 still
--      gets K1.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- the RED run (before the migration) fails only the restricted parent's case.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Mhc"):
--   1 PADRE-R «ZZ Mhc Rafael Pérez», linked parent of K1 and K2, named by an
--   active restriction of K1 (written with other case, spacing and accents) ·
--   2 PADRE «ZZ Mhc U2», linked parent of K1.
-- Children (no account, Niños ficha): 21 K1, 22 K2.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_mhc_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_mhc_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('a6c50000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a601' WHEN 'us' THEN 'a602' WHEN 'ca' THEN 'a603' WHEN 're' THEN 'a604' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- ninos_mis_hijos as the children's names, sorted: 'K1,K2' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.mis_hijos() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(x ->> 'nombre', ',' ORDER BY x ->> 'nombre'), '-')
    FROM jsonb_array_elements(public.ninos_mis_hijos()) x;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Mhc Campus 1', 'ZZMHC1');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'mhc-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 2) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'mhc-' || x.n || '@example.test', 'Soltero',
       'Masculino', DATE '1985-03-01'
  FROM (VALUES (1, 'ZZ Mhc Rafael', 'Pérez'), (2, 'ZZ Mhc', 'U2')) AS x(n, nombre, apellido);
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', 20 + n), 'K' || n, 'ZZ Mhc K' || n, 'No especificado', 'Femenino', DATE '2019-05-01'
  FROM generate_series(1, 2) AS n;

INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM unnest(ARRAY[1, 2, 21, 22]) AS n;
INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion) VALUES
  (pg_temp.id('us', 21), pg_temp.id('us', 1), 'padre'),
  (pg_temp.id('us', 22), pg_temp.id('us', 1), 'padre'),
  (pg_temp.id('us', 21), pg_temp.id('us', 2), 'padre');
INSERT INTO public.ninos_fichas (usuario_id, grado) SELECT pg_temp.id('us', 20 + n), 1 FROM generate_series(1, 2) AS n;

INSERT INTO public.ninos_custodia_restricciones (id, nino_id, persona_nombre, respaldo, activa)
VALUES (pg_temp.id('re', 1), pg_temp.id('us', 21), 'zz mhc  RAFAEL perez', 'ZZ Orden Mhc', true);

GRANT INSERT, SELECT ON t_mhc_failures TO authenticated;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text), pg_temp.id(text, int),
  pg_temp.as_persona(int), pg_temp.mis_hijos()
  TO authenticated;

-- ── a. grants and shape ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: ninos_mis_hijos keeps definer, empty search_path, one signature and its grants',
  $q$SELECT has_function_privilege('authenticated', f, 'EXECUTE')::text || '/' || has_function_privilege('anon', f, 'EXECUTE')::text
            || '/' || coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = f::regprocedure), false)::text
            || '/' || (SELECT p.prosecdef::text || ':' || array_to_string(p.proconfig, ',') FROM pg_proc p WHERE p.oid = f::regprocedure)
            || '/' || (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'ninos_mis_hijos')
       FROM (SELECT 'public.ninos_mis_hijos()' AS f) x$q$,
  'true/false/false/true:search_path=""/1');

-- ── b. reads ─────────────────────────────────────────────────────────

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the restricted parent no longer gets K1 (still gets K2)', 'SELECT pg_temp.mis_hijos()', 'K2');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: the unrestricted parent of K1 still gets K1', 'SELECT pg_temp.mis_hijos()', 'K1');

RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_mhc_failures);
END;
$$;
