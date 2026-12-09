-- T5 (odd/tasks/gdv-lider-miembro.md, S5, L3, L7) — the street and
-- coordinates of a Casa Anfitriona go only to its group, its leaders and the
-- direction, migration 20261208210000_casas_direccion_privada.sql.
--
-- Covers:
--   a. Direct SELECT on direcciones by id, as each person (role authenticated):
--      the address of casa C1 is read by admin, pastor, the owner, the
--      co-host, a current Miembro and the Líder of G1 (G1 meets at C1) and
--      the director de etapa assigned to G1; it is NOT read by a Miembro of
--      G2 (another group of the same segment), a Miembro of G1 who left, an
--      inactive Miembro of G1, a Líder of G1 who left, the Líder of G2, a
--      director de etapa of the same segment not assigned to G1, the owner of
--      another casa and a person with no link (before the migration all of
--      them read it: RED).
--      The address of C2 (G2 meets there) is read by G2's Miembro and Líder
--      and its owner, not by G1's Miembro nor G1's director de etapa. The
--      address of C3, where only an inactive group G4 meets, is not read by
--      G4's Miembro; its owner reads it. The address of C1 is not read by M6,
--      current Miembro of G6 (activo, meets at C1) whose temporada T2 ended.
--   g. obtener_detalle_grupo(M6, G6) answers with direccion null.
--   b. A person's own address and family address: the person reads both, a
--      person with no link reads neither (unchanged).
--   c. casas_zona(ids) gives name, barrio and capacity of the casas the
--      caller may list (obtener_casas_visibles_ids), filtered to ids: G2's
--      Líder and the unassigned director de etapa get C1 (its owner is a
--      member of G2) though they cannot read its street; admin gets what it
--      asks for; a person with no casa to list gets nothing. Its result has
--      no street or coordinate column.
--   d. gdv_mi_proxima_reunion takes the casa's address (C1), not the group's
--      own direccion_anfitrion_id; a group without casa keeps its own address.
--   e. casas_map_user_can_view_group: a current Miembro of G1 yes, an inactive
--      or former Miembro no.
--   f. Catalog: puede_ver_direccion_casa(uuid) and casas_zona(uuid[]) are
--      definer, stable, empty search_path, executable by authenticated, not
--      by anon or PUBLIC; casas_zona returns id, nombre_lugar, barrio,
--      capacidad. The direcciones policies keep their three names and
--      commands; the SELECT one calls puede_ver_direccion and
--      puede_ver_direccion_casa. authenticated cannot SELECT
--      v_mapa_grupos_vida, service_role can. casas_map_user_can_view_group is
--      not executable by authenticated.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Reads run under
-- SET LOCAL ROLE authenticated with request.jwt.claim.sub set to the fixture
-- auth id. Before the migration a (the "0" cases), c, d, e and f fail (RED).
--
-- People (usuario n = auth n, fictitious "ZZ Cz"):
--   1 ADM admin            2 PA pastor
--   3 OWN owner of C1, current Miembro of G2
--   4 COH co-host of C1
--   5 MIE current Miembro of G1, G4 and G5; own and family address
--   6 LID Líder of G1      7 DE director de etapa of S1 assigned to G1
--   8 OTR Miembro of G2    9 EXM Miembro of G1 who left
--   10 INA Miembro of G1 with estado 'inactivo'
--   11 EXL Líder of G1 who left        12 LIDX Líder of G2
--   13 DE2 director de etapa of S1 assigned to G3 only
--   14 NADA no link        15 OW2 owner of C2      16 OW3 owner of C3
--   17 M6 current Miembro of G6
-- Groups of segment S1 in a running temporada: G1 meets at C1 and also has
-- its own direccion_anfitrion_id (di 4); G2 meets at C2; G3 has no casa; G4
-- is inactive and meets at C3; G5 has no casa and its own address (di 5).
-- G6 is activo, meets at C1 and has its own direccion_anfitrion_id (di 6, as
-- upsertDireccion creates it), in temporada T2 (2000-01-01..2001-01-01), which
-- ended.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cz_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cz_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e7b30000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c301' WHEN 'us' THEN 'c302' WHEN 'gr' THEN 'c303'
                       WHEN 'sg' THEN 'c304' WHEN 'te' THEN 'c305' WHEN 'ca' THEN 'c306'
                       WHEN 'di' THEN 'c307' WHEN 'sl' THEN 'c308' WHEN 'fa' THEN 'c309' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.como(p_n int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('au', p_n), 'role', 'authenticated')::text, true),
          set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
END;
$$;

-- How many rows of direcciones with id di p_d person p_n reads as
-- authenticated ('error <SQLSTATE>' on error).
CREATE OR REPLACE FUNCTION pg_temp.ve(p_n int, p_d int)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_dir uuid := pg_temp.id('di', p_d);
  v_n bigint;
BEGIN
  PERFORM pg_temp.como(p_n);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_n FROM public.direcciones d WHERE d.id = v_dir;
  RESET ROLE;
  RETURN v_n::text;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- 'TAG:n' for each person of p_people reading di p_d, by person number.
CREATE OR REPLACE FUNCTION pg_temp.matriz(p_d int, p_people int[])
RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(t.tag || ':' || pg_temp.ve(t.n, p_d), ' ' ORDER BY t.n)
    FROM (VALUES (1, 'ADM'), (2, 'PA'), (3, 'OWN'), (4, 'COH'), (5, 'MIE'), (6, 'LID'), (7, 'DE'),
                 (8, 'OTR'), (9, 'EXM'), (10, 'INA'), (11, 'EXL'), (12, 'LIDX'), (13, 'DE2'),
                 (14, 'NADA'), (15, 'OW2'), (16, 'OW3'), (17, 'M6')) AS t(n, tag)
   WHERE t.n = ANY (p_people);
$$;

-- What casas_zona returns to person p_n for casas Cn of p_casas, as
-- 'name|barrio|capacidad|id ok' by name joined with ' ; ', '' for no row.
CREATE OR REPLACE FUNCTION pg_temp.zona(p_n int, p_casas int[])
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_ids uuid[] := ARRAY(SELECT pg_temp.id('ca', n) FROM unnest(p_casas) AS n);
  v_res text;
BEGIN
  PERFORM pg_temp.como(p_n);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(string_agg(concat_ws('|', z.nombre_lugar, coalesce(z.barrio, ''), coalesce(z.capacidad::text, ''),
                                       CASE WHEN z.id = ANY (v_ids) THEN 'id ok' ELSE 'id ' || z.id END),
                             ' ; ' ORDER BY z.nombre_lugar), '')
    INTO v_res
    FROM public.casas_zona(v_ids) z;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- gdv_mi_proxima_reunion for person p_n: 'group|casa|calle' by group name.
CREATE OR REPLACE FUNCTION pg_temp.reunion(p_n int)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_res text;
BEGIN
  PERFORM pg_temp.como(p_n);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(string_agg(concat_ws('|', r.grupo_nombre, coalesce(r.casa_nombre, ''), coalesce(r.calle, '')),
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

-- The type of the 'direccion' key of obtener_detalle_grupo for person p_n and
-- group Gg as authenticated ('no answer' when the function returns null).
CREATE OR REPLACE FUNCTION pg_temp.detalle_direccion(p_n int, p_g int)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  -- Resolved before SET LOCAL ROLE: authenticated has no USAGE on pg_temp.
  v_auth uuid := pg_temp.id('au', p_n);
  v_grupo uuid := pg_temp.id('gr', p_g);
  v_res jsonb;
BEGIN
  PERFORM pg_temp.como(p_n);
  SET LOCAL ROLE authenticated;
  v_res := public.obtener_detalle_grupo(v_auth, v_grupo);
  RESET ROLE;
  RETURN CASE WHEN v_res IS NULL THEN 'no answer' ELSE jsonb_typeof(v_res -> 'direccion') END;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- casas_map_user_can_view_group for person p_n and group Gg, as the connection
-- role with p_n's session claims.
CREATE OR REPLACE FUNCTION pg_temp.mapa(p_n int, p_g int)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.como(p_n);
  RETURN public.casas_map_user_can_view_group(pg_temp.id('au', p_n), pg_temp.id('gr', p_g))::text;
EXCEPTION
  WHEN OTHERS THEN
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-cz-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 17) AS n;

INSERT INTO public.direcciones (id, calle, barrio, referencia, latitud, longitud) VALUES
  (pg_temp.id('di', 1), 'ZZ Cz Calle 1', 'ZZ Cz Barrio 1', 'ZZ Cz portón 1', 10.1, -66.1),
  (pg_temp.id('di', 2), 'ZZ Cz Calle 2', 'ZZ Cz Barrio 2', NULL, 10.2, -66.2),
  (pg_temp.id('di', 3), 'ZZ Cz Calle 3', 'ZZ Cz Barrio 3', NULL, 10.3, -66.3),
  (pg_temp.id('di', 4), 'ZZ Cz Calle grupo 1', 'ZZ Cz Barrio grupo 1', NULL, NULL, NULL),
  (pg_temp.id('di', 5), 'ZZ Cz Calle grupo 5', 'ZZ Cz Barrio grupo 5', NULL, NULL, NULL),
  (pg_temp.id('di', 6), 'ZZ Cz Calle grupo 6', 'ZZ Cz Barrio grupo 6', NULL, NULL, NULL),
  (pg_temp.id('di', 20), 'ZZ Cz Calle MIE', 'ZZ Cz Barrio MIE', NULL, NULL, NULL),
  (pg_temp.id('di', 21), 'ZZ Cz Calle familia', 'ZZ Cz Barrio familia', NULL, NULL, NULL);
INSERT INTO public.familias (id, nombre, direccion_id) VALUES
  (pg_temp.id('fa', 1), 'ZZ Cz Familia', pg_temp.id('di', 21));

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero, direccion_id, familia_id)
SELECT pg_temp.id('us', p.n), pg_temp.id('au', p.n), 'ZZ Cz', p.tag, 'zz-cz-' || p.n || '@example.test', 'Soltero', 'Femenino',
       CASE WHEN p.n = 5 THEN pg_temp.id('di', 20) END, CASE WHEN p.n = 5 THEN pg_temp.id('fa', 1) END
  FROM (VALUES (1, 'ADM'), (2, 'PA'), (3, 'OWN'), (4, 'COH'), (5, 'MIE'), (6, 'LID'), (7, 'DE'),
               (8, 'OTR'), (9, 'EXM'), (10, 'INA'), (11, 'EXL'), (12, 'LIDX'), (13, 'DE2'),
               (14, 'NADA'), (15, 'OW2'), (16, 'OW3'), (17, 'M6')) AS p(n, tag);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 1), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 2), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'pastor';

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Cz Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Cz Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Cz Temporada pasada', DATE '2000-01-01', DATE '2001-01-01', false, 'finalizada');

INSERT INTO public.casas_anfitrionas (id, usuario_id, co_anfitrion_id, nombre_lugar, direccion_id, capacidad_maxima, activa, aprobada) VALUES
  (pg_temp.id('ca', 1), pg_temp.id('us', 3), pg_temp.id('us', 4), 'ZZ Cz Casa 1', pg_temp.id('di', 1), 12, true, true),
  (pg_temp.id('ca', 2), pg_temp.id('us', 15), NULL, 'ZZ Cz Casa 2', pg_temp.id('di', 2), 8, true, true),
  (pg_temp.id('ca', 3), pg_temp.id('us', 16), NULL, 'ZZ Cz Casa 3', pg_temp.id('di', 3), NULL, true, true);

INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado,
                           casa_anfitriona_id, direccion_anfitrion_id, dia_reunion, hora_reunion) VALUES
  (pg_temp.id('gr', 1), 'ZZ Cz G1', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
   pg_temp.id('ca', 1), pg_temp.id('di', 4), 'Martes', '19:30'),
  (pg_temp.id('gr', 2), 'ZZ Cz G2', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
   pg_temp.id('ca', 2), NULL, 'Miércoles', '19:30'),
  (pg_temp.id('gr', 3), 'ZZ Cz G3', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
   NULL, NULL, 'Jueves', '19:30'),
  (pg_temp.id('gr', 4), 'ZZ Cz G4', pg_temp.id('te', 1), pg_temp.id('sg', 1), false, 'aprobado', false,
   pg_temp.id('ca', 3), NULL, 'Viernes', '19:30'),
  (pg_temp.id('gr', 5), 'ZZ Cz G5', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
   NULL, pg_temp.id('di', 5), 'Sábado', '10:00'),
  (pg_temp.id('gr', 6), 'ZZ Cz G6', pg_temp.id('te', 2), pg_temp.id('sg', 1), true, 'aprobado', false,
   pg_temp.id('ca', 1), pg_temp.id('di', 6), 'Lunes', '19:30');

-- Directores de etapa of S1 (the phase-1 trigger gives director-etapa): DE
-- assigned to G1, DE2 to G3 only.
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 7), pg_temp.id('sg', 1), pg_temp.id('us', 7), 'director_etapa'),
  (pg_temp.id('sl', 13), pg_temp.id('sg', 1), pg_temp.id('us', 13), 'director_etapa');
INSERT INTO public.director_etapa_grupos (grupo_id, director_etapa_id) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('sl', 7)),
  (pg_temp.id('gr', 3), pg_temp.id('sl', 13));

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, m.estado, m.salida
  FROM (VALUES (1, 5, 'Miembro', 'activo', NULL::timestamptz),
               (1, 6, 'Líder', 'activo', NULL),
               (1, 9, 'Miembro', 'activo', now() - interval '30 days'),
               (1, 10, 'Miembro', 'inactivo', NULL),
               (1, 11, 'Líder', 'activo', now() - interval '30 days'),
               (2, 3, 'Miembro', 'activo', NULL),
               (2, 8, 'Miembro', 'activo', NULL),
               (2, 12, 'Líder', 'activo', NULL),
               (4, 5, 'Miembro', 'activo', NULL),
               (5, 5, 'Miembro', 'activo', NULL),
               (6, 17, 'Miembro', 'activo', NULL)) AS m(g, u, rol, estado, salida);

SELECT pg_temp.assert_eq('fixture: system roles of the people with one',
  $q$SELECT string_agg(u.apellido || ':' || r.roles, ' ' ORDER BY u.apellido COLLATE "C")
       FROM public.usuarios u
       JOIN LATERAL (SELECT string_agg(rs.nombre_interno, ',' ORDER BY rs.nombre_interno) AS roles
                       FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
                      WHERE ur.usuario_id = u.id AND rs.nombre_interno <> 'miembro') r ON r.roles IS NOT NULL
      WHERE u.nombre = 'ZZ Cz'$q$,
  'ADM:admin DE:director-etapa DE2:director-etapa LID:lider LIDX:lider PA:pastor');

-- ── a. the street of a casa ──────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: C1 is read by admin, pastor, owner, co-host, G1 Miembro and Líder, G1 director de etapa',
  $q$SELECT pg_temp.matriz(1, ARRAY[1, 2, 3, 4, 5, 6, 7])$q$,
  'ADM:1 PA:1 OWN:1 COH:1 MIE:1 LID:1 DE:1');
SELECT pg_temp.assert_eq('a2: C1 is not read by another group, former, inactive, unrelated leader, unassigned director, others',
  $q$SELECT pg_temp.matriz(1, ARRAY[8, 9, 10, 11, 12, 13, 14, 15, 16])$q$,
  'OTR:0 EXM:0 INA:0 EXL:0 LIDX:0 DE2:0 NADA:0 OW2:0 OW3:0');
SELECT pg_temp.assert_eq('a3: C2 is read by G2 Miembro, G2 Líder and its owner, not by G1 Miembro or G1 director',
  $q$SELECT pg_temp.matriz(2, ARRAY[5, 7, 8, 12, 15])$q$,
  'MIE:0 DE:0 OTR:1 LIDX:1 OW2:1');
SELECT pg_temp.assert_eq('a4: C3 (only an inactive group meets there) is read by its owner, not by that group''s Miembro',
  $q$SELECT pg_temp.matriz(3, ARRAY[5, 16])$q$,
  'MIE:0 OW3:1');
SELECT pg_temp.assert_eq('a5: C1 is not read by the current Miembro of an active group meeting there whose temporada ended',
  $q$SELECT pg_temp.matriz(1, ARRAY[17])$q$,
  'M6:0');

-- ── b. own and family addresses ──────────────────────────────────────

SELECT pg_temp.assert_eq('b1: own address read by the person, not by a person with no link',
  $q$SELECT pg_temp.matriz(20, ARRAY[5, 14])$q$, 'MIE:1 NADA:0');
SELECT pg_temp.assert_eq('b2: family address read by the person, not by a person with no link',
  $q$SELECT pg_temp.matriz(21, ARRAY[5, 14])$q$, 'MIE:1 NADA:0');

-- ── c. casas_zona ────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: G2 Líder gets the zone of C1 only (the casa they may list)',
  $q$SELECT pg_temp.zona(12, ARRAY[1, 2, 3])$q$, 'ZZ Cz Casa 1|ZZ Cz Barrio 1|12|id ok');
SELECT pg_temp.assert_eq('c2: the unassigned director de etapa gets the zone of C1',
  $q$SELECT pg_temp.zona(13, ARRAY[1, 2, 3])$q$, 'ZZ Cz Casa 1|ZZ Cz Barrio 1|12|id ok');
SELECT pg_temp.assert_eq('c3: admin gets only the casas asked for',
  $q$SELECT pg_temp.zona(1, ARRAY[2, 3])$q$, 'ZZ Cz Casa 2|ZZ Cz Barrio 2|8|id ok ; ZZ Cz Casa 3|ZZ Cz Barrio 3||id ok');
SELECT pg_temp.assert_eq('c4: a person with no casa to list gets nothing',
  $q$SELECT pg_temp.zona(14, ARRAY[1, 2, 3])$q$, '');
SELECT pg_temp.assert_eq('c5: no casas asked, no rows',
  $q$SELECT pg_temp.zona(1, ARRAY[]::int[])$q$, '');

-- ── d. the next meeting takes the casa's address ─────────────────────

SELECT pg_temp.assert_eq('d1: G1 with the address of C1, G5 with its own address',
  $q$SELECT pg_temp.reunion(5)$q$,
  'ZZ Cz G1|ZZ Cz Casa 1|ZZ Cz Calle 1 ; ZZ Cz G5||ZZ Cz Calle grupo 5');

-- ── e. casas_map_user_can_view_group ─────────────────────────────────

SELECT pg_temp.assert_eq('e1: current Miembro yes, inactive Miembro no, former Miembro no',
  $q$SELECT pg_temp.mapa(5, 1) || ' ' || pg_temp.mapa(10, 1) || ' ' || pg_temp.mapa(9, 1)$q$,
  'true false false');

-- ── g. the group detail of an ended temporada ──────────────────────────

SELECT pg_temp.assert_eq('g1: obtener_detalle_grupo(M6, G6) has direccion null',
  $q$SELECT pg_temp.detalle_direccion(17, 6)$q$,
  'null');

-- ── f. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('f1: puede_ver_direccion_casa signature, definer, stable, empty search_path, grants',
  $q$SELECT concat_ws('|', pg_get_function_identity_arguments(p.oid), p.prosecdef, p.provolatile,
                      array_to_string(p.proconfig, ','),
                      has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                      has_function_privilege('anon', p.oid, 'EXECUTE'),
                      EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))
       FROM pg_proc p WHERE p.oid = 'public.puede_ver_direccion_casa(uuid)'::regprocedure$q$,
  'p_casa_id uuid|t|s|search_path=""|t|f|f');
SELECT pg_temp.assert_eq('f2: casas_zona signature, result, definer, stable, empty search_path, grants',
  $q$SELECT concat_ws('|', pg_get_function_identity_arguments(p.oid), pg_get_function_result(p.oid), p.prosecdef,
                      p.provolatile, array_to_string(p.proconfig, ','),
                      has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                      has_function_privilege('anon', p.oid, 'EXECUTE'),
                      EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))
       FROM pg_proc p WHERE p.oid = 'public.casas_zona(uuid[])'::regprocedure$q$,
  'p_casa_ids uuid[]|TABLE(id uuid, nombre_lugar text, barrio text, capacidad integer)|t|s|search_path=""|t|f|f');
SELECT pg_temp.assert_eq('f3: direcciones keeps its three policies and commands',
  $q$SELECT string_agg(policyname || ':' || cmd, ' ' ORDER BY policyname)
       FROM pg_policies WHERE schemaname = 'public' AND tablename = 'direcciones'$q$,
  'direcciones_insert_con_sesion:INSERT direcciones_select_segun_ficha_grupo_o_casa:SELECT '
  || 'direcciones_update_segun_ficha_o_grupo:UPDATE');
SELECT pg_temp.assert_eq('f4: the SELECT policy calls puede_ver_direccion and puede_ver_direccion_casa',
  $q$SELECT (position('puede_ver_direccion(id)' IN qual) > 0) || '|' || (position('puede_ver_direccion_casa(c.id)' IN qual) > 0)
       FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'direcciones' AND policyname = 'direcciones_select_segun_ficha_grupo_o_casa'$q$,
  'true|true');
SELECT pg_temp.assert_eq('f5: v_mapa_grupos_vida not readable by authenticated, readable by service_role',
  $q$SELECT has_table_privilege('authenticated', 'public.v_mapa_grupos_vida', 'SELECT') || '|'
            || has_table_privilege('service_role', 'public.v_mapa_grupos_vida', 'SELECT')$q$,
  'false|true');
SELECT pg_temp.assert_eq('f6: casas_map_user_can_view_group not executable by authenticated or anon',
  $q$SELECT has_function_privilege('authenticated', 'public.casas_map_user_can_view_group(uuid,uuid)', 'EXECUTE') || '|'
            || has_function_privilege('anon', 'public.casas_map_user_can_view_group(uuid,uuid)', 'EXECUTE')$q$,
  'false|false');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_cz_failures);
END;
$$;
