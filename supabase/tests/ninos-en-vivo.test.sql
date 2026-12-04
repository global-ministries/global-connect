-- T5c (odd/tasks/ninos-checkin-pco.md, S11, S9.1, S9.2, S7) — «En vivo», the
-- live panel of a campus during a service (20261203160000_ninos_en_vivo.sql).
--
-- Covers:
--   a. Grants: PUBLIC and anon cannot run ninos_en_vivo; authenticated can;
--      SECURITY DEFINER, search_path '', STABLE. anon gets permission denied.
--   b. Authority and arguments: the area coordinator of the campus reads it;
--      a user without Niños rights, an Anfitrión of the campus and the
--      coordinator of another campus are sin_autoridad (with the HINT); a
--      turno of another campus and a NULL fecha are refused.
--   c. Counts: per active salón adentro, capacidad, cupo, abierto, esperados
--      (pending pre-checks of the turno not checked in, by the salón the desk
--      would use), volunteers who arrived (effective salón, presente) and the
--      rule; totales; the last arrivals and pickups; forced entries with who
--      forced; moves; custody alerts only for children inside with an active
--      restriction and without the restricted person; another turno, a past
--      date and the other campus are apart.
--   d. The read writes nothing.
--
-- Run inside BEGIN…ROLLBACK. The last statement is a SELECT of the failing
-- cases ('ALL OK' when none).
--
-- Identities (usuario n = auth n): 1 COORD (dream_team.coordinate on W,
-- campus 1), 2 NADIE, 3 ANFITRIÓN (servicio in W/Anfitriones), 4 COORD2
-- (coordinate on W2, campus 2), 9 the parent who sent the pre-checks.
-- Tree: R → W (area) → Anfitriones, Maternal. R2 → W2 (campus 2).
-- Salones campus 1 (equipo W): S1 'Sala A' 0–35 months, capacidad 2, cupo
-- visitantes 1, 6 niños por voluntario, mínimo 2; S2 'Sala B' 36–59 months,
-- closed; S3 inactive. Campus 2: S4.
-- Turnos: T1, T2 campus 1 today at this minute (pre-check window open);
-- T3 campus 2. F = today (Caracas).
-- Children on T1 / F: 21 in S1 (forced by 1), 22 in S1 (active custody), 23
-- out of S1 (custody too: not listed, out), 24 moved S1 → S2; pre-checks: 25
-- (12 months → S1), 26 (48 months → S2), 21 pending but inside (not
-- counted), 28 cancelado. 29 in S1 on T2. 30 in S4 on T3.
-- Volunteers on T1 / F: 11 h S1 presente; 12 h S1 unmarked; 13 h S2, day
-- row S1, presente; 14 h S2 presente.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ev_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_ev_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ev_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.assert_raises(p_case text, p_sql text, p_sqlstate text, p_message text DEFAULT NULL,
                                                 p_hint text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_hint text;
BEGIN
  EXECUTE p_sql;
  PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ', got none');
EXCEPTION
  WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
    IF SQLSTATE <> p_sqlstate OR (p_message IS NOT NULL AND SQLERRM <> p_message)
       OR (p_hint IS NOT NULL AND v_hint IS DISTINCT FROM p_hint) THEN
      PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ' ' || coalesce(p_message, '')
        || coalesce(' / ' || p_hint, '') || ', got ' || SQLSTATE || ' ' || SQLERRM || coalesce(' / ' || v_hint, ''));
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

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('c5c00000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN '5c01' WHEN 'us' THEN '5c02' WHEN 'se' THEN '5c03' WHEN 'eq' THEN '5c04'
                       WHEN 'ro' THEN '5c05' WHEN 'sa' THEN '5c06' WHEN 'tu' THEN '5c07' WHEN 'ca' THEN '5c08'
                       WHEN 'ci' THEN '5c09' WHEN 'vi' THEN '5c0a' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_ev_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.f() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('f')::date;
$$;

-- "SELECT public.ninos_en_vivo(campus c, T t, fecha)" (fecha default F).
CREATE OR REPLACE FUNCTION pg_temp.vivo(p_campus int, p_turno int, p_fecha date DEFAULT NULL, p_nula boolean DEFAULT false)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT format('SELECT public.ninos_en_vivo(%L::uuid, %L::uuid, %L::date)',
                pg_temp.id('ca', p_campus), pg_temp.id('tu', p_turno),
                CASE WHEN p_nula THEN NULL ELSE coalesce(p_fecha, pg_temp.f()) END);
$$;

-- The apellidos of a list of the answer, in its order.
CREATE OR REPLACE FUNCTION pg_temp.lista(p_lista text, p_campus int DEFAULT 1, p_turno int DEFAULT 1) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT format($q$SELECT coalesce(string_agg(x ->> 'apellido', ',' ORDER BY o), '')
                     FROM jsonb_array_elements((%s) -> %L) WITH ORDINALITY AS t(x, o)$q$,
                pg_temp.vivo(p_campus, p_turno), p_lista);
$$;

-- Each salón as "nombre:adentro:capacidad:cupo:abierto:esperados:llegaron:por voluntario:mínimo".
CREATE OR REPLACE FUNCTION pg_temp.salones(p_campus int, p_turno int, p_fecha date DEFAULT NULL) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT format($q$SELECT string_agg(concat_ws(':', s ->> 'nombre', s ->> 'adentro', s ->> 'capacidad',
                                               coalesce(s ->> 'cupo_visitantes', '-'), s ->> 'abierto', s ->> 'esperados',
                                               s ->> 'voluntarios_llegaron', coalesce(s ->> 'ninos_por_voluntario', '-'),
                                               s ->> 'min_voluntarios'), ',' ORDER BY o)
                     FROM jsonb_array_elements((%s) -> 'salones') WITH ORDINALITY AS t(s, o)$q$,
                pg_temp.vivo(p_campus, p_turno, p_fecha));
$$;

-- Everything the read must leave as it was.
CREATE OR REPLACE FUNCTION pg_temp.escrituras() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT (SELECT count(*) FROM public.ninos_checkins) || '/' || (SELECT count(*) FROM public.ninos_checkin_movimientos) || '/'
         || (SELECT count(*) FROM public.ninos_prechecks WHERE estado = 'pendiente') || '/'
         || (SELECT count(*) FROM public.dream_team_asistencias) || '/'
         || (SELECT count(*) FROM public.ninos_voluntarios_rosters);
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_ev_ctx (k, v) VALUES
  ('f', (now() AT TIME ZONE 'America/Caracas')::date::text),
  ('ahora', date_trunc('minute', now() AT TIME ZONE 'America/Caracas')::time::text);

INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ Ev Campus 1', 'ZZEV1'),
  (pg_temp.id('ca', 2), 'ZZ Ev Campus 2', 'ZZEV2');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'ev-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM unnest(ARRAY[1, 2, 3, 4, 9]) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Ev', 'U' || n, 'ev-' || n || '@example.test', 'Soltero', 'Femenino'
  FROM unnest(ARRAY[1, 2, 3, 4, 9]) AS n;
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZ Ev Vol', 'V' || n, 'Soltero', 'Femenino' FROM generate_series(11, 14) AS n;
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', n), 'ZZ Ev Niño', 'N' || n, 'No especificado', 'Otro',
       (pg_temp.f() - CASE WHEN n = 26 THEN interval '48 months 3 days' ELSE interval '12 months 3 days' END)::date
  FROM generate_series(21, 30) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'ninos', NULL, 'ZZ Ev R', true),
  (pg_temp.id('eq', 2), 'ninos', pg_temp.id('eq', 1), 'ZZ Ev W', true),
  (pg_temp.id('eq', 3), 'ninos', pg_temp.id('eq', 2), 'Anfitriones', true),
  (pg_temp.id('eq', 5), 'ninos', pg_temp.id('eq', 2), 'Maternal', true),
  (pg_temp.id('eq', 7), 'ninos', NULL, 'ZZ Ev R2', true),
  (pg_temp.id('eq', 8), 'ninos', pg_temp.id('eq', 7), 'ZZ Ev W2', true);
INSERT INTO public.dream_team_roles (id, equipo_id, label, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 3), 'Anfitrión', true),
  (pg_temp.id('ro', 3), pg_temp.id('eq', 5), 'Voluntario', true);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, edad_min_meses, edad_max_meses, orden, activo) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'waumba', 'ZZ Ev Sala A', 2, 0, 35, 1, true),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'waumba', 'ZZ Ev Sala B', 20, 36, 59, 2, true),
  (pg_temp.id('sa', 3), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'waumba', 'ZZ Ev Sala Inactiva', 20, 0, 35, 3, false),
  (pg_temp.id('sa', 4), pg_temp.id('ca', 2), pg_temp.id('eq', 8), 'waumba', 'ZZ Ev S4', 20, 0, 35, 1, true);
UPDATE public.ninos_salones SET ninos_por_voluntario = 6, min_voluntarios = 2, cupo_visitantes = 1 WHERE id = pg_temp.id('sa', 1);
UPDATE public.ninos_salones SET ninos_por_voluntario = NULL, min_voluntarios = 0, cupo_visitantes = 0, abierto = false
 WHERE id = pg_temp.id('sa', 2);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo) VALUES
  (pg_temp.id('tu', 1), pg_temp.id('ca', 1), 'ZZ Ev T1', extract(dow FROM pg_temp.f())::smallint, pg_temp.ctx('ahora')::time, 901, true, 'semanal'),
  (pg_temp.id('tu', 2), pg_temp.id('ca', 1), 'ZZ Ev T2', extract(dow FROM pg_temp.f())::smallint,
   pg_temp.ctx('ahora')::time + interval '30 minutes', 902, true, 'semanal'),
  (pg_temp.id('tu', 3), pg_temp.id('ca', 2), 'ZZ Ev T3', extract(dow FROM pg_temp.f())::smallint, pg_temp.ctx('ahora')::time, 903, true, 'semanal');

INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM unnest(ARRAY[3, 11, 12, 13, 14]) AS n;

INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', n), pg_temp.id('us', n), pg_temp.id('eq', CASE WHEN n = 3 THEN 3 ELSE 5 END),
       pg_temp.id('ro', CASE WHEN n = 3 THEN 1 ELSE 3 END), 'activo'::public.dream_team_estado,
       timestamptz '2020-01-01 12:00+00', 'admin_asignacion'
  FROM unnest(ARRAY[3, 11, 12, 13, 14]) AS n;
INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', n), pg_temp.id('tu', 1), 'semanal', NULL FROM generate_series(11, 14) AS n;
INSERT INTO public.ninos_voluntario_salon (servicio_id, salon_id)
SELECT pg_temp.id('se', s), pg_temp.id('sa', sa) FROM (VALUES (11, 1), (12, 1), (13, 2), (14, 2)) AS v(s, sa);
INSERT INTO public.ninos_voluntario_salon_dia (servicio_id, turno_id, fecha, salon_id)
VALUES (pg_temp.id('se', 13), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('sa', 1));
INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado, marcado_at)
SELECT pg_temp.id('se', s), pg_temp.id('tu', 1), pg_temp.f(), 'presente', true, now() - interval '30 minutes'
  FROM unnest(ARRAY[11, 13, 14]) AS s;

DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM unnest(ARRAY[1, 2, 3, 4, 9]) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 1), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 4), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 8)::text);

INSERT INTO public.ninos_fichas (usuario_id) SELECT pg_temp.id('us', n) FROM generate_series(21, 30) AS n;

INSERT INTO public.ninos_checkins (id, nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_at,
                                   salida_at, forzado_por) VALUES
  (pg_temp.id('ci', 21), pg_temp.id('us', 21), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 21), '2121', now() - interval '30 minutes', NULL, pg_temp.id('us', 1)),
  (pg_temp.id('ci', 22), pg_temp.id('us', 22), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 22), '2222', now() - interval '20 minutes', NULL, NULL),
  (pg_temp.id('ci', 23), pg_temp.id('us', 23), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 23), '2323', now() - interval '40 minutes', now() - interval '5 minutes', NULL),
  (pg_temp.id('ci', 24), pg_temp.id('us', 24), pg_temp.id('sa', 2), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 24), '2424', now() - interval '10 minutes', NULL, NULL),
  (pg_temp.id('ci', 29), pg_temp.id('us', 29), pg_temp.id('sa', 1), pg_temp.id('tu', 2), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 29), '2929', now() - interval '2 minutes', NULL, NULL),
  (pg_temp.id('ci', 30), pg_temp.id('us', 30), pg_temp.id('sa', 4), pg_temp.id('tu', 3), pg_temp.id('ca', 2), pg_temp.f(),
   pg_temp.id('vi', 30), '3030', now() - interval '2 minutes', NULL, NULL);
INSERT INTO public.ninos_checkin_movimientos (checkin_id, salon_origen_id, salon_destino_id, movido_por, movido_at) -- noqa: insert-into
VALUES (pg_temp.id('ci', 24), pg_temp.id('sa', 1), pg_temp.id('sa', 2), pg_temp.id('us', 1), now() - interval '8 minutes');

-- After the check-ins, so 21's pending pre-check stays pending (inside, not counted).
INSERT INTO public.ninos_prechecks (nino_id, turno_id, fecha, solicitado_por, estado)
SELECT pg_temp.id('us', n), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('us', 9),
       CASE WHEN n = 28 THEN 'cancelado' ELSE 'pendiente' END
  FROM unnest(ARRAY[21, 25, 26, 28]) AS n;

INSERT INTO public.ninos_custodia_restricciones (nino_id, persona_nombre, respaldo, activa) VALUES
  (pg_temp.id('us', 22), 'ZZ Persona Restringida', 'ZZ Orden 1', true),
  (pg_temp.id('us', 23), 'ZZ Otra Persona', 'ZZ Orden 2', true),
  (pg_temp.id('us', 21), 'ZZ Ya No', 'ZZ Orden 3', false);

GRANT INSERT, SELECT, UPDATE ON t_ev_failures, t_ev_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text, text), pg_temp.assert_denied(text, text),
  pg_temp.as_persona(int), pg_temp.id(text, int), pg_temp.ctx(text), pg_temp.f(),
  pg_temp.vivo(int, int, date, boolean), pg_temp.lista(text, int, int), pg_temp.salones(int, int, date), pg_temp.escrituras()
  TO authenticated, anon;

-- ── a. grants ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: PUBLIC / anon / authenticated execute',
  $q$SELECT has_function_privilege('public', f, 'EXECUTE')::text || '/' || has_function_privilege('anon', f, 'EXECUTE')::text
            || '/' || has_function_privilege('authenticated', f, 'EXECUTE')::text
       FROM (SELECT 'public.ninos_en_vivo(uuid, uuid, date)' AS f) x$q$,
  'false/false/true');
SELECT pg_temp.assert_eq('a: SECURITY DEFINER, search_path empty, STABLE',
  $q$SELECT p.prosecdef::text || ':' || array_to_string(p.proconfig, ',') || ':' || p.provolatile::text
       FROM pg_proc p WHERE p.oid = 'public.ninos_en_vivo(uuid, uuid, date)'::regprocedure$q$,
  'true:search_path="":s');

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_denied('a: anon cannot call ninos_en_vivo', pg_temp.vivo(1, 1));
RESET ROLE;

INSERT INTO t_ev_ctx (k, v) VALUES ('escrituras', pg_temp.escrituras());

-- ── b. authority and arguments ───────────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('b: a user without Niños rights is refused', pg_temp.vivo(1, 1), '42501', 'sin_autoridad',
  'Solo coordinación o dirección de Niños de este campus ve el check-in en vivo.');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('b: an Anfitrión of the campus is refused', pg_temp.vivo(1, 1), '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('b: the coordinator of another campus is refused', pg_temp.vivo(1, 1), '42501', 'sin_autoridad');
SELECT pg_temp.assert_eq('b: … and reads their own campus', pg_temp.salones(2, 3), 'ZZ Ev S4:1:20:0:true:0:0:-:0');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('b: the coordinator cannot read the other campus', pg_temp.vivo(2, 3), '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('b: a turno of another campus', pg_temp.vivo(1, 3), '22023', 'turno_invalido',
  'El horario no es de este campus.');
SELECT pg_temp.assert_raises('b: a NULL fecha', pg_temp.vivo(1, 1, NULL, true), '22023', 'fecha_invalida',
  'Indica la fecha del servicio.');

-- ── c. counts ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c: active salones in order with adentro, rule, esperados and volunteers who arrived',
  pg_temp.salones(1, 1),
  'ZZ Ev Sala A:2:2:1:true:1:2:6:2,ZZ Ev Sala B:1:20:0:false:1:1:-:0');
SELECT pg_temp.assert_eq('c: totales adentro / salieron / esperados',
  format($q$SELECT r -> 'totales' ->> 'adentro' || '/' || (r -> 'totales' ->> 'salieron') || '/' || (r -> 'totales' ->> 'esperados')
              FROM (SELECT (%s) AS r) x$q$, pg_temp.vivo(1, 1)),
  '3/1/2');
SELECT pg_temp.assert_eq('c: the last arrivals, newest first, only this service', pg_temp.lista('llegadas'), 'N24,N22,N21,N23');
SELECT pg_temp.assert_eq('c: the pickups', pg_temp.lista('retiros'), 'N23');
SELECT pg_temp.assert_eq('c: forced entries with salón and who forced',
  format($q$SELECT string_agg(concat_ws(':', x ->> 'apellido', x ->> 'salon', x ->> 'forzado_por'), ',')
              FROM jsonb_array_elements((%s) -> 'forzados') x$q$, pg_temp.vivo(1, 1)),
  'N21:ZZ Ev Sala A:ZZ Ev U1');
SELECT pg_temp.assert_eq('c: the moves',
  format($q$SELECT string_agg(concat_ws(':', x ->> 'apellido', x ->> 'desde', x ->> 'hacia'), ',')
              FROM jsonb_array_elements((%s) -> 'movimientos') x$q$, pg_temp.vivo(1, 1)),
  'N24:ZZ Ev Sala A:ZZ Ev Sala B');
SELECT pg_temp.assert_eq('c: custody only for children inside with an active restriction', pg_temp.lista('custodia'), 'N22');
SELECT pg_temp.assert_eq('c: a custody alert carries the child and the salón, never the restricted person',
  format($q$SELECT string_agg(k, ',' ORDER BY k) || '|' || ((%s)::text LIKE '%%Restringida%%')::text
              FROM jsonb_object_keys((%s) -> 'custodia' -> 0) k$q$, pg_temp.vivo(1, 1), pg_temp.vivo(1, 1)),
  'apellido,nino_id,nombre,salon|false');
SELECT pg_temp.assert_eq('c: another turno of the day has its own children and no T1 pre-checks',
  pg_temp.salones(1, 2), 'ZZ Ev Sala A:1:2:1:true:0:0:6:2,ZZ Ev Sala B:0:20:0:false:0:0:-:0');
SELECT pg_temp.assert_eq('c: a past date has nothing inside and no esperados',
  pg_temp.salones(1, 1, pg_temp.f() - 7), 'ZZ Ev Sala A:0:2:1:true:0:0:6:2,ZZ Ev Sala B:0:20:0:false:0:0:-:0');

-- ── d. the read writes nothing ───────────────────────────────────────

RESET ROLE;
SELECT pg_temp.assert_eq('d: no check-in, move, pre-check, mark or roster was written',
  'SELECT pg_temp.escrituras()', pg_temp.ctx('escrituras'));

SELECT coalesce(string_agg(case_name, ' ## '), 'ALL OK') AS result FROM t_ev_failures;

ROLLBACK;
