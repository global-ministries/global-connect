-- T1 (odd/tasks/mis-hijos-unificado.md, S1-S2) — the caller's children answer
-- and linked children, Niños and Estudiantes together
-- (20261208220000_mis_hijos_unificado.sql).
--
-- Covers:
--   a. mis_hijos_resumen() and mis_hijos_responder(text) are SECURITY DEFINER
--      with an empty search_path, one signature each, EXECUTE for
--      authenticated only (not anon, not PUBLIC). No client role may UPDATE
--      usuarios.respuesta_hijos / respuesta_hijos_at; the column takes only
--      'si' / 'no'.
--   b. mis_hijos_resumen: a padre (both link directions) and a tutor see their
--      children with no age or ficha filter, ordered by birth date; abuelo,
--      tío, hermano, otro_familiar, cónyuge and reversed padre / tutor rows
--      give nothing; en_ninos = Niños ficha or Niños age range; en_estudiantes
--      = Estudiantes ficha or ACTIVE group membership; only id, nombre,
--      apellido and the two flags per child, plus respuesta. A parent matching
--      an active custody restriction of a child does not get that child (an
--      inactive one hides nothing). An adult with no linked children gets
--      nothing. A minor, a session without a person and anon are refused.
--   c. mis_hijos_responder: saves 'si' / 'no' on the caller's own row only
--      (answering again replaces it); rejects any other value, NULL, a minor
--      and a session without a person, writing nothing; a direct UPDATE of
--      the column through the API is refused for the own row and another's.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated (or anon) with request.jwt.claim.sub set to the fixture
-- auth id; state checks run as the connection role.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Mh"):
--   1 PADRE «Pablo Uno»: padre of K1 (Niños ficha), K4 (Niños age, no ficha)
--     and A1 (adult); T1 (Estudiantes ficha) through his own 'hijo' row.
--     N1-N5 are linked to him as abuelo, tío, hermano, otro_familiar and
--     cónyuge; N6 / N7 are his own padre / tutor (reversed rows).
--   2 TUTOR «Tere Dos»: tutor of T2 (active member of a Transit group) and
--     T3 (inactive member only).
--   3 PADRE-R «Rita Tres»: padre of K1 and K2; an ACTIVE restriction of K2
--     and an INACTIVE one of K1 name her.
--   4 OTRO «Otto Cuatro»: an adult with no linked children.
--   5 MENOR «Mia Cinco»: 16 years old, linked as padre of K2.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_mh_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_mh_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_mh_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('cd580000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'cd01' WHEN 'us' THEN 'cd02' WHEN 'eq' THEN 'cd03' WHEN 'ca' THEN 'cd07'
                       WHEN 're' THEN 'cd0a' WHEN 'gr' THEN 'cd0c' END,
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
  SELECT v FROM t_mh_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.f() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('f')::date;
$$;

-- mis_hijos_resumen as 'respuesta|nombre:en_ninos/en_estudiantes,…' (children
-- sorted by name; '-' for none). plpgsql so the suite loads before the migration.
CREATE OR REPLACE FUNCTION pg_temp.resumen() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := public.mis_hijos_resumen();
BEGIN
  RETURN coalesce(r ->> 'respuesta', '-') || '|'
         || coalesce((SELECT string_agg((h ->> 'nombre') || ':' || (h ->> 'en_ninos') || '/' || (h ->> 'en_estudiantes'),
                                        ',' ORDER BY h ->> 'nombre')
                        FROM jsonb_array_elements(r -> 'hijos') h), '-');
END;
$$;

-- The children's names in the order the RPC returns them.
CREATE OR REPLACE FUNCTION pg_temp.orden() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(h.x ->> 'nombre', ',' ORDER BY h.n), '-')
            FROM jsonb_array_elements(public.mis_hijos_resumen() -> 'hijos') WITH ORDINALITY h(x, n));
END;
$$;

-- The keys of the result and of every child: 'top|child'.
CREATE OR REPLACE FUNCTION pg_temp.claves() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := public.mis_hijos_resumen();
BEGIN
  RETURN (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(r) k) || '|'
         || (SELECT string_agg(DISTINCT k, ',' ORDER BY k)
               FROM jsonb_array_elements(r -> 'hijos') h, jsonb_object_keys(h) k);
END;
$$;

-- respuesta_hijos of persons 1-5: 'n:respuesta:answered_at set,…'.
CREATE OR REPLACE FUNCTION pg_temp.respuestas() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT string_agg(n || ':' || coalesce(u.respuesta_hijos, '-') || ':' || (u.respuesta_hijos_at IS NOT NULL)::text,
                            ',' ORDER BY n)
            FROM generate_series(1, 5) n JOIN public.usuarios u ON u.id = pg_temp.id('us', n));
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_mh_ctx (k, v) VALUES ('f', (now() AT TIME ZONE 'America/Caracas')::date::text);

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Mh Campus 1', 'ZZMH1');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'mh-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 5) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'mh-' || x.n || '@example.test', 'Soltero', 'Otro',
       x.nac
  FROM (VALUES (1, 'ZZ Mh Pablo', 'Uno', DATE '1985-03-01'), (2, 'ZZ Mh Tere', 'Dos', DATE '1980-07-01'),
               (3, 'ZZ Mh Rita', 'Tres', DATE '1988-01-15'), (4, 'ZZ Mh Otto', 'Cuatro', DATE '1979-11-30'),
               (5, 'ZZ Mh Mia', 'Cinco', (pg_temp.f() - interval '16 years')::date)) AS x(n, nombre, apellido, nac);
-- Linked people (no account): K1 21, K2 22, K4 24, T1 31, T2 32, T3 33, A1 41, N1-N7 51-57.
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', x.n), x.nombre, 'ZZ Mh ' || x.nombre, 'No especificado', 'Otro', x.nac
  FROM (VALUES (21, 'K1', DATE '2019-05-01'), (22, 'K2', DATE '2019-06-01'),
               (24, 'K4', (pg_temp.f() - interval '3 years')::date),
               (31, 'T1', (pg_temp.f() - interval '15 years')::date),
               (32, 'T2', (pg_temp.f() - interval '16 years')::date),
               (33, 'T3', (pg_temp.f() - interval '14 years')::date),
               (41, 'A1', DATE '1990-01-01'),
               (51, 'N1', DATE '2019-01-01'), (52, 'N2', DATE '2019-01-02'), (53, 'N3', DATE '2019-01-03'),
               (54, 'N4', DATE '2019-01-04'), (55, 'N5', DATE '2019-01-05'), (56, 'N6', DATE '2019-01-06'),
               (57, 'N7', DATE '2019-01-07')) AS x(n, nombre, nac);

INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion)
SELECT pg_temp.id('us', v.a), pg_temp.id('us', v.b), v.t::public.enum_tipo_relacion
  FROM (VALUES (21, 1, 'padre'), (24, 1, 'padre'), (41, 1, 'padre'), (1, 31, 'hijo'),
               (51, 1, 'abuelo'), (52, 1, 'tio'), (53, 1, 'hermano'), (54, 1, 'otro_familiar'), (55, 1, 'conyuge'),
               (1, 56, 'padre'), (1, 57, 'tutor'),
               (32, 2, 'tutor'), (33, 2, 'tutor'),
               (21, 3, 'padre'), (22, 3, 'padre'),
               (22, 5, 'padre')) AS v(a, b, t);

INSERT INTO public.ninos_fichas (usuario_id, grado) VALUES (pg_temp.id('us', 21), 1), (pg_temp.id('us', 22), 1);

INSERT INTO public.ninos_custodia_restricciones (id, nino_id, persona_nombre, respaldo, activa) VALUES
  (pg_temp.id('re', 1), pg_temp.id('us', 22), 'zz mh  RITA tres', 'ZZ Orden 1', true),
  (pg_temp.id('re', 2), pg_temp.id('us', 21), 'ZZ Mh Rita Tres', 'ZZ Orden 2', false);

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Mh Experiencia'), (2, 1, 'estudiantes', 'ZZ Mh Estudiantes'),
               (3, 2, 'estudiantes', 'ZZ Mh Transit'), (4, 3, 'estudiantes', 'Grupos de Chicas')) AS v(n, p, experiencia, label);
INSERT INTO public.estudiantes_escala (campus_id, numero, etiqueta, ambito_id)
VALUES (pg_temp.id('ca', 1), 1, '1º', pg_temp.id('eq', 3));
INSERT INTO public.estudiantes_fichas (persona_id, campus_id, anio_actual) VALUES (pg_temp.id('us', 31), pg_temp.id('ca', 1), 1);
INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio)
VALUES (pg_temp.id('gr', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 4), 'ZZ Mh G1', 1);
INSERT INTO public.estudiantes_grupo_miembros (grupo_id, persona_id, estado, activo, retirado_at) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 32), 'miembro', true, NULL),
  (pg_temp.id('gr', 1), pg_temp.id('us', 33), 'visitante', false, now());

GRANT INSERT, SELECT ON t_mh_failures, t_mh_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.sin_persona(),
  pg_temp.ctx(text), pg_temp.f(), pg_temp.resumen(), pg_temp.orden(), pg_temp.claves()
  TO authenticated, anon;

-- ── a. grants and shape ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: both RPCs are definer with an empty search_path, EXECUTE for authenticated only',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f), '-')
       FROM unnest(ARRAY['public.mis_hijos_resumen()', 'public.mis_hijos_responder(text)']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT string_agg(p.proname || ':' || p.n, ',' ORDER BY p.proname)
       FROM (SELECT p.proname, count(*)::text AS n FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('mis_hijos_resumen', 'mis_hijos_responder')
              GROUP BY p.proname) p$q$,
  'mis_hijos_responder:1,mis_hijos_resumen:1');
SELECT pg_temp.assert_eq('a: no client role may UPDATE the answer columns',
  $q$SELECT string_agg(r || '.' || c || ':' || has_column_privilege(r, 'public.usuarios', c, 'UPDATE')::text, ',' ORDER BY r, c)
       FROM unnest(ARRAY['anon', 'authenticated']) r, unnest(ARRAY['respuesta_hijos', 'respuesta_hijos_at']) c$q$,
  'anon.respuesta_hijos:false,anon.respuesta_hijos_at:false,authenticated.respuesta_hijos:false,authenticated.respuesta_hijos_at:false');
SELECT pg_temp.assert_raises('a: the column takes only si / no',
  $q$UPDATE public.usuarios SET respuesta_hijos = 'tal vez' WHERE id = pg_temp.id('us', 4)$q$, '23514');
SELECT pg_temp.assert_eq('a: nobody has answered yet', 'SELECT pg_temp.respuestas()',
  '1:-:false,2:-:false,3:-:false,4:-:false,5:-:false');

-- ── b. mis_hijos_resumen ─────────────────────────────────────────────

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the padre gets K1 (ficha), K4 (Niños age), T1 (his hijo row, Estudiantes ficha) and A1 (adult); no other relation type',
  'SELECT pg_temp.resumen()', '-|A1:false/false,K1:true/false,K4:true/false,T1:false/true');
SELECT pg_temp.assert_eq('b: … ordered by birth date', 'SELECT pg_temp.orden()', 'A1,T1,K1,K4');
SELECT pg_temp.assert_eq('b: … with only respuesta and hijos; id, nombre, apellido and the two flags per child',
  'SELECT pg_temp.claves()', 'hijos,respuesta|apellido,en_estudiantes,en_ninos,id,nombre');
SELECT pg_temp.assert_eq('b: … the ids and apellidos are the children''s',
  $q$SELECT string_agg(((h ->> 'id')::uuid = pg_temp.id('us', CASE h ->> 'nombre' WHEN 'A1' THEN 41 WHEN 'T1' THEN 31
                                                                                  WHEN 'K1' THEN 21 WHEN 'K4' THEN 24 END))::text
                       || ':' || (h ->> 'apellido'), ',' ORDER BY h ->> 'nombre')
       FROM jsonb_array_elements(public.mis_hijos_resumen() -> 'hijos') h$q$,
  'true:ZZ Mh A1,true:ZZ Mh K1,true:ZZ Mh K4,true:ZZ Mh T1');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: the tutor gets T2 (active group member) and T3 (inactive member only: not in Estudiantes)',
  'SELECT pg_temp.resumen()', '-|T2:false/true,T3:false/false');

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: the custody-restricted padre does not get K2; the inactive restriction hides nothing',
  'SELECT pg_temp.resumen()', '-|K1:true/false');

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('b: an adult with no linked children gets nothing of anyone else''s',
  'SELECT pg_temp.resumen()', '-|-');

SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('b: a minor is refused',
  'SELECT public.mis_hijos_resumen()', '42501', 'sin_autoridad');

SELECT pg_temp.sin_persona();
SELECT pg_temp.assert_raises('b: a session without a person is refused',
  'SELECT public.mis_hijos_resumen()', '42501', 'sin_autoridad');

-- ── c. mis_hijos_responder ───────────────────────────────────────────

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('c: an answer other than si / no is refused',
  $q$SELECT public.mis_hijos_responder('tal vez')$q$, '22023', 'datos_invalidos');
SELECT pg_temp.assert_raises('c: … also in another case',
  $q$SELECT public.mis_hijos_responder('No')$q$, '22023', 'datos_invalidos');
SELECT pg_temp.assert_raises('c: … and NULL',
  'SELECT public.mis_hijos_responder(NULL)', '22023', 'datos_invalidos');
SELECT pg_temp.assert_raises('c: a direct UPDATE of another person''s answer is refused',
  $q$UPDATE public.usuarios SET respuesta_hijos = 'no', respuesta_hijos_at = now() WHERE id = pg_temp.id('us', 1)$q$, '42501');
SELECT pg_temp.assert_raises('c: … and of the own answer',
  $q$UPDATE public.usuarios SET respuesta_hijos = 'no' WHERE id = pg_temp.id('us', 4)$q$, '42501');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('c: a minor cannot answer',
  $q$SELECT public.mis_hijos_responder('no')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.sin_persona();
SELECT pg_temp.assert_raises('c: a session without a person cannot answer',
  $q$SELECT public.mis_hijos_responder('no')$q$, '42501', 'sin_autoridad');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals wrote nothing', 'SELECT pg_temp.respuestas()',
  '1:-:false,2:-:false,3:-:false,4:-:false,5:-:false');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('c: the adult with no children answers no', $q$SELECT public.mis_hijos_responder('no')$q$, 'no');
SELECT pg_temp.assert_eq('c: … and reads it back with no children', 'SELECT pg_temp.resumen()', 'no|-');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: the padre answers no', $q$SELECT public.mis_hijos_responder('no')$q$, 'no');
SELECT pg_temp.assert_eq('c: … then si, which replaces it', $q$SELECT public.mis_hijos_responder('si')$q$, 'si');
SELECT pg_temp.assert_eq('c: … and reads si with his children',
  'SELECT pg_temp.resumen()', 'si|A1:false/false,K1:true/false,K4:true/false,T1:false/true');
RESET ROLE;
SELECT pg_temp.assert_eq('c: only the callers'' own rows changed', 'SELECT pg_temp.respuestas()',
  '1:si:true,2:-:false,3:-:false,4:no:true,5:-:false');

-- ── d. anon ──────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_raises('d: anon cannot run mis_hijos_resumen', 'SELECT public.mis_hijos_resumen()', '42501');
SELECT pg_temp.assert_raises('d: anon cannot run mis_hijos_responder',
  $q$SELECT public.mis_hijos_responder('no')$q$, '42501');
RESET ROLE;
SELECT pg_temp.assert_eq('d: anon wrote nothing', 'SELECT pg_temp.respuestas()',
  '1:si:true,2:-:false,3:-:false,4:no:true,5:-:false');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_mh_failures);
END;
$$;
