-- T1 (odd/tasks/talleres-rol.md, S2 and S3) — Talleres on the home screen:
-- talleres_mi_liderazgo_resumen() and talleres_pendientes_resumen()
-- (20261208290000_talleres_resumen_inicio.sql). Counts and ids only.
--
-- Covers:
--   a. Both run for authenticated only (not anon, not PUBLIC), SECURITY
--      DEFINER, search_path '', STABLE, one signature each; anon is denied.
--   b. talleres_mi_liderazgo_resumen: the líder sees exactly their active
--      grupos (across talleres) with próxima clase, participantes,
--      asistencias pendientes and reportes sin firmar; another líder's grupo
--      is not listed (not even where they are voluntario), nor a cancelado
--      grupo; whoever leads nothing (miembro, coordinator by capability,
--      lead.read) gets []. Exact key set; no person names.
--   c. talleres_pendientes_resumen: the coordinator of taller A sees A's
--      counts only, the coordinator of B sees B's only (no cross-taller
--      leak), the director at the root of both sees the sum with both
--      talleres in por_taller; a líder, a lead.read holder and a miembro get
--      {}. Exact key sets; no person names.
--
-- Run against STAGING, after applying the migration, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or
-- the failing cases), which also rolls everything back. Calls run under SET
-- LOCAL ROLE authenticated with request.jwt.claim.sub set to the fixture
-- auth id; the fixture is written as the connection role first.
--
-- Identities (usuario n = auth n, all named «ZZTRPersona»):
--   1 L1: líder of GA1 and GB1, voluntario of GA2, líder of GA3 (cancelado).
--   2 L2: líder of GA2.
--   3 COORD-A: coordinator.read/write on equipo A.
--   4 COORD-B: coordinator.read on equipo B.
--   5 DIR: director.read on R (parent of A and B).
--   6 MIEMBRO: nothing.
--   7 LEAD: lead.read on A, no grupo.
--   21-32: participants (no account).
-- Tree: R → A (taller TA), R → B (taller TB). H = talleres_hoy().
-- Ediciones: E1 (TA, en curso), E2 (TA, abierta), E3 (TA, ended by date),
-- E4 (TB, abierta); one cohorte each, on its taller's equipo.
-- Grupos: GA1, GA2, GA3 (cancelado) in E1; GB1 in E4.
-- Clases GA1: H-14 cerrada, H-7 programada, H-3 en_curso, H-1 cancelada,
--   H programada, H+7 programada → pendientes 2, próxima H.
--   GA2: H-2 programada, H+2 → pendientes 1, próxima H+2. GB1: H+1.
-- Inscripciones: GA1 2 aprobado + 1 retirado; GA2 1 aprobado; GB1 1
--   aprobado; sin grupo aprobado: E1 1, E2 1, E3 1 (ended: not counted),
--   E4 1; pendiente: E1 1, E2 1, E4 1.
-- Retiros pendientes: participante (GA1) + equipo (L2 in GA2) for A,
--   participante for B; one aprobada (not counted).
-- Reportes (latest per grupo): GA1 reabierto; GA2 older borrador + newer
--   enviado; GB1 enviado.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_tr_failures (case_name text) ON COMMIT DROP;

SELECT set_config('zz_tr.h', public.talleres_hoy()::text, true);

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_tr_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.assert_json(p_case text, p_sql text, p_expected jsonb)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_actual jsonb;
BEGIN
  EXECUTE p_sql INTO v_actual;
  IF v_actual IS DISTINCT FROM p_expected THEN
    PERFORM pg_temp.fail(p_case, 'expected ' || coalesce(p_expected::text, 'NULL') || ', got ' || coalesce(v_actual::text, 'NULL'));
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'expected ' || coalesce(p_expected::text, 'NULL') || ', got error ' || SQLSTATE || ' ' || SQLERRM);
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
  SELECT format('7a1e0000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'eq' THEN 'a003' WHEN 'ta' THEN 'a004'
                       WHEN 'ev' THEN 'a005' WHEN 'ed' THEN 'a006' WHEN 'co' THEN 'a007' WHEN 'gr' THEN 'a008'
                       WHEN 'se' THEN 'a009' WHEN 'in' THEN 'a00a' WHEN 'so' THEN 'a00b' WHEN 're' THEN 'a00c'
                       WHEN 'ro' THEN 'a00d' WHEN 'as' THEN 'a00f' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.h() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT current_setting('zz_tr.h')::date;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- The keys of a jsonb object, sorted and comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(p) k;
$$;

-- The distinct key sets of the objects of a jsonb array, '|'-joined.
CREATE OR REPLACE FUNCTION pg_temp.claves_filas(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT string_agg(DISTINCT pg_temp.claves(x), '|') FROM jsonb_array_elements(p) x;
$$;

-- One expected row of talleres_mi_liderazgo_resumen.
CREATE OR REPLACE FUNCTION pg_temp.grupo(p_grupo int, p_grupo_nombre text, p_taller int, p_taller_nombre text,
                                         p_slug text, p_edicion int, p_edicion_nombre text, p_proxima date,
                                         p_participantes int, p_pendientes int, p_sin_firmar int)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'grupo_id', pg_temp.id('gr', p_grupo), 'grupo_nombre', p_grupo_nombre,
    'taller_id', pg_temp.id('ta', p_taller), 'taller_nombre', p_taller_nombre, 'taller_slug', p_slug,
    'edicion_id', pg_temp.id('ed', p_edicion), 'edicion_nombre', p_edicion_nombre,
    'proxima_clase', p_proxima, 'participantes', p_participantes,
    'asistencias_pendientes', p_pendientes, 'reportes_sin_firmar', p_sin_firmar);
$$;

-- The five counts, as one object (a total or one taller of por_taller).
CREATE OR REPLACE FUNCTION pg_temp.conteos(p_ins int, p_ret int, p_sin int, p_edi int, p_rep int)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('inscripciones_por_aprobar', p_ins, 'retiros_pendientes', p_ret,
                            'aprobados_sin_grupo', p_sin, 'ediciones_abiertas', p_edi,
                            'reportes_por_revisar', p_rep);
$$;

-- ── fixtures (as the connection role) ───────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-tr-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 7) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZTRPersona', 'U' || n, 'zz-tr-' || n || '@example.test', 'Soltero', 'Otro'
  FROM generate_series(1, 7) AS n;
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', n), 'ZZTRPersona', 'P' || n, 'Soltero', 'Otro'
  FROM generate_series(21, 32) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, label, parent_equipo_id, activo) VALUES
  (pg_temp.id('eq', 1), 'talleres_crecimiento', 'ZZ TR R', NULL, true),
  (pg_temp.id('eq', 2), 'talleres_crecimiento', 'ZZ TR A', pg_temp.id('eq', 1), true),
  (pg_temp.id('eq', 3), 'talleres_crecimiento', 'ZZ TR B', pg_temp.id('eq', 1), true);

-- The grupo assignment trigger requires an active servicio on the taller's
-- tree; the role label is in no capability map.
INSERT INTO public.dream_team_roles (id, equipo_id, label, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 2), 'ZZ TR Facilitador', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 3), 'ZZ TR Facilitador', true);
INSERT INTO public.dream_team_servicios (persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual) VALUES
  (pg_temp.id('us', 1), pg_temp.id('eq', 2), pg_temp.id('ro', 1), 'activo', now(), 'admin_asignacion'),
  (pg_temp.id('us', 1), pg_temp.id('eq', 3), pg_temp.id('ro', 2), 'activo', now(), 'admin_asignacion'),
  (pg_temp.id('us', 2), pg_temp.id('eq', 2), pg_temp.id('ro', 1), 'activo', now(), 'admin_asignacion');

-- Only the grants written here: nothing derived for the fixture people.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 7) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 3), 'talleres_crecimiento.coordinator.read', 'talleres_crecimiento', 'taller', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 3), 'talleres_crecimiento.coordinator.write', 'talleres_crecimiento', 'taller', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 4), 'talleres_crecimiento.coordinator.read', 'talleres_crecimiento', 'taller', pg_temp.id('eq', 3)::text),
  (pg_temp.id('us', 5), 'talleres_crecimiento.director.read', 'talleres_crecimiento', 'taller', pg_temp.id('eq', 1)::text),
  (pg_temp.id('us', 7), 'talleres_crecimiento.lead.read', 'talleres_crecimiento', 'taller', pg_temp.id('eq', 2)::text);

INSERT INTO public.talleres (id, slug, nombre, dream_team_equipo_id, tipo, vinculo, regimen, cadencia_dias, cierre_inscripcion_offset_dias) VALUES
  (pg_temp.id('ta', 1), 'zz-tr-a', 'ZZ TR Taller A', pg_temp.id('eq', 2), 'individual', NULL, 'cadencia', 7, -3),
  (pg_temp.id('ta', 2), 'zz-tr-b', 'ZZ TR Taller B', pg_temp.id('eq', 3), 'individual', NULL, 'cadencia', 7, -3);

INSERT INTO public.operating_core_events (id, kind, estado, title, start_date, visibility_scope, metadata)
SELECT pg_temp.id('ev', n), 'workshop', 'active', 'ZZ TR Evento ' || n, pg_temp.h(), 'talleres_crecimiento', '{}'::jsonb
  FROM generate_series(1, 4) AS n;

INSERT INTO public.taller_ediciones (
  id, operating_core_event_id, taller_id, tipo, link_type, modalidad_inscripcion, estado,
  nombre_snapshot, sesiones_snapshot, duracion_estimada_minutos_snapshot, modalidad_inscripcion_snapshot,
  fecha_inicio, cierre_inscripcion, fecha_fin
)
SELECT pg_temp.id('ed', x.n), pg_temp.id('ev', x.n), pg_temp.id('ta', x.taller), 'individual', NULL, 'permanente_custom', 'abierto',
       x.nombre, 6, 90, 'permanente_custom', pg_temp.h() + x.inicio, pg_temp.h() + x.cierre, pg_temp.h() + x.fin
  FROM (VALUES
    (1, 1, 'ZZ TR A en curso', -10, -12, 30),
    (2, 1, 'ZZ TR A abierta', 8, 5, 40),
    (3, 1, 'ZZ TR A terminada', -60, -62, -5),
    (4, 2, 'ZZ TR B abierta', 8, 5, 40)
  ) AS x(n, taller, nombre, inicio, cierre, fin);

INSERT INTO public.talleres_crecimiento_cohortes (id, taller_id, dream_team_equipo_id, edicion, started_at)
SELECT pg_temp.id('co', x.n), pg_temp.id('ed', x.n), pg_temp.id('eq', x.equipo), 'ZZ TR Cohorte ' || x.n, (pg_temp.h() - 10)::timestamptz
  FROM (VALUES (1, 2), (2, 2), (3, 2), (4, 3)) AS x(n, equipo);

INSERT INTO public.taller_grupos (id, cohorte_id, nombre, capacidad, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('co', 1), 'ZZ TR Grupo A1', 20, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.id('co', 1), 'ZZ TR Grupo A2', 20, 'activo'),
  (pg_temp.id('gr', 3), pg_temp.id('co', 1), 'ZZ TR Grupo A3', 20, 'cancelado'),
  (pg_temp.id('gr', 4), pg_temp.id('co', 4), 'ZZ TR Grupo B1', 20, 'activo');

INSERT INTO public.taller_grupo_asignaciones (id, grupo_id, persona_id, rol, activo) VALUES
  (pg_temp.id('as', 1), pg_temp.id('gr', 1), pg_temp.id('us', 1), 'lider', true),
  (pg_temp.id('as', 2), pg_temp.id('gr', 2), pg_temp.id('us', 2), 'lider', true),
  (pg_temp.id('as', 3), pg_temp.id('gr', 2), pg_temp.id('us', 1), 'voluntario', true),
  (pg_temp.id('as', 4), pg_temp.id('gr', 3), pg_temp.id('us', 1), 'lider', true),
  (pg_temp.id('as', 5), pg_temp.id('gr', 4), pg_temp.id('us', 1), 'lider', true);

-- New clases must start programada and in sequence; states move after.
INSERT INTO public.taller_sesiones (id, grupo_id, numero, fecha_programada, estado)
SELECT pg_temp.id('se', x.n), pg_temp.id('gr', x.grupo), x.numero, pg_temp.h() + x.dia, 'programada'
  FROM (VALUES
    (1, 1, 1, -14), (2, 1, 2, -7), (3, 1, 3, -3), (4, 1, 4, -1), (5, 1, 5, 0), (6, 1, 6, 7),
    (7, 2, 1, -2), (8, 2, 2, 2),
    (9, 3, 1, -5),
    (10, 4, 1, 1)
  ) AS x(n, grupo, numero, dia)
 ORDER BY x.n;
UPDATE public.taller_sesiones SET estado = 'cerrada', fecha_realizada = pg_temp.h() - 14 WHERE id = pg_temp.id('se', 1);
UPDATE public.taller_sesiones SET estado = 'en_curso', fecha_realizada = pg_temp.h() - 3 WHERE id = pg_temp.id('se', 3);
UPDATE public.taller_sesiones SET estado = 'cancelada' WHERE id = pg_temp.id('se', 4);

INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, estado, grupo_id)
SELECT pg_temp.id('in', x.n), pg_temp.id('ed', x.edicion), pg_temp.id('co', x.edicion), pg_temp.id('us', 20 + x.n),
       x.estado, CASE WHEN x.grupo IS NULL THEN NULL ELSE pg_temp.id('gr', x.grupo) END
  FROM (VALUES
    (1, 1, 'aprobado', 1), (2, 1, 'aprobado', 1), (3, 1, 'retirado', 1), (4, 1, 'aprobado', 2),
    (5, 1, 'aprobado', NULL), (6, 1, 'pendiente', NULL),
    (7, 2, 'aprobado', NULL), (8, 2, 'pendiente', NULL),
    (9, 3, 'aprobado', NULL),
    (10, 4, 'pendiente', NULL), (11, 4, 'aprobado', NULL), (12, 4, 'aprobado', 4)
  ) AS x(n, edicion, estado, grupo);

INSERT INTO public.taller_solicitudes_retiro (id, inscripcion_id, grupo_asignacion_id, solicitante_persona_id, tipo, motivo, estado) VALUES
  (pg_temp.id('so', 1), pg_temp.id('in', 1), NULL, pg_temp.id('us', 21), 'participante_retiro', 'ZZ TR motivo', 'pendiente'),
  (pg_temp.id('so', 2), NULL, pg_temp.id('as', 2), pg_temp.id('us', 2), 'equipo_retiro_definitivo', 'ZZ TR motivo', 'pendiente'),
  (pg_temp.id('so', 3), pg_temp.id('in', 4), NULL, pg_temp.id('us', 24), 'participante_retiro', 'ZZ TR motivo', 'aprobada'),
  (pg_temp.id('so', 4), pg_temp.id('in', 11), NULL, pg_temp.id('us', 31), 'participante_retiro', 'ZZ TR motivo', 'pendiente');

INSERT INTO public.taller_reportes (id, grupo_id, estado, observaciones_generales, firma_lider_persona_id, firma_lider_fecha,
                                    reabierto_por_persona_id, reabierto_motivo, created_at) VALUES
  (pg_temp.id('re', 1), pg_temp.id('gr', 1), 'reabierto', 'ZZ TR reporte', pg_temp.id('us', 1), now() - interval '2 days',
   pg_temp.id('us', 3), 'ZZ TR falta una clase', now() - interval '3 days'),
  (pg_temp.id('re', 2), pg_temp.id('gr', 2), 'borrador', 'ZZ TR reporte', NULL, NULL, NULL, NULL, now() - interval '5 days'),
  (pg_temp.id('re', 3), pg_temp.id('gr', 2), 'enviado', 'ZZ TR reporte', pg_temp.id('us', 2), now() - interval '1 day',
   NULL, NULL, now() - interval '1 day'),
  (pg_temp.id('re', 4), pg_temp.id('gr', 4), 'enviado', 'ZZ TR reporte', pg_temp.id('us', 1), now() - interval '1 day',
   NULL, NULL, now() - interval '1 day');

GRANT INSERT, SELECT ON t_tr_failures TO authenticated, anon;
-- Since 20261003110000 new functions carry no PUBLIC EXECUTE; these helpers run under SET LOCAL ROLE.
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO PUBLIC;

-- ── a. grants and shape ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: authenticated only, SECURITY DEFINER, empty search_path, STABLE',
  $q$SELECT string_agg(has_function_privilege('authenticated', f, 'EXECUTE')::text || '/'
                       || has_function_privilege('anon', f, 'EXECUTE')::text || '/'
                       || coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                     WHERE p.oid = f::regprocedure), false)::text || '/'
                       || (SELECT p.prosecdef::text || ':' || array_to_string(p.proconfig, ',') || ':' || p.provolatile::text
                             FROM pg_proc p WHERE p.oid = f::regprocedure), ',' ORDER BY f)
       FROM unnest(ARRAY['public.talleres_mi_liderazgo_resumen()', 'public.talleres_pendientes_resumen()']) f$q$,
  'true/false/false/true:search_path="":s,true/false/false/true:search_path="":s');
SELECT pg_temp.assert_eq('a: one signature each, returning jsonb',
  $q$SELECT string_agg(p.proname || ':' || pg_get_function_identity_arguments(p.oid) || ':' || p.prorettype::regtype::text, ','
                       ORDER BY p.proname)
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('talleres_mi_liderazgo_resumen', 'talleres_pendientes_resumen')$q$,
  'talleres_mi_liderazgo_resumen::jsonb,talleres_pendientes_resumen::jsonb');

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_raises('a: anon cannot call talleres_mi_liderazgo_resumen',
  'SELECT public.talleres_mi_liderazgo_resumen()', '42501');
SELECT pg_temp.assert_raises('a: anon cannot call talleres_pendientes_resumen',
  'SELECT public.talleres_pendientes_resumen()', '42501');
RESET ROLE;

SET LOCAL ROLE authenticated;

-- ── b. talleres_mi_liderazgo_resumen ─────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_json('b: L1 sees GA1 and GB1 (not GA2 where they are voluntario, not cancelado GA3), exact counts',
  'SELECT public.talleres_mi_liderazgo_resumen()',
  jsonb_build_array(
    pg_temp.grupo(1, 'ZZ TR Grupo A1', 1, 'ZZ TR Taller A', 'zz-tr-a', 1, 'ZZ TR A en curso', pg_temp.h(), 2, 2, 1),
    pg_temp.grupo(4, 'ZZ TR Grupo B1', 2, 'ZZ TR Taller B', 'zz-tr-b', 4, 'ZZ TR B abierta', pg_temp.h() + 1, 1, 0, 0)));
SELECT pg_temp.assert_eq('b: exact key set of each grupo',
  'SELECT pg_temp.claves_filas(public.talleres_mi_liderazgo_resumen())',
  'asistencias_pendientes,edicion_id,edicion_nombre,grupo_id,grupo_nombre,participantes,proxima_clase,reportes_sin_firmar,taller_id,taller_nombre,taller_slug');
SELECT pg_temp.assert_eq('b: no person names in the líder summary',
  $q$SELECT (position('ZZTRPersona' IN public.talleres_mi_liderazgo_resumen()::text) = 0)::text$q$, 'true');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_json('b: L2 sees only GA2 (latest reporte enviado → 0 sin firmar), not L1''s grupos',
  'SELECT public.talleres_mi_liderazgo_resumen()',
  jsonb_build_array(
    pg_temp.grupo(2, 'ZZ TR Grupo A2', 1, 'ZZ TR Taller A', 'zz-tr-a', 1, 'ZZ TR A en curso', pg_temp.h() + 2, 1, 1, 0)));

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_json('b: the coordinator of A leads nothing → []',
  'SELECT public.talleres_mi_liderazgo_resumen()', '[]'::jsonb);
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_json('b: the miembro → []',
  'SELECT public.talleres_mi_liderazgo_resumen()', '[]'::jsonb);
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_json('b: lead.read without a grupo → []',
  'SELECT public.talleres_mi_liderazgo_resumen()', '[]'::jsonb);

-- ── c. talleres_pendientes_resumen ───────────────────────────────────

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_json('c: the coordinator of A sees only A''s counts',
  'SELECT public.talleres_pendientes_resumen()',
  pg_temp.conteos(2, 2, 2, 1, 1) || jsonb_build_object('por_taller', jsonb_build_array(
    jsonb_build_object('taller_id', pg_temp.id('ta', 1), 'taller_nombre', 'ZZ TR Taller A') || pg_temp.conteos(2, 2, 2, 1, 1))));
SELECT pg_temp.assert_eq('c: exact key set of the summary',
  'SELECT pg_temp.claves(public.talleres_pendientes_resumen())',
  'aprobados_sin_grupo,ediciones_abiertas,inscripciones_por_aprobar,por_taller,reportes_por_revisar,retiros_pendientes');
SELECT pg_temp.assert_eq('c: exact key set of each por_taller entry',
  $q$SELECT pg_temp.claves_filas(public.talleres_pendientes_resumen() -> 'por_taller')$q$,
  'aprobados_sin_grupo,ediciones_abiertas,inscripciones_por_aprobar,reportes_por_revisar,retiros_pendientes,taller_id,taller_nombre');

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_json('c: the coordinator of B sees only B''s counts (no leak from A)',
  'SELECT public.talleres_pendientes_resumen()',
  pg_temp.conteos(1, 1, 1, 1, 1) || jsonb_build_object('por_taller', jsonb_build_array(
    jsonb_build_object('taller_id', pg_temp.id('ta', 2), 'taller_nombre', 'ZZ TR Taller B') || pg_temp.conteos(1, 1, 1, 1, 1))));

SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_json('c: the director at the root sees both talleres of the tree',
  'SELECT public.talleres_pendientes_resumen()',
  pg_temp.conteos(3, 3, 3, 2, 2) || jsonb_build_object('por_taller', jsonb_build_array(
    jsonb_build_object('taller_id', pg_temp.id('ta', 1), 'taller_nombre', 'ZZ TR Taller A') || pg_temp.conteos(2, 2, 2, 1, 1),
    jsonb_build_object('taller_id', pg_temp.id('ta', 2), 'taller_nombre', 'ZZ TR Taller B') || pg_temp.conteos(1, 1, 1, 1, 1))));
SELECT pg_temp.assert_eq('c: no person names in the coordination summary',
  $q$SELECT (position('ZZTRPersona' IN public.talleres_pendientes_resumen()::text) = 0)::text$q$, 'true');

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_json('c: a líder without coordination → {}',
  'SELECT public.talleres_pendientes_resumen()', '{}'::jsonb);
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_json('c: lead.read is not coordination → {}',
  'SELECT public.talleres_pendientes_resumen()', '{}'::jsonb);
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_json('c: the miembro → {}',
  'SELECT public.talleres_pendientes_resumen()', '{}'::jsonb);

RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_tr_failures);
END;
$$;
