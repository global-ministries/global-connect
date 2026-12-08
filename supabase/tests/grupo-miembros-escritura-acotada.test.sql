-- T5 (odd/tasks/roles-derivados.md, S8) — grupo_miembros writes through the
-- user client stay inside the writer's groups, migration
-- 20261208140000_grupo_miembros_escritura_acotada.sql.
--
-- Covers:
--   S8. The three write policies apply to authenticated only, with USING /
--       WITH CHECK es_director_de_grupo(...) OR es_admin_o_pastor(...) and no
--       tiene_rol_de_liderazgo; the SELECT policy is not part of the change.
--   S8. A person with the lider system role, Líder of group A, cannot INSERT,
--       UPDATE or DELETE rows of group B nor of group A (error 42501 or 0
--       rows), and the rows and roles stay as they were.
--   S8. A director de etapa of the segment of A and B inserts, updates and
--       deletes there; cannot touch group C of another segment; an UPDATE
--       cannot move a row from B into C (WITH CHECK, 42501).
--   S8. An admin and a pastor write in every group, moves included.
--   S8. agregar_miembro_a_grupo, actualizar_rol_miembro,
--       eliminar_miembro_de_grupo, asignar_lider_matrimonio and crear_grupo
--       are not executable by authenticated, anon or PUBLIC (every overload),
--       and a call as authenticated fails with 42501.
--   S3 (phase 1). A director who makes somebody Líder (update and insert)
--       still gives them the lider role through the trigger.
--   Preserved: crear_grupo_con_director, the app path that calls crear_grupo,
--   still creates a group when an admin calls it as authenticated.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Fixtures are fictitious
-- "ZZ Ge" people; the deferred miembro trigger never fires here (no commit).
--
-- People (usuario n = auth n for 1-4):
--   1 ADM admin            2 LI lider, Líder of A     3 DE director_etapa of S1
--   4 PA  pastor           5 Miembro of A             6 Miembro of B
--   7 Miembro of C         8-11 in no group
-- Groups: A (1) and B (2) in segment S1, linked to 3 in director_etapa_grupos;
-- C (3) in segment S2.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ge_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ge_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.check(p_case text, p_actual text, p_expected text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_actual IS DISTINCT FROM p_expected THEN
    PERFORM pg_temp.fail(p_case, 'expected ' || coalesce(p_expected, 'NULL') || ', got ' || coalesce(p_actual, 'NULL'));
  END IF;
END;
$$;

-- Refused: RLS raises 42501 (WITH CHECK, or no table privilege) or the
-- statement reaches 0 rows (USING).
CREATE OR REPLACE FUNCTION pg_temp.check_refused(p_case text, p_actual text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_actual IS NULL OR p_actual NOT IN ('0', 'error 42501') THEN
    PERFORM pg_temp.fail(p_case, 'expected 0 rows or error 42501, got ' || coalesce(p_actual, 'NULL'));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('e5c80000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c001' WHEN 'us' THEN 'c002' WHEN 'gr' THEN 'c003'
                       WHEN 'sg' THEN 'c004' WHEN 'te' THEN 'c005' WHEN 'sl' THEN 'c006' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- The fixture number of an id.
CREATE OR REPLACE FUNCTION pg_temp.n(p_id uuid) RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT ('x' || right(p_id::text, 8))::bit(32)::int;
$$;

-- Runs p_sql through the user client of person p_n (role authenticated, JWT
-- claims of auth p_n). Returns the affected row count, or 'error <SQLSTATE>'.
CREATE OR REPLACE FUNCTION pg_temp.como(p_n int, p_sql text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_rows bigint;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  EXECUTE p_sql;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RESET ROLE;
  RETURN v_rows::text;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.ins(p_g int, p_u int, p_rol text) RETURNS text LANGUAGE sql AS $$
  SELECT format('INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol) VALUES (%L, %L, %L)',
                pg_temp.id('gr', p_g), pg_temp.id('us', p_u), p_rol);
$$;

CREATE OR REPLACE FUNCTION pg_temp.upd_rol(p_g int, p_u int, p_rol text) RETURNS text LANGUAGE sql AS $$
  SELECT format('UPDATE public.grupo_miembros SET rol = %L WHERE grupo_id = %L AND usuario_id = %L',
                p_rol, pg_temp.id('gr', p_g), pg_temp.id('us', p_u));
$$;

CREATE OR REPLACE FUNCTION pg_temp.mover(p_g int, p_u int, p_a int) RETURNS text LANGUAGE sql AS $$
  SELECT format('UPDATE public.grupo_miembros SET grupo_id = %L WHERE grupo_id = %L AND usuario_id = %L',
                pg_temp.id('gr', p_a), pg_temp.id('gr', p_g), pg_temp.id('us', p_u));
$$;

CREATE OR REPLACE FUNCTION pg_temp.del(p_g int, p_u int) RETURNS text LANGUAGE sql AS $$
  SELECT format('DELETE FROM public.grupo_miembros WHERE grupo_id = %L AND usuario_id = %L',
                pg_temp.id('gr', p_g), pg_temp.id('us', p_u));
$$;

-- The fixture rows of grupo_miembros as group:person:rol, sorted.
CREATE OR REPLACE FUNCTION pg_temp.estado() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(pg_temp.n(gm.grupo_id) || ':' || pg_temp.n(gm.usuario_id) || ':' || gm.rol,
                             ' ' ORDER BY pg_temp.n(gm.grupo_id), pg_temp.n(gm.usuario_id)), '-')
    FROM public.grupo_miembros gm
   WHERE gm.grupo_id IN (pg_temp.id('gr', 1), pg_temp.id('gr', 2), pg_temp.id('gr', 3));
$$;

-- A person's roles: nombre_interno, sorted; '-' when none.
CREATE OR REPLACE FUNCTION pg_temp.roles_de(p_us int) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(rs.nombre_interno, ',' ORDER BY rs.nombre_interno COLLATE "C"), '-')
    FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
   WHERE ur.usuario_id = pg_temp.id('us', p_us);
$$;

-- ── fixture ─────────────────────────────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'ge-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 4) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Ge', 'P' || n, 'ge-' || n || '@example.test', 'Soltero', 'Femenino'
  FROM generate_series(1, 4) AS n;
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZ Ge', 'P' || n, 'No especificado', 'Femenino'
  FROM generate_series(5, 11) AS n;

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 1), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 4), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'pastor';

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ Ge Segmento 1'),
  (pg_temp.id('sg', 2), 'ZZ Ge Segmento 2');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Ge 2096', DATE '2096-01-01', DATE '2096-12-31', true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gr', 1), 'ZZ Ge A', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false),
  (pg_temp.id('gr', 2), 'ZZ Ge B', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false),
  (pg_temp.id('gr', 3), 'ZZ Ge C', pg_temp.id('te', 1), pg_temp.id('sg', 2), true, 'aprobado', false);

-- The director de etapa of S1 (the phase-1 trigger gives director-etapa),
-- linked to A and B as every real group is linked to its director: UPDATE and
-- DELETE also need the SELECT policy, whose puede_ver_grupo shows a director
-- de etapa only the groups in director_etapa_grupos.
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 3), pg_temp.id('sg', 1), pg_temp.id('us', 3), 'director_etapa');
INSERT INTO public.director_etapa_grupos (grupo_id, director_etapa_id) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('sl', 3)),
  (pg_temp.id('gr', 2), pg_temp.id('sl', 3));

-- 2 is Líder of A (the phase-1 trigger gives lider).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 2), 'Líder'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 5), 'Miembro'),
  (pg_temp.id('gr', 2), pg_temp.id('us', 6), 'Miembro'),
  (pg_temp.id('gr', 3), pg_temp.id('us', 7), 'Miembro');

SELECT pg_temp.assert_eq('fixture: roles of 1-4',
  $q$SELECT string_agg(n || '=' || pg_temp.roles_de(n), ' ' ORDER BY n) FROM generate_series(1, 4) AS n$q$,
  '1=admin 2=lider 3=director-etapa 4=pastor');
SELECT pg_temp.assert_eq('fixture: rows', $q$SELECT pg_temp.estado()$q$,
  '1:2:Líder 1:5:Miembro 2:6:Miembro 3:7:Miembro');

-- ── structure ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('S8: the write policies are the three, for authenticated, UPDATE with USING and WITH CHECK',
  $q$SELECT string_agg(policyname || '|' || cmd || '|' || array_to_string(roles, ',')
                       || '|' || (qual IS NOT NULL) || '|' || (with_check IS NOT NULL),
                       ' ; ' ORDER BY policyname COLLATE "C")
       FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'grupo_miembros' AND cmd <> 'SELECT'$q$,
  'Solo directores pueden gestionar miembros en grupos (DELETE)|DELETE|authenticated|true|false'
  || ' ; Solo directores pueden gestionar miembros en grupos (INSERT)|INSERT|authenticated|false|true'
  || ' ; Solo directores pueden gestionar miembros en grupos (UPDATE)|UPDATE|authenticated|true|true');

SELECT pg_temp.assert_eq('S8: every write expression asks es_director_de_grupo or es_admin_o_pastor, never tiene_rol_de_liderazgo',
  $q$SELECT count(*)::text
       FROM pg_policies p
       CROSS JOIN LATERAL (VALUES (p.qual), (p.with_check)) e(expr)
      WHERE p.schemaname = 'public' AND p.tablename = 'grupo_miembros' AND p.cmd <> 'SELECT'
        AND e.expr IS NOT NULL
        AND e.expr LIKE '%es_director_de_grupo(get_my_internal_id(), grupo_id)%'
        AND e.expr LIKE '%es_admin_o_pastor(auth.uid())%'
        AND e.expr NOT LIKE '%tiene_rol_de_liderazgo%'$q$,
  '4');

-- ── S8: a lider writes no group, not even their own ─────────────────

SELECT pg_temp.check_refused('S8 lider: INSERT into another group (B)', pg_temp.como(2, pg_temp.ins(2, 8, 'Miembro')));
SELECT pg_temp.check_refused('S8 lider: INSERT into their own group (A)', pg_temp.como(2, pg_temp.ins(1, 8, 'Miembro')));
SELECT pg_temp.check_refused('S8 lider: INSERT a Líder into their own group (A)', pg_temp.como(2, pg_temp.ins(1, 9, 'Líder')));
SELECT pg_temp.check_refused('S8 lider: UPDATE a row of B to Líder', pg_temp.como(2, pg_temp.upd_rol(2, 6, 'Líder')));
SELECT pg_temp.check_refused('S8 lider: UPDATE a row of A to Líder', pg_temp.como(2, pg_temp.upd_rol(1, 5, 'Líder')));
SELECT pg_temp.check_refused('S8 lider: UPDATE moving a row of A into B', pg_temp.como(2, pg_temp.mover(1, 5, 2)));
SELECT pg_temp.check_refused('S8 lider: DELETE a row of B', pg_temp.como(2, pg_temp.del(2, 6)));
SELECT pg_temp.check_refused('S8 lider: DELETE a row of A', pg_temp.como(2, pg_temp.del(1, 5)));

SELECT pg_temp.assert_eq('S8 lider: the rows are unchanged', $q$SELECT pg_temp.estado()$q$,
  '1:2:Líder 1:5:Miembro 2:6:Miembro 3:7:Miembro');
SELECT pg_temp.assert_eq('S8 lider: nobody got lider',
  $q$SELECT pg_temp.roles_de(5) || ' ' || pg_temp.roles_de(6) || ' ' || pg_temp.roles_de(8) || ' ' || pg_temp.roles_de(9)$q$,
  '- - - -');

-- ── S8: a director de etapa writes the groups of their segment ──────

SELECT pg_temp.check('S8 director: INSERT into B', pg_temp.como(3, pg_temp.ins(2, 8, 'Miembro')), '1');
SELECT pg_temp.check('S8 director: UPDATE a row of A to Líder', pg_temp.como(3, pg_temp.upd_rol(1, 5, 'Líder')), '1');
SELECT pg_temp.check('S8 director: INSERT a Líder into A', pg_temp.como(3, pg_temp.ins(1, 9, 'Líder')), '1');
SELECT pg_temp.assert_eq('S3: a Líder set by a director gets lider (update and insert)',
  $q$SELECT pg_temp.roles_de(5) || ' ' || pg_temp.roles_de(9)$q$, 'lider lider');

SELECT pg_temp.check('S8 director: UPDATE cannot move a row of B into C (another segment)',
  pg_temp.como(3, pg_temp.mover(2, 8, 3)), 'error 42501');
SELECT pg_temp.check_refused('S8 director: INSERT into C (another segment)', pg_temp.como(3, pg_temp.ins(3, 10, 'Líder')));
SELECT pg_temp.check_refused('S8 director: UPDATE a row of C', pg_temp.como(3, pg_temp.upd_rol(3, 7, 'Líder')));
SELECT pg_temp.check_refused('S8 director: DELETE a row of C', pg_temp.como(3, pg_temp.del(3, 7)));
SELECT pg_temp.check('S8 director: DELETE a row of B', pg_temp.como(3, pg_temp.del(2, 8)), '1');

SELECT pg_temp.assert_eq('S8 director: rows after the director', $q$SELECT pg_temp.estado()$q$,
  '1:2:Líder 1:5:Líder 1:9:Líder 2:6:Miembro 3:7:Miembro');
SELECT pg_temp.assert_eq('S8 director: nobody in C got lider',
  $q$SELECT pg_temp.roles_de(7) || ' ' || pg_temp.roles_de(10)$q$, '- -');

-- ── S8: admin and pastor write every group ──────────────────────────

SELECT pg_temp.check('S8 admin: INSERT into C', pg_temp.como(1, pg_temp.ins(3, 10, 'Miembro')), '1');
SELECT pg_temp.check('S8 admin: UPDATE a row of C', pg_temp.como(1, pg_temp.upd_rol(3, 7, 'Colíder')), '1');
SELECT pg_temp.check('S8 admin: UPDATE moving a row of C into B', pg_temp.como(1, pg_temp.mover(3, 10, 2)), '1');
SELECT pg_temp.check('S8 admin: DELETE a row of B', pg_temp.como(1, pg_temp.del(2, 10)), '1');

SELECT pg_temp.check('S8 pastor: INSERT into C', pg_temp.como(4, pg_temp.ins(3, 11, 'Miembro')), '1');
SELECT pg_temp.check('S8 pastor: UPDATE moving a row of C into A', pg_temp.como(4, pg_temp.mover(3, 11, 1)), '1');
SELECT pg_temp.check('S8 pastor: DELETE a row of A', pg_temp.como(4, pg_temp.del(1, 11)), '1');

SELECT pg_temp.assert_eq('S8 admin/pastor: rows after admin and pastor', $q$SELECT pg_temp.estado()$q$,
  '1:2:Líder 1:5:Líder 1:9:Líder 2:6:Miembro 3:7:Colíder');

-- ── S8: the five unused RPCs ────────────────────────────────────────

SELECT pg_temp.assert_eq('S8: no overload of the five RPCs is executable by authenticated, anon or PUBLIC',
  $q$SELECT string_agg(p.oid::regprocedure::text || '=' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
                        || '|' || has_function_privilege('anon', p.oid, 'EXECUTE')
                        || '|' || has_function_privilege('public', p.oid, 'EXECUTE'),
                        ', ' ORDER BY p.oid::regprocedure::text COLLATE "C")
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN ('agregar_miembro_a_grupo', 'actualizar_rol_miembro', 'eliminar_miembro_de_grupo',
                          'asignar_lider_matrimonio', 'crear_grupo')$q$,
  'actualizar_rol_miembro(uuid,uuid,uuid,enum_rol_grupo)=false|false|false'
  || ', agregar_miembro_a_grupo(uuid,uuid,uuid,enum_rol_grupo)=false|false|false'
  || ', asignar_lider_matrimonio(uuid,uuid,uuid,boolean)=false|false|false'
  || ', crear_grupo(uuid,text,uuid,uuid,uuid)=false|false|false'
  || ', eliminar_miembro_de_grupo(uuid,uuid,uuid)=false|false|false');

SELECT pg_temp.check('S8: authenticated cannot call agregar_miembro_a_grupo',
  pg_temp.como(1, 'SELECT public.agregar_miembro_a_grupo(NULL::uuid, NULL::uuid, NULL::uuid, NULL::public.enum_rol_grupo)'), 'error 42501');
SELECT pg_temp.check('S8: authenticated cannot call actualizar_rol_miembro',
  pg_temp.como(1, 'SELECT public.actualizar_rol_miembro(NULL::uuid, NULL::uuid, NULL::uuid, NULL::public.enum_rol_grupo)'), 'error 42501');
SELECT pg_temp.check('S8: authenticated cannot call eliminar_miembro_de_grupo',
  pg_temp.como(1, 'SELECT public.eliminar_miembro_de_grupo(NULL::uuid, NULL::uuid, NULL::uuid)'), 'error 42501');
SELECT pg_temp.check('S8: authenticated cannot call asignar_lider_matrimonio',
  pg_temp.como(1, 'SELECT public.asignar_lider_matrimonio(NULL::uuid, NULL::uuid, NULL::uuid, NULL::boolean)'), 'error 42501');
SELECT pg_temp.check('S8: authenticated cannot call crear_grupo',
  pg_temp.como(1, 'SELECT public.crear_grupo(NULL::uuid, NULL::text, NULL::uuid, NULL::uuid, NULL::uuid)'), 'error 42501');

-- ── preserved: crear_grupo_con_director still reaches crear_grupo ───

SELECT pg_temp.check('preserved: an admin creates a group with crear_grupo_con_director',
  pg_temp.como(1, format('SELECT public.crear_grupo_con_director(%L, %L::uuid, %L::uuid, %L::uuid)',
                         'ZZ Ge nuevo', pg_temp.id('te', 1), pg_temp.id('sg', 1), pg_temp.id('sl', 3))), '1');
SELECT pg_temp.assert_eq('preserved: the new group exists in S1',
  format($q$SELECT count(*)::text FROM public.grupos WHERE nombre = 'ZZ Ge nuevo' AND segmento_id = %L$q$, pg_temp.id('sg', 1)),
  '1');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_ge_failures);
END;
$$;
