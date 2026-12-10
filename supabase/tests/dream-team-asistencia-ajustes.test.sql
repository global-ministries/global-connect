-- L8 a, b, d (odd/tasks/dream-team-asistencia.md) — the adjustments before the
-- PR (20261208360000_dream_team_asistencia_ajustes.sql): the light access
-- fact, the extras' candidates and the uncovered-turnos count, with the
-- coverage summary moved onto the shared helpers.
--
-- Covers:
--   a. Shape: dream_team_asistencia_puede_pasar_alguna (boolean),
--      dream_team_asistencia_candidatos (table) and dream_team_cobertura_
--      urgentes (integer) run with the owner's rights, an empty search_path,
--      STABLE, one signature each, EXECUTE for authenticated only (no anon,
--      no PUBLIC); dream_team_cobertura_resumen keeps its shape; the two
--      coverage helpers are internal (no EXECUTE for authenticated, anon or
--      PUBLIC).
--   b. puede_pasar_alguna: true for the área director, a sub-área
--      coordinator, the root director, another área's coordinator, a designee
--      without capabilities, the org admin (NULL scope) and the director of an
--      área whose servers have no turno; false for a plain server (serve
--      grant), the Niños área director, nobody, the director of an inactive
--      área only, someone designated only on the Niños área, a revoked grant,
--      a metrics.read grant and no session. It equals
--      exists(dream_team_asistencia_marcables()) for every one of them except
--      the área without turnos (true here, no marcable: the documented
--      difference). An active sub-área under an inactive área (R3-001): a
--      grant and a designation on the inactive área both answer true, as
--      marcables (the sub-área is its own root there) and candidatos of the
--      sub-área (its server) do: dream_team_puede_pasar_asistencia walks the
--      ancestors active or not; candidatos of the inactive área itself is
--      empty.
--   c. candidatos: the active servers of the área's active subtree with name
--      and sub-área, by name (a retired servicio, the Niños and Estudiantes
--      servers left out); a sub-área coordinator and a designee get their
--      sub-área; the org admin and the root director the whole tree; a row
--      carries the servicio, person and sub-área ids; the Niños área is
--      empty; sin_autoridad (42501) for a coordinator above their sub-área, a
--      designee on a sibling, a plain server, a NULL and an unknown área and
--      no session.
--   d. cobertura_urgentes equals the summary's urgentes_turnos for the área
--      director (3), the sub-área coordinator (0), the root director (4) and
--      another área's coordinator (1); 0 where the summary is '{}' (a plain
--      server, the Niños director, no session). The summary's output is the
--      one 20261208350000 pinned (dream-team-cobertura.test.sql, same
--      fixtures): turnos_sin_cubrir, faltas_ultimo_turno and por_subarea for
--      each of them.
--   e. anon cannot execute any of the three.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- fixtures run as the connection role.
--
-- Known timing limit (as dream-team-cobertura.test.sql): the «Cubierto» turno
-- is today at 23:59:59 (Caracas); running the suite in that last second of the
-- day would make today's occurrence past.
--
-- Fixtures: those of dream-team-cobertura.test.sql (all «ZZ Aj»), plus:
-- 15 DIR-C (direct on C, an área under R with no server nor turno) ·
-- 16 DIR-X (direct on X, an inactive área under R) · 17 DES-A1 (designated on
-- A1, no grant) · 18 DES-N (designated on the Niños área) · 19 ORG
-- (dream_team.org.manage, NULL scope) · 20 REV (direct on A, revoked) ·
-- 21 V21 retired servicio in A1 · 22 MET (dream_team.metrics.read on A) ·
-- 23 DIR-Y (direct on Y, an inactive área under R with the active sub-área
-- Y1) · 24 DES-Y (designated on Y, no grant) · 25 V25 Y1 weekly TS.
-- Identities of the base (usuario n = auth n): 1 DIR-A (direct on A) ·
-- 2 COORD-A1 (coordinate on A1) · 3 DIR-R (direct on R) · 4 V4 plain server
-- (serve on A1), A1 weekly on TS and TW, on TF chosen for h7 and f4 ·
-- 5 V5 A1 quincenal on TS · 6 V6 A1 weekly TS, blocked on f2 · 7 V7 A1 weekly
-- TS and TW · 8 V8 A2 weekly TS · 9 V9 B weekly TS · 10 COORD-B (coordinate on
-- B) · 11 DIR-N (direct on the Niños área) · 12 nobody · 13 V13 Niños sala
-- weekly TS · 14 V14 Estudiantes «Grupos de Chicas» weekly TS.
-- Tree: R → A → A1, A2; R → B; R → C; R → X (inactive); R → Y (inactive) →
-- Y1; R → N (Niños, room in the campus) → N1; R → E (Estudiantes ámbito) →
-- E1 «Grupos de Chicas».

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_aj_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_aj_ctx (k text PRIMARY KEY, v date) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_aj_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('a7360000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a701' WHEN 'us' THEN 'a702' WHEN 'ca' THEN 'a703' WHEN 'eq' THEN 'a704'
                       WHEN 'ro' THEN 'a705' WHEN 'se' THEN 'a706' WHEN 'tu' THEN 'a707' WHEN 'sa' THEN 'a708' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v FROM t_aj_ctx WHERE k = p_k;
$$;

-- plpgsql helpers: their bodies are not resolved until called, so the RED run
-- (functions missing) still reaches the final DO block.

-- 'alguna/marcables': the light fact and whether the picker has a row.
CREATE OR REPLACE FUNCTION pg_temp.alguna() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.dream_team_asistencia_puede_pasar_alguna()::text || '/'
         || exists (SELECT 1 FROM public.dream_team_asistencia_marcables())::text;
END;
$$;

-- candidatos in the returned order as 'apellido@subarea,...'; '' when empty.
CREATE OR REPLACE FUNCTION pg_temp.cand(p_equipo uuid) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(c.apellido || '@' || replace(c.subarea, 'ZZ Aj ', ''), ',' ORDER BY c.o), '')
            FROM public.dream_team_asistencia_candidatos(p_equipo)
                 WITH ORDINALITY AS c(servicio_id, persona_id, nombre, apellido, subarea_id, subarea, o));
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.urg() RETURNS integer LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.dream_team_cobertura_urgentes();
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.cob() RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.dream_team_cobertura_resumen();
END;
$$;

-- turnos_sin_cubrir in the returned order as
-- 'area/subarea/turno/days ahead/esperados/minimo/faltan'; '' when empty.
CREATE OR REPLACE FUNCTION pg_temp.sin_cubrir() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(replace(x ->> 'area', 'ZZ Aj ', '') || '/' || replace(x ->> 'subarea', 'ZZ Aj ', '')
                                     || '/' || replace(x ->> 'turno', 'ZZ Aj ', '') || '/'
                                     || ((x ->> 'fecha')::date - pg_temp.d('hoy'))::text || '/' || (x ->> 'esperados')
                                     || '/' || (x ->> 'minimo') || '/' || (x ->> 'faltan'), ',' ORDER BY o), '')
            FROM jsonb_array_elements(public.dream_team_cobertura_resumen() -> 'turnos_sin_cubrir') WITH ORDINALITY AS t(x, o));
END;
$$;

-- faltas_ultimo_turno in the returned order as
-- 'area/turno/days back/ausentes/apellido@subarea;...'; '' when empty.
CREATE OR REPLACE FUNCTION pg_temp.faltas() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(replace(x ->> 'area', 'ZZ Aj ', '') || '/' || replace(x ->> 'turno', 'ZZ Aj ', '')
                                     || '/' || (pg_temp.d('hoy') - (x ->> 'fecha')::date)::text || '/' || (x ->> 'ausentes')
                                     || '/' || (SELECT string_agg((p ->> 'apellido') || '@' || replace(p ->> 'subarea', 'ZZ Aj ', ''),
                                                                  ';' ORDER BY po)
                                                  FROM jsonb_array_elements(x -> 'personas') WITH ORDINALITY AS q(p, po)),
                                     ',' ORDER BY o), '')
            FROM jsonb_array_elements(public.dream_team_cobertura_resumen() -> 'faltas_ultimo_turno') WITH ORDINALITY AS t(x, o));
END;
$$;

-- por_subarea in the returned order as 'area/subarea/turnos_sin_cubrir/faltas'; '' when empty.
CREATE OR REPLACE FUNCTION pg_temp.subareas() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(replace(x ->> 'area', 'ZZ Aj ', '') || '/' || replace(x ->> 'subarea', 'ZZ Aj ', '')
                                     || '/' || (x ->> 'turnos_sin_cubrir') || '/' || (x ->> 'faltas'), ',' ORDER BY o), '')
            FROM jsonb_array_elements(public.dream_team_cobertura_resumen() -> 'por_subarea') WITH ORDINALITY AS t(x, o));
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_aj_ctx (k, v) VALUES
  ('hoy', public.ninos_hoy()),
  ('f1', public.ninos_hoy() + 1),
  ('f2', public.ninos_hoy() + 2),
  ('f4', public.ninos_hoy() + 4),
  ('f7', public.ninos_hoy() + 7),
  ('h5', public.ninos_hoy() - 5),
  ('h7', public.ninos_hoy() - 7),
  ('h12', public.ninos_hoy() - 12),
  ('ancla', (public.ninos_hoy() - 5) - extract(dow FROM public.ninos_hoy() - 5)::int);

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'aj-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 25) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Aj',
       CASE WHEN n IN (1, 2, 3, 10, 11, 12, 15, 16, 17, 18, 19, 20, 22, 23, 24) THEN 'U' ELSE 'V' END || n,
       'aj-' || n || '@example.test', 'No especificado'::public.enum_estado_civil, 'Otro'::public.enum_genero
  FROM generate_series(1, 25) AS n;

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Aj Campus', 'ZZAJ1');
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM generate_series(1, 25) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', n), experiencia, CASE WHEN p > 0 THEN pg_temp.id('eq', p) END, label, activo
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Aj R', true), (2, 1, 'experiencia', 'ZZ Aj A', true),
               (3, 2, 'experiencia', 'ZZ Aj A1', true), (4, 2, 'experiencia', 'ZZ Aj A2', true),
               (5, 1, 'experiencia', 'ZZ Aj B', true), (6, 1, 'ninos', 'ZZ Aj Ninos', true),
               (7, 6, 'ninos', 'ZZ Aj Ninos Sala', true), (8, 1, 'estudiantes', 'ZZ Aj Transit', true),
               (9, 8, 'estudiantes', 'Grupos de Chicas', true), (10, 1, 'experiencia', 'ZZ Aj C', true),
               (11, 1, 'experiencia', 'ZZ Aj X', false), (12, 1, 'experiencia', 'ZZ Aj Y', false),
               (13, 12, 'experiencia', 'ZZ Aj Y1', true))
       AS v(n, p, experiencia, label, activo);

INSERT INTO public.dream_team_roles (id, equipo_id, label, activo)
SELECT pg_temp.id('ro', n), pg_temp.id('eq', e), 'voluntario', true
  FROM (VALUES (1, 3), (2, 4), (3, 5), (4, 7), (5, 9), (6, 13)) AS v(n, e);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden)
VALUES (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'waumba', 'ZZ Aj S1', 20, NULL, NULL, 1);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', n), pg_temp.id('ca', 1), nombre, dia, hora::time, 900 + n, true, tipo
  FROM (VALUES (1, 'ZZ Aj Semanal', extract(dow FROM pg_temp.d('f2'))::smallint, '09:00', 'semanal'),
               (2, 'ZZ Aj Cubierto', extract(dow FROM pg_temp.d('hoy'))::smallint, '23:59:59', 'semanal'),
               (3, 'ZZ Aj Fechas', 0::smallint, '00:00', 'fechas'),
               (4, 'ZZ Aj Vacio', extract(dow FROM pg_temp.d('f1'))::smallint, '10:00', 'semanal'))
       AS v(n, nombre, dia, hora, tipo);

-- Listings first (they prune assignments), with their minimums.
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id, min_servidores)
SELECT pg_temp.id('eq', e), pg_temp.id('tu', t), m
  FROM (VALUES (2, 1, 4), (2, 2, 1), (2, 3, 1), (2, 4, 0), (4, 1, 2), (5, 1, 2), (6, 1, 5), (8, 1, 5), (13, 1, 0))
       AS v(e, t, m);

-- Servicio n belongs to person n: (n, equipo, rol).
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', n), pg_temp.id('us', n), pg_temp.id('eq', e), pg_temp.id('ro', r), 'activo'::public.dream_team_estado,
       timestamptz '2020-01-01 12:00+00', 'admin_asignacion'::public.dream_team_transicion_motivo
  FROM (VALUES (4, 3, 1), (5, 3, 1), (6, 3, 1), (7, 3, 1), (8, 4, 2), (9, 5, 3), (13, 7, 4), (14, 9, 5), (25, 13, 6))
       AS v(n, e, r);
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, fecha_fin, motivo_actual)
VALUES (pg_temp.id('se', 21), pg_temp.id('us', 21), pg_temp.id('eq', 3), pg_temp.id('ro', 1), 'retirado'::public.dream_team_estado,
        timestamptz '2020-01-01 12:00+00', now(), 'admin_asignacion'::public.dream_team_transicion_motivo);

INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', s), pg_temp.id('tu', t), f, CASE WHEN f = 'quincenal' THEN pg_temp.d('ancla') END
  FROM (VALUES (4, 1, 'semanal'), (5, 1, 'quincenal'), (6, 1, 'semanal'), (7, 1, 'semanal'), (8, 1, 'semanal'),
               (9, 1, 'semanal'), (13, 1, 'semanal'), (14, 1, 'semanal'), (4, 2, 'semanal'), (7, 2, 'semanal'),
               (4, 3, 'semanal'), (25, 1, 'semanal')) AS v(s, t, f);

INSERT INTO public.dream_team_turno_fechas (turno_id, fecha)
SELECT pg_temp.id('tu', 3), pg_temp.d(k) FROM unnest(ARRAY['h7', 'hoy', 'f4', 'f7']) AS k;
INSERT INTO public.dream_team_turno_fecha_servidores (turno_fecha_id, turno_id, servicio_id)
SELECT f.id, f.turno_id, pg_temp.id('se', 4)
  FROM public.dream_team_turno_fechas f
 WHERE f.turno_id = pg_temp.id('tu', 3) AND f.fecha IN (pg_temp.d('h7'), pg_temp.d('f4'));

INSERT INTO public.dream_team_fechas_bloqueadas (persona_id, desde, hasta)
VALUES (pg_temp.id('us', 6), pg_temp.d('f2'), pg_temp.d('f2'));

INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado)
SELECT pg_temp.id('se', s), pg_temp.id('tu', t), pg_temp.d(k), e, true
  FROM (VALUES (4, 1, 'h5', 'ausente'), (6, 1, 'h5', 'presente'), (7, 1, 'h5', 'justificado'), (8, 1, 'h5', 'ausente'),
               (9, 1, 'h5', 'ausente'), (13, 1, 'h5', 'ausente'), (14, 1, 'h5', 'ausente'), (7, 1, 'h12', 'ausente'),
               (4, 2, 'h7', 'ausente'), (7, 2, 'hoy', 'ausente'), (4, 3, 'h7', 'ausente')) AS v(s, t, k, e);

DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 25) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id, revoked_at) VALUES
  (pg_temp.id('us', 1), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text, NULL),
  (pg_temp.id('us', 2), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 3)::text, NULL),
  (pg_temp.id('us', 3), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 1)::text, NULL),
  (pg_temp.id('us', 4), 'dream_team.serve', 'dream_team', 'equipo', pg_temp.id('eq', 3)::text, NULL),
  (pg_temp.id('us', 10), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 5)::text, NULL),
  (pg_temp.id('us', 11), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 6)::text, NULL),
  (pg_temp.id('us', 15), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 10)::text, NULL),
  (pg_temp.id('us', 16), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 11)::text, NULL),
  (pg_temp.id('us', 19), 'dream_team.org.manage', 'dream_team', 'experience', NULL, NULL),
  (pg_temp.id('us', 20), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text, now()),
  (pg_temp.id('us', 22), 'dream_team.metrics.read', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text, NULL),
  (pg_temp.id('us', 23), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 12)::text, NULL);

INSERT INTO public.dream_team_asistencia_designados (equipo_id, usuario_id, designado_por) VALUES
  (pg_temp.id('eq', 3), pg_temp.id('us', 17), pg_temp.id('us', 1)),
  (pg_temp.id('eq', 6), pg_temp.id('us', 18), pg_temp.id('us', 11)),
  (pg_temp.id('eq', 12), pg_temp.id('us', 24), pg_temp.id('us', 23));

GRANT INSERT, SELECT ON t_aj_failures, t_aj_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.d(text),
  pg_temp.alguna(), pg_temp.cand(uuid), pg_temp.urg(), pg_temp.cob(), pg_temp.sin_cubrir(), pg_temp.faltas(),
  pg_temp.subareas()
  TO authenticated, anon;

-- ── a. shape ─────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: the three RPCs and the summary: definer, empty search_path, stable, return type, '
                         || 'authenticated only',
  $q$SELECT string_agg(p.proname::text || ':' || p.prosecdef::text || '/' || array_to_string(p.proconfig, ',') || '/'
                       || p.provolatile::text || '/' || p.prorettype::regtype::text || '/' || p.proretset::text || '/'
                       || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/'
                       || has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/'
                       || coalesce((SELECT bool_or(a.grantee = 0) FROM aclexplode(p.proacl) a), false)::text,
                       ' ' ORDER BY p.proname::text COLLATE "C")
       FROM pg_proc p
      WHERE p.oid IN ('public.dream_team_asistencia_puede_pasar_alguna()'::regprocedure,
                      'public.dream_team_asistencia_candidatos(uuid)'::regprocedure,
                      'public.dream_team_cobertura_urgentes()'::regprocedure,
                      'public.dream_team_cobertura_resumen()'::regprocedure)$q$,
  'dream_team_asistencia_candidatos:true/search_path=""/s/record/true/true/false/false '
  || 'dream_team_asistencia_puede_pasar_alguna:true/search_path=""/s/boolean/false/true/false/false '
  || 'dream_team_cobertura_resumen:true/search_path=""/s/jsonb/false/true/false/false '
  || 'dream_team_cobertura_urgentes:true/search_path=""/s/integer/false/true/false/false');
SELECT pg_temp.assert_eq('a: the coverage helpers are internal (definer, empty search_path, stable, nobody executes)',
  $q$SELECT string_agg(p.proname::text || ':' || p.prosecdef::text || '/' || array_to_string(p.proconfig, ',') || '/'
                       || p.provolatile::text || '/'
                       || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/'
                       || has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/'
                       || coalesce((SELECT bool_or(a.grantee = 0) FROM aclexplode(p.proacl) a), false)::text,
                       ' ' ORDER BY p.proname::text COLLATE "C")
       FROM pg_proc p
      WHERE p.oid IN ('public.dream_team_cobertura_equipos()'::regprocedure,
                      'public.dream_team_cobertura_sin_cubrir(uuid[])'::regprocedure)$q$,
  'dream_team_cobertura_equipos:true/search_path=""/s/false/false/false '
  || 'dream_team_cobertura_sin_cubrir:true/search_path=""/s/false/false/false');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT string_agg(s.nombre || '=' || s.n::text, ',' ORDER BY s.nombre COLLATE "C")
       FROM (SELECT p.proname::text AS nombre, count(*) AS n
               FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('dream_team_asistencia_puede_pasar_alguna', 'dream_team_asistencia_candidatos',
                                  'dream_team_cobertura_urgentes', 'dream_team_cobertura_resumen',
                                  'dream_team_cobertura_equipos', 'dream_team_cobertura_sin_cubrir')
              GROUP BY p.proname) s$q$,
  'dream_team_asistencia_candidatos=1,dream_team_asistencia_puede_pasar_alguna=1,dream_team_cobertura_equipos=1,'
  || 'dream_team_cobertura_resumen=1,dream_team_cobertura_sin_cubrir=1,dream_team_cobertura_urgentes=1');

SET LOCAL ROLE authenticated;

-- ── b. the light access fact ─────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the área director: yes, as the picker', $q$SELECT pg_temp.alguna()$q$, 'true/true');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: a sub-área coordinator: yes, as the picker', $q$SELECT pg_temp.alguna()$q$, 'true/true');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: the root director: yes, as the picker', $q$SELECT pg_temp.alguna()$q$, 'true/true');
SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_eq('b: another área''s coordinator: yes, as the picker', $q$SELECT pg_temp.alguna()$q$, 'true/true');
SELECT pg_temp.as_persona(17);
SELECT pg_temp.assert_eq('b: a designee without capabilities: yes, as the picker', $q$SELECT pg_temp.alguna()$q$, 'true/true');
SELECT pg_temp.as_persona(19);
SELECT pg_temp.assert_eq('b: the org admin (NULL scope): yes, as the picker', $q$SELECT pg_temp.alguna()$q$, 'true/true');
SELECT pg_temp.as_persona(15);
SELECT pg_temp.assert_eq('b: the director of an área whose servers have no turno: yes, with an empty picker '
                         || '(the documented difference)',
  $q$SELECT pg_temp.alguna()$q$, 'true/false');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('b: a plain server (serve grant): no, as the picker', $q$SELECT pg_temp.alguna()$q$, 'false/false');
SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('b: the Niños área director: no, as the picker', $q$SELECT pg_temp.alguna()$q$, 'false/false');
SELECT pg_temp.as_persona(12);
SELECT pg_temp.assert_eq('b: nobody: no, as the picker', $q$SELECT pg_temp.alguna()$q$, 'false/false');
SELECT pg_temp.as_persona(16);
SELECT pg_temp.assert_eq('b: the director of an inactive área only: no, as the picker',
  $q$SELECT pg_temp.alguna()$q$, 'false/false');
SELECT pg_temp.as_persona(18);
SELECT pg_temp.assert_eq('b: designated only on the Niños área: no, as the picker',
  $q$SELECT pg_temp.alguna()$q$, 'false/false');
SELECT pg_temp.as_persona(20);
SELECT pg_temp.assert_eq('b: a revoked grant: no, as the picker', $q$SELECT pg_temp.alguna()$q$, 'false/false');
SELECT pg_temp.as_persona(22);
SELECT pg_temp.assert_eq('b: a metrics.read grant: no, as the picker', $q$SELECT pg_temp.alguna()$q$, 'false/false');
-- R3-001: an active sub-área under an inactive área. The helper walks the ancestors active or not, so the
-- grant or designation on the inactive área reaches the sub-área; marcables lists it as its own root.
SELECT pg_temp.as_persona(23);
SELECT pg_temp.assert_eq('b: a grant on an inactive área with an active sub-área: yes, as the picker',
  $q$SELECT pg_temp.alguna()$q$, 'true/true');
SELECT pg_temp.assert_eq('b: … whose picker is the active sub-área only',
  $q$SELECT string_agg(DISTINCT m.equipo, ',') FROM public.dream_team_asistencia_marcables() m$q$, 'ZZ Aj Y1');
SELECT pg_temp.as_persona(24);
SELECT pg_temp.assert_eq('b: a designation on an inactive área with an active sub-área: yes, as the picker',
  $q$SELECT pg_temp.alguna()$q$, 'true/true');
SELECT pg_temp.assert_eq('b: … whose picker is the active sub-área only (designation)',
  $q$SELECT string_agg(DISTINCT m.equipo, ',') FROM public.dream_team_asistencia_marcables() m$q$, 'ZZ Aj Y1');
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT pg_temp.assert_eq('b: no session: no, as the picker', $q$SELECT pg_temp.alguna()$q$, 'false/false');

-- ── c. the extras' candidates ────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: the área director: its active subtree, by name, the retired servicio left out',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 2))$q$, 'V4@A1,V5@A1,V6@A1,V7@A1,V8@A2');
SELECT pg_temp.assert_eq('c: a row carries the servicio, the person and the sub-área',
  $q$SELECT (c.servicio_id = pg_temp.id('se', 8))::text || '/' || (c.persona_id = pg_temp.id('us', 8))::text || '/'
            || c.nombre || '/' || c.apellido || '/' || (c.subarea_id = pg_temp.id('eq', 4))::text || '/' || c.subarea
       FROM public.dream_team_asistencia_candidatos(pg_temp.id('eq', 2)) c
      WHERE c.apellido = 'V8'$q$,
  'true/true/ZZ Aj/V8/true/ZZ Aj A2');
SELECT pg_temp.assert_raises('c: unknown área: sin_autoridad',
  $q$SELECT count(*) FROM public.dream_team_asistencia_candidatos('a7360000-0000-4000-a704-0000000000ff'::uuid)$q$,
  '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: NULL área: sin_autoridad',
  $q$SELECT count(*) FROM public.dream_team_asistencia_candidatos(NULL::uuid)$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('c: the root director: every área, the Niños and Estudiantes servers left out',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 1))$q$, 'V4@A1,V5@A1,V6@A1,V7@A1,V8@A2,V9@B');
SELECT pg_temp.assert_eq('c: … and the Niños área is empty',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 6))$q$, '');

SELECT pg_temp.as_persona(19);
SELECT pg_temp.assert_eq('c: the org admin: the whole tree',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 1))$q$, 'V4@A1,V5@A1,V6@A1,V7@A1,V8@A2,V9@B');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: a sub-área coordinator: their sub-área',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 3))$q$, 'V4@A1,V5@A1,V6@A1,V7@A1');
SELECT pg_temp.assert_raises('c: … not the área above it',
  $q$SELECT count(*) FROM public.dream_team_asistencia_candidatos(pg_temp.id('eq', 2))$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(17);
SELECT pg_temp.assert_eq('c: a designee without capabilities: their sub-área',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 3))$q$, 'V4@A1,V5@A1,V6@A1,V7@A1');
SELECT pg_temp.assert_raises('c: … not a sibling sub-área',
  $q$SELECT count(*) FROM public.dream_team_asistencia_candidatos(pg_temp.id('eq', 4))$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('c: the Niños área director: nothing (Niños has its own screens)',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 6))$q$, '');

SELECT pg_temp.as_persona(23);
SELECT pg_temp.assert_eq('c: a grant on an inactive área: the active sub-área''s server',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 13))$q$, 'V25@Y1');
SELECT pg_temp.assert_eq('c: … and nothing for the inactive área itself',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 12))$q$, '');
SELECT pg_temp.as_persona(24);
SELECT pg_temp.assert_eq('c: a designation on an inactive área: the active sub-área''s server',
  $q$SELECT pg_temp.cand(pg_temp.id('eq', 13))$q$, 'V25@Y1');

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('c: a plain server: sin_autoridad',
  $q$SELECT count(*) FROM public.dream_team_asistencia_candidatos(pg_temp.id('eq', 3))$q$, '42501', 'sin_autoridad');

SELECT set_config('request.jwt.claim.sub', '', true);
SELECT pg_temp.assert_raises('c: no session: sin_autoridad',
  $q$SELECT count(*) FROM public.dream_team_asistencia_candidatos(pg_temp.id('eq', 2))$q$, '42501', 'sin_autoridad');

-- ── d. the urgent count and the summary it shares the rule with ──────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: the área director: the count is the summary''s urgentes_turnos',
  $q$SELECT pg_temp.urg()::text || '/' || (pg_temp.cob() ->> 'urgentes_turnos')$q$, '3/3');
SELECT pg_temp.assert_eq('d: the área director: the four keys',
  $q$SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(pg_temp.cob()) k$q$,
  'faltas_ultimo_turno,por_subarea,turnos_sin_cubrir,urgentes_turnos');
SELECT pg_temp.assert_eq('d: the área director: turnos sin cubrir unchanged',
  $q$SELECT pg_temp.sin_cubrir()$q$, 'A/A/Fechas/0/0/1/1,A/A/Semanal/2/3/4/1,A/A2/Semanal/2/1/2/1');
SELECT pg_temp.assert_eq('d: the área director: an entry''s keys, ids and hora unchanged',
  $q$SELECT string_agg(k, ',' ORDER BY k COLLATE "C") || '|'
            || ((x ->> 'area_id')::uuid = pg_temp.id('eq', 2))::text || '/'
            || ((x ->> 'subarea_id')::uuid = pg_temp.id('eq', 4))::text || '/'
            || ((x ->> 'turno_id')::uuid = pg_temp.id('tu', 1))::text || '/' || (x ->> 'hora') || '/'
            || ((x ->> 'fecha')::date = pg_temp.d('f2'))::text
       FROM (SELECT x FROM jsonb_array_elements(pg_temp.cob() -> 'turnos_sin_cubrir') x
              WHERE x ->> 'subarea' = 'ZZ Aj A2') s, jsonb_object_keys(s.x) k
      GROUP BY s.x$q$,
  'area,area_id,esperados,faltan,fecha,hora,minimo,subarea,subarea_id,turno,turno_id|true/true/true/09:00:00/true');
SELECT pg_temp.assert_eq('d: the área director: faltas unchanged',
  $q$SELECT pg_temp.faltas()$q$, 'A/Semanal/5/2/V4@A1;V8@A2,A/Cubierto/7/1/V4@A1');
SELECT pg_temp.assert_eq('d: the área director: por sub-área unchanged',
  $q$SELECT pg_temp.subareas()$q$, 'A/A/2/0,A/A2/1/1,A/A1/0/2');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('d: the sub-área coordinator: 0, as the summary',
  $q$SELECT pg_temp.urg()::text || '/' || (pg_temp.cob() ->> 'urgentes_turnos')$q$, '0/0');
SELECT pg_temp.assert_eq('d: the sub-área coordinator: the summary unchanged',
  $q$SELECT pg_temp.sin_cubrir() || '|' || pg_temp.faltas() || '|' || pg_temp.subareas()$q$,
  '|A1/Semanal/5/1/V4@A1,A1/Cubierto/7/1/V4@A1|A1/A1/0/2');

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('d: the root director: 4, as the summary (Niños and Estudiantes minimums out)',
  $q$SELECT pg_temp.urg()::text || '/' || (pg_temp.cob() ->> 'urgentes_turnos')$q$, '4/4');
SELECT pg_temp.assert_eq('d: the root director: the summary unchanged',
  $q$SELECT pg_temp.sin_cubrir() || '|' || pg_temp.faltas() || '|' || pg_temp.subareas()$q$,
  'R/A/Fechas/0/0/1/1,R/A/Semanal/2/3/4/1,R/A2/Semanal/2/1/2/1,R/B/Semanal/2/1/2/1'
  || '|R/Semanal/5/3/V4@A1;V8@A2;V9@B,R/Cubierto/7/1/V4@A1|R/A/2/0,R/A2/1/1,R/B/1/1,R/A1/0/2');

SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_eq('d: another área''s coordinator: 1, as the summary',
  $q$SELECT pg_temp.urg()::text || '/' || (pg_temp.cob() ->> 'urgentes_turnos')$q$, '1/1');
SELECT pg_temp.assert_eq('d: another área''s coordinator: the summary unchanged',
  $q$SELECT pg_temp.sin_cubrir() || '|' || pg_temp.faltas() || '|' || pg_temp.subareas()$q$,
  'B/B/Semanal/2/1/2/1|B/Semanal/5/1/V9@B|B/B/1/1');

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('d: a plain server: 0 and the empty summary',
  $q$SELECT pg_temp.urg()::text || '/' || pg_temp.cob()::text$q$, '0/{}');
SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('d: the Niños área director: 0 and the empty summary',
  $q$SELECT pg_temp.urg()::text || '/' || pg_temp.cob()::text$q$, '0/{}');
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT pg_temp.assert_eq('d: no session: 0 and the empty summary',
  $q$SELECT pg_temp.urg()::text || '/' || pg_temp.cob()::text$q$, '0/{}');

RESET ROLE;

-- ── e. anon ──────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);

SELECT pg_temp.assert_raises('e: anon cannot ask the access fact',
  $q$SELECT public.dream_team_asistencia_puede_pasar_alguna()$q$, '42501');
SELECT pg_temp.assert_raises('e: anon cannot list candidates',
  $q$SELECT count(*) FROM public.dream_team_asistencia_candidatos(pg_temp.id('eq', 2))$q$, '42501');
SELECT pg_temp.assert_raises('e: anon cannot count urgentes',
  $q$SELECT public.dream_team_cobertura_urgentes()$q$, '42501');

RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_aj_failures);
END;
$$;
