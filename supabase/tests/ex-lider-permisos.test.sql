-- T1, S2 (odd/tasks/pendientes-tecnicos.md: "Un ex Líder (sin vínculo vigente
-- con el grupo) no puede leer la dirección manual del grupo
-- (puede_ver_direccion) ni gestionar miembros (puede_gestionar_miembros)") —
-- migration 20261208520000_ex_lider_permisos.sql: only a current link counts
-- (fecha_salida IS NULL and COALESCE(estado, 'activo') = 'activo', in a group
-- that is not over: not eliminado, and its temporada not started yet or the
-- group activo with the temporada not ended).
--
-- Each case reads 'puede_ver_direccion(the group's manual address) /
-- puede_gestionar_miembros(the person, the group)' as the person.
--
-- Covers:
--   l. Líderes: current Líder of G1 true/true; former Líder (fecha_salida set)
--      false/false; Líder with estado 'inactivo' false/false; current Líder
--      of G2 (temporada ended) false/false; current Líder of G3 (future
--      temporada) true/true (PRESERVE: a future group is not over).
--   p. Offices (PRESERVE): admin, pastor, director general (Seg 1, alcance
--      'segmento') and the director de etapa assigned to G1 and G2 keep
--      true/true on G1 and on G2 (temporada ended).
--   m. Members: current Miembro and current Colíder of G1 true/false
--      (PRESERVE); a former Miembro (fecha_salida set) false/false (the same
--      hole: before, puede_ver_grupo let any grupo_miembros row read the
--      address).
--   n. Nobody: a person without a link and no session false/false.
--   d. obtener_detalle_grupo: 'direccion' (its calle) only with a current
--      link or an office: the current Líder of G1 and of G3 (future) get it;
--      the former Líder, the inactive Líder and the Líder of G2 (ended) get
--      null; admin, pastor, director general and the assigned director de
--      etapa get it on G1 and G2 (PRESERVE). The former Líder keeps every
--      other key, the private notes and the members list with contacts
--      (PRESERVE), and the payload's
--      puede_gestionar_miembros follows the fixed function.
--   c. Catalog (the three functions): signatures, definer, volatility, search_path and EXECUTE
--      (authenticated and service_role, not anon nor PUBLIC) unchanged.
--
-- Run against STAGING, after applying the migration, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state is written as the connection role. Each read-back is its own
-- statement through VOLATILE helpers. Without the migration l2, l3, l4 and m2
-- fail (expected false/false, got true/true or true/false), and d2 fails
-- (expected null addresses, got the calle) (RED).
--
-- People (usuario n, «ZZ ExlP», account for every n):
--   1 ADMIN · 2 PASTOR · 3 DG (director-general, Seg 1) · 4 DE
--   (director-etapa, assigned to G1 and G2) · 5 Líder G1 · 6 Líder G1 who
--   left · 7 Líder G1 estado 'inactivo' · 8 Miembro G1 · 9 Miembro G1 who
--   left · 10 Líder G2 · 11 Líder G3 · 12 no link · 13 Colíder G1.
-- Grupos de Vida (Seg 1, activo, address di n): G1 current temporada · G2
-- temporada ended · G3 temporada from 2099.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_exl_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_exl_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e7c10000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'di' THEN 'a00a' WHEN 'sl' THEN 'a00c' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- What p_sql returns to person p_n as authenticated (NULL: no session); {"error": SQLSTATE, "msg": SQLERRM}
-- on error. p_sql must not call pg_temp.
CREATE OR REPLACE FUNCTION pg_temp.llamar(p_n int, p_sql text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE AS $$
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

-- 'puede_ver_direccion/puede_gestionar_miembros' of person p_n on group p_g
-- ('SQLSTATE message' on error). p_n NULL: no session (asks for person 12).
CREATE OR REPLACE FUNCTION pg_temp.permisos(p_n int, p_g int)
RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  v jsonb;
BEGIN
  v := pg_temp.llamar(p_n, format(
         'SELECT jsonb_build_object(''d'', public.puede_ver_direccion(%L::uuid), ''g'', public.puede_gestionar_miembros(%L::uuid, %L::uuid))',
         pg_temp.id('di', p_g), pg_temp.id('au', coalesce(p_n, 12)), pg_temp.id('gr', p_g)));
  IF v ? 'error' THEN
    RETURN (v ->> 'error') || ' ' || (v ->> 'msg');
  END IF;
  RETURN coalesce(v ->> 'd', 'null') || '/' || coalesce(v ->> 'g', 'null');
END;
$$;

-- 'calle of direccion (null) / puede_gestionar_miembros' of obtener_detalle_grupo
-- for person p_n on group p_g ('NULL' when it answers null; 'SQLSTATE message' on error).
CREATE OR REPLACE FUNCTION pg_temp.detalle(p_n int, p_g int)
RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  v jsonb;
BEGIN
  v := pg_temp.llamar(p_n, format('SELECT public.obtener_detalle_grupo(%L::uuid, %L::uuid)',
                                  pg_temp.id('au', p_n), pg_temp.id('gr', p_g)));
  IF v IS NULL THEN
    RETURN 'NULL';
  ELSIF v ? 'error' THEN
    RETURN (v ->> 'error') || ' ' || (v ->> 'msg');
  END IF;
  RETURN coalesce(v -> 'direccion' ->> 'calle', 'null') || '/' || coalesce(v ->> 'puede_gestionar_miembros', 'null');
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-exl-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 13) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ ExlP', 'L' || n, 'zz-exl-' || n || '@example.test',
       'Soltero', 'Femenino'
  FROM generate_series(1, 13) AS n;

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Exl Seg 1');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Exl Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Exl Temporada que terminó', DATE '2000-01-01', DATE '2001-12-31', true, 'activa'),
  (pg_temp.id('te', 3), 'ZZ Exl Temporada futura', DATE '2099-01-01', DATE '2099-12-31', true, 'activa');

INSERT INTO public.direcciones (id, calle, barrio)
SELECT pg_temp.id('di', n), 'ZZ Exl calle ' || n, 'ZZ Exl' FROM generate_series(1, 3) AS n;

INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, direccion_anfitrion_id,
                           notas_privadas)
SELECT pg_temp.id('gr', n), 'ZZ Exl G' || n, pg_temp.id('te', n), pg_temp.id('sg', 1), true, 'aprobado', false,
       pg_temp.id('di', n), 'ZZ Exl nota ' || n
  FROM generate_series(1, 3) AS n;

-- (grupo, usuario, rol, estado, left).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, m.estado,
       CASE WHEN m.salio THEN now() - interval '30 days' END
  FROM (VALUES (1, 5, 'Líder', 'activo', false), (1, 6, 'Líder', 'activo', true),
               (1, 7, 'Líder', 'inactivo', false), (1, 8, 'Miembro', 'activo', false),
               (1, 9, 'Miembro', 'activo', true), (1, 13, 'Colíder', 'activo', false),
               (2, 10, 'Líder', 'activo', false), (3, 11, 'Líder', 'activo', false))
       AS m(g, u, rol, estado, salio);

INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 3), pg_temp.id('sg', 1), 'segmento');
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 4), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1)),
  (pg_temp.id('sl', 1), pg_temp.id('gr', 2));

-- After the links: a trigger may already derive director-etapa from them.
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'pastor'), (3, 'director-general'), (4, 'director-etapa')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol
ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING;

-- ── l. Líderes ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('l1: the current Líder of G1 reads the address and manages members',
  $q$SELECT pg_temp.permisos(5, 1)$q$, 'true/true');
SELECT pg_temp.assert_eq('l2: a former Líder of G1 (fecha_salida set) does neither',
  $q$SELECT pg_temp.permisos(6, 1)$q$, 'false/false');
SELECT pg_temp.assert_eq('l3: a Líder of G1 with estado inactivo does neither',
  $q$SELECT pg_temp.permisos(7, 1)$q$, 'false/false');
SELECT pg_temp.assert_eq('l4: the Líder of G2, whose temporada ended, does neither',
  $q$SELECT pg_temp.permisos(10, 2)$q$, 'false/false');
SELECT pg_temp.assert_eq('l5: the Líder of G3, a future temporada, keeps both (PRESERVE)',
  $q$SELECT pg_temp.permisos(11, 3)$q$, 'true/true');

-- ── p. offices ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('p1: admin, pastor, director general and the assigned director de etapa keep both on G1 and G2 (PRESERVE)',
  $q$SELECT string_agg(x.n || ':G' || x.g || '=' || pg_temp.permisos(x.n, x.g), ',' ORDER BY x.n, x.g)
       FROM (SELECT n, g FROM generate_series(1, 4) n CROSS JOIN generate_series(1, 2) g) x$q$,
  '1:G1=true/true,1:G2=true/true,2:G1=true/true,2:G2=true/true,3:G1=true/true,3:G2=true/true,4:G1=true/true,4:G2=true/true');

-- ── m. members ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('m1: the current Miembro and Colíder of G1 read the address, do not manage (PRESERVE)',
  $q$SELECT pg_temp.permisos(8, 1) || ',' || pg_temp.permisos(13, 1)$q$, 'true/false,true/false');
SELECT pg_temp.assert_eq('m2: a former Miembro of G1 (fecha_salida set) does not read the address',
  $q$SELECT pg_temp.permisos(9, 1)$q$, 'false/false');

-- ── n. nobody ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('n1: a person without a link and no session: neither',
  $q$SELECT pg_temp.permisos(12, 1) || ',' || pg_temp.permisos(NULL, 1)$q$, 'false/false,false/false');

-- ── d. obtener_detalle_grupo ─────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: the current Líder of G1 and of G3 (future) get the address and may manage',
  $q$SELECT pg_temp.detalle(5, 1) || ',' || pg_temp.detalle(11, 3)$q$,
  'ZZ Exl calle 1/true,ZZ Exl calle 3/true');
SELECT pg_temp.assert_eq('d2: the former Líder, the inactive Líder and the Líder of G2 (ended) get direccion null and may not manage',
  $q$SELECT pg_temp.detalle(6, 1) || ',' || pg_temp.detalle(7, 1) || ',' || pg_temp.detalle(10, 2)$q$,
  'null/false,null/false,null/false');
SELECT pg_temp.assert_eq('d3: admin, pastor, director general and the assigned director de etapa get the address on G1 and G2 (PRESERVE)',
  $q$SELECT string_agg(x.n || ':G' || x.g || '=' || pg_temp.detalle(x.n, x.g), ',' ORDER BY x.n, x.g)
       FROM (SELECT n, g FROM generate_series(1, 4) n CROSS JOIN generate_series(1, 2) g) x$q$,
  '1:G1=ZZ Exl calle 1/true,1:G2=ZZ Exl calle 2/true,2:G1=ZZ Exl calle 1/true,2:G2=ZZ Exl calle 2/true,'
  || '3:G1=ZZ Exl calle 1/true,3:G2=ZZ Exl calle 2/true,4:G1=ZZ Exl calle 1/true,4:G2=ZZ Exl calle 2/true');
SELECT pg_temp.assert_eq('d4: the former Líder keeps every other key and the full members list (PRESERVE)',
  $q$SELECT (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(p) k)
            || '|' || jsonb_array_length(p -> 'miembros')
            || '|' || (p -> 'miembros' -> 0 ? 'email')::text
            || '|' || (p ->> 'notas_privadas')
       FROM (SELECT pg_temp.llamar(6, format('SELECT public.obtener_detalle_grupo(%L::uuid, %L::uuid)',
                                             pg_temp.id('au', 6), pg_temp.id('gr', 1))) AS p) x$q$,
  'activo,direccion,dia_reunion,hora_reunion,id,miembros,nombre,notas_privadas,puede_gestionar_miembros,rol_en_grupo,'
  || 'segmento_id,segmento_nombre,temporada_id,temporada_nombre|4|true|ZZ Exl nota 1');

-- ── c. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: one signature each, definer, volatility, search_path, EXECUTE authenticated and service_role only',
  $q$SELECT string_agg(concat_ws('|', p.proname, pg_get_function_identity_arguments(p.oid), p.prosecdef,
                                 p.provolatile::text, array_to_string(p.proconfig, ','),
                                 has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                                 has_function_privilege('service_role', p.oid, 'EXECUTE'),
                                 has_function_privilege('anon', p.oid, 'EXECUTE'),
                                 EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')),
                       ' ; ' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('obtener_detalle_grupo', 'puede_gestionar_miembros', 'puede_ver_direccion')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'obtener_detalle_grupo|p_auth_id uuid, p_grupo_id uuid|t|s|search_path=""|t|t|f|f'
  || ' ; puede_gestionar_miembros|p_auth_id uuid, p_grupo_id uuid|t|v|search_path=public|t|t|f|f'
  || ' ; puede_ver_direccion|p_direccion_id uuid|t|s|search_path=public|t|t|f|f');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_exl_failures);
END;
$$;
