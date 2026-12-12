-- T5 (odd/tasks/recesos-y-temporadas.md; S5 «Avisar y listar para
-- corregir», S7; L2: men in groups of Mujeres segments) — migration
-- 20261208500000_segmentos_genero.sql: segmentos.genero ('mujeres' |
-- 'hombres' | 'mixto', NOT NULL, default 'mixto'), backfilled from the name
-- (Mujer… → mujeres, Hombre… → hombres, else mixto), and
-- gdv_genero_no_coincide(): current members of active groups whose gender
-- does not match their segment's.
--
-- Covers:
--   b. Backfill: every segment that existed before the fixtures follows the
--      name rule (b1); the resulting mapping («nombre → genero») is printed
--      as a NOTICE before the result. Column: text NOT NULL, default
--      'mixto' (b3); CHECK rejects another value (b4).
--   l. The list (admin): G1 (Mujeres) its Masculino Miembro and Masculino
--      Líder, not its Femenino, its Otro, its Masculino who left
--      (fecha_salida) nor its Masculino marked inactivo (estado, no
--      fecha_salida); G2 (Hombres) its Femenino Colíder, not its
--      Masculino; G3 (Mixto) nobody; G4 (inactive), G5 (eliminado), G6
--      (season ended), G8 (season not started) nobody; G7 (Mujeres, Seg 4)
--      its Masculino. Campus: the group's (G1), else the segment's (G2),
--      else null (G7). Ordered by segmento, grupo, apellido.
--   s. Scopes: the director general (Seg 1 and Seg 2) only G1 and G2; the
--      pastor and the Dirección de GdV what the admin reads, with their
--      alcance; a director de etapa linked to G1 and G7 (director_etapa_grupos)
--      only those, not G2; one without links none (not an error).
--   a. Audiences: a plain member and a caller without a person 42501
--      sin_autoridad; anon cannot execute it (42501).
--   k. Payload keys: alcance, casos; each caso grupo_id, grupo, segmento_id,
--      segmento, segmento_genero, campus, usuario_id, nombre, apellido,
--      genero, rol.
--   c. Catalog: definer, stable, empty search_path, no arguments,
--      EXECUTE for authenticated only.
--
-- Run against STAGING, after applying the migration, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or
-- the failing cases), which also rolls everything back. Calls run under SET
-- LOCAL ROLE authenticated with request.jwt.claim.sub set to the fixture
-- auth id. Before the migration every case fails (no column, no function).
--
-- Staging must hold the Grupos de Vida root (a0) and a campus (a0).
--
-- People (usuario n, «ZZ GenP», apellido 'U' || n; account for 1-7):
--   1 ADMIN · 2 DG (director-general, Seg 1 and Seg 2) · 3 DGDV
--   (dream_team.direct on the Grupos de Vida root) · 4 MIEMBRO (no role) ·
--   5 PASTOR · 6 DE (director-etapa, linked to G1 in Seg 1 and G7 in Seg 4)
--   · 7 DE without links · 20-33 GdV members.
-- Segments: Seg 1 Mujeres (mujeres, campus K) · Seg 2 Hombres (hombres,
--   campus K) · Seg 3 Mixto (mixto) · Seg 4 Mujeres B (mujeres).
-- Groups (segmento; members: n genero rol, «salió» = fecha_salida set):
--   G1 (Seg 1, campus K): 20 F Miembro · 21 M Miembro · 22 Otro Miembro ·
--      23 M Miembro salió · 24 M Líder · 34 M Miembro estado inactivo
--   G2 (Seg 2, no campus): 25 F Colíder · 26 M Miembro
--   G3 (Seg 3): 27 M · 28 F
--   G4 (Seg 1, activo false): 29 M · G5 (Seg 1, eliminado): 30 M
--   G6 (Seg 1, season 2000-2001): 31 M · G8 (Seg 1, season from H + 30): 33 M
--   G7 (Seg 4, no campus): 32 M

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_gen_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_gen_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_gen_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('c0b60000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'sl' THEN 'a00c' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_gen_ctx WHERE k = p_k;
$$;

-- gdv_genero_no_coincide() as person p_n (NULL: no person) under p_rol;
-- {"error": SQLSTATE, "msg": SQLERRM} on error.
CREATE OR REPLACE FUNCTION pg_temp.llamar(p_n int, p_rol text DEFAULT 'authenticated')
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_res jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', CASE WHEN p_n IS NULL THEN '' ELSE pg_temp.id('au', p_n)::text END, true),
          set_config('request.jwt.claim.role', p_rol, true);
  IF p_rol = 'anon' THEN
    SET LOCAL ROLE anon;
  ELSE
    SET LOCAL ROLE authenticated;
  END IF;
  EXECUTE 'SELECT public.gdv_genero_no_coincide()' INTO v_res;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN jsonb_build_object('error', SQLSTATE, 'msg', SQLERRM);
END;
$$;

-- The fixture cases in payload order: 'G<n>:U<n>:rol:genero:segmento_genero:campus'
-- (campus 'K' for the fixture campus, '-' for null), 'none' without any; or the error.
CREATE OR REPLACE FUNCTION pg_temp.casos(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN (p ->> 'error') || ' ' || (p ->> 'msg') ELSE coalesce((
    SELECT string_agg(concat_ws(':', replace(c ->> 'grupo', 'ZZ Gen ', ''), c ->> 'apellido', c ->> 'rol', c ->> 'genero',
                                c ->> 'segmento_genero',
                                CASE WHEN c ->> 'campus' IS NULL THEN '-'
                                     WHEN c ->> 'campus' = pg_temp.ctx('campus_nombre') THEN 'K' ELSE c ->> 'campus' END),
                      ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'casos') WITH ORDINALITY AS x(c, o)
     WHERE c ->> 'grupo' LIKE 'ZZ Gen %'), 'none') END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(p) k)
              ELSE coalesce(p::text, 'NULL') END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.claves_filas(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT string_agg(DISTINCT pg_temp.claves(x), '|') FROM jsonb_array_elements(p) x;
$$;

-- ── b. backfill (before any fixture row) ─────────────────────────────

SELECT pg_temp.assert_eq('b1: every existing segment follows the name rule (Mujer… mujeres, Hombre… hombres, else mixto)',
  $q$SELECT coalesce(string_agg(nombre || '=' || genero, '; ' ORDER BY nombre), 'ok')
       FROM public.segmentos
      WHERE genero IS DISTINCT FROM CASE WHEN btrim(nombre) ~* '^mujer' THEN 'mujeres'
                                         WHEN btrim(nombre) ~* '^hombre' THEN 'hombres'
                                         ELSE 'mixto' END$q$,
  'ok');

INSERT INTO t_gen_ctx (k, v)
SELECT 'mapeo', coalesce(string_agg(nombre || ' → ' || genero, '; ' ORDER BY genero, nombre), '(sin segmentos)')
  FROM public.segmentos;

SELECT pg_temp.assert_eq('b3: genero is text NOT NULL DEFAULT ''mixto''',
  $q$SELECT format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull || '|' || pg_get_expr(d.adbin, d.adrelid)
       FROM pg_attribute a
       LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = 'public.segmentos'::regclass AND a.attname = 'genero'$q$,
  'text|true|''mixto''::text');

-- b4: CHECK rejects another value (23514).
DO $$
BEGIN
  BEGIN
    INSERT INTO public.segmentos (id, nombre, genero) VALUES (pg_temp.id('sg', 99), 'ZZ Gen Otro', 'otro');
    PERFORM pg_temp.fail('b4', 'genero ''otro'' was accepted');
  EXCEPTION
    WHEN check_violation THEN NULL;
    WHEN OTHERS THEN PERFORM pg_temp.fail('b4', 'expected 23514, got ' || SQLSTATE || ' ' || SQLERRM);
  END;
END;
$$;

-- ── fixture 1: people and roles ──────────────────────────────────────

INSERT INTO t_gen_ctx (k, v) VALUES
  ('h', public.talleres_hoy()::text),
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1)),
  ('campus_id', (SELECT c.id::text FROM public.campus c ORDER BY c.nombre, c.id LIMIT 1)),
  ('campus_nombre', (SELECT c.nombre FROM public.campus c ORDER BY c.nombre, c.id LIMIT 1));

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-gen-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 7) AS n;

-- (person, genero); 1-7 Femenino.
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', s.n), CASE WHEN s.n <= 7 THEN pg_temp.id('au', s.n) END, 'ZZ GenP', 'U' || s.n,
       CASE WHEN s.n <= 7 THEN 'zz-gen-' || s.n || '@example.test' END,
       '98767' || lpad(s.n::text, 3, '0'), '0414782' || lpad(s.n::text, 4, '0'), DATE '1990-05-17',
       'Soltero'::public.enum_estado_civil, s.g::public.enum_genero
  FROM (SELECT n, 'Femenino' AS g FROM generate_series(1, 7) n
        UNION ALL
        SELECT * FROM (VALUES (20, 'Femenino'), (21, 'Masculino'), (22, 'Otro'), (23, 'Masculino'), (24, 'Masculino'),
                              (25, 'Femenino'), (26, 'Masculino'), (27, 'Masculino'), (28, 'Femenino'), (29, 'Masculino'),
                              (30, 'Masculino'), (31, 'Masculino'), (32, 'Masculino'), (33, 'Masculino'),
                              (34, 'Masculino')) v(n, g)) AS s(n, g);

DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 34) n);
-- DGDV directs the Grupos de Vida root; a missing root must never become a global grant (a0 reports it).
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', 3), 'dream_team.direct', 'dream_team', 'equipo', v FROM t_gen_ctx
 WHERE k = 'gdv_raiz' AND v IS NOT NULL;

-- ── fixture 2: segments, seasons, groups, members ───────────────────

INSERT INTO public.segmentos (id, nombre, genero, campus_id) VALUES
  (pg_temp.id('sg', 1), 'ZZ Gen Seg 1 Mujeres', 'mujeres', pg_temp.ctx('campus_id')::uuid),
  (pg_temp.id('sg', 2), 'ZZ Gen Seg 2 Hombres', 'hombres', pg_temp.ctx('campus_id')::uuid),
  (pg_temp.id('sg', 3), 'ZZ Gen Seg 3 Mixto', 'mixto', NULL),
  (pg_temp.id('sg', 4), 'ZZ Gen Seg 4 Mujeres B', 'mujeres', NULL);
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Gen Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Gen Temporada pasada', DATE '2000-01-01', DATE '2001-12-31', false, 'finalizada'),
  (pg_temp.id('te', 3), 'ZZ Gen Temporada futura', pg_temp.ctx('h')::date + 30, DATE '2099-12-31', false, 'planificacion');
-- (grupo, segmento, temporada, activo, eliminado, campus).
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion, campus_id)
SELECT pg_temp.id('gr', x.n), 'ZZ Gen G' || x.n, pg_temp.id('te', x.te), pg_temp.id('sg', x.sg), x.activo, 'aprobado', x.eliminado,
       DATE '2000-01-01'::timestamptz, CASE WHEN x.campus THEN pg_temp.ctx('campus_id')::uuid END
  FROM (VALUES (1, 1, 1, true, false, true), (2, 2, 1, true, false, false), (3, 3, 1, true, false, false),
               (4, 1, 1, false, false, false), (5, 1, 1, true, true, false), (6, 1, 2, true, false, false),
               (7, 4, 1, true, false, false), (8, 1, 3, true, false, false))
       AS x(n, sg, te, activo, eliminado, campus);
INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 2), pg_temp.id('sg', 1), 'segmento'),
  (pg_temp.id('us', 2), pg_temp.id('sg', 2), 'segmento');
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 6), 'director_etapa'),
  (pg_temp.id('sl', 2), pg_temp.id('sg', 4), pg_temp.id('us', 6), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1)),
  (pg_temp.id('sl', 2), pg_temp.id('gr', 7));

-- After the links: a trigger may already derive director-etapa from them.
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'director-general'), (5, 'pastor'), (6, 'director-etapa'), (7, 'director-etapa')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol
ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING;
-- (grupo, person, rol, left); 34 is inactivo without fecha_salida, everyone else activo.
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.n), m.rol::public.enum_rol_grupo,
       CASE WHEN m.n = 34 THEN 'inactivo' ELSE 'activo' END, pg_temp.ctx('h')::date - 100,
       CASE WHEN m.salio THEN pg_temp.ctx('h')::date - 10 END
  FROM (VALUES (1, 20, 'Miembro', false), (1, 21, 'Miembro', false), (1, 22, 'Miembro', false), (1, 23, 'Miembro', true),
               (1, 24, 'Líder', false), (2, 25, 'Colíder', false), (2, 26, 'Miembro', false), (3, 27, 'Miembro', false),
               (3, 28, 'Miembro', false), (4, 29, 'Miembro', false), (5, 30, 'Miembro', false), (6, 31, 'Miembro', false),
               (7, 32, 'Miembro', false), (8, 33, 'Miembro', false), (1, 34, 'Miembro', false)) AS m(g, n, rol, salio);

SELECT pg_temp.assert_eq('a0: staging holds the Grupos de Vida root and a campus',
  $q$SELECT (pg_temp.ctx('gdv_raiz') IS NOT NULL AND pg_temp.ctx('campus_id') IS NOT NULL)::text$q$, 'true');

-- ── l. the list ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('l1: admin: G1 its Masculino Miembro and Líder (campus K), G2 its Femenino Colíder (segment campus K), G7 its Masculino (no campus); nobody of G3, G4, G5, G6, G8, nor Otro, nor who left, nor U34 (estado inactivo)',
  $q$SELECT (p ->> 'alcance') || ' / ' || pg_temp.casos(p) FROM (SELECT pg_temp.llamar(1) AS p) x$q$,
  'iglesia / G1:U21:Miembro:Masculino:mujeres:K,G1:U24:Líder:Masculino:mujeres:K,G2:U25:Colíder:Femenino:hombres:K,'
  || 'G7:U32:Miembro:Masculino:mujeres:-');

-- ── s. scopes ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('s1: the director general (Seg 1 and Seg 2) only G1 and G2',
  $q$SELECT (p ->> 'alcance') || ' / ' || pg_temp.casos(p) FROM (SELECT pg_temp.llamar(2) AS p) x$q$,
  'director_general / G1:U21:Miembro:Masculino:mujeres:K,G1:U24:Líder:Masculino:mujeres:K,G2:U25:Colíder:Femenino:hombres:K');
SELECT pg_temp.assert_eq('s2: the pastor and the Dirección de GdV read the admin''s casos',
  $q$SELECT (p ->> 'alcance') || '|' || ((p -> 'casos') = (a -> 'casos'))::text || ' / '
            || (d ->> 'alcance') || '|' || ((d -> 'casos') = (a -> 'casos'))::text
       FROM (SELECT pg_temp.llamar(1) AS a, pg_temp.llamar(5) AS p, pg_temp.llamar(3) AS d) x$q$,
  'iglesia|true / direccion_gdv|true');

SELECT pg_temp.assert_eq('s3: a director de etapa linked to G1 and G7 only those (not G2 of his Seg 1 director general); one without links none',
  $q$SELECT (p ->> 'alcance') || ' / ' || pg_temp.casos(p) || ' / ' || (n ->> 'alcance') || ' / ' || pg_temp.casos(n)
       FROM (SELECT pg_temp.llamar(6) AS p, pg_temp.llamar(7) AS n) x$q$,
  'director_etapa / G1:U21:Miembro:Masculino:mujeres:K,G1:U24:Líder:Masculino:mujeres:K,G7:U32:Miembro:Masculino:mujeres:- / director_etapa / none');

-- ── a. audiences ─────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: a plain member and a caller without a person: 42501 sin_autoridad; anon: 42501',
  $q$SELECT pg_temp.casos(pg_temp.llamar(4)) || ' / ' || pg_temp.casos(pg_temp.llamar(NULL)) || ' / '
            || (pg_temp.llamar(NULL, 'anon') ->> 'error')$q$,
  '42501 sin_autoridad / 42501 sin_autoridad / 42501');

-- ── k. keys ──────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('k1: exact key sets of the payload and of each caso',
  $q$SELECT pg_temp.claves(p) || ' ; ' || pg_temp.claves_filas(p -> 'casos') FROM (SELECT pg_temp.llamar(1) AS p) x$q$,
  'alcance,casos ; apellido,campus,genero,grupo,grupo_id,nombre,rol,segmento,segmento_genero,segmento_id,usuario_id');

-- ── c. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: definer, stable, empty search_path, no arguments, authenticated only',
  $q$SELECT string_agg(concat_ws('|', p.proname, pg_get_function_identity_arguments(p.oid), p.prosecdef,
                                 p.provolatile::text, array_to_string(p.proconfig, ','),
                                 has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                                 has_function_privilege('anon', p.oid, 'EXECUTE'),
                                 EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')),
                       ' ; ')
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'gdv_genero_no_coincide'$q$,
  'gdv_genero_no_coincide||t|s|search_path=""|t|f|f');

DO $$
BEGIN
  RAISE NOTICE 'segmentos.genero (before fixtures): %', (SELECT v FROM t_gen_ctx WHERE k = 'mapeo');
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_gen_failures);
END;
$$;
