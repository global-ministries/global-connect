-- T2 (odd/tasks/dream-team-asistencia.md, S3, S4, S5) — attendance of the
-- servers of any Dream Team área (20261208340000_dream_team_asistencia_general.sql).
--
-- Covers:
--   a. Shape: planilla, marcar and marcables run with the owner's rights, an
--      empty search_path, EXECUTE for authenticated only (no anon, no
--      PUBLIC), one signature each; the four helpers are internal;
--      dream_team_asistencias stays closed (RLS on, no privilege for
--      authenticated or anon).
--   b. Authority: the área director, the coordinator, the designee and the
--      org admin read the planilla; a plain server, another área's director
--      and a NULL área are refused (sin_autoridad); an inactive área is
--      equipo_invalido; the Niños and Estudiantes áreas and their sub-áreas
--      are area_con_asistencia_propia.
--   c. S4 expected list: weekly assignment; quincena (due today and 14 days
--      back, not 7 back nor 7 ahead); a blocked date (dream_team_fechas_
--      bloqueadas) leaves the person out that day only; a servicio that starts
--      after the date and a server with no turno are not expected; another
--      área's servers are absent; a sub-área's planilla only its subtree; a
--      dated turno expects only the server chosen for the planned date; an
--      ancestor's planilla leaves out the Niños and Estudiantes servers even
--      when they are marked. S5: a DPS 'aviso_no_viene' of that date shows
--      justificado (a DPS 'llego' does not). S3: editable today and 14 days
--      back, not 21 back nor in the future; unmarked after the window reads
--      ausente, inside it reads null. Dates and turnos: not the weekday, NULL,
--      not a planned date, a turno nobody of the área serves and an unknown
--      turno are refused.
--   d. Marking: director, coordinator (through a sub-área) and designee mark
--      (marcado_por is each of them); re-marking the same estado changes
--      nothing; an extra (no turno, or blocked that day) is stored with
--      esperado false and shows in the planilla; another área's, Niños,
--      Estudiantes, retired, unknown and NULL servicios are refused
--      (servicio_invalido); bad and NULL estado (estado_invalido); future,
--      21 days back and not the weekday (fecha_invalida); 14 days back
--      accepted; a plain server and another área's director are refused; a
--      mark wins over the DPS notice; the org admin marks from the root and
--      cannot mark Niños servers or in the Niños área. The stored marks at
--      the end prove refusals wrote nothing and the Niños / Estudiantes rows
--      are untouched.
--   e. marcables: the top-most área of the director, coordinator and
--      designee with its weekly turno today, 7 and 14 days back and its dated
--      turno on its planned date; another área's director gets that área;
--      the org admin the root; a plain server nothing; newest first.
--   f. anon cannot execute any of the three and changed nothing.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- fixtures and stored-state checks run as the connection role.
--
-- Identities (usuario n = auth n, all «ZZ Dg»): 1 DIR-A (direct on A) ·
-- 2 COORD-A (coordinate on A) · 3 DES-A (designated on A, activo in A1, no
-- turno) · 4 V4 plain server (serve on A1), activo in A1 weekly on TS and on
-- TF (not chosen) · 5 V5 A1 quincenal on TS anchored on this week's Sunday ·
-- 6 V6 A2 weekly TS, blocked today · 7 V7 A1 weekly TS, DPS aviso_no_viene
-- 7 days back · 8 V8 A1 no turno · 9 V9 B weekly TS · 10 DIR-B (direct on
-- B) · 11 ORG (dream_team.org.manage, no scope) · 12 V12 retired in A1 ·
-- 13 V13 Niños sala weekly TS (Niños mark today) · 14 V14 Estudiantes
-- Grupos de Chicas weekly TS (Estudiantes mark today) · 15 V15 A1 on TF,
-- chosen for today · 16 V16 A1 weekly TS, starts in 2099. V4 has a DPS
-- 'llego' 7 days back.
-- Tree: R → A → A1, A2, X (inactive); R → B; R → N (Niños, room in the
-- campus) → N1; R → E (Estudiantes ámbito) → E1 «Grupos de Chicas».
-- Turnos (one campus): TS «ZZ Dg Semanal» weekly on today's weekday, TV
-- «ZZ Dg Vacio» weekly same day (nobody assigned), TF «ZZ Dg Fechas» dated
-- (A lists it; planned today).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_dg_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_dg_ctx (k text PRIMARY KEY, v date) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_dg_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('d9a10000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'd901' WHEN 'us' THEN 'd902' WHEN 'ca' THEN 'd903' WHEN 'eq' THEN 'd904'
                       WHEN 'ro' THEN 'd905' WHEN 'se' THEN 'd906' WHEN 'tu' THEN 'd907' WHEN 'sa' THEN 'd908'
                       WHEN 'pl' THEN 'd909' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v FROM t_dg_ctx WHERE k = p_k;
$$;

-- plpgsql helpers: their bodies are not resolved until called, so the RED run
-- (functions missing) still reaches the final DO block.

-- The planilla as 'apellido:esperado:estado:justificado_por_dps:estado_efectivo', sorted; '' when empty.
-- Equipo and turno by fixture number.
CREATE OR REPLACE FUNCTION pg_temp.plan(p_eq int, p_tu int, p_fecha date) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg((s ->> 'apellido') || ':' || (s ->> 'esperado') || ':' || coalesce(s ->> 'estado', '-')
                                     || ':' || (s ->> 'justificado_por_dps') || ':' || coalesce(s ->> 'estado_efectivo', '-'),
                                     ',' ORDER BY (s ->> 'apellido') COLLATE "C"), '')
            FROM jsonb_array_elements(public.dream_team_asistencia_planilla(pg_temp.id('eq', p_eq), pg_temp.id('tu', p_tu), p_fecha)
                                      -> 'servidores') s);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.planilla(p_eq int, p_tu int, p_fecha date) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.dream_team_asistencia_planilla(pg_temp.id('eq', p_eq), pg_temp.id('tu', p_tu), p_fecha);
END;
$$;

-- Marks servicio p_se; returns 'estado:esperado:cambiado'.
CREATE OR REPLACE FUNCTION pg_temp.marcar(p_eq int, p_tu int, p_fecha date, p_se int, p_estado text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v jsonb;
BEGIN
  v := public.dream_team_asistencia_marcar(pg_temp.id('eq', p_eq), pg_temp.id('tu', p_tu), p_fecha, pg_temp.id('se', p_se), p_estado);
  RETURN (v ->> 'estado') || ':' || (v ->> 'esperado') || ':' || (v ->> 'cambiado');
END;
$$;

-- The caller's marcables inside the fixture tree as 'área:turno:days back', sorted.
CREATE OR REPLACE FUNCTION pg_temp.marcables() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(m.k, ',' ORDER BY m.k COLLATE "C"), '')
            FROM (SELECT replace(x.equipo, 'ZZ Dg ', '') || ':' || replace(x.turno, 'ZZ Dg ', '') || ':'
                         || (pg_temp.d('hoy') - x.fecha)::text AS k
                    FROM public.dream_team_asistencia_marcables() x
                   WHERE x.equipo_id IN (SELECT pg_temp.id('eq', n) FROM generate_series(1, 10) n)) m);
END;
$$;

-- Every stored mark of the fixture servicios, read with definer rights:
-- 'Vn@days back:estado:esperado:marcado_por n' (nadie = NULL), sorted.
CREATE OR REPLACE FUNCTION pg_temp.marcas() RETURNS text LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(x.k, ',' ORDER BY x.k COLLATE "C"), '-')
            FROM (SELECT 'V' || s.n || '@' || (pg_temp.d('hoy') - a.fecha)::text || ':' || a.estado || ':' || a.esperado::text || ':'
                         || coalesce((SELECT k::text FROM generate_series(1, 16) k WHERE pg_temp.id('us', k) = a.marcado_por),
                                     CASE WHEN a.marcado_por IS NULL THEN 'nadie' ELSE '?' END) AS k
                    FROM public.dream_team_asistencias a
                    JOIN generate_series(1, 16) AS s(n) ON pg_temp.id('se', s.n) = a.servicio_id) x);
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_dg_ctx (k, v) VALUES
  ('hoy', public.ninos_hoy()),
  ('dom', public.ninos_hoy() - extract(dow FROM public.ninos_hoy())::int),
  ('h1', public.ninos_hoy() - 1),
  ('h7', public.ninos_hoy() - 7),
  ('h14', public.ninos_hoy() - 14),
  ('h21', public.ninos_hoy() - 21),
  ('f7', public.ninos_hoy() + 7);

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'dg-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 16) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Dg',
       CASE WHEN n IN (1, 2, 3, 10, 11) THEN 'U' ELSE 'V' END || n, 'dg-' || n || '@example.test',
       'No especificado'::public.enum_estado_civil, 'Otro'::public.enum_genero
  FROM generate_series(1, 16) AS n;

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Dg Campus', 'ZZDG1');
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM generate_series(1, 16) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', n), experiencia, CASE WHEN p > 0 THEN pg_temp.id('eq', p) END, label, activo
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Dg R', true), (2, 1, 'experiencia', 'ZZ Dg A', true),
               (3, 2, 'experiencia', 'ZZ Dg A1', true), (4, 2, 'experiencia', 'ZZ Dg A2', true),
               (5, 1, 'experiencia', 'ZZ Dg B', true), (6, 1, 'ninos', 'ZZ Dg Ninos', true),
               (7, 6, 'ninos', 'ZZ Dg Ninos Sala', true), (8, 1, 'estudiantes', 'ZZ Dg Transit', true),
               (9, 8, 'estudiantes', 'Grupos de Chicas', true), (10, 2, 'experiencia', 'ZZ Dg X', false))
       AS v(n, p, experiencia, label, activo);

INSERT INTO public.dream_team_roles (id, equipo_id, label, activo)
SELECT pg_temp.id('ro', n), pg_temp.id('eq', e), 'voluntario', true
  FROM (VALUES (1, 3), (2, 4), (3, 5), (4, 7), (5, 9)) AS v(n, e);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden)
VALUES (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'waumba', 'ZZ Dg S1', 20, NULL, NULL, 1);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', n), pg_temp.id('ca', 1), nombre, dia, hora::time, 900 + n, true, tipo
  FROM (VALUES (1, 'ZZ Dg Semanal', extract(dow FROM public.ninos_hoy())::smallint, '09:00', 'semanal'),
               (2, 'ZZ Dg Vacio', extract(dow FROM public.ninos_hoy())::smallint, '11:00', 'semanal'),
               (3, 'ZZ Dg Fechas', 0::smallint, '19:00', 'fechas')) AS v(n, nombre, dia, hora, tipo);

-- Listings first (they prune assignments): A lists the dated turno.
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id) VALUES (pg_temp.id('eq', 2), pg_temp.id('tu', 3));

-- Servicio n belongs to person n: (n, equipo, rol). 16 starts in 2099.
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', n), pg_temp.id('us', n), pg_temp.id('eq', e), pg_temp.id('ro', r), 'activo'::public.dream_team_estado,
       CASE WHEN n = 16 THEN timestamptz '2099-01-01 12:00+00' ELSE timestamptz '2020-01-01 12:00+00' END,
       'admin_asignacion'::public.dream_team_transicion_motivo
  FROM (VALUES (3, 3, 1), (4, 3, 1), (5, 3, 1), (6, 4, 2), (7, 3, 1), (8, 3, 1), (9, 5, 3), (13, 7, 4), (14, 9, 5),
               (15, 3, 1), (16, 3, 1)) AS v(n, e, r);
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, fecha_fin, motivo_actual)
VALUES (pg_temp.id('se', 12), pg_temp.id('us', 12), pg_temp.id('eq', 3), pg_temp.id('ro', 1), 'retirado'::public.dream_team_estado,
        timestamptz '2020-01-01 12:00+00', now(), 'admin_asignacion'::public.dream_team_transicion_motivo);

INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', s), pg_temp.id('tu', t), f, CASE WHEN f = 'quincenal' THEN pg_temp.d('dom') END
  FROM (VALUES (4, 1, 'semanal'), (5, 1, 'quincenal'), (6, 1, 'semanal'), (7, 1, 'semanal'), (9, 1, 'semanal'),
               (13, 1, 'semanal'), (14, 1, 'semanal'), (16, 1, 'semanal'), (4, 3, 'semanal'), (15, 3, 'semanal')) AS v(s, t, f);

INSERT INTO public.dream_team_turno_fechas (turno_id, fecha) VALUES (pg_temp.id('tu', 3), pg_temp.d('hoy'));
INSERT INTO public.dream_team_turno_fecha_servidores (turno_fecha_id, turno_id, servicio_id)
SELECT f.id, f.turno_id, pg_temp.id('se', 15)
  FROM public.dream_team_turno_fechas f
 WHERE f.turno_id = pg_temp.id('tu', 3) AND f.fecha = pg_temp.d('hoy');

INSERT INTO public.dream_team_fechas_bloqueadas (persona_id, desde, hasta)
VALUES (pg_temp.id('us', 6), pg_temp.d('hoy'), pg_temp.d('hoy'));

INSERT INTO public.dps_planes (id, fecha, tipo, titulo, horarios, llegada)
VALUES (pg_temp.id('pl', 1), pg_temp.d('h7'), 'libre', 'ZZ Dg aviso', '["09:00"]'::jsonb, '08:00');
INSERT INTO public.dps_asistencias (plan_id, persona_id, estado, convocado) VALUES
  (pg_temp.id('pl', 1), pg_temp.id('us', 7), 'aviso_no_viene', true),
  (pg_temp.id('pl', 1), pg_temp.id('us', 4), 'llego', true);

-- The Niños and Estudiantes flows' own marks (their functions write these).
INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado) VALUES
  (pg_temp.id('se', 13), pg_temp.id('tu', 1), pg_temp.d('hoy'), 'presente', true),
  (pg_temp.id('se', 14), pg_temp.id('tu', 1), pg_temp.d('hoy'), 'presente', true);

DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 16) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 1), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 2), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 4), 'dream_team.serve', 'dream_team', 'equipo', pg_temp.id('eq', 3)::text),
  (pg_temp.id('us', 10), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 5)::text),
  (pg_temp.id('us', 11), 'dream_team.org.manage', 'dream_team', 'experience', NULL);

INSERT INTO public.dream_team_asistencia_designados (equipo_id, usuario_id, designado_por)
VALUES (pg_temp.id('eq', 2), pg_temp.id('us', 3), pg_temp.id('us', 1));

GRANT INSERT, SELECT ON t_dg_failures, t_dg_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.d(text),
  pg_temp.plan(int, int, date), pg_temp.planilla(int, int, date), pg_temp.marcar(int, int, date, int, text),
  pg_temp.marcables(), pg_temp.marcas()
  TO authenticated, anon;

-- ── a. shape ─────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: the RPCs are definer, empty search_path, authenticated only',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f COLLATE "C"), '-')
       FROM unnest(ARRAY['public.dream_team_asistencia_planilla(uuid, uuid, date)',
                         'public.dream_team_asistencia_marcar(uuid, uuid, date, uuid, text)',
                         'public.dream_team_asistencia_marcables()']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: volatility (planilla stable, marcar volatile, marcables stable)',
  $q$SELECT string_agg(p.proname || ':' || p.provolatile::text, ',' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('dream_team_asistencia_planilla', 'dream_team_asistencia_marcar', 'dream_team_asistencia_marcables')$q$,
  'dream_team_asistencia_marcables:s,dream_team_asistencia_marcar:v,dream_team_asistencia_planilla:s');
SELECT pg_temp.assert_eq('a: the helpers are internal, definer, empty search_path',
  $q$SELECT string_agg(has_function_privilege('authenticated', f, 'EXECUTE')::text || '/'
                       || has_function_privilege('anon', f, 'EXECUTE')::text || '/'
                       || coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                     WHERE p.oid = f::regprocedure), false)::text || '/'
                       || (SELECT p.prosecdef::text || ':' || array_to_string(p.proconfig, ',')
                             FROM pg_proc p WHERE p.oid = f::regprocedure), ',' ORDER BY f COLLATE "C")
       FROM unnest(ARRAY['public.dream_team_asistencia_equipos(uuid)',
                         'public.dream_team_asistencia_esperados(uuid, uuid, date)',
                         'public.dream_team_asistencia_propias()',
                         'public.dream_team_asistencia_validar(uuid, uuid, date)']) f$q$,
  'false/false/false/true:search_path="",false/false/false/true:search_path="",'
  || 'false/false/false/true:search_path="",false/false/false/true:search_path=""');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT coalesce(string_agg(x.proname, ',' ORDER BY x.proname COLLATE "C"), '-')
       FROM (SELECT p.proname FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('dream_team_asistencia_planilla', 'dream_team_asistencia_marcar',
                                  'dream_team_asistencia_marcables', 'dream_team_asistencia_propias',
                                  'dream_team_asistencia_equipos', 'dream_team_asistencia_esperados',
                                  'dream_team_asistencia_validar')
              GROUP BY p.proname HAVING count(*) <> 1) x$q$,
  '-');
-- PRESERVE: the shared table stays closed to the API roles.
SELECT pg_temp.assert_eq('a: dream_team_asistencias has RLS on and no privilege for authenticated or anon',
  $q$SELECT c.relrowsecurity::text || '/'
            || has_table_privilege('authenticated', 'public.dream_team_asistencias', 'SELECT,INSERT,UPDATE,DELETE')::text || '/'
            || has_table_privilege('anon', 'public.dream_team_asistencias', 'SELECT,INSERT,UPDATE,DELETE')::text
       FROM pg_class c WHERE c.oid = 'public.dream_team_asistencias'::regclass$q$,
  'true/false/false');

SET LOCAL ROLE authenticated;

-- ── b. authority ─────────────────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the director reads the planilla (equipo / turno / editable)',
  $q$SELECT (pg_temp.planilla(2, 1, pg_temp.d('hoy')) ->> 'equipo') || '/' || (pg_temp.planilla(2, 1, pg_temp.d('hoy')) ->> 'turno')
            || '/' || (pg_temp.planilla(2, 1, pg_temp.d('hoy')) ->> 'editable')$q$,
  'ZZ Dg A/ZZ Dg Semanal/true');
SELECT pg_temp.assert_raises('b: the director: an inactive área is equipo_invalido',
  $q$SELECT pg_temp.planilla(10, 1, pg_temp.d('hoy'))$q$, '22023', 'equipo_invalido');
SELECT pg_temp.assert_raises('b: the director cannot read another área',
  $q$SELECT pg_temp.planilla(5, 1, pg_temp.d('hoy'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('b: a NULL área is refused',
  $q$SELECT public.dream_team_asistencia_planilla(NULL, pg_temp.id('tu', 1), pg_temp.d('hoy'))$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: the coordinator reads the planilla',
  $q$SELECT pg_temp.planilla(2, 1, pg_temp.d('hoy')) ->> 'equipo'$q$, 'ZZ Dg A');

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: the designee reads the planilla',
  $q$SELECT pg_temp.planilla(2, 1, pg_temp.d('hoy')) ->> 'equipo'$q$, 'ZZ Dg A');

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('b: a plain server cannot read the área',
  $q$SELECT pg_temp.planilla(2, 1, pg_temp.d('hoy'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('b: … nor their own sub-área',
  $q$SELECT pg_temp.planilla(3, 1, pg_temp.d('hoy'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('b: … nor read the table directly',
  $q$SELECT count(*) FROM public.dream_team_asistencias$q$, '42501');

SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_raises('b: another área''s director cannot read the área',
  $q$SELECT pg_temp.planilla(2, 1, pg_temp.d('hoy'))$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_raises('b: the Niños área is refused',
  $q$SELECT pg_temp.planilla(6, 1, pg_temp.d('hoy'))$q$, '22023', 'area_con_asistencia_propia');
SELECT pg_temp.assert_raises('b: … and its sala',
  $q$SELECT pg_temp.planilla(7, 1, pg_temp.d('hoy'))$q$, '22023', 'area_con_asistencia_propia');
SELECT pg_temp.assert_raises('b: the Estudiantes ámbito is refused',
  $q$SELECT pg_temp.planilla(8, 1, pg_temp.d('hoy'))$q$, '22023', 'area_con_asistencia_propia');
SELECT pg_temp.assert_raises('b: … and its sub-área',
  $q$SELECT pg_temp.planilla(9, 1, pg_temp.d('hoy'))$q$, '22023', 'area_con_asistencia_propia');

-- ── c. expected list, DPS, window ────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: today: weekly and quincenal; blocked, not started, no turno, other área absent',
  $q$SELECT pg_temp.plan(2, 1, pg_temp.d('hoy'))$q$,
  'V4:true:-:false:-,V5:true:-:false:-,V7:true:-:false:-');
SELECT pg_temp.assert_eq('c: 7 days back: no quincena, the blocked one is due, DPS aviso is justificado (llego is not)',
  $q$SELECT pg_temp.plan(2, 1, pg_temp.d('h7'))$q$,
  'V4:true:-:false:-,V6:true:-:false:-,V7:true:-:true:justificado');
SELECT pg_temp.assert_eq('c: 14 days back: quincena again; inside the window unmarked reads null',
  $q$SELECT pg_temp.plan(2, 1, pg_temp.d('h14'))$q$,
  'V4:true:-:false:-,V5:true:-:false:-,V6:true:-:false:-,V7:true:-:false:-');
SELECT pg_temp.assert_eq('c: 21 days back: unmarked after the window reads ausente',
  $q$SELECT pg_temp.plan(2, 1, pg_temp.d('h21'))$q$,
  'V4:true:-:false:ausente,V6:true:-:false:ausente,V7:true:-:false:ausente');
SELECT pg_temp.assert_eq('c: 7 days ahead: no quincena, unmarked reads null',
  $q$SELECT pg_temp.plan(2, 1, pg_temp.d('f7'))$q$,
  'V4:true:-:false:-,V6:true:-:false:-,V7:true:-:false:-');
SELECT pg_temp.assert_eq('c: editable today and 14 back; not 21 back nor 7 ahead',
  $q$SELECT concat_ws('/', pg_temp.planilla(2, 1, pg_temp.d('hoy')) ->> 'editable',
                           pg_temp.planilla(2, 1, pg_temp.d('h14')) ->> 'editable',
                           pg_temp.planilla(2, 1, pg_temp.d('h21')) ->> 'editable',
                           pg_temp.planilla(2, 1, pg_temp.d('f7')) ->> 'editable')$q$,
  'true/true/false/false');
SELECT pg_temp.assert_eq('c: the dated turno expects only the server chosen for the planned date',
  $q$SELECT pg_temp.plan(2, 3, pg_temp.d('hoy'))$q$, 'V15:true:-:false:-');
SELECT pg_temp.assert_raises('c: a day that is not the turno''s weekday is refused',
  $q$SELECT pg_temp.planilla(2, 1, pg_temp.d('h1'))$q$, '22023', 'fecha_invalida');
SELECT pg_temp.assert_raises('c: a NULL date is refused',
  $q$SELECT pg_temp.planilla(2, 1, NULL)$q$, '22023', 'fecha_invalida');
SELECT pg_temp.assert_raises('c: a date the dated turno is not planned on is refused',
  $q$SELECT pg_temp.planilla(2, 3, pg_temp.d('h7'))$q$, '22023', 'fecha_invalida');
SELECT pg_temp.assert_raises('c: a turno nobody of the área serves is refused',
  $q$SELECT pg_temp.planilla(2, 2, pg_temp.d('hoy'))$q$, '22023', 'turno_invalido');
SELECT pg_temp.assert_raises('c: an unknown turno is refused',
  $q$SELECT public.dream_team_asistencia_planilla(pg_temp.id('eq', 2), gen_random_uuid(), pg_temp.d('hoy'))$q$,
  '22023', 'turno_invalido');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: a sub-área''s planilla holds only its subtree',
  $q$SELECT pg_temp.plan(3, 1, pg_temp.d('h7'))$q$, 'V4:true:-:false:-,V7:true:-:true:justificado');

SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_eq('c: another área''s director reads their own área',
  $q$SELECT pg_temp.plan(5, 1, pg_temp.d('hoy'))$q$, 'V9:true:-:false:-');

SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('c: the root leaves out the Niños and Estudiantes servers, even marked',
  $q$SELECT pg_temp.plan(1, 1, pg_temp.d('hoy'))$q$,
  'V4:true:-:false:-,V5:true:-:false:-,V7:true:-:false:-,V9:true:-:false:-');

-- ── d. marking ───────────────────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: the director marks an expected server',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 4, 'presente')$q$, 'presente:true:true');
SELECT pg_temp.assert_eq('d: re-marking the same estado changes nothing',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 4, 'presente')$q$, 'presente:true:false');
SELECT pg_temp.assert_eq('d: an extra with no turno is stored with esperado false',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 8, 'presente')$q$, 'presente:false:true');
SELECT pg_temp.assert_eq('d: a server blocked that day can be marked as an extra',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 6, 'justificado')$q$, 'justificado:false:true');
SELECT pg_temp.assert_eq('d: 14 days back is inside the window',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('h14'), 4, 'ausente')$q$, 'ausente:true:true');
SELECT pg_temp.assert_raises('d: another área''s server is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 9, 'presente')$q$, '22023', 'servicio_invalido');
SELECT pg_temp.assert_raises('d: a Niños server is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 13, 'ausente')$q$, '22023', 'servicio_invalido');
SELECT pg_temp.assert_raises('d: an Estudiantes server is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 14, 'ausente')$q$, '22023', 'servicio_invalido');
SELECT pg_temp.assert_raises('d: a retired server is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 12, 'presente')$q$, '22023', 'servicio_invalido');
SELECT pg_temp.assert_raises('d: an unknown servicio is refused',
  $q$SELECT public.dream_team_asistencia_marcar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), pg_temp.d('hoy'), gen_random_uuid(), 'presente')$q$,
  '22023', 'servicio_invalido');
SELECT pg_temp.assert_raises('d: a NULL servicio is refused',
  $q$SELECT public.dream_team_asistencia_marcar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), pg_temp.d('hoy'), NULL, 'presente')$q$,
  '22023', 'servicio_invalido');
SELECT pg_temp.assert_raises('d: a bad estado is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 7, 'tarde')$q$, '22023', 'estado_invalido');
SELECT pg_temp.assert_raises('d: a NULL estado is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 7, NULL)$q$, '22023', 'estado_invalido');
SELECT pg_temp.assert_raises('d: a future date is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('f7'), 7, 'presente')$q$, '22023', 'fecha_invalida');
SELECT pg_temp.assert_raises('d: 21 days back is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('h21'), 7, 'presente')$q$, '22023', 'fecha_invalida');
SELECT pg_temp.assert_raises('d: a day that is not the turno''s weekday is refused',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('h1'), 7, 'presente')$q$, '22023', 'fecha_invalida');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('d: the coordinator re-marks through the sub-área',
  $q$SELECT pg_temp.marcar(3, 1, pg_temp.d('hoy'), 4, 'justificado')$q$, 'justificado:true:true');

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('d: the designee marks',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 5, 'ausente')$q$, 'ausente:true:true');
SELECT pg_temp.assert_eq('d: … also over a DPS notice',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('h7'), 7, 'presente')$q$, 'presente:true:true');

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('d: a plain server cannot mark',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 7, 'presente')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('d: … nor write the table directly',
  $q$INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado)
     VALUES (pg_temp.id('se', 7), pg_temp.id('tu', 1), pg_temp.d('hoy'), 'presente', true)$q$, '42501');

SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_raises('d: another área''s director cannot mark',
  $q$SELECT pg_temp.marcar(2, 1, pg_temp.d('hoy'), 7, 'presente')$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('d: the org admin marks from the root',
  $q$SELECT pg_temp.marcar(1, 1, pg_temp.d('hoy'), 9, 'presente')$q$, 'presente:true:true');
SELECT pg_temp.assert_raises('d: … not a Niños server from the root',
  $q$SELECT pg_temp.marcar(1, 1, pg_temp.d('hoy'), 13, 'ausente')$q$, '22023', 'servicio_invalido');
SELECT pg_temp.assert_raises('d: … nor an Estudiantes server from the root',
  $q$SELECT pg_temp.marcar(1, 1, pg_temp.d('hoy'), 14, 'ausente')$q$, '22023', 'servicio_invalido');
SELECT pg_temp.assert_raises('d: … nor in the Niños área',
  $q$SELECT pg_temp.marcar(6, 1, pg_temp.d('hoy'), 13, 'ausente')$q$, '22023', 'area_con_asistencia_propia');

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: the planilla shows the marks and the extras',
  $q$SELECT pg_temp.plan(2, 1, pg_temp.d('hoy'))$q$,
  'V4:true:justificado:false:justificado,V5:true:ausente:false:ausente,V6:false:justificado:false:justificado,'
  || 'V7:true:-:false:-,V8:false:presente:false:presente');
SELECT pg_temp.assert_eq('d: a mark wins over the DPS notice',
  $q$SELECT pg_temp.plan(2, 1, pg_temp.d('h7'))$q$,
  'V4:true:-:false:-,V6:true:-:false:-,V7:true:presente:true:presente');
SELECT pg_temp.assert_eq('d: an extra carries its sub-área, marcado_por and marcado_at',
  $q$SELECT (s ->> 'subarea') || '/' || ((s ->> 'marcado_por')::uuid = pg_temp.id('us', 1))::text || '/'
            || ((s ->> 'marcado_at') IS NOT NULL)::text || '/' || ((s ->> 'persona_id')::uuid = pg_temp.id('us', 8))::text
       FROM jsonb_array_elements(pg_temp.planilla(2, 1, pg_temp.d('hoy')) -> 'servidores') s
      WHERE s ->> 'apellido' = 'V8'$q$,
  'ZZ Dg A1/true/true/true');

RESET ROLE;

SELECT pg_temp.assert_eq('d: stored marks (refusals wrote nothing; Niños / Estudiantes rows untouched)',
  $q$SELECT pg_temp.marcas()$q$,
  'V13@0:presente:true:nadie,V14@0:presente:true:nadie,V4@0:justificado:true:2,V4@14:ausente:true:1,'
  || 'V5@0:ausente:true:3,V6@0:justificado:false:1,V7@7:presente:true:3,V8@0:presente:false:1,V9@0:presente:true:11');

SET LOCAL ROLE authenticated;

-- ── e. marcables ─────────────────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('e: the director: the área, weekly turno today / 7 / 14 back, dated turno today',
  $q$SELECT pg_temp.marcables()$q$, 'A:Fechas:0,A:Semanal:0,A:Semanal:14,A:Semanal:7');
SELECT pg_temp.assert_eq('e: newest first',
  $q$SELECT (SELECT x.fecha FROM public.dream_team_asistencia_marcables() x
              WHERE x.equipo_id = pg_temp.id('eq', 2) LIMIT 1) = pg_temp.d('hoy')$q$, 'true');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('e: the coordinator: the same',
  $q$SELECT pg_temp.marcables()$q$, 'A:Fechas:0,A:Semanal:0,A:Semanal:14,A:Semanal:7');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('e: the designee: the same',
  $q$SELECT pg_temp.marcables()$q$, 'A:Fechas:0,A:Semanal:0,A:Semanal:14,A:Semanal:7');
SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_eq('e: another área''s director: that área',
  $q$SELECT pg_temp.marcables()$q$, 'B:Semanal:0,B:Semanal:14,B:Semanal:7');
SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('e: the org admin: the root',
  $q$SELECT pg_temp.marcables()$q$, 'R:Fechas:0,R:Semanal:0,R:Semanal:14,R:Semanal:7');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('e: a plain server: nothing',
  $q$SELECT pg_temp.marcables()$q$, '');

RESET ROLE;

-- ── f. anon ──────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);

SELECT pg_temp.assert_raises('f: anon cannot read a planilla',
  $q$SELECT public.dream_team_asistencia_planilla(pg_temp.id('eq', 2), pg_temp.id('tu', 1), pg_temp.d('hoy'))$q$, '42501');
SELECT pg_temp.assert_raises('f: anon cannot mark',
  $q$SELECT public.dream_team_asistencia_marcar(pg_temp.id('eq', 2), pg_temp.id('tu', 1), pg_temp.d('hoy'),
                                                pg_temp.id('se', 7), 'presente')$q$, '42501');
SELECT pg_temp.assert_raises('f: anon cannot list marcables',
  $q$SELECT count(*) FROM public.dream_team_asistencia_marcables()$q$, '42501');

RESET ROLE;

SELECT pg_temp.assert_eq('f: anon changed nothing',
  $q$SELECT pg_temp.marcas()$q$,
  'V13@0:presente:true:nadie,V14@0:presente:true:nadie,V4@0:justificado:true:2,V4@14:ausente:true:1,'
  || 'V5@0:ausente:true:3,V6@0:justificado:false:1,V7@7:presente:true:3,V8@0:presente:false:1,V9@0:presente:true:11');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_dg_failures);
END;
$$;
