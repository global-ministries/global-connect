-- T1 (odd/tasks/ninos-estudiantes-rol.md, S1-S4) — Niños on the home screen:
-- the caller's own service today and counts per role
-- (20261208270000_ninos_inicio.sql).
--
-- Covers:
--   a. Grants and shape: ninos_mi_servicio_hoy() and ninos_inicio_resumen(uuid,
--      uuid) run for authenticated only (not anon, not PUBLIC), SECURITY
--      DEFINER, search_path '', STABLE; anon gets permission denied; the
--      columns of ninos_mi_servicio_hoy are exactly the service ones.
--   b. ninos_mi_servicio_hoy (S1): a volunteer sees their turno today with the
--      salón of the day (day row over the habitual one), not a turno of another
--      day; another volunteer sees their own (one turno at the «mesa»), never
--      the first one's; a person with no service, the coordinator and a líder
--      not called today get nothing.
--   c. Salones (S2): the líder of the area gets the exact keys and, per salón
--      and turno of today, niños dentro, con alertas, pre-check llegando and
--      voluntarios esperados / presentes, equal to what ninos_lista_salon,
--      ninos_salon_estado and ninos_salon_voluntarios give them; p_turno
--      narrows to one turno. The líder restricted from K1 and K6 gets them
--      left out of every count, still equal to the source RPCs.
--   d. Operator (S3): the anfitrión gets the desk's pre-checks count per turno
--      today, equal to ninos_prechecks_pendientes (outside the window 0).
--   e. Coordinator (S3): En vivo totals equal to ninos_en_vivo, voluntarios
--      faltantes per turno and turnos sin cubrir in the next 7 days.
--   f. Custody: the coordinator restricted from K1 and K6 gets them out of the
--      En vivo totals (ninos_en_vivo keeps them) and the pre-check counts.
--   g. Privacy (S4): every key of the full payload is a count, an id, a
--      salón / turno name or an hour (exact key set); no child or parent
--      name, allergy or custody text appears in it.
--   h. No Niños role (a plain volunteer, a person with nothing): '{}'.
--   i. The reads write nothing (no roster freeze, no mark, no check-in).
--   j. The voluntarios faltantes match the planilla's rule on its own salones
--      (read last: ninos_voluntarios_planilla is VOLATILE).
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state checks run as the connection role.
--
-- Identities (usuario n = auth n for 1-8, all fictitious "ZZ In"):
--   1 COORD (coordinate on W) · 2 ANFI (W/Anfitriones) · 3 LÍDER (W/Líderes)
--   · 4 VOL (W/Producción) · 5 VOL2 (W/Producción) · 6 NADIE · 7 LÍDER-R
--   «Luis Díaz» (W/Líderes) · 8 COORD-R «Carla Ruiz» (coordinate on W).
--   No account: 9 and 12 parents; 10 VOL3 and 11 VOL4 (W/Producción).
-- Campus C1: R → W (area) → Anfitriones, Líderes, Producción. Salones
-- (UpStreet): S1 grade 1, min_voluntarios 2; S2 grade 2, 1 niño per volunteer.
-- Turnos: T1 today at this minute (pre-check window open), T2 today three hours
-- later (window closed), T3 tomorrow's weekday, T4 the day after's. F = today.
-- Volunteers: VOL T1 + T3, habitual S1, day row T1 / F → S2; VOL2 T1 + T2,
-- habitual S1, day row T2 / F → mesa, presente on T1; VOL3 T1, habitual S1;
-- VOL4 no turno, habitual S1, presente on T1 (not called).
-- Children on T1 / F: K1 in S1 (allergy), K2 in S1, K3 picked up from S1,
-- K4 in S2 (no photos). Pre-checks pending on T1: K1 (inside: not counted),
-- K5 by 9, K6 by 12 (grade 1 → S1). K1 and K6: active restrictions naming 7
-- and 8.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_in_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_in_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_in_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('1a1c0000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a101' WHEN 'us' THEN 'a102' WHEN 'eq' THEN 'a103' WHEN 'ro' THEN 'a104'
                       WHEN 'sa' THEN 'a105' WHEN 'tu' THEN 'a106' WHEN 'ca' THEN 'a107' WHEN 'ci' THEN 'a108'
                       WHEN 'vi' THEN 'a109' WHEN 'se' THEN 'a10a' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_in_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.f() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('f')::date;
$$;

-- The keys of an object, byte order: 'a,b' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(k, ',' ORDER BY k COLLATE "C"), '-') FROM jsonb_object_keys(p) k;
$$;

-- The keys of every object of an array, together.
CREATE OR REPLACE FUNCTION pg_temp.claves_filas(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(x.k, ',' ORDER BY x.k COLLATE "C"), '-')
    FROM (SELECT DISTINCT jsonb_object_keys(e) AS k FROM jsonb_array_elements(coalesce(p, '[]'::jsonb)) e) x;
$$;

-- Every key at any depth.
CREATE OR REPLACE FUNCTION pg_temp.todas_claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(x.k, ',' ORDER BY x.k COLLATE "C"), '-')
    FROM (SELECT DISTINCT jsonb_object_keys(o) AS k
            FROM jsonb_path_query(p, 'lax $.** ? (@.type() == "object")') o) x;
$$;

-- The new functions are called from plpgsql so the suite loads (and fails
-- case by case) before the migration exists.

-- ninos_inicio_resumen on campus C1, turno n (NULL = all).
CREATE OR REPLACE FUNCTION pg_temp.res(p_turno int DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.ninos_inicio_resumen(pg_temp.id('ca', 1), CASE WHEN p_turno IS NOT NULL THEN pg_temp.id('tu', p_turno) END);
END;
$$;

-- ninos_mi_servicio_hoy: 'turno@hora:salón (or mesa):rol,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.mis() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v text;
BEGIN
  SELECT coalesce(string_agg(m.turno || '@' || m.hora::text || ':' || coalesce(m.salon, 'mesa') || ':' || coalesce(m.rol, '-'),
                             ',' ORDER BY m.turno), '-')
    INTO v FROM public.ninos_mi_servicio_hoy() m;
  RETURN v;
END;
$$;

-- The salones of the summary: 'salón:turno:dentro/alertas/llegando/esperados/presentes,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.salones(p_turno int DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v text;
BEGIN
  SELECT coalesce(string_agg(concat_ws(':', s ->> 'salon', s ->> 'turno',
                                       concat_ws('/', s ->> 'ninos_dentro', s ->> 'con_alertas', s ->> 'precheck_llegando',
                                                 s ->> 'voluntarios_esperados', s ->> 'voluntarios_presentes')),
                             ',' ORDER BY s ->> 'turno', s ->> 'salon'), '-')
    INTO v FROM jsonb_array_elements(pg_temp.res(p_turno) -> 'salones') s;
  RETURN v;
END;
$$;

-- The counts of salón n on T1 in the summary: 'dentro/alertas/llegando/esperados/presentes'.
CREATE OR REPLACE FUNCTION pg_temp.mio(p_salon int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v text;
BEGIN
  SELECT concat_ws('/', s ->> 'ninos_dentro', s ->> 'con_alertas', s ->> 'precheck_llegando',
                   s ->> 'voluntarios_esperados', s ->> 'voluntarios_presentes')
    INTO v FROM jsonb_array_elements(pg_temp.res(1) -> 'salones') s
   WHERE (s ->> 'salon_id')::uuid = pg_temp.id('sa', p_salon) AND (s ->> 'turno_id')::uuid = pg_temp.id('tu', 1);
  RETURN v;
END;
$$;

-- The same counts from the salón's own RPCs (T1, F), for the caller.
CREATE OR REPLACE FUNCTION pg_temp.fuente(p_salon int) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws('/',
    (SELECT count(*) FROM public.ninos_lista_salon(pg_temp.id('sa', p_salon), pg_temp.f(), pg_temp.id('tu', 1))),
    (SELECT count(*) FROM public.ninos_lista_salon(pg_temp.id('sa', p_salon), pg_temp.f(), pg_temp.id('tu', 1)) l
      WHERE coalesce(l.alergias, '') <> '' OR coalesce(l.necesidades_especiales, '') <> '' OR l.cambio_panal IS TRUE
         OR l.puede_comer IS FALSE OR l.autoriza_imagen IS FALSE),
    jsonb_array_length(public.ninos_salon_estado(pg_temp.id('sa', p_salon), pg_temp.id('tu', 1), pg_temp.f()) -> 'esperados'),
    (SELECT count(*) FROM jsonb_array_elements(y.v -> 'voluntarios') x WHERE (x ->> 'esperado')::boolean),
    (SELECT count(*) FROM jsonb_array_elements(y.v -> 'voluntarios') x WHERE x ->> 'estado' = 'presente'))
  FROM (SELECT public.ninos_salon_voluntarios(pg_temp.id('sa', p_salon), pg_temp.id('tu', 1), pg_temp.f()) AS v) y;
$$;

-- The operator's pre-checks: 'turno:pendientes,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.prechecks(p_turno int DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v text;
BEGIN
  SELECT coalesce(string_agg(concat_ws(':', p ->> 'turno', p ->> 'pendientes'), ',' ORDER BY p ->> 'turno'), '-')
    INTO v FROM jsonb_array_elements(pg_temp.res(p_turno) -> 'operador' -> 'prechecks') p;
  RETURN v;
END;
$$;

-- The coordinator's block: 'turno:adentro/salieron/esperados/faltantes,…|turnos sin cubrir'.
CREATE OR REPLACE FUNCTION pg_temp.coordinador(p_turno int DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := pg_temp.res(p_turno);
  v text;
BEGIN
  SELECT coalesce(string_agg(concat_ws(':', e ->> 'turno',
                                       concat_ws('/', e ->> 'adentro', e ->> 'salieron', e ->> 'esperados',
                                                 e ->> 'voluntarios_faltantes')), ',' ORDER BY e ->> 'turno'), '-')
    INTO v FROM jsonb_array_elements(r -> 'coordinador' -> 'en_vivo') e;
  RETURN v || '|' || coalesce(r -> 'coordinador' ->> 'turnos_sin_cubrir', '-');
END;
$$;

-- ninos_en_vivo totals on C1 / T1 / F: 'adentro/salieron/esperados'.
CREATE OR REPLACE FUNCTION pg_temp.vivo_fuente() RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws('/', v -> 'totales' ->> 'adentro', v -> 'totales' ->> 'salieron', v -> 'totales' ->> 'esperados')
    FROM (SELECT public.ninos_en_vivo(pg_temp.id('ca', 1), pg_temp.id('tu', 1), pg_temp.f()) AS v) x;
$$;

-- Entries of the desk's «Llegando» on T1 / F.
CREATE OR REPLACE FUNCTION pg_temp.llegando_fuente() RETURNS text LANGUAGE sql AS $$
  SELECT jsonb_array_length(public.ninos_prechecks_pendientes(pg_temp.id('tu', 1), pg_temp.f()))::text;
$$;

-- The planilla's «Faltan voluntarios» summed over its salones (T1 / F; the
-- rule of faltanVoluntarios in lib/platform/ninos/voluntarios-salones.ts).
CREATE OR REPLACE FUNCTION pg_temp.faltantes_planilla() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(sum(CASE WHEN x.por > 0 OR x.minimo > 0
                           THEN greatest(0, greatest(x.minimo, CASE WHEN x.por > 0 THEN ceil(x.adentro::numeric / x.por)::int ELSE 0 END)
                                            - x.llegaron)
                           ELSE 0 END), 0)::text
    FROM (SELECT (s ->> 'ninos_adentro')::int AS adentro, (s ->> 'ninos_por_voluntario')::int AS por,
                 (s ->> 'min_voluntarios')::int AS minimo, (s ->> 'voluntarios_llegaron')::int AS llegaron
            FROM jsonb_array_elements(public.ninos_voluntarios_planilla(pg_temp.id('tu', 1), pg_temp.f()) -> 'salones') s) x;
$$;

-- Everything the reads must leave as it was.
CREATE OR REPLACE FUNCTION pg_temp.escrituras() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT (SELECT count(*) FROM public.ninos_voluntarios_rosters) || '/'
         || (SELECT count(*) FROM public.ninos_voluntarios_roster_servicios) || '/'
         || (SELECT count(*) FROM public.dream_team_asistencias) || '/'
         || (SELECT count(*) FROM public.ninos_checkins) || '/'
         || (SELECT count(*) FROM public.ninos_prechecks WHERE estado = 'pendiente');
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_in_ctx (k, v) VALUES
  ('f', (now() AT TIME ZONE 'America/Caracas')::date::text),
  ('ahora', date_trunc('minute', now() AT TIME ZONE 'America/Caracas')::time::text),
  ('ahora2', (date_trunc('minute', now() AT TIME ZONE 'America/Caracas')::time + interval '3 hours')::time::text);

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ In Campus 1', 'ZZIN1');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'in-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 8) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'in-' || x.n || '@example.test', 'Soltero', 'Otro'
  FROM (VALUES (1, 'ZZ In', 'Coord'), (2, 'ZZ In', 'Anfi'), (3, 'ZZ In', 'Lider'), (4, 'ZZ In', 'Vol'),
               (5, 'ZZ In', 'Vol Dos'), (6, 'ZZ In', 'Nadie'), (7, 'ZZ In Luis', 'Díaz'), (8, 'ZZ In Carla', 'Ruiz')) AS x(n, nombre, apellido);
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', x.n), 'ZZ In', x.apellido, 'Soltero', 'Otro'
  FROM (VALUES (9, 'Padre'), (10, 'Vol Tres'), (11, 'Vol Cuatro'), (12, 'Padre Dos')) AS x(n, apellido);
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', 20 + n), 'ZZ In K' || n, 'ZZ In Hijo', 'No especificado', 'Otro', DATE '2019-05-01'
  FROM generate_series(1, 6) AS n;

INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM unnest(ARRAY[2, 3, 4, 5, 7, 10, 11]) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'ninos', NULL, 'ZZ In R', true),
  (pg_temp.id('eq', 2), 'ninos', pg_temp.id('eq', 1), 'ZZ In W', true),
  (pg_temp.id('eq', 3), 'ninos', pg_temp.id('eq', 2), 'Anfitriones', true),
  (pg_temp.id('eq', 4), 'ninos', pg_temp.id('eq', 2), 'Líderes', true),
  (pg_temp.id('eq', 5), 'ninos', pg_temp.id('eq', 2), 'Producción', true);
INSERT INTO public.dream_team_roles (id, equipo_id, label, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 3), 'Anfitrión', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 4), 'Líder', true),
  (pg_temp.id('ro', 3), pg_temp.id('eq', 5), 'Voluntario', true);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden,
                                  min_voluntarios, ninos_por_voluntario) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'upstreet', 'ZZ In S1', 20, 1, 1, -100, 2, NULL),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'upstreet', 'ZZ In S2', 20, 2, 2, -99, 0, 1);
INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo) VALUES
  (pg_temp.id('tu', 1), pg_temp.id('ca', 1), 'ZZ In T1', extract(dow FROM pg_temp.f())::smallint,
   pg_temp.ctx('ahora')::time, 901, true, 'semanal'),
  (pg_temp.id('tu', 2), pg_temp.id('ca', 1), 'ZZ In T2', extract(dow FROM pg_temp.f())::smallint,
   pg_temp.ctx('ahora2')::time, 902, true, 'semanal'),
  (pg_temp.id('tu', 3), pg_temp.id('ca', 1), 'ZZ In T3', extract(dow FROM pg_temp.f() + 1)::smallint,
   pg_temp.ctx('ahora')::time, 903, true, 'semanal'),
  (pg_temp.id('tu', 4), pg_temp.id('ca', 1), 'ZZ In T4', extract(dow FROM pg_temp.f() + 2)::smallint,
   pg_temp.ctx('ahora')::time, 904, true, 'semanal');

INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', x.n), pg_temp.id('us', x.n), pg_temp.id('eq', x.eq), pg_temp.id('ro', x.ro),
       'activo'::public.dream_team_estado, timestamptz '2020-01-01 12:00+00', 'admin_asignacion'
  FROM (VALUES (2, 3, 1), (3, 4, 2), (7, 4, 2), (4, 5, 3), (5, 5, 3), (10, 5, 3), (11, 5, 3)) AS x(n, eq, ro);
INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', x.s), pg_temp.id('tu', x.t), 'semanal', NULL
  FROM (VALUES (4, 1), (4, 3), (5, 1), (5, 2), (10, 1)) AS x(s, t);
INSERT INTO public.ninos_voluntario_salon (servicio_id, salon_id)
SELECT pg_temp.id('se', s), pg_temp.id('sa', 1) FROM unnest(ARRAY[4, 5, 10, 11]) AS s;
INSERT INTO public.ninos_voluntario_salon_dia (servicio_id, turno_id, fecha, salon_id) VALUES
  (pg_temp.id('se', 4), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('sa', 2)),
  (pg_temp.id('se', 5), pg_temp.id('tu', 2), pg_temp.f(), NULL);
INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado, marcado_at) VALUES
  (pg_temp.id('se', 5), pg_temp.id('tu', 1), pg_temp.f(), 'presente', true, now() - interval '30 minutes'),
  (pg_temp.id('se', 11), pg_temp.id('tu', 1), pg_temp.f(), 'presente', false, now() - interval '20 minutes');

-- After the servicios: only the grants written here.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 12) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 1), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 8), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text);

INSERT INTO public.ninos_fichas (usuario_id, grado, alergias, autoriza_imagen) VALUES
  (pg_temp.id('us', 21), 1, 'ZZ Maní', NULL),
  (pg_temp.id('us', 22), 1, NULL, NULL),
  (pg_temp.id('us', 23), 1, NULL, NULL),
  (pg_temp.id('us', 24), 2, NULL, false),
  (pg_temp.id('us', 25), 1, NULL, NULL),
  (pg_temp.id('us', 26), 1, NULL, NULL);

INSERT INTO public.ninos_checkins (id, nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_at, -- noqa: insert-into
                                   salida_at, retirado_por_nombre) VALUES
  (pg_temp.id('ci', 21), pg_temp.id('us', 21), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 21), '4101', now() - interval '30 minutes', NULL, NULL),
  (pg_temp.id('ci', 22), pg_temp.id('us', 22), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 22), '4102', now() - interval '25 minutes', NULL, NULL),
  (pg_temp.id('ci', 23), pg_temp.id('us', 23), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 23), '4103', now() - interval '40 minutes', now() - interval '5 minutes', 'ZZ In Padre'),
  (pg_temp.id('ci', 24), pg_temp.id('us', 24), pg_temp.id('sa', 2), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 24), '4104', now() - interval '10 minutes', NULL, NULL);
-- After the check-ins, so K1's pending pre-check stays pending (inside: not counted).
INSERT INTO public.ninos_prechecks (nino_id, turno_id, fecha, solicitado_por, estado) VALUES
  (pg_temp.id('us', 21), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('us', 9), 'pendiente'),
  (pg_temp.id('us', 25), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('us', 9), 'pendiente'),
  (pg_temp.id('us', 26), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('us', 12), 'pendiente');

INSERT INTO public.ninos_custodia_restricciones (nino_id, persona_nombre, respaldo, activa) VALUES
  (pg_temp.id('us', 21), 'ZZ In Luis Diaz', 'ZZ Orden 1', true),
  (pg_temp.id('us', 21), 'zz in  CARLA ruiz', 'ZZ Orden 2', true),
  (pg_temp.id('us', 26), 'ZZ IN LUIS DÍAZ', 'ZZ Orden 3', true),
  (pg_temp.id('us', 26), 'ZZ In Carla Ruiz', 'ZZ Orden 4', true);

GRANT INSERT, SELECT, UPDATE ON t_in_failures, t_in_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text), pg_temp.assert_denied(text, text),
  pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.ctx(text), pg_temp.f(), pg_temp.claves(jsonb),
  pg_temp.claves_filas(jsonb), pg_temp.todas_claves(jsonb), pg_temp.res(int), pg_temp.mis(), pg_temp.salones(int),
  pg_temp.mio(int), pg_temp.fuente(int), pg_temp.prechecks(int), pg_temp.coordinador(int), pg_temp.vivo_fuente(),
  pg_temp.llegando_fuente(), pg_temp.faltantes_planilla(), pg_temp.escrituras()
  TO authenticated, anon;

-- ── a. grants and shape ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: authenticated only, SECURITY DEFINER, empty search_path, STABLE',
  $q$SELECT string_agg(has_function_privilege('authenticated', f, 'EXECUTE')::text || '/'
                       || has_function_privilege('anon', f, 'EXECUTE')::text || '/'
                       || coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                     WHERE p.oid = f::regprocedure), false)::text || '/'
                       || (SELECT p.prosecdef::text || ':' || array_to_string(p.proconfig, ',') || ':' || p.provolatile::text
                             FROM pg_proc p WHERE p.oid = f::regprocedure), ',' ORDER BY f)
       FROM unnest(ARRAY['public.ninos_inicio_resumen(uuid, uuid)', 'public.ninos_mi_servicio_hoy()']) f$q$,
  'true/false/false/true:search_path="":s,true/false/false/true:search_path="":s');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT string_agg(p.proname || ':' || n, ',' ORDER BY p.proname)
       FROM (SELECT proname, count(*) AS n FROM pg_proc
              WHERE pronamespace = 'public'::regnamespace AND proname IN ('ninos_inicio_resumen', 'ninos_mi_servicio_hoy')
              GROUP BY proname) p$q$,
  'ninos_inicio_resumen:1,ninos_mi_servicio_hoy:1');
SELECT pg_temp.assert_eq('a: ninos_mi_servicio_hoy returns only the service columns',
  $q$SELECT pg_get_function_result('public.ninos_mi_servicio_hoy()'::regprocedure)$q$,
  'TABLE(turno_id uuid, turno text, hora time without time zone, salon_id uuid, salon text, rol text)');

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_denied('a: anon cannot call ninos_inicio_resumen', 'SELECT public.ninos_inicio_resumen()');
SELECT pg_temp.assert_denied('a: anon cannot call ninos_mi_servicio_hoy', 'SELECT * FROM public.ninos_mi_servicio_hoy()');
RESET ROLE;

INSERT INTO t_in_ctx (k, v) VALUES ('escrituras', pg_temp.escrituras());

SET LOCAL ROLE authenticated;

-- ── b. ninos_mi_servicio_hoy ─────────────────────────────────────────

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('b: the volunteer sees T1 today with the salón of the day (not T3, another day)',
  'SELECT pg_temp.mis()', 'ZZ In T1@' || pg_temp.ctx('ahora') || ':ZZ In S2:Voluntario');
SELECT pg_temp.assert_eq('b: … with the ids of T1 and S2',
  $q$SELECT string_agg((m.turno_id = pg_temp.id('tu', 1) AND m.salon_id = pg_temp.id('sa', 2))::text, ',')
       FROM public.ninos_mi_servicio_hoy() m$q$,
  'true');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('b: another volunteer sees only their own: S1 on T1, the mesa on T2',
  'SELECT pg_temp.mis()',
  'ZZ In T1@' || pg_temp.ctx('ahora') || ':ZZ In S1:Voluntario,ZZ In T2@' || pg_temp.ctx('ahora2') || ':mesa:Voluntario');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('b: a person with no service gets nothing', 'SELECT pg_temp.mis()', '-');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the coordinator (no servicio) gets nothing', 'SELECT pg_temp.mis()', '-');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: a líder not called on any turno gets nothing', 'SELECT pg_temp.mis()', '-');

-- ── c. salones (líder) ───────────────────────────────────────────────

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('c: the líder gets fecha and salones only', 'SELECT pg_temp.claves(pg_temp.res())', 'fecha,salones');
SELECT pg_temp.assert_eq('c: … the date of today', $q$SELECT pg_temp.res() ->> 'fecha'$q$, pg_temp.ctx('f'));
SELECT pg_temp.assert_eq('c: … each salón row has exactly these keys',
  $q$SELECT pg_temp.claves_filas(pg_temp.res() -> 'salones')$q$,
  'campus_id,con_alertas,hora,ninos_dentro,precheck_llegando,salon,salon_id,turno,turno_id,voluntarios_esperados,voluntarios_presentes');
SELECT pg_temp.assert_eq('c: … per salón and turno of today',
  'SELECT pg_temp.salones()',
  'ZZ In S1:ZZ In T1:2/1/2/2/2,ZZ In S2:ZZ In T1:1/1/0/1/0,ZZ In S1:ZZ In T2:0/0/0/0/0,ZZ In S2:ZZ In T2:0/0/0/0/0');
SELECT pg_temp.assert_eq('c: … p_turno narrows to T1', 'SELECT pg_temp.salones(1)',
  'ZZ In S1:ZZ In T1:2/1/2/2/2,ZZ In S2:ZZ In T1:1/1/0/1/0');
SELECT pg_temp.assert_eq('c: the source RPCs give the líder the same counts',
  $q$SELECT pg_temp.fuente(1) || '|' || pg_temp.fuente(2)$q$, '2/1/2/2/2|1/1/0/1/0');
SELECT pg_temp.assert_eq('c: … equal to the summary',
  $q$SELECT (pg_temp.mio(1) = pg_temp.fuente(1) AND pg_temp.mio(2) = pg_temp.fuente(2))::text$q$, 'true');

SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('c: the restricted líder gets K1 and K6 out of every count', 'SELECT pg_temp.salones(1)',
  'ZZ In S1:ZZ In T1:1/0/1/2/2,ZZ In S2:ZZ In T1:1/1/0/1/0');
SELECT pg_temp.assert_eq('c: … as the source RPCs give them',
  $q$SELECT pg_temp.fuente(1) || '|' || pg_temp.fuente(2)$q$, '1/0/1/2/2|1/1/0/1/0');
SELECT pg_temp.assert_eq('c: … equal to the summary',
  $q$SELECT (pg_temp.mio(1) = pg_temp.fuente(1) AND pg_temp.mio(2) = pg_temp.fuente(2))::text$q$, 'true');

-- ── d. operator ──────────────────────────────────────────────────────

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('d: the anfitrión gets fecha, operador and salones', 'SELECT pg_temp.claves(pg_temp.res())',
  'fecha,operador,salones');
SELECT pg_temp.assert_eq('d: … operador has only prechecks, rows with these keys',
  $q$SELECT pg_temp.claves(r -> 'operador') || '|' || pg_temp.claves_filas(r -> 'operador' -> 'prechecks')
       FROM (SELECT pg_temp.res() AS r) x$q$,
  'prechecks|campus_id,hora,pendientes,turno,turno_id');
SELECT pg_temp.assert_eq('d: … pre-checks pending per turno of today (T2 outside its window)', 'SELECT pg_temp.prechecks()',
  'ZZ In T1:2,ZZ In T2:0');
SELECT pg_temp.assert_eq('d: … equal to the desk''s «Llegando»',
  $q$SELECT pg_temp.prechecks(1) || '|' || pg_temp.llegando_fuente()$q$, 'ZZ In T1:2|2');
SELECT pg_temp.assert_eq('d: … and the salones as the líder''s', 'SELECT pg_temp.salones(1)',
  'ZZ In S1:ZZ In T1:2/1/2/2/2,ZZ In S2:ZZ In T1:1/1/0/1/0');

-- ── e. coordinator ───────────────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('e: the coordinator gets every block', 'SELECT pg_temp.claves(pg_temp.res())',
  'coordinador,fecha,operador,salones');
SELECT pg_temp.assert_eq('e: … coordinador keys and En vivo row keys',
  $q$SELECT pg_temp.claves(r -> 'coordinador') || '|' || pg_temp.claves_filas(r -> 'coordinador' -> 'en_vivo')
       FROM (SELECT pg_temp.res() AS r) x$q$,
  'en_vivo,turnos_sin_cubrir|adentro,campus_id,esperados,hora,salieron,turno,turno_id,voluntarios_faltantes');
SELECT pg_temp.assert_eq('e: … En vivo and faltantes per turno; T3, T4 and T2 uncovered next week (T1 covered)',
  'SELECT pg_temp.coordinador()', 'ZZ In T1:3/1/2/1,ZZ In T2:0/0/0/2|3');
SELECT pg_temp.assert_eq('e: … p_turno narrows En vivo, not the next week',
  'SELECT pg_temp.coordinador(1)', 'ZZ In T1:3/1/2/1|3');
SELECT pg_temp.assert_eq('e: … the En vivo totals equal ninos_en_vivo''s',
  'SELECT pg_temp.vivo_fuente()', '3/1/2');
SELECT pg_temp.assert_eq('e: … and the pre-checks the desk''s', 'SELECT pg_temp.prechecks(1)', 'ZZ In T1:2');

-- ── f. custody ───────────────────────────────────────────────────────

SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('f: the restricted coordinator gets K1 and K6 out of En vivo and pre-checks',
  $q$SELECT pg_temp.coordinador(1) || '|' || pg_temp.prechecks(1)$q$, 'ZZ In T1:2/1/1/1|3|ZZ In T1:1');
SELECT pg_temp.assert_eq('f: … where ninos_en_vivo keeps them in its totals', 'SELECT pg_temp.vivo_fuente()', '3/1/2');
SELECT pg_temp.assert_eq('f: … and the desk leaves K6''s parent out too', 'SELECT pg_temp.llegando_fuente()', '1');
SELECT pg_temp.assert_eq('f: … and the salones leave them out', 'SELECT pg_temp.salones(1)',
  'ZZ In S1:ZZ In T1:1/0/1/2/2,ZZ In S2:ZZ In T1:1/1/0/1/0');

-- ── g. privacy ───────────────────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('g: every key of the full payload',
  'SELECT pg_temp.todas_claves(pg_temp.res())',
  'adentro,campus_id,con_alertas,coordinador,en_vivo,esperados,fecha,hora,ninos_dentro,operador,pendientes,'
  || 'precheck_llegando,prechecks,salieron,salon,salon_id,salones,turno,turno_id,turnos_sin_cubrir,'
  || 'voluntarios_esperados,voluntarios_faltantes,voluntarios_presentes');
SELECT pg_temp.assert_eq('g: no child or parent name, allergy or custody text in the payload',
  $q$SELECT (pg_temp.res()::text ~ '(ZZ In K|ZZ In Hijo|Maní|Padre|Luis|Carla|Díaz|Ruiz|ZZ Orden)')::text$q$, 'false');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('g: … nor in the restricted coordinator''s',
  $q$SELECT (pg_temp.res()::text ~ '(ZZ In K|ZZ In Hijo|Maní|Padre|Luis|Carla|Díaz|Ruiz|ZZ Orden)')::text$q$, 'false');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('g: … nor in the líder''s',
  $q$SELECT (pg_temp.res()::text ~ '(ZZ In K|ZZ In Hijo|Maní|Padre|Luis|Carla|Díaz|Ruiz|ZZ Orden)')::text$q$, 'false');

-- ── h. no Niños role ─────────────────────────────────────────────────

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('h: a plain volunteer (no salón to see) gets an empty object',
  $q$SELECT pg_temp.res()::text || '|' || public.ninos_inicio_resumen()::text$q$, '{}|{}');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('h: a person with no role gets an empty object',
  $q$SELECT pg_temp.res()::text || '|' || public.ninos_inicio_resumen()::text$q$, '{}|{}');

RESET ROLE;

-- ── i. the reads write nothing ───────────────────────────────────────

SELECT pg_temp.assert_eq('i: no roster frozen, no mark, no check-in, no pre-check changed',
  'SELECT pg_temp.escrituras()', pg_temp.ctx('escrituras'));

-- ── j. faltantes as the planilla ─────────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('j: voluntarios faltantes on T1 equal the planilla''s rule on its salones',
  $q$SELECT pg_temp.faltantes_planilla() || '|' || (pg_temp.res(1) -> 'coordinador' -> 'en_vivo' -> 0 ->> 'voluntarios_faltantes')$q$,
  '1|1');
RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_in_failures);
END;
$$;
