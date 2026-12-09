-- T3 (odd/tasks/mis-hijos-unificado.md, S3, L5) — a parent registers their
-- teen and the director de Estudiantes of the ámbito approves, linking an
-- existing student or creating a new one, or rejects
-- (20261208230000_estudiantes_registro_por_padre.sql).
--
-- Covers:
--   a. Privileges: solicitar, pendientes and decidir are SECURITY DEFINER with
--      an empty search_path, EXECUTE for authenticated only (not anon, not
--      PUBLIC); the helpers autoridad / coincidencias run for no API role; the
--      table has RLS on and no client privilege.
--   b. solicitar: an adult parent asks (answer {id, estado: pendiente}); the
--      answer is the same whether the teen matches an existing student, has a
--      taken cédula or is new (L5); 11 years exactly and 17 years are
--      accepted. Refused, writing nothing: a minor, a session without a
--      person, 10 and 18 years old, no birth date, a year outside the scale,
--      a tipo other than padre / tutor, no gender, a pending duplicate
--      (same parent, name key and birth date, written differently), a parent
--      with two campuses and no p_campus, a p_campus that is not the
--      parent's.
--   c. pendientes: a group leader (level 1) and a director de grupo of only
--      Grupos de Chicas (level 3 there, the ámbito also has Grupos de Chicos)
--      are refused; the director de Estudiantes of campus 1 lists campus 1's
--      requests with the ámbito's groups and the possible matches (same name
--      key and birth date, in Estudiantes of campus 1 only: not the namesake
--      of campus 2 nor the namesake with no ficha or group), each match with
--      only id, nombre, apellido, fecha_nacimiento, grupo,
--      tiene_padre_o_tutor and restringido (true only for the match whose
--      custody restriction names the parent, H1); the director of campus 2
--      lists only campus 2's and is refused for campus 1.
--   d. decidir: leader, director de grupo and the other campus's director
--      are refused (nothing written); p_aprobar NULL, an unknown request, a
--      rejection without motivo or with a group, a p_existente that is not a
--      match (other campus, not a student) or comes with a group, a group of
--      another campus, a taken cédula and a custody-restricted parent are
--      refused, leaving the request pending; the restricted parent's request
--      cannot be approved creating a new student either (with or without a
--      group, H1: vinculo_restringido, still pending, no person added).
--      Linking creates only the padre
--      link (principal) and mis_hijos_resumen shows the teen with
--      en_estudiantes; linking again is idempotent. Creating adds the person,
--      their campus, the principal padre link, the ficha of the request's
--      year and the visitante membership, shown by mis_hijos_resumen.
--      Rejecting stores the trimmed motivo and creates nothing. A decided
--      request cannot be decided again. The other campus's director decides
--      their own.
--   e. anon cannot execute any of the three; nothing changes.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated (or anon) with request.jwt.claim.sub set to the fixture
-- auth id; state checks run as the connection role. Every call of a new
-- function goes through a plpgsql helper or EXECUTE, so the RED run (migration
-- missing) still reaches the end and lists every case.
--
-- Identities (usuario n = auth n, campus 1 unless noted):
--   1 PADRE «ZZ Rp U1» (adult) · 2 MENOR (16) · 3 LÍDER (lider in Transit ›
--   Chicas, leads G1: level 1) · 4 DIRGRUPO (director de grupo in Transit ›
--   Chicas only) · 5 DIRECTOR (dream_team.direct on Estudiantes) · 6
--   DIRECTOR-C2 (same grant, campus 2 only) · 7 PADRE-2C (campuses 1 and 2) ·
--   9 PADRE-R «ZZ Rp Rita Sol», named by an active custody restriction of E2.
-- People without account: 20 E1 «Zzrp Lucia Mora» (14, ficha campus 1, G1) ·
--   21 E2 «Zzrp Marco Ruiz» (15, ficha campus 1) · 22 E3 «Zzrp Lucia Mora»
--   (same birth date, ficha campus 2) · 23 «Zzrp Lucia Mora» (same birth date,
--   campus 1, not in Estudiantes) · 24 «Zzrp Cedula Tomada» (cédula
--   V-55.123.456).
-- Tree: 1 Experiencia › 2 Estudiantes › 3 Transit › 5 Grupos de Chicas,
--   6 Grupos de Chicos. Scale: campus 1 years 1-3, campus 2 year 1 (Transit).
--   Groups: G1 Chicas 2º and G2 Chicos 1º (campus 1), G3 Chicas 1º (campus 2).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_rp_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_rp_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_rp_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('e5c40000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'c001' WHEN 'us' THEN 'c002' WHEN 'ca' THEN 'c003' WHEN 'eq' THEN 'c004'
                       WHEN 'ro' THEN 'c005' WHEN 'se' THEN 'c006' WHEN 'gr' THEN 'c008' WHEN 're' THEN 'c009' END,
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

CREATE OR REPLACE FUNCTION pg_temp.as_anon() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', '', true),
         set_config('request.jwt.claim.role', 'anon', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_rp_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.f() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('f')::date;
$$;

-- The id of the request whose solicitar answer was stored under p_k.
CREATE OR REPLACE FUNCTION pg_temp.sid(p_k text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT (pg_temp.ctx(p_k)::jsonb ->> 'id')::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.guardar_ctx(p_k text, p_sql text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v text;
BEGIN
  EXECUTE p_sql INTO v;
  INSERT INTO t_rp_ctx (k, v) VALUES (p_k, v) ON CONFLICT (k) DO UPDATE SET v = excluded.v;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail('fixture: ' || p_k, 'got error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

-- The teen's data as the form sends it.
CREATE OR REPLACE FUNCTION pg_temp.datos(p_nombre text, p_apellido text, p_genero text, p_nac date, p_anio int,
                                         p_extra jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('nombre', p_nombre, 'apellido', p_apellido, 'genero', p_genero,
                            'fecha_nacimiento', p_nac, 'anio', p_anio) || p_extra;
$$;

-- plpgsql wrappers: their bodies resolve only when called (RED run).
CREATE OR REPLACE FUNCTION pg_temp.solicitar(p_datos jsonb, p_campus uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.estudiantes_registro_padre_solicitar(p_datos, p_campus);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.decidir(p_solicitud uuid, p_aprobar boolean, p_grupo uuid DEFAULT NULL,
                                           p_motivo text DEFAULT NULL, p_existente uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.estudiantes_registro_padre_decidir(p_solicitud, p_aprobar, p_grupo, p_motivo, p_existente);
END;
$$;

-- pendientes as the teens' nombres, sorted: 'a,b' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.pend(p_campus uuid DEFAULT NULL) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := public.estudiantes_registro_padre_pendientes(p_campus);
BEGIN
  RETURN coalesce((SELECT string_agg(x ->> 'nombre', ',' ORDER BY x ->> 'nombre' COLLATE "C")
                     FROM jsonb_array_elements(r) x), '-');
END;
$$;

-- One request of pendientes (all campuses the caller decides).
CREATE OR REPLACE FUNCTION pg_temp.item(p_solicitud uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT x FROM jsonb_array_elements(public.estudiantes_registro_padre_pendientes(NULL)) x
           WHERE (x ->> 'id')::uuid = p_solicitud);
END;
$$;

-- mis_hijos_resumen (T1) as 'nombre:en_ninos/en_estudiantes,…' sorted, '-' for none.
CREATE OR REPLACE FUNCTION pg_temp.resumen() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN coalesce((SELECT string_agg((h ->> 'nombre') || ':' || (h ->> 'en_ninos') || '/' || (h ->> 'en_estudiantes'),
                                     ',' ORDER BY h ->> 'nombre' COLLATE "C")
                     FROM jsonb_array_elements(public.mis_hijos_resumen() -> 'hijos') h), '-');
END;
$$;

-- Everything a refusal must leave unchanged: the requests (estado, motivo,
-- persona), the fixture-named people, their campuses, relations, fichas and
-- memberships. plpgsql: the table is missing in the RED run.
CREATE OR REPLACE FUNCTION pg_temp.foto() RETURNS text LANGUAGE plpgsql STABLE AS $$
BEGIN
  RETURN md5(coalesce((SELECT string_agg(s.id::text || s.estado || coalesce(s.motivo, '') || coalesce(s.persona_id::text, ''),
                                         ',' ORDER BY s.id)
                         FROM public.estudiantes_solicitudes_registro s
                         JOIN public.usuarios p ON p.id = s.solicitante_id
                        WHERE p.nombre LIKE 'ZZ Rp%'), '')
         || '|' || (SELECT count(*) FROM public.usuarios u WHERE u.nombre LIKE 'Zzrp%')
         || '|' || (SELECT count(*) FROM public.usuario_campus uc JOIN public.usuarios u ON u.id = uc.usuario_id
                     WHERE u.nombre LIKE 'Zzrp%')
         || '|' || (SELECT count(*) FROM public.relaciones_usuarios r
                     WHERE r.usuario1_id IN (SELECT u.id FROM public.usuarios u WHERE u.nombre LIKE 'Zzrp%' OR u.nombre LIKE 'ZZ Rp%')
                        OR r.usuario2_id IN (SELECT u.id FROM public.usuarios u WHERE u.nombre LIKE 'Zzrp%' OR u.nombre LIKE 'ZZ Rp%'))
         || '|' || (SELECT count(*) FROM public.estudiantes_fichas f JOIN public.usuarios u ON u.id = f.persona_id
                     WHERE u.nombre LIKE 'Zzrp%')
         || '|' || (SELECT count(*) FROM public.estudiantes_grupo_miembros m JOIN public.usuarios u ON u.id = m.persona_id
                     WHERE u.nombre LIKE 'Zzrp%'));
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_rp_ctx (k, v) VALUES ('f', (now() AT TIME ZONE 'America/Caracas')::date::text);

INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ Rp Campus 1', 'ZZRP1'),
  (pg_temp.id('ca', 2), 'ZZ Rp Campus 2', 'ZZRP2');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'rp-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 6, 7, 9]) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'rp-' || x.n || '@example.test', 'Soltero',
       'Femenino', x.nac
  FROM (VALUES (1, 'ZZ Rp', 'U1', DATE '1985-03-01'),
               (2, 'ZZ Rp', 'U2', (pg_temp.f() - interval '16 years')::date),
               (3, 'ZZ Rp', 'U3', DATE '1990-01-01'), (4, 'ZZ Rp', 'U4', DATE '1988-01-01'),
               (5, 'ZZ Rp', 'U5', DATE '1980-01-01'), (6, 'ZZ Rp', 'U6', DATE '1981-01-01'),
               (7, 'ZZ Rp', 'U7', DATE '1982-01-01'), (9, 'ZZ Rp Rita', 'Sol', DATE '1983-01-01'))
       AS x(n, nombre, apellido, nac);
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero, fecha_nacimiento, cedula)
SELECT pg_temp.id('us', x.n), x.nombre, x.apellido, 'No especificado', 'Femenino', x.nac, x.cedula
  FROM (VALUES (20, 'Zzrp Lucia', 'Mora', (pg_temp.f() - interval '14 years')::date, NULL),
               (21, 'Zzrp Marco', 'Ruiz', (pg_temp.f() - interval '15 years')::date, NULL),
               (22, 'Zzrp Lucia', 'Mora', (pg_temp.f() - interval '14 years')::date, NULL),
               (23, 'Zzrp Lucia', 'Mora', (pg_temp.f() - interval '14 years')::date, NULL),
               (24, 'Zzrp Cedula', 'Tomada', DATE '1990-05-05', 'V-55.123.456')) AS x(n, nombre, apellido, nac, cedula);

INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 7, 9, 20, 21, 23, 24]) AS n;
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal) VALUES
  (pg_temp.id('us', 6), pg_temp.id('ca', 2), true),
  (pg_temp.id('us', 7), pg_temp.id('ca', 2), false),
  (pg_temp.id('us', 22), pg_temp.id('ca', 2), true);

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Rp Experiencia'), (2, 1, 'estudiantes', 'ZZ Rp Estudiantes'),
               (3, 2, 'estudiantes', 'ZZ Rp Transit'), (5, 3, 'estudiantes', 'Grupos de Chicas'),
               (6, 3, 'estudiantes', 'Grupos de Chicos')) AS v(n, p, experiencia, label);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo)
SELECT pg_temp.id('ro', n), pg_temp.id('eq', 5), label, nivel, true
  FROM (VALUES (1, 'lider', 'lider'), (2, 'director de grupo', 'coordinador')) AS v(n, label, nivel);

-- Servicio n belongs to person n.
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', n), pg_temp.id('us', n), pg_temp.id('eq', 5), pg_temp.id('ro', r), 'activo',
       timestamptz '2020-01-01 12:00+00', 'admin_asignacion'
  FROM (VALUES (3, 1), (4, 2)) AS v(n, r);

INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 5), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 6), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text);

INSERT INTO public.estudiantes_escala (campus_id, numero, etiqueta, ambito_id)
SELECT pg_temp.id('ca', 1), n, n || 'º', pg_temp.id('eq', 3) FROM generate_series(1, 3) AS n;
INSERT INTO public.estudiantes_escala (campus_id, numero, etiqueta, ambito_id)
VALUES (pg_temp.id('ca', 2), 1, '1º', pg_temp.id('eq', 3));

INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 5), 'ZZ Rp G1', 2),
  (pg_temp.id('gr', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'ZZ Rp G2', 1),
  (pg_temp.id('gr', 3), pg_temp.id('ca', 2), pg_temp.id('eq', 5), 'ZZ Rp G3', 1);
INSERT INTO public.estudiantes_grupo_lideres (grupo_id, servicio_id) VALUES (pg_temp.id('gr', 1), pg_temp.id('se', 3));

INSERT INTO public.estudiantes_fichas (persona_id, campus_id, anio_actual) VALUES
  (pg_temp.id('us', 20), pg_temp.id('ca', 1), 2),
  (pg_temp.id('us', 21), pg_temp.id('ca', 1), 2),
  (pg_temp.id('us', 22), pg_temp.id('ca', 2), 1);
INSERT INTO public.estudiantes_grupo_miembros (grupo_id, persona_id, estado, desde)
VALUES (pg_temp.id('gr', 1), pg_temp.id('us', 20), 'miembro', DATE '2026-01-04');

INSERT INTO public.ninos_custodia_restricciones (id, nino_id, persona_nombre, respaldo, activa)
VALUES (pg_temp.id('re', 1), pg_temp.id('us', 21), 'zz rp  RITA sol', 'ZZ Orden Rp', true);

GRANT INSERT, SELECT ON t_rp_failures, t_rp_ctx TO authenticated, anon;
GRANT UPDATE ON t_rp_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int),
  pg_temp.sin_persona(), pg_temp.as_anon(), pg_temp.ctx(text), pg_temp.f(), pg_temp.sid(text),
  pg_temp.guardar_ctx(text, text), pg_temp.datos(text, text, text, date, int, jsonb),
  pg_temp.solicitar(jsonb, uuid), pg_temp.decidir(uuid, boolean, uuid, text, uuid), pg_temp.pend(uuid),
  pg_temp.item(uuid), pg_temp.resumen()
  TO authenticated, anon;

-- ── a. privileges ────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: the three RPCs run for authenticated only',
  $q$SELECT string_agg(p.proname || ':' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
                       || ':' || has_function_privilege('anon', p.oid, 'EXECUTE')
                       || ':' || has_function_privilege('public', p.oid, 'EXECUTE'), ',' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN ('estudiantes_registro_padre_solicitar', 'estudiantes_registro_padre_pendientes',
                          'estudiantes_registro_padre_decidir')$q$,
  'estudiantes_registro_padre_decidir:true:false:false,estudiantes_registro_padre_pendientes:true:false:false,'
  || 'estudiantes_registro_padre_solicitar:true:false:false');
SELECT pg_temp.assert_eq('a: the helpers run for no API role',
  $q$SELECT string_agg(p.proname || ':' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
                       || ':' || has_function_privilege('anon', p.oid, 'EXECUTE')
                       || ':' || has_function_privilege('public', p.oid, 'EXECUTE'), ',' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN ('estudiantes_registro_padre_autoridad', 'estudiantes_registro_padre_coincidencias')$q$,
  'estudiantes_registro_padre_autoridad:false:false:false,estudiantes_registro_padre_coincidencias:false:false:false');
SELECT pg_temp.assert_eq('a: all five are SECURITY DEFINER with an empty search_path, one signature each',
  $q$SELECT string_agg(p.proname || ':' || (p.prosecdef AND p.proconfig @> ARRAY['search_path=""']), ',' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname LIKE 'estudiantes\_registro\_padre\_%'$q$,
  'estudiantes_registro_padre_autoridad:true,estudiantes_registro_padre_coincidencias:true,'
  || 'estudiantes_registro_padre_decidir:true,estudiantes_registro_padre_pendientes:true,'
  || 'estudiantes_registro_padre_solicitar:true');
SELECT pg_temp.assert_eq('a: the table has RLS and no privilege for anon or authenticated',
  $q$SELECT c.relrowsecurity::text || '|'
            || has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE')::text || '|'
            || has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')::text
       FROM pg_class c WHERE c.oid = 'public.estudiantes_solicitudes_registro'::regclass$q$, 'true|false|false');

SELECT pg_temp.guardar_ctx('foto0', $q$SELECT pg_temp.foto()$q$);

-- ── b. the parent asks ───────────────────────────────────────────────

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('b: a minor cannot ask',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Menor', 'Hijo', 'Masculino', (pg_temp.f() - interval '13 years')::date, 1))$q$,
  '42501', 'sin_autoridad');
SELECT pg_temp.sin_persona();
SELECT pg_temp.assert_raises('b: a session without a person cannot ask',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Nadie', 'Hijo', 'Masculino', (pg_temp.f() - interval '13 years')::date, 1))$q$,
  '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('b: 10 years old is out of range',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Diez', 'Anos', 'Masculino', (pg_temp.f() - interval '10 years')::date, 1))$q$,
  '22023', 'edad_fuera_de_rango');
SELECT pg_temp.assert_raises('b: 18 years old is out of range',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Dieciocho', 'Anos', 'Masculino', (pg_temp.f() - interval '18 years')::date, 3))$q$,
  '22023', 'edad_fuera_de_rango');
SELECT pg_temp.assert_raises('b: a birth date is required',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Sin', 'Fecha', 'Masculino', NULL, 1))$q$,
  '22023', 'fecha_nacimiento_requerida');
SELECT pg_temp.assert_raises('b: a year outside the campus scale',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Anio', 'Malo', 'Masculino', (pg_temp.f() - interval '13 years')::date, 9))$q$,
  '22023', 'anio_invalido');
SELECT pg_temp.assert_raises('b: only padre or tutor',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Tipo', 'Malo', 'Masculino', (pg_temp.f() - interval '13 years')::date, 1,
                                            '{"tipo":"abuelo"}'))$q$, '22023', 'tipo_relacion_invalida');
SELECT pg_temp.assert_raises('b: a gender is required',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Sin', 'Genero', NULL, (pg_temp.f() - interval '13 years')::date, 1))$q$,
  '22023', 'genero_requerido');
SELECT pg_temp.assert_raises('b: a campus that is not the parent''s',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Otro', 'Campus', 'Masculino', (pg_temp.f() - interval '13 years')::date, 1),
                              pg_temp.id('ca', 2))$q$, '22023', 'campus_invalido');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_raises('b: a parent with two campuses must choose one',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Dos', 'Campus', 'Masculino', (pg_temp.f() - interval '13 years')::date, 1))$q$,
  '22023', 'campus_requerido');

RESET ROLE;
SELECT pg_temp.assert_eq('b: no refusal wrote anything', $q$SELECT (pg_temp.foto() = pg_temp.ctx('foto0'))::text$q$, 'true');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(1);
-- R1 new teen · R2 matches E1 (written with an accent and other case) · R3 11
-- years exactly · R4 17 years · R5 the cédula of person 24.
SELECT pg_temp.guardar_ctx('r1',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Nuevo', 'Hijo', 'Masculino', (pg_temp.f() - interval '13 years')::date, 1))::text$q$);
SELECT pg_temp.guardar_ctx('r2',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Lucía', 'MORA', 'Femenino', (pg_temp.f() - interval '14 years')::date, 2))::text$q$);
SELECT pg_temp.guardar_ctx('r3',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Once', 'Anos', 'Femenino', (pg_temp.f() - interval '11 years')::date, 1,
                                            '{"tipo":"tutor"}'))::text$q$);
SELECT pg_temp.guardar_ctx('r4',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Diecisiete', 'Anos', 'Femenino',
                                            (pg_temp.f() - interval '18 years')::date + 1, 3))::text$q$);
SELECT pg_temp.guardar_ctx('r5',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Ced', 'Dup', 'Masculino', (pg_temp.f() - interval '12 years')::date, 1,
                                            '{"cedula":"V55123456"}'))::text$q$);
SELECT pg_temp.assert_raises('b: a pending duplicate (same name key and birth date) is refused',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('ZZRP  nuevo', 'hijo', 'Masculino', (pg_temp.f() - interval '13 years')::date, 2))$q$,
  '23505', 'solicitud_duplicada');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.guardar_ctx('r6',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Dos', 'Campus', 'Masculino', (pg_temp.f() - interval '13 years')::date, 1),
                              pg_temp.id('ca', 2))::text$q$);
SELECT pg_temp.as_persona(9);
SELECT pg_temp.guardar_ctx('r7',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Marco', 'Ruiz', 'Masculino', (pg_temp.f() - interval '15 years')::date, 2))::text$q$);

RESET ROLE;
SELECT pg_temp.assert_eq('b: the answer is {id, estado: pendiente}',
  $q$SELECT (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(pg_temp.ctx('r1')::jsonb) k) || '|'
            || (pg_temp.ctx('r1')::jsonb ->> 'estado')$q$, 'estado,id|pendiente');
SELECT pg_temp.assert_eq('b: the same answer with a match, with a taken cédula and with neither (L5)',
  $q$SELECT ((pg_temp.ctx('r1')::jsonb - 'id') = (pg_temp.ctx('r2')::jsonb - 'id')
             AND (pg_temp.ctx('r1')::jsonb - 'id') = (pg_temp.ctx('r5')::jsonb - 'id'))::text$q$, 'true');
SELECT pg_temp.assert_eq('b: seven pending requests stored with their campus, ámbito, year and tipo',
  $q$SELECT string_agg(s.nombre || ':' || (s.campus_id = pg_temp.id('ca', 1))::text || ':' || (s.ambito_id = pg_temp.id('eq', 3))::text
                       || ':' || s.anio || ':' || s.tipo_relacion || ':' || s.estado, ',' ORDER BY s.nombre COLLATE "C")
       FROM public.estudiantes_solicitudes_registro s
      WHERE s.id IN (pg_temp.sid('r1'), pg_temp.sid('r2'), pg_temp.sid('r3'), pg_temp.sid('r4'), pg_temp.sid('r5'),
                     pg_temp.sid('r6'), pg_temp.sid('r7'))$q$,
  'Zzrp Ced:true:true:1:padre:pendiente,Zzrp Diecisiete:true:true:3:padre:pendiente,'
  || 'Zzrp Dos:false:true:1:padre:pendiente,Zzrp Lucía:true:true:2:padre:pendiente,'
  || 'Zzrp Marco:true:true:2:padre:pendiente,Zzrp Nuevo:true:true:1:padre:pendiente,'
  || 'Zzrp Once:true:true:1:tutor:pendiente');
SELECT pg_temp.assert_eq('b: asking created no person, relation, ficha or membership',
  $q$SELECT (SELECT count(*) FROM public.usuarios u WHERE u.nombre LIKE 'Zzrp%') || '|'
            || (SELECT count(*) FROM public.relaciones_usuarios r WHERE r.usuario2_id = pg_temp.id('us', 1))$q$, '5|0');
SELECT pg_temp.guardar_ctx('foto1', $q$SELECT pg_temp.foto()$q$);

-- ── c. the inbox ─────────────────────────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('c: the group leader cannot list', $q$SELECT pg_temp.pend()$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('c: a director de grupo of Grupos de Chicas only cannot list (the ámbito has Chicos too)',
  $q$SELECT pg_temp.pend()$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('c: the parent cannot list', $q$SELECT pg_temp.pend()$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('c: the director of campus 2 cannot list campus 1',
  $q$SELECT pg_temp.pend(pg_temp.id('ca', 1))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_eq('c: the director of campus 2 lists only campus 2', $q$SELECT pg_temp.pend()$q$, 'Zzrp Dos');

SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('c: the director of campus 1 lists campus 1''s requests',
  $q$SELECT pg_temp.pend()$q$, 'Zzrp Ced,Zzrp Diecisiete,Zzrp Lucía,Zzrp Marco,Zzrp Nuevo,Zzrp Once');
SELECT pg_temp.assert_eq('c: … also narrowed to campus 1', $q$SELECT pg_temp.pend(pg_temp.id('ca', 1))$q$,
  'Zzrp Ced,Zzrp Diecisiete,Zzrp Lucía,Zzrp Marco,Zzrp Nuevo,Zzrp Once');
SELECT pg_temp.assert_raises('c: … and is refused for campus 2', $q$SELECT pg_temp.pend(pg_temp.id('ca', 2))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_eq('c: a request carries the teen, the parent, the campus, the ámbito and the year',
  $q$SELECT concat_ws('|', i ->> 'apellido', i ->> 'genero', i ->> 'fecha_nacimiento', i ->> 'anio_etiqueta',
                      i ->> 'tipo_relacion', i ->> 'campus', i ->> 'ambito', i -> 'solicitante' ->> 'apellido')
       FROM (SELECT pg_temp.item(pg_temp.sid('r2')) AS i) x$q$,
  'MORA|Femenino|' || ((now() AT TIME ZONE 'America/Caracas')::date - interval '14 years')::date || '|2º|padre|ZZ Rp Campus 1|ZZ Rp Transit|U1');
SELECT pg_temp.assert_eq('c: … the active groups of its campus and ámbito',
  $q$SELECT string_agg((g ->> 'nombre') || ':' || (g ->> 'subarea'), ',' ORDER BY g ->> 'nombre' COLLATE "C")
       FROM jsonb_array_elements(pg_temp.item(pg_temp.sid('r2')) -> 'grupos') g$q$,
  'ZZ Rp G1:Grupos de Chicas,ZZ Rp G2:Grupos de Chicos');
SELECT pg_temp.assert_eq('c: the match is the student of campus 1 only (not campus 2''s, not the one outside Estudiantes)',
  $q$SELECT string_agg(((m ->> 'id')::uuid = pg_temp.id('us', 20))::text || ':' || (m ->> 'nombre') || ' ' || (m ->> 'apellido')
                       || ':' || (m ->> 'grupo') || ':' || (m ->> 'tiene_padre_o_tutor') || ':' || (m ->> 'restringido'), ',')
       FROM jsonb_array_elements(pg_temp.item(pg_temp.sid('r2')) -> 'coincidencias') m$q$,
  'true:Zzrp Lucia Mora:ZZ Rp G1:false:false');
SELECT pg_temp.assert_eq('c: a match has only id, nombre, apellido, fecha_nacimiento, grupo, tiene_padre_o_tutor, restringido',
  $q$SELECT string_agg(DISTINCT k, ',' ORDER BY k)
       FROM jsonb_array_elements(pg_temp.item(pg_temp.sid('r2')) -> 'coincidencias') m, jsonb_object_keys(m) k$q$,
  'apellido,fecha_nacimiento,grupo,id,nombre,restringido,tiene_padre_o_tutor');
SELECT pg_temp.assert_eq('c: the match whose custody restriction names the parent is marked restringido (H1)',
  $q$SELECT string_agg(((m ->> 'id')::uuid = pg_temp.id('us', 21))::text || ':' || (m ->> 'restringido'), ',')
       FROM jsonb_array_elements(pg_temp.item(pg_temp.sid('r7')) -> 'coincidencias') m$q$,
  'true:true');
SELECT pg_temp.assert_eq('c: a new teen has no match', $q$SELECT (pg_temp.item(pg_temp.sid('r1')) -> 'coincidencias')::text$q$, '[]');

-- ── d. decisions: refusals first ─────────────────────────────────────

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('d: the group leader cannot decide',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r1'), true)$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('d: a director de grupo of Grupos de Chicas only cannot decide',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r2'), false, NULL, 'No')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('d: the director of campus 2 cannot decide campus 1',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r2'), true, NULL, NULL, pg_temp.id('us', 20))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('d: the parent cannot decide their own request',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r1'), true)$q$, '42501', 'sin_autoridad');

SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('d: p_aprobar is required', $q$SELECT pg_temp.decidir(pg_temp.sid('r1'), NULL)$q$,
  '22023', 'datos_invalidos');
SELECT pg_temp.assert_raises('d: an unknown request', $q$SELECT pg_temp.decidir(pg_temp.id('gr', 99), true)$q$,
  '22023', 'solicitud_no_encontrada');
SELECT pg_temp.assert_raises('d: a rejection needs a motivo', $q$SELECT pg_temp.decidir(pg_temp.sid('r3'), false, NULL, '   ')$q$,
  '22023', 'motivo_requerido');
SELECT pg_temp.assert_raises('d: a rejection takes no group',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r3'), false, pg_temp.id('gr', 2), 'No')$q$, '22023', 'datos_invalidos');
SELECT pg_temp.assert_raises('d: a motivo over 500 characters',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r3'), false, NULL, repeat('x', 501))$q$, '22023', 'texto_muy_largo');
SELECT pg_temp.assert_raises('d: p_existente of another campus is not a match',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r2'), true, NULL, NULL, pg_temp.id('us', 22))$q$, '22023', 'coincidencia_invalida');
SELECT pg_temp.assert_raises('d: p_existente outside Estudiantes is not a match',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r2'), true, NULL, NULL, pg_temp.id('us', 23))$q$, '22023', 'coincidencia_invalida');
SELECT pg_temp.assert_raises('d: the match of another request is not a match of this one',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r1'), true, NULL, NULL, pg_temp.id('us', 20))$q$, '22023', 'coincidencia_invalida');
SELECT pg_temp.assert_raises('d: linking takes no group',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r2'), true, pg_temp.id('gr', 1), NULL, pg_temp.id('us', 20))$q$,
  '22023', 'datos_invalidos');
SELECT pg_temp.assert_raises('d: a group of another campus',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r4'), true, pg_temp.id('gr', 3))$q$, '22023', 'grupo_invalido');
SELECT pg_temp.assert_raises('d: a taken cédula shows only now, to the director',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r5'), true)$q$, '23505', 'cedula_existente');
SELECT pg_temp.assert_raises('d: a parent named by an active custody restriction is not linked',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r7'), true, NULL, NULL, pg_temp.id('us', 21))$q$, '42501', 'vinculo_restringido');
SELECT pg_temp.assert_raises('d: … nor approved creating a new student (H1: it would duplicate the restricted one)',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r7'), true)$q$, '42501', 'vinculo_restringido');
SELECT pg_temp.assert_raises('d: … nor creating it into a group',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r7'), true, pg_temp.id('gr', 1))$q$, '42501', 'vinculo_restringido');

RESET ROLE;
SELECT pg_temp.assert_eq('d: the restricted parent''s request stays pending and no person was added',
  $q$SELECT s.estado || '|' || coalesce(s.persona_id::text, '-') || '|'
            || (SELECT count(*) FROM public.usuarios u WHERE u.nombre LIKE 'Zzrp%')
       FROM public.estudiantes_solicitudes_registro s WHERE s.id = pg_temp.sid('r7')$q$, 'pendiente|-|5');
SELECT pg_temp.assert_eq('d: no refusal wrote anything (every request still pending)',
  $q$SELECT (pg_temp.foto() = pg_temp.ctx('foto1'))::text$q$, 'true');

-- ── d. link an existing student ──────────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(5);
SELECT pg_temp.guardar_ctx('d_link',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r2'), true, NULL, NULL, pg_temp.id('us', 20))::text$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('d: linking answers aprobada, the student, not created, no membership',
  $q$SELECT (x ->> 'estado') || '|' || ((x ->> 'persona_id')::uuid = pg_temp.id('us', 20))::text || '|' || (x ->> 'creado')
            || '|' || coalesce(x ->> 'miembro_id', '-')
       FROM (SELECT pg_temp.ctx('d_link')::jsonb AS x) y$q$, 'aprobada|true|false|-');
SELECT pg_temp.assert_eq('d: linking adds only the principal padre link of the pair',
  $q$SELECT string_agg(r.tipo_relacion || ':' || coalesce(r.es_principal::text, 'null'), ',')
       FROM public.relaciones_usuarios r
      WHERE (r.usuario1_id = pg_temp.id('us', 20) AND r.usuario2_id = pg_temp.id('us', 1))
         OR (r.usuario1_id = pg_temp.id('us', 1) AND r.usuario2_id = pg_temp.id('us', 20))$q$, 'padre:true');
SELECT pg_temp.assert_eq('d: linking creates no person, ficha or membership',
  $q$SELECT (SELECT count(*) FROM public.usuarios u WHERE u.nombre LIKE 'Zzrp%') || '|'
            || (SELECT count(*) FROM public.estudiantes_fichas f WHERE f.persona_id IN (SELECT u.id FROM public.usuarios u WHERE u.nombre LIKE 'Zzrp%'))
            || '|' || (SELECT count(*) FROM public.estudiantes_grupo_miembros m WHERE m.persona_id = pg_temp.id('us', 20))$q$,
  '5|3|1');
SELECT pg_temp.assert_eq('d: the request stores who decided and the student',
  $q$SELECT s.estado || '|' || (s.decidido_por = pg_temp.id('us', 5))::text || '|' || (s.decidido_at IS NOT NULL)::text
            || '|' || (s.persona_id = pg_temp.id('us', 20))::text
       FROM public.estudiantes_solicitudes_registro s WHERE s.id = pg_temp.sid('r2')$q$, 'aprobada|true|true|true');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: mis_hijos_resumen shows the linked student with en_estudiantes',
  $q$SELECT pg_temp.resumen()$q$, 'Zzrp Lucia:false/true');
-- R8: the same parent asks again for the same student (nothing pending now).
SELECT pg_temp.guardar_ctx('r8',
  $q$SELECT pg_temp.solicitar(pg_temp.datos('Zzrp Lucia', 'Mora', 'Femenino', (pg_temp.f() - interval '14 years')::date, 2))::text$q$);
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('d: … the student is listed as having a padre or tutor now',
  $q$SELECT string_agg(m ->> 'tiene_padre_o_tutor', ',') FROM jsonb_array_elements(pg_temp.item(pg_temp.sid('r8')) -> 'coincidencias') m$q$,
  'true');
SELECT pg_temp.guardar_ctx('d_link2',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r8'), true, NULL, NULL, pg_temp.id('us', 20))::text$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('d: linking again is idempotent (one link, approved)',
  $q$SELECT (pg_temp.ctx('d_link2')::jsonb ->> 'estado') || '|'
            || (SELECT count(*) FROM public.relaciones_usuarios r
                 WHERE (r.usuario1_id = pg_temp.id('us', 20) AND r.usuario2_id = pg_temp.id('us', 1))
                    OR (r.usuario1_id = pg_temp.id('us', 1) AND r.usuario2_id = pg_temp.id('us', 20)))$q$, 'aprobada|1');

-- ── d. create a new teen ─────────────────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(5);
SELECT pg_temp.guardar_ctx('d_new',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r1'), true, pg_temp.id('gr', 2))::text$q$);
RESET ROLE;
SELECT pg_temp.guardar_ctx('nuevo', $q$SELECT pg_temp.ctx('d_new')::jsonb ->> 'persona_id'$q$);
SELECT pg_temp.assert_eq('d: creating answers aprobada, created, with the membership',
  $q$SELECT (x ->> 'estado') || '|' || (x ->> 'creado') || '|' || (x ->> 'miembro_id' IS NOT NULL)::text
       FROM (SELECT pg_temp.ctx('d_new')::jsonb AS x) y$q$, 'aprobada|true|true');
SELECT pg_temp.assert_eq('d: the person has the request''s data, no account, the campus',
  $q$SELECT u.nombre || '|' || u.apellido || '|' || u.genero || '|' || (u.fecha_nacimiento::date = pg_temp.f() - interval '13 years')::text
            || '|' || u.estado_civil || '|' || (u.auth_id IS NULL)::text || '|'
            || (SELECT string_agg((uc.campus_id = pg_temp.id('ca', 1))::text || ':' || uc.es_campus_principal, ',')
                  FROM public.usuario_campus uc WHERE uc.usuario_id = u.id)
       FROM public.usuarios u WHERE u.id = pg_temp.ctx('nuevo')::uuid$q$,
  'Zzrp Nuevo|Hijo|Masculino|true|No especificado|true|true:true');
SELECT pg_temp.assert_eq('d: … the principal padre link to the parent',
  $q$SELECT string_agg(r.tipo_relacion || ':' || r.es_principal || ':' || (r.usuario2_id = pg_temp.id('us', 1))::text, ',')
       FROM public.relaciones_usuarios r WHERE r.usuario1_id = pg_temp.ctx('nuevo')::uuid OR r.usuario2_id = pg_temp.ctx('nuevo')::uuid$q$,
  'padre:true:true');
SELECT pg_temp.assert_eq('d: … the ficha of the request''s year and campus',
  $q$SELECT (f.campus_id = pg_temp.id('ca', 1))::text || '|' || f.anio_actual
       FROM public.estudiantes_fichas f WHERE f.persona_id = pg_temp.ctx('nuevo')::uuid$q$, 'true|1');
SELECT pg_temp.assert_eq('d: … and the visitante membership of G2 from today',
  $q$SELECT (m.grupo_id = pg_temp.id('gr', 2))::text || '|' || m.estado || '|' || m.activo || '|' || (m.desde = pg_temp.f())::text
       FROM public.estudiantes_grupo_miembros m WHERE m.persona_id = pg_temp.ctx('nuevo')::uuid$q$, 'true|visitante|true|true');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: mis_hijos_resumen shows both children with en_estudiantes',
  $q$SELECT pg_temp.resumen()$q$, 'Zzrp Lucia:false/true,Zzrp Nuevo:false/true');

-- ── d. reject ────────────────────────────────────────────────────────

SELECT pg_temp.as_persona(5);
SELECT pg_temp.guardar_ctx('d_no', $q$SELECT pg_temp.decidir(pg_temp.sid('r3'), false, NULL, '  No estudia en este campus  ')::text$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('d: rejecting answers rechazada with no person',
  $q$SELECT (x ->> 'estado') || '|' || coalesce(x ->> 'persona_id', '-') || '|' || (x ->> 'creado')
       FROM (SELECT pg_temp.ctx('d_no')::jsonb AS x) y$q$, 'rechazada|-|false');
SELECT pg_temp.assert_eq('d: rejecting stores the trimmed motivo and who decided',
  $q$SELECT s.estado || '|' || s.motivo || '|' || (s.decidido_por = pg_temp.id('us', 5))::text || '|' || coalesce(s.persona_id::text, '-')
       FROM public.estudiantes_solicitudes_registro s WHERE s.id = pg_temp.sid('r3')$q$,
  'rechazada|No estudia en este campus|true|-');
SELECT pg_temp.assert_eq('d: rejecting creates nothing',
  $q$SELECT (SELECT count(*) FROM public.usuarios u WHERE u.nombre LIKE 'Zzrp Once%') || '|'
            || (SELECT count(*) FROM public.relaciones_usuarios r WHERE r.usuario2_id = pg_temp.id('us', 1))$q$, '0|2');

-- ── d. a decided request cannot be decided again ─────────────────────

SELECT pg_temp.guardar_ctx('foto2', $q$SELECT pg_temp.foto()$q$);
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('d: an approved request cannot be approved again',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r1'), true)$q$, '22023', 'solicitud_decidida');
SELECT pg_temp.assert_raises('d: … nor rejected',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r2'), false, NULL, 'Tarde')$q$, '22023', 'solicitud_decidida');
SELECT pg_temp.assert_raises('d: a rejected request cannot be approved',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r3'), true)$q$, '22023', 'solicitud_decidida');
SELECT pg_temp.assert_eq('d: the inbox keeps only the undecided requests',
  $q$SELECT pg_temp.pend()$q$, 'Zzrp Ced,Zzrp Diecisiete,Zzrp Marco');
RESET ROLE;
SELECT pg_temp.assert_eq('d: a second decision changed nothing', $q$SELECT (pg_temp.foto() = pg_temp.ctx('foto2'))::text$q$, 'true');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('d: the director of campus 2 decides their own campus''s request',
  $q$SELECT pg_temp.decidir(pg_temp.sid('r6'), true) ->> 'estado'$q$, 'aprobada');

-- ── e. anon ──────────────────────────────────────────────────────────

RESET ROLE;
SELECT pg_temp.guardar_ctx('foto3', $q$SELECT pg_temp.foto()$q$);
SET LOCAL ROLE anon;
SELECT pg_temp.as_anon();
SELECT pg_temp.assert_raises('e: anon cannot ask',
  $q$SELECT public.estudiantes_registro_padre_solicitar(
       pg_temp.datos('Zzrp Anon', 'Hijo', 'Masculino', (pg_temp.f() - interval '13 years')::date, 1), NULL)$q$, '42501');
SELECT pg_temp.assert_raises('e: anon cannot list', $q$SELECT public.estudiantes_registro_padre_pendientes(NULL)$q$, '42501');
SELECT pg_temp.assert_raises('e: anon cannot decide',
  $q$SELECT public.estudiantes_registro_padre_decidir(pg_temp.sid('r4'), false, NULL, 'No', NULL)$q$, '42501');
RESET ROLE;
SELECT pg_temp.assert_eq('e: anon changed nothing', $q$SELECT (pg_temp.foto() = pg_temp.ctx('foto3'))::text$q$, 'true');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_rp_failures);
END;
$$;
