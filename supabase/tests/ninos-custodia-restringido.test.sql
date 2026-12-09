-- T2 (odd/tasks/custodia-ninos.md, S2-S4) — the person named by an active
-- custody restriction does not see or operate that child from their team
-- rights or as a parent (20261208160000_ninos_custodia_restringido.sql).
--
-- Covers:
--   a. The helper ninos_custodia_restringe is internal (no API role runs it);
--      every redefined RPC keeps SECURITY DEFINER, an empty search_path, one
--      signature and its grants (authenticated yes, anon / PUBLIC no;
--      ninos_custodia_puede stays internal).
--   b. Reads: for the restricted anfitrión (b), líder (c) and coordinator the
--      child is left out of ninos_lista_salon, ninos_salon_estado (esperados,
--      retirados, movimientos, destinos_por_nino), ninos_en_vivo (llegadas,
--      retiros, forzados, movimientos, custodia; the counts stay),
--      ninos_custodia_de, ninos_buscar_codigo, ninos_retiros_recientes,
--      ninos_buscar_familias and ninos_prechecks_pendientes; ninos_custodia_lista
--      refuses them for that child only. For the restricted linked parent (a)
--      ninos_mis_prechecks leaves the child out; ninos_mis_hijos is unchanged.
--      The unrelated coordinator, anfitrión, líder and admin read exactly as
--      before (an INACTIVE restriction naming the anfitrión hides nothing), and
--      the restricted people still read their other children.
--   c. Writes: the restricted people are refused (nothing written) at
--      ninos_precheck_avisar (nino_no_encontrado), ninos_precheck_cancelar
--      (leaves the child alone), ninos_checkin_desde_salon, ninos_checkin,
--      ninos_retiro_opciones, ninos_checkout, ninos_mover_salon and
--      ninos_custodia_guardar (sin_autoridad 42501 + HINT); the same calls work
--      for the unrelated operator / líder / coordinator / admin, for the
--      unrelated parent of another child, and for the restricted people on a
--      child they are not restricted from. ninos_correos_visita leaves the
--      restricted parent out of that child's emails only.
--   T4 (20261208190000_ninos_custodia_lecturas_impresion.sql, S6): the helper
--   is false for NULLs and another child; ninos_custodia_me_restringe runs for
--   authenticated only; a direct SELECT on ninos_checkins leaves the child out
--   for the restricted líder only; ninos_impresion_encolar /
--   ninos_impresion_reimprimir refuse the restricted anfitrión (sin_autoridad,
--   nothing queued) and work for the unrelated one; ninos_mis_hijos_guardar
--   refuses the restricted parent for that child (ficha and autorizados
--   unchanged) and works on their other child and for the parent of K2; the
--   restricted líder cannot check K1 in at the desk; the pickup emails leave
--   the restricted parent out of K1 only.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state checks run as the connection role.
--
-- Identities (usuario n = auth n, all fictitious "ZZ Cr"):
--   1 COORD (coordinate on W) · 2 ANFI (W/Anfitriones; an inactive restriction
--   names them) · 3 LÍDER (lead on W) · 4 ADMIN · 5 PADRE-R «Rafael Pérez»,
--   linked parent of K1 and K3 (a) · 6 ANFI-R «Ana Gómez» (b) · 7 LÍDER-R
--   «Luis Díaz» (c) · 8 COORD-R «Carla Ruiz» · 9 PADRE of K2 (unrelated).
--   10 «Mama Uno», K1's other parent (no account).
-- Restrictions: K1 — active for 5, 6, 7 and 8 (written with other case,
-- spacing and accents), inactive for 2; K2 — active for a «Tío».
-- Campus C1: R → W → Anfitriones; salones S1, S2 (UpStreet grade 1).
-- Turnos T1, T2: today at this minute (pre-check window open). F = today,
-- D0 = F - 7. T1 / F: K1 (forced by 2), K2, K3 inside S1 (codes 7101-7103).
-- T1 / D0: K1 (moved S2 → S1) and K2 picked up. Pre-checks: K1 T1 ingresado,
-- K1 T2 pendiente (by 10), K2 T2 pendiente (by 9).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cr_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_cr_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cr_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.assert_raises(p_case text, p_sql text, p_sqlstate text, p_message text DEFAULT NULL,
                                                 p_hint text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_hint text;
BEGIN
  EXECUTE p_sql;
  PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ', got none');
EXCEPTION
  WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
    IF SQLSTATE <> p_sqlstate OR (p_message IS NOT NULL AND SQLERRM <> p_message)
       OR (p_hint IS NOT NULL AND v_hint IS DISTINCT FROM p_hint) THEN
      PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ' ' || coalesce(p_message, '')
        || coalesce(' / ' || p_hint, '') || ', got ' || SQLSTATE || ' ' || SQLERRM || coalesce(' / ' || v_hint, ''));
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('cd570000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'cd01' WHEN 'us' THEN 'cd02' WHEN 'eq' THEN 'cd03' WHEN 'ro' THEN 'cd04'
                       WHEN 'sa' THEN 'cd05' WHEN 'tu' THEN 'cd06' WHEN 'ca' THEN 'cd07' WHEN 'ci' THEN 'cd08'
                       WHEN 'vi' THEN 'cd09' WHEN 're' THEN 'cd0a' WHEN 'es' THEN 'cd0b' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_cr_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.f() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('f')::date;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d0() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.ctx('f')::date - 7;
$$;

-- Child n (1-3) is usuario 20 + n.
CREATE OR REPLACE FUNCTION pg_temp.k(p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT pg_temp.id('us', 20 + p_n);
$$;

CREATE OR REPLACE FUNCTION pg_temp.nom(p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p WHEN pg_temp.k(1) THEN 'K1' WHEN pg_temp.k(2) THEN 'K2' WHEN pg_temp.k(3) THEN 'K3' ELSE '?' END;
$$;

-- The «nombre» of each object of a jsonb array, sorted: 'K1,K2' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.nombres(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(x ->> 'nombre', ',' ORDER BY x ->> 'nombre'), '-')
    FROM jsonb_array_elements(coalesce(p, '[]'::jsonb)) x;
$$;

-- ninos_lista_salon of S1: the children's names.
CREATE OR REPLACE FUNCTION pg_temp.lista(p_turno int, p_fecha date) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(nombre, ',' ORDER BY nombre), '-')
    FROM public.ninos_lista_salon(pg_temp.id('sa', 1), p_fecha, pg_temp.id('tu', p_turno));
$$;

CREATE OR REPLACE FUNCTION pg_temp.estado(p_turno int, p_fecha date) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.ninos_salon_estado(pg_temp.id('sa', 1), pg_temp.id('tu', p_turno), p_fecha);
$$;

CREATE OR REPLACE FUNCTION pg_temp.vivo(p_turno int, p_fecha date) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.ninos_en_vivo(pg_temp.id('ca', 1), pg_temp.id('tu', p_turno), p_fecha);
$$;

-- ninos_custodia_de(K1, K2): active restrictions per child, 'K1:4,K2:1' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.de() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(x.n || ':' || x.c, ',' ORDER BY x.n), '-')
    FROM (SELECT pg_temp.nom(d.nino_id) AS n, count(*) AS c
            FROM public.ninos_custodia_de(ARRAY[pg_temp.k(1), pg_temp.k(2)]) d GROUP BY 1) x;
$$;

-- ninos_buscar_codigo on T1: the children's names.
CREATE OR REPLACE FUNCTION pg_temp.codigo(p_codigo text, p_fecha date) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(nombre, ',' ORDER BY nombre), '-')
    FROM public.ninos_buscar_codigo(p_codigo, pg_temp.id('tu', 1), p_fecha);
$$;

-- ninos_retiros_recientes on T1: 'names|adentro/salieron'.
CREATE OR REPLACE FUNCTION pg_temp.recientes(p_fecha date) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.nombres(r -> 'retiros') || '|' || (r ->> 'adentro') || '/' || (r ->> 'salieron')
    FROM (SELECT public.ninos_retiros_recientes(pg_temp.id('tu', 1), p_fecha) AS r) x;
$$;

-- ninos_buscar_familias: 'apellido del padre:K1+K3,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.familias(p_q text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg((f ->> 'apellido') || ':' || replace(pg_temp.nombres(f -> 'hijos'), ',', '+'), ','
                             ORDER BY f ->> 'apellido'), '-')
    FROM jsonb_array_elements(public.ninos_buscar_familias(p_q)) f;
$$;

-- ninos_prechecks_pendientes(T2, F): 'apellido del padre:K1,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.llegando() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg((f -> 'padre' ->> 'apellido') || ':' || replace(pg_temp.nombres(f -> 'hijos'), ',', '+'), ','
                             ORDER BY f -> 'padre' ->> 'apellido'), '-')
    FROM jsonb_array_elements(public.ninos_prechecks_pendientes(pg_temp.id('tu', 2), pg_temp.f())) f;
$$;

-- ninos_mis_prechecks avisos: 'K1:T2:pendiente,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.mis() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(x.s, ',' ORDER BY x.s), '-')
    FROM (SELECT pg_temp.nom((a ->> 'nino_id')::uuid) || ':'
                 || CASE (a ->> 'turno_id')::uuid WHEN pg_temp.id('tu', 1) THEN 'T1' WHEN pg_temp.id('tu', 2) THEN 'T2' ELSE '?' END
                 || ':' || (a ->> 'estado') AS s
            FROM jsonb_array_elements(public.ninos_mis_prechecks() -> 'avisos') a) x;
$$;

-- ninos_checkin on T1 into S1; returns how many children entered.
CREATE OR REPLACE FUNCTION pg_temp.checkin(p_ninos uuid[], p_fecha date) RETURNS integer LANGUAGE sql AS $$
  SELECT count(*)::int FROM public.ninos_checkin(p_ninos, pg_temp.id('tu', 1), p_fecha,
                                                 array_fill(pg_temp.id('sa', 1), ARRAY[cardinality(p_ninos)]));
$$;

-- ninos_checkout on T1; returns how many children left.
CREATE OR REPLACE FUNCTION pg_temp.retirar(p_codigo text, p_fecha date, p_quien text, p_motivo text DEFAULT NULL,
                                           p_ninos uuid[] DEFAULT NULL)
RETURNS integer LANGUAGE sql AS $$
  SELECT count(*)::int FROM public.ninos_checkout(p_codigo, pg_temp.id('tu', 1), p_fecha, p_quien, p_motivo, p_ninos);
$$;

-- ninos_retiro_opciones on T1: the names offered.
CREATE OR REPLACE FUNCTION pg_temp.opciones(p_codigo text, p_fecha date, p_ninos uuid[] DEFAULT NULL)
RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(nombre, ',' ORDER BY nombre), '-')
    FROM public.ninos_retiro_opciones(p_codigo, pg_temp.id('tu', 1), p_fecha, p_ninos);
$$;

-- ninos_correos_visita on T1 for K1-K3: 'parent nombre:child nombre,…' or '-'.
CREATE OR REPLACE FUNCTION pg_temp.correos(p_fecha date, p_evento text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(padre_nombre || ':' || nino_nombre, ',' ORDER BY padre_nombre, nino_nombre), '-')
    FROM public.ninos_correos_visita(ARRAY[pg_temp.k(1), pg_temp.k(2), pg_temp.k(3)], pg_temp.id('tu', 1), p_fecha, p_evento);
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_cr_ctx (k, v) VALUES
  ('f', (now() AT TIME ZONE 'America/Caracas')::date::text),
  ('ahora', date_trunc('minute', now() AT TIME ZONE 'America/Caracas')::time::text),
  ('hint', 'No puedes operar a este niño. Pide ayuda a coordinación.');

INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Cr Campus 1', 'ZZCR1');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'cr-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 9) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', x.n), pg_temp.id('au', x.n), x.nombre, x.apellido, 'cr-' || x.n || '@example.test', 'Soltero', 'Otro'
  FROM (VALUES (1, 'ZZ Cr', 'U1'), (2, 'ZZ Cr', 'U2'), (3, 'ZZ Cr', 'U3'), (4, 'ZZ Cr', 'U4'),
               (5, 'ZZ Cr Rafael', 'Pérez'), (6, 'ZZ Cr Ana', 'Gómez'), (7, 'ZZ Cr Luis', 'Díaz'),
               (8, 'ZZ Cr Carla', 'Ruiz'), (9, 'ZZ Cr', 'U9')) AS x(n, nombre, apellido);
INSERT INTO public.usuarios (id, nombre, apellido, email, estado_civil, genero)
VALUES (pg_temp.id('us', 10), 'ZZ Cr Mama', 'Uno', 'cr-10@example.test', 'Soltero', 'Femenino');
INSERT INTO public.usuarios (id, nombre, apellido, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.k(n), 'K' || n, 'ZZ Cr K' || n, 'No especificado', 'Otro', DATE '2019-05-01'
  FROM generate_series(1, 3) AS n;
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 4), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';

INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT u, pg_temp.id('ca', 1), true
  FROM unnest(ARRAY[pg_temp.id('us', 5), pg_temp.id('us', 9), pg_temp.id('us', 10), pg_temp.k(1), pg_temp.k(2), pg_temp.k(3)]) u;
INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion) VALUES
  (pg_temp.k(1), pg_temp.id('us', 5), 'padre'),
  (pg_temp.k(3), pg_temp.id('us', 5), 'padre'),
  (pg_temp.k(1), pg_temp.id('us', 10), 'padre'),
  (pg_temp.k(2), pg_temp.id('us', 9), 'padre');

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'ninos', NULL, 'ZZ Cr R', true),
  (pg_temp.id('eq', 2), 'ninos', pg_temp.id('eq', 1), 'ZZ Cr W', true),
  (pg_temp.id('eq', 3), 'ninos', pg_temp.id('eq', 2), 'Anfitriones', true);
INSERT INTO public.dream_team_roles (id, equipo_id, label, activo) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 3), 'Anfitrión', true);
INSERT INTO public.dream_team_servicios (persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('us', n), pg_temp.id('eq', 3), pg_temp.id('ro', 1), 'activo', now(), 'admin_asignacion'
  FROM unnest(ARRAY[2, 6]) AS n;
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 10) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id) VALUES
  (pg_temp.id('us', 1), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 8), 'dream_team.coordinate', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 3), 'dream_team.lead', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text),
  (pg_temp.id('us', 7), 'dream_team.lead', 'dream_team', 'equipo', pg_temp.id('eq', 2)::text);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'upstreet', 'ZZ Cr S1', 20, 1, 1, -100),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 2), 'upstreet', 'ZZ Cr S2', 20, 1, 1, -99);
INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', n), pg_temp.id('ca', 1), 'ZZ Cr T' || n, extract(dow FROM pg_temp.f())::smallint,
       pg_temp.ctx('ahora')::time, 900 + n, true, 'semanal'
  FROM generate_series(1, 2) AS n;
INSERT INTO public.ninos_fichas (usuario_id, grado) SELECT pg_temp.k(n), 1 FROM generate_series(1, 3) AS n;

INSERT INTO public.ninos_checkins (id, nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_at, -- noqa: insert-into
                                   salida_at, retirado_por_nombre, forzado_por) VALUES
  (pg_temp.id('ci', 21), pg_temp.k(1), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 21), '7101', now() - interval '30 minutes', NULL, NULL, pg_temp.id('us', 2)),
  (pg_temp.id('ci', 22), pg_temp.k(2), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 22), '7102', now() - interval '20 minutes', NULL, NULL, NULL),
  (pg_temp.id('ci', 23), pg_temp.k(3), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.f(),
   pg_temp.id('vi', 23), '7103', now() - interval '10 minutes', NULL, NULL, NULL),
  (pg_temp.id('ci', 31), pg_temp.k(1), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.d0(),
   pg_temp.id('vi', 31), '7201', now() - interval '7 days 2 hours', now() - interval '7 days 1 hour', 'ZZ Cr Mama Uno', NULL),
  (pg_temp.id('ci', 32), pg_temp.k(2), pg_temp.id('sa', 1), pg_temp.id('tu', 1), pg_temp.id('ca', 1), pg_temp.d0(),
   pg_temp.id('vi', 32), '7202', now() - interval '7 days 2 hours', now() - interval '7 days 30 minutes', 'ZZ Cr U9', NULL);
INSERT INTO public.ninos_checkin_movimientos (checkin_id, salon_origen_id, salon_destino_id, movido_por, movido_at) -- noqa: insert-into
VALUES (pg_temp.id('ci', 31), pg_temp.id('sa', 2), pg_temp.id('sa', 1), pg_temp.id('us', 1), now() - interval '7 days 90 minutes');
-- After the check-ins, so the trigger leaves these states as written.
INSERT INTO public.ninos_prechecks (nino_id, turno_id, fecha, solicitado_por, estado) VALUES
  (pg_temp.k(1), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('us', 10), 'ingresado'),
  (pg_temp.k(1), pg_temp.id('tu', 2), pg_temp.f(), pg_temp.id('us', 10), 'pendiente'),
  (pg_temp.k(2), pg_temp.id('tu', 2), pg_temp.f(), pg_temp.id('us', 9), 'pendiente');

INSERT INTO public.ninos_custodia_restricciones (id, nino_id, persona_nombre, respaldo, activa) VALUES
  (pg_temp.id('re', 1), pg_temp.k(1), 'zz cr  RAFAEL perez', 'ZZ Orden 1', true),
  (pg_temp.id('re', 2), pg_temp.k(1), 'ZZ Cr Ana Gomez', 'ZZ Orden 2', true),
  (pg_temp.id('re', 3), pg_temp.k(1), 'ZZ CR LUIS DIAZ', 'ZZ Orden 3', true),
  (pg_temp.id('re', 4), pg_temp.k(1), 'ZZ Cr Carla Ruiz', 'ZZ Orden 4', true),
  (pg_temp.id('re', 5), pg_temp.k(1), 'ZZ Cr U2', 'ZZ Orden 5', false),
  (pg_temp.id('re', 6), pg_temp.k(2), 'ZZ Cr Tío', 'ZZ Orden 6', true);
INSERT INTO public.ninos_estaciones_impresion (id, campus_id, nombre, token_hash)
VALUES (pg_temp.id('es', 1), pg_temp.id('ca', 1), 'ZZ Cr E1', encode(sha256(convert_to('zz-cr-e1', 'UTF8')), 'hex'));

GRANT INSERT, SELECT, UPDATE ON t_cr_failures, t_cr_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int),
  pg_temp.ctx(text), pg_temp.f(), pg_temp.d0(), pg_temp.k(int), pg_temp.nom(uuid), pg_temp.nombres(jsonb),
  pg_temp.lista(int, date), pg_temp.estado(int, date), pg_temp.vivo(int, date), pg_temp.de(),
  pg_temp.codigo(text, date), pg_temp.recientes(date), pg_temp.familias(text), pg_temp.llegando(), pg_temp.mis(),
  pg_temp.checkin(uuid[], date), pg_temp.retirar(text, date, text, text, uuid[]), pg_temp.opciones(text, date, uuid[]),
  pg_temp.correos(date, text)
  TO authenticated, anon;

-- ── a. grants and shape ──────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: the helper is internal, SECURITY DEFINER, empty search_path',
  $q$SELECT has_function_privilege('authenticated', f, 'EXECUTE')::text || '/' || has_function_privilege('anon', f, 'EXECUTE')::text
            || '/' || coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = f::regprocedure), false)::text
            || '/' || (SELECT p.prosecdef::text || ':' || array_to_string(p.proconfig, ',') FROM pg_proc p WHERE p.oid = f::regprocedure)
       FROM (SELECT 'public.ninos_custodia_restringe(uuid, uuid)' AS f) x$q$,
  'false/false/false/true:search_path=""');
SELECT pg_temp.assert_eq('a: the redefined RPCs keep definer, empty search_path and grants (custodia_puede internal)',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f), '-')
       FROM unnest(ARRAY['public.ninos_custodia_de(uuid[])', 'public.ninos_checkin(uuid[], uuid, date, uuid[], uuid[])',
                         'public.ninos_checkout(text, uuid, date, text, text, uuid[])',
                         'public.ninos_retiro_opciones(text, uuid, date, uuid[])', 'public.ninos_buscar_codigo(text, uuid, date)',
                         'public.ninos_retiros_recientes(uuid, date, integer)', 'public.ninos_buscar_familias(text)',
                         'public.ninos_prechecks_pendientes(uuid, date)', 'public.ninos_lista_salon(uuid, date, uuid)',
                         'public.ninos_salon_estado(uuid, uuid, date)', 'public.ninos_mover_salon(uuid, uuid, date, uuid, text)',
                         'public.ninos_checkin_desde_salon(uuid, uuid, uuid, date)', 'public.ninos_en_vivo(uuid, uuid, date)',
                         'public.ninos_precheck_avisar(uuid, uuid[])', 'public.ninos_precheck_cancelar(uuid)',
                         'public.ninos_mis_prechecks()', 'public.ninos_correos_visita(uuid[], uuid, date, text)',
                         'public.ninos_custodia_puede(uuid)', 'public.ninos_custodia_me_restringe(uuid)',
                         'public.ninos_impresion_encolar(uuid, uuid, date, uuid[])',
                         'public.ninos_impresion_reimprimir(uuid, uuid, date, text, text, uuid, text, text)',
                         'public.ninos_mis_hijos_guardar(uuid, jsonb)']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE') = (f <> 'public.ninos_custodia_puede(uuid)')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT coalesce(string_agg(x.proname, ',' ORDER BY x.proname), '-')
       FROM (SELECT p.proname FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('ninos_custodia_restringe', 'ninos_custodia_puede', 'ninos_custodia_de', 'ninos_checkin',
                                  'ninos_checkout', 'ninos_retiro_opciones', 'ninos_buscar_codigo', 'ninos_retiros_recientes',
                                  'ninos_buscar_familias', 'ninos_prechecks_pendientes', 'ninos_lista_salon',
                                  'ninos_salon_estado', 'ninos_mover_salon', 'ninos_checkin_desde_salon', 'ninos_en_vivo',
                                  'ninos_precheck_avisar', 'ninos_precheck_cancelar', 'ninos_mis_prechecks',
                                  'ninos_correos_visita', 'ninos_custodia_me_restringe', 'ninos_impresion_encolar',
                                  'ninos_impresion_reimprimir', 'ninos_mis_hijos_guardar')
              GROUP BY p.proname HAVING count(*) <> 1) x$q$,
  '-');
SELECT pg_temp.assert_eq('a: the helper is false for NULLs and for a child the person is not restricted from',
  $q$SELECT concat_ws('/', public.ninos_custodia_restringe(NULL, pg_temp.id('us', 5))::text,
                          public.ninos_custodia_restringe(pg_temp.k(1), NULL)::text,
                          public.ninos_custodia_restringe(NULL, NULL)::text,
                          public.ninos_custodia_restringe(pg_temp.k(3), pg_temp.id('us', 5))::text,
                          public.ninos_custodia_restringe(pg_temp.k(2), pg_temp.id('us', 5))::text,
                          public.ninos_custodia_restringe(pg_temp.k(1), pg_temp.id('us', 2))::text,
                          public.ninos_custodia_restringe(pg_temp.k(1), pg_temp.id('us', 5))::text)$q$,
  'false/false/false/false/false/false/true');
SELECT pg_temp.assert_eq('a: the policy on ninos_checkins excludes the restricted caller',
  $q$SELECT (pg_get_expr(p.polqual, p.polrelid) LIKE '%ninos_custodia_me_restringe(nino_id)%')::text
       FROM pg_policy p WHERE p.polrelid = 'public.ninos_checkins'::regclass AND p.polname = 'ninos_checkins_select'$q$,
  'true');

SET LOCAL ROLE authenticated;

-- ── b. reads ─────────────────────────────────────────────────────────

-- Aquí (ninos_lista_salon).
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the coordinator sees K1 in the salón', $q$SELECT pg_temp.lista(1, pg_temp.f())$q$, 'K1,K2,K3');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: the anfitrión (inactive restriction) sees K1 in the salón', $q$SELECT pg_temp.lista(1, pg_temp.f())$q$, 'K1,K2,K3');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: the líder sees K1 in the salón', $q$SELECT pg_temp.lista(1, pg_temp.f())$q$, 'K1,K2,K3');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('b: the admin sees K1 in the salón', $q$SELECT pg_temp.lista(1, pg_temp.f())$q$, 'K1,K2,K3');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('b: the restricted anfitrión does not see K1 in the salón', $q$SELECT pg_temp.lista(1, pg_temp.f())$q$, 'K2,K3');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('b: the restricted líder does not see K1 in the salón', $q$SELECT pg_temp.lista(1, pg_temp.f())$q$, 'K2,K3');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('b: the restricted coordinator does not see K1 in the salón', $q$SELECT pg_temp.lista(1, pg_temp.f())$q$, 'K2,K3');

-- Direct reads of ninos_checkins (PostgREST).
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: the líder reads K1''s check-in rows directly',
  $q$SELECT string_agg(pg_temp.nom(c.nino_id) || ':' || c.codigo, ',' ORDER BY c.codigo) FROM public.ninos_checkins c
      WHERE c.nino_id IN (pg_temp.k(1), pg_temp.k(2), pg_temp.k(3))$q$,
  'K1:7101,K2:7102,K3:7103,K1:7201,K2:7202');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('b: the restricted líder reads no check-in row of K1',
  $q$SELECT string_agg(pg_temp.nom(c.nino_id) || ':' || c.codigo, ',' ORDER BY c.codigo) FROM public.ninos_checkins c
      WHERE c.nino_id IN (pg_temp.k(1), pg_temp.k(2), pg_temp.k(3))$q$,
  'K2:7102,K3:7103,K2:7202');
SELECT pg_temp.assert_eq('b: … and asking for K1 by id returns nothing',
  $q$SELECT count(*)::text FROM public.ninos_checkins c WHERE c.nino_id = pg_temp.k(1)$q$, '0');

-- ninos_salon_estado.
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: the líder sees K1 among the esperados', $q$SELECT pg_temp.nombres(pg_temp.estado(2, pg_temp.f()) -> 'esperados')$q$, 'K1,K2');
SELECT pg_temp.assert_eq('b: … among the retirados and the moves',
  $q$SELECT pg_temp.nombres(e -> 'retirados') || '|' || pg_temp.nombres(e -> 'movimientos') FROM (SELECT pg_temp.estado(1, pg_temp.d0()) e) x$q$,
  'K1,K2|K1');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('b: the restricted líder does not see K1 among the esperados', $q$SELECT pg_temp.nombres(pg_temp.estado(2, pg_temp.f()) -> 'esperados')$q$, 'K2');
SELECT pg_temp.assert_eq('b: … nor among the retirados and the moves',
  $q$SELECT pg_temp.nombres(e -> 'retirados') || '|' || pg_temp.nombres(e -> 'movimientos') FROM (SELECT pg_temp.estado(1, pg_temp.d0()) e) x$q$,
  'K2|-');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the coordinator gets destinos for K1',
  $q$SELECT string_agg(pg_temp.nom(k::uuid), ',' ORDER BY pg_temp.nom(k::uuid)) FROM jsonb_object_keys(pg_temp.estado(1, pg_temp.f()) -> 'destinos_por_nino') k$q$,
  'K1,K2,K3');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('b: the restricted anfitrión gets no destinos for K1',
  $q$SELECT string_agg(pg_temp.nom(k::uuid), ',' ORDER BY pg_temp.nom(k::uuid)) FROM jsonb_object_keys(pg_temp.estado(1, pg_temp.f()) -> 'destinos_por_nino') k$q$,
  'K2,K3');

-- «En vivo».
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: en vivo for the coordinator: llegadas, forzados, custodia, totales',
  $q$SELECT pg_temp.nombres(v -> 'llegadas') || '|' || pg_temp.nombres(v -> 'forzados') || '|' || pg_temp.nombres(v -> 'custodia')
            || '|' || concat_ws('/', v -> 'totales' ->> 'adentro', v -> 'totales' ->> 'salieron', v -> 'totales' ->> 'esperados')
       FROM (SELECT pg_temp.vivo(1, pg_temp.f()) v) x$q$,
  'K1,K2,K3|K1|K1,K2|3/0/0');
SELECT pg_temp.assert_eq('b: en vivo for the coordinator on D0: retiros, movimientos, totales',
  $q$SELECT pg_temp.nombres(v -> 'retiros') || '|' || pg_temp.nombres(v -> 'movimientos')
            || '|' || concat_ws('/', v -> 'totales' ->> 'adentro', v -> 'totales' ->> 'salieron', v -> 'totales' ->> 'esperados')
       FROM (SELECT pg_temp.vivo(1, pg_temp.d0()) v) x$q$,
  'K1,K2|K1|0/2/0');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('b: en vivo for the admin as for the coordinator',
  $q$SELECT pg_temp.nombres(v -> 'llegadas') || '|' || pg_temp.nombres(v -> 'forzados') || '|' || pg_temp.nombres(v -> 'custodia')
       FROM (SELECT pg_temp.vivo(1, pg_temp.f()) v) x$q$,
  'K1,K2,K3|K1|K1,K2');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('b: en vivo for the restricted coordinator leaves K1 out; the counts stay',
  $q$SELECT pg_temp.nombres(v -> 'llegadas') || '|' || pg_temp.nombres(v -> 'forzados') || '|' || pg_temp.nombres(v -> 'custodia')
            || '|' || concat_ws('/', v -> 'totales' ->> 'adentro', v -> 'totales' ->> 'salieron', v -> 'totales' ->> 'esperados')
       FROM (SELECT pg_temp.vivo(1, pg_temp.f()) v) x$q$,
  'K2,K3|-|K2|3/0/0');
SELECT pg_temp.assert_eq('b: … and on D0',
  $q$SELECT pg_temp.nombres(v -> 'retiros') || '|' || pg_temp.nombres(v -> 'movimientos')
            || '|' || concat_ws('/', v -> 'totales' ->> 'adentro', v -> 'totales' ->> 'salieron', v -> 'totales' ->> 'esperados')
       FROM (SELECT pg_temp.vivo(1, pg_temp.d0()) v) x$q$,
  'K2|-|0/2/0');

-- The restriction itself (alerts and ficha).
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('b: the coordinator reads the alerts of K1 and K2', 'SELECT pg_temp.de()', 'K1:4,K2:1');
SELECT pg_temp.assert_eq('b: … and lists K1''s ficha restrictions',
  $q$SELECT count(*)::text FROM public.ninos_custodia_lista(pg_temp.k(1))$q$, '5');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: the anfitrión reads the alerts of K1 and K2', 'SELECT pg_temp.de()', 'K1:4,K2:1');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('b: the líder reads the alerts of K1 and K2', 'SELECT pg_temp.de()', 'K1:4,K2:1');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('b: the admin reads the alerts and the ficha',
  $q$SELECT pg_temp.de() || '|' || (SELECT count(*) FROM public.ninos_custodia_lista(pg_temp.k(1)))$q$, 'K1:4,K2:1|5');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('b: the restricted anfitrión reads K2''s alert only', 'SELECT pg_temp.de()', 'K2:1');
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_eq('b: the restricted líder reads K2''s alert only', 'SELECT pg_temp.de()', 'K2:1');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('b: the restricted coordinator reads K2''s alert only', 'SELECT pg_temp.de()', 'K2:1');
SELECT pg_temp.assert_raises('b: the restricted coordinator cannot list K1''s ficha restrictions',
  $q$SELECT count(*) FROM public.ninos_custodia_lista(pg_temp.k(1))$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_eq('b: … but lists K2''s',
  $q$SELECT count(*)::text FROM public.ninos_custodia_lista(pg_temp.k(2))$q$, '1');
SELECT pg_temp.assert_raises('b: the restricted coordinator cannot deactivate their own restriction',
  $q$SELECT public.ninos_custodia_guardar(pg_temp.id('re', 4), pg_temp.k(1), 'ZZ Cr Carla Ruiz', NULL, 'ZZ Orden 4', NULL, false)$q$,
  '42501', 'sin_autoridad');

-- The desk: code lookup, last pickups, family search, «Llegando».
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('b: the anfitrión finds K1 by code', $q$SELECT pg_temp.codigo('7101', pg_temp.f())$q$, 'K1');
SELECT pg_temp.assert_eq('b: … sees K1 among the last pickups', $q$SELECT pg_temp.recientes(pg_temp.d0())$q$, 'K1,K2|0/2');
SELECT pg_temp.assert_eq('b: … finds K1 in the family search',
  $q$SELECT pg_temp.familias('ZZ Cr Rafael') || ' ' || pg_temp.familias('ZZ Cr Mama')$q$, 'Pérez:K1+K3 Uno:K1');
SELECT pg_temp.assert_eq('b: … sees K1 arriving', 'SELECT pg_temp.llegando()', 'U9:K2,Uno:K1');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('b: the admin finds K1 by code', $q$SELECT pg_temp.codigo('7101', pg_temp.f())$q$, 'K1');
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('b: the restricted anfitrión does not find K1 by code', $q$SELECT pg_temp.codigo('7101', pg_temp.f())$q$, '-');
SELECT pg_temp.assert_eq('b: … finds K2 by code', $q$SELECT pg_temp.codigo('7102', pg_temp.f())$q$, 'K2');
SELECT pg_temp.assert_eq('b: … does not see K1 among the last pickups (counts stay)', $q$SELECT pg_temp.recientes(pg_temp.d0())$q$, 'K2|0/2');
SELECT pg_temp.assert_eq('b: … does not find K1 in the family search',
  $q$SELECT pg_temp.familias('ZZ Cr Rafael') || ' ' || pg_temp.familias('ZZ Cr Mama') || ' ' || pg_temp.familias('ZZ Cr U9')$q$,
  'Pérez:K3 - U9:K2');
SELECT pg_temp.assert_eq('b: … does not see K1 arriving', 'SELECT pg_temp.llegando()', 'U9:K2');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_eq('b: the restricted coordinator does not find K1 by code', $q$SELECT pg_temp.codigo('7101', pg_temp.f())$q$, '-');

-- The parent side.
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('b: the restricted parent gets no pre-check state of K1', 'SELECT pg_temp.mis()', '-');
SELECT pg_temp.assert_eq('b: … and Mis hijos is unchanged (the ficha is decided apart)',
  $q$SELECT pg_temp.nombres(public.ninos_mis_hijos())$q$, 'K1,K3');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('b: the parent of K2 gets K2''s pre-check state', 'SELECT pg_temp.mis()', 'K2:T2:pendiente');

-- ── c. writes ────────────────────────────────────────────────────────

-- Labels (today, T1: K1-K3 inside S1).
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('c: the restricted anfitrión cannot enqueue K1''s labels',
  $q$SELECT public.ninos_impresion_encolar(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), ARRAY[pg_temp.k(1)])$q$,
  '42501', 'sin_autoridad', pg_temp.ctx('hint'));
SELECT pg_temp.assert_raises('c: … nor K3''s together with K1''s',
  $q$SELECT public.ninos_impresion_encolar(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), ARRAY[pg_temp.k(3), pg_temp.k(1)])$q$,
  '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: … nor reprint K1''s visit',
  $q$SELECT public.ninos_impresion_reimprimir(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), '7101', 'todas', NULL, 'se_trabo')$q$,
  '42501', 'sin_autoridad', pg_temp.ctx('hint'));
SELECT pg_temp.assert_raises('c: … nor K1''s label',
  $q$SELECT public.ninos_impresion_reimprimir(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), '7101', 'nino', pg_temp.k(1), 'se_perdio')$q$,
  '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: … nor the parent label of K1''s visit',
  $q$SELECT public.ninos_impresion_reimprimir(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), '7101', 'representante', NULL, 'se_trabo')$q$,
  '42501', 'sin_autoridad');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals queued no label',
  $q$SELECT count(*)::text FROM public.ninos_impresiones i WHERE i.estacion_id = pg_temp.id('es', 1)$q$, '0');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('c: the restricted anfitrión enqueues K2''s labels',
  $q$SELECT concat_ws('/', r ->> 'ninos', r ->> 'representantes')
       FROM (SELECT public.ninos_impresion_encolar(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), ARRAY[pg_temp.k(2)]) r) x$q$,
  '1/1');
SELECT pg_temp.assert_eq('c: … and reprints K2''s label',
  $q$SELECT public.ninos_impresion_reimprimir(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), '7102', 'nino', pg_temp.k(2), 'se_trabo') ->> 'ninos'$q$,
  '1');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: the anfitrión enqueues K1''s labels',
  $q$SELECT concat_ws('/', r ->> 'ninos', r ->> 'representantes')
       FROM (SELECT public.ninos_impresion_encolar(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), ARRAY[pg_temp.k(1)]) r) x$q$,
  '1/1');
SELECT pg_temp.assert_eq('c: … and reprints K1''s visit',
  $q$SELECT concat_ws('/', r ->> 'ninos', r ->> 'representantes')
       FROM (SELECT public.ninos_impresion_reimprimir(pg_temp.id('es', 1), pg_temp.id('tu', 1), pg_temp.f(), '7101', 'todas', NULL, 'se_trabo') r) x$q$,
  '1/1');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the labels queued: K2 by the restricted anfitrión, K1 by the anfitrión',
  $q$SELECT string_agg(pg_temp.nom(c.nino_id) || ':' || i.tipo || ':' || (i.created_by = pg_temp.id('us', 2))::text, ','
                       ORDER BY pg_temp.nom(c.nino_id), i.tipo, i.created_by = pg_temp.id('us', 2))
       FROM public.ninos_impresiones i JOIN public.ninos_checkins c ON c.id = i.checkin_id
      WHERE i.estacion_id = pg_temp.id('es', 1)$q$,
  'K1:nino:true,K1:nino:true,K1:representante:true,K1:representante:true,K2:nino:false,K2:nino:false,K2:representante:false');
SET LOCAL ROLE authenticated;

-- The parent's ficha and authorized pickups.
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('c: the restricted parent cannot edit K1''s ficha',
  $q$SELECT public.ninos_mis_hijos_guardar(pg_temp.k(1), '{"notas": "ZZ Cr cambio"}'::jsonb)$q$,
  '42501', 'sin_autoridad', pg_temp.ctx('hint'));
SELECT pg_temp.assert_raises('c: … nor K1''s authorized pickups',
  $q$SELECT public.ninos_mis_hijos_guardar(pg_temp.k(1),
       '{"autorizados": [{"nombre": "ZZ Cr Vecina", "telefono": "5550000", "relacion": "Vecina"}]}'::jsonb)$q$,
  '42501', 'sin_autoridad', pg_temp.ctx('hint'));
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals left K1''s ficha and authorized pickups as they were',
  $q$SELECT coalesce(f.notas, '-') || '/' || (SELECT count(*) FROM public.ninos_autorizados_retiro a WHERE a.nino_id = pg_temp.k(1))
       FROM public.ninos_fichas f WHERE f.usuario_id = pg_temp.k(1)$q$, '-/0');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(5);
-- K2's authorized pickups stay untouched: a later case reads K2's pick list.
SELECT pg_temp.assert_eq('c: the restricted parent edits K3''s ficha and authorized pickups',
  $q$SELECT (r -> 'campos' ? 'notas')::text || '/' || (r -> 'campos' ? 'autorizados')::text
       FROM (SELECT public.ninos_mis_hijos_guardar(pg_temp.k(3),
               '{"notas": "ZZ Cr nota K3", "autorizados": [{"nombre": "ZZ Cr Abuela", "telefono": "5550001", "relacion": "Abuela"}]}'::jsonb) r) x$q$,
  'true/true');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('c: the parent of K2 edits K2''s ficha',
  $q$SELECT (public.ninos_mis_hijos_guardar(pg_temp.k(2), '{"notas": "ZZ Cr nota K2"}'::jsonb) -> 'campos' ? 'notas')::text$q$,
  'true');
RESET ROLE;
SELECT pg_temp.assert_eq('c: K3''s and K2''s fichas and K3''s authorized pickup were saved',
  $q$SELECT string_agg(pg_temp.nom(f.usuario_id) || ':' || coalesce(f.notas, '-') || ':'
                       || (SELECT count(*) FROM public.ninos_autorizados_retiro a WHERE a.nino_id = f.usuario_id AND a.activo),
                       ',' ORDER BY pg_temp.nom(f.usuario_id))
       FROM public.ninos_fichas f WHERE f.usuario_id IN (pg_temp.k(2), pg_temp.k(3))$q$,
  'K2:ZZ Cr nota K2:0,K3:ZZ Cr nota K3:1');
SET LOCAL ROLE authenticated;

-- Pre-check.
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('c: the restricted parent cannot pre-check K1',
  $q$SELECT public.ninos_precheck_avisar(pg_temp.id('tu', 2), ARRAY[pg_temp.k(1)])$q$, '22023', 'nino_no_encontrado');
SELECT pg_temp.assert_raises('c: … nor K1 together with K3',
  $q$SELECT public.ninos_precheck_avisar(pg_temp.id('tu', 2), ARRAY[pg_temp.k(3), pg_temp.k(1)])$q$, '22023', 'nino_no_encontrado');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals wrote no pre-check for K3',
  $q$SELECT count(*)::text FROM public.ninos_prechecks WHERE nino_id = pg_temp.k(3)$q$, '0');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('c: the restricted parent pre-checks K3',
  $q$SELECT public.ninos_precheck_avisar(pg_temp.id('tu', 2), ARRAY[pg_temp.k(3)]) ->> 'nuevos'$q$, '1');
SELECT pg_temp.assert_eq('c: … sees K3''s state, not K1''s', 'SELECT pg_temp.mis()', 'K3:T2:pendiente');
SELECT pg_temp.assert_eq('c: … and cancelling touches K3 only',
  $q$SELECT public.ninos_precheck_cancelar(pg_temp.id('tu', 2)) ->> 'cancelados'$q$, '1');
RESET ROLE;
SELECT pg_temp.assert_eq('c: K1''s pre-check by the other parent is still pending; K3''s is cancelled',
  $q$SELECT string_agg(pg_temp.nom(p.nino_id) || ':' || p.estado, ',' ORDER BY pg_temp.nom(p.nino_id)) FROM public.ninos_prechecks p
      WHERE p.turno_id = pg_temp.id('tu', 2) AND p.nino_id IN (pg_temp.k(1), pg_temp.k(3))$q$,
  'K1:pendiente,K3:cancelado');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_eq('c: the parent of K2 cancels and pre-checks again',
  $q$SELECT (public.ninos_precheck_cancelar(pg_temp.id('tu', 2)) ->> 'cancelados') || '/'
            || (public.ninos_precheck_avisar(pg_temp.id('tu', 2), ARRAY[pg_temp.k(2)]) ->> 'nuevos')$q$, '1/1');

-- «Llegó» from the salón.
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_raises('c: the restricted líder cannot check K1 in from the salón',
  $q$SELECT public.ninos_checkin_desde_salon(pg_temp.k(1), pg_temp.id('sa', 1), pg_temp.id('tu', 2), pg_temp.f())$q$,
  '42501', 'sin_autoridad', pg_temp.ctx('hint'));
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('c: nor the restricted anfitrión',
  $q$SELECT public.ninos_checkin_desde_salon(pg_temp.k(1), pg_temp.id('sa', 1), pg_temp.id('tu', 2), pg_temp.f())$q$,
  '42501', 'sin_autoridad', pg_temp.ctx('hint'));
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals wrote no check-in of K1 on T2',
  $q$SELECT count(*)::text FROM public.ninos_checkins WHERE nino_id = pg_temp.k(1) AND turno_id = pg_temp.id('tu', 2)$q$, '0');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('c: the líder checks K1 in from the salón',
  $q$SELECT (public.ninos_checkin_desde_salon(pg_temp.k(1), pg_temp.id('sa', 1), pg_temp.id('tu', 2), pg_temp.f()) ->> 'nino_id')::uuid = pg_temp.k(1)$q$,
  'true');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('c: the admin checks K2 in from the salón',
  $q$SELECT (public.ninos_checkin_desde_salon(pg_temp.k(2), pg_temp.id('sa', 1), pg_temp.id('tu', 2), pg_temp.f()) ->> 'nino_id')::uuid = pg_temp.k(2)$q$,
  'true');

-- Desk check-in (a future date; T1 is weekly).
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('c: the restricted anfitrión cannot check K1 in',
  $q$SELECT pg_temp.checkin(ARRAY[pg_temp.k(1)], DATE '2099-06-07')$q$, '42501', 'sin_autoridad', pg_temp.ctx('hint'));
SELECT pg_temp.assert_raises('c: … nor K2 together with K1',
  $q$SELECT pg_temp.checkin(ARRAY[pg_temp.k(2), pg_temp.k(1)], DATE '2099-06-07')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_raises('c: nor the restricted coordinator',
  $q$SELECT pg_temp.checkin(ARRAY[pg_temp.k(1)], DATE '2099-06-07')$q$, '42501', 'sin_autoridad', pg_temp.ctx('hint'));
-- A líder has no desk authority (ninos_puede_operar), so the refusal comes first.
SELECT pg_temp.as_persona(7);
SELECT pg_temp.assert_raises('c: nor the restricted líder',
  $q$SELECT pg_temp.checkin(ARRAY[pg_temp.k(1)], DATE '2099-06-07')$q$, '42501');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals wrote no check-in on 2099-06-07',
  $q$SELECT count(*)::text FROM public.ninos_checkins WHERE fecha = DATE '2099-06-07' AND turno_id = pg_temp.id('tu', 1)$q$, '0');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('c: the restricted anfitrión checks K2 in', $q$SELECT pg_temp.checkin(ARRAY[pg_temp.k(2)], DATE '2099-06-07')::text$q$, '1');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: the anfitrión checks K1 and K3 in', $q$SELECT pg_temp.checkin(ARRAY[pg_temp.k(1), pg_temp.k(3)], DATE '2099-06-07')::text$q$, '2');
SELECT pg_temp.assert_eq('c: the emails of that check-in leave the restricted parent out of K1 only',
  $q$SELECT pg_temp.correos(DATE '2099-06-07', 'ingreso')$q$, 'ZZ Cr Mama:K1,ZZ Cr Rafael:K3');
SELECT pg_temp.as_persona(4);
INSERT INTO t_cr_ctx (k, v)
SELECT 'codigo admin', min(codigo) FROM public.ninos_checkin(ARRAY[pg_temp.k(1)], pg_temp.id('tu', 1), DATE '2099-06-14', ARRAY[pg_temp.id('sa', 1)]);
SELECT pg_temp.assert_eq('c: the admin checks K1 in', $q$SELECT (pg_temp.ctx('codigo admin') ~ '^[0-9]{4}$')::text$q$, 'true');

-- Pick list and check-out (today, T1).
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_raises('c: the restricted anfitrión gets no pick list for K1''s code',
  $q$SELECT pg_temp.opciones('7101', pg_temp.f())$q$, '42501', 'sin_autoridad', pg_temp.ctx('hint'));
SELECT pg_temp.assert_eq('c: … gets K2''s', $q$SELECT pg_temp.opciones('7102', pg_temp.f(), ARRAY[pg_temp.k(2)])$q$, 'ZZ Cr U9');
SELECT pg_temp.assert_raises('c: … cannot release K1 to a listed parent',
  $q$SELECT pg_temp.retirar('7101', pg_temp.f(), 'ZZ Cr Mama Uno')$q$, '42501', 'sin_autoridad', pg_temp.ctx('hint'));
SELECT pg_temp.assert_raises('c: … nor to «otra persona» with a reason',
  $q$SELECT pg_temp.retirar('7101', pg_temp.f(), 'ZZ Cr Vecina', 'La mamá avisó', ARRAY[pg_temp.k(1)])$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_raises('c: nor the restricted coordinator',
  $q$SELECT pg_temp.retirar('7101', pg_temp.f(), 'ZZ Cr Mama Uno')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.assert_raises('c: … who gets no pick list either',
  $q$SELECT pg_temp.opciones('7101', pg_temp.f(), ARRAY[pg_temp.k(1)])$q$, '42501', 'sin_autoridad');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals left K1 inside',
  $q$SELECT (salida_at IS NULL)::text FROM public.ninos_checkins WHERE id = pg_temp.id('ci', 21)$q$, 'true');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(6);
SELECT pg_temp.assert_eq('c: the restricted anfitrión releases K2', $q$SELECT pg_temp.retirar('7102', pg_temp.f(), 'ZZ Cr U9')::text$q$, '1');

-- Move to another salón.
SELECT pg_temp.assert_raises('c: the restricted anfitrión cannot move K1',
  $q$SELECT public.ninos_mover_salon(pg_temp.k(1), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('sa', 2))$q$,
  '42501', 'sin_autoridad', pg_temp.ctx('hint'));
SELECT pg_temp.as_persona(8);
SELECT pg_temp.assert_raises('c: nor the restricted coordinator',
  $q$SELECT public.ninos_mover_salon(pg_temp.k(1), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('sa', 2))$q$, '42501', 'sin_autoridad');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals left K1 in S1 with no move',
  $q$SELECT (c.salon_id = pg_temp.id('sa', 1))::text || '/' || (SELECT count(*) FROM public.ninos_checkin_movimientos m WHERE m.checkin_id = c.id)
       FROM public.ninos_checkins c WHERE c.id = pg_temp.id('ci', 21)$q$, 'true/0');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('c: the coordinator moves K1 to S2',
  $q$SELECT public.ninos_mover_salon(pg_temp.k(1), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('sa', 2)) ->> 'salon_destino'$q$, 'ZZ Cr S2');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('c: the admin moves K1 back to S1',
  $q$SELECT public.ninos_mover_salon(pg_temp.k(1), pg_temp.id('tu', 1), pg_temp.f(), pg_temp.id('sa', 1)) ->> 'salon_destino'$q$, 'ZZ Cr S1');

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('c: the anfitrión gets K1''s pick list (the restricted parent stays out, as before)',
  $q$SELECT pg_temp.opciones('7101', pg_temp.f(), ARRAY[pg_temp.k(1)])$q$, 'ZZ Cr Mama Uno');
SELECT pg_temp.assert_eq('c: the anfitrión releases K1', $q$SELECT pg_temp.retirar('7101', pg_temp.f(), 'ZZ Cr Mama Uno')::text$q$, '1');
SELECT pg_temp.assert_eq('c: … and K3', $q$SELECT pg_temp.retirar('7103', pg_temp.f(), 'ZZ Cr Rafael Pérez')::text$q$, '1');
SELECT pg_temp.assert_eq('c: the pickup emails leave the restricted parent out of K1 only',
  $q$SELECT pg_temp.correos(pg_temp.f(), 'retiro')$q$, 'ZZ Cr Mama:K1,ZZ Cr Rafael:K3');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('c: the admin releases K1',
  $q$SELECT pg_temp.retirar(pg_temp.ctx('codigo admin'), DATE '2099-06-14', 'ZZ Cr Mama Uno')::text$q$, '1');

RESET ROLE;

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_cr_failures);
END;
$$;
