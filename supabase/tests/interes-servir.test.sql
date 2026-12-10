-- T2 (odd/tasks/recien-llegados.md, S5) — «Quiero servir»: the person's
-- request, the Dream Team director's inbox and the hand-off to DPS,
-- Estudiantes or Niños (20261208380000_interes_servir.sql).
--
-- Covers:
--   a. The four ministry nodes exist and the anclas resolve them; the table has
--      RLS on, no policy and no client privilege; the seven RPCs run for
--      authenticated only (not anon, not PUBLIC), the five helpers for no API
--      role; all twelve are SECURITY DEFINER with an empty search_path and one
--      signature; the áreas are the active direct children of DPS, Dirección de
--      Estudiantes and Dirección de Niños (no ministry node, no deeper node, no
--      inactive node, nothing under «Dream Team»).
--   b. anon cannot execute any RPC; an account without a person is refused.
--   c. Register: without Próximo Paso → falta_proximo_paso 22023; a minor →
--      solo_adultos 42501; empty / invalid áreas and a comment over 300 →
--      22023; nothing written by the refusals. An adult who did Próximo Paso
--      registers (estado nuevo); registering again keeps the same open request
--      (idempotent) and replaces áreas and comentario; mio shows it.
--   d. The DT director sees every open request (nuevo) with the contact; the
--      destino leaders, the requester and anyone else see none before sending.
--   e. Only the DT director sends (destino_invalido, solicitud_no_encontrada,
--      estado_invalido), one to each destino, and may close a nuevo one.
--   f. Each destino leader sees only what was sent to their destino from
--      people who share one of their campuses (R1-001): a leader of the same
--      destino in another campus sees nothing; nobody else sees anything.
--   g. Only the leaders of the request's destino who share a campus with the
--      requester (or the DT director) mark contactado (only from enviado) and
--      cerrar; the others, the other-campus leader included, are refused and
--      nothing changes. After cerrado the person may register a new request,
--      which a leader cannot close before it is sent.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated (or anon) with request.jwt.claim.sub set to the fixture
-- auth id; state checks run as the connection role. Without the migration
-- every case fails (function / relation does not exist) and the suite still
-- reaches SUITE_RESULT.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Is"):
--   1 PERSONA (born 1990, did Próximo Paso) · 2 PERSONA (did PP) · 3 PERSONA
--   (did PP) · 4 SIN PP (adult, no Próximo Paso) · 5 MENOR (15 years, did PP)
--   · 6 DIRECTOR DT (dream_team.director.coordinate on the «Dream Team» node)
--   · 7 LÍDER DPS (dream_team.direct on DPS) · 8 LÍDER ESTUDIANTES
--   (dream_team.direct on ZZ Is Est Área, campus C1) · 9 LÍDER NIÑOS
--   (dream_team.coordinate on ZZ Is Niños Área, which has a salón) · 10 OTRO
--   (nothing) · 11 PERSONA (did PP; the DT director closes their nuevo one)
--   · 12 LÍDER DPS OTRO CAMPUS (dream_team.direct on DPS, campus C2).
-- Campus: 1, 2, 3, 7, 8, 9 and 11 in C1 (ZZ Is Campus 1); 12 in C2.
-- The DT director (6) has no campus.
-- Equipos: 1 ZZ Is DPS Área (under DPS) · 2 ZZ Is Est Área (under Dirección
-- de Estudiantes) · 3 Grupos de Chicas (under 2, level 3) · 4 ZZ Is Niños Área
-- (under Dirección de Niños) · 5 ZZ Is Inactiva (under DPS, inactive).

BEGIN;

SET LOCAL search_path TO pg_temp, public;
-- So the helpers that call the new RPCs build on a database without the migration (RED).
SET LOCAL check_function_bodies TO off;

CREATE TEMP TABLE t_is_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_is_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_is_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('a5e70000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a501' WHEN 'us' THEN 'a502' WHEN 'eq' THEN 'a503' WHEN 'ca' THEN 'a504'
                       WHEN 'sa' THEN 'a505' WHEN 'xx' THEN 'a506' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_is_ctx WHERE k = p_k;
$$;

-- The request id stored under p_k (r1, r2, …).
CREATE OR REPLACE FUNCTION pg_temp.r(p_k text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx(p_k)::uuid;
$$;

-- 'U1'…'U12' for a fixture usuario, '-' for NULL, '?' for anyone else.
CREATE OR REPLACE FUNCTION pg_temp.nom(p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p IS NULL THEN '-'
              ELSE coalesce((SELECT 'U' || n FROM generate_series(1, 12) AS n WHERE pg_temp.id('us', n) = p), '?') END;
$$;

-- The «nombre» (and «destino» when present) of each object of a jsonb array, sorted: 'a,b' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.nombres(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(x.s, ',' ORDER BY x.s COLLATE "C"), '-')
    FROM (SELECT (j ->> 'nombre') || coalesce(':' || (j ->> 'destino'), '') AS s
            FROM jsonb_array_elements(coalesce(p, '[]'::jsonb)) j) x;
$$;

-- An RPC result {estado, destino}: 'enviado/dps'.
CREATE OR REPLACE FUNCTION pg_temp.res(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT (p ->> 'estado') || '/' || coalesce(p ->> 'destino', '-');
$$;

-- interes_servir_bandeja, fixture requests only: 'U1:nuevo:-,U2:enviado:dps' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.bandeja() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(x.s, ',' ORDER BY x.s COLLATE "C"), '-')
    FROM (SELECT pg_temp.nom((j -> 'persona' ->> 'id')::uuid) || ':' || (j ->> 'estado') || ':'
                 || coalesce(j ->> 'destino', '-') AS s
            FROM jsonb_array_elements(public.interes_servir_bandeja() -> 'solicitudes') j
           WHERE pg_temp.nom((j -> 'persona' ->> 'id')::uuid) <> '?') x;
$$;

-- interes_servir_bandeja header: 'true/[]', 'false/["dps"]'.
CREATE OR REPLACE FUNCTION pg_temp.quien() RETURNS text LANGUAGE sql AS $$
  SELECT (b ->> 'director_dream_team') || '/' || (b -> 'destinos')::text
    FROM (SELECT public.interes_servir_bandeja() AS b) x;
$$;

-- The bandeja entry of usuario n: 'nombre apellido/telefono/email/áreas'.
CREATE OR REPLACE FUNCTION pg_temp.ficha(p_n int) RETURNS text LANGUAGE sql AS $$
  SELECT (j -> 'persona' ->> 'nombre') || ' ' || (j -> 'persona' ->> 'apellido') || '/' || (j -> 'persona' ->> 'telefono')
         || '/' || (j -> 'persona' ->> 'email') || '/' || pg_temp.nombres(j -> 'areas')
    FROM jsonb_array_elements(public.interes_servir_bandeja() -> 'solicitudes') j
   WHERE (j -> 'persona' ->> 'id')::uuid = pg_temp.id('us', p_n);
$$;

-- interes_servir_mio: 'estado/áreas/comentario' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.mio() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT (m ->> 'estado') || '/' || pg_temp.nombres(m -> 'areas') || '/' || coalesce(m ->> 'comentario', '-')
                     FROM (SELECT public.interes_servir_mio() AS m) x WHERE m IS NOT NULL), '-');
$$;

-- The stored requests of the fixture: 'U1:enviado:dps:U6:-:-,…' (por enviado / contactado / cerrado).
CREATE OR REPLACE FUNCTION pg_temp.filas() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(x.s, ',' ORDER BY x.s COLLATE "C"), '-')
    FROM (SELECT pg_temp.nom(s.usuario_id) || ':' || s.estado || ':' || coalesce(s.destino, '-') || ':'
                 || pg_temp.nom(s.enviado_por) || ':' || pg_temp.nom(s.contactado_por) || ':' || pg_temp.nom(s.cerrado_por) AS s
            FROM public.interes_servir s WHERE pg_temp.nom(s.usuario_id) <> '?') x;
$$;

-- Stores the open request of usuario n under p_k (as the connection role).
CREATE OR REPLACE FUNCTION pg_temp.guardar(p_k text, p_n int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO t_is_ctx (k, v)
  SELECT p_k, s.id::text FROM public.interes_servir s WHERE s.usuario_id = pg_temp.id('us', p_n) AND s.estado <> 'cerrado'
  ON CONFLICT (k) DO UPDATE SET v = excluded.v;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail('fixture ' || p_k, SQLSTATE || ' ' || SQLERRM);
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

-- The ministry nodes, read directly (the RED run has no anclas).
INSERT INTO t_is_ctx (k, v)
SELECT v.k, (SELECT d.id::text
               FROM public.dream_team_equipos d
               JOIN public.dream_team_equipos x ON x.id = d.parent_equipo_id
              WHERE d.label = v.label AND d.experiencia = v.experiencia AND d.activo
                AND x.label = 'Dirección de Experiencia' AND x.parent_equipo_id IS NULL
              ORDER BY d.created_at, d.id
              LIMIT 1)
  FROM (VALUES ('dps', 'DPS', 'dps'), ('est', 'Dirección de Estudiantes', 'estudiantes'),
               ('nin', 'Dirección de Niños', 'ninos'), ('dt', 'Dream Team', 'dream_team')) AS v(k, label, experiencia);

INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ Is Campus 1', 'ZZIS1'),
  (pg_temp.id('ca', 2), 'ZZ Is Campus 2', 'ZZIS2');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'is-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 12) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, telefono, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Is', 'U' || n, 'is-' || n || '@example.test', '555-01' || lpad(n::text, 2, '0'),
       'Soltero'::public.enum_estado_civil, 'Otro'::public.enum_genero,
       CASE n WHEN 1 THEN DATE '1990-01-01'
              WHEN 5 THEN ((now() AT TIME ZONE 'America/Caracas')::date - interval '15 years')::date END
  FROM generate_series(1, 12) AS n;
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', CASE n WHEN 12 THEN 2 ELSE 1 END), true
  FROM unnest(ARRAY[1, 2, 3, 7, 8, 9, 11, 12]) AS n;
INSERT INTO public.personas_proximo_paso (usuario_id)
SELECT pg_temp.id('us', n) FROM unnest(ARRAY[1, 2, 3, 5, 11]) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'dps', pg_temp.ctx('dps')::uuid, 'ZZ Is DPS Área', true),
  (pg_temp.id('eq', 2), 'estudiantes', pg_temp.ctx('est')::uuid, 'ZZ Is Est Área', true),
  (pg_temp.id('eq', 3), 'estudiantes', pg_temp.id('eq', 2), 'Grupos de Chicas', true),
  (pg_temp.id('eq', 4), 'ninos', pg_temp.ctx('nin')::uuid, 'ZZ Is Niños Área', true),
  (pg_temp.id('eq', 5), 'dps', pg_temp.ctx('dps')::uuid, 'ZZ Is Inactiva', false);
INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden)
VALUES (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 4), 'waumba', 'ZZ Is S1', 20, NULL, NULL, 1);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 6), 'dream_team.director.coordinate', 'dream_team', 'equipo', pg_temp.ctx('dt')),
  (pg_temp.id('us', 7), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.ctx('dps')),
  (pg_temp.id('us', 8), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 9), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 4)::text),
  (pg_temp.id('us', 12), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.ctx('dps'));

GRANT INSERT, SELECT, UPDATE ON t_is_failures, t_is_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.ctx(text),
  pg_temp.r(text), pg_temp.nom(uuid), pg_temp.nombres(jsonb), pg_temp.res(jsonb), pg_temp.bandeja(), pg_temp.quien(),
  pg_temp.ficha(int), pg_temp.mio()
  TO authenticated, anon;

-- ── a. shape and grants ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: the DPS, Estudiantes, Niños and Dream Team nodes exist',
  $q$SELECT concat_ws('/', (pg_temp.ctx('dps') IS NOT NULL)::text, (pg_temp.ctx('est') IS NOT NULL)::text,
                          (pg_temp.ctx('nin') IS NOT NULL)::text, (pg_temp.ctx('dt') IS NOT NULL)::text)$q$,
  'true/true/true/true');
SELECT pg_temp.assert_eq('a: the anclas and the Dream Team node resolve them',
  $q$SELECT string_agg(a.destino || ':' || (a.equipo_id::text = pg_temp.ctx(CASE a.destino WHEN 'dps' THEN 'dps'
                                                                                   WHEN 'estudiantes' THEN 'est' ELSE 'nin' END))::text,
                       ',' ORDER BY a.orden)
            || '|' || (public.interes_servir_nodo_dream_team()::text = pg_temp.ctx('dt'))::text
       FROM public.interes_servir_anclas() a$q$,
  'dps:true,estudiantes:true,ninos:true|true');
SELECT pg_temp.assert_eq('a: the table has RLS on, no policy and no client privilege',
  $q$SELECT concat_ws('/', c.relrowsecurity::text, (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)::text,
                          has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE')::text,
                          has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')::text)
       FROM pg_class c WHERE c.oid = 'public.interes_servir'::regclass$q$,
  'true/0/false/false');
SELECT pg_temp.assert_eq('a: the RPCs run for authenticated only, as definer with an empty search_path',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f COLLATE "C"), '-')
       FROM unnest(ARRAY['public.interes_servir_areas()', 'public.interes_servir_registrar(uuid[], text)',
                         'public.interes_servir_mio()', 'public.interes_servir_bandeja()',
                         'public.interes_servir_enviar(uuid, text)', 'public.interes_servir_contactado(uuid)',
                         'public.interes_servir_cerrar(uuid)']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: the helpers run for no API role, as definer with an empty search_path',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f COLLATE "C"), '-')
       FROM unnest(ARRAY['public.interes_servir_anclas()', 'public.interes_servir_nodo_dream_team()',
                         'public.interes_servir_es_director()', 'public.interes_servir_destinos()',
                         'public.interes_servir_marcar(uuid, text)']) f
      WHERE NOT (NOT has_function_privilege('authenticated', f, 'EXECUTE')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: twelve functions, one signature each',
  $q$SELECT count(DISTINCT p.proname)::text || '/' || count(*)::text
       FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'interes\_servir\_%'$q$,
  '12/12');
SELECT pg_temp.assert_eq('a: the áreas are the active direct children of the three ministries, with their destino',
  $q$SELECT string_agg(a.nombre || ':' || a.destino || ':' || a.destino_nombre, ',' ORDER BY a.nombre COLLATE "C")
       FROM public.interes_servir_areas() a
      WHERE a.id IN (pg_temp.id('eq', 1), pg_temp.id('eq', 2), pg_temp.id('eq', 3), pg_temp.id('eq', 4), pg_temp.id('eq', 5),
                     pg_temp.ctx('dps')::uuid, pg_temp.ctx('est')::uuid, pg_temp.ctx('nin')::uuid, pg_temp.ctx('dt')::uuid)$q$,
  'ZZ Is DPS Área:dps:DPS,ZZ Is Est Área:estudiantes:Estudiantes,ZZ Is Niños Área:ninos:Niños');
SELECT pg_temp.assert_eq('a: no área hangs from the Dream Team node',
  $q$SELECT count(*)::text FROM public.interes_servir_areas() a
       JOIN public.dream_team_equipos e ON e.id = a.id WHERE e.parent_equipo_id = pg_temp.ctx('dt')::uuid$q$,
  '0');

-- ── b. anon and accounts without a person ────────────────────────────

SET LOCAL ROLE anon;
SELECT pg_temp.assert_raises('b: anon cannot list the áreas', 'SELECT public.interes_servir_areas()', '42501');
SELECT pg_temp.assert_raises('b: anon cannot register',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1)])$q$, '42501');
SELECT pg_temp.assert_raises('b: anon cannot read mio', 'SELECT public.interes_servir_mio()', '42501');
SELECT pg_temp.assert_raises('b: anon cannot read the bandeja', 'SELECT public.interes_servir_bandeja()', '42501');
SELECT pg_temp.assert_raises('b: anon cannot send', $q$SELECT public.interes_servir_enviar(pg_temp.id('xx', 1), 'dps')$q$, '42501');
SELECT pg_temp.assert_raises('b: anon cannot mark contactado', $q$SELECT public.interes_servir_contactado(pg_temp.id('xx', 1))$q$, '42501');
SELECT pg_temp.assert_raises('b: anon cannot close', $q$SELECT public.interes_servir_cerrar(pg_temp.id('xx', 1))$q$, '42501');
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(99);
SELECT pg_temp.assert_raises('b: an account without a person cannot register',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1)])$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('b: … nor read the bandeja', 'SELECT public.interes_servir_bandeja()', '42501', 'sin_autoridad');
SELECT pg_temp.assert_eq('b: … and has no request', 'SELECT pg_temp.mio()', '-');

-- ── c. register ──────────────────────────────────────────────────────

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('c: without Próximo Paso the person is sent there',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1)])$q$, '22023', 'falta_proximo_paso');
SELECT pg_temp.assert_eq('c: … and has no request', 'SELECT pg_temp.mio()', '-');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('c: a minor cannot register',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1)])$q$, '42501', 'solo_adultos');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: the person lists the áreas',
  $q$SELECT count(*)::text FROM public.interes_servir_areas() a
      WHERE a.id IN (pg_temp.id('eq', 1), pg_temp.id('eq', 2), pg_temp.id('eq', 4))$q$, '3');
SELECT pg_temp.assert_raises('c: NULL áreas are refused',
  'SELECT public.interes_servir_registrar(NULL)', '22023', 'areas_requeridas');
SELECT pg_temp.assert_raises('c: empty áreas are refused',
  $q$SELECT public.interes_servir_registrar('{}'::uuid[])$q$, '22023', 'areas_requeridas');
SELECT pg_temp.assert_raises('c: a deeper node is not an área',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1), pg_temp.id('eq', 3)])$q$, '22023', 'area_invalida');
SELECT pg_temp.assert_raises('c: an inactive node is not an área',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 5)])$q$, '22023', 'area_invalida');
SELECT pg_temp.assert_raises('c: the DPS node itself is not an área',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.ctx('dps')::uuid])$q$, '22023', 'area_invalida');
SELECT pg_temp.assert_raises('c: the Dream Team node is not an área',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.ctx('dt')::uuid])$q$, '22023', 'area_invalida');
SELECT pg_temp.assert_raises('c: an unknown id is not an área',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('xx', 1)])$q$, '22023', 'area_invalida');
SELECT pg_temp.assert_raises('c: a NULL id is not an área',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1), NULL::uuid])$q$, '22023', 'area_invalida');
SELECT pg_temp.assert_raises('c: a comment over 300 characters is refused',
  $q$SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1)], repeat('x', 301))$q$, '22023', 'texto_muy_largo');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals wrote nothing', 'SELECT pg_temp.filas()', '-');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: an adult who did Próximo Paso registers (áreas distinct and sorted, comment trimmed)',
  $q$SELECT pg_temp.res(r) || '/' || (r -> 'areas')::text || '/' || (r ->> 'comentario')
       FROM (SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 2), pg_temp.id('eq', 1), pg_temp.id('eq', 2)],
                                                    '  Me gusta la técnica  ') AS r) x$q$,
  'nuevo/-/' || jsonb_build_array(pg_temp.id('eq', 1), pg_temp.id('eq', 2))::text || '/Me gusta la técnica');
RESET ROLE;
SELECT pg_temp.guardar('r1', 1);
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: registering again keeps the same request and takes a 300-character comment',
  $q$SELECT ((r ->> 'id')::uuid = pg_temp.r('r1'))::text || '/' || pg_temp.res(r) || '/' || length(r ->> 'comentario')
       FROM (SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1)], repeat('y', 300)) AS r) x$q$,
  'true/nuevo/-/300');
SELECT pg_temp.assert_eq('c: … and again with a blank comment',
  $q$SELECT ((r ->> 'id')::uuid = pg_temp.r('r1'))::text || '/' || coalesce(r ->> 'comentario', '-')
       FROM (SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 1)], '   ') AS r) x$q$,
  'true/-');
SELECT pg_temp.assert_eq('c: mio shows the open request with the last áreas', 'SELECT pg_temp.mio()', 'nuevo/ZZ Is DPS Área/-');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: U2 registers',
  $q$SELECT pg_temp.res(public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 2)]))$q$, 'nuevo/-');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('c: U3 registers',
  $q$SELECT pg_temp.res(public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 4)], 'Con niños'))$q$, 'nuevo/-');
SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_eq('c: U11 registers',
  $q$SELECT pg_temp.res(public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 4), pg_temp.id('eq', 1)]))$q$, 'nuevo/-');
RESET ROLE;
SELECT pg_temp.guardar('r2', 2);
SELECT pg_temp.guardar('r3', 3);
SELECT pg_temp.guardar('r11', 11);
SELECT pg_temp.assert_eq('c: one open request per person',
  'SELECT pg_temp.filas()', 'U11:nuevo:-:-:-:-,U1:nuevo:-:-:-:-,U2:nuevo:-:-:-:-,U3:nuevo:-:-:-:-');
SET LOCAL ROLE authenticated;

-- ── d. the inbox before sending ──────────────────────────────────────

SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('d: the DT director is recognised and handles no destino', 'SELECT pg_temp.quien()', 'true/[]');
SELECT pg_temp.assert_eq('d: … and sees every nuevo request',
  'SELECT pg_temp.bandeja()', 'U11:nuevo:-,U1:nuevo:-,U2:nuevo:-,U3:nuevo:-');
SELECT pg_temp.assert_eq('d: … with the contact and the áreas',
  'SELECT pg_temp.ficha(11)', 'ZZ Is U11/555-0111/is-11@example.test/ZZ Is DPS Área:dps,ZZ Is Niños Área:ninos');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('d: the DPS leader handles dps', 'SELECT pg_temp.quien()', 'false/["dps"]');
SELECT pg_temp.assert_eq('d: … and sees nothing before sending', 'SELECT pg_temp.bandeja()', '-');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('d: the Estudiantes leader handles estudiantes', 'SELECT pg_temp.quien()', 'false/["estudiantes"]');
SELECT pg_temp.assert_eq('d: … and sees nothing before sending', 'SELECT pg_temp.bandeja()', '-');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('d: the Niños leader handles ninos', 'SELECT pg_temp.quien()', 'false/["ninos"]');
SELECT pg_temp.assert_eq('d: … and sees nothing before sending', 'SELECT pg_temp.bandeja()', '-');
SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_eq('d: anyone else handles nothing', 'SELECT pg_temp.quien() || pg_temp.bandeja()', 'false/[]-');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: the requester sees no inbox', 'SELECT pg_temp.quien() || pg_temp.bandeja()', 'false/[]-');

-- ── e. the hand-off ──────────────────────────────────────────────────

SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_raises('e: a destino leader cannot send',
  $q$SELECT public.interes_servir_enviar(pg_temp.r('r1'), 'dps')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_raises('e: nor anyone else',
  $q$SELECT public.interes_servir_enviar(pg_temp.r('r1'), 'dps')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('e: nor the requester',
  $q$SELECT public.interes_servir_enviar(pg_temp.r('r1'), 'dps')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('e: an unknown destino is refused',
  $q$SELECT public.interes_servir_enviar(pg_temp.r('r1'), 'otro')$q$, '22023', 'destino_invalido');
SELECT pg_temp.assert_raises('e: a NULL destino is refused',
  $q$SELECT public.interes_servir_enviar(pg_temp.r('r1'), NULL)$q$, '22023', 'destino_invalido');
SELECT pg_temp.assert_raises('e: an unknown request is refused',
  $q$SELECT public.interes_servir_enviar(pg_temp.id('xx', 1), 'dps')$q$, '22023', 'solicitud_no_encontrada');
SELECT pg_temp.assert_eq('e: the DT director sends U1 to dps',
  $q$SELECT pg_temp.res(public.interes_servir_enviar(pg_temp.r('r1'), 'dps'))$q$, 'enviado/dps');
SELECT pg_temp.assert_raises('e: … and cannot send it again',
  $q$SELECT public.interes_servir_enviar(pg_temp.r('r1'), 'ninos')$q$, '22023', 'estado_invalido');
SELECT pg_temp.assert_eq('e: … sends U2 to estudiantes',
  $q$SELECT pg_temp.res(public.interes_servir_enviar(pg_temp.r('r2'), 'estudiantes'))$q$, 'enviado/estudiantes');
SELECT pg_temp.assert_eq('e: … sends U3 to ninos',
  $q$SELECT pg_temp.res(public.interes_servir_enviar(pg_temp.r('r3'), 'ninos'))$q$, 'enviado/ninos');
SELECT pg_temp.assert_raises('e: … cannot mark a nuevo request contactado',
  $q$SELECT public.interes_servir_contactado(pg_temp.r('r11'))$q$, '22023', 'estado_invalido');
SELECT pg_temp.assert_eq('e: … closes U11''s nuevo request',
  $q$SELECT pg_temp.res(public.interes_servir_cerrar(pg_temp.r('r11')))$q$, 'cerrado/-');
RESET ROLE;
SELECT pg_temp.assert_eq('e: stored: sent by the DT director, U11 closed by them',
  'SELECT pg_temp.filas()',
  'U11:cerrado:-:-:-:U6,U1:enviado:dps:U6:-:-,U2:enviado:estudiantes:U6:-:-,U3:enviado:ninos:U6:-:-');
SET LOCAL ROLE authenticated;

-- ── f. each destino's inbox ──────────────────────────────────────────

SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('f: the DT director follows the sent requests',
  'SELECT pg_temp.bandeja()', 'U1:enviado:dps,U2:enviado:estudiantes,U3:enviado:ninos');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('f: the DPS leader sees only U1', 'SELECT pg_temp.bandeja()', 'U1:enviado:dps');
SELECT pg_temp.assert_eq('f: … with the contact', 'SELECT pg_temp.ficha(1)', 'ZZ Is U1/555-0101/is-1@example.test/ZZ Is DPS Área:dps');
SELECT pg_temp.as_persona(12);
SELECT pg_temp.assert_eq('f: the DPS leader of another campus handles dps', 'SELECT pg_temp.quien()', 'false/["dps"]');
SELECT pg_temp.assert_eq('f: … and sees nothing of U1 (sent to dps, campus C1)', 'SELECT pg_temp.bandeja()', '-');
SELECT pg_temp.assert_eq('f: … nor U1''s contact', 'SELECT coalesce(pg_temp.ficha(1), ''-'')', '-');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('f: the Estudiantes leader sees only U2', 'SELECT pg_temp.bandeja()', 'U2:enviado:estudiantes');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('f: the Niños leader sees only U3', 'SELECT pg_temp.bandeja()', 'U3:enviado:ninos');
SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_eq('f: anyone else sees nothing', 'SELECT pg_temp.bandeja()', '-');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('f: the requester sees nothing', 'SELECT pg_temp.bandeja()', '-');
SELECT pg_temp.assert_eq('f: … and mio shows it sent', $q$SELECT split_part(pg_temp.mio(), '/', 1)$q$, 'enviado');

-- ── g. contactado / cerrar ───────────────────────────────────────────

SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_raises('g: anyone else cannot mark contactado',
  $q$SELECT public.interes_servir_contactado(pg_temp.r('r1'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('g: … nor close',
  $q$SELECT public.interes_servir_cerrar(pg_temp.r('r1'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('g: the requester cannot close it',
  $q$SELECT public.interes_servir_cerrar(pg_temp.r('r1'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_raises('g: the DPS leader cannot mark a request sent to estudiantes',
  $q$SELECT public.interes_servir_contactado(pg_temp.r('r2'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('g: … nor close one sent to ninos',
  $q$SELECT public.interes_servir_cerrar(pg_temp.r('r3'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('g: … and an unknown request is refused',
  $q$SELECT public.interes_servir_contactado(pg_temp.id('xx', 1))$q$, '22023', 'solicitud_no_encontrada');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_raises('g: the Estudiantes leader cannot mark a request sent to dps',
  $q$SELECT public.interes_servir_contactado(pg_temp.r('r1'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(12);
SELECT pg_temp.assert_raises('g: the DPS leader of another campus cannot mark U1 contactado',
  $q$SELECT public.interes_servir_contactado(pg_temp.r('r1'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('g: … nor close it',
  $q$SELECT public.interes_servir_cerrar(pg_temp.r('r1'))$q$, '42501', 'sin_autoridad');
RESET ROLE;
SELECT pg_temp.assert_eq('g: the refusals changed nothing',
  'SELECT pg_temp.filas()',
  'U11:cerrado:-:-:-:U6,U1:enviado:dps:U6:-:-,U2:enviado:estudiantes:U6:-:-,U3:enviado:ninos:U6:-:-');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('g: the DPS leader marks U1 contactado',
  $q$SELECT pg_temp.res(public.interes_servir_contactado(pg_temp.r('r1')))$q$, 'contactado/dps');
SELECT pg_temp.assert_raises('g: … only once',
  $q$SELECT public.interes_servir_contactado(pg_temp.r('r1'))$q$, '22023', 'estado_invalido');
SELECT pg_temp.assert_eq('g: … and still follows it', 'SELECT pg_temp.bandeja()', 'U1:contactado:dps');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('g: the Estudiantes leader closes U2 (sent)',
  $q$SELECT pg_temp.res(public.interes_servir_cerrar(pg_temp.r('r2')))$q$, 'cerrado/estudiantes');
SELECT pg_temp.assert_eq('g: … and no longer sees it', 'SELECT pg_temp.bandeja()', '-');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('g: the Niños leader marks U3 contactado',
  $q$SELECT pg_temp.res(public.interes_servir_contactado(pg_temp.r('r3')))$q$, 'contactado/ninos');
SELECT pg_temp.assert_eq('g: … and closes it',
  $q$SELECT pg_temp.res(public.interes_servir_cerrar(pg_temp.r('r3')))$q$, 'cerrado/ninos');
SELECT pg_temp.assert_raises('g: … only once',
  $q$SELECT public.interes_servir_cerrar(pg_temp.r('r3'))$q$, '22023', 'estado_invalido');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('g: the DT director follows only the open one', 'SELECT pg_temp.bandeja()', 'U1:contactado:dps');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('g: the DPS leader closes U1',
  $q$SELECT pg_temp.res(public.interes_servir_cerrar(pg_temp.r('r1')))$q$, 'cerrado/dps');
RESET ROLE;
SELECT pg_temp.assert_eq('g: stored: who contacted and who closed',
  'SELECT pg_temp.filas()',
  'U11:cerrado:-:-:-:U6,U1:cerrado:dps:U6:U7:U7,U2:cerrado:estudiantes:U6:-:U8,U3:cerrado:ninos:U6:U9:U9');
SET LOCAL ROLE authenticated;

-- After cerrado.
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('g: after cerrado the person has no open request', 'SELECT pg_temp.mio()', '-');
SELECT pg_temp.assert_eq('g: … and registers a new one',
  $q$SELECT ((r ->> 'id')::uuid <> pg_temp.r('r2'))::text || '/' || pg_temp.res(r)
       FROM (SELECT public.interes_servir_registrar(ARRAY[pg_temp.id('eq', 2)]) AS r) x$q$,
  'true/nuevo/-');
RESET ROLE;
SELECT pg_temp.guardar('r2b', 2);
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_raises('g: a destino leader cannot close a request not sent to them',
  $q$SELECT public.interes_servir_cerrar(pg_temp.r('r2b'))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_eq('g: … nor sees it', 'SELECT pg_temp.bandeja()', '-');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('g: the DT director sees the new request', 'SELECT pg_temp.bandeja()', 'U2:nuevo:-');
RESET ROLE;
SELECT pg_temp.assert_eq('g: U2 keeps the closed request and the new one',
  $q$SELECT string_agg(s.estado, ',' ORDER BY s.estado COLLATE "C") FROM public.interes_servir s
      WHERE s.usuario_id = pg_temp.id('us', 2)$q$,
  'cerrado,nuevo');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK')
                                        FROM t_is_failures);
END;
$$;
