-- T3 (odd/tasks/dream-team-asistencia.md, S6, S7) — coverage summary of the
-- caller's Dream Team áreas (20261208350000_dream_team_cobertura.sql).
--
-- Covers:
--   a. Shape: dream_team_cobertura_resumen() runs with the owner's rights, an
--      empty search_path, STABLE, returns jsonb, one signature, EXECUTE for
--      authenticated only (no anon, no PUBLIC).
--   b. The área director: the four keys; turnos_sin_cubrir = the área's and
--      the sub-área's turnos below their minimum in hoy .. hoy + 6, faltan
--      computed against the minimum with the quincena (not due) and the
--      blocked date (dream_team_fechas_bloqueadas) left out of esperados;
--      covered occurrences (the weekly «Cubierto», the dated turno with its
--      chosen server), a minimum of 0, past and hoy + 7 planned dates are
--      omitted; the entries' keys; urgentes_turnos = their number.
--      faltas_ultimo_turno: each turno's last past occurrence only (an older
--      occurrence's ausente and a mark today on a turno whose hora has not
--      come are not reported; the dated turno's last one is today at 00:00
--      with no ausente: no entry); only 'ausente' marks count (presente,
--      justificado and unmarked inside the window do not); names and
--      sub-área per person. por_subarea counts per equipo.
--   c. A sub-área coordinator sees only their sub-área (not the minimums
--      held by the parent área, nor the other sub-área's absences).
--   d. The director of the root: every área under it, the Niños and
--      Estudiantes áreas (minimums, servers and marks) left out.
--   e. Another área's coordinator sees only their área, nothing of mine.
--   f. Empty object: a plain server, the Niños área director (only Niños in
--      scope) and a session without user.
--   g. anon cannot execute.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- fixtures run as the connection role.
--
-- Known timing limit: the «Cubierto» turno is today at 23:59:59 (Caracas);
-- running the suite in that last second of the day would make today's
-- occurrence past.
--
-- Identities (usuario n = auth n, all «ZZ Cb»): 1 DIR-A (direct on A) ·
-- 2 COORD-A1 (coordinate on A1) · 3 DIR-R (direct on R) · 4 V4 plain server
-- (serve on A1), A1 weekly on TS and TW, on TF chosen for h7 and f4 ·
-- 5 V5 A1 quincenal on TS (not due on f2, due on h5) · 6 V6 A1 weekly TS,
-- blocked on f2 · 7 V7 A1 weekly TS and TW · 8 V8 A2 weekly TS · 9 V9 B weekly
-- TS · 10 COORD-B (coordinate on B) · 11 DIR-N (direct on the Niños área) ·
-- 12 nobody · 13 V13 Niños sala weekly TS · 14 V14 Estudiantes «Grupos de
-- Chicas» weekly TS.
-- Tree: R → A → A1, A2; R → B; R → N (Niños, room in the campus) → N1;
-- R → E (Estudiantes ámbito) → E1 «Grupos de Chicas».
-- Turnos (one campus): TS «Semanal» weekly on f2's weekday 09:00 · TW
-- «Cubierto» weekly on today's weekday 23:59:59 · TF «Fechas» dated 00:00,
-- planned h7, hoy, f4, f7 · TV «Vacio» weekly on tomorrow's weekday, nobody.
-- Minimums (dream_team_equipo_turnos): A: TS 4, TW 1, TF 1, TV 0 · A2: TS 2 ·
-- B: TS 2 · N: TS 5 · E: TS 5.
-- Marks: TS h5: V4 ausente, V6 presente, V7 justificado, V8 ausente, V9
-- ausente, V13 ausente, V14 ausente (V5 due, unmarked) · TS h12: V7 ausente ·
-- TW h7: V4 ausente · TW hoy: V7 ausente · TF h7: V4 ausente.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cb_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_cb_ctx (k text PRIMARY KEY, v date) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cb_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('cb350000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'cb01' WHEN 'us' THEN 'cb02' WHEN 'ca' THEN 'cb03' WHEN 'eq' THEN 'cb04'
                       WHEN 'ro' THEN 'cb05' WHEN 'se' THEN 'cb06' WHEN 'tu' THEN 'cb07' WHEN 'sa' THEN 'cb08' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v FROM t_cb_ctx WHERE k = p_k;
$$;

-- plpgsql helpers: their bodies are not resolved until called, so the RED run
-- (function missing) still reaches the final DO block.

CREATE OR REPLACE FUNCTION pg_temp.cob() RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.dream_team_cobertura_resumen();
END;
$$;

-- turnos_sin_cubrir in the returned order as
-- 'area/subarea/turno/days ahead/esperados/minimo/faltan'; '' when empty.
CREATE OR REPLACE FUNCTION pg_temp.sin_cubrir() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(replace(x ->> 'area', 'ZZ Cb ', '') || '/' || replace(x ->> 'subarea', 'ZZ Cb ', '')
                                     || '/' || replace(x ->> 'turno', 'ZZ Cb ', '') || '/'
                                     || ((x ->> 'fecha')::date - pg_temp.d('hoy'))::text || '/' || (x ->> 'esperados')
                                     || '/' || (x ->> 'minimo') || '/' || (x ->> 'faltan'), ',' ORDER BY o), '')
            FROM jsonb_array_elements(public.dream_team_cobertura_resumen() -> 'turnos_sin_cubrir') WITH ORDINALITY AS t(x, o));
END;
$$;

-- faltas_ultimo_turno in the returned order as
-- 'area/turno/days back/ausentes/apellido@subarea;...'; '' when empty.
CREATE OR REPLACE FUNCTION pg_temp.faltas() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(replace(x ->> 'area', 'ZZ Cb ', '') || '/' || replace(x ->> 'turno', 'ZZ Cb ', '')
                                     || '/' || (pg_temp.d('hoy') - (x ->> 'fecha')::date)::text || '/' || (x ->> 'ausentes')
                                     || '/' || (SELECT string_agg((p ->> 'apellido') || '@' || replace(p ->> 'subarea', 'ZZ Cb ', ''),
                                                                  ';' ORDER BY po)
                                                  FROM jsonb_array_elements(x -> 'personas') WITH ORDINALITY AS q(p, po)),
                                     ',' ORDER BY o), '')
            FROM jsonb_array_elements(public.dream_team_cobertura_resumen() -> 'faltas_ultimo_turno') WITH ORDINALITY AS t(x, o));
END;
$$;

-- por_subarea in the returned order as 'area/subarea/turnos_sin_cubrir/faltas'; '' when empty.
CREATE OR REPLACE FUNCTION pg_temp.subareas() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(replace(x ->> 'area', 'ZZ Cb ', '') || '/' || replace(x ->> 'subarea', 'ZZ Cb ', '')
                                     || '/' || (x ->> 'turnos_sin_cubrir') || '/' || (x ->> 'faltas'), ',' ORDER BY o), '')
            FROM jsonb_array_elements(public.dream_team_cobertura_resumen() -> 'por_subarea') WITH ORDINALITY AS t(x, o));
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_cb_ctx (k, v) VALUES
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
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'cb-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 14) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Cb',
       CASE WHEN n IN (1, 2, 3, 10, 11, 12) THEN 'U' ELSE 'V' END || n, 'cb-' || n || '@example.test',
       'No especificado'::public.enum_estado_civil, 'Otro'::public.enum_genero
  FROM generate_series(1, 14) AS n;

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Cb Campus', 'ZZCB1');
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM generate_series(1, 14) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', n), experiencia, CASE WHEN p > 0 THEN pg_temp.id('eq', p) END, label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Cb R'), (2, 1, 'experiencia', 'ZZ Cb A'),
               (3, 2, 'experiencia', 'ZZ Cb A1'), (4, 2, 'experiencia', 'ZZ Cb A2'),
               (5, 1, 'experiencia', 'ZZ Cb B'), (6, 1, 'ninos', 'ZZ Cb Ninos'),
               (7, 6, 'ninos', 'ZZ Cb Ninos Sala'), (8, 1, 'estudiantes', 'ZZ Cb Transit'),
               (9, 8, 'estudiantes', 'Grupos de Chicas'))
       AS v(n, p, experiencia, label);

INSERT INTO public.dream_team_roles (id, equipo_id, label, activo)
SELECT pg_temp.id('ro', n), pg_temp.id('eq', e), 'voluntario', true
  FROM (VALUES (1, 3), (2, 4), (3, 5), (4, 7), (5, 9)) AS v(n, e);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden)
VALUES (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'waumba', 'ZZ Cb S1', 20, NULL, NULL, 1);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', n), pg_temp.id('ca', 1), nombre, dia, hora::time, 900 + n, true, tipo
  FROM (VALUES (1, 'ZZ Cb Semanal', extract(dow FROM pg_temp.d('f2'))::smallint, '09:00', 'semanal'),
               (2, 'ZZ Cb Cubierto', extract(dow FROM pg_temp.d('hoy'))::smallint, '23:59:59', 'semanal'),
               (3, 'ZZ Cb Fechas', 0::smallint, '00:00', 'fechas'),
               (4, 'ZZ Cb Vacio', extract(dow FROM pg_temp.d('f1'))::smallint, '10:00', 'semanal'))
       AS v(n, nombre, dia, hora, tipo);

-- Listings first (they prune assignments), with their minimums.
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id, min_servidores)
SELECT pg_temp.id('eq', e), pg_temp.id('tu', t), m
  FROM (VALUES (2, 1, 4), (2, 2, 1), (2, 3, 1), (2, 4, 0), (4, 1, 2), (5, 1, 2), (6, 1, 5), (8, 1, 5)) AS v(e, t, m);

-- Servicio n belongs to person n: (n, equipo, rol).
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', n), pg_temp.id('us', n), pg_temp.id('eq', e), pg_temp.id('ro', r), 'activo'::public.dream_team_estado,
       timestamptz '2020-01-01 12:00+00', 'admin_asignacion'::public.dream_team_transicion_motivo
  FROM (VALUES (4, 3, 1), (5, 3, 1), (6, 3, 1), (7, 3, 1), (8, 4, 2), (9, 5, 3), (13, 7, 4), (14, 9, 5)) AS v(n, e, r);

INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', s), pg_temp.id('tu', t), f, CASE WHEN f = 'quincenal' THEN pg_temp.d('ancla') END
  FROM (VALUES (4, 1, 'semanal'), (5, 1, 'quincenal'), (6, 1, 'semanal'), (7, 1, 'semanal'), (8, 1, 'semanal'),
               (9, 1, 'semanal'), (13, 1, 'semanal'), (14, 1, 'semanal'), (4, 2, 'semanal'), (7, 2, 'semanal'),
               (4, 3, 'semanal')) AS v(s, t, f);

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
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 14) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 1), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 2), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 3)::text),
  (pg_temp.id('us', 3), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 1)::text),
  (pg_temp.id('us', 4), 'dream_team.serve', 'dream_team', 'equipo', pg_temp.id('eq', 3)::text),
  (pg_temp.id('us', 10), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 5)::text),
  (pg_temp.id('us', 11), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 6)::text);

GRANT INSERT, SELECT ON t_cb_failures, t_cb_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.d(text),
  pg_temp.cob(), pg_temp.sin_cubrir(), pg_temp.faltas(), pg_temp.subareas()
  TO authenticated, anon;

-- ── a. shape ─────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: definer, empty search_path, stable, jsonb, authenticated only',
  $q$SELECT p.prosecdef::text || '/' || array_to_string(p.proconfig, ',') || '/' || p.provolatile::text || '/'
            || p.prorettype::regtype::text || '/'
            || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/'
            || has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/'
            || coalesce((SELECT bool_or(a.grantee = 0) FROM aclexplode(p.proacl) a), false)::text
       FROM pg_proc p WHERE p.oid = 'public.dream_team_cobertura_resumen()'::regprocedure$q$,
  'true/search_path=""/s/jsonb/true/false/false');
SELECT pg_temp.assert_eq('a: one signature',
  $q$SELECT count(*)::text FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'dream_team_cobertura_resumen'$q$,
  '1');

SET LOCAL ROLE authenticated;

-- ── b. the área director ─────────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the four keys',
  $q$SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(pg_temp.cob()) k$q$,
  'faltas_ultimo_turno,por_subarea,turnos_sin_cubrir,urgentes_turnos');
SELECT pg_temp.assert_eq('b: turnos sin cubrir: faltan against the minimum (quincena and blocked date out of esperados); '
                         || 'covered, minimum 0, past and hoy + 7 omitted; ordered by date',
  $q$SELECT pg_temp.sin_cubrir()$q$,
  'A/A/Fechas/0/0/1/1,A/A/Semanal/2/3/4/1,A/A2/Semanal/2/1/2/1');
SELECT pg_temp.assert_eq('b: an entry carries ids, hora, fecha and the counts',
  $q$SELECT string_agg(k, ',' ORDER BY k COLLATE "C") || '|'
            || ((x ->> 'area_id')::uuid = pg_temp.id('eq', 2))::text || '/'
            || ((x ->> 'subarea_id')::uuid = pg_temp.id('eq', 4))::text || '/'
            || ((x ->> 'turno_id')::uuid = pg_temp.id('tu', 1))::text || '/' || (x ->> 'hora') || '/'
            || ((x ->> 'fecha')::date = pg_temp.d('f2'))::text
       FROM (SELECT x FROM jsonb_array_elements(pg_temp.cob() -> 'turnos_sin_cubrir') x
              WHERE x ->> 'subarea' = 'ZZ Cb A2') s, jsonb_object_keys(s.x) k
      GROUP BY s.x$q$,
  'area,area_id,esperados,faltan,fecha,hora,minimo,subarea,subarea_id,turno,turno_id|true/true/true/09:00:00/true');
SELECT pg_temp.assert_eq('b: urgentes_turnos = the uncovered occurrences',
  $q$SELECT pg_temp.cob() ->> 'urgentes_turnos'$q$, '3');
SELECT pg_temp.assert_eq('b: faltas: each turno''s last past occurrence, ausente marks only, newest first',
  $q$SELECT pg_temp.faltas()$q$,
  'A/Semanal/5/2/V4@A1;V8@A2,A/Cubierto/7/1/V4@A1');
SELECT pg_temp.assert_eq('b: a faltas entry and its people carry ids and names',
  $q$SELECT (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(x) k) || '|'
            || (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(x -> 'personas' -> 0) k) || '|'
            || ((x -> 'personas' -> 0 ->> 'persona_id')::uuid = pg_temp.id('us', 4))::text || '/'
            || (x -> 'personas' -> 0 ->> 'nombre') || '/'
            || ((x -> 'personas' -> 0 ->> 'subarea_id')::uuid = pg_temp.id('eq', 3))::text || '/'
            || ((x ->> 'turno_id')::uuid = pg_temp.id('tu', 1))::text || '/' || (x ->> 'hora')
       FROM jsonb_array_elements(pg_temp.cob() -> 'faltas_ultimo_turno') x
      WHERE x ->> 'turno' = 'ZZ Cb Semanal'$q$,
  'area,area_id,ausentes,fecha,hora,personas,turno,turno_id|apellido,nombre,persona_id,subarea,subarea_id|'
  || 'true/ZZ Cb/true/true/09:00:00');
SELECT pg_temp.assert_eq('b: por sub-área: uncovered and absences per equipo, most urgent first',
  $q$SELECT pg_temp.subareas()$q$,
  'A/A/2/0,A/A2/1/1,A/A1/0/2');

-- ── c. a sub-área coordinator ────────────────────────────────────────

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: the sub-área coordinator: no minimum of the parent área',
  $q$SELECT pg_temp.sin_cubrir() || '|' || (pg_temp.cob() ->> 'urgentes_turnos')$q$, '|0');
SELECT pg_temp.assert_eq('c: … only their sub-área''s absences',
  $q$SELECT pg_temp.faltas()$q$, 'A1/Semanal/5/1/V4@A1,A1/Cubierto/7/1/V4@A1');
SELECT pg_temp.assert_eq('c: … and its count',
  $q$SELECT pg_temp.subareas()$q$, 'A1/A1/0/2');

-- ── d. the root director: Niños and Estudiantes left out ─────────────

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('d: the root: every área below it, no Niños / Estudiantes minimums',
  $q$SELECT pg_temp.sin_cubrir() || '|' || (pg_temp.cob() ->> 'urgentes_turnos')$q$,
  'R/A/Fechas/0/0/1/1,R/A/Semanal/2/3/4/1,R/A2/Semanal/2/1/2/1,R/B/Semanal/2/1/2/1|4');
SELECT pg_temp.assert_eq('d: … no Niños / Estudiantes absences',
  $q$SELECT pg_temp.faltas()$q$, 'R/Semanal/5/3/V4@A1;V8@A2;V9@B,R/Cubierto/7/1/V4@A1');
SELECT pg_temp.assert_eq('d: … nor sub-áreas',
  $q$SELECT pg_temp.subareas()$q$, 'R/A/2/0,R/A2/1/1,R/B/1/1,R/A1/0/2');

-- ── e. another área's coordinator ────────────────────────────────────

SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_eq('e: another área''s coordinator sees only their área',
  $q$SELECT pg_temp.sin_cubrir() || '|' || pg_temp.faltas() || '|' || pg_temp.subareas() || '|'
            || (pg_temp.cob() ->> 'urgentes_turnos')$q$,
  'B/B/Semanal/2/1/2/1|B/Semanal/5/1/V9@B|B/B/1/1|1');

-- ── f. empty object ──────────────────────────────────────────────────

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('f: a plain server gets an empty object',
  $q$SELECT pg_temp.cob()::text$q$, '{}');
SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('f: the Niños área director (only Niños in scope) gets an empty object',
  $q$SELECT pg_temp.cob()::text$q$, '{}');
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT pg_temp.assert_eq('f: no session user: empty object',
  $q$SELECT pg_temp.cob()::text$q$, '{}');

RESET ROLE;

-- ── g. anon ──────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);

SELECT pg_temp.assert_raises('g: anon cannot execute',
  $q$SELECT public.dream_team_cobertura_resumen()$q$, '42501');

RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_cb_failures);
END;
$$;
