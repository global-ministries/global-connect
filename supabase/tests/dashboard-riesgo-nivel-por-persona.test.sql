-- Risk dashboard, one level per person (odd/tasks/legacy-screens-anti-ai.md,
-- T2, S5: «Risk dashboard: distribution sums 894 vs total 888 → find the
-- mismatch»; L6: «count each person once, at their worst level across their
-- visible groups, so the four levels sum to total_miembros») — migration
-- 20261214110000_dashboard_riesgo_nivel_por_persona.sql.
--
-- Covers (obtener_dashboard_riesgo as a director de etapa, authenticated;
-- 'sanos|atencion|riesgo|criticos|total'):
--   n1. A person in two visible groups with different levels (u20: normal in
--       G1, critico in G2) counts once, as critico; one-group people keep
--       their level (u21 normal, u22 critico).
--   n2. The four levels sum to total_miembros.
--   n3. Only the visible groups decide: DE B sees G1 only, so u20 is normal
--       there (one-group view unchanged).
-- And visitantes_del_mes (S18, L14: each visitor once, not once per member):
--   v1. DE C sees G3 (3 members, one event today with conteo_visitantes 2):
--       2, not 6.
--   v2. DE D sees G4 (1 member): today's event (1) counts, the one on the
--       last day of last month (5) does not: 1.
--   v3. DE B sees G1 only (conteo_visitantes 0): 0; the visitors of G3 and
--       G4, which DE B cannot see, are not counted.
--
-- Run against STAGING, after applying 20261214110000, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or
-- the failing cases), which also rolls everything back. Calls run under SET
-- LOCAL ROLE authenticated with request.jwt.claim.sub set to the fixture
-- auth id; state is written as the connection role. On the definition of
-- 20261208480000 (before this migration) n1 fails ('2|0|0|2|3': u20 counted
-- as sano and as crítico), n2 fails ('false': 4 vs 3) and v1 fails ('6':
-- each event summed once per member of G3); a1, a2, n3, v2 and v3 pass on
-- both.
--
-- People (usuario n, «ZZ DrnP», apellido 'U' || n; account for 1-2):
--   1 DE A (director de etapa of G1 and G2) · 2 DE B (director de etapa of
--   G1) · 20-22 GdV members.
-- People for the visitors («ZZ DrnV», so a1 and a2 keep their rows; account
-- for 3-4): 3 DE C (director de etapa of G3) · 4 DE D (director de etapa of
-- G4) · 30-33 GdV members.
-- Grupos de Vida (Seg 1, season 2000-2099):
--   G1 (u20, u21): one regular event ten days ago, both present → normal;
--   conteo_visitantes 0.
--   G2 (u20, u22): no event → 99 weeks absent → critico.
--   G3 (u30, u31, u32): one event today, conteo_visitantes 2.
--   G4 (u33): one event today, conteo_visitantes 1; one on the last day of
--   last month, conteo_visitantes 5.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_drn_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_drn_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('d5a90000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'ev' THEN 'a00b' WHEN 'sl' THEN 'a00d' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- What p_sql returns to person p_n as authenticated; {"error": SQLSTATE,
-- "msg": SQLERRM} on error. p_sql must not call pg_temp.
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

-- obtener_dashboard_riesgo as person p_n: 'sanos|atencion|riesgo|criticos|total'; the error otherwise.
-- VOLATILE and called in its own statement, after the fixture is written.
CREATE OR REPLACE FUNCTION pg_temp.niveles(p_n int) RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  p jsonb := pg_temp.llamar(p_n, format('SELECT public.obtener_dashboard_riesgo(%L::uuid)', pg_temp.id('au', p_n)));
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  RETURN concat_ws('|', p ->> 'miembros_sanos', p ->> 'miembros_en_atencion', p ->> 'miembros_en_riesgo',
                   p ->> 'miembros_criticos', p ->> 'total_miembros');
END;
$$;

-- obtener_dashboard_riesgo as person p_n: visitantes_del_mes; the error otherwise.
CREATE OR REPLACE FUNCTION pg_temp.visitantes(p_n int) RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  p jsonb := pg_temp.llamar(p_n, format('SELECT public.obtener_dashboard_riesgo(%L::uuid)', pg_temp.id('au', p_n)));
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  RETURN p ->> 'visitantes_del_mes';
END;
$$;

-- obtener_dashboard_riesgo as person p_n: whether the four levels sum to total_miembros; the error otherwise.
CREATE OR REPLACE FUNCTION pg_temp.suma(p_n int) RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  p jsonb := pg_temp.llamar(p_n, format('SELECT public.obtener_dashboard_riesgo(%L::uuid)', pg_temp.id('au', p_n)));
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  RETURN ((p ->> 'miembros_sanos')::int + (p ->> 'miembros_en_atencion')::int + (p ->> 'miembros_en_riesgo')::int
          + (p ->> 'miembros_criticos')::int = (p ->> 'total_miembros')::int)::text;
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-drn-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 2) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 2 THEN pg_temp.id('au', n) END, 'ZZ DrnP', 'U' || n,
       CASE WHEN n <= 2 THEN 'zz-drn-' || n || '@example.test' END,
       '98769' || lpad(n::text, 3, '0'), '0414784' || lpad(n::text, 4, '0'), DATE '1990-05-17',
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM (SELECT generate_series(1, 2) UNION ALL SELECT generate_series(20, 22)) AS s(n);

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Drn Seg 1');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Drn Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion)
SELECT pg_temp.id('gr', n), 'ZZ Drn G' || n, pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
       DATE '2000-01-01'::timestamptz
  FROM generate_series(1, 2) AS n;
-- DE A directs G1 and G2, DE B only G1 (the roles trigger gives director-etapa).
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 1), 'director_etapa'),
  (pg_temp.id('sl', 2), pg_temp.id('sg', 1), pg_temp.id('us', 2), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1)),
  (pg_temp.id('sl', 1), pg_temp.id('gr', 2)),
  (pg_temp.id('sl', 2), pg_temp.id('gr', 1));
-- (grupo, usuario).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), 'Miembro'::public.enum_rol_grupo, 'activo', CURRENT_DATE - 100, NULL
  FROM (VALUES (1, 20), (1, 21), (2, 20), (2, 22)) AS m(g, u);
-- G1's only event, ten days ago; G2 has none.
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes) VALUES
  (pg_temp.id('ev', 1), pg_temp.id('gr', 1), CURRENT_DATE - 10, false, 0);
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia) VALUES
  (pg_temp.id('ev', 1), pg_temp.id('us', 20), true, 'presente'),
  (pg_temp.id('ev', 1), pg_temp.id('us', 21), true, 'presente');

SELECT pg_temp.assert_eq('a1: DE A and DE B hold director-etapa and none of admin, pastor, director-general',
  $q$SELECT string_agg(u.apellido || ':' || rs.nombre_interno, ' ' ORDER BY u.apellido)
       FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
       JOIN public.usuarios u ON u.id = ur.usuario_id
      WHERE u.nombre = 'ZZ DrnP' AND rs.nombre_interno IN ('admin', 'pastor', 'director-general', 'director-etapa')$q$,
  'U1:director-etapa U2:director-etapa');
SELECT pg_temp.assert_eq('a2: the fixture premise in v_salud_miembros_grupo: u20 normal in G1 and critico in G2, u21 normal, u22 critico',
  $q$SELECT string_agg(replace(g.nombre, 'ZZ Drn ', '') || ':' || u.apellido || ':' || v.nivel_riesgo, ' '
                       ORDER BY g.nombre, u.apellido)
       FROM public.v_salud_miembros_grupo v
       JOIN public.grupos g ON g.id = v.grupo_id
       JOIN public.usuarios u ON u.id = v.usuario_id
      WHERE u.nombre = 'ZZ DrnP'$q$,
  'G1:U20:normal G1:U21:normal G2:U20:critico G2:U22:critico');

-- ── n. one level per person ──────────────────────────────────────────

SELECT pg_temp.assert_eq('n1: DE A (G1, G2): u20 (normal in G1, critico in G2) counts once as critico; u21 sano, u22 critico',
  $q$SELECT pg_temp.niveles(1)$q$,
  '1|0|0|2|3');
SELECT pg_temp.assert_eq('n2: DE A: sanos + atencion + riesgo + criticos = total_miembros',
  $q$SELECT pg_temp.suma(1)$q$,
  'true');
SELECT pg_temp.assert_eq('n3: DE B (G1 only): only the visible groups decide, u20 and u21 sanos',
  $q$SELECT pg_temp.niveles(2)$q$,
  '2|0|0|0|2');

-- ── v. visitantes_del_mes ────────────────────────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-drn-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(3, 4) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 4 THEN pg_temp.id('au', n) END, 'ZZ DrnV', 'U' || n,
       CASE WHEN n <= 4 THEN 'zz-drn-' || n || '@example.test' END,
       '98769' || lpad(n::text, 3, '0'), '0414784' || lpad(n::text, 4, '0'), DATE '1990-05-17',
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM (SELECT generate_series(3, 4) UNION ALL SELECT generate_series(30, 33)) AS s(n);

INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion)
SELECT pg_temp.id('gr', n), 'ZZ Drn G' || n, pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
       DATE '2000-01-01'::timestamptz
  FROM generate_series(3, 4) AS n;
-- DE C directs G3, DE D directs G4.
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 3), pg_temp.id('sg', 1), pg_temp.id('us', 3), 'director_etapa'),
  (pg_temp.id('sl', 4), pg_temp.id('sg', 1), pg_temp.id('us', 4), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 3), pg_temp.id('gr', 3)),
  (pg_temp.id('sl', 4), pg_temp.id('gr', 4));
-- (grupo, usuario).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), 'Miembro'::public.enum_rol_grupo, 'activo', CURRENT_DATE - 100, NULL
  FROM (VALUES (3, 30), (3, 31), (3, 32), (4, 33)) AS m(g, u);
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes) VALUES
  (pg_temp.id('ev', 3), pg_temp.id('gr', 3), CURRENT_DATE, false, 2),
  (pg_temp.id('ev', 4), pg_temp.id('gr', 4), CURRENT_DATE, false, 1),
  (pg_temp.id('ev', 5), pg_temp.id('gr', 4), date_trunc('month', CURRENT_DATE)::date - 1, false, 5);

SELECT pg_temp.assert_eq('v1: DE C (G3: 3 members, one event this month with 2 visitors): 2, once per event, not per member',
  $q$SELECT pg_temp.visitantes(3)$q$,
  '2');
SELECT pg_temp.assert_eq('v2: DE D (G4): this month''s event (1) counts, last month''s (5) does not',
  $q$SELECT pg_temp.visitantes(4)$q$,
  '1');
SELECT pg_temp.assert_eq('v3: DE B (G1 only, 0 visitors): the visitors of G3 and G4, which DE B cannot see, are not counted',
  $q$SELECT pg_temp.visitantes(2)$q$,
  '0');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_drn_failures);
END;
$$;
