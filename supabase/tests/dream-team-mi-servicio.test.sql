-- Mi servicio de Dream Team (odd/tasks/mi-servicio-dream-team.md, T1, S2;
-- 20261208150000_dream_team_mi_servicio.sql).
--
-- Covers:
--   a. A servidor (1) sees exactly their active servicios (not a paused one,
--      not one in an inactive equipo): equipo, route of áreas from the root,
--      rol name and nivel; the weekly turnos with their frequency and no
--      dates; the dated turno with only the dates assigned to them from today
--      (not a past one, not one assigned only to someone else), each with its
--      own hour or the turno's; and the teammates of each equipo (other
--      people with an active servicio there: name and rol, nobody paused or
--      postulado, not the caller), with no contact field. An inactive turno
--      still assigned to her servicio is not listed.
--   b. Another servidor (2) sees only their own servicios and teammates; a
--      servicio whose only other person is paused has no teammates.
--   c. A person without any servicio (3) and a person whose servicios are
--      postulado or in an inactive equipo (5) get [] and false; a session
--      with no person (6) is refused by dream_team_mi_servicio (42501) and
--      gets false from dream_team_tiene_servicio.
--   d. Both functions take no parameter, are SECURITY DEFINER with an empty
--      search_path, are executable by authenticated and not by anon or
--      PUBLIC; anon calling them gets 42501.
--
-- Run against STAGING; the runner wraps it in a transaction that is
-- discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the failing
-- cases), which also rolls everything back. RPC calls run under SET LOCAL ROLE
-- authenticated with request.jwt.claim.sub set to the fixture auth id and go
-- through plpgsql helpers, so the RED run (migration not applied) still
-- reaches the end and lists every case as failing.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Ms"):
--   1 SERVIDORA  se1 Cámaras «Operador de cámara», se2 TLR «Voluntario»,
--                se3 Otra «Voluntario» en_pausa
--   2 COORD      se20 Cámaras «Coordinador», se21 Otra «Voluntario»
--   3 SIN        no servicio
--   5 INACTIVA   se50 Archivada (inactive equipo) activo, se51 Cámaras
--                «Operador de cámara» postulado
--   6 SIN_PERSONA an auth id with no usuarios row
--   Without account: 10 Cámaras «Operador de cámara» activo (has an email),
--   11 Cámaras «Operador de cámara» en_pausa, 12 TLR «Voluntario» activo.
-- Tree: 1 Raíz › 2 Técnica › 3 Cámaras; 1 › 4 TLR; 1 › 6 Otra; 1 › 7
-- Archivada (inactive).
-- Turnos (one campus): 1 «Domingo 9:00» weekly (se1 biweekly from
-- 2026-01-04, se20 weekly), 2 «Sábado 17:30» weekly (se1), 3 «TLR» dated at
-- 19:00, listed by TLR (se2, se12), 4 «Viernes inactivo» weekly with activo
-- false, still assigned to se1 (stored with the triggers skipped: turning a
-- turno off normally prunes its assignments). Dates of 3: hoy-7 (se2), hoy
-- (se2), hoy+14 at 18:30 (se2), hoy+21 (se12 only).

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ms_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_ms_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;
CREATE TEMP TABLE t_ms_labels (id uuid PRIMARY KEY, label text NOT NULL) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ms_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_key text) RETURNS text LANGUAGE sql AS $$
  SELECT v FROM t_ms_ctx WHERE k = p_key;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('f3510000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c351' WHEN 'us' THEN 'c352' WHEN 'eq' THEN 'c353'
                       WHEN 'ro' THEN 'c354' WHEN 'se' THEN 'c355' WHEN 'ca' THEN 'c356'
                       WHEN 'tu' THEN 'c357' WHEN 'tf' THEN 'c358' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.lbl(p_id uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT label FROM t_ms_labels WHERE id = p_id), p_id::text);
$$;

-- Keeps the caller's dream_team_mi_servicio() under p_key; an error is a failure.
CREATE OR REPLACE FUNCTION pg_temp.llamar(p_key text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO t_ms_ctx (k, v) VALUES (p_key, public.dream_team_mi_servicio()::text);
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_key, 'unexpected error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

-- The servicios of a kept answer, as labels, sorted.
CREATE OR REPLACE FUNCTION pg_temp.servicios(p_key text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(pg_temp.lbl((x ->> 'servicio_id')::uuid), ',' ORDER BY pg_temp.lbl((x ->> 'servicio_id')::uuid) COLLATE "C"), '')
    FROM jsonb_array_elements(pg_temp.ctx(p_key)::jsonb) x;
$$;

CREATE OR REPLACE FUNCTION pg_temp.servicio(p_key text, p_se int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT x FROM jsonb_array_elements(pg_temp.ctx(p_key)::jsonb) x WHERE x ->> 'servicio_id' = pg_temp.id('se', p_se)::text;
$$;

-- 'EQ|ruta › …|rol|nivel' of one servicio.
CREATE OR REPLACE FUNCTION pg_temp.resumen(p_key text, p_se int) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.lbl((s -> 'equipo' ->> 'id')::uuid) || '|' || (s -> 'equipo' ->> 'nombre') || '|'
         || (SELECT string_agg(r, ' › ' ORDER BY o) FROM jsonb_array_elements_text(s -> 'equipo' -> 'ruta') WITH ORDINALITY AS q(r, o))
         || '|' || (s -> 'rol' ->> 'nombre') || '|' || (s -> 'rol' ->> 'nivel')
    FROM pg_temp.servicio(p_key, p_se) s;
$$;

-- The turnos of one servicio in the answer's order:
-- 'nombre:dia:hora:tipo:frecuencia:ancla:[días desde hoy@hora,…]'.
CREATE OR REPLACE FUNCTION pg_temp.turnos(p_key text, p_se int) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(t ->> 'nombre' || ':' || (t ->> 'dia_semana') || ':' || (t ->> 'hora') || ':' || (t ->> 'tipo')
                    || ':' || (t ->> 'frecuencia') || ':' || coalesce(t ->> 'fecha_ancla', '-') || ':['
                    || coalesce((SELECT string_agg(((f ->> 'fecha')::date - pg_temp.ctx('hoy')::date) || '@' || (f ->> 'hora'), ',' ORDER BY fo)
                                   FROM jsonb_array_elements(t -> 'fechas') WITH ORDINALITY AS g(f, fo)), '') || ']',
                    ' ; ' ORDER BY o)
    FROM jsonb_array_elements((SELECT s -> 'turnos' FROM pg_temp.servicio(p_key, p_se) s)) WITH ORDINALITY AS q(t, o);
$$;

-- The teammates of one servicio in the answer's order: 'PERSONA=nombre apellido:rol'.
CREATE OR REPLACE FUNCTION pg_temp.companeros(p_key text, p_se int) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(pg_temp.lbl((c ->> 'persona_id')::uuid) || '=' || (c ->> 'nombre') || ' ' || (c ->> 'apellido')
                             || ':' || (c ->> 'rol'), ', ' ORDER BY o), '')
    FROM jsonb_array_elements((SELECT s -> 'companeros' FROM pg_temp.servicio(p_key, p_se) s)) WITH ORDINALITY AS q(c, o);
$$;

-- Every key of every teammate and of every servicio of an answer, sorted.
CREATE OR REPLACE FUNCTION pg_temp.claves(p_key text) RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT string_agg(DISTINCT k, ',' ORDER BY k)
            FROM jsonb_array_elements(pg_temp.ctx(p_key)::jsonb) x, jsonb_object_keys(x) k)
         || ' / ' ||
         (SELECT string_agg(DISTINCT k, ',' ORDER BY k)
            FROM jsonb_array_elements(pg_temp.ctx(p_key)::jsonb) x,
                 jsonb_array_elements(x -> 'companeros') c, jsonb_object_keys(c) k);
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO t_ms_ctx (k, v) VALUES ('hoy', public.ninos_hoy()::text);

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-ms-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM (VALUES (1), (2), (3), (5)) AS v(n);
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Ms', a, 'zz-ms-' || n || '@example.test', 'Soltero', 'Femenino'
  FROM (VALUES (1, 'Servidora'), (2, 'Coord'), (3, 'Sin'), (5, 'Inactiva')) AS v(n, a);
INSERT INTO public.usuarios (id, nombre, apellido, email, estado_civil, genero) VALUES
  (pg_temp.id('us', 10), 'ZZ Ms', 'V10', 'zz-ms-10@example.test', 'Soltero', 'Femenino'),
  (pg_temp.id('us', 11), 'ZZ Ms', 'V11', NULL, 'Soltero', 'Femenino'),
  (pg_temp.id('us', 12), 'ZZ Ms', 'V12', NULL, 'Soltero', 'Femenino');

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Ms Campus', 'ZZMS1');
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM (VALUES (1), (2), (10), (12)) AS v(n);

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'dps',             NULL,                'ZZ Ms Raíz', true),
  (pg_temp.id('eq', 2), 'dps',             pg_temp.id('eq', 1), 'Técnica',    true),
  (pg_temp.id('eq', 3), 'dps',             pg_temp.id('eq', 2), 'Cámaras',    true),
  (pg_temp.id('eq', 4), 'the_living_room', pg_temp.id('eq', 1), 'TLR',        true),
  (pg_temp.id('eq', 6), 'dps',             pg_temp.id('eq', 1), 'Otra',       true),
  (pg_temp.id('eq', 7), 'dps',             pg_temp.id('eq', 1), 'Archivada',  false);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo) VALUES
  (pg_temp.id('ro', 3),  pg_temp.id('eq', 3), 'Operador de cámara', 'voluntario',  true),
  (pg_temp.id('ro', 30), pg_temp.id('eq', 3), 'Coordinador',        'coordinador', true),
  (pg_temp.id('ro', 4),  pg_temp.id('eq', 4), 'Voluntario',         'voluntario',  true),
  (pg_temp.id('ro', 6),  pg_temp.id('eq', 6), 'Voluntario',         'voluntario',  true),
  (pg_temp.id('ro', 7),  pg_temp.id('eq', 7), 'Voluntario',         'voluntario',  true);

-- Servicio n: (persona, equipo, rol, estado).
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', n), pg_temp.id('us', p), pg_temp.id('eq', e), pg_temp.id('ro', r), est::public.dream_team_estado,
       timestamptz '2020-01-01 12:00+00' + make_interval(mins => n), 'admin_asignacion'
  FROM (VALUES (1, 1, 3, 3, 'activo'), (2, 1, 4, 4, 'activo'), (3, 1, 6, 6, 'en_pausa'),
               (20, 2, 3, 30, 'activo'), (21, 2, 6, 6, 'activo'),
               (50, 5, 7, 7, 'activo'), (51, 5, 3, 3, 'postulado'),
               (10, 10, 3, 3, 'activo'), (11, 11, 3, 3, 'en_pausa'), (12, 12, 4, 4, 'activo')) AS v(n, p, e, r, est);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo) VALUES
  (pg_temp.id('tu', 1), pg_temp.id('ca', 1), 'ZZ Ms Domingo 9:00',   0, '09:00', 1, true, 'semanal'),
  (pg_temp.id('tu', 2), pg_temp.id('ca', 1), 'ZZ Ms Sábado 17:30',   6, '17:30', 2, true, 'semanal'),
  (pg_temp.id('tu', 3), pg_temp.id('ca', 1), 'ZZ Ms TLR',            0, '19:00', 3, true, 'fechas'),
  (pg_temp.id('tu', 4), pg_temp.id('ca', 1), 'ZZ Ms Viernes inactivo', 5, '20:00', 4, false, 'semanal');
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id) VALUES (pg_temp.id('eq', 4), pg_temp.id('tu', 3));
INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla) VALUES
  (pg_temp.id('se', 1),  pg_temp.id('tu', 2), 'semanal',   NULL),
  (pg_temp.id('se', 1),  pg_temp.id('tu', 1), 'quincenal', DATE '2026-01-04'),
  (pg_temp.id('se', 20), pg_temp.id('tu', 1), 'semanal',   NULL),
  (pg_temp.id('se', 2),  pg_temp.id('tu', 3), 'semanal',   NULL),
  (pg_temp.id('se', 12), pg_temp.id('tu', 3), 'semanal',   NULL);
-- An inactive turno left assigned to se1: dream_team_servicio_turnos_validar
-- refuses it and dream_team_turnos_podar_inactivo prunes it, so the triggers
-- are skipped for this insert only.
SET LOCAL session_replication_role = replica;
INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla) VALUES
  (pg_temp.id('se', 1), pg_temp.id('tu', 4), 'semanal', NULL);
SET LOCAL session_replication_role = origin;

-- Planned dates of the dated turno, relative to today (Caracas).
INSERT INTO public.dream_team_turno_fechas (id, turno_id, fecha, hora)
SELECT pg_temp.id('tf', n), pg_temp.id('tu', 3), pg_temp.ctx('hoy')::date + d, h::time
  FROM (VALUES (1, -7, NULL), (2, 0, NULL), (3, 14, '18:30'), (4, 21, NULL)) AS v(n, d, h);
INSERT INTO public.dream_team_turno_fecha_servidores (turno_fecha_id, turno_id, servicio_id)
SELECT pg_temp.id('tf', f), pg_temp.id('tu', 3), pg_temp.id('se', s)
  FROM (VALUES (1, 2), (2, 2), (3, 2), (4, 12)) AS v(f, s);

INSERT INTO t_ms_labels (id, label)
SELECT pg_temp.id('eq', n), l FROM (VALUES (1, 'RAIZ'), (2, 'TEC'), (3, 'CAM'), (4, 'TLR'), (6, 'OTRA'), (7, 'ARCH')) AS x(n, l)
UNION ALL
SELECT pg_temp.id('se', n), 'S' || n FROM (VALUES (1), (2), (3), (20), (21), (50), (51), (10), (11), (12)) AS x(n)
UNION ALL
SELECT pg_temp.id('us', n), l FROM (VALUES (1, 'SERVIDORA'), (2, 'COORD'), (10, 'V10'), (11, 'V11'), (12, 'V12')) AS x(n, l);

GRANT INSERT, SELECT ON t_ms_failures, t_ms_ctx TO authenticated, anon;
GRANT SELECT ON t_ms_labels TO authenticated, anon;
DO $$
DECLARE
  v_f regprocedure;
BEGIN
  FOR v_f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = pg_my_temp_schema() LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, anon', v_f);
  END LOOP;
END;
$$;

-- ── calls ────────────────────────────────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.llamar('p1');
SELECT pg_temp.assert_eq('a0: the servidora has a service', $q$SELECT public.dream_team_tiene_servicio()::text$q$, 'true');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.llamar('p2');
SELECT pg_temp.assert_eq('b0: the coordinator has a service', $q$SELECT public.dream_team_tiene_servicio()::text$q$, 'true');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.llamar('p3');
SELECT pg_temp.assert_eq('c1: no servicio → false', $q$SELECT public.dream_team_tiene_servicio()::text$q$, 'false');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.llamar('p5');
SELECT pg_temp.assert_eq('c3: postulado / inactive equipo → false', $q$SELECT public.dream_team_tiene_servicio()::text$q$, 'false');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('c5: a session with no person is refused', $q$SELECT public.dream_team_mi_servicio()$q$, '42501');
SELECT pg_temp.assert_eq('c6: a session with no person → false', $q$SELECT public.dream_team_tiene_servicio()::text$q$, 'false');
RESET ROLE;

SET LOCAL ROLE anon;
SELECT pg_temp.assert_raises('d2: anon cannot run dream_team_mi_servicio', $q$SELECT public.dream_team_mi_servicio()$q$, '42501');
SELECT pg_temp.assert_raises('d3: anon cannot run dream_team_tiene_servicio', $q$SELECT public.dream_team_tiene_servicio()$q$, '42501');
RESET ROLE;

-- ── a. the servidora ─────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: only her active servicios in active equipos',
  $q$SELECT pg_temp.servicios('p1')$q$, 'S1,S2');
SELECT pg_temp.assert_eq('a2: equipo, route from the root, rol and nivel',
  $q$SELECT pg_temp.resumen('p1', 1) || ' ; ' || pg_temp.resumen('p1', 2)$q$,
  'CAM|Cámaras|ZZ Ms Raíz › Técnica › Cámaras|Operador de cámara|voluntario ; '
  || 'TLR|TLR|ZZ Ms Raíz › TLR|Voluntario|voluntario');
SELECT pg_temp.assert_eq('a3: weekly turnos in order, with their frequency and no dates',
  $q$SELECT pg_temp.turnos('p1', 1)$q$,
  'ZZ Ms Domingo 9:00:0:09:00:semanal:quincenal:2026-01-04:[] ; ZZ Ms Sábado 17:30:6:17:30:semanal:semanal:-:[]');
SELECT pg_temp.assert_eq('a4: the dated turno lists only her dates from today, with each hour',
  $q$SELECT pg_temp.turnos('p1', 2)$q$,
  'ZZ Ms TLR:0:19:00:fechas:semanal:-:[0@19:00,14@18:30]');
SELECT pg_temp.assert_eq('a5: Cámaras teammates: active, others, by nivel',
  $q$SELECT pg_temp.companeros('p1', 1)$q$,
  'COORD=ZZ Ms Coord:Coordinador, V10=ZZ Ms V10:Operador de cámara');
SELECT pg_temp.assert_eq('a6: TLR teammates',
  $q$SELECT pg_temp.companeros('p1', 2)$q$, 'V12=ZZ Ms V12:Voluntario');
SELECT pg_temp.assert_eq('a7: the answer carries no contact field',
  $q$SELECT pg_temp.claves('p1')$q$,
  'companeros,equipo,rol,servicio_id,turnos / apellido,nombre,persona_id,rol');
SELECT pg_temp.assert_eq('a8: an inactive turno assigned to her servicio is not listed',
  $q$SELECT count(*)::text FROM jsonb_array_elements(pg_temp.ctx('p1')::jsonb) x, jsonb_array_elements(x -> 'turnos') t
      WHERE t ->> 'id' = pg_temp.id('tu', 4)::text$q$, '0');

-- ── b. another servidor sees only their own ──────────────────────────

SELECT pg_temp.assert_eq('b1: only his servicios',
  $q$SELECT pg_temp.servicios('p2')$q$, 'S20,S21');
SELECT pg_temp.assert_eq('b2: his Cámaras rol and teammates',
  $q$SELECT pg_temp.resumen('p2', 20) || ' ; ' || pg_temp.companeros('p2', 20)$q$,
  'CAM|Cámaras|ZZ Ms Raíz › Técnica › Cámaras|Coordinador|coordinador ; '
  || 'SERVIDORA=ZZ Ms Servidora:Operador de cámara, V10=ZZ Ms V10:Operador de cámara');
SELECT pg_temp.assert_eq('b3: his weekly turno; a paused person is no teammate',
  $q$SELECT pg_temp.turnos('p2', 20) || ' | ' || pg_temp.companeros('p2', 21)$q$,
  'ZZ Ms Domingo 9:00:0:09:00:semanal:semanal:-:[] | ');

-- ── c. nobody to show ────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c2: no servicio → empty list', $q$SELECT pg_temp.ctx('p3')$q$, '[]');
SELECT pg_temp.assert_eq('c4: postulado / inactive equipo → empty list', $q$SELECT pg_temp.ctx('p5')$q$, '[]');

-- ── d. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: no parameters, definer, empty search_path, authenticated only',
  $q$SELECT string_agg(p.proname || ':' || p.pronargs || ':' || p.prosecdef || ':' || coalesce(array_to_string(p.proconfig, ','), '-')
                       || ':' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
                       || ':' || has_function_privilege('anon', p.oid, 'EXECUTE')
                       || ':' || has_function_privilege('public', p.oid, 'EXECUTE'), ' | ' ORDER BY p.proname)
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('dream_team_mi_servicio', 'dream_team_tiene_servicio')$q$,
  'dream_team_mi_servicio:0:true:search_path="":true:false:false | '
  || 'dream_team_tiene_servicio:0:true:search_path="":true:false:false');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_ms_failures);
END;
$$;
