-- T5b2 (odd/tasks/ninos-checkin-pco.md, S11, S7) — the hour of each mark and
-- the children and volunteers of each salón in the volunteers planilla
-- (20261203150000_ninos_voluntarios_planilla_salones.sql).
--
-- Covers:
--   a. Grants unchanged: PUBLIC and anon cannot execute
--      ninos_voluntarios_planilla, authenticated can; SECURITY DEFINER with
--      search_path ''.
--   b. Authority unchanged: a user without Niños rights and a Líder (who
--      cannot mark) are sin_autoridad; anon gets permission denied.
--   c. Existing keys unchanged: the top-level keys are the previous ones plus
--      `salones`; each volunteer keeps its keys plus `marcado_at`; the values
--      (turno, editable, the roster with esperado and estado) are as before.
--   d. `marcado_at`: the stored hour of a mark, NULL while unmarked, and set
--      after ninos_voluntarios_marcar.
--   e. `salones`: the active salones of the turno's campus in order (not the
--      inactive one, not another campus); ninos_adentro counts the check-ins
--      of that turno and fecha not picked up (not a retirado, not another
--      turno, not another date); the salón rules; voluntarios_llegaron counts
--      the volunteers marked presente whose salón of that service is this
--      one: by habitual salón, by «Solo hoy» (the day row wins over the
--      habitual), a non-expected one marked presente too; not a pending,
--      Avisó or another turno's mark. A new mark updates the count.
--
-- Run inside BEGIN…ROLLBACK. The last statement is a SELECT of the failing
-- cases ('ALL OK' when none).
--
-- Identities (usuario n = auth n): 1 COORD (dream_team.coordinate on W),
-- 2 NADIE, 3 LIDER (servicio in W/Líderes). Volunteers 11–17 in W/Maternal,
-- campus 1 principal. Children 31–36.
-- Tree: R → W (area) → M 'Maternal', L 'Líderes'. R2 → W2 (campus 2).
-- Salones campus 1: S1 'Sala A' (6 niños por voluntario, mínimo 2), S2
-- 'Sala B' (no rule), S3 'Sala C' inactive. Campus 2: S4.
-- Turnos: T1, T2 campus 1 Sunday weekly. D = the last Sunday up to today
-- (Caracas), inside the marking window.
-- On T1 / D (h = habitual, d = day row):
--   11 T1, h S1, presente 08:35       → S1 llegó
--   12 T1, h S1, unmarked             → S1 pending (marked in d.)
--   13 T2 only, h S1, presente on T1  → S1 llegó (not expected)
--   14 T1, h S2, d S1, presente       → S1 llegó («Solo hoy»)
--   15 T1, h S1, d S2, presente       → S2 llegó, not S1
--   16 T1, h S1, justificado          → not counted
--   17 T1, h S1, presente on T2 only  → not counted on T1
-- Children on D: 31, 32 in S1 / T1; 33 in S1 / T1 picked up; 34 in S1 / T2;
-- 35 in S2 / T1; 36 in S1 / T1 a week before.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_vp_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_vp_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_vp_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.assert_denied(p_case text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  PERFORM pg_temp.fail(p_case, 'expected permission denied, got none');
EXCEPTION
  WHEN OTHERS THEN
    IF SQLSTATE <> '42501' OR SQLERRM NOT LIKE 'permission denied%' THEN
      PERFORM pg_temp.fail(p_case, 'expected permission denied, got ' || SQLSTATE || ' ' || SQLERRM);
    END IF;
END;
$$;

-- Runs a statement; an error is a failure, not an abort.
CREATE OR REPLACE FUNCTION pg_temp.run(p_case text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'got error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('c5b20000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN '5b21' WHEN 'us' THEN '5b22' WHEN 'se' THEN '5b23' WHEN 'eq' THEN '5b24'
                       WHEN 'ro' THEN '5b25' WHEN 'sa' THEN '5b26' WHEN 'tu' THEN '5b27' WHEN 'ca' THEN '5b28' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_vp_ctx WHERE k = p_k;
$$;

-- The service date D.
CREATE OR REPLACE FUNCTION pg_temp.d() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('d')::date;
$$;

-- "public.ninos_voluntarios_planilla(T t, D)" as an SQL expression.
CREATE OR REPLACE FUNCTION pg_temp.pl(p_turno int DEFAULT 1) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT format('public.ninos_voluntarios_planilla(%L::uuid, %L::date)', pg_temp.id('tu', p_turno), pg_temp.d());
$$;

-- The salones of the planilla as "nombre:adentro:por_voluntario:min:llegaron" in order.
CREATE OR REPLACE FUNCTION pg_temp.salones(p_turno int DEFAULT 1) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT format($q$SELECT coalesce(string_agg(s ->> 'nombre' || ':' || (s ->> 'ninos_adentro') || ':'
                         || coalesce(s ->> 'ninos_por_voluntario', 'null') || ':' || (s ->> 'min_voluntarios') || ':'
                         || (s ->> 'voluntarios_llegaron'), ',' ORDER BY o), '')
                     FROM jsonb_array_elements((%s) -> 'salones') WITH ORDINALITY AS x(s, o)$q$, pg_temp.pl(p_turno));
$$;

-- The hour of servicio n's mark on T1 / D ("HH24:MI", "null" when the key is JSON null, "-" when missing).
CREATE OR REPLACE FUNCTION pg_temp.hora(p_servicio int) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT format($q$SELECT CASE WHEN NOT v ? 'marcado_at' THEN '-'
                               WHEN jsonb_typeof(v -> 'marcado_at') = 'null' THEN 'null'
                               ELSE to_char((v ->> 'marcado_at')::timestamptz AT TIME ZONE 'America/Caracas', 'HH24:MI') END
                     FROM jsonb_array_elements((%s) -> 'voluntarios') v WHERE v ->> 'servicio_id' = %L$q$,
                pg_temp.pl(1), pg_temp.id('se', p_servicio));
$$;

-- Runs a query built by the helpers above and returns its single value.
CREATE OR REPLACE FUNCTION pg_temp.q(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v text;
BEGIN
  EXECUTE p_sql INTO v;
  RETURN v;
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_vp_ctx (k, v)
SELECT 'd', (h - extract(dow FROM h)::int)::text
  FROM (SELECT (now() AT TIME ZONE 'America/Caracas')::date AS h) x;

INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ Vp Campus 1', 'ZZVP1'),
  (pg_temp.id('ca', 2), 'ZZ Vp Campus 2', 'ZZVP2');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'vp-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 3) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Vp', 'U' || n, 'vp-' || n || '@example.test', 'Soltero', 'Femenino'
  FROM generate_series(1, 3) AS n;
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZ Vp Vol', 'V' || n, 'Soltero', 'Femenino'
  FROM generate_series(11, 17) AS n;
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZ Vp Niño', 'N' || n, 'Soltero', 'Masculino'
  FROM generate_series(31, 36) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'ninos', NULL, 'ZZ Vp R', true),
  (pg_temp.id('eq', 2), 'ninos', pg_temp.id('eq', 1), 'ZZ Vp W', true),
  (pg_temp.id('eq', 3), 'ninos', pg_temp.id('eq', 2), 'Maternal', true),
  (pg_temp.id('eq', 6), 'ninos', pg_temp.id('eq', 2), 'Líderes', true),
  (pg_temp.id('eq', 7), 'ninos', NULL, 'ZZ Vp R2', true),
  (pg_temp.id('eq', 8), 'ninos', pg_temp.id('eq', 7), 'ZZ Vp W2', true);
INSERT INTO public.dream_team_roles (id, equipo_id, label, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 3), 'Voluntario', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 6), 'Líder', true);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, orden, activo) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'waumba', 'ZZ Vp Sala A', 18, 1, true),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'waumba', 'ZZ Vp Sala B', 20, 2, true),
  (pg_temp.id('sa', 3), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'waumba', 'ZZ Vp Sala C', 20, 3, false),
  (pg_temp.id('sa', 4), pg_temp.id('ca', 2), pg_temp.id('eq', 8), 'waumba', 'ZZ Vp S4', 20, 1, true);
UPDATE public.ninos_salones SET ninos_por_voluntario = 6, min_voluntarios = 2 WHERE id = pg_temp.id('sa', 1);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo) VALUES
  (pg_temp.id('tu', 1), pg_temp.id('ca', 1), 'ZZ Vp Domingo 9', 0, '09:00', 1, true, 'semanal'),
  (pg_temp.id('tu', 2), pg_temp.id('ca', 1), 'ZZ Vp Domingo 11', 0, '11:00', 2, true, 'semanal');

-- Volunteer assignments need a principal campus.
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM unnest(ARRAY[3, 11, 12, 13, 14, 15, 16, 17]) AS n;

INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', n), pg_temp.id('us', n), pg_temp.id('eq', CASE WHEN n = 3 THEN 6 ELSE 3 END),
       pg_temp.id('ro', CASE WHEN n = 3 THEN 2 ELSE 1 END), 'activo'::public.dream_team_estado,
       timestamptz '2020-01-01 12:00+00', 'admin_asignacion'
  FROM unnest(ARRAY[3, 11, 12, 13, 14, 15, 16, 17]) AS n;

INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', s), pg_temp.id('tu', t), 'semanal', NULL
  FROM (VALUES (11, 1), (12, 1), (13, 2), (14, 1), (15, 1), (16, 1), (17, 1)) AS v(s, t);

INSERT INTO public.ninos_voluntario_salon (servicio_id, salon_id)
SELECT pg_temp.id('se', s), pg_temp.id('sa', sa)
  FROM (VALUES (11, 1), (12, 1), (13, 1), (14, 2), (15, 1), (16, 1), (17, 1)) AS v(s, sa);
INSERT INTO public.ninos_voluntario_salon_dia (servicio_id, turno_id, fecha, salon_id)
SELECT pg_temp.id('se', s), pg_temp.id('tu', 1), pg_temp.d(), pg_temp.id('sa', sa)
  FROM (VALUES (14, 1), (15, 2)) AS v(s, sa);

INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado, marcado_at)
SELECT pg_temp.id('se', s), pg_temp.id('tu', t), pg_temp.d(), est, esp,
       (pg_temp.d() + hora) AT TIME ZONE 'America/Caracas'
  FROM (VALUES (11, 1, 'presente', true, time '08:35'), (13, 1, 'presente', false, time '08:50'),
               (14, 1, 'presente', true, time '08:41'), (15, 1, 'presente', true, time '08:44'),
               (16, 1, 'justificado', true, time '07:50'), (17, 2, 'presente', false, time '10:40'))
       AS v(s, t, est, esp, hora);

INSERT INTO public.ninos_checkins (nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, salida_at) -- noqa: insert-into
SELECT pg_temp.id('us', n), pg_temp.id('sa', sa), pg_temp.id('tu', t), pg_temp.id('ca', 1), pg_temp.d() + dias,
       gen_random_uuid(), (5100 + n)::text, CASE WHEN fuera THEN now() END
  FROM (VALUES (31, 1, 1, 0, false), (32, 1, 1, 0, false), (33, 1, 1, 0, true),
               (34, 1, 2, 0, false), (35, 2, 1, 0, false), (36, 1, 1, -7, false)) AS v(n, sa, t, dias, fuera);

DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 3) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 1), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text);

GRANT INSERT, SELECT, UPDATE ON t_vp_failures, t_vp_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.assert_denied(text, text), pg_temp.run(text, text),
  pg_temp.as_persona(int), pg_temp.id(text, int), pg_temp.ctx(text), pg_temp.d(), pg_temp.pl(int),
  pg_temp.salones(int), pg_temp.hora(int), pg_temp.q(text)
  TO authenticated, anon;

-- ── a. grants ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: PUBLIC / anon / authenticated execute',
  $q$SELECT has_function_privilege('public', f, 'EXECUTE')::text || '/'
            || has_function_privilege('anon', f, 'EXECUTE')::text || '/'
            || has_function_privilege('authenticated', f, 'EXECUTE')::text
       FROM (SELECT 'public.ninos_voluntarios_planilla(uuid, date)'::regprocedure AS f) x$q$,
  'false/false/true');
SELECT pg_temp.assert_eq('a: SECURITY DEFINER, search_path empty',
  $q$SELECT p.prosecdef::text || ':' || array_to_string(p.proconfig, ',')
       FROM pg_proc p WHERE p.oid = 'public.ninos_voluntarios_planilla(uuid, date)'::regprocedure$q$,
  'true:search_path=""');

-- ── b. authority ─────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_denied('b: anon cannot call the planilla', 'SELECT ' || pg_temp.pl(1));
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('b: a user without Niños rights is refused', 'SELECT ' || pg_temp.pl(1), '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('b: a Líder who cannot mark is refused', 'SELECT ' || pg_temp.pl(1), '42501', 'sin_autoridad');

-- ── c. existing keys unchanged ───────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: top-level keys = the previous ones + salones',
  format($q$SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(%s) k$q$, pg_temp.pl(1)),
  'areas,dia_semana,editable,fecha,fechas,hoy,salones,tipo,turno,turno_id,voluntarios');
SELECT pg_temp.assert_eq('c: volunteer keys = the previous ones + marcado_at',
  format($q$SELECT string_agg(DISTINCT k, ',' ORDER BY k)
              FROM jsonb_array_elements((%s) -> 'voluntarios') v, jsonb_object_keys(v) k$q$, pg_temp.pl(1)),
  'apellido,area,area_id,equipo,equipo_id,esperado,estado,marcado_at,nombre,rol,servicio_id,sin_turno');
SELECT pg_temp.assert_eq('c: turno, fecha, editable, tipo and areas as before',
  format($q$SELECT (p ->> 'turno') || '/' || (p ->> 'fecha') || '/' || (p ->> 'editable') || '/' || (p ->> 'tipo') || '/'
                   || (SELECT string_agg(a ->> 'nombre', ',') FROM jsonb_array_elements(p -> 'areas') a)
              FROM (SELECT %s AS p) x$q$, pg_temp.pl(1)),
  'ZZ Vp Domingo 9/' || pg_temp.d()::text || '/true/semanal/ZZ Vp W');
SELECT pg_temp.assert_eq('c: the roster, esperado and estado as before',
  format($q$SELECT string_agg((v ->> 'apellido') || ':' || (v ->> 'esperado') || ':' || coalesce(v ->> 'estado', '-'),
                              ',' ORDER BY v ->> 'apellido')
              FROM jsonb_array_elements((%s) -> 'voluntarios') v$q$, pg_temp.pl(1)),
  'U3:false:-,V11:true:presente,V12:true:-,V13:false:presente,V14:true:presente,V15:true:presente,V16:true:justificado,V17:true:-');

-- ── d. marcado_at ────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d: the hour of each mark; JSON null while unmarked',
  $q$SELECT concat_ws(',', pg_temp.q(pg_temp.hora(11)), pg_temp.q(pg_temp.hora(16)), pg_temp.q(pg_temp.hora(12)), pg_temp.q(pg_temp.hora(17)))$q$,
  '08:35,07:50,null,null');

-- ── e. salones ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e: active salones of the campus in order; adentro, rule, llegaron (habitual, Solo hoy, not expected)',
  pg_temp.salones(1),
  'ZZ Vp Sala A:2:6:2:3,ZZ Vp Sala B:1:null:0:1');
SELECT pg_temp.assert_eq('e: on T2 only T2 children and marks count',
  pg_temp.salones(2),
  'ZZ Vp Sala A:1:6:2:1,ZZ Vp Sala B:0:null:0:0');

SELECT pg_temp.run('d: mark 12 as Llegó', format(
  'SELECT public.ninos_voluntarios_marcar(%L::uuid, %L::date, ARRAY[%L::uuid], %L, false)',
  pg_temp.id('tu', 1), pg_temp.d(), pg_temp.id('se', 12), 'presente'));
SELECT pg_temp.assert_eq('d: after marking, the mark has its hour',
  $q$SELECT (pg_temp.q(pg_temp.hora(12)) ~ '^\d\d:\d\d$')::text$q$, 'true');
SELECT pg_temp.assert_eq('e: the new mark counts in its salón', pg_temp.salones(1),
  'ZZ Vp Sala A:2:6:2:4,ZZ Vp Sala B:1:null:0:1');

RESET ROLE;
SELECT coalesce(string_agg(case_name, ' ## '), 'ALL OK') AS result FROM t_vp_failures;

ROLLBACK;
