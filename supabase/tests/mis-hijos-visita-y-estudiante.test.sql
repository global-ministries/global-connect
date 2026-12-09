-- T4 (odd/tasks/mis-hijos-unificado.md, S4, S5, S7) — the active visit with
-- the pickup code, the teen's group and «Tu hijo está en este salón»
-- (20261208240000_mis_hijos_visita_y_estudiante.sql).
--
-- Covers:
--   a. mis_hijos_visita_activa(), mis_hijos_estudiante(uuid) and
--      ninos_mis_hijos_en_salon(uuid, date) are SECURITY DEFINER with an empty
--      search_path, one signature each, EXECUTE for authenticated only (not
--      anon, not PUBLIC); the helper mis_hijos_de(uuid) is internal. The
--      visit returns exactly (nino_id, nombre, salon, entrada_at, estado,
--      codigo): no allergies, ficha or custody data.
--   b. mis_hijos_visita_activa: the padre and the tutor get the code, salón,
--      entrada and estado of today's active visit; nothing for a visit that
--      ended (salida) or one of another day; abuelo gets nothing; a padre
--      matching an active custody restriction gets nothing for that child
--      (still his other child); another adult gets nothing; a minor and a
--      session without a person are refused. After the pickup the code is gone.
--   c. ninos_mis_hijos_en_salon: only the caller's own children inside that
--      salón on that date (default today), never an unrelated child of the
--      same salón; custody-filtered; refused for a minor.
--   d. mis_hijos_estudiante: the parent of a teen (through his own 'hijo'
--      row) gets each active group with its name, sub-área, schedule (The
--      Living Room: own day and hour; Transit: the weekly turnos of the
--      ámbito), current leaders' names only, and the teen's own last 12
--      marks; exactly those keys (no notes, no 1 a 1, no other member, no
--      phone). Someone else's teen, an abuelo, a tutor of another child, a
--      custody-restricted padre, a minor and NULL → 42501. A linked child
--      outside Estudiantes gets no groups.
--   e. anon cannot run any of the three.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated (or anon) with request.jwt.claim.sub set to the fixture
-- auth id; fixture ids are computed by pg_temp helpers before the role
-- switch; state changes run as the connection role.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Mv"):
--   1 PADRE: padre of K1, K2, K3; parent of teen E1 through his own 'hijo' row.
--   2 TUTOR: tutor of K1.
--   3 ABUELO: abuelo of K1 and E1.
--   4 PADRE-R «ZZ Mv Rafael Pérez»: padre of K1, K4 and E1; active custody
--     restrictions of K1 and E1 name him.
--   5 OTRO: an adult with no linked children.
--   6 MENOR: 16 years old, linked as padre of K1.
--   7 LÍDER of G1 (The Living Room) and G2 (Transit), current periods.
--   8 ANTIGUO: a closed leader period of G1.
-- Children (no account): K1-K4 21-24, K6 26 (unrelated), teens E1 30,
-- E2 31 (nobody's), M 32 (another member of G1).
-- Niños (campus C1, turno T1): F = today (Caracas), D0 = F - 1.
--   K1 S1 F 7301 inside · K2 S1 F 7302 picked up · K3 S1 D0 7303 inside ·
--   K4 S2 F 7304 inside · K6 S1 F 7306 inside.
-- Estudiantes: G1 «ZZ Mv TLR» (Grupos de Chicos of The Living Room, Friday
-- 19:00): E1, M; 14 weekly meetings F-7 … F-98, E1 presente on odd weeks,
-- ausente on even ones, M always presente. G2 «ZZ Mv Transit» (Grupos de
-- Chicas of Transit, year 1; the ámbito meets in turno T2 «ZZ Mv Sábado 10»):
-- E1, E2; one meeting F-3 with E1 presente.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_mv_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_mv_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_mv_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('cd590000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'cd01' WHEN 'us' THEN 'cd02' WHEN 'eq' THEN 'cd03' WHEN 'ro' THEN 'cd04'
                       WHEN 'sa' THEN 'cd05' WHEN 'tu' THEN 'cd06' WHEN 'ca' THEN 'cd07' WHEN 'ci' THEN 'cd08'
                       WHEN 'vi' THEN 'cd09' WHEN 're' THEN 'cd0a' WHEN 'se' THEN 'cd0b' WHEN 'gr' THEN 'cd0c'
                       WHEN 'rn' THEN 'cd0d' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- A signed-in session with no usuarios row behind it.
CREATE OR REPLACE FUNCTION pg_temp.sin_persona() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', 99)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_mv_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.f() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('f')::date;
$$;

-- Child usuario id → its fixture name.
CREATE OR REPLACE FUNCTION pg_temp.nom(p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p WHEN pg_temp.id('us', 21) THEN 'K1' WHEN pg_temp.id('us', 22) THEN 'K2' WHEN pg_temp.id('us', 23) THEN 'K3'
                WHEN pg_temp.id('us', 24) THEN 'K4' WHEN pg_temp.id('us', 26) THEN 'K6' ELSE '?' END;
$$;

-- mis_hijos_visita_activa as 'child:nombre:salón:estado:código,…' or '-'.
-- plpgsql so the suite loads before the migration.
CREATE OR REPLACE FUNCTION pg_temp.visita() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(pg_temp.nom(v.nino_id) || ':' || v.nombre || ':' || v.salon || ':' || v.estado || ':' || v.codigo,
                                     ',' ORDER BY v.codigo), '-')
            FROM public.mis_hijos_visita_activa() v);
END;
$$;

-- ninos_mis_hijos_en_salon of salón n as 'K1,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.en_salon(p_salon int, p_fecha date DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(pg_temp.nom(x.nino_id), ',' ORDER BY pg_temp.nom(x.nino_id)), '-')
            FROM public.ninos_mis_hijos_en_salon(pg_temp.id('sa', p_salon), p_fecha) x);
END;
$$;

-- mis_hijos_estudiante of usuario n.
CREATE OR REPLACE FUNCTION pg_temp.est(p_n int) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.mis_hijos_estudiante(pg_temp.id('us', p_n));
END;
$$;

-- One group of the teen view by name.
CREATE OR REPLACE FUNCTION pg_temp.grupo(p_n int, p_nombre text) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT g FROM jsonb_array_elements(pg_temp.est(p_n) -> 'grupos') g WHERE g ->> 'nombre' = p_nombre);
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_mv_ctx (k, v) VALUES
  ('f', (now() AT TIME ZONE 'America/Caracas')::date::text),
  ('k1 entrada', (date_trunc('second', now()) - interval '30 minutes')::text);

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Mv Campus 1', 'ZZMV1');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'mv-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 8) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'mv-' || x.n || '@example.test', 'Soltero', 'Otro',
       x.nac
  FROM (VALUES (1, 'ZZ Mv', 'U1', DATE '1985-03-01'), (2, 'ZZ Mv', 'U2', DATE '1980-07-01'),
               (3, 'ZZ Mv', 'U3', DATE '1950-01-15'), (4, 'ZZ Mv Rafael', 'Pérez', DATE '1979-11-30'),
               (5, 'ZZ Mv', 'U5', DATE '1990-02-02'), (6, 'ZZ Mv', 'U6', (pg_temp.f() - interval '16 years')::date),
               (7, 'ZZ Mv', 'U7', DATE '1995-05-05'), (8, 'ZZ Mv', 'U8', DATE '1993-03-03')) AS x(n, nombre, apellido, nac);
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', x.n), x.nombre, x.apellido, 'No especificado', 'Otro', x.nac
  FROM (VALUES (21, 'K1', 'ZZ Mv K1', DATE '2019-05-01'), (22, 'K2', 'ZZ Mv K2', DATE '2019-05-02'),
               (23, 'K3', 'ZZ Mv K3', DATE '2019-05-03'), (24, 'K4', 'ZZ Mv K4', DATE '2019-05-04'),
               (26, 'K6', 'ZZ Mv K6', DATE '2019-05-06'),
               (30, 'E1', 'ZZ Mv E1', (pg_temp.f() - interval '15 years')::date),
               (31, 'E2', 'ZZ Mv E2', (pg_temp.f() - interval '15 years')::date),
               (32, 'ZZ Mv Miembro', 'Otro', (pg_temp.f() - interval '15 years')::date)) AS x(n, nombre, apellido, nac);

INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion)
SELECT pg_temp.id('us', v.a), pg_temp.id('us', v.b), v.t::public.enum_tipo_relacion
  FROM (VALUES (21, 1, 'padre'), (22, 1, 'padre'), (23, 1, 'padre'), (1, 30, 'hijo'),
               (21, 2, 'tutor'),
               (21, 3, 'abuelo'), (30, 3, 'abuelo'),
               (21, 4, 'padre'), (24, 4, 'padre'), (30, 4, 'padre'),
               (21, 6, 'padre')) AS v(a, b, t);

INSERT INTO public.ninos_custodia_restricciones (id, nino_id, persona_nombre, respaldo, activa) VALUES
  (pg_temp.id('re', 1), pg_temp.id('us', 21), 'zz mv  RAFAEL perez', 'ZZ Orden 1', true),
  (pg_temp.id('re', 2), pg_temp.id('us', 30), 'ZZ Mv Rafael Pérez', 'ZZ Orden 2', true);

-- Niños.
INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (20, 0, 'ninos', 'ZZ Mv Niños'),
               (1, 0, 'experiencia', 'ZZ Mv Experiencia'), (2, 1, 'estudiantes', 'ZZ Mv Estudiantes'),
               (3, 2, 'estudiantes', 'ZZ Mv Transit'), (4, 2, 'the_living_room', 'ZZ Mv The Living Room'),
               (6, 3, 'estudiantes', 'Grupos de Chicas'), (7, 4, 'the_living_room', 'Grupos de Chicos')) AS v(n, p, experiencia, label);
INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 20), 'upstreet', 'ZZ Mv S1', 20, 1, 1, -100),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 20), 'upstreet', 'ZZ Mv S2', 20, 1, 1, -99);
INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo) VALUES
  (pg_temp.id('tu', 1), pg_temp.id('ca', 1), 'ZZ Mv Niños', extract(dow FROM pg_temp.f())::smallint, '09:00', 901, true, 'semanal'),
  (pg_temp.id('tu', 2), pg_temp.id('ca', 1), 'ZZ Mv Sábado 10', 6, '10:00', 902, true, 'semanal');
INSERT INTO public.ninos_fichas (usuario_id, grado)
SELECT pg_temp.id('us', n), 1 FROM unnest(ARRAY[21, 22, 23, 24, 26]) AS n;
INSERT INTO public.ninos_checkins (id, nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_at, -- noqa: insert-into
                                   salida_at, retirado_por_nombre)
SELECT pg_temp.id('ci', v.n), pg_temp.id('us', v.n), pg_temp.id('sa', v.s), pg_temp.id('tu', 1), pg_temp.id('ca', 1),
       pg_temp.f() - v.dias, pg_temp.id('vi', v.n), v.codigo, v.entrada, v.salida, CASE WHEN v.salida IS NOT NULL THEN 'ZZ Mv U1' END
  FROM (VALUES (21, 1, 0, '7301', pg_temp.ctx('k1 entrada')::timestamptz, NULL::timestamptz),
               (22, 1, 0, '7302', now() - interval '40 minutes', now() - interval '5 minutes'),
               (23, 1, 1, '7303', now() - interval '1 day', NULL),
               (24, 2, 0, '7304', now() - interval '20 minutes', NULL),
               (26, 1, 0, '7306', now() - interval '10 minutes', NULL)) AS v(n, s, dias, codigo, entrada, salida);

-- Estudiantes.
INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 7), 'lider', 'lider', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 6), 'lider', 'lider', true);
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual) VALUES
  (pg_temp.id('se', 1), pg_temp.id('us', 7), pg_temp.id('eq', 7), pg_temp.id('ro', 1), 'activo', timestamptz '2020-01-01 12:00+00', 'admin_asignacion'),
  (pg_temp.id('se', 2), pg_temp.id('us', 7), pg_temp.id('eq', 6), pg_temp.id('ro', 2), 'activo', timestamptz '2020-01-01 12:00+00', 'admin_asignacion'),
  (pg_temp.id('se', 3), pg_temp.id('us', 8), pg_temp.id('eq', 7), pg_temp.id('ro', 1), 'activo', timestamptz '2020-01-01 12:00+00', 'admin_asignacion');
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id) VALUES (pg_temp.id('eq', 3), pg_temp.id('tu', 2));
INSERT INTO public.estudiantes_escala (campus_id, numero, etiqueta, ambito_id)
VALUES (pg_temp.id('ca', 1), 1, '1º', pg_temp.id('eq', 3));
INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio, dia_semana, hora) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 7), 'ZZ Mv TLR', NULL, 5, '19:00'),
  (pg_temp.id('gr', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'ZZ Mv Transit', 1, NULL, NULL);
INSERT INTO public.estudiantes_grupo_lideres (grupo_id, servicio_id, desde, hasta, cerrado_por) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('se', 3), timestamptz '2025-01-01 12:00+00', timestamptz '2025-06-01 12:00+00', pg_temp.id('us', 1)),
  (pg_temp.id('gr', 1), pg_temp.id('se', 1), timestamptz '2026-01-01 12:00+00', NULL, NULL),
  (pg_temp.id('gr', 2), pg_temp.id('se', 2), timestamptz '2026-01-01 12:00+00', NULL, NULL);
INSERT INTO public.estudiantes_grupo_miembros (grupo_id, persona_id, estado, desde) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 30), 'miembro', DATE '2026-01-04'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 32), 'miembro', DATE '2026-01-04'),
  (pg_temp.id('gr', 2), pg_temp.id('us', 30), 'miembro', DATE '2026-01-04'),
  (pg_temp.id('gr', 2), pg_temp.id('us', 31), 'miembro', DATE '2026-01-04');
INSERT INTO public.estudiantes_reuniones (id, grupo_id, fecha, turno_id)
SELECT pg_temp.id('rn', k), pg_temp.id('gr', 1), pg_temp.f() - 7 * k, NULL FROM generate_series(1, 14) AS k
UNION ALL
SELECT pg_temp.id('rn', 50), pg_temp.id('gr', 2), pg_temp.f() - 3, pg_temp.id('tu', 2);
INSERT INTO public.estudiantes_asistencias (reunion_id, persona_id, estado)
SELECT pg_temp.id('rn', k), pg_temp.id('us', 30), CASE WHEN k % 2 = 1 THEN 'presente' ELSE 'ausente' END
  FROM generate_series(1, 14) AS k
UNION ALL
SELECT pg_temp.id('rn', k), pg_temp.id('us', 32), 'presente' FROM generate_series(1, 14) AS k
UNION ALL
SELECT pg_temp.id('rn', 50), pg_temp.id('us', 30), 'presente';

GRANT INSERT, SELECT ON t_mv_failures, t_mv_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.sin_persona(),
  pg_temp.ctx(text), pg_temp.f(), pg_temp.nom(uuid), pg_temp.visita(), pg_temp.en_salon(int, date), pg_temp.est(int),
  pg_temp.grupo(int, text)
  TO authenticated, anon;

-- ── a. grants and shape ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: the three RPCs are definer, empty search_path, authenticated only',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f), '-')
       FROM unnest(ARRAY['public.mis_hijos_visita_activa()', 'public.mis_hijos_estudiante(uuid)',
                         'public.ninos_mis_hijos_en_salon(uuid, date)']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: the helper mis_hijos_de is internal, definer, empty search_path',
  $q$SELECT has_function_privilege('authenticated', f, 'EXECUTE')::text || '/' || has_function_privilege('anon', f, 'EXECUTE')::text
            || '/' || coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = f::regprocedure), false)::text
            || '/' || (SELECT p.prosecdef::text || ':' || array_to_string(p.proconfig, ',') FROM pg_proc p WHERE p.oid = f::regprocedure)
       FROM (SELECT 'public.mis_hijos_de(uuid)' AS f) x$q$,
  'false/false/false/true:search_path=""');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT coalesce(string_agg(x.proname || ':' || x.n, ',' ORDER BY x.proname), '-')
       FROM (SELECT p.proname, count(*) AS n FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('mis_hijos_de', 'mis_hijos_visita_activa', 'mis_hijos_estudiante', 'ninos_mis_hijos_en_salon')
              GROUP BY p.proname) x$q$,
  'mis_hijos_de:1,mis_hijos_estudiante:1,mis_hijos_visita_activa:1,ninos_mis_hijos_en_salon:1');
SELECT pg_temp.assert_eq('a: the visit returns only the child, salón, entrada, estado and code',
  $q$SELECT pg_get_function_result('public.mis_hijos_visita_activa()'::regprocedure)$q$,
  'TABLE(nino_id uuid, nombre text, salon text, entrada_at timestamp with time zone, estado text, codigo text)');
SELECT pg_temp.assert_eq('a: en_salon returns only child ids',
  $q$SELECT pg_get_function_result('public.ninos_mis_hijos_en_salon(uuid, date)'::regprocedure)$q$,
  'TABLE(nino_id uuid)');

SET LOCAL ROLE authenticated;

-- ── b. the active visit and its code (S5) ────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the padre gets K1''s active visit with the code; not K2 (picked up) nor K3 (another day)',
  'SELECT pg_temp.visita()', 'K1:K1:ZZ Mv S1:en_salon:7301');
SELECT pg_temp.assert_eq('b: … with the entrada of the check-in',
  $q$SELECT (v.entrada_at = pg_temp.ctx('k1 entrada')::timestamptz)::text FROM public.mis_hijos_visita_activa() v$q$, 'true');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: the tutor gets K1''s active visit with the code', 'SELECT pg_temp.visita()', 'K1:K1:ZZ Mv S1:en_salon:7301');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: the abuelo gets nothing', 'SELECT pg_temp.visita()', '-');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('b: the custody-restricted padre gets nothing of K1, only his other child K4',
  'SELECT pg_temp.visita()', 'K4:K4:ZZ Mv S2:en_salon:7304');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('b: another adult gets nothing', 'SELECT pg_temp.visita()', '-');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('b: a minor is refused', 'SELECT pg_temp.visita()', '42501', 'sin_autoridad');
SELECT pg_temp.sin_persona();
SELECT pg_temp.assert_raises('b: a session without a person is refused', 'SELECT pg_temp.visita()', '42501', 'sin_autoridad');

-- ── c. «Tu hijo está en este salón» (S7) ─────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: the padre''s own child in S1 today, not the unrelated K6 nor K2 (picked up)',
  $q$SELECT pg_temp.en_salon(1, pg_temp.f())$q$, 'K1');
SELECT pg_temp.assert_eq('c: the date defaults to today', 'SELECT pg_temp.en_salon(1)', 'K1');
SELECT pg_temp.assert_eq('c: another date gives that day''s child', $q$SELECT pg_temp.en_salon(1, pg_temp.f() - 1)$q$, 'K3');
SELECT pg_temp.assert_eq('c: S2 has none of his children', 'SELECT pg_temp.en_salon(2)', '-');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: the tutor sees K1 in S1', 'SELECT pg_temp.en_salon(1)', 'K1');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('c: the abuelo gets nothing', 'SELECT pg_temp.en_salon(1)', '-');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('c: the custody-restricted padre gets nothing of K1', 'SELECT pg_temp.en_salon(1)', '-');
SELECT pg_temp.assert_eq('c: … and sees K4 in S2', 'SELECT pg_temp.en_salon(2)', 'K4');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('c: another adult gets nothing', 'SELECT pg_temp.en_salon(1)', '-');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('c: a minor is refused', 'SELECT pg_temp.en_salon(1)', '42501', 'sin_autoridad');

-- After the pickup the visit is over: no code, no salón signal.
RESET ROLE;
UPDATE public.ninos_checkins SET salida_at = now(), retirado_por_nombre = 'ZZ Mv U2' WHERE id = pg_temp.id('ci', 21);
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: after the pickup the padre gets no code', 'SELECT pg_temp.visita()', '-');
SELECT pg_temp.assert_eq('c: … and no salón signal', 'SELECT pg_temp.en_salon(1)', '-');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: after the pickup the tutor gets no code', 'SELECT pg_temp.visita()', '-');

-- ── d. the teen's group (S4) ─────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: the parent gets each active group of the teen, with its sub-área',
  $q$SELECT string_agg((g ->> 'nombre') || ':' || (g ->> 'subarea'), ',' ORDER BY g ->> 'nombre')
       FROM jsonb_array_elements(pg_temp.est(30) -> 'grupos') g$q$,
  'ZZ Mv TLR:Grupos de Chicos,ZZ Mv Transit:Grupos de Chicas');
SELECT pg_temp.assert_eq('d: only those keys: no notes, no 1 a 1, no members',
  $q$SELECT (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(pg_temp.est(30)) k) || '|'
            || (SELECT string_agg(DISTINCT k, ',' ORDER BY k) FROM jsonb_array_elements(pg_temp.est(30) -> 'grupos') g, jsonb_object_keys(g) k)
            || '|' || (SELECT string_agg(DISTINCT k, ',' ORDER BY k)
                         FROM jsonb_array_elements(pg_temp.est(30) -> 'grupos') g, jsonb_array_elements(g -> 'lideres') l, jsonb_object_keys(l) k)
            || '|' || (SELECT string_agg(DISTINCT k, ',' ORDER BY k)
                         FROM jsonb_array_elements(pg_temp.est(30) -> 'grupos') g, jsonb_array_elements(g -> 'asistencia') a, jsonb_object_keys(a) k)
            || '|' || (SELECT string_agg(DISTINCT k, ',' ORDER BY k)
                         FROM jsonb_array_elements(pg_temp.est(30) -> 'grupos') g, jsonb_array_elements(g -> 'horario') h, jsonb_object_keys(h) k)$q$,
  'grupos|asistencia,horario,id,lideres,nombre,subarea|apellido,nombre|estado,fecha|dia_semana,hora,nombre');
SELECT pg_temp.assert_eq('d: no other member''s data in the view',
  $q$SELECT (pg_temp.est(30)::text LIKE '%Miembro%' OR pg_temp.est(30)::text LIKE '%' || pg_temp.id('us', 32)::text || '%')::text$q$,
  'false');
SELECT pg_temp.assert_eq('d: The Living Room: its own day and hour',
  $q$SELECT string_agg(coalesce(h ->> 'nombre', '-') || '/' || (h ->> 'dia_semana') || '/' || (h ->> 'hora'), ',')
       FROM jsonb_array_elements(pg_temp.grupo(30, 'ZZ Mv TLR') -> 'horario') h$q$,
  '-/5/19:00:00');
SELECT pg_temp.assert_eq('d: Transit: the weekly turnos of its ámbito only',
  $q$SELECT string_agg(coalesce(h ->> 'nombre', '-') || '/' || (h ->> 'dia_semana') || '/' || (h ->> 'hora'), ',')
       FROM jsonb_array_elements(pg_temp.grupo(30, 'ZZ Mv Transit') -> 'horario') h$q$,
  'ZZ Mv Sábado 10/6/10:00:00');
SELECT pg_temp.assert_eq('d: the current leaders'' names only (not the closed period)',
  $q$SELECT (SELECT string_agg((l ->> 'nombre') || ' ' || (l ->> 'apellido'), ',')
               FROM jsonb_array_elements(pg_temp.grupo(30, 'ZZ Mv TLR') -> 'lideres') l) || '|'
            || (SELECT string_agg((l ->> 'nombre') || ' ' || (l ->> 'apellido'), ',')
                  FROM jsonb_array_elements(pg_temp.grupo(30, 'ZZ Mv Transit') -> 'lideres') l)$q$,
  'ZZ Mv U7|ZZ Mv U7');
SELECT pg_temp.assert_eq('d: the teen''s own last 12 marks, newest first',
  $q$SELECT count(*)::text || '|' || string_agg((a.x ->> 'fecha') || ':' || (a.x ->> 'estado'), ',' ORDER BY a.n)
       FROM jsonb_array_elements(pg_temp.grupo(30, 'ZZ Mv TLR') -> 'asistencia') WITH ORDINALITY a(x, n)$q$,
  '12|' || (SELECT string_agg((pg_temp.f() - 7 * k)::text || ':' || CASE WHEN k % 2 = 1 THEN 'presente' ELSE 'ausente' END, ',' ORDER BY k)
                FROM generate_series(1, 12) AS k));
SELECT pg_temp.assert_eq('d: … and in Transit',
  $q$SELECT string_agg((a ->> 'fecha') || ':' || (a ->> 'estado'), ',')
       FROM jsonb_array_elements(pg_temp.grupo(30, 'ZZ Mv Transit') -> 'asistencia') a$q$,
  (pg_temp.f() - 3)::text || ':presente');
SELECT pg_temp.assert_eq('d: a linked child outside Estudiantes has no groups', 'SELECT pg_temp.est(21)::text', '{"grupos": []}');
SELECT pg_temp.assert_raises('d: someone else''s teen is refused', 'SELECT pg_temp.est(31)', '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('d: another member of the group is refused', 'SELECT pg_temp.est(32)', '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('d: NULL is refused', 'SELECT public.mis_hijos_estudiante(NULL)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('d: a tutor of another child is refused', 'SELECT pg_temp.est(30)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('d: the abuelo is refused', 'SELECT pg_temp.est(30)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('d: the custody-restricted padre is refused', 'SELECT pg_temp.est(30)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('d: another adult is refused', 'SELECT pg_temp.est(30)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('d: a minor is refused', 'SELECT pg_temp.est(21)', '42501', 'sin_autoridad');

RESET ROLE;

-- ── e. anon ──────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_raises('e: anon cannot run mis_hijos_visita_activa', 'SELECT * FROM public.mis_hijos_visita_activa()', '42501');
SELECT pg_temp.assert_raises('e: anon cannot run mis_hijos_estudiante',
  $q$SELECT public.mis_hijos_estudiante(pg_temp.id('us', 30))$q$, '42501');
SELECT pg_temp.assert_raises('e: anon cannot run ninos_mis_hijos_en_salon',
  $q$SELECT * FROM public.ninos_mis_hijos_en_salon(pg_temp.id('sa', 1), NULL)$q$, '42501');
RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_mv_failures);
END;
$$;
