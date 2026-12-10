-- T1 (odd/tasks/dream-team-asistencia.md, S1, S2) — minimum of servers per
-- área and turno, and the people an área designates to take attendance
-- (20261208330000_dream_team_asistencia_config.sql).
--
-- Covers:
--   a. Shape: dream_team_equipo_turnos.min_servidores is NOT NULL DEFAULT 0
--      and existing listings read 0; the four RPCs run with the owner's rights,
--      an empty search_path, EXECUTE for authenticated only (no anon, no
--      PUBLIC), one signature each; the two helpers are internal (nobody
--      executes them); dream_team_asistencia_designados has RLS on and no
--      privilege for authenticated or anon; authenticated may insert only
--      (equipo_id, turno_id) into dream_team_equipo_turnos and update nothing.
--   b. S1 minimum: the área director sets it (0 and 100 accepted); the área
--      coordinator and another área's director are refused (sin_autoridad);
--      a turno the área does not list is refused (turno_invalido); 101, -1 and
--      NULL are refused (minimo_invalido); a direct UPDATE (director, org
--      admin) and a direct INSERT naming min_servidores are refused (42501);
--      org.manage sets it; the org admin still replaces an área's turnos the
--      way the app does (lib/platform/dream-team/turnos.ts, reemplazar: read
--      turno_id, delete, insert (equipo_id, turno_id)) and the new listing
--      reads 0. Refusals leave the stored minimums unchanged.
--   c. S2 designees: the director and the coordinator designate (also on a
--      subárea) and remove; designating twice / removing twice answers false;
--      a plain server and another área's director are refused (nothing
--      written); a server of another área, a retired server, a person with no
--      servicio and NULL are refused (no_es_servidor); the list returns names
--      for managers only; a direct SELECT / INSERT on the table is refused.
--      dream_team_puede_pasar_asistencia is true for the director, the
--      coordinator, the org admin and the designated (on the área and through
--      a designation on an ancestor área), false for others, for a NULL área,
--      and after the designation is removed; with no p_usuario it answers for
--      the caller.
--   d. anon cannot execute any of the RPCs or the helper; authenticated cannot
--      execute the helper.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state checks and the internal helper run as the connection role.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Da"):
--   1 DIR-A (dream_team.direct on A) · 2 COORD-A (dream_team.coordinate on A)
--   3 DIR-B (dream_team.direct on B) · 4 «ZZ Da Berta Uno», activo in A1
--   (dream_team.serve on A1) · 5 «ZZ Da Carlos Dos», activo in A1 · 6 activo
--   in B · 7 retirado in A1 · 8 ORG (dream_team.org.manage, no scope)
--   9 nobody (no servicio, no grant).
-- Tree: R → A → A1; R → B. Turnos T1, T2 of one campus; listings (A, T1) and
-- (B, T1).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_da_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_da_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
      PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ' ' || coalesce(p_message, '')
        || ', got ' || SQLSTATE || ' ' || SQLERRM);
    END IF;
END;
$$;

-- Rows changed by a DML statement, as text.
CREATE OR REPLACE FUNCTION pg_temp.filas(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_n integer;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n::text;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('da570000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'da01' WHEN 'us' THEN 'da02' WHEN 'ca' THEN 'da03' WHEN 'eq' THEN 'da04'
                       WHEN 'ro' THEN 'da05' WHEN 'se' THEN 'da06' WHEN 'tu' THEN 'da07' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'da-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 9) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'da-' || x.n || '@example.test',
       'No especificado'::public.enum_estado_civil, 'Otro'::public.enum_genero
  FROM (VALUES (1, 'ZZ Da', 'U1'), (2, 'ZZ Da', 'U2'), (3, 'ZZ Da', 'U3'), (4, 'ZZ Da Berta', 'Uno'),
               (5, 'ZZ Da Carlos', 'Dos'), (6, 'ZZ Da', 'U6'), (7, 'ZZ Da', 'U7'), (8, 'ZZ Da', 'U8'),
               (9, 'ZZ Da', 'U9')) AS x(n, nombre, apellido);

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Da Campus', 'ZZDA1');

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'experiencia', NULL, 'ZZ Da R', true),
  (pg_temp.id('eq', 2), 'experiencia', pg_temp.id('eq', 1), 'ZZ Da A', true),
  (pg_temp.id('eq', 3), 'experiencia', pg_temp.id('eq', 2), 'ZZ Da A1', true),
  (pg_temp.id('eq', 4), 'experiencia', pg_temp.id('eq', 1), 'ZZ Da B', true);

INSERT INTO public.dream_team_roles (id, equipo_id, label, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 3), 'voluntario', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 4), 'voluntario', true);

INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual) VALUES
  (pg_temp.id('se', 4), pg_temp.id('us', 4), pg_temp.id('eq', 3), pg_temp.id('ro', 1),
   'activo'::public.dream_team_estado, now(), 'admin_asignacion'::public.dream_team_transicion_motivo),
  (pg_temp.id('se', 5), pg_temp.id('us', 5), pg_temp.id('eq', 3), pg_temp.id('ro', 1),
   'activo'::public.dream_team_estado, now(), 'admin_asignacion'::public.dream_team_transicion_motivo),
  (pg_temp.id('se', 6), pg_temp.id('us', 6), pg_temp.id('eq', 4), pg_temp.id('ro', 2),
   'activo'::public.dream_team_estado, now(), 'admin_asignacion'::public.dream_team_transicion_motivo);
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, fecha_fin, motivo_actual) VALUES
  (pg_temp.id('se', 7), pg_temp.id('us', 7), pg_temp.id('eq', 3), pg_temp.id('ro', 1),
   'retirado'::public.dream_team_estado, now() - interval '1 day', now(), 'admin_asignacion'::public.dream_team_transicion_motivo);

DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 9) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 1), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 2), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 3), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 4)::text),
  (pg_temp.id('us', 4), 'dream_team.serve', 'dream_team', 'equipo', pg_temp.id('eq', 3)::text),
  (pg_temp.id('us', 8), 'dream_team.org.manage', 'dream_team', 'experience', NULL);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo) VALUES
  (pg_temp.id('tu', 1), pg_temp.id('ca', 1), 'ZZ Da Domingo 9', 0, '09:00', 901, true),
  (pg_temp.id('tu', 2), pg_temp.id('ca', 1), 'ZZ Da Domingo 11', 0, '11:00', 902, true);

INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id) VALUES
  (pg_temp.id('eq', 2), pg_temp.id('tu', 1)),
  (pg_temp.id('eq', 4), pg_temp.id('tu', 1));

GRANT INSERT, SELECT ON t_da_failures TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.filas(text), pg_temp.id(text, int), pg_temp.as_persona(int)
  TO authenticated, anon;

-- ── a. shape ─────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: min_servidores is NOT NULL DEFAULT 0',
  $q$SELECT column_default || '/' || is_nullable FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'dream_team_equipo_turnos' AND column_name = 'min_servidores'$q$,
  '0/NO');
SELECT pg_temp.assert_eq('a: existing listings read 0',
  $q$SELECT string_agg(min_servidores::text, ',') FROM public.dream_team_equipo_turnos
      WHERE turno_id = pg_temp.id('tu', 1) AND equipo_id IN (pg_temp.id('eq', 2), pg_temp.id('eq', 4))$q$,
  '0,0');
SELECT pg_temp.assert_eq('a: the RPCs are definer, empty search_path, authenticated only',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f), '-')
       FROM unnest(ARRAY['public.dream_team_turno_minimo_fijar(uuid, uuid, integer)',
                         'public.dream_team_asistencia_designar(uuid, uuid)',
                         'public.dream_team_asistencia_quitar_designado(uuid, uuid)',
                         'public.dream_team_asistencia_designados(uuid)']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: the helpers are internal, definer, stable, empty search_path',
  $q$SELECT string_agg(has_function_privilege('authenticated', f, 'EXECUTE')::text || '/'
                       || has_function_privilege('anon', f, 'EXECUTE')::text || '/'
                       || coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                     WHERE p.oid = f::regprocedure), false)::text || '/'
                       || (SELECT p.prosecdef::text || ':' || p.provolatile::text || ':' || array_to_string(p.proconfig, ',')
                             FROM pg_proc p WHERE p.oid = f::regprocedure), ',' ORDER BY f)
       FROM unnest(ARRAY['public.dream_team_puede_pasar_asistencia(uuid, uuid)',
                         'public.dream_team_asistencia_puede_designar(uuid)']) f$q$,
  'false/false/false/true:s:search_path="",false/false/false/true:s:search_path=""');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT coalesce(string_agg(x.proname, ',' ORDER BY x.proname), '-')
       FROM (SELECT p.proname FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('dream_team_turno_minimo_fijar', 'dream_team_asistencia_designar',
                                  'dream_team_asistencia_quitar_designado', 'dream_team_asistencia_designados',
                                  'dream_team_puede_pasar_asistencia', 'dream_team_asistencia_puede_designar')
              GROUP BY p.proname HAVING count(*) <> 1) x$q$,
  '-');
SELECT pg_temp.assert_eq('a: designados has RLS on and no privilege for authenticated or anon',
  $q$SELECT c.relrowsecurity::text || '/'
            || has_table_privilege('authenticated', 'public.dream_team_asistencia_designados', 'SELECT,INSERT,UPDATE,DELETE')::text || '/'
            || has_table_privilege('anon', 'public.dream_team_asistencia_designados', 'SELECT,INSERT,UPDATE,DELETE')::text
       FROM pg_class c WHERE c.oid = 'public.dream_team_asistencia_designados'::regclass$q$,
  'true/false/false');
SELECT pg_temp.assert_eq('a: authenticated inserts only (equipo_id, turno_id) and updates nothing on dream_team_equipo_turnos',
  $q$SELECT has_column_privilege('authenticated', 'public.dream_team_equipo_turnos', 'min_servidores', 'INSERT')::text || '/'
            || has_table_privilege('authenticated', 'public.dream_team_equipo_turnos', 'UPDATE')::text || '/'
            || has_column_privilege('authenticated', 'public.dream_team_equipo_turnos', 'equipo_id', 'INSERT')::text || '/'
            || has_column_privilege('authenticated', 'public.dream_team_equipo_turnos', 'turno_id', 'INSERT')::text$q$,
  'false/false/true/true');

SET LOCAL ROLE authenticated;

-- ── b. S1 minimum per área and turno ─────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the área director sets 100',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), 100)::text$q$, '100');
SELECT pg_temp.assert_eq('b: … and 0',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), 0)::text$q$, '0');
SELECT pg_temp.assert_eq('b: … and 3',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), 3)::text$q$, '3');
SELECT pg_temp.assert_raises('b: a turno the área does not list is refused',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 2), 2)$q$, '22023', 'turno_invalido');
SELECT pg_temp.assert_raises('b: 101 is refused',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), 101)$q$, '22023', 'minimo_invalido');
SELECT pg_temp.assert_raises('b: -1 is refused',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), -1)$q$, '22023', 'minimo_invalido');
SELECT pg_temp.assert_raises('b: NULL is refused',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), NULL)$q$, '22023', 'minimo_invalido');
SELECT pg_temp.assert_raises('b: the director cannot UPDATE the column directly',
  $q$UPDATE public.dream_team_equipo_turnos SET min_servidores = 9 WHERE equipo_id = pg_temp.id('eq', 2)$q$, '42501');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('b: the área coordinator cannot set the minimum',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), 5)$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('b: another área''s director cannot set the minimum',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), 5)$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('b: org.manage sets the minimum',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 4), pg_temp.id('tu', 1), 4)::text$q$, '4');
SELECT pg_temp.assert_raises('b: org.manage cannot UPDATE the column directly',
  $q$UPDATE public.dream_team_equipo_turnos SET min_servidores = 9 WHERE equipo_id = pg_temp.id('eq', 4)$q$, '42501');
SELECT pg_temp.assert_raises('b: org.manage cannot INSERT a listing naming min_servidores',
  $q$INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id, min_servidores)
     VALUES (pg_temp.id('eq', 2), pg_temp.id('tu', 2), 7)$q$, '42501');
-- PRESERVE: the app's write path (reemplazar): read, delete, insert.
SELECT pg_temp.assert_eq('b: org.manage still lists a turno for an área with (equipo_id, turno_id)',
  $q$SELECT pg_temp.filas('INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id) VALUES ('
       || quote_literal(pg_temp.id('eq', 2)) || ', ' || quote_literal(pg_temp.id('tu', 2)) || ')')$q$, '1');
SELECT pg_temp.assert_eq('b: … reads the área''s turnos',
  $q$SELECT count(*)::text FROM public.dream_team_equipo_turnos WHERE equipo_id = pg_temp.id('eq', 2)$q$, '2');
SELECT pg_temp.assert_eq('b: … deletes one',
  $q$SELECT pg_temp.filas('DELETE FROM public.dream_team_equipo_turnos WHERE equipo_id = '
       || quote_literal(pg_temp.id('eq', 2)) || ' AND turno_id IN (' || quote_literal(pg_temp.id('tu', 2)) || ')')$q$, '1');
SELECT pg_temp.assert_eq('b: … and lists it again',
  $q$SELECT pg_temp.filas('INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id) VALUES ('
       || quote_literal(pg_temp.id('eq', 2)) || ', ' || quote_literal(pg_temp.id('tu', 2)) || ')')$q$, '1');

RESET ROLE;

SELECT pg_temp.assert_eq('b: stored minimums (refusals changed nothing; the new listing reads 0)',
  $q$SELECT string_agg(x.k, ',' ORDER BY x.k COLLATE "C")
       FROM (SELECT CASE et.equipo_id WHEN pg_temp.id('eq', 2) THEN 'A' WHEN pg_temp.id('eq', 4) THEN 'B' END || ':'
                    || CASE et.turno_id WHEN pg_temp.id('tu', 1) THEN 'T1' WHEN pg_temp.id('tu', 2) THEN 'T2' END || '='
                    || et.min_servidores AS k
               FROM public.dream_team_equipo_turnos et
              WHERE et.equipo_id IN (pg_temp.id('eq', 2), pg_temp.id('eq', 4))) x$q$,
  'A:T1=3,A:T2=0,B:T1=4');

SET LOCAL ROLE authenticated;

-- ── c. S2 designated attendance takers ───────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: the director designates a server of a subárea on the área',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), pg_temp.id('us', 4))::text$q$, 'true');
SELECT pg_temp.assert_eq('c: designating twice answers false',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), pg_temp.id('us', 4))::text$q$, 'false');
SELECT pg_temp.assert_raises('c: a server of another área is refused',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), pg_temp.id('us', 6))$q$, '22023', 'no_es_servidor');
SELECT pg_temp.assert_raises('c: a retired server is refused',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), pg_temp.id('us', 7))$q$, '22023', 'no_es_servidor');
SELECT pg_temp.assert_raises('c: a person with no servicio is refused',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), pg_temp.id('us', 9))$q$, '22023', 'no_es_servidor');
SELECT pg_temp.assert_raises('c: NULL is refused',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), NULL)$q$, '22023', 'no_es_servidor');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: the coordinator designates on a subárea',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 3), pg_temp.id('us', 5))::text$q$, 'true');
SELECT pg_temp.assert_eq('c: the coordinator lists the subárea''s designees by name',
  $q$SELECT coalesce(string_agg(d.nombre || ' ' || d.apellido, ',' ORDER BY d.nombre), '-')
       FROM public.dream_team_asistencia_designados(pg_temp.id('eq', 3)) d$q$, 'ZZ Da Carlos Dos');

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('c: a plain server cannot designate',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), pg_temp.id('us', 5))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: … nor remove',
  $q$SELECT public.dream_team_asistencia_quitar_designado(pg_temp.id('eq', 2), pg_temp.id('us', 4))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: … nor list',
  $q$SELECT count(*) FROM public.dream_team_asistencia_designados(pg_temp.id('eq', 2))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: … nor read the table directly',
  $q$SELECT count(*) FROM public.dream_team_asistencia_designados$q$, '42501');
SELECT pg_temp.assert_raises('c: … nor write it directly',
  $q$INSERT INTO public.dream_team_asistencia_designados (equipo_id, usuario_id) VALUES (pg_temp.id('eq', 2), pg_temp.id('us', 4))$q$,
  '42501');

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('c: another área''s director cannot designate',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), pg_temp.id('us', 5))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: … nor remove',
  $q$SELECT public.dream_team_asistencia_quitar_designado(pg_temp.id('eq', 3), pg_temp.id('us', 5))$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: the director lists the área''s designees by name',
  $q$SELECT coalesce(string_agg(d.nombre || ' ' || d.apellido, ',' ORDER BY d.nombre), '-')
       FROM public.dream_team_asistencia_designados(pg_temp.id('eq', 2)) d$q$, 'ZZ Da Berta Uno');

RESET ROLE;

SELECT pg_temp.assert_eq('c: stored designations (refusals wrote nothing)',
  $q$SELECT string_agg(x.k, ',' ORDER BY x.k COLLATE "C")
       FROM (SELECT CASE d.equipo_id WHEN pg_temp.id('eq', 2) THEN 'A' WHEN pg_temp.id('eq', 3) THEN 'A1' ELSE '?' END || ':'
                    || CASE d.usuario_id WHEN pg_temp.id('us', 4) THEN 'U4' WHEN pg_temp.id('us', 5) THEN 'U5' ELSE '?' END
                    || ' by ' || CASE d.designado_por WHEN pg_temp.id('us', 1) THEN 'U1' WHEN pg_temp.id('us', 2) THEN 'U2' ELSE '?' END AS k
               FROM public.dream_team_asistencia_designados d
              WHERE d.equipo_id IN (SELECT pg_temp.id('eq', n) FROM generate_series(1, 4) n)) x$q$,
  'A1:U5 by U2,A:U4 by U1');

-- The helper, for explicit people. Order: DIR-A on A, A1; COORD-A on A, A1;
-- DIR-B on A, B; U4 (designated on A) on A, A1; U5 (designated on A1) on A1,
-- A; U6 on A; nobody on A; U4 on B; ORG on A; DIR-A on a NULL área.
SELECT pg_temp.assert_eq('c: dream_team_puede_pasar_asistencia per person',
  $q$SELECT concat_ws('/',
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 1))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 3), pg_temp.id('us', 1))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 2))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 3), pg_temp.id('us', 2))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 3))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 4), pg_temp.id('us', 3))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 4))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 3), pg_temp.id('us', 4))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 3), pg_temp.id('us', 5))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 5))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 6))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 9))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 4), pg_temp.id('us', 4))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 8))::text,
       public.dream_team_puede_pasar_asistencia(NULL, pg_temp.id('us', 1))::text)$q$,
  'true/true/true/true/false/true/true/true/true/false/false/false/false/true/false');

-- Without p_usuario the helper answers for the caller.
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: the helper answers for the caller (coordinator on A)',
  $q$SELECT public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2))::text$q$, 'true');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('c: … (U5 on A1 and on A)',
  $q$SELECT public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 3))::text || '/'
            || public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2))::text$q$, 'true/false');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('c: … (nobody on A)',
  $q$SELECT public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2))::text$q$, 'false');

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('c: authenticated cannot execute the helper',
  $q$SELECT public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2))$q$, '42501');
SELECT pg_temp.assert_eq('c: the coordinator removes the director''s designee',
  $q$SELECT public.dream_team_asistencia_quitar_designado(pg_temp.id('eq', 2), pg_temp.id('us', 4))::text$q$, 'true');
SELECT pg_temp.assert_eq('c: removing twice answers false',
  $q$SELECT public.dream_team_asistencia_quitar_designado(pg_temp.id('eq', 2), pg_temp.id('us', 4))::text$q$, 'false');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: the director removes the coordinator''s designee on the subárea',
  $q$SELECT public.dream_team_asistencia_quitar_designado(pg_temp.id('eq', 3), pg_temp.id('us', 5))::text$q$, 'true');
SELECT pg_temp.assert_eq('c: the área''s list is empty',
  $q$SELECT coalesce(string_agg(d.nombre, ','), '-') FROM public.dream_team_asistencia_designados(pg_temp.id('eq', 2)) d$q$, '-');

RESET ROLE;

SELECT pg_temp.assert_eq('c: removed designees no longer take attendance; nothing stored',
  $q$SELECT concat_ws('/',
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 4))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 3), pg_temp.id('us', 4))::text,
       public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 3), pg_temp.id('us', 5))::text,
       (SELECT count(*) FROM public.dream_team_asistencia_designados d
         WHERE d.equipo_id IN (SELECT pg_temp.id('eq', n) FROM generate_series(1, 4) n))::text)$q$,
  'false/false/false/0');

-- ── d. anon ──────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);

SELECT pg_temp.assert_raises('d: anon cannot set a minimum',
  $q$SELECT public.dream_team_turno_minimo_fijar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), 1)$q$, '42501');
SELECT pg_temp.assert_raises('d: anon cannot designate',
  $q$SELECT public.dream_team_asistencia_designar(pg_temp.id('eq', 2), pg_temp.id('us', 4))$q$, '42501');
SELECT pg_temp.assert_raises('d: anon cannot remove',
  $q$SELECT public.dream_team_asistencia_quitar_designado(pg_temp.id('eq', 2), pg_temp.id('us', 4))$q$, '42501');
SELECT pg_temp.assert_raises('d: anon cannot list',
  $q$SELECT count(*) FROM public.dream_team_asistencia_designados(pg_temp.id('eq', 2))$q$, '42501');
SELECT pg_temp.assert_raises('d: anon cannot run the helper',
  $q$SELECT public.dream_team_puede_pasar_asistencia(pg_temp.id('eq', 2), pg_temp.id('us', 1))$q$, '42501');

RESET ROLE;

SELECT pg_temp.assert_eq('d: anon changed nothing',
  $q$SELECT (SELECT min_servidores FROM public.dream_team_equipo_turnos
              WHERE equipo_id = pg_temp.id('eq', 2) AND turno_id = pg_temp.id('tu', 1))::text || '/'
            || (SELECT count(*) FROM public.dream_team_asistencia_designados d
                 WHERE d.equipo_id IN (SELECT pg_temp.id('eq', n) FROM generate_series(1, 4) n))::text$q$,
  '3/0');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_da_failures);
END;
$$;
