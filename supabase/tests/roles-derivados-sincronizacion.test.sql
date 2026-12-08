-- T1 (odd/tasks/roles-derivados.md, S1-S5) — the system roles 'lider' and
-- 'director-etapa' follow Grupos de Vida, migration
-- 20261208120000_roles_derivados_sincronizacion.sql.
--
-- Covers:
--   S3. An active Líder of an active group gets 'lider' on insert; a Miembro
--       promoted to Líder gets it on update; a Líder of an inactive or of a
--       deleted group does not; a Líder row that is inactive or has left does
--       not; reactivating a group and restoring a deleted one give 'lider' to
--       their active Líderes only; a second Líder row keeps one 'lider' row.
--   S1. A Colíder never gets 'lider'.
--   S2. Leaving (fecha_salida), an inactive Líder row, deactivating or deleting
--       the group and deleting the segmento_lideres row remove nothing.
--   S4. A director_etapa segmento_lideres row gives 'director-etapa' (insert
--       and update to director_etapa); director_general gives nothing.
--   S5. cambiar_rol_usuarios: to 'pastor' on an active Líder that is also a
--       director_etapa keeps miembro, lider and director-etapa, adds pastor and
--       removes the other managed roles; on people without backing rows it
--       removes lider and director-etapa as before but keeps miembro; to a role
--       the person keeps ('miembro', 'lider') it does not fail; a repeated id
--       still fails on usuario_roles_unico and changes nothing.
--   Privileges: the trigger functions are SECURITY DEFINER with an empty
--   search_path and nobody but their owner executes them; cambiar_rol_usuarios
--   stays executable by authenticated only.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Fixtures are fictitious
-- "ZZ Rd" people; the deferred miembro trigger never fires here (no commit),
-- so the fixture roles are exactly the ones written below.
--
-- People (usuario n = auth n for 1):
--   1 ADM admin (account)
--   2 L1  Líder of G1 (active)          3 CO  Colíder of G1
--   4 LI  Líder of G2 (inactive)        5 LD  Líder of G3 (deleted)
--   6 PR  Miembro of G1, promoted       7 SA  Líder of G1 who leaves
--   8 IN  Líder of G2, estado inactivo  9 DE  director_etapa
--  10 DG  director_general             11 TP  Líder of G1 + G4, director_etapa,
--                                              for cambiar_rol
--  12 SR  without backing rows, for cambiar_rol

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_rd_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_rd_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.assert_raises(p_case text, p_sql text, p_sqlstate text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ', got none');
EXCEPTION
  WHEN OTHERS THEN
    IF SQLSTATE <> p_sqlstate THEN
      PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ', got ' || SQLSTATE || ' ' || SQLERRM);
    END IF;
END;
$$;

-- Runs a statement; an error is a failure.
CREATE OR REPLACE FUNCTION pg_temp.ok(p_case text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'unexpected error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('de7d0000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c001' WHEN 'us' THEN 'c002' WHEN 'gr' THEN 'c003'
                       WHEN 'sg' THEN 'c004' WHEN 'te' THEN 'c005' WHEN 'sl' THEN 'c006' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', '', true),
         set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- The RPC with fixture numbers, acting as the admin (auth 1).
CREATE OR REPLACE FUNCTION pg_temp.cambiar(p_us int[], p_rol text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.cambiar_rol_usuarios(
    pg_temp.id('au', 1),
    (SELECT array_agg(pg_temp.id('us', n) ORDER BY o) FROM unnest(p_us) WITH ORDINALITY AS x(n, o)),
    p_rol);
END;
$$;

-- A person's roles: nombre_interno, sorted; '-' when none.
CREATE OR REPLACE FUNCTION pg_temp.roles_de(p_us int) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(rs.nombre_interno, ',' ORDER BY rs.nombre_interno COLLATE "C"), '-')
    FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
   WHERE ur.usuario_id = pg_temp.id('us', p_us);
$$;

-- ── fixture ─────────────────────────────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES (pg_temp.id('au', 1), 'authenticated', 'authenticated', 'rd-1@example.test', now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now());
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
VALUES (pg_temp.id('us', 1), pg_temp.id('au', 1), 'ZZ Rd', 'ADM', 'rd-1@example.test', 'Soltero', 'Femenino');
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZ Rd', 'P' || n, 'No especificado', 'Femenino'
  FROM generate_series(2, 12) AS n;

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 1), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Rd Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Rd 2095', DATE '2095-01-01', DATE '2095-12-31', true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gr', 1), 'ZZ Rd G1 activo',    pg_temp.id('te', 1), pg_temp.id('sg', 1), true,  'aprobado', false),
  (pg_temp.id('gr', 2), 'ZZ Rd G2 inactivo',  pg_temp.id('te', 1), pg_temp.id('sg', 1), false, 'aprobado', false),
  (pg_temp.id('gr', 3), 'ZZ Rd G3 eliminado', pg_temp.id('te', 1), pg_temp.id('sg', 1), true,  'aprobado', true),
  (pg_temp.id('gr', 4), 'ZZ Rd G4 activo',    pg_temp.id('te', 1), pg_temp.id('sg', 1), true,  'aprobado', false);

-- Grants so the helpers run under SET LOCAL ROLE authenticated.
GRANT INSERT, SELECT ON t_rd_failures TO authenticated;
DO $$
DECLARE
  v_f regprocedure;
BEGIN
  FOR v_f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = pg_my_temp_schema() LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_f);
  END LOOP;
END;
$$;

-- ── structure ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('the three triggers exist',
  $q$SELECT string_agg(tgrelid::regclass::text || '.' || tgname, ' ' ORDER BY tgname)
       FROM pg_trigger
      WHERE tgname IN ('grupo_miembros_rol_lider', 'grupos_rol_lider', 'segmento_lideres_rol_director_etapa')
        AND NOT tgisinternal$q$,
  'grupo_miembros.grupo_miembros_rol_lider grupos.grupos_rol_lider segmento_lideres.segmento_lideres_rol_director_etapa');

-- ── S3 / S1: grupo_miembros insert ──────────────────────────────────

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 2), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 3), 'Colíder', NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.id('us', 4), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 3), pg_temp.id('us', 5), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 6), 'Miembro', NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 7), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.id('us', 8), 'Líder',   NULL, 'inactivo');

SELECT pg_temp.assert_eq('S3: an active Líder of an active group gets lider', $q$SELECT pg_temp.roles_de(2)$q$, 'lider');
SELECT pg_temp.assert_eq('S1: a Colíder does not get lider', $q$SELECT pg_temp.roles_de(3)$q$, '-');
SELECT pg_temp.assert_eq('S3: a Líder of an inactive group does not get lider', $q$SELECT pg_temp.roles_de(4)$q$, '-');
SELECT pg_temp.assert_eq('S3: a Líder of a deleted group does not get lider', $q$SELECT pg_temp.roles_de(5)$q$, '-');
SELECT pg_temp.assert_eq('S3: a Miembro does not get lider', $q$SELECT pg_temp.roles_de(6)$q$, '-');
SELECT pg_temp.assert_eq('S3: a Líder before leaving gets lider', $q$SELECT pg_temp.roles_de(7)$q$, 'lider');

-- A second Líder row of the same person: still one lider row.
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 4), pg_temp.id('us', 2), 'Líder', NULL, 'activo');
SELECT pg_temp.assert_eq('S3: a second Líder row keeps exactly one lider row',
  format($q$SELECT count(*)::text FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
             WHERE ur.usuario_id = %L AND rs.nombre_interno = 'lider'$q$, pg_temp.id('us', 2)), '1');

-- ── S3: grupo_miembros update ───────────────────────────────────────

UPDATE public.grupo_miembros SET rol = 'Líder'
 WHERE grupo_id = pg_temp.id('gr', 1) AND usuario_id = pg_temp.id('us', 6);
SELECT pg_temp.assert_eq('S3: a Miembro promoted to Líder gets lider', $q$SELECT pg_temp.roles_de(6)$q$, 'lider');

UPDATE public.grupo_miembros SET rol = 'Colíder'
 WHERE grupo_id = pg_temp.id('gr', 1) AND usuario_id = pg_temp.id('us', 3);
SELECT pg_temp.assert_eq('S1: an update that keeps a Colíder gives nothing', $q$SELECT pg_temp.roles_de(3)$q$, '-');

-- ── S2: nothing is removed ──────────────────────────────────────────

UPDATE public.grupo_miembros SET fecha_salida = now()
 WHERE grupo_id = pg_temp.id('gr', 1) AND usuario_id = pg_temp.id('us', 7);
SELECT pg_temp.assert_eq('S2: leaving the group keeps lider', $q$SELECT pg_temp.roles_de(7)$q$, 'lider');

UPDATE public.grupo_miembros SET estado = 'inactivo'
 WHERE grupo_id = pg_temp.id('gr', 1) AND usuario_id = pg_temp.id('us', 6);
SELECT pg_temp.assert_eq('S2: an inactive Líder row keeps lider', $q$SELECT pg_temp.roles_de(6)$q$, 'lider');

UPDATE public.grupos SET activo = false WHERE id = pg_temp.id('gr', 1);
SELECT pg_temp.assert_eq('S2: deactivating the group keeps lider', $q$SELECT pg_temp.roles_de(2)$q$, 'lider');
UPDATE public.grupos SET activo = true WHERE id = pg_temp.id('gr', 1);

-- ── S3: reactivating and restoring groups ───────────────────────────

UPDATE public.grupos SET activo = true WHERE id = pg_temp.id('gr', 2);
SELECT pg_temp.assert_eq('S3: reactivating a group gives lider to its active Líder', $q$SELECT pg_temp.roles_de(4)$q$, 'lider');
SELECT pg_temp.assert_eq('S3: reactivating a group gives nothing to its inactive Líder row', $q$SELECT pg_temp.roles_de(8)$q$, '-');

UPDATE public.grupos SET eliminado = false WHERE id = pg_temp.id('gr', 3);
SELECT pg_temp.assert_eq('S3: restoring a deleted group gives lider to its active Líder', $q$SELECT pg_temp.roles_de(5)$q$, 'lider');

UPDATE public.grupos SET eliminado = true WHERE id = pg_temp.id('gr', 3);
SELECT pg_temp.assert_eq('S2: deleting the group keeps lider', $q$SELECT pg_temp.roles_de(5)$q$, 'lider');

SELECT pg_temp.assert_eq('S1: reactivations never give lider to the Colíder', $q$SELECT pg_temp.roles_de(3)$q$, '-');

-- ── S4: segmento_lideres ────────────────────────────────────────────

INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 9),  pg_temp.id('sg', 1), pg_temp.id('us', 9),  'director_etapa'),
  (pg_temp.id('sl', 10), pg_temp.id('sg', 1), pg_temp.id('us', 10), 'director_general');
SELECT pg_temp.assert_eq('S4: a director_etapa row gives director-etapa', $q$SELECT pg_temp.roles_de(9)$q$, 'director-etapa');
SELECT pg_temp.assert_eq('S4: a director_general row gives nothing', $q$SELECT pg_temp.roles_de(10)$q$, '-');

UPDATE public.segmento_lideres SET tipo_lider = 'director_etapa' WHERE id = pg_temp.id('sl', 10);
SELECT pg_temp.assert_eq('S4: an update to director_etapa gives director-etapa', $q$SELECT pg_temp.roles_de(10)$q$, 'director-etapa');

DELETE FROM public.segmento_lideres WHERE id = pg_temp.id('sl', 10);
SELECT pg_temp.assert_eq('S2: deleting the segmento_lideres row keeps director-etapa', $q$SELECT pg_temp.roles_de(10)$q$, 'director-etapa');

-- ── S5: cambiar_rol_usuarios ────────────────────────────────────────

-- 11: active Líder of G1 and director_etapa, with miembro and other managed roles.
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 11), 'Líder', NULL, 'activo');
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 11), pg_temp.id('sg', 1), pg_temp.id('us', 11), 'director_etapa');
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 11), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno IN ('miembro', 'director-general');
-- 12: lider, director-etapa, admin and miembro without any backing row.
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 12), rs.id FROM public.roles_sistema rs
 WHERE rs.nombre_interno IN ('miembro', 'lider', 'director-etapa', 'admin');

SELECT pg_temp.assert_eq('S5 fixture: 11 and 12 roles',
  $q$SELECT pg_temp.roles_de(11) || ' ' || pg_temp.roles_de(12)$q$,
  'director-etapa,director-general,lider,miembro admin,director-etapa,lider,miembro');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('S5: a repeated id still fails on usuario_roles_unico',
  $q$SELECT pg_temp.cambiar(ARRAY[12, 11, 12], 'pastor')$q$, '23505');
RESET ROLE;
SELECT pg_temp.assert_eq('S5: the failed call changed nothing',
  $q$SELECT pg_temp.roles_de(11) || ' ' || pg_temp.roles_de(12)$q$,
  'director-etapa,director-general,lider,miembro admin,director-etapa,lider,miembro');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.ok('S5: the admin changes 11 and 12 to pastor', $q$SELECT pg_temp.cambiar(ARRAY[11, 12], 'pastor')$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('S5: an active Líder and director_etapa keeps miembro, lider and director-etapa and gets pastor',
  $q$SELECT pg_temp.roles_de(11)$q$, 'director-etapa,lider,miembro,pastor');
SELECT pg_temp.assert_eq('S5: without backing rows lider, director-etapa and admin go as before; miembro stays',
  $q$SELECT pg_temp.roles_de(12)$q$, 'miembro,pastor');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.ok('S5: changing to miembro someone who keeps miembro does not fail',
  $q$SELECT pg_temp.cambiar(ARRAY[11, 12], 'miembro')$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('S5: to miembro the active Líder keeps lider and director-etapa',
  $q$SELECT pg_temp.roles_de(11)$q$, 'director-etapa,lider,miembro');
SELECT pg_temp.assert_eq('S5: to miembro the person without backing rows keeps only miembro',
  $q$SELECT pg_temp.roles_de(12)$q$, 'miembro');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.ok('S5: changing to lider an active Líder who keeps lider does not fail',
  $q$SELECT pg_temp.cambiar(ARRAY[11, 12], 'lider')$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('S5: to lider the active Líder keeps one lider row',
  $q$SELECT pg_temp.roles_de(11)$q$, 'director-etapa,lider,miembro');
SELECT pg_temp.assert_eq('S5: to lider the person without backing rows gets lider',
  $q$SELECT pg_temp.roles_de(12)$q$, 'lider,miembro');

-- A person without miembro and without backing rows: nothing to keep.
DELETE FROM public.usuario_roles WHERE usuario_id = pg_temp.id('us', 12);
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 12), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno IN ('lider', 'director-general');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.ok('S5: the admin changes 12 (lider, director-general, no backing) to pastor',
  $q$SELECT pg_temp.cambiar(ARRAY[12], 'pastor')$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('S5: without miembro and backing rows the result is pastor alone, as before',
  $q$SELECT pg_temp.roles_de(12)$q$, 'pastor');

SELECT pg_temp.assert_eq('S5: the admin and the other fixture people are untouched',
  $q$SELECT string_agg(n || '=' || pg_temp.roles_de(n), ' ' ORDER BY n) FROM unnest(ARRAY[1, 2, 3, 9]) AS n$q$,
  '1=admin 2=lider 3=- 9=director-etapa');

-- ── S3 edge events ─────────────────────────────────────────────────
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZ Rd', 'P' || n, 'No especificado', 'Femenino' FROM generate_series(13, 18) AS n;
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 13), 'Líder',   NULL,  NULL),
  (pg_temp.id('gr', 1), pg_temp.id('us', 14), 'Líder',   now(), 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 15), 'Líder',   NULL,  'inactivo'),
  (pg_temp.id('gr', 3), pg_temp.id('us', 16), 'Líder',   NULL,  'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 17), 'Miembro', NULL,  'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 18), 'Colíder', now(), 'activo');
SELECT pg_temp.assert_eq('S3: estado NULL counts as activo', $q$SELECT pg_temp.roles_de(13)$q$, 'lider');
SELECT pg_temp.assert_eq('S3: left / inactive / deleted group get nothing yet',
  $q$SELECT pg_temp.roles_de(14)||' '||pg_temp.roles_de(15)||' '||pg_temp.roles_de(16)$q$, '- - -');
UPDATE public.grupo_miembros SET fecha_salida = NULL WHERE usuario_id = pg_temp.id('us', 14);
SELECT pg_temp.assert_eq('S3: rejoining (fecha_salida NULL) gives lider', $q$SELECT pg_temp.roles_de(14)$q$, 'lider');
UPDATE public.grupo_miembros SET estado = 'activo' WHERE usuario_id = pg_temp.id('us', 15);
SELECT pg_temp.assert_eq('S3: estado inactivo to activo gives lider', $q$SELECT pg_temp.roles_de(15)$q$, 'lider');
UPDATE public.grupo_miembros SET grupo_id = pg_temp.id('gr', 4) WHERE usuario_id = pg_temp.id('us', 16);
SELECT pg_temp.assert_eq('S3: moving to an active group gives lider', $q$SELECT pg_temp.roles_de(16)$q$, 'lider');
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol) VALUES (pg_temp.id('gr', 1), pg_temp.id('us', 17), 'Líder')
  ON CONFLICT (grupo_id, usuario_id) DO UPDATE SET rol = EXCLUDED.rol, fecha_salida = NULL;
SELECT pg_temp.assert_eq('S3: RPC-style upsert to Líder gives lider', $q$SELECT pg_temp.roles_de(17)$q$, 'lider');
UPDATE public.grupo_miembros SET fecha_salida = NULL WHERE usuario_id = pg_temp.id('us', 18);
SELECT pg_temp.assert_eq('S1: a Colíder rejoining gets nothing', $q$SELECT pg_temp.roles_de(18)$q$, '-');

-- ── privileges ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('the trigger functions: SECURITY DEFINER, empty search_path, no EXECUTE for authenticated, anon or PUBLIC',
  $q$SELECT string_agg(p.proname || '=' || (p.prosecdef AND p.proconfig @> ARRAY['search_path=""'])
                        || '|' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
                        || '|' || has_function_privilege('anon', p.oid, 'EXECUTE')
                        || '|' || has_function_privilege('public', p.oid, 'EXECUTE'), ' ' ORDER BY p.proname)
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN ('grupo_miembros_asignar_rol_lider', 'grupos_asignar_rol_lider',
                          'segmento_lideres_asignar_rol_director_etapa')$q$,
  'grupo_miembros_asignar_rol_lider=true|false|false|false grupos_asignar_rol_lider=true|false|false|false segmento_lideres_asignar_rol_director_etapa=true|false|false|false');

SELECT pg_temp.assert_eq('cambiar_rol_usuarios: authenticated executes it, anon and PUBLIC do not; SECURITY DEFINER, empty search_path',
  $q$SELECT string_agg(p.oid::regprocedure::text || '=' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
                        || '|' || has_function_privilege('anon', p.oid, 'EXECUTE')
                        || '|' || has_function_privilege('public', p.oid, 'EXECUTE')
                        || '|' || (p.prosecdef AND p.proconfig @> ARRAY['search_path=""']), ', ')
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'cambiar_rol_usuarios'$q$,
  'cambiar_rol_usuarios(uuid,uuid[],text)=true|false|false|true');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_rd_failures);
END;
$$;
