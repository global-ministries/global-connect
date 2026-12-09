-- T5 (odd/tasks/mis-hijos-unificado.md, S6, S5) — the salón calls the parent
-- inside the app (20261208260000_ninos_llamados_padres.sql).
--
-- Covers:
--   a. ninos_llamar_padre(uuid, text, text), ninos_llamados_salon(uuid),
--      ninos_llamado_cancelar(uuid), mis_llamados() and
--      mis_llamados_atender(uuid) are SECURITY DEFINER with an empty
--      search_path, one signature each, EXECUTE for authenticated only (not
--      anon, not PUBLIC). ninos_llamados has RLS on and no privilege for anon
--      or authenticated (a direct SELECT is refused). The two reads return
--      exactly their columns: no parent data in the salón read, no ficha or
--      custody data in the parent read.
--   b. Calling: the anfitrión of the salón calls (motivo, note, who, salón
--      and child stored); the same check-in cannot get a second open call
--      (23505 llamado_abierto); the anfitrión of another salón, an adult with
--      no salón, the parent himself and a session without a person are refused
--      (42501); a visit that ended (picked up) or of another day cannot be
--      called (22023 visita_terminada); a team member restricted by custody
--      for that child is refused (42501); an unknown motivo and a note over
--      200 characters are refused (22023). Nothing is written on a refusal.
--   c. ninos_llamados_salon: the active check-ins of today in that salón with
--      their open call (motivo, note, when, attended or not), not a child who
--      left nor one of another day; the custody-restricted líder does not see
--      that child; whoever does not see the salón is refused.
--   d. mis_llamados: the padre and the tutor see the open calls of their
--      children with an active visit today (child, salón, motivo, note); the
--      abuelo, another adult, a team member and the custody-restricted padre
--      see nothing; a minor and a session without a person are refused.
--   e. mis_llamados_atender: only the padre / tutor of that child marks it
--      (abuelo, restricted padre, another adult, the team and a tutor of
--      another child are refused, nothing written); the salón and the other
--      parent see it attended; again is harmless and keeps who answered first.
--   f. ninos_llamado_cancelar: only whoever sees the call's salón (not the
--      parent, not another salón's anfitrión) closes it; it leaves both lists;
--      cancelling or attending it again → 22023 llamado_cerrado; a new call
--      on that check-in is allowed after.
--   g. After the pickup the call is gone from both lists, the child cannot be
--      called, and the call can no longer be attended or cancelled.
--   h. anon cannot run any of the five.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated (or anon) with request.jwt.claim.sub set to the fixture
-- auth id; fixture ids are computed by pg_temp helpers before the role
-- switch; state checks run as the connection role.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Ll"):
--   1 PADRE: padre of K1, K2, K3 and K4.
--   2 TUTOR: tutor of K1.
--   3 ABUELO: abuelo of K1.
--   4 PADRE-R «ZZ Ll Rafael Pérez»: padre of K1; an active custody
--     restriction of K1 names him.
--   5 OTRO: an adult with no children and no salón.
--   6 MENOR: 16 years old, linked as padre of K1.
--   7 ANFI-1: Anfitriones of W1 (salón S1).
--   8 LÍDER-R «ZZ Ll Marta Gómez»: dream_team.lead on W1 (sees S1); an active
--     custody restriction of K5 names her.
--   9 ANFI-2: Anfitriones of W2 (salón S2) only.
-- Children (no account): K1-K5 21-25.
-- Campus C1, turno T1; F = today (Caracas):
--   K1 S1 F inside (ci 21) · K2 S1 F picked up (ci 22) · K3 S1 F-1 inside
--   (ci 23) · K4 S2 F inside (ci 24) · K5 S1 F inside (ci 25).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ll_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_ll_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ll_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('cd5a0000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'cd01' WHEN 'us' THEN 'cd02' WHEN 'eq' THEN 'cd03' WHEN 'ro' THEN 'cd04'
                       WHEN 'sa' THEN 'cd05' WHEN 'tu' THEN 'cd06' WHEN 'ca' THEN 'cd07' WHEN 'ci' THEN 'cd08'
                       WHEN 'vi' THEN 'cd09' WHEN 're' THEN 'cd0a' END,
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
  SELECT v FROM t_ll_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.f() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('f')::date;
$$;

-- Child usuario id → its fixture name.
CREATE OR REPLACE FUNCTION pg_temp.nom(p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p WHEN pg_temp.id('us', 21) THEN 'K1' WHEN pg_temp.id('us', 22) THEN 'K2' WHEN pg_temp.id('us', 23) THEN 'K3'
                WHEN pg_temp.id('us', 24) THEN 'K4' WHEN pg_temp.id('us', 25) THEN 'K5' ELSE '?' END;
$$;

-- Calls check-in n and keeps the call id under p_k; a refusal is a failure of p_case.
-- plpgsql so the suite loads before the migration.
CREATE OR REPLACE FUNCTION pg_temp.llamar_ok(p_case text, p_k text, p_ci int, p_motivo text, p_nota text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v uuid;
BEGIN
  v := public.ninos_llamar_padre(pg_temp.id('ci', p_ci), p_motivo, p_nota);
  IF v IS NULL THEN
    PERFORM pg_temp.fail(p_case, 'no call id');
    RETURN;
  END IF;
  INSERT INTO t_ll_ctx (k, v) VALUES (p_k, v::text);
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'got error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.llamar(p_ci int, p_motivo text, p_nota text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.ninos_llamar_padre(pg_temp.id('ci', p_ci), p_motivo, p_nota);
END;
$$;

-- ninos_llamados_salon of salón n as 'child:motivo:attended,…' ('-' for no call / not attended → 'no').
CREATE OR REPLACE FUNCTION pg_temp.salon(p_salon int) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(pg_temp.nom(x.nino_id) || ':' || coalesce(x.motivo, '-') || ':'
                                     || CASE WHEN x.llamado_id IS NULL THEN '-' WHEN x.atendido_at IS NULL THEN 'no' ELSE 'si' END,
                                     ',' ORDER BY pg_temp.nom(x.nino_id)), '-')
            FROM public.ninos_llamados_salon(pg_temp.id('sa', p_salon)) x);
END;
$$;

-- mis_llamados as 'child:nombre:salón:motivo:nota:attended,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.mis() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(pg_temp.nom(x.nino_id) || ':' || x.nombre || ':' || x.salon || ':' || x.motivo || ':'
                                     || coalesce(x.nota, '-') || ':' || CASE WHEN x.atendido_at IS NULL THEN 'no' ELSE 'si' END,
                                     ',' ORDER BY pg_temp.nom(x.nino_id)), '-')
            FROM public.mis_llamados() x);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.atender(p_k text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.mis_llamados_atender(pg_temp.ctx(p_k)::uuid);
  RETURN 'ok';
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.cancelar(p_k text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.ninos_llamado_cancelar(pg_temp.ctx(p_k)::uuid);
  RETURN 'ok';
END;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_ll_ctx (k, v) VALUES
  ('f', (now() AT TIME ZONE 'America/Caracas')::date::text),
  ('nota larga', repeat('x', 201));

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Ll Campus 1', 'ZZLL1');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'll-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 9) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'll-' || x.n || '@example.test', 'Soltero', 'Otro',
       x.nac
  FROM (VALUES (1, 'ZZ Ll', 'U1', DATE '1985-03-01'), (2, 'ZZ Ll', 'U2', DATE '1980-07-01'),
               (3, 'ZZ Ll', 'U3', DATE '1950-01-15'), (4, 'ZZ Ll Rafael', 'Pérez', DATE '1979-11-30'),
               (5, 'ZZ Ll', 'U5', DATE '1990-02-02'), (6, 'ZZ Ll', 'U6', (pg_temp.f() - interval '16 years')::date),
               (7, 'ZZ Ll', 'U7', DATE '1995-05-05'), (8, 'ZZ Ll Marta', 'Gómez', DATE '1993-03-03'),
               (9, 'ZZ Ll', 'U9', DATE '1992-02-02')) AS x(n, nombre, apellido, nac);
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', n), 'K' || (n - 20), 'ZZ Ll K' || (n - 20), 'No especificado', 'Otro', DATE '2019-05-01'
  FROM generate_series(21, 25) AS n;

INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion)
SELECT pg_temp.id('us', v.a), pg_temp.id('us', v.b), v.t::public.enum_tipo_relacion
  FROM (VALUES (21, 1, 'padre'), (22, 1, 'padre'), (23, 1, 'padre'), (24, 1, 'padre'),
               (21, 2, 'tutor'),
               (21, 3, 'abuelo'),
               (21, 4, 'padre'),
               (21, 6, 'padre')) AS v(a, b, t);

INSERT INTO public.ninos_custodia_restricciones (id, nino_id, persona_nombre, respaldo, activa) VALUES
  (pg_temp.id('re', 1), pg_temp.id('us', 21), 'zz ll  RAFAEL perez', 'ZZ Orden 1', true),
  (pg_temp.id('re', 2), pg_temp.id('us', 25), 'ZZ Ll Marta Gomez', 'ZZ Orden 2', true);

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'ninos', NULL, 'ZZ Ll R', true),
  (pg_temp.id('eq', 2), 'ninos', pg_temp.id('eq', 1), 'ZZ Ll W1', true),
  (pg_temp.id('eq', 3), 'ninos', pg_temp.id('eq', 1), 'ZZ Ll W2', true),
  (pg_temp.id('eq', 4), 'ninos', pg_temp.id('eq', 2), 'Anfitriones', true),
  (pg_temp.id('eq', 5), 'ninos', pg_temp.id('eq', 3), 'Anfitriones', true);
INSERT INTO public.dream_team_roles (id, equipo_id, label, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 4), 'Anfitrión', true),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 5), 'Anfitrión', true);
INSERT INTO public.dream_team_servicios (persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual) VALUES
  (pg_temp.id('us', 7), pg_temp.id('eq', 4), pg_temp.id('ro', 1), 'activo', now(), 'admin_asignacion'),
  (pg_temp.id('us', 9), pg_temp.id('eq', 5), pg_temp.id('ro', 2), 'activo', now(), 'admin_asignacion');
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 9) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 8), 'dream_team.lead', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'upstreet', 'ZZ Ll S1', 20, 1, 1, -100),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 3), 'upstreet', 'ZZ Ll S2', 20, 1, 1, -99);
INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo) VALUES
  (pg_temp.id('tu', 1), pg_temp.id('ca', 1), 'ZZ Ll Niños', extract(dow FROM pg_temp.f())::smallint, '09:00', 903, true, 'semanal');
INSERT INTO public.ninos_fichas (usuario_id, grado)
SELECT pg_temp.id('us', n), 1 FROM generate_series(21, 25) AS n;
INSERT INTO public.ninos_checkins (id, nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_at, -- noqa: insert-into
                                   salida_at, retirado_por_nombre)
SELECT pg_temp.id('ci', v.n), pg_temp.id('us', v.n), pg_temp.id('sa', v.s), pg_temp.id('tu', 1), pg_temp.id('ca', 1),
       pg_temp.f() - v.dias, pg_temp.id('vi', v.n), v.codigo, v.entrada, v.salida, CASE WHEN v.salida IS NOT NULL THEN 'ZZ Ll U1' END
  FROM (VALUES (21, 1, 0, '7401', now() - interval '30 minutes', NULL::timestamptz),
               (22, 1, 0, '7402', now() - interval '40 minutes', now() - interval '5 minutes'),
               (23, 1, 1, '7403', now() - interval '1 day', NULL),
               (24, 2, 0, '7404', now() - interval '20 minutes', NULL),
               (25, 1, 0, '7405', now() - interval '10 minutes', NULL)) AS v(n, s, dias, codigo, entrada, salida);

GRANT INSERT, SELECT ON t_ll_failures, t_ll_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.sin_persona(),
  pg_temp.ctx(text), pg_temp.f(), pg_temp.nom(uuid), pg_temp.llamar_ok(text, text, int, text, text),
  pg_temp.llamar(int, text, text), pg_temp.salon(int), pg_temp.mis(), pg_temp.atender(text), pg_temp.cancelar(text)
  TO authenticated, anon;

-- ── a. grants and shape ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: the five RPCs are definer, empty search_path, authenticated only',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f), '-')
       FROM unnest(ARRAY['public.ninos_llamar_padre(uuid, text, text)', 'public.ninos_llamados_salon(uuid)',
                         'public.ninos_llamado_cancelar(uuid)', 'public.mis_llamados()',
                         'public.mis_llamados_atender(uuid)']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT coalesce(string_agg(x.proname || ':' || x.n, ',' ORDER BY x.proname), '-')
       FROM (SELECT p.proname, count(*) AS n FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('ninos_llamar_padre', 'ninos_llamados_salon', 'ninos_llamado_cancelar',
                                  'mis_llamados', 'mis_llamados_atender')
              GROUP BY p.proname) x$q$,
  'mis_llamados:1,mis_llamados_atender:1,ninos_llamado_cancelar:1,ninos_llamados_salon:1,ninos_llamar_padre:1');
SELECT pg_temp.assert_eq('a: ninos_llamados has RLS on and no privilege for authenticated or anon',
  $q$SELECT has_table_privilege('authenticated', 'public.ninos_llamados', 'SELECT,INSERT,UPDATE,DELETE')::text || '/'
            || has_table_privilege('anon', 'public.ninos_llamados', 'SELECT,INSERT,UPDATE,DELETE')::text || '/'
            || (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.ninos_llamados'::regclass)::text$q$,
  'false/false/true');
SELECT pg_temp.assert_eq('a: the salón read returns the check-in, the child and its call only',
  $q$SELECT pg_get_function_result('public.ninos_llamados_salon(uuid)'::regprocedure)$q$,
  'TABLE(checkin_id uuid, nino_id uuid, llamado_id uuid, motivo text, nota text, llamado_at timestamp with time zone, atendido_at timestamp with time zone)');
SELECT pg_temp.assert_eq('a: the parent read returns the call, the child''s name and the salón only',
  $q$SELECT pg_get_function_result('public.mis_llamados()'::regprocedure)$q$,
  'TABLE(llamado_id uuid, nino_id uuid, nombre text, salon text, motivo text, nota text, created_at timestamp with time zone, atendido_at timestamp with time zone)');

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_raises('a: a direct SELECT on ninos_llamados is refused', 'SELECT count(*) FROM public.ninos_llamados', '42501');

-- ── b. calling (S6) ──────────────────────────────────────────────────

SELECT pg_temp.as_persona(7);
SELECT pg_temp.llamar_ok('b: the anfitrión of the salón calls the parent of K1', 'l1', 21, 'panal', '  Trae pañales  ');
SELECT pg_temp.assert_raises('b: a second open call for the same check-in is refused',
  $q$SELECT pg_temp.llamar(21, 'consolar')$q$, '23505', 'llamado_abierto');
SELECT pg_temp.assert_raises('b: a visit that ended (picked up) cannot be called',
  $q$SELECT pg_temp.llamar(22, 'recoger')$q$, '22023', 'visita_terminada');
SELECT pg_temp.assert_raises('b: a visit of another day cannot be called',
  $q$SELECT pg_temp.llamar(23, 'recoger')$q$, '22023', 'visita_terminada');
SELECT pg_temp.assert_raises('b: an unknown motivo is refused', $q$SELECT pg_temp.llamar(25, 'fiesta')$q$, '22023', 'motivo_invalido');
SELECT pg_temp.assert_raises('b: no motivo is refused', $q$SELECT pg_temp.llamar(25, NULL)$q$, '22023', 'motivo_invalido');
SELECT pg_temp.assert_raises('b: a note over 200 characters is refused',
  $q$SELECT pg_temp.llamar(25, 'otro', pg_temp.ctx('nota larga'))$q$, '22023', 'nota_larga');
SELECT pg_temp.assert_raises('b: the anfitrión of S1 cannot call a child of S2',
  $q$SELECT pg_temp.llamar(24, 'recoger')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_raises('b: the anfitrión of another salón cannot call K1',
  $q$SELECT pg_temp.llamar(21, 'consolar')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.llamar_ok('b: the anfitrión of S2 calls the parent of K4', 'l4', 24, 'recoger');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('b: an adult without the salón cannot call', $q$SELECT pg_temp.llamar(25, 'salud')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('b: the parent himself cannot call from the salón', $q$SELECT pg_temp.llamar(25, 'salud')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_raises('b: the líder restricted by custody for K5 cannot call it',
  $q$SELECT pg_temp.llamar(25, 'salud')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.sin_persona();
SELECT pg_temp.assert_raises('b: a session without a person is refused', $q$SELECT pg_temp.llamar(25, 'salud')$q$, '42501', 'sin_autoridad');

RESET ROLE;
SELECT pg_temp.assert_eq('b: the call stores the motivo, the trimmed note, who, the salón and the child',
  $q$SELECT l.motivo || ':' || l.nota || ':' || (l.created_by = pg_temp.id('us', 7))::text || ':'
            || (l.salon_id = pg_temp.id('sa', 1))::text || ':' || (l.nino_id = pg_temp.id('us', 21))::text || ':'
            || (l.checkin_id = pg_temp.id('ci', 21))::text || ':' || (l.atendido_at IS NULL AND l.cancelado_at IS NULL)::text
       FROM public.ninos_llamados l WHERE l.id = pg_temp.ctx('l1')::uuid$q$,
  'panal:Trae pañales:true:true:true:true:true');
SELECT pg_temp.assert_eq('b: the refusals wrote nothing: one call per called check-in, none for K2, K3 or K5',
  $q$SELECT string_agg(pg_temp.nom(l.nino_id) || '=' || l.n, ',' ORDER BY pg_temp.nom(l.nino_id))
       FROM (SELECT x.nino_id, count(*) AS n FROM public.ninos_llamados x
              WHERE x.nino_id IN (SELECT pg_temp.id('us', n) FROM generate_series(21, 25) n) GROUP BY x.nino_id) l$q$,
  'K1=1,K4=1');
SET LOCAL ROLE authenticated;

-- ── c. the salón's view ──────────────────────────────────────────────

SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('c: the anfitrión sees today''s children inside S1 with K1''s open call (not K2, not K3)',
  'SELECT pg_temp.salon(1)', 'K1:panal:no,K5:-:-');
SELECT pg_temp.assert_eq('c: … with the check-in, the note and when',
  $q$SELECT (x.checkin_id = pg_temp.id('ci', 21))::text || ':' || (x.llamado_id = pg_temp.ctx('l1')::uuid)::text || ':'
            || x.nota || ':' || (x.llamado_at IS NOT NULL)::text
       FROM public.ninos_llamados_salon(pg_temp.id('sa', 1)) x WHERE x.nino_id = pg_temp.id('us', 21)$q$,
  'true:true:Trae pañales:true');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('c: the custody-restricted líder does not see K5', 'SELECT pg_temp.salon(1)', 'K1:panal:no');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('c: the anfitrión of S2 sees K4''s call', 'SELECT pg_temp.salon(2)', 'K4:recoger:no');
SELECT pg_temp.assert_raises('c: … and cannot read S1', 'SELECT pg_temp.salon(1)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('c: an adult without the salón cannot read it', 'SELECT pg_temp.salon(1)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('c: the parent cannot read the salón', 'SELECT pg_temp.salon(1)', '42501', 'sin_autoridad');

-- ── d. the parent's calls (S5: only padre / tutor, active visit, no custody) ──

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: the padre sees the calls of K1 and K4 with child, salón, motivo and note',
  'SELECT pg_temp.mis()', 'K1:K1:ZZ Ll S1:panal:Trae pañales:no,K4:K4:ZZ Ll S2:recoger:-:no');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('d: the tutor sees K1''s call only', 'SELECT pg_temp.mis()', 'K1:K1:ZZ Ll S1:panal:Trae pañales:no');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('d: the abuelo sees nothing', 'SELECT pg_temp.mis()', '-');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('d: the custody-restricted padre never sees K1''s call', 'SELECT pg_temp.mis()', '-');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('d: another adult sees nothing', 'SELECT pg_temp.mis()', '-');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('d: the team member who called sees nothing as a parent', 'SELECT pg_temp.mis()', '-');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('d: a minor is refused', 'SELECT pg_temp.mis()', '42501', 'sin_autoridad');
SELECT pg_temp.sin_persona();
SELECT pg_temp.assert_raises('d: a session without a person is refused', 'SELECT pg_temp.mis()', '42501', 'sin_autoridad');

-- ── e. «Voy en camino» ───────────────────────────────────────────────

SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_raises('e: the abuelo cannot attend it', $q$SELECT pg_temp.atender('l1')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('e: the custody-restricted padre cannot attend it', $q$SELECT pg_temp.atender('l1')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('e: another adult cannot attend it', $q$SELECT pg_temp.atender('l1')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_raises('e: the team cannot attend it', $q$SELECT pg_temp.atender('l1')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('e: the tutor of K1 cannot attend K4''s call', $q$SELECT pg_temp.atender('l4')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('e: a minor cannot attend it', $q$SELECT pg_temp.atender('l1')$q$, '42501', 'sin_autoridad');

RESET ROLE;
SELECT pg_temp.assert_eq('e: the refusals wrote nothing',
  $q$SELECT (l.atendido_at IS NULL AND l.atendido_por IS NULL)::text FROM public.ninos_llamados l WHERE l.id = pg_temp.ctx('l1')::uuid$q$,
  'true');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('e: the padre answers «Voy en camino»', $q$SELECT pg_temp.atender('l1')$q$, 'ok');
SELECT pg_temp.assert_eq('e: … his list shows it attended', 'SELECT pg_temp.mis()', 'K1:K1:ZZ Ll S1:panal:Trae pañales:si,K4:K4:ZZ Ll S2:recoger:-:no');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('e: the tutor sees it attended', 'SELECT pg_temp.mis()', 'K1:K1:ZZ Ll S1:panal:Trae pañales:si');
SELECT pg_temp.assert_eq('e: answering again is harmless', $q$SELECT pg_temp.atender('l1')$q$, 'ok');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('e: the salón sees it attended', 'SELECT pg_temp.salon(1)', 'K1:panal:si,K5:-:-');

RESET ROLE;
SELECT pg_temp.assert_eq('e: who answered first is kept',
  $q$SELECT (l.atendido_por = pg_temp.id('us', 1) AND l.atendido_at IS NOT NULL)::text
       FROM public.ninos_llamados l WHERE l.id = pg_temp.ctx('l1')::uuid$q$,
  'true');
SET LOCAL ROLE authenticated;

-- ── f. the team closes a call ────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('f: the parent cannot cancel it', $q$SELECT pg_temp.cancelar('l4')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_raises('f: the anfitrión of another salón cannot cancel it', $q$SELECT pg_temp.cancelar('l4')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('f: an adult without the salón cannot cancel it', $q$SELECT pg_temp.cancelar('l4')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('f: the anfitrión of S2 cancels K4''s call', $q$SELECT pg_temp.cancelar('l4')$q$, 'ok');
SELECT pg_temp.assert_eq('f: … it leaves the salón''s view', 'SELECT pg_temp.salon(2)', 'K4:-:-');
SELECT pg_temp.assert_raises('f: cancelling it again says it is closed', $q$SELECT pg_temp.cancelar('l4')$q$, '22023', 'llamado_cerrado');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('f: … and the parent''s list', 'SELECT pg_temp.mis()', 'K1:K1:ZZ Ll S1:panal:Trae pañales:si');
SELECT pg_temp.assert_raises('f: a cancelled call cannot be attended', $q$SELECT pg_temp.atender('l4')$q$, '22023', 'llamado_cerrado');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.llamar_ok('f: after closing it the check-in can be called again', 'l4b', 24, 'salud', 'Tiene fiebre');
SELECT pg_temp.assert_eq('f: … and the new call shows', 'SELECT pg_temp.salon(2)', 'K4:salud:no');

-- ── g. the pickup closes the call ────────────────────────────────────

RESET ROLE;
UPDATE public.ninos_checkins SET salida_at = now(), retirado_por_nombre = 'ZZ Ll U2' WHERE id = pg_temp.id('ci', 21);
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('g: after the pickup the parent no longer sees K1''s call', 'SELECT pg_temp.mis()', 'K4:K4:ZZ Ll S2:salud:Tiene fiebre:no');
SELECT pg_temp.assert_raises('g: … nor can attend it', $q$SELECT pg_temp.atender('l1')$q$, '22023', 'llamado_cerrado');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('g: … nor the tutor', 'SELECT pg_temp.mis()', '-');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('g: … and K1 leaves the salón''s view', 'SELECT pg_temp.salon(1)', 'K5:-:-');
SELECT pg_temp.assert_raises('g: … K1 cannot be called', $q$SELECT pg_temp.llamar(21, 'otro')$q$, '22023', 'visita_terminada');
SELECT pg_temp.assert_raises('g: … and the call cannot be cancelled', $q$SELECT pg_temp.cancelar('l1')$q$, '22023', 'llamado_cerrado');

RESET ROLE;

-- ── h. anon ──────────────────────────────────────────────────────────

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_temp.assert_raises('h: anon cannot run ninos_llamar_padre',
  $q$SELECT public.ninos_llamar_padre(pg_temp.id('ci', 25), 'salud', NULL)$q$, '42501');
SELECT pg_temp.assert_raises('h: anon cannot run ninos_llamados_salon',
  $q$SELECT * FROM public.ninos_llamados_salon(pg_temp.id('sa', 1))$q$, '42501');
SELECT pg_temp.assert_raises('h: anon cannot run ninos_llamado_cancelar',
  $q$SELECT public.ninos_llamado_cancelar(pg_temp.ctx('l4b')::uuid)$q$, '42501');
SELECT pg_temp.assert_raises('h: anon cannot run mis_llamados', 'SELECT * FROM public.mis_llamados()', '42501');
SELECT pg_temp.assert_raises('h: anon cannot run mis_llamados_atender',
  $q$SELECT public.mis_llamados_atender(pg_temp.ctx('l4b')::uuid)$q$, '42501');
RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_ll_failures);
END;
$$;
