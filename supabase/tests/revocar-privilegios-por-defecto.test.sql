-- Suite for 20261208540000_revocar_privilegios_por_defecto (S3). Rolled back.
BEGIN;
CREATE TEMP TABLE pg_temp.r(caso text, ok boolean, detalle text);
INSERT INTO pg_temp.r
SELECT 'a1: no TRUNCATE/REFERENCES/TRIGGER for anon or authenticated on public tables',
       count(*) = 0, count(*)::text
  FROM information_schema.role_table_grants
 WHERE grantee IN ('anon','authenticated') AND table_schema = 'public'
   AND privilege_type IN ('TRUNCATE','REFERENCES','TRIGGER');
INSERT INTO pg_temp.r
SELECT 'a2: authenticated keeps SELECT on usuarios (RLS path unchanged)',
       has_table_privilege('authenticated', 'public.usuarios', 'SELECT'), '';
CREATE TABLE public.zz_privilegios_prueba (id int);
INSERT INTO pg_temp.r
SELECT 'a3: a table created now by postgres gives authenticated no TRUNCATE',
       NOT has_table_privilege('authenticated', 'public.zz_privilegios_prueba', 'TRUNCATE'),
       current_user::text;
DO $$ DECLARE f text; BEGIN
  SELECT string_agg(caso || ' [' || detalle || ']', ' || ') INTO f FROM pg_temp.r WHERE NOT ok;
  RAISE EXCEPTION 'SUITE_RESULT: %', coalesce(f, 'ALL OK');
END $$;
