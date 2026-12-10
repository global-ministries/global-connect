-- T2 (odd/tasks/talleres-rol.md, S1) — the participant's Talleres on the home
-- screen (20261208300000_talleres_mis_talleres_inicio.sql).
--
-- Covers:
--   a. talleres_mis_talleres_inicio() keeps SECURITY DEFINER, STABLE, an empty
--      search_path; authenticated runs it, anon / PUBLIC do not (anon gets
--      42501).
--   b. P1 gets exactly their own talleres in progress — as persona principal
--      (E1, E2) and as companero (E3) — with estado, grupo and next class; the
--      retirado (E4), the one finished by its dates (E5), the abandono (E6)
--      and the old ones (E7, E8) are left out. Next class: the first
--      programada sesión of their grupo from today on (a past one and a
--      cancelada are skipped); hora = the sesión's override, else the
--      recurrence start_time; null without grupo. Ordered by next class.
--   c. Certificates: P1's of the last 30 days (C1) only — the 31-day-old one
--      (C2), the revoked one (C3) and their partner's (C4, same inscripción)
--      are left out.
--   d. Exact key sets of the result, a taller and a certificate.
--   e. Another person sees nothing of P1's: P2 (P1's partner) sees only the
--      shared E3 and their own C4; P3 (no talleres) gets empty lists.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id.
--
-- H = talleres_hoy(). Identities (usuario n = auth n, all fictitious "ZZ Mt"):
--   1 P1 «Pía» · 2 P2 «Pedro» (P1's partner in E3) · 3 P3 (nothing).
-- Talleres: T1 «ZZ Mt Uno», T2 «ZZ Mt Dos» (individual), T3 «ZZ Mt Parejas»
--   (pareja matrimonio). Ediciones (inicio / cierre inscripción / fin from H):
--   E1 T1 en_curso -6/-8/+30, start_time 19:30:00, grupo G1: sesiones H-6,
--      H+1 (cancelada), H+4, H+11. P1 aprobado in G1.
--   E2 T2 en_curso -1/-3/+30, start_time 20:00, grupo G2: sesiones H-1,
--      H+2 (override 18:00), H+9. P1 aprobado in G2.
--   E3 T3 abierto +8/+5/+30. P2 principal + P1 companero, pendiente, no grupo.
--   E4 T1 en_curso -6/-8/+30. P1 retirado.
--   E5 T2 stored en_curso, -60/-62/-10 (finished by its dates). P1 aprobado.
--   E6 T1 en_curso -6/-8/+30. P1 aprobado, unit_estado abandono.
--   E7 T2 en_curso -120/-122/-40, E8 T1 en_curso -100/-102/-50: P1 completado.
-- Certificates: C1 P1 on E5 (now - 2 days), C2 P1 on E7 (now - 31 days),
--   C3 P1 on E8 (now - 3 days, revoked), C4 P2 on E3 (now - 1 day).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_mt_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_mt_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('c75a0000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c701' WHEN 'us' THEN 'c702' WHEN 'eq' THEN 'c703' WHEN 'ta' THEN 'c704'
                       WHEN 'ev' THEN 'c705' WHEN 'ed' THEN 'c706' WHEN 'co' THEN 'c707' WHEN 'gr' THEN 'c708'
                       WHEN 'se' THEN 'c709' WHEN 'in' THEN 'c70a' WHEN 'ce' THEN 'c70b' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.h() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT public.talleres_hoy();
$$;

-- The RPC's result for the current caller.
CREATE OR REPLACE FUNCTION pg_temp.inicio() RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.talleres_mis_talleres_inicio();
$$;

-- Sorted keys of a jsonb object: 'a,b,c'.
CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(k, ',' ORDER BY k), '-') FROM jsonb_object_keys(p) k;
$$;

-- One expected taller.
CREATE OR REPLACE FUNCTION pg_temp.taller(p_in int, p_taller text, p_edicion text, p_estado text, p_grupo text,
                                          p_proxima date, p_hora text)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('inscripcion_id', pg_temp.id('in', p_in), 'taller', p_taller, 'edicion', p_edicion,
                            'estado', p_estado, 'grupo', p_grupo, 'proxima_clase', p_proxima, 'hora', p_hora);
$$;

-- One expected certificate (fecha = now() - p_dias, as inserted below).
CREATE OR REPLACE FUNCTION pg_temp.certificado(p_ce int, p_taller text, p_dias int)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('id', pg_temp.id('ce', p_ce), 'taller', p_taller,
                            'fecha', now() - make_interval(days => p_dias));
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'mt-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 3) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, 'ZZ Mt', 'mt-' || x.n || '@example.test', x.civil::public.enum_estado_civil, x.genero::public.enum_genero
  FROM (VALUES (1, 'Pía', 'Casado', 'Femenino'), (2, 'Pedro', 'Casado', 'Masculino'),
               (3, 'Tercera', 'Soltero', 'Femenino')) AS x(n, nombre, civil, genero);

INSERT INTO public.dream_team_equipos (id, experiencia, label, parent_equipo_id, activo) VALUES
  (pg_temp.id('eq', 1), 'talleres_crecimiento', 'ZZ Mt Raiz', NULL, true),
  (pg_temp.id('eq', 2), 'talleres_crecimiento', 'ZZ Mt Nodo Uno', pg_temp.id('eq', 1), true),
  (pg_temp.id('eq', 3), 'talleres_crecimiento', 'ZZ Mt Nodo Dos', pg_temp.id('eq', 1), true),
  (pg_temp.id('eq', 4), 'talleres_crecimiento', 'ZZ Mt Nodo Parejas', pg_temp.id('eq', 1), true);

-- One taller per equipo (unique index talleres_dream_team_equipo_id_uniq).
INSERT INTO public.talleres (id, slug, nombre, dream_team_equipo_id, tipo, vinculo, regimen, cadencia_dias, cierre_inscripcion_offset_dias) VALUES
  (pg_temp.id('ta', 1), 'zz-mt-uno', 'ZZ Mt Uno', pg_temp.id('eq', 2), 'individual', NULL, 'cadencia', 7, -3),
  (pg_temp.id('ta', 2), 'zz-mt-dos', 'ZZ Mt Dos', pg_temp.id('eq', 3), 'individual', NULL, 'cadencia', 7, -3),
  (pg_temp.id('ta', 3), 'zz-mt-parejas', 'ZZ Mt Parejas', pg_temp.id('eq', 4), 'pareja', 'matrimonio', 'cadencia', 7, 0);

INSERT INTO public.operating_core_events (id, kind, estado, title, start_date, visibility_scope, metadata)
SELECT pg_temp.id('ev', n), 'workshop', 'active', 'ZZ Mt Evento ' || n, CURRENT_DATE, 'talleres_crecimiento', '{}'::jsonb
  FROM generate_series(1, 8) AS n;

INSERT INTO public.taller_ediciones (
  id, operating_core_event_id, taller_id, tipo, link_type, modalidad_inscripcion, estado,
  nombre_snapshot, sesiones_snapshot, duracion_estimada_minutos_snapshot, modalidad_inscripcion_snapshot,
  fecha_inicio, cierre_inscripcion, fecha_fin, recurrence_rule
)
SELECT pg_temp.id('ed', x.n), pg_temp.id('ev', x.n), pg_temp.id('ta', x.taller), x.tipo, x.link, 'permanente_custom', x.estado,
       'ZZ Mt E' || x.n, 4, 90, 'permanente_custom',
       pg_temp.h() + x.inicio, pg_temp.h() + x.cierre, pg_temp.h() + x.fin, x.regla::jsonb
  FROM (VALUES
    (1, 1, 'individual', NULL, 'en_curso', -6, -8, 30, '{"start_time":"19:30:00"}'),
    (2, 2, 'individual', NULL, 'en_curso', -1, -3, 30, '{"start_time":"20:00"}'),
    (3, 3, 'pareja', 'matrimonio', 'abierto', 8, 5, 30, NULL),
    (4, 1, 'individual', NULL, 'en_curso', -6, -8, 30, NULL),
    (5, 2, 'individual', NULL, 'en_curso', -60, -62, -10, NULL),
    (6, 1, 'individual', NULL, 'en_curso', -6, -8, 30, NULL),
    (7, 2, 'individual', NULL, 'en_curso', -120, -122, -40, NULL),
    (8, 1, 'individual', NULL, 'en_curso', -100, -102, -50, NULL)
  ) AS x(n, taller, tipo, link, estado, inicio, cierre, fin, regla);

INSERT INTO public.talleres_crecimiento_cohortes (id, taller_id, dream_team_equipo_id, edicion, started_at)
SELECT pg_temp.id('co', n), e.id, t.dream_team_equipo_id, 'ZZ Mt Cohorte ' || n, (pg_temp.h() - 6)::timestamptz
  FROM generate_series(1, 8) AS n
  JOIN public.taller_ediciones e ON e.id = pg_temp.id('ed', n)
  JOIN public.talleres t ON t.id = e.taller_id;

INSERT INTO public.taller_grupos (id, cohorte_id, nombre, capacidad, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('co', 1), 'ZZ Mt Grupo Martes', 10, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.id('co', 2), 'ZZ Mt Grupo Jueves', 10, 'activo');

INSERT INTO public.taller_sesiones (id, grupo_id, numero, fecha_programada, estado, meeting_time_override) VALUES
  (pg_temp.id('se', 11), pg_temp.id('gr', 1), 1, pg_temp.h() - 6, 'programada', NULL),
  (pg_temp.id('se', 12), pg_temp.id('gr', 1), 2, pg_temp.h() + 1, 'programada', NULL),
  (pg_temp.id('se', 13), pg_temp.id('gr', 1), 3, pg_temp.h() + 4, 'programada', NULL),
  (pg_temp.id('se', 14), pg_temp.id('gr', 1), 4, pg_temp.h() + 11, 'programada', NULL),
  (pg_temp.id('se', 21), pg_temp.id('gr', 2), 1, pg_temp.h() - 1, 'programada', NULL),
  (pg_temp.id('se', 22), pg_temp.id('gr', 2), 2, pg_temp.h() + 2, 'programada', '18:00'),
  (pg_temp.id('se', 23), pg_temp.id('gr', 2), 3, pg_temp.h() + 9, 'programada', NULL);
UPDATE public.taller_sesiones SET estado = 'cancelada' WHERE id = pg_temp.id('se', 12);

INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, companero_id, link_type, estado, grupo_id, unit_estado)
VALUES
  (pg_temp.id('in', 1), pg_temp.id('ed', 1), pg_temp.id('co', 1), pg_temp.id('us', 1), NULL, NULL, 'aprobado', pg_temp.id('gr', 1), NULL),
  (pg_temp.id('in', 2), pg_temp.id('ed', 2), pg_temp.id('co', 2), pg_temp.id('us', 1), NULL, NULL, 'aprobado', pg_temp.id('gr', 2), NULL),
  (pg_temp.id('in', 3), pg_temp.id('ed', 3), pg_temp.id('co', 3), pg_temp.id('us', 2), pg_temp.id('us', 1), 'matrimonio', 'pendiente', NULL, NULL),
  (pg_temp.id('in', 4), pg_temp.id('ed', 4), pg_temp.id('co', 4), pg_temp.id('us', 1), NULL, NULL, 'aprobado', NULL, NULL),
  (pg_temp.id('in', 5), pg_temp.id('ed', 5), pg_temp.id('co', 5), pg_temp.id('us', 1), NULL, NULL, 'aprobado', NULL, NULL),
  (pg_temp.id('in', 6), pg_temp.id('ed', 6), pg_temp.id('co', 6), pg_temp.id('us', 1), NULL, NULL, 'aprobado', NULL, 'abandono'),
  (pg_temp.id('in', 7), pg_temp.id('ed', 7), pg_temp.id('co', 7), pg_temp.id('us', 1), NULL, NULL, 'aprobado', NULL, 'completado'),
  (pg_temp.id('in', 8), pg_temp.id('ed', 8), pg_temp.id('co', 8), pg_temp.id('us', 1), NULL, NULL, 'aprobado', NULL, 'completado');
UPDATE public.taller_inscripciones SET estado = 'retirado' WHERE id = pg_temp.id('in', 4);

INSERT INTO public.taller_certificados (id, inscripcion_id, codigo_verificacion, taller_id, persona_id,
  nombre_taller_snapshot, nombre_participante_snapshot, firmantes_snapshot, fecha_completitud, revocado_at, motivo_revocacion)
VALUES
  (pg_temp.id('ce', 1), pg_temp.id('in', 5), 'ZZMTCERT00000001', pg_temp.id('ed', 5), pg_temp.id('us', 1),
   'ZZ Mt Dos', 'Pía ZZ Mt', '[]'::jsonb, now() - interval '2 days', NULL, NULL),
  (pg_temp.id('ce', 2), pg_temp.id('in', 7), 'ZZMTCERT00000002', pg_temp.id('ed', 7), pg_temp.id('us', 1),
   'ZZ Mt Dos', 'Pía ZZ Mt', '[]'::jsonb, now() - interval '31 days', NULL, NULL),
  (pg_temp.id('ce', 3), pg_temp.id('in', 8), 'ZZMTCERT00000003', pg_temp.id('ed', 8), pg_temp.id('us', 1),
   'ZZ Mt Uno', 'Pía ZZ Mt', '[]'::jsonb, now() - interval '3 days', now() - interval '1 day', 'ZZ Mt revocado'),
  (pg_temp.id('ce', 4), pg_temp.id('in', 3), 'ZZMTCERT00000004', pg_temp.id('ed', 3), pg_temp.id('us', 2),
   'ZZ Mt Parejas', 'Pedro ZZ Mt', '[]'::jsonb, now() - interval '1 day', NULL, NULL);

GRANT INSERT, SELECT ON t_mt_failures TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.h(),
  pg_temp.inicio(), pg_temp.claves(jsonb), pg_temp.taller(int, text, text, text, text, date, text),
  pg_temp.certificado(int, text, int)
  TO authenticated, anon;

-- ── a. shape and grants ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: definer, STABLE, empty search_path, no arguments',
  $q$SELECT p.prosecdef::text || '/' || p.provolatile::text || '/' || coalesce(array_to_string(p.proconfig, ','), '-')
              || '/' || pg_get_function_identity_arguments(p.oid) || '/' || pg_get_function_result(p.oid)
       FROM pg_proc p WHERE p.oid = 'public.talleres_mis_talleres_inicio()'::regprocedure$q$,
  'true/s/search_path=""//jsonb');
SELECT pg_temp.assert_eq('a: authenticated runs it; anon and PUBLIC do not',
  $q$SELECT has_function_privilege('authenticated', 'public.talleres_mis_talleres_inicio()', 'EXECUTE')::text || '/'
         || has_function_privilege('anon', 'public.talleres_mis_talleres_inicio()', 'EXECUTE')::text || '/'
         || EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a
                     WHERE p.oid = 'public.talleres_mis_talleres_inicio()'::regprocedure
                       AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')::text$q$,
  'true/false/false');

SET LOCAL ROLE anon;
SELECT pg_temp.assert_raises('a: anon cannot execute it', $q$SELECT public.talleres_mis_talleres_inicio()$q$, '42501');
RESET ROLE;

SET LOCAL ROLE authenticated;

-- ── b, c. P1: own talleres in progress and new certificates ─────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b+c: P1 gets exactly E2, E1 (by next class) and E3 as companero, and C1',
  $q$SELECT (pg_temp.inicio() = jsonb_build_object(
       'talleres', jsonb_build_array(
         pg_temp.taller(2, 'ZZ Mt Dos', 'ZZ Mt E2', 'aprobado', 'ZZ Mt Grupo Jueves', pg_temp.h() + 2, '18:00'),
         pg_temp.taller(1, 'ZZ Mt Uno', 'ZZ Mt E1', 'aprobado', 'ZZ Mt Grupo Martes', pg_temp.h() + 4, '19:30'),
         pg_temp.taller(3, 'ZZ Mt Parejas', 'ZZ Mt E3', 'pendiente', NULL, NULL, NULL)),
       'certificados', jsonb_build_array(pg_temp.certificado(1, 'ZZ Mt Dos', 2))))::text$q$,
  'true');
SELECT pg_temp.assert_eq('b: only P1''s inscripciones in progress (no retirado, finished, abandono or old)',
  $q$SELECT string_agg(t ->> 'edicion', ',' ORDER BY t ->> 'edicion') FROM jsonb_array_elements(pg_temp.inicio() -> 'talleres') t$q$,
  'ZZ Mt E1,ZZ Mt E2,ZZ Mt E3');
SELECT pg_temp.assert_eq('b: next class skips the past and the cancelada sesión; hora from start_time without seconds',
  $q$SELECT (t ->> 'proxima_clase') || ' ' || (t ->> 'hora') FROM jsonb_array_elements(pg_temp.inicio() -> 'talleres') t
      WHERE t ->> 'edicion' = 'ZZ Mt E1'$q$,
  (pg_temp.h() + 4)::text || ' 19:30');
SELECT pg_temp.assert_eq('b: the sesión override wins over the start_time',
  $q$SELECT (t ->> 'proxima_clase') || ' ' || (t ->> 'hora') FROM jsonb_array_elements(pg_temp.inicio() -> 'talleres') t
      WHERE t ->> 'edicion' = 'ZZ Mt E2'$q$,
  (pg_temp.h() + 2)::text || ' 18:00');
SELECT pg_temp.assert_eq('b: without grupo, grupo / proxima_clase / hora are null',
  $q$SELECT jsonb_build_array(t -> 'grupo', t -> 'proxima_clase', t -> 'hora')::text
       FROM jsonb_array_elements(pg_temp.inicio() -> 'talleres') t WHERE t ->> 'edicion' = 'ZZ Mt E3'$q$,
  '[null, null, null]');
SELECT pg_temp.assert_eq('c: only C1 (not the 31-day-old C2, the revoked C3 nor the partner''s C4)',
  $q$SELECT string_agg(c ->> 'id', ',') FROM jsonb_array_elements(pg_temp.inicio() -> 'certificados') c$q$,
  pg_temp.id('ce', 1)::text);

-- ── d. exact key sets ────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d: result keys', $q$SELECT pg_temp.claves(pg_temp.inicio())$q$, 'certificados,talleres');
SELECT pg_temp.assert_eq('d: keys of every taller',
  $q$SELECT string_agg(DISTINCT pg_temp.claves(t), ' | ') FROM jsonb_array_elements(pg_temp.inicio() -> 'talleres') t$q$,
  'edicion,estado,grupo,hora,inscripcion_id,proxima_clase,taller');
SELECT pg_temp.assert_eq('d: keys of every certificate',
  $q$SELECT string_agg(DISTINCT pg_temp.claves(c), ' | ') FROM jsonb_array_elements(pg_temp.inicio() -> 'certificados') c$q$,
  'fecha,id,taller');

-- ── e. another person sees nothing of P1's ──────────────────────────

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('e: P2 gets only the shared E3 and their own C4',
  $q$SELECT (pg_temp.inicio() = jsonb_build_object(
       'talleres', jsonb_build_array(pg_temp.taller(3, 'ZZ Mt Parejas', 'ZZ Mt E3', 'pendiente', NULL, NULL, NULL)),
       'certificados', jsonb_build_array(pg_temp.certificado(4, 'ZZ Mt Parejas', 1))))::text$q$,
  'true');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('e: P3 gets empty lists',
  $q$SELECT pg_temp.inicio()::text$q$, '{"talleres": [], "certificados": []}');

RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_mt_failures);
END;
$$;
