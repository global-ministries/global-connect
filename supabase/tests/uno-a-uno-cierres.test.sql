-- T13d-5 (odd/tasks/uno-a-uno.md) — the data «Mis 1 a 1» was missing
-- (migration 20261201120000_uno_a_uno_cierres.sql).
--
-- Covers:
--   S13.2  mis_acuerdos gives reabierto_en / reabierto_por: who returned an
--          acuerdo to pendiente and when (from cumplido and from descartado),
--          kept when it is marked cumplido again, empty when never reopened;
--          the leader side (both spouses) and the dirigido side read it; a
--          non-participant, a current leader of the dirigido who did not take
--          part, no session and anon read nothing.
--   S13.18 mis_dirigidos gives conyuge_lider: the caller's own spouse
--          ({id, nombre, apellido}) when that spouse also leads that dirigido,
--          null when the spouse does not lead that one (MA → VZ), when the
--          spouse leads nobody (MY) and when the caller has no spouse (CO).
--   S13.5 / S13.7  mis_lideres() lists who leads the caller today: a GDV
--          couple (each with the other as conyuge_id), a GDV leader whose
--          spouse does not lead the caller (no conyuge_id), Dream Team
--          coordinador and director, The Living Room leader, director de
--          etapa, director general and the pastor line; never the caller's
--          spouse (MY leads in MX's equipo); empty for whoever nobody leads,
--          without a session; anon cannot call it.
--   R      for every fixture user Y, mis_lideres() as Y is exactly the X with
--          Y in uno_a_uno_dirigidos_de(X), with the same contextos.
--          Known: uno_a_uno_relaciones has no The Living Room source (TL → MX
--          is missing there); mis_lideres adds it, so the equality holds.
--   S19    uno_a_uno_reprogramar keeps the place when p_lugar is left out or
--          null, replaces it (trimmed) with a text, clears it with '' or
--          blanks, accepts the same long place agendar accepts; the leader's
--          spouse may change it; the dirigido side, a stranger, no session, a
--          past or null date, an unknown id and a realizado 1:1 are refused
--          and neither the date nor the place change; the reminder is reset.
--   Prev   mis_acuerdos, mis_dirigidos keep their previous columns, names and
--          order with the new ones at the end and the same values;
--          reprogramar with its old positional call behaves as before.
--   P      catalog: one definition per function (no overload left),
--          privileges, security definer with search_path, no PUBLIC execute,
--          the default of p_lugar.
--
-- Same harness as uno-a-uno-acuerdos.test.sql. Run against STAGING inside
-- BEGIN…ROLLBACK; the last statement is a SELECT of the failing cases (0 = all
-- ok). Before the migration every case fails (RED) instead of aborting.
--
-- Identities (usuario n = auth n, apellido = label; campus C1 is new):
--   1 MA, 2 MB  married, both Líder of GDV G1 → lead MX; MA also Líder of G2
--               → leads VZ (MB does not)
--   3 MX        Miembro of G1, voluntario in equipo E, miembro of The Living
--               Room group T1; married to MY
--   4 MY        lider in equipo E → leads VZ (never MX, her spouse)
--   5 CO        coordinador of E → leads MX, MY, VZ
--   6 DR        director of E (root equipo, campus C1) → leads CO, MX, MY, VZ
--   7 DE        director de etapa of S1 with G1 → leads MA, MB
--   8 DG        director general of S1 (campus C1) → leads DE
--   9 PAS       pastor, campus C1 → his line: DR and DG
--  10 TL        lider of The Living Room group T1 → leads MX
--  11 VZ        voluntario in E, Miembro of G2
--  12 EX        nobody's leader nor dirigido
--
-- 1:1s:
--   k1 MA+MB → MX realizado with acuerdos A1 A2 A3
--   k2 MA+MB → MX agendado at 'Café'
--   k3 MA → VZ agendado (for the long place)

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_u13e_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_u13e_labels (id uuid PRIMARY KEY, label text NOT NULL, auth_id uuid NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE t_u13e_ids (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
CREATE TEMP TABLE t_u13e_inversa (lider_id uuid, dirigido_id uuid, contextos text[]) ON COMMIT DROP;
GRANT INSERT, SELECT ON t_u13e_failures TO authenticated, anon;
GRANT SELECT ON t_u13e_labels TO authenticated, anon;
GRANT INSERT, SELECT ON t_u13e_ids TO authenticated, anon;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_u13e_failures(case_name) VALUES (p_case || ': ' || p_detail);
$$;

-- Runs a query that returns one scalar and compares its text form.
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

CREATE OR REPLACE FUNCTION pg_temp.assert_ok(p_case text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'expected success, got error ' || SQLSTATE || ' ' || SQLERRM);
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

-- Runs a query that returns one uuid and keeps it under p_key for later cases.
CREATE OR REPLACE FUNCTION pg_temp.capture(p_case text, p_key text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_id uuid;
BEGIN
  EXECUTE p_sql INTO v_id;
  IF v_id IS NULL THEN
    PERFORM pg_temp.fail(p_case, 'expected an id, got NULL');
  ELSE
    INSERT INTO t_u13e_ids (k, id) VALUES (p_key, v_id);
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'expected an id, got error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.k(p_key text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13e_ids WHERE k = p_key;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_auth_id uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', '', true),
         set_config('request.jwt.claim.sub', p_auth_id::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_nobody() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', '', true),
         set_config('request.jwt.claim.sub', '', true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- Fixture ids: kind picks the 4th uuid group, n the last 12 hex digits.
CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('d3d15000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN '8001' WHEN 'us' THEN '8002' WHEN 'sg' THEN '8003'
                       WHEN 'sl' THEN '8004' WHEN 'gr' THEN '8005' WHEN 'te' THEN '8006'
                       WHEN 'eq' THEN '8007' WHEN 'ro' THEN '8008' WHEN 'sv' THEN '8009'
                       WHEN 'ca' THEN '800b' WHEN 'eg' THEN '800c' WHEN 'xx' THEN '800a' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.a(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT auth_id FROM t_u13e_labels WHERE label = p_label;
$$;

CREATE OR REPLACE FUNCTION pg_temp.u(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13e_labels WHERE label = p_label;
$$;

-- The label of a usuario id; '?' for a non-fixture person, '-' for null.
CREATE OR REPLACE FUNCTION pg_temp.l(p_id uuid) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN p_id IS NULL THEN '-' ELSE coalesce((SELECT label FROM t_u13e_labels WHERE id = p_id), '?') END;
$$;

-- `reabierto_por|reabierto_en set` of one acuerdo as the session reads it
-- from mis_acuerdos(); NULL when the session does not read it.
CREATE OR REPLACE FUNCTION pg_temp.reab_txt(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT pg_temp.l(x.reabierto_por) || '|' || (x.reabierto_en IS NOT NULL)::text
    INTO v
    FROM public.mis_acuerdos() x
   WHERE x.id = p_id;
  RETURN v;
END;
$$;

-- `texto|estado|editado_por|mi_lado|lideres` of one acuerdo from mis_acuerdos() (the previous columns).
CREATE OR REPLACE FUNCTION pg_temp.prev_ac_txt(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT x.texto || '|' || x.estado || '|' || pg_temp.l(x.editado_por) || '|' || x.mi_lado || '|'
         || (SELECT string_agg(e ->> 'apellido', '+' ORDER BY (e ->> 'apellido') COLLATE "C") FROM jsonb_array_elements(x.lideres) e)
    INTO v
    FROM public.mis_acuerdos() x
   WHERE x.id = p_id;
  RETURN v;
END;
$$;

-- How many acuerdos of one 1:1 the session reads from mis_acuerdos().
CREATE OR REPLACE FUNCTION pg_temp.ac_n(p_uno uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT count(*)::text INTO v FROM public.mis_acuerdos() x WHERE x.uno_a_uno_id = p_uno;
  RETURN v;
END;
$$;

-- `DIRIGIDO>conyuge_id~conyuge_lider, …` of mis_dirigidos() for the session.
CREATE OR REPLACE FUNCTION pg_temp.mis_dir_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(pg_temp.l(d.usuario_id) || '>' || pg_temp.l(d.conyuge_id) || '~'
                             || pg_temp.l((d.conyuge_lider ->> 'id')::uuid),
                             ', ' ORDER BY pg_temp.l(d.usuario_id) COLLATE "C"), '')
    INTO v
    FROM public.mis_dirigidos() d;
  RETURN v;
END;
$$;

-- `LIDER[contexto|…]>conyuge_id, …` of mis_lideres() for the session.
CREATE OR REPLACE FUNCTION pg_temp.lideres_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(pg_temp.l(m.usuario_id) || '[' || array_to_string(m.contextos, '|') || ']'
                             || CASE WHEN m.conyuge_id IS NULL THEN '' ELSE '>' || pg_temp.l(m.conyuge_id) END,
                             ', ' ORDER BY pg_temp.l(m.usuario_id) COLLATE "C"), '')
    INTO v
    FROM public.mis_lideres() m;
  RETURN v;
END;
$$;

-- As postgres: the fixture users whose mis_lideres() (without conyuge_id)
-- differs from the inverse of uno_a_uno_dirigidos_de over t_u13e_inversa;
-- '' = every one agrees. Each line `LABEL: mis_lideres ≠ inverse`.
CREATE OR REPLACE FUNCTION pg_temp.diferencias_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_label record;
  v_mis text;
  v_inv text;
  v_out text := '';
BEGIN
  FOR v_label IN SELECT label, auth_id, id FROM t_u13e_labels ORDER BY label COLLATE "C" LOOP
    PERFORM pg_temp.as_persona(v_label.auth_id);
    SELECT coalesce(string_agg(pg_temp.l(m.usuario_id) || '[' || array_to_string(m.contextos, '|') || ']',
                               ', ' ORDER BY pg_temp.l(m.usuario_id) COLLATE "C"), '')
      INTO v_mis FROM public.mis_lideres() m;
    SELECT coalesce(string_agg(pg_temp.l(i.lider_id) || '[' || array_to_string(i.contextos, '|') || ']',
                               ', ' ORDER BY pg_temp.l(i.lider_id) COLLATE "C"), '')
      INTO v_inv FROM t_u13e_inversa i WHERE i.dirigido_id = v_label.id;
    IF v_mis IS DISTINCT FROM v_inv THEN
      v_out := v_out || v_label.label || ': ' || v_mis || ' ≠ ' || v_inv || '; ';
    END IF;
  END LOOP;
  PERFORM pg_temp.as_nobody();
  RETURN v_out;
END;
$$;

-- `lugar|fecha moved past p_after` of one 1:1 as the session reads it from mis_uno_a_uno().
CREATE OR REPLACE FUNCTION pg_temp.cita_txt(p_id uuid, p_after interval) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT CASE WHEN x.lugar IS NULL THEN '-' WHEN char_length(x.lugar) > 20 THEN 'len' || char_length(x.lugar) ELSE x.lugar END
         || '|' || (x.fecha_hora > now() + p_after)::text
    INTO v
    FROM public.mis_uno_a_uno() x
   WHERE x.id = p_id;
  RETURN v;
END;
$$;

-- Since 20261003110000 new postgres functions carry no PUBLIC EXECUTE, and these helpers run under SET LOCAL ROLE.
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO PUBLIC;

-- Fixtures (as postgres, before any role switch) ----------------------------

SELECT pg_temp.assert_ok('fixture: t_u13e_labels', $q$
INSERT INTO t_u13e_labels (id, label, auth_id)
SELECT pg_temp.id('us', n::int), l, pg_temp.id('au', n::int)
  FROM unnest(ARRAY['MA', 'MB', 'MX', 'MY', 'CO', 'DR', 'DE', 'DG', 'PAS', 'TL', 'VZ', 'EX']) WITH ORDINALITY AS t(l, n)
$q$);

SELECT pg_temp.assert_ok('fixture: auth.users', $q$
INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'u13e-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 12) AS n
$q$);

SELECT pg_temp.assert_ok('fixture: public.usuarios', $q$
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT l.id, pg_temp.id('au', n), 'ZZ U13e', l.label, 'u13e-' || n || '@example.test', 'Casado', 'Otro'
  FROM generate_series(1, 12) AS n
  JOIN t_u13e_labels l ON l.id = pg_temp.id('us', n)
$q$);

SELECT pg_temp.assert_ok('fixture: public.relaciones_usuarios', $q$
INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion) VALUES
  (pg_temp.u('MA'), pg_temp.u('MB'), 'conyuge'),
  (pg_temp.u('MY'), pg_temp.u('MX'), 'conyuge')
$q$);

-- A new campus: no real pastor shares it, so the pastor line holds fixtures only.
SELECT pg_temp.assert_ok('fixture: public.campus', $q$
INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ U13e C1', 'ZZU13E1')
$q$);
SELECT pg_temp.assert_ok('fixture: public.usuario_campus', $q$
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.u(l), pg_temp.id('ca', 1), true
  FROM unnest(ARRAY['PAS', 'DR', 'DG', 'TL', 'MX']) AS t(l)
$q$);

SELECT pg_temp.assert_ok('fixture: public.segmentos', $q$
INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ U13e S1')
$q$);

SELECT pg_temp.assert_ok('fixture: public.temporadas', $q$
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ U13e activa', '2026-01-01', '2027-12-31', true, 'activa')
$q$);

SELECT pg_temp.assert_ok('fixture: public.grupos', $q$
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gr', 1), 'ZZ U13e G1', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false),
  (pg_temp.id('gr', 2), 'ZZ U13e G2', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false)
$q$);

SELECT pg_temp.assert_ok('fixture: public.grupo_miembros', $q$
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.u('MA'), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.u('MB'), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.u('MX'), 'Miembro', NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.u('MA'), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.u('VZ'), 'Miembro', NULL, 'activo')
$q$);

SELECT pg_temp.assert_ok('fixture: public.segmento_lideres', $q$
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.u('DE'), 'director_etapa')
$q$);

SELECT pg_temp.assert_ok('fixture: public.director_etapa_grupos', $q$
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1))
$q$);

SELECT pg_temp.assert_ok('fixture: public.director_general_segmentos', $q$
INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.u('DG'), pg_temp.id('sg', 1), 'segmento')
$q$);

-- E: a root equipo of Dream Team. Experiencia > The Living Room > «Grupos de Chicas»: The
-- Living Room as in uno-a-uno-dirigidos-tlr.test.sql. estudiantes_grupos_validar needs the
-- sub-área label «Grupos de Chicas» / «Grupos de Chicos» (estudiantes_es_subarea_grupos) under
-- a the_living_room ámbito, and estudiantes_grupo_lideres_validar a rol labelled «lider».
SELECT pg_temp.assert_ok('fixture: public.dream_team_equipos', $q$
INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'dps', NULL, 'ZZ U13e E', true),
  (pg_temp.id('eq', 2), 'experiencia', NULL, 'ZZ U13e Experiencia', true),
  (pg_temp.id('eq', 3), 'the_living_room', pg_temp.id('eq', 2), 'ZZ U13e The Living Room', true),
  (pg_temp.id('eq', 4), 'the_living_room', pg_temp.id('eq', 3), 'Grupos de Chicas', true)
$q$);

SELECT pg_temp.assert_ok('fixture: public.dream_team_roles', $q$
INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 1), 'ZZ U13e director', 'director'),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 1), 'ZZ U13e coordinador', 'coordinador'),
  (pg_temp.id('ro', 3), pg_temp.id('eq', 1), 'ZZ U13e lider', 'lider'),
  (pg_temp.id('ro', 4), pg_temp.id('eq', 1), 'ZZ U13e voluntario', 'voluntario'),
  (pg_temp.id('ro', 5), pg_temp.id('eq', 4), 'lider', 'lider')
$q$);

SELECT pg_temp.assert_ok('fixture: public.dream_team_servicios', $q$
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
  (pg_temp.id('sv', 1), pg_temp.u('DR'), pg_temp.id('eq', 1), pg_temp.id('ro', 1), 'activo'),
  (pg_temp.id('sv', 2), pg_temp.u('CO'), pg_temp.id('eq', 1), pg_temp.id('ro', 2), 'activo'),
  (pg_temp.id('sv', 3), pg_temp.u('MY'), pg_temp.id('eq', 1), pg_temp.id('ro', 3), 'activo'),
  (pg_temp.id('sv', 4), pg_temp.u('MX'), pg_temp.id('eq', 1), pg_temp.id('ro', 4), 'activo'),
  (pg_temp.id('sv', 5), pg_temp.u('VZ'), pg_temp.id('eq', 1), pg_temp.id('ro', 4), 'activo'),
  (pg_temp.id('sv', 6), pg_temp.u('TL'), pg_temp.id('eq', 4), pg_temp.id('ro', 5), 'activo')
$q$);

SELECT pg_temp.assert_ok('fixture: public.estudiantes_grupos', $q$
INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio, activo) VALUES
  (pg_temp.id('eg', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 4), 'ZZ U13e T1', NULL, true)
$q$);
SELECT pg_temp.assert_ok('fixture: public.estudiantes_grupo_lideres', $q$
INSERT INTO public.estudiantes_grupo_lideres (grupo_id, servicio_id, desde, hasta) VALUES
  (pg_temp.id('eg', 1), pg_temp.id('sv', 6), timestamptz '2026-01-01 12:00+00', NULL)
$q$);
SELECT pg_temp.assert_ok('fixture: public.estudiantes_grupo_miembros', $q$
INSERT INTO public.estudiantes_grupo_miembros (grupo_id, persona_id, estado, activo) VALUES
  (pg_temp.id('eg', 1), pg_temp.u('MX'), 'miembro', true)
$q$);

SELECT pg_temp.assert_ok('fixture: public.usuario_roles', $q$
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.u('PAS'), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'pastor'
ON CONFLICT DO NOTHING
$q$);

-- The inverse of the rule, once: who each fixture user leads.
SELECT pg_temp.assert_ok('fixture: t_u13e_inversa', $q$
INSERT INTO t_u13e_inversa (lider_id, dirigido_id, contextos)
SELECT x.id, d.usuario_id, d.contextos
  FROM t_u13e_labels x
  CROSS JOIN LATERAL public.uno_a_uno_dirigidos_de(x.id) d
$q$);

-- ── P. catalog (as postgres) ────────────────────────────────────────

SELECT pg_temp.assert_eq('P: one definition each (no overload left), privileges (anon/authenticated/service_role), definer and search_path', $q$
  SELECT string_agg(p.proname || '(' || oidvectortypes(p.proargtypes) || '):' ||
           has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/' ||
           has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/' ||
           has_function_privilege('service_role', p.oid, 'EXECUTE')::text || '/' ||
           p.prosecdef::text || '/' ||
           coalesce(array_to_string(p.proconfig, ';'), '-'), ',' ORDER BY p.proname::text COLLATE "C")
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('mis_acuerdos', 'mis_dirigidos', 'mis_lideres', 'uno_a_uno_reprogramar')
$q$, 'mis_acuerdos():false/true/true/true/search_path=public,'
  || 'mis_dirigidos():false/true/true/true/search_path=public,'
  || 'mis_lideres():false/true/true/true/search_path=public,'
  || 'uno_a_uno_reprogramar(uuid, timestamp with time zone, text):false/true/true/true/search_path=public');

SELECT pg_temp.assert_eq('P: no PUBLIC execute on any of them', $q$
  SELECT count(*)::text
    FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('mis_acuerdos', 'mis_dirigidos', 'mis_lideres', 'uno_a_uno_reprogramar')
     AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
$q$, '0');

SELECT pg_temp.assert_eq('Prev + S13.2: mis_acuerdos keeps its columns in order and adds reabierto_en, reabierto_por at the end', $q$
  SELECT pg_get_function_result('public.mis_acuerdos()'::regprocedure)
$q$, 'TABLE(id uuid, uno_a_uno_id uuid, fecha_hora timestamp with time zone, mi_lado text, lideres jsonb, '
  || 'dirigidos jsonb, orden integer, texto text, responsables jsonb, fecha_limite date, estado text, vencido boolean, '
  || 'editado_en timestamp with time zone, cumplido_en timestamp with time zone, descartado_en timestamp with time zone, '
  || 'motivo_descarte text, editado_por uuid, reabierto_en timestamp with time zone, reabierto_por uuid)');

SELECT pg_temp.assert_eq('Prev + S13.18: mis_dirigidos keeps its columns in order and adds conyuge_lider at the end', $q$
  SELECT pg_get_function_result('public.mis_dirigidos()'::regprocedure)
$q$, 'TABLE(usuario_id uuid, nombre text, apellido text, conyuge_id uuid, contextos text[], conyuge_lider jsonb)');

SELECT pg_temp.assert_eq('P: mis_lideres returns one row per leader with their spouse', $q$
  SELECT pg_get_function_result('public.mis_lideres()'::regprocedure)
$q$, 'TABLE(usuario_id uuid, nombre text, apellido text, contextos text[], conyuge_id uuid)');

SELECT pg_temp.assert_eq('P: reprogramar takes p_lugar last, null by default', $q$
  SELECT pg_get_function_arguments('public.uno_a_uno_reprogramar(uuid, timestamptz, text)'::regprocedure)
$q$, 'p_id uuid, p_fecha_hora timestamp with time zone, p_lugar text DEFAULT NULL::text');

-- ── R. mis_lideres is the inverse of the rule (as postgres) ─────────

SELECT pg_temp.assert_eq('R: for every fixture user, mis_lideres is exactly who has them in uno_a_uno_dirigidos_de, with the same contextos',
  $q$SELECT pg_temp.diferencias_txt()$q$, '');
SELECT pg_temp.assert_eq('R: the inverse is not empty (GDV couple, Dream Team, The Living Room, etapa, general, pastor line)', $q$
  SELECT count(DISTINCT i.dirigido_id)::text FROM t_u13e_inversa i$q$, '9');
SELECT pg_temp.assert_eq('Known: uno_a_uno_relaciones has no The Living Room source (no TL → MX row)', $q$
  SELECT count(*)::text FROM public.uno_a_uno_relaciones() r WHERE r.lider_id = pg_temp.u('TL') AND r.dirigido_id = pg_temp.u('MX')$q$, '0');
SELECT pg_temp.assert_eq('Known: uno_a_uno_dirigidos_de(TL) holds MX through The Living Room', $q$
  SELECT array_to_string(i.contextos, '|') FROM t_u13e_inversa i WHERE i.lider_id = pg_temp.u('TL') AND i.dirigido_id = pg_temp.u('MX')$q$,
  'Estudiantes: ZZ U13e T1');

-- ── S13.5 / S13.7 mis_lideres per person ────────────────────────────

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('MX'));
SELECT pg_temp.assert_eq('S13.5: MX is led by a GDV couple (together), a coordinador, a director and The Living Room; never by MY, his spouse',
  $q$SELECT pg_temp.lideres_txt()$q$,
  'CO[Dream Team: ZZ U13e E], DR[Dream Team: ZZ U13e E], MA[GDV: ZZ U13e G1]>MB, MB[GDV: ZZ U13e G1]>MA, TL[Estudiantes: ZZ U13e T1]');
SELECT pg_temp.assert_eq('S13.5: mis_lideres gives nombre and apellido', $q$
  SELECT nombre || ' ' || apellido FROM public.mis_lideres() WHERE usuario_id = pg_temp.u('CO')$q$, 'ZZ U13e CO');

SELECT pg_temp.as_persona(pg_temp.a('VZ'));
SELECT pg_temp.assert_eq('S13.5: a GDV leader whose spouse does not lead VZ comes alone; MY leads VZ without MX',
  $q$SELECT pg_temp.lideres_txt()$q$,
  'CO[Dream Team: ZZ U13e E], DR[Dream Team: ZZ U13e E], MA[GDV: ZZ U13e G2], MY[Dream Team: ZZ U13e E]');

SELECT pg_temp.as_persona(pg_temp.a('MY'));
SELECT pg_temp.assert_eq('S13.5: MY is led by the coordinador and the director of E', $q$SELECT pg_temp.lideres_txt()$q$,
  'CO[Dream Team: ZZ U13e E], DR[Dream Team: ZZ U13e E]');

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_eq('S13.5: a GDV leader is led by the director de etapa; never by MB, her spouse', $q$SELECT pg_temp.lideres_txt()$q$,
  'DE[Director de etapa: ZZ U13e S1]');

SELECT pg_temp.as_persona(pg_temp.a('DE'));
SELECT pg_temp.assert_eq('S13.5: the director de etapa is led by the director general', $q$SELECT pg_temp.lideres_txt()$q$,
  'DG[Director general: ZZ U13e S1]');

SELECT pg_temp.as_persona(pg_temp.a('DG'));
SELECT pg_temp.assert_eq('S13.5: the director general is led by the pastor line', $q$SELECT pg_temp.lideres_txt()$q$, 'PAS[Pastor]');

SELECT pg_temp.as_persona(pg_temp.a('DR'));
SELECT pg_temp.assert_eq('S13.5: the director of a dirección is led by the pastor line', $q$SELECT pg_temp.lideres_txt()$q$, 'PAS[Pastor]');

SELECT pg_temp.as_persona(pg_temp.a('EX'));
SELECT pg_temp.assert_eq('S13.7: nobody leads EX: empty', $q$SELECT pg_temp.lideres_txt()$q$, '');

SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_eq('S13.7: nobody leads the pastor: empty', $q$SELECT pg_temp.lideres_txt()$q$, '');

SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_eq('S13.7: no session: mis_lideres is empty', $q$SELECT pg_temp.lideres_txt()$q$, '');

-- ── S13.18 mis_dirigidos with the caller's spouse ───────────────────

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_eq('S13.18: MA leads MX with MB (her spouse joins) and VZ alone (MB does not lead VZ)', $q$SELECT pg_temp.mis_dir_txt()$q$,
  'MX>-~MB, VZ>-~-');
SELECT pg_temp.assert_eq('S13.18: conyuge_lider is {id, nombre, apellido} of the spouse', $q$
  SELECT d.conyuge_lider::text FROM public.mis_dirigidos() d WHERE d.usuario_id = pg_temp.u('MX')$q$,
  jsonb_build_object('id', pg_temp.id('us', 2), 'nombre', 'ZZ U13e', 'apellido', 'MB')::text);

SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.assert_eq('S13.18: MB leads MX with MA', $q$SELECT pg_temp.mis_dir_txt()$q$, 'MX>-~MA');

SELECT pg_temp.as_persona(pg_temp.a('MY'));
SELECT pg_temp.assert_eq('S13.18: MY has a spouse who leads nobody: no conyuge_lider', $q$SELECT pg_temp.mis_dir_txt()$q$, 'VZ>-~-');

SELECT pg_temp.as_persona(pg_temp.a('CO'));
SELECT pg_temp.assert_eq('Prev + S13.18: CO (no spouse) keeps conyuge_id of the couple he leads and has no conyuge_lider', $q$SELECT pg_temp.mis_dir_txt()$q$,
  'MX>MY~-, MY>MX~-, VZ>-~-');
SELECT pg_temp.assert_eq('Prev: mis_dirigidos keeps nombre, apellido and contextos', $q$
  SELECT d.nombre || ' ' || d.apellido || ' ' || array_to_string(d.contextos, '|') FROM public.mis_dirigidos() d WHERE d.usuario_id = pg_temp.u('VZ')$q$,
  'ZZ U13e VZ Dream Team: ZZ U13e E');

SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_eq('S13.18: no session: mis_dirigidos is empty', $q$SELECT pg_temp.mis_dir_txt()$q$, '');

-- ── S13.2 reabierto (k1: MA+MB → MX) ────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.capture('fixture k1', 'k1', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 day', p_resumen => 'R1',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'uno'), jsonb_build_object('texto', 'dos'),
                                           jsonb_build_object('texto', 'tres')))$q$);
SELECT pg_temp.capture('fixture A1', 'A1', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k1') AND m.orden = 1$q$);
SELECT pg_temp.capture('fixture A2', 'A2', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k1') AND m.orden = 2$q$);
SELECT pg_temp.capture('fixture A3', 'A3', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k1') AND m.orden = 3$q$);

SELECT pg_temp.assert_eq('S13.2: a new acuerdo has no reabierto', $q$SELECT pg_temp.reab_txt(pg_temp.k('A1'))$q$, '-|false');

SELECT pg_temp.assert_ok('fixture: MA marks A1 cumplido', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$);
SELECT pg_temp.assert_eq('S13.2: a cumplido never reopened has no reabierto', $q$SELECT pg_temp.reab_txt(pg_temp.k('A1'))$q$, '-|false');
SELECT pg_temp.assert_ok('fixture: MA discards A2', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A2'), 'descartado', 'ya no')$q$);
SELECT pg_temp.assert_ok('fixture: MA reopens A2', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A2'), 'pendiente')$q$);

SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.assert_ok('fixture: MB (the spouse on the leader side) reopens A1', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'pendiente')$q$);
SELECT pg_temp.assert_eq('S13.2: the leader side reads who reopened a cumplido (MB) and when', $q$SELECT pg_temp.reab_txt(pg_temp.k('A1'))$q$, 'MB|true');
SELECT pg_temp.assert_eq('S13.2: the leader side reads who reopened a descartado (MA) and when', $q$SELECT pg_temp.reab_txt(pg_temp.k('A2'))$q$, 'MA|true');
SELECT pg_temp.assert_eq('S13.2: never reopened: empty', $q$SELECT pg_temp.reab_txt(pg_temp.k('A3'))$q$, '-|false');

SELECT pg_temp.as_persona(pg_temp.a('MX'));
SELECT pg_temp.assert_eq('S13.2: the dirigido side reads who reopened A1 and when', $q$SELECT pg_temp.reab_txt(pg_temp.k('A1'))$q$, 'MB|true');
SELECT pg_temp.assert_eq('S13.2: the dirigido side reads who reopened A2 and when', $q$SELECT pg_temp.reab_txt(pg_temp.k('A2'))$q$, 'MA|true');
SELECT pg_temp.assert_eq('Prev: the dirigido reads the previous columns as before', $q$SELECT pg_temp.prev_ac_txt(pg_temp.k('A2'))$q$,
  'dos|pendiente|-|dirigido|MA+MB');

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_ok('fixture: MA marks A1 cumplido again', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$);
SELECT pg_temp.assert_eq('S13.2: the reabierto mark stays when it is marked cumplido again', $q$SELECT pg_temp.reab_txt(pg_temp.k('A1'))$q$, 'MB|true');
SELECT pg_temp.assert_eq('Prev: the leader side reads the previous columns as before', $q$SELECT pg_temp.prev_ac_txt(pg_temp.k('A1'))$q$,
  'uno|cumplido|-|lider|MA+MB');

SELECT pg_temp.as_persona(pg_temp.a('EX'));
SELECT pg_temp.assert_eq('S13.2: a non-participant reads none of those acuerdos', $q$SELECT pg_temp.ac_n(pg_temp.k('k1'))$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('CO'));
SELECT pg_temp.assert_eq('S13.2: a current leader of MX who did not take part reads none of them', $q$SELECT pg_temp.ac_n(pg_temp.k('k1'))$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('MY'));
SELECT pg_temp.assert_eq('S13.2: the dirigido''s spouse who did not take part reads none of them', $q$SELECT pg_temp.ac_n(pg_temp.k('k1'))$q$, '0');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_eq('S13.2: no session reads none of them', $q$SELECT pg_temp.ac_n(pg_temp.k('k1'))$q$, '0');

-- ── S19 reprogramar with a new place (k2: MA+MB → MX at 'Café') ─────

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.capture('fixture k2', 'k2', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() + interval '1 day', p_lugar => 'Café')$q$);

SELECT pg_temp.assert_ok('Prev: the old positional call still moves the date', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '3 days')$q$);
SELECT pg_temp.assert_eq('Prev/S19: left out, the place stays', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '2 days')$q$, 'Café|true');

SELECT pg_temp.assert_ok('S19: p_lugar null keeps the place', $q$
  SELECT public.uno_a_uno_reprogramar(p_id => pg_temp.k('k2'), p_fecha_hora => now() + interval '4 days', p_lugar => NULL)$q$);
SELECT pg_temp.assert_eq('S19: null kept the place and moved the date', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '3 days')$q$, 'Café|true');

SELECT pg_temp.assert_ok('S19: a new place replaces it, trimmed', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '5 days', '  Salón Waumba  ')$q$);
SELECT pg_temp.assert_eq('S19: the new place, trimmed', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '4 days')$q$, 'Salón Waumba|true');

SELECT pg_temp.as_persona(pg_temp.a('MX'));
SELECT pg_temp.assert_eq('S19: the dirigido side reads the new place and date', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '4 days')$q$, 'Salón Waumba|true');
SELECT pg_temp.assert_raises('S19: the dirigido side cannot reprogram nor change the place', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '9 days', 'Otro')$q$, '42501');
SELECT pg_temp.assert_eq('S19: the refused dirigido call changed nothing', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '8 days')$q$, 'Salón Waumba|false');

SELECT pg_temp.as_persona(pg_temp.a('EX'));
SELECT pg_temp.assert_raises('S19: a stranger cannot reprogram', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '9 days', 'Otro')$q$, '42501');

SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_raises('S19: no session cannot reprogram', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '9 days', 'Otro')$q$, '42501');

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_raises('S19: a past date is refused even with a new place', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() - interval '1 minute', 'Otro')$q$, '22023');
SELECT pg_temp.assert_raises('S19: a null date is refused even with a new place', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), NULL, 'Otro')$q$, '22023');
SELECT pg_temp.assert_raises('S19: an unknown 1:1 is refused', format($q$
  SELECT public.uno_a_uno_reprogramar(%L, now() + interval '9 days', 'Otro')$q$, pg_temp.id('xx', 1)), 'P0002');
SELECT pg_temp.assert_raises('S19: a realizado 1:1 cannot be reprogrammed nor moved', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k1'), now() + interval '9 days', 'Otro')$q$, '22023');
SELECT pg_temp.assert_eq('S19: the refused calls changed neither the place nor the date', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '8 days')$q$, 'Salón Waumba|false');
SELECT pg_temp.assert_eq('S19: the realizado 1:1 kept no place', $q$SELECT pg_temp.cita_txt(pg_temp.k('k1'), interval '-2 days')$q$, '-|true');

SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.assert_ok('S19: the spouse on the leader side may change the place', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '6 days', 'Casa')$q$);
SELECT pg_temp.assert_eq('S19: the spouse''s place', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '5 days')$q$, 'Casa|true');

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_ok('S19: an empty text clears the place', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '7 days', '')$q$);
SELECT pg_temp.assert_eq('S19: cleared', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '6 days')$q$, '-|true');
SELECT pg_temp.assert_ok('fixture: a place again', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '8 days', 'Café')$q$);
SELECT pg_temp.assert_ok('S19: a blank text clears the place too', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '9 days', '   ')$q$);
SELECT pg_temp.assert_eq('S19: cleared by blanks', $q$SELECT pg_temp.cita_txt(pg_temp.k('k2'), interval '8 days')$q$, '-|true');

SELECT pg_temp.capture('fixture k3: agendar takes a 500-character place', 'k3', $q$
  SELECT public.uno_a_uno_agendar(pg_temp.u('VZ'), now() + interval '1 day', repeat('a', 500))$q$);
SELECT pg_temp.assert_ok('S19: reprogramar takes the same long place agendar takes', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k3'), now() + interval '2 days', repeat('b', 500))$q$);
SELECT pg_temp.assert_eq('S19: the long place is stored', $q$SELECT pg_temp.cita_txt(pg_temp.k('k3'), interval '1 day')$q$, 'len500|true');

RESET ROLE;

SELECT pg_temp.assert_ok('fixture: the reminder of k2 went out', $q$
  UPDATE public.uno_a_uno SET recordatorio_enviado_en = now() WHERE id = pg_temp.k('k2')$q$);

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_ok('Prev: reprogramar with a new place', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '10 days', 'Café')$q$);
RESET ROLE;

SELECT pg_temp.assert_eq('Prev: reprogramar still resets the reminder', $q$
  SELECT (recordatorio_enviado_en IS NULL)::text FROM public.uno_a_uno WHERE id = pg_temp.k('k2')$q$, 'true');

-- ── anon ────────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_raises('P: anon cannot call mis_lideres', $q$SELECT count(*) FROM public.mis_lideres()$q$, '42501');
SELECT pg_temp.assert_raises('P: anon cannot call mis_acuerdos', $q$SELECT count(*) FROM public.mis_acuerdos()$q$, '42501');
SELECT pg_temp.assert_raises('P: anon cannot call mis_dirigidos', $q$SELECT count(*) FROM public.mis_dirigidos()$q$, '42501');
SELECT pg_temp.assert_raises('P: anon cannot call reprogramar', $q$
  SELECT public.uno_a_uno_reprogramar(pg_temp.k('k2'), now() + interval '9 days', 'Otro')$q$, '42501');
RESET ROLE;

-- Nothing above touched a real row: every persona of every fixture 1:1 is a fixture.
SELECT pg_temp.assert_eq('fixture: 1:1 people are fixtures only', $q$
  SELECT count(*)::text FROM public.uno_a_uno_personas p
   WHERE p.uno_a_uno_id IN (SELECT id FROM t_u13e_ids)
     AND p.usuario_id NOT IN (SELECT id FROM t_u13e_labels)
$q$, '0');

SELECT count(*) AS failing_cases, coalesce(string_agg(case_name, E'\n'), 'all cases ok') AS detail
  FROM t_u13e_failures;

ROLLBACK;
