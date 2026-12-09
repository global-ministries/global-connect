-- T2 (odd/tasks/gdv-lider-miembro.md, S3) — gdv_mi_proxima_reunion(), migration
-- 20261208180000_gdv_mi_proxima_reunion.sql: the next meeting of each Grupo de
-- Vida where the caller is a current member (day, hour, host home name,
-- address and coordinates), and nothing for anybody else.
--
-- Covers:
--   a. A current Miembro gets one row per group that is running (activo, not
--      eliminado, temporada running today), by group name: id, name, day,
--      hour, the host home's nombre_lugar, calle, barrio, referencia, latitud
--      and longitud; a running group without casa or address comes with those
--      fields null. The Líder and the Colíder of the group get it too (the
--      leader's home card reads the place from the same loader).
--   b. A Miembro who left (fecha_salida) and a Miembro with estado 'inactivo'
--      get no row.
--   c. A current Miembro of a group whose temporada ended, of an inactive
--      group and of an eliminado group gets no row for those groups (the
--      Miembro of a) is also in each of them).
--   d. A person with no group gets no row.
--   e. No parameters; definer, stable, empty search_path; authenticated may
--      execute, anon and PUBLIC may not; anon gets 42501.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. The function is called
-- under SET LOCAL ROLE authenticated with request.jwt.claim.sub set to the
-- fixture auth id. Before the migration every case fails (42883, RED).
--
-- People (usuario n = auth n, fictitious "ZZ Pr"):
--   1 MIE  Miembro of G1, G2, G3, G4 and G5
--   2 EXM  Miembro of G1 who left (fecha_salida)
--   3 INA  Miembro of G1 with estado 'inactivo' and no fecha_salida
--   4 NADA no group
--   5 LID  Líder of G1 (and owner of the host home)
--   6 COL  Colíder of G1
-- Groups: G1 active in a running temporada, with the host home "ZZ Pr Casa"
-- and its address; G2 the same in a temporada that ended (2000-2001); G3
-- inactive and G4 eliminado, both in the running temporada; G5 active in the
-- running temporada with no casa and no address.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_pr_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_pr_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e7b10000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'b101' WHEN 'us' THEN 'b102' WHEN 'gr' THEN 'b103'
                       WHEN 'sg' THEN 'b104' WHEN 'te' THEN 'b105' WHEN 'ca' THEN 'b106'
                       WHEN 'di' THEN 'b107' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- What public.gdv_mi_proxima_reunion() returns to person p_n as authenticated,
-- one 'name|day|hh:mi|casa|calle|barrio|referencia|lat|lng|id ok' per row
-- (null fields empty; 'id ok' when grupo_id is the id of the group Gn named
-- 'ZZ Pr Gn'), rows by group name joined with ' ; ', '' for no row,
-- 'error <SQLSTATE>' on error.
CREATE OR REPLACE FUNCTION pg_temp.reuniones(p_n int)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_ids uuid[] := ARRAY(SELECT pg_temp.id('gr', n) FROM generate_series(1, 5) AS n ORDER BY n);
  v_res text;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(string_agg(
           concat_ws('|', r.grupo_nombre, coalesce(r.dia_reunion, ''), coalesce(left(r.hora_reunion, 5), ''),
                     coalesce(r.casa_nombre, ''), coalesce(r.calle, ''), coalesce(r.barrio, ''),
                     coalesce(r.referencia, ''), coalesce(r.latitud::text, ''), coalesce(r.longitud::text, ''),
                     CASE WHEN r.grupo_id = v_ids[right(r.grupo_nombre, 1)::int] THEN 'id ok' ELSE 'id ' || r.grupo_id END),
           ' ; ' ORDER BY r.grupo_nombre), '')
    INTO v_res
    FROM public.gdv_mi_proxima_reunion() r;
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
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-pr-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 6) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', p.n), pg_temp.id('au', p.n), 'ZZ Pr', p.tag, 'zz-pr-' || p.n || '@example.test', 'Soltero', 'Femenino'
  FROM (VALUES (1, 'MIE'), (2, 'EXM'), (3, 'INA'), (4, 'NADA'), (5, 'LID'), (6, 'COL')) AS p(n, tag);

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Pr Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Pr Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Pr Temporada pasada', DATE '2000-01-01', DATE '2001-12-31', false, 'finalizada');
INSERT INTO public.direcciones (id, calle, barrio, referencia, latitud, longitud) VALUES
  (pg_temp.id('di', 1), 'ZZ Pr Calle 1', 'ZZ Pr Barrio', 'ZZ Pr portón azul', 10.4806, -66.9036);
INSERT INTO public.casas_anfitrionas (id, usuario_id, nombre_lugar, direccion_id, activa, aprobada) VALUES
  (pg_temp.id('ca', 1), pg_temp.id('us', 5), 'ZZ Pr Casa', pg_temp.id('di', 1), true, true);
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado,
                           casa_anfitriona_id, direccion_anfitrion_id, dia_reunion, hora_reunion) VALUES
  (pg_temp.id('gr', 1), 'ZZ Pr G1', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
   pg_temp.id('ca', 1), pg_temp.id('di', 1), 'Martes', '19:30'),
  (pg_temp.id('gr', 2), 'ZZ Pr G2', pg_temp.id('te', 2), pg_temp.id('sg', 1), true, 'aprobado', false,
   pg_temp.id('ca', 1), pg_temp.id('di', 1), 'Martes', '19:30'),
  (pg_temp.id('gr', 3), 'ZZ Pr G3', pg_temp.id('te', 1), pg_temp.id('sg', 1), false, 'aprobado', false,
   pg_temp.id('ca', 1), pg_temp.id('di', 1), 'Martes', '19:30'),
  (pg_temp.id('gr', 4), 'ZZ Pr G4', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', true,
   pg_temp.id('ca', 1), pg_temp.id('di', 1), 'Martes', '19:30'),
  (pg_temp.id('gr', 5), 'ZZ Pr G5', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
   NULL, NULL, 'Jueves', '20:00');

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, m.estado, m.salida
  FROM (VALUES (1, 1, 'Miembro', 'activo', NULL::timestamptz),
               (1, 2, 'Miembro', 'activo', now() - interval '30 days'),
               (1, 3, 'Miembro', 'inactivo', NULL),
               (1, 5, 'Líder', 'activo', NULL),
               (1, 6, 'Colíder', 'activo', NULL),
               (2, 1, 'Miembro', 'activo', NULL),
               (3, 1, 'Miembro', 'activo', NULL),
               (4, 1, 'Miembro', 'activo', NULL),
               (5, 1, 'Miembro', 'activo', NULL)) AS m(g, u, rol, estado, salida);

SELECT pg_temp.assert_eq('fixture: groups as name:activo:eliminado:temporada ended:casa',
  $q$SELECT string_agg(g.nombre || ':' || g.activo || ':' || g.eliminado || ':' || (t.fecha_fin < CURRENT_DATE)
                       || ':' || (g.casa_anfitriona_id IS NOT NULL), ' ' ORDER BY g.nombre)
       FROM public.grupos g JOIN public.temporadas t ON t.id = g.temporada_id
      WHERE g.segmento_id = pg_temp.id('sg', 1)$q$,
  'ZZ Pr G1:true:false:false:true ZZ Pr G2:true:false:true:true ZZ Pr G3:false:false:false:true '
  || 'ZZ Pr G4:true:true:false:true ZZ Pr G5:true:false:false:false');

-- ── a. current members ───────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: the current Miembro gets G1 with casa, address and coordinates, and G5 without them',
  $q$SELECT pg_temp.reuniones(1)$q$,
  'ZZ Pr G1|Martes|19:30|ZZ Pr Casa|ZZ Pr Calle 1|ZZ Pr Barrio|ZZ Pr portón azul|10.4806|-66.9036|id ok'
  || ' ; ZZ Pr G5|Jueves|20:00|||||||id ok');
SELECT pg_temp.assert_eq('a2: the Líder and the Colíder get G1',
  $q$SELECT pg_temp.reuniones(5) || ' / ' || pg_temp.reuniones(6)$q$,
  'ZZ Pr G1|Martes|19:30|ZZ Pr Casa|ZZ Pr Calle 1|ZZ Pr Barrio|ZZ Pr portón azul|10.4806|-66.9036|id ok'
  || ' / ZZ Pr G1|Martes|19:30|ZZ Pr Casa|ZZ Pr Calle 1|ZZ Pr Barrio|ZZ Pr portón azul|10.4806|-66.9036|id ok');

-- ── b. former and inactive members ───────────────────────────────────

SELECT pg_temp.assert_eq('b1: the Miembro who left gets no row', $q$SELECT pg_temp.reuniones(2)$q$, '');
SELECT pg_temp.assert_eq('b2: the inactive Miembro gets no row', $q$SELECT pg_temp.reuniones(3)$q$, '');

-- ── c. groups that are over ──────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: no row for the ended, inactive or eliminado group',
  $q$SELECT (position('G2' IN pg_temp.reuniones(1)) + position('G3' IN pg_temp.reuniones(1))
             + position('G4' IN pg_temp.reuniones(1)))::text$q$,
  '0');

-- ── d. no group ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: a person with no group gets no row', $q$SELECT pg_temp.reuniones(4)$q$, '');

-- ── e. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: no parameters, definer, stable, empty search_path, grants',
  $q$SELECT concat_ws('|', pg_get_function_identity_arguments(p.oid), p.prosecdef, p.provolatile,
                      array_to_string(p.proconfig, ','),
                      has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                      has_function_privilege('anon', p.oid, 'EXECUTE'),
                      EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))
       FROM pg_proc p WHERE p.oid = 'public.gdv_mi_proxima_reunion()'::regprocedure$q$,
  -- concat_ws prints booleans with their output function: t / f.
  '|t|s|search_path=""|t|f|f');

CREATE OR REPLACE FUNCTION pg_temp.como_anon() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  SET LOCAL ROLE anon;
  PERFORM * FROM public.gdv_mi_proxima_reunion();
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
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_pr_failures);
END;
$$;
