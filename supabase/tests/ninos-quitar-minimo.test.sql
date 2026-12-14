-- T3 (odd/tasks/pendientes-tecnicos.md, S4: «quitar un mínimo guardado de
-- Niños (volver a la suma de salones)») — migration
-- 20261208530000_ninos_quitar_minimo.sql: ninos_cobertura_minimo_fijar with
-- p_minimo NULL removes the saved minimum and returns the effective one.
--
-- Covers:
--   q1-q2. Non-null behavior unchanged: set, upsert, 0 kept, returned value;
--      minimo_invalido for -1 and 101 (before turno_invalido); sin_autoridad
--      first.
--   q3. Unauthorized removal: a sub-área coordinator, a member, no session and
--      another área's coordinator get 42501 sin_autoridad; the rows stay.
--   q4. A removal is validated as a write: turno_invalido (unknown, inactive,
--      not served), equipo_no_es_area (a sub-área), equipo_invalido (the
--      Dirección de Niños); the rows stay.
--   q5. The director removes Waumba T1: the row is gone; the editor's read
--      (ninos_cobertura_minimos_leer) shows minimo_guardado JSON null and
--      minimo_efectivo = suma_salones = the returned value (W1 2 + W2 0; the
--      inactive W3 and UpStreet's U1 not added).
--   q6. Removing when nothing is saved is a no-op returning the sum; the área
--      coordinator removes a saved 0 (back to the sum).
--   q7. The sum is the área's own: removing UpStreet T1 returns 1.
--   q8. Catalog: same signature, definer, volatile, empty search_path,
--      EXECUTE for authenticated only.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- the fixture is written as the connection role (the minimums through the
-- RPC). Before the migration a NULL minimum is minimo_invalido, so q4-q7
-- fail (RED); q1-q3 and q8 pin the previous behavior and stay green.
--
-- People (usuario n = auth n, «ZZ NqP»): 1 ADMIN · 4 NIN (direct on Niños) ·
--   5 COORD-W (coordinate on Waumba) · 6 COORD-ANF (coordinate on
--   Anfitriones) · 7 COORD-U (coordinate on UpStreet) · 8 MIEMBRO.
-- Tree: Experiencia (1) → Niños (2) → Waumba (3; salones W1 min 2, W2 min 0,
--   W3 min 5 inactive) → Anfitriones (4); Niños → UpStreet (6; salón U1 min 1).
-- Turnos (C1): T1 «9:00», T2 «11:30», T3 «17:00» Sundays, T5 «Inactivo»
--   inactive. Waumba lists T1, T2; UpStreet T1.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_nq_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_nq_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_nq_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0530000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'ca' THEN 'a003' WHEN 'eq' THEN 'a004'
                       WHEN 'tu' THEN 'a007' WHEN 'sa' THEN 'a008' WHEN 'xx' THEN 'a0ff' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- The fixture number n of a uuid built by pg_temp.id(p_kind, n); '?' for any other.
CREATE OR REPLACE FUNCTION pg_temp.n(p_kind text, p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN left(p::text, 24) = left(pg_temp.id(p_kind, 0)::text, 24)
              THEN ('x' || right(p::text, 8))::bit(32)::int::text ELSE '?' END;
$$;

-- What p_sql returns to person p_n (NULL = no session) as authenticated;
-- {"error": SQLSTATE, "msg": SQLERRM} on error. p_sql must not call pg_temp.
CREATE OR REPLACE FUNCTION pg_temp.llamar(p_n int, p_sql text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_res jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', CASE WHEN p_n IS NULL THEN '' ELSE pg_temp.id('au', p_n)::text END, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  EXECUTE p_sql INTO v_res;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN jsonb_build_object('error', SQLSTATE, 'msg', SQLERRM);
END;
$$;

-- ninos_cobertura_minimo_fijar(equipo, turno, minimo) by person p_n:
-- the returned minimum, or 'SQLSTATE message'.
CREATE OR REPLACE FUNCTION pg_temp.fijar(p_n int, p_equipo uuid, p_turno uuid, p_minimo int)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v jsonb := pg_temp.llamar(p_n, format('SELECT to_jsonb(public.ninos_cobertura_minimo_fijar(%L::uuid, %L::uuid, %s))',
                                        p_equipo, p_turno, coalesce(p_minimo::text, 'NULL')));
BEGIN
  RETURN CASE WHEN jsonb_typeof(v) = 'object' AND v ? 'error' THEN (v ->> 'error') || ' ' || (v ->> 'msg')
              ELSE v::text END;
END;
$$;

-- The turnos of área eq p_area in ninos_cobertura_minimos_leer for person p_n:
-- 'T n:jsonb type of minimo_guardado:minimo_guardado (- when null):suma_salones:minimo_efectivo',
-- comma-joined in payload order; 'SQLSTATE message' on error; 'none' without the área.
CREATE OR REPLACE FUNCTION pg_temp.leer_area(p_n int, p_area int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := pg_temp.llamar(p_n, 'SELECT public.ninos_cobertura_minimos_leer()');
BEGIN
  IF p ? 'error' THEN
    RETURN (p ->> 'error') || ' ' || (p ->> 'msg');
  END IF;
  RETURN coalesce((
    SELECT string_agg('T' || pg_temp.n('tu', (t ->> 'turno_id')::uuid) || ':' || jsonb_typeof(t -> 'minimo_guardado')
                      || ':' || coalesce(t ->> 'minimo_guardado', '-') || ':' || (t ->> 'suma_salones')
                      || ':' || (t ->> 'minimo_efectivo'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'areas') a
      CROSS JOIN LATERAL jsonb_array_elements(a -> 'turnos') WITH ORDINALITY AS y(t, o)
     WHERE a ->> 'area_id' = pg_temp.id('eq', p_area)::text), 'none');
END;
$$;

-- The fixture rows of ninos_cobertura_minimos, 'equipo n|turno n|minimo' sorted.
-- plpgsql, VOLATILE: called in its own statement, it sees the writes of the
-- statements before it. Called as the owner: no API role can read the table.
CREATE OR REPLACE FUNCTION pg_temp.minimos() RETURNS text LANGUAGE plpgsql VOLATILE AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(e.n || '|' || t.n || '|' || m.minimo, ',' ORDER BY e.n, t.n), 'none')
            FROM public.ninos_cobertura_minimos m
            JOIN generate_series(1, 12) AS e(n) ON m.equipo_id = pg_temp.id('eq', e.n)
            JOIN generate_series(1, 9) AS t(n) ON m.turno_id = pg_temp.id('tu', t.n));
END;
$$;

-- ── fixture ──────────────────────────────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-nq-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM unnest(ARRAY[1, 4, 5, 6, 7, 8]) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ NqP', 'U' || n, 'zz-nq-' || n || '@example.test',
       'No especificado'::public.enum_estado_civil, 'Otro'::public.enum_genero
  FROM unnest(ARRAY[1, 4, 5, 6, 7, 8]) AS n;

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 1), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Nq Campus 1', 'ZZNQ1');

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Nq Experiencia'), (2, 1, 'ninos', 'ZZ Nq Niños'),
               (3, 2, 'ninos', 'ZZ Nq Waumba'), (4, 3, 'ninos', 'ZZ Nq Anfitriones'),
               (6, 2, 'ninos', 'ZZ Nq UpStreet')) AS v(n, p, experiencia, label);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden,
                                  min_voluntarios, activo)
SELECT pg_temp.id('sa', v.n), pg_temp.id('ca', 1), pg_temp.id('eq', v.e), v.area, v.nombre, 20, NULL, NULL, v.n,
       v.minimo, v.activo
  FROM (VALUES (1, 3, 'waumba', 'ZZ Nq W1', 2, true), (2, 3, 'waumba', 'ZZ Nq W2', 0, true),
               (3, 3, 'waumba', 'ZZ Nq W3', 5, false), (4, 6, 'upstreet', 'ZZ Nq U1', 1, true))
       AS v(n, e, area, nombre, minimo, activo);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', v.n), pg_temp.id('ca', 1), v.nombre, 0::smallint, v.hora::time, 950 + v.n, v.activo, 'semanal'
  FROM (VALUES (1, 'ZZ Nq 9:00', '09:00', true), (2, 'ZZ Nq 11:30', '11:30', true),
               (3, 'ZZ Nq 17:00', '17:00', true), (5, 'ZZ Nq Inactivo', '08:00', false)) AS v(n, nombre, hora, activo);

INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id, min_servidores)
SELECT pg_temp.id('eq', v.e), pg_temp.id('tu', v.t), 0
  FROM (VALUES (3, 1), (3, 2), (6, 1)) AS v(e, t);

DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 8) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', x.n), x.cap, 'dream_team', 'equipo', pg_temp.id('eq', x.e)::text
  FROM (VALUES (4, 'dream_team.direct', 2), (5, 'dream_team.coordinate', 3), (6, 'dream_team.coordinate', 4),
               (7, 'dream_team.coordinate', 6)) AS x(n, cap, e);

-- ── q1-q2. non-null behavior unchanged ───────────────────────────────

SELECT pg_temp.assert_eq('q1: set, upsert, 0 kept; the stored value is returned',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 3),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 7),
       pg_temp.fijar(5, pg_temp.id('eq', 3), pg_temp.id('tu', 2), 0),
       pg_temp.fijar(7, pg_temp.id('eq', 6), pg_temp.id('tu', 1), 4))$q$,
  '3,7,0,4');
SELECT pg_temp.assert_eq('q1b: … the table holds exactly those minimums',
  $q$SELECT pg_temp.minimos()$q$, '3|1|7,3|2|0,6|1|4');
SELECT pg_temp.assert_eq('q2: minimo_invalido for -1 and 101 (before turno_invalido); sin_autoridad first',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), -1),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 101),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('xx', 1), 101),
       pg_temp.fijar(6, pg_temp.id('eq', 3), pg_temp.id('tu', 1), -1))$q$,
  '22023 minimo_invalido,22023 minimo_invalido,22023 minimo_invalido,42501 sin_autoridad');

-- ── q3. unauthorized removal ─────────────────────────────────────────

SELECT pg_temp.assert_eq('q3: sin_autoridad: sub-área coordinator, member, no session, another área''s coordinator',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(6, pg_temp.id('eq', 3), pg_temp.id('tu', 1), NULL),
       pg_temp.fijar(8, pg_temp.id('eq', 3), pg_temp.id('tu', 1), NULL),
       pg_temp.fijar(NULL, pg_temp.id('eq', 3), pg_temp.id('tu', 1), NULL),
       pg_temp.fijar(7, pg_temp.id('eq', 3), pg_temp.id('tu', 1), NULL))$q$,
  (SELECT string_agg('42501 sin_autoridad', ',') FROM generate_series(1, 4)));
SELECT pg_temp.assert_eq('q3b: … the rows are unchanged',
  $q$SELECT pg_temp.minimos()$q$, '3|1|7,3|2|0,6|1|4');

-- ── q4. a removal is validated as a write ────────────────────────────

SELECT pg_temp.assert_eq('q4: turno_invalido (unknown, inactive, not served), equipo_no_es_area, equipo_invalido',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('xx', 1), NULL),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 5), NULL),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 3), NULL),
       pg_temp.fijar(4, pg_temp.id('eq', 4), pg_temp.id('tu', 1), NULL),
       pg_temp.fijar(1, pg_temp.id('eq', 2), pg_temp.id('tu', 1), NULL))$q$,
  '22023 turno_invalido,22023 turno_invalido,22023 turno_invalido,22023 equipo_no_es_area,22023 equipo_invalido');
SELECT pg_temp.assert_eq('q4b: … the rows are unchanged',
  $q$SELECT pg_temp.minimos()$q$, '3|1|7,3|2|0,6|1|4');

-- ── q5. the director removes Waumba T1 ───────────────────────────────

INSERT INTO t_nq_ctx (k, v) VALUES ('quitar_t1', pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), NULL));
SELECT pg_temp.assert_eq('q5: the removal returns the sum of Waumba''s active salones (W1 2 + W2 0)',
  $q$SELECT v FROM t_nq_ctx WHERE k = 'quitar_t1'$q$, '2');
SELECT pg_temp.assert_eq('q5b: … the Waumba T1 row is gone, the others stay',
  $q$SELECT pg_temp.minimos()$q$, '3|2|0,6|1|4');
SELECT pg_temp.assert_eq('q5c: … the editor reads minimo_guardado null and minimo_efectivo = suma_salones = the returned value',
  $q$SELECT pg_temp.leer_area(4, 3) || ' / '
            || (split_part(split_part(pg_temp.leer_area(4, 3), ',', 1), ':', 5)
                = (SELECT v FROM t_nq_ctx WHERE k = 'quitar_t1'))::text$q$,
  'T1:null:-:2:2,T2:number:0:2:0 / true');

-- ── q6. no-op removal; removing a saved 0 ────────────────────────────

SELECT pg_temp.assert_eq('q6: removing again (nothing saved) returns the sum; the área coordinator removes a saved 0',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), NULL),
       pg_temp.fijar(5, pg_temp.id('eq', 3), pg_temp.id('tu', 2), NULL))$q$,
  '2,2');
SELECT pg_temp.assert_eq('q6b: … only UpStreet''s row stays',
  $q$SELECT pg_temp.minimos()$q$, '6|1|4');
SELECT pg_temp.assert_eq('q6c: … the editor reads both Waumba turnos back at the sum',
  $q$SELECT pg_temp.leer_area(4, 3)$q$, 'T1:null:-:2:2,T2:null:-:2:2');

-- ── q7. the sum is the área's own ────────────────────────────────────

SELECT pg_temp.assert_eq('q7: removing UpStreet T1 returns UpStreet''s sum (U1 1)',
  $q$SELECT pg_temp.fijar(7, pg_temp.id('eq', 6), pg_temp.id('tu', 1), NULL)$q$, '1');
SELECT pg_temp.assert_eq('q7b: … no row left; the editor reads UpStreet T1 at its sum',
  $q$SELECT pg_temp.minimos() || ' / ' || pg_temp.leer_area(4, 6)$q$, 'none / T1:null:-:1:1');

-- ── q8. catalog ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('q8: one signature, definer, volatile, empty search_path, EXECUTE for authenticated only',
  $q$SELECT string_agg(concat_ws('|', pg_get_function_identity_arguments(p.oid), pg_get_function_result(p.oid),
                                 p.prosecdef, p.provolatile::text, array_to_string(p.proconfig, ','),
                                 has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                                 has_function_privilege('anon', p.oid, 'EXECUTE'),
                                 EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')),
                       ' ; ')
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'ninos_cobertura_minimo_fijar'$q$,
  'p_equipo uuid, p_turno uuid, p_minimo integer|integer|t|v|search_path=""|t|f|f');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_nq_failures);
END;
$$;
