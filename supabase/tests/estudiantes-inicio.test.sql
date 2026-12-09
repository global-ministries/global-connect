-- T2 (odd/tasks/ninos-estudiantes-rol.md, S5) — Estudiantes on the home
-- screen per role (20261208280000_estudiantes_inicio.sql).
--
-- Covers:
--   a. estudiantes_mi_grupo() and estudiantes_inicio_resumen() are SECURITY
--      DEFINER, STABLE, empty search_path, one signature each, EXECUTE for
--      authenticated only (not anon, not PUBLIC); the helper
--      estudiantes_grupo_horario(uuid) is internal.
--   m. estudiantes_mi_grupo: the student gets their own active group with
--      sub-área, zona, schedule (Transit: the weekly turnos of the ámbito; The
--      Living Room: its own day and hour) and the current leaders' names
--      only; exactly those keys; no other member, no retired membership; a
--      non-member and a leader who is not a member get no groups; a session
--      without a person is refused.
--   r. estudiantes_inicio_resumen:
--      - leader: only `lidera`, per group they lead: horario, miembros,
--        visitantes and visitantes_por_confirmar, matching
--        estudiantes_mis_grupos and estudiantes_grupo_lista's
--        sugerir_confirmar;
--      - entrenadora (level 2): only `subarea`: today's en_vivo sums matching
--        estudiantes_en_vivo, sub-área totales, and no voluntarios (she may
--        not open the planilla);
--      - director de grupo (level 3 on one sub-área, also a leader):
--        lidera + subarea + coordinacion; voluntarios of her sub-área today
--        matching estudiantes_voluntarios_planilla; grupos sin líder of her
--        sub-área; no promoción (not every sub-área of the campus);
--      - coordinator (direct on Estudiantes): subarea for every sub-área
--        (Inside Out live view, The Living Room totals) and coordinacion with
--        grupos sin líder (a closed period does not count) and promoción
--        pendiente, which drops to 0 after a promotion of the campus;
--      - exact key sets; no student name or persona id anywhere;
--      - no role (a plain person, a student) and no person → '{}'.
--   e. anon cannot run either RPC.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated (or anon) with request.jwt.claim.sub set to the fixture
-- auth id; fixture ids are computed by pg_temp helpers before the role
-- switch; state changes run as the connection role.
--
-- Identities (usuario n = auth n; all fictitious "ZZ Ei"):
--   1 EST «ZZ Ei Est Uno»: miembro of G1; retired membership in G3.
--   2 LÍDER «ZZ Ei Lider Dos»: lider of Transit › Chicas, leads G1, turno T1.
--   3 ENT «ZZ Ei Ent Tres»: entrenador of Transit › Chicas, turno T1; a closed
--     period of G2.
--   4 DIRG «ZZ Ei Dir Cuatro»: director de grupo of Transit › Chicas, leads G1,
--     no turno.
--   5 COORD: dream_team.direct on ZZ Ei Estudiantes.
--   6 NADIE: no role.
--   11 EST_TLR «ZZ Ei Est Once»: miembro of G4.
-- No account: 7 «ZZ Ei Est Siete» miembro of G1; 8 «ZZ Ei Est Ocho» visitante
-- of G1 with 3 visits; 9 «ZZ Ei Est Nueve» visitante of G1 with 1 visit;
-- 10 «ZZ Ei Est Diez» miembro of G2; 13 «ZZ Ei Vol Trece» Logística
-- volunteer, turno T1.
-- Tree: 1 Experiencia › 2 Estudiantes › 3 Transit (6 Grupos de Chicas,
-- 7 Logística) | 4 Inside Out (8 Grupos de Chicas) | 5 TLR (9 Grupos de
-- Chicos). Campus C1, scale 1-3 Transit, 4-6 Inside Out.
-- Turno T1 «ZZ Ei Turno», weekly on today's weekday 09:00, listed by Transit.
-- Groups: G1 Transit › Chicas año 1 (leaders 2, 4), G2 Transit › Chicas año 2
-- (no current leader), G3 Inside Out › Chicas año 4 (no leader), G4 TLR ›
-- Chicos (Friday 19:00, zona «ZZ Ei Zona Este», no leader).
-- G1 meetings on T1: F-14 (8 presente), F-7 (8, 9 presente), F (1 presente,
-- 8 presente as visitor, 7 ausente; 9 unmarked). F = ninos_hoy().
-- Volunteer marks on T1 / F: 2 presente, 13 ausente.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ei_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_ei_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ei_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e5b10000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'b001' WHEN 'us' THEN 'b002' WHEN 'ca' THEN 'b003' WHEN 'eq' THEN 'b004'
                       WHEN 'ro' THEN 'b005' WHEN 'se' THEN 'b006' WHEN 'tu' THEN 'b007' WHEN 'gr' THEN 'b008'
                       WHEN 'rn' THEN 'b009' END,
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

CREATE OR REPLACE FUNCTION pg_temp.f() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (SELECT v FROM t_ei_ctx WHERE k = 'f')::date;
$$;

-- T1's schedule entry as the RPCs render it: 'ZZ Ei Turno/<dow>/09:00:00'.
CREATE OR REPLACE FUNCTION pg_temp.t1() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT 'ZZ Ei Turno/' || extract(dow FROM pg_temp.f())::int || '/09:00:00';
$$;

-- plpgsql helpers: their bodies are not resolved until called, so the RED
-- run (functions missing) still reaches the final DO block.

CREATE OR REPLACE FUNCTION pg_temp.res() RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.estudiantes_inicio_resumen();
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.mi() RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.estudiantes_mi_grupo();
END;
$$;

-- Sorted keys of an object: 'a,b' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(k, ',' ORDER BY k), '-') FROM jsonb_object_keys(coalesce(p, '{}'::jsonb)) k;
$$;

-- Sorted distinct keys of the objects of an array: 'a,b' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.claves_items(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(DISTINCT k, ',' ORDER BY k), '-')
    FROM jsonb_array_elements(coalesce(p, '[]'::jsonb)) x, jsonb_object_keys(x) k;
$$;

-- A horario array as 'nombre/dia/hora,…' ('-' for a NULL nombre).
CREATE OR REPLACE FUNCTION pg_temp.horario(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(coalesce(h ->> 'nombre', '-') || '/' || (h ->> 'dia_semana') || '/' || (h ->> 'hora'), ','), '')
    FROM jsonb_array_elements(coalesce(p, '[]'::jsonb)) h;
$$;

-- lidera as 'nombre:miembros:visitantes:por_confirmar|horario;…'.
CREATE OR REPLACE FUNCTION pg_temp.lidera() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg((x ->> 'nombre') || ':' || (x ->> 'miembros') || ':' || (x ->> 'visitantes') || ':'
                                     || (x ->> 'visitantes_por_confirmar') || '|' || pg_temp.horario(x -> 'horario'), ';'
                                     ORDER BY x ->> 'nombre'), '')
            FROM jsonb_array_elements(pg_temp.res() -> 'lidera') x);
END;
$$;

-- en_vivo as 'ámbito:grupos/presentes/ausentes/visitantes/sin_marcar,…'.
CREATE OR REPLACE FUNCTION pg_temp.vivo() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg((x ->> 'ambito') || ':' || (x ->> 'grupos') || '/' || (x ->> 'presentes') || '/'
                                     || (x ->> 'ausentes') || '/' || (x ->> 'visitantes') || '/' || (x ->> 'sin_marcar'), ','
                                     ORDER BY x ->> 'ambito'), '')
            FROM jsonb_array_elements(pg_temp.res() -> 'subarea' -> 'en_vivo') x);
END;
$$;

-- voluntarios as 'turno:esperados/presentes,…'.
CREATE OR REPLACE FUNCTION pg_temp.vols() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg((x ->> 'turno') || ':' || (x ->> 'esperados') || '/' || (x ->> 'presentes'), ','
                                     ORDER BY x ->> 'turno'), '')
            FROM jsonb_array_elements(pg_temp.res() -> 'subarea' -> 'voluntarios') x);
END;
$$;

-- totales as 'ámbito/sub-área:grupos/miembros/visitantes,…'.
CREATE OR REPLACE FUNCTION pg_temp.totales() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg((x ->> 'ambito') || '/' || (x ->> 'subarea') || ':' || (x ->> 'grupos') || '/'
                                     || (x ->> 'miembros') || '/' || (x ->> 'visitantes'), ','
                                     ORDER BY x ->> 'ambito', x ->> 'subarea'), '')
            FROM jsonb_array_elements(pg_temp.res() -> 'subarea' -> 'totales') x);
END;
$$;

-- coordinacion as 'grupos_sin_lider/promocion_pendiente'.
CREATE OR REPLACE FUNCTION pg_temp.coord() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v jsonb := pg_temp.res() -> 'coordinacion';
BEGIN
  RETURN (v ->> 'grupos_sin_lider') || '/' || (v ->> 'promocion_pendiente');
END;
$$;

-- Whether a payload carries a student name or a student / volunteer persona id.
CREATE OR REPLACE FUNCTION pg_temp.con_alumnos(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT (p::text LIKE '%ZZ Ei Est%' OR p::text LIKE '%ZZ Ei Vol%'
          OR EXISTS (SELECT 1 FROM unnest(ARRAY[1, 7, 8, 9, 10, 11, 13]) n
                      WHERE p::text LIKE '%' || pg_temp.id('us', n)::text || '%'))::text;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_ei_ctx (k, v) VALUES ('f', public.ninos_hoy()::text);

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Ei Campus 1', 'ZZEI1');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'ei-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 6, 11]) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'ei-' || x.n || '@example.test', 'Soltero', 'Femenino'
  FROM (VALUES (1, 'ZZ Ei Est', 'Uno'), (2, 'ZZ Ei Lider', 'Dos'), (3, 'ZZ Ei Ent', 'Tres'), (4, 'ZZ Ei Dir', 'Cuatro'),
               (5, 'ZZ Ei Coord', 'Cinco'), (6, 'ZZ Ei Nadie', 'Seis'), (11, 'ZZ Ei Est', 'Once')) AS x(n, nombre, apellido);
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero)
SELECT pg_temp.id('us', x.n), x.nombre, x.apellido, 'No especificado', 'Femenino'
  FROM (VALUES (7, 'ZZ Ei Est', 'Siete'), (8, 'ZZ Ei Est', 'Ocho'), (9, 'ZZ Ei Est', 'Nueve'), (10, 'ZZ Ei Est', 'Diez'),
               (13, 'ZZ Ei Vol', 'Trece')) AS x(n, nombre, apellido);
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13]) AS n
ON CONFLICT DO NOTHING;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Ei Experiencia'), (2, 1, 'estudiantes', 'ZZ Ei Estudiantes'),
               (3, 2, 'estudiantes', 'ZZ Ei Transit'), (4, 2, 'estudiantes', 'ZZ Ei Inside Out'),
               (5, 2, 'the_living_room', 'ZZ Ei TLR'),
               (6, 3, 'estudiantes', 'Grupos de Chicas'), (7, 3, 'estudiantes', 'Logística'),
               (8, 4, 'estudiantes', 'Grupos de Chicas'), (9, 5, 'the_living_room', 'Grupos de Chicos')) AS v(n, p, experiencia, label);
INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 6), 'lider', 'lider', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 6), 'entrenador', 'lider', true),
  (pg_temp.id('ro', 3), pg_temp.id('eq', 6), 'director de grupo', 'coordinador', true),
  (pg_temp.id('ro', 4), pg_temp.id('eq', 7), 'voluntario', 'voluntario', true);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo) VALUES
  (pg_temp.id('tu', 1), pg_temp.id('ca', 1), 'ZZ Ei Turno', extract(dow FROM pg_temp.f())::smallint, '09:00', 901, true, 'semanal');
-- The listing first (it prunes assignments): Transit serves T1.
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id) VALUES (pg_temp.id('eq', 3), pg_temp.id('tu', 1));

-- Servicio n belongs to person n.
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', v.n), pg_temp.id('us', v.n), pg_temp.id('eq', v.e), pg_temp.id('ro', v.r), 'activo',
       timestamptz '2020-01-01 12:00+00', 'admin_asignacion'
  FROM (VALUES (2, 6, 1), (3, 6, 2), (4, 6, 3), (13, 7, 4)) AS v(n, e, r);
INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', n), pg_temp.id('tu', 1), 'semanal', NULL FROM unnest(ARRAY[2, 3, 13]) AS n;

-- Only the grant the fixture needs.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 13) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 5), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text);

INSERT INTO public.estudiantes_escala (campus_id, numero, etiqueta, ambito_id)
SELECT pg_temp.id('ca', 1), n, n || 'º', pg_temp.id('eq', CASE WHEN n <= 3 THEN 3 ELSE 4 END)
  FROM generate_series(1, 6) AS n;
INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio, zona, dia_semana, hora) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'ZZ Ei G1', 1, NULL, NULL, NULL),
  (pg_temp.id('gr', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'ZZ Ei G2', 2, NULL, NULL, NULL),
  (pg_temp.id('gr', 3), pg_temp.id('ca', 1), pg_temp.id('eq', 8), 'ZZ Ei G3', 4, NULL, NULL, NULL),
  (pg_temp.id('gr', 4), pg_temp.id('ca', 1), pg_temp.id('eq', 9), 'ZZ Ei G4', NULL, 'ZZ Ei Zona Este', 5, '19:00');
INSERT INTO public.estudiantes_grupo_lideres (grupo_id, servicio_id, desde, hasta, cerrado_por) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('se', 2), timestamptz '2026-01-01 12:00+00', NULL, NULL),
  (pg_temp.id('gr', 1), pg_temp.id('se', 4), timestamptz '2026-01-01 12:00+00', NULL, NULL),
  (pg_temp.id('gr', 2), pg_temp.id('se', 3), timestamptz '2025-01-01 12:00+00', timestamptz '2025-06-01 12:00+00', pg_temp.id('us', 5));
INSERT INTO public.estudiantes_grupo_miembros (grupo_id, persona_id, estado, desde, activo, retirado_at)
SELECT pg_temp.id('gr', v.g), pg_temp.id('us', v.n), v.estado, DATE '2026-01-04', v.activo,
       CASE WHEN NOT v.activo THEN now() END
  FROM (VALUES (1, 1, 'miembro', true), (1, 7, 'miembro', true), (1, 8, 'visitante', true), (1, 9, 'visitante', true),
               (2, 10, 'miembro', true), (3, 1, 'miembro', false), (4, 11, 'miembro', true)) AS v(g, n, estado, activo);
INSERT INTO public.estudiantes_reuniones (id, grupo_id, fecha, turno_id)
SELECT pg_temp.id('rn', k), pg_temp.id('gr', 1), pg_temp.f() - 7 * k, pg_temp.id('tu', 1) FROM generate_series(0, 2) AS k;
INSERT INTO public.estudiantes_asistencias (reunion_id, persona_id, estado, era_visitante)
SELECT pg_temp.id('rn', v.k), pg_temp.id('us', v.n), v.estado, v.vis
  FROM (VALUES (2, 8, 'presente', true), (1, 8, 'presente', true), (1, 9, 'presente', true),
               (0, 1, 'presente', false), (0, 8, 'presente', true), (0, 7, 'ausente', false)) AS v(k, n, estado, vis);

INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado, marcado_por) VALUES
  (pg_temp.id('se', 2), pg_temp.id('tu', 1), pg_temp.f(), 'presente', true, pg_temp.id('us', 4)),
  (pg_temp.id('se', 13), pg_temp.id('tu', 1), pg_temp.f(), 'ausente', true, pg_temp.id('us', 5));

GRANT INSERT, SELECT ON t_ei_failures, t_ei_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.sin_persona(),
  pg_temp.f(), pg_temp.t1(), pg_temp.res(), pg_temp.mi(), pg_temp.claves(jsonb), pg_temp.claves_items(jsonb),
  pg_temp.horario(jsonb), pg_temp.lidera(), pg_temp.vivo(), pg_temp.vols(), pg_temp.totales(), pg_temp.coord(),
  pg_temp.con_alumnos(jsonb)
  TO authenticated, anon;

-- ── a. grants and shape ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: both RPCs are definer, stable, empty search_path, authenticated only',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f), '-')
       FROM unnest(ARRAY['public.estudiantes_mi_grupo()', 'public.estudiantes_inicio_resumen()']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.provolatile = 's' AND p.proconfig = ARRAY['search_path=""']
                        FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: the helper estudiantes_grupo_horario is internal, definer, stable, empty search_path',
  $q$SELECT has_function_privilege('authenticated', f, 'EXECUTE')::text || '/' || has_function_privilege('anon', f, 'EXECUTE')::text
            || '/' || coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = f::regprocedure), false)::text
            || '/' || (SELECT p.prosecdef::text || ':' || p.provolatile::text || ':' || array_to_string(p.proconfig, ',')
                         FROM pg_proc p WHERE p.oid = f::regprocedure)
       FROM (SELECT 'public.estudiantes_grupo_horario(uuid)' AS f) x$q$,
  'false/false/false/true:s:search_path=""');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT coalesce(string_agg(x.proname || ':' || x.n, ',' ORDER BY x.proname), '-')
       FROM (SELECT p.proname, count(*) AS n FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('estudiantes_mi_grupo', 'estudiantes_inicio_resumen', 'estudiantes_grupo_horario')
              GROUP BY p.proname) x$q$,
  'estudiantes_grupo_horario:1,estudiantes_inicio_resumen:1,estudiantes_mi_grupo:1');

SET LOCAL ROLE authenticated;

-- ── m. "Tu grupo" ────────────────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('m: the student gets their own active group with sub-área and zona (not the retired one)',
  $q$SELECT string_agg((g ->> 'nombre') || ':' || (g ->> 'subarea') || ':' || coalesce(g ->> 'zona', '-'), ',')
       FROM jsonb_array_elements(pg_temp.mi() -> 'grupos') g$q$,
  'ZZ Ei G1:Grupos de Chicas:-');
SELECT pg_temp.assert_eq('m: … with the group id',
  $q$SELECT (pg_temp.mi() -> 'grupos' -> 0 ->> 'id')$q$, pg_temp.id('gr', 1)::text);
SELECT pg_temp.assert_eq('m: Transit: the weekly turnos of the ámbito',
  $q$SELECT pg_temp.horario(pg_temp.mi() -> 'grupos' -> 0 -> 'horario')$q$, pg_temp.t1());
SELECT pg_temp.assert_eq('m: the current leaders'' names only',
  $q$SELECT string_agg((l ->> 'nombre') || ' ' || (l ->> 'apellido'), ',')
       FROM jsonb_array_elements(pg_temp.mi() -> 'grupos' -> 0 -> 'lideres') l$q$,
  'ZZ Ei Dir Cuatro,ZZ Ei Lider Dos');
SELECT pg_temp.assert_eq('m: exactly those keys (no phone, no members, no counts)',
  $q$SELECT pg_temp.claves(pg_temp.mi()) || '|' || pg_temp.claves_items(pg_temp.mi() -> 'grupos') || '|'
            || pg_temp.claves_items(pg_temp.mi() -> 'grupos' -> 0 -> 'lideres') || '|'
            || pg_temp.claves_items(pg_temp.mi() -> 'grupos' -> 0 -> 'horario')$q$,
  'grupos|horario,id,lideres,nombre,subarea,zona|apellido,nombre|dia_semana,hora,nombre');
SELECT pg_temp.assert_eq('m: no other member of the group in the payload',
  $q$SELECT (pg_temp.mi()::text LIKE '%ZZ Ei Est%'
             OR EXISTS (SELECT 1 FROM unnest(ARRAY[7, 8, 9, 10]) n WHERE pg_temp.mi()::text LIKE '%' || pg_temp.id('us', n)::text || '%'))::text$q$,
  'false');
SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('m: The Living Room: its own day and hour, its zona, no leader',
  $q$SELECT (g ->> 'nombre') || ':' || (g ->> 'subarea') || ':' || (g ->> 'zona') || '|' || pg_temp.horario(g -> 'horario')
            || '|' || jsonb_array_length(g -> 'lideres')
       FROM jsonb_array_elements(pg_temp.mi() -> 'grupos') g$q$,
  'ZZ Ei G4:Grupos de Chicos:ZZ Ei Zona Este|-/5/19:00:00|0');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('m: a non-member gets no groups', $q$SELECT pg_temp.mi()::text$q$, '{"grupos": []}');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('m: a leader who is not a member gets no groups', $q$SELECT pg_temp.mi()::text$q$, '{"grupos": []}');
SELECT pg_temp.sin_persona();
SELECT pg_temp.assert_raises('m: a session without a person is refused', 'SELECT pg_temp.mi()', '42501', 'sin_autoridad');

-- ── r. home summary ──────────────────────────────────────────────────

-- Leader (level 1).
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('r: a leader gets only lidera (no sub-área totals)', $q$SELECT pg_temp.claves(pg_temp.res())$q$, 'lidera');
SELECT pg_temp.assert_eq('r: lidera per group: miembros, visitantes, por confirmar (3+ visits) and the schedule',
  $q$SELECT pg_temp.lidera()$q$, 'ZZ Ei G1:2:2:1|' || pg_temp.t1());
SELECT pg_temp.assert_eq('r: lidera carries the group id for "pasar asistencia"',
  $q$SELECT pg_temp.res() -> 'lidera' -> 0 ->> 'grupo_id'$q$, pg_temp.id('gr', 1)::text);
SELECT pg_temp.assert_eq('r: … miembros / visitantes match estudiantes_mis_grupos',
  $q$SELECT (mg.miembros - mg.visitantes) || ':' || mg.visitantes
       FROM public.estudiantes_mis_grupos() mg WHERE mg.grupo_id = pg_temp.id('gr', 1)$q$,
  '2:2');
SELECT pg_temp.assert_eq('r: … por confirmar matches sugerir_confirmar of estudiantes_grupo_lista',
  $q$SELECT count(*)::text
       FROM jsonb_array_elements(public.estudiantes_grupo_lista(pg_temp.id('gr', 1), pg_temp.f(), pg_temp.id('tu', 1)) -> 'personas') p
      WHERE (p ->> 'sugerir_confirmar')::boolean$q$,
  '1');
SELECT pg_temp.assert_eq('r: lidera keys are exact',
  $q$SELECT pg_temp.claves_items(pg_temp.res() -> 'lidera')$q$,
  'grupo_id,horario,miembros,nombre,visitantes,visitantes_por_confirmar');
SELECT pg_temp.assert_eq('r: no student name or id for the leader', $q$SELECT pg_temp.con_alumnos(pg_temp.res())$q$, 'false');

-- Entrenadora (level 2).
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('r: an entrenadora gets only subarea', $q$SELECT pg_temp.claves(pg_temp.res())$q$, 'subarea');
SELECT pg_temp.assert_eq('r: subarea keys are exact',
  $q$SELECT pg_temp.claves(pg_temp.res() -> 'subarea')$q$, 'en_vivo,totales,voluntarios');
SELECT pg_temp.assert_eq('r: today''s live view sums (grupos/presentes/ausentes/visitantes/sin_marcar)',
  $q$SELECT pg_temp.vivo()$q$, 'ZZ Ei Transit:2/2/1/1/2');
SELECT pg_temp.assert_eq('r: … matching estudiantes_en_vivo',
  $q$SELECT count(*) || '/' || sum((g ->> 'presentes')::int) || '/' || sum((g ->> 'ausentes')::int) || '/'
            || sum((g ->> 'visitantes')::int) || '/' || sum((g ->> 'sin_marcar')::int)
       FROM jsonb_array_elements(public.estudiantes_en_vivo(pg_temp.id('eq', 3), pg_temp.f(), pg_temp.id('tu', 1)) -> 'grupos') g$q$,
  '2/2/1/1/2');
SELECT pg_temp.assert_eq('r: en_vivo keys are exact',
  $q$SELECT pg_temp.claves_items(pg_temp.res() -> 'subarea' -> 'en_vivo')$q$,
  'ambito,ambito_id,ausentes,campus,campus_id,fecha,grupos,hora,presentes,sin_marcar,turno,turno_id,visitantes');
SELECT pg_temp.assert_eq('r: en_vivo is today''s turno',
  $q$SELECT (x ->> 'turno') || '/' || (x ->> 'hora') || '/' || ((x ->> 'fecha')::date = pg_temp.f())
       FROM jsonb_array_elements(pg_temp.res() -> 'subarea' -> 'en_vivo') x$q$,
  'ZZ Ei Turno/09:00:00/true');
SELECT pg_temp.assert_eq('r: totales of her sub-área (grupos/miembros/visitantes)',
  $q$SELECT pg_temp.totales()$q$, 'ZZ Ei Transit/Grupos de Chicas:2/3/2');
SELECT pg_temp.assert_eq('r: totales keys are exact',
  $q$SELECT pg_temp.claves_items(pg_temp.res() -> 'subarea' -> 'totales')$q$,
  'ambito,campus,campus_id,grupos,miembros,subarea,subarea_id,visitantes');
SELECT pg_temp.assert_eq('r: no volunteers for whoever may not open the planilla', $q$SELECT pg_temp.vols()$q$, '');
SELECT pg_temp.assert_raises('r: … the planilla refuses her too',
  $q$SELECT public.estudiantes_voluntarios_planilla(pg_temp.id('tu', 1), pg_temp.f())$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_eq('r: no student name or id for the entrenadora', $q$SELECT pg_temp.con_alumnos(pg_temp.res())$q$, 'false');

-- Director de grupo (level 3 on Transit › Chicas, also a leader of G1).
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('r: a director de grupo gets lidera, subarea and coordinacion',
  $q$SELECT pg_temp.claves(pg_temp.res())$q$, 'coordinacion,lidera,subarea');
SELECT pg_temp.assert_eq('r: … her sub-área only', $q$SELECT pg_temp.totales()$q$, 'ZZ Ei Transit/Grupos de Chicas:2/3/2');
SELECT pg_temp.assert_eq('r: today''s volunteers of her sub-área (esperados/presentes)',
  $q$SELECT pg_temp.vols()$q$, 'ZZ Ei Turno:2/1');
SELECT pg_temp.assert_eq('r: … matching estudiantes_voluntarios_planilla',
  $q$SELECT count(*) FILTER (WHERE (v ->> 'esperado')::boolean) || '/' || count(*) FILTER (WHERE v ->> 'estado' = 'presente')
       FROM jsonb_array_elements(public.estudiantes_voluntarios_planilla(pg_temp.id('tu', 1), pg_temp.f()) -> 'voluntarios') v$q$,
  '2/1');
SELECT pg_temp.assert_eq('r: voluntarios keys are exact',
  $q$SELECT pg_temp.claves_items(pg_temp.res() -> 'subarea' -> 'voluntarios')$q$,
  'campus_id,esperados,fecha,hora,presentes,turno,turno_id');
SELECT pg_temp.assert_eq('r: grupos sin líder of her sub-área (a closed period does not count); no promoción',
  $q$SELECT pg_temp.coord()$q$, '1/0');
SELECT pg_temp.assert_eq('r: coordinacion keys are exact',
  $q$SELECT pg_temp.claves(pg_temp.res() -> 'coordinacion')$q$, 'grupos_sin_lider,promocion_pendiente');
SELECT pg_temp.assert_eq('r: no student name or id for the director de grupo', $q$SELECT pg_temp.con_alumnos(pg_temp.res())$q$, 'false');

-- Coordinator (direct on Estudiantes).
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('r: the coordinator gets subarea and coordinacion', $q$SELECT pg_temp.claves(pg_temp.res())$q$, 'coordinacion,subarea');
SELECT pg_temp.assert_eq('r: … live views of Transit and Inside Out (The Living Room has none)',
  $q$SELECT pg_temp.vivo()$q$, 'ZZ Ei Inside Out:1/0/0/0/0,ZZ Ei Transit:2/2/1/1/2');
SELECT pg_temp.assert_eq('r: … totales of every sub-área',
  $q$SELECT pg_temp.totales()$q$,
  'ZZ Ei Inside Out/Grupos de Chicas:1/0/0,ZZ Ei TLR/Grupos de Chicos:1/1/0,ZZ Ei Transit/Grupos de Chicas:2/3/2');
SELECT pg_temp.assert_eq('r: … today''s volunteers of every equipo she may mark',
  $q$SELECT pg_temp.vols()$q$, 'ZZ Ei Turno:3/1');
SELECT pg_temp.assert_eq('r: … grupos sin líder and promoción pendiente', $q$SELECT pg_temp.coord()$q$, '3/1');
SELECT pg_temp.assert_eq('r: no student or volunteer name or id for the coordinator',
  $q$SELECT pg_temp.con_alumnos(pg_temp.res())$q$, 'false');

-- No role.
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('r: a person without role gets an empty object', $q$SELECT pg_temp.res()::text$q$, '{}');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('r: a student gets an empty object', $q$SELECT pg_temp.res()::text$q$, '{}');
SELECT pg_temp.sin_persona();
SELECT pg_temp.assert_eq('r: a session without a person gets an empty object', $q$SELECT pg_temp.res()::text$q$, '{}');

-- After a promotion of the campus, nothing is pending.
RESET ROLE;
INSERT INTO public.estudiantes_promociones (campus_id, aplicada_por) VALUES (pg_temp.id('ca', 1), pg_temp.id('us', 5));
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('r: a promotion in the last 180 days leaves nothing pending', $q$SELECT pg_temp.coord()$q$, '3/0');

RESET ROLE;

-- ── e. anon ──────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_raises('e: anon cannot run estudiantes_mi_grupo', 'SELECT public.estudiantes_mi_grupo()', '42501');
SELECT pg_temp.assert_raises('e: anon cannot run estudiantes_inicio_resumen', 'SELECT public.estudiantes_inicio_resumen()', '42501');
RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_ei_failures);
END;
$$;
