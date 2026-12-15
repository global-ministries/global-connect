-- Grupos de Vida search (odd/tasks/legacy-screens-anti-ai.md, S17; L14) —
-- migration 20261214120000_grupos_buscar.sql: obtener_grupos_para_usuario
-- gains p_busqueda, matched without accents or case against the group name,
-- the Líder/Colíder "nombre apellido", the segmento, temporada, municipio and
-- parroquia names; '%' and '_' are literal; total_count counts the filtered
-- rows; NULL or blank changes nothing; the audience rule is unchanged.
--
-- Covers:
--   n. group name, as typed and in another case (n1, n2).
--   l. leader name with and without accents/case, whole name or surname
--      (l1-l3); a Colíder (l4); a plain Miembro is not searched (l5).
--   s. segmento without the accent of the data (s1); temporada (s2, with
--      total_count over the filtered rows and p_limit 1); municipio (s3);
--      parroquia with an accent the data does not have (s4).
--   x. no match (x1); '_' and '%' are literal (x2, x3).
--   f. the search is an AND with the other filters (f1).
--   b. NULL, '' and blanks return exactly the unfiltered result (b1).
--   a. audience: the Líder of Norte sees Norte only (a1, also true before
--      the change), never finds Sur by its name (a2) and finds Norte (a3);
--      another person's auth id still returns nothing (a4).
--   c. catalog: one function with that name, its arguments, plpgsql
--      SECURITY DEFINER with search_path=public, grants, comment (c1-c4).
--
-- Run against STAGING, after applying 20261214120000, inside a transaction
-- that is discarded: the last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- fixtures are written as the connection role. On the definition before
-- 20261214120000 every case that passes p_busqueda and every catalog case
-- fails (RED); a1 passes on both (it pins the unchanged audience).
--
-- Staging must hold at least one row in public.estados (a0), for the
-- municipio fixture. Group results are reported by fixture name only (other
-- groups only add to the row count).
--
-- People (usuario n, «ZZ Gb»; account for 1-4):
--   1 ADMIN (admin) · 2 MIEMBRO (no role, member of Sur) · 3 José Zqxpérez,
--   Líder of Norte · 4 María Zqxcolíder, Colíder of Sur.
-- Groups (season «ZZ Gbtemp 2099», active today):
--   Norte  segment «ZZ Gbseg Matrimonios»
--   Sur    segment «ZZ Gbseg Matrimonios»
--   Este   segment «ZZ Gbseg Jóvenes», casa in «ZZ Gbparr Petare»
--          (municipio «ZZ Gbmun Sucre»)

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_gb_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_gb_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e7b50000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'b001' WHEN 'us' THEN 'b002' WHEN 'sg' THEN 'b003' WHEN 'te' THEN 'b004'
                       WHEN 'gr' THEN 'b005' WHEN 'mu' THEN 'b006' WHEN 'pa' THEN 'b007' WHEN 'di' THEN 'b008' END,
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
          set_config('request.jwt.claim.sub', CASE WHEN p_n IS NULL THEN '' ELSE pg_temp.id('au', p_n)::text END, true),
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

-- obtener_grupos_para_usuario as person p_n for the auth id of person p_as
-- (p_n when NULL), p_limit, extra named arguments p_args:
-- 'fixture groups by name (none) #rows t<total_count of the first row>'.
CREATE OR REPLACE FUNCTION pg_temp.ver(p_n int, p_args text, p_limit int DEFAULT 1000, p_as int DEFAULT NULL)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := pg_temp.llamar(p_n, format(
    $f$WITH x AS (SELECT * FROM public.obtener_grupos_para_usuario(%L::uuid, p_limit => %s%s))
       SELECT jsonb_build_object(
         'f', coalesce((SELECT string_agg(replace(x.nombre, 'ZZ Gb ', ''), ',' ORDER BY x.nombre) FROM x WHERE x.nombre LIKE 'ZZ Gb %%'), 'none'),
         'n', (SELECT count(*) FROM x),
         't', (SELECT x.total_count FROM x LIMIT 1))$f$,
    pg_temp.id('au', coalesce(p_as, p_n)), p_limit, p_args));
BEGIN
  IF r ? 'error' THEN RETURN r::text; END IF;
  RETURN (r ->> 'f') || ' #' || (r ->> 'n') || ' t' || coalesce(r ->> 't', '-');
END;
$$;

-- md5 of every row the admin gets (ordered by id) with extra arguments p_args; the error otherwise.
CREATE OR REPLACE FUNCTION pg_temp.huella(p_args text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := pg_temp.llamar(1, format(
    $f$SELECT to_jsonb(count(*) || ':' || md5(coalesce(string_agg(row_to_json(o)::text, '|' ORDER BY o.id), '')))
         FROM public.obtener_grupos_para_usuario(%L::uuid, p_limit => 100000%s) o$f$,
    pg_temp.id('au', 1), p_args));
BEGIN
  IF jsonb_typeof(r) = 'object' THEN RETURN r::text; END IF;
  RETURN r #>> '{}';
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

SELECT pg_temp.assert_eq('a0: staging holds an estado for the municipio fixture',
  $q$SELECT (count(*) > 0)::text FROM public.estados$q$, 'true');

INSERT INTO auth.users (id, email)
SELECT pg_temp.id('au', n), 'zz-gb-' || n || '@example.invalid' FROM generate_series(1, 4) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, genero, estado_civil) VALUES
  (pg_temp.id('us', 1), pg_temp.id('au', 1), 'ZZ Gb', 'Admin',      'Otro', 'Soltero'),
  (pg_temp.id('us', 2), pg_temp.id('au', 2), 'ZZ Gb', 'Zqxmiembro', 'Otro', 'Soltero'),
  (pg_temp.id('us', 3), pg_temp.id('au', 3), 'José',  'Zqxpérez',   'Otro', 'Soltero'),
  (pg_temp.id('us', 4), pg_temp.id('au', 4), 'María', 'Zqxcolíder', 'Otro', 'Soltero');

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 1), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ Gbseg Matrimonios'),
  (pg_temp.id('sg', 2), 'ZZ Gbseg Jóvenes');

INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Gbtemp 2099', CURRENT_DATE - 30, CURRENT_DATE + 300, true, 'activa');

INSERT INTO public.municipios (id, nombre, estado_id)
SELECT pg_temp.id('mu', 1), 'ZZ Gbmun Sucre', (SELECT e.id FROM public.estados e ORDER BY e.id LIMIT 1);

INSERT INTO public.parroquias (id, nombre, municipio_id) VALUES
  (pg_temp.id('pa', 1), 'ZZ Gbparr Petare', pg_temp.id('mu', 1));

INSERT INTO public.direcciones (id, calle, barrio, parroquia_id) VALUES
  (pg_temp.id('di', 1), 'ZZ Gb calle', 'ZZ Gb', pg_temp.id('pa', 1));

INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, direccion_anfitrion_id) VALUES
  (pg_temp.id('gr', 1), 'ZZ Gb Norte', pg_temp.id('te', 1), pg_temp.id('sg', 1), NULL),
  (pg_temp.id('gr', 2), 'ZZ Gb Sur',   pg_temp.id('te', 1), pg_temp.id('sg', 1), NULL),
  (pg_temp.id('gr', 3), 'ZZ Gb Este',  pg_temp.id('te', 1), pg_temp.id('sg', 2), pg_temp.id('di', 1));

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 3), 'Líder'),
  (pg_temp.id('gr', 2), pg_temp.id('us', 4), 'Colíder'),
  (pg_temp.id('gr', 2), pg_temp.id('us', 2), 'Miembro');

-- ── n. group name ────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('n1: the group name as typed',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'ZZ Gb Norte'$a$)$q$, 'Norte #1 t1');
SELECT pg_temp.assert_eq('n2: the group name in another case, with blanks around',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => '  zz gb NORTE  '$a$)$q$, 'Norte #1 t1');

-- ── l. leaders ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('l1: the Líder by "nombre apellido" without accents, lower case',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'jose zqxperez'$a$)$q$, 'Norte #1 t1');
SELECT pg_temp.assert_eq('l2: the Líder in upper case with accents',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'JOSÉ ZQXPÉREZ'$a$)$q$, 'Norte #1 t1');
SELECT pg_temp.assert_eq('l3: the Líder by surname only',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'Zqxpérez'$a$)$q$, 'Norte #1 t1');
SELECT pg_temp.assert_eq('l4: the Colíder',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'maria zqxcolider'$a$)$q$, 'Sur #1 t1');
SELECT pg_temp.assert_eq('l5: a plain Miembro is not searched',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'zqxmiembro'$a$)$q$, 'none #0 t-');

-- ── s. segmento, temporada, municipio, parroquia ─────────────────────

SELECT pg_temp.assert_eq('s1: the segmento, without the accent of the data',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'GBSEG JOVENES'$a$)$q$, 'Este #1 t1');
SELECT pg_temp.assert_eq('s2: the temporada; total_count counts the 3 filtered rows with p_limit 1',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'gbtemp 2099'$a$, 1)$q$, 'Este #1 t3');
SELECT pg_temp.assert_eq('s3: the municipio',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'gbmun sucre'$a$)$q$, 'Este #1 t1');
SELECT pg_temp.assert_eq('s4: the parroquia, with an accent the data does not have',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'gbparr petáre'$a$)$q$, 'Este #1 t1');

-- ── x. no match, literal wildcards ───────────────────────────────────

SELECT pg_temp.assert_eq('x1: no match',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'zz gb no existe'$a$)$q$, 'none #0 t-');
SELECT pg_temp.assert_eq('x2: ''_'' is literal (it would match the o of Norte)',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'zz gb n_rte'$a$)$q$, 'none #0 t-');
SELECT pg_temp.assert_eq('x3: ''%'' is literal (it would match every fixture group)',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'zz gb%'$a$)$q$, 'none #0 t-');

-- ── f. with the other filters ────────────────────────────────────────

SELECT pg_temp.assert_eq('f1: every fixture group, then AND the segmento filter',
  $q$SELECT pg_temp.ver(1, $a$, p_busqueda => 'zz gb'$a$) || ' / '
            || pg_temp.ver(1, format(', p_busqueda => %L, p_segmento_id => %L::uuid', 'zz gb', pg_temp.id('sg', 2)))$q$,
  'Este,Norte,Sur #3 t3 / Este #1 t1');

-- ── b. NULL and blank change nothing ─────────────────────────────────

SELECT pg_temp.assert_eq('b1: NULL, '''' and blanks return the same rows as no p_busqueda (and some rows)',
  $q$SELECT CASE
              WHEN pg_temp.huella('') = pg_temp.huella(', p_busqueda => NULL')
               AND pg_temp.huella('') = pg_temp.huella($a$, p_busqueda => ''$a$)
               AND pg_temp.huella('') = pg_temp.huella($a$, p_busqueda => '   '$a$)
               AND split_part(pg_temp.huella(''), ':', 1)::int >= 3
              THEN 'same'
              ELSE pg_temp.huella('') || ' / ' || pg_temp.huella(', p_busqueda => NULL') || ' / '
                   || pg_temp.huella($a$, p_busqueda => ''$a$) || ' / ' || pg_temp.huella($a$, p_busqueda => '   '$a$)
            END$q$,
  'same');

-- ── a. audience ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: the Líder of Norte sees Norte only among the fixture groups (no search)',
  $q$SELECT split_part(pg_temp.ver(3, ''), ' ', 1)$q$, 'Norte');
SELECT pg_temp.assert_eq('a2: the Líder of Norte never finds Sur by its name',
  $q$SELECT pg_temp.ver(3, $a$, p_busqueda => 'zz gb sur'$a$)$q$, 'none #0 t-');
SELECT pg_temp.assert_eq('a3: the Líder of Norte finds Norte; Sur and Este stay out of "zz gb"',
  $q$SELECT pg_temp.ver(3, $a$, p_busqueda => 'zz gb'$a$)$q$, 'Norte #1 t1');
SELECT pg_temp.assert_eq('a4: the Líder passing the admin''s auth id gets nothing (identity guard kept)',
  $q$SELECT pg_temp.ver(3, $a$, p_busqueda => 'zz gb'$a$, 1000, 1)$q$, 'none #0 t-');

-- ── c. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: one public function named obtener_grupos_para_usuario, with p_busqueda last',
  $q$SELECT count(*) || ' | ' || string_agg(pg_get_function_identity_arguments(p.oid), '')
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'obtener_grupos_para_usuario'$q$,
  '1 | p_auth_id uuid, p_segmento_id uuid, p_temporada_id uuid, p_activo boolean, p_municipio_id uuid, p_parroquia_id uuid, p_limit integer, p_offset integer, p_eliminado boolean, p_estado_temporal text, p_solo_mios boolean, p_busqueda text');
SELECT pg_temp.assert_eq('c2: plpgsql, SECURITY DEFINER, search_path=public',
  $q$SELECT l.lanname || '|' || p.prosecdef || '|' || array_to_string(p.proconfig, ',')
       FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
      WHERE p.oid = 'public.obtener_grupos_para_usuario(uuid,uuid,uuid,boolean,uuid,uuid,integer,integer,boolean,text,boolean,text)'::regprocedure$q$,
  'plpgsql|true|search_path=public');
SELECT pg_temp.assert_eq('c3: EXECUTE for authenticated and service_role, not anon nor PUBLIC',
  $q$SELECT concat_ws('|',
              has_function_privilege('authenticated', f.oid, 'EXECUTE'),
              has_function_privilege('service_role', f.oid, 'EXECUTE'),
              has_function_privilege('anon', f.oid, 'EXECUTE'),
              EXISTS (SELECT 1 FROM aclexplode(f.acl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))
       FROM (SELECT p.oid, p.proacl AS acl FROM pg_proc p
              WHERE p.oid = 'public.obtener_grupos_para_usuario(uuid,uuid,uuid,boolean,uuid,uuid,integer,integer,boolean,text,boolean,text)'::regprocedure) f$q$,
  -- concat_ws prints booleans with their output function: t / f.
  't|t|f|f');
SELECT pg_temp.assert_eq('c4: the comment is restated',
  $q$SELECT obj_description('public.obtener_grupos_para_usuario(uuid,uuid,uuid,boolean,uuid,uuid,integer,integer,boolean,text,boolean,text)'::regprocedure, 'pg_proc')$q$,
  'Lista grupos para usuario. DG scopeado por director_general_segmentos. Admin/Pastor ven todo.');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_gb_failures);
END;
$$;
