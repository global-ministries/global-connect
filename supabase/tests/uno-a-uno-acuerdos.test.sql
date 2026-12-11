-- T13a (odd/tasks/uno-a-uno.md) — acuerdos of a 1:1 and who takes part when
-- there are couples (migration 20261201100000_uno_a_uno_acuerdos.sql).
--
-- Covers:
--   S13.1  registrar / registrar_sin_agenda store a numbered list of acuerdos
--          (texto 1..300 trimmed, responsables of that 1:1, optional
--          fecha_limite, a past one allowed); 20 is the most; 301 characters,
--          a blank texto, a texto that is not a JSON string, 21 acuerdos, an
--          item that is not an object, a responsable outside that 1:1, a null
--          responsable, responsables that are not a list, a fecha_limite that
--          is not a real "YYYY-MM-DD" string (2026-02-30, infinity, '', a
--          number), a bad uuid, a non-list and a JSON null list are refused
--          and store nothing.
--   S13.2  only the leader side of that 1:1 (spouse included when they took
--          part) marks, reopens or discards; who and when stay (cumplido_en,
--          descartado_en, reabierto_en / reabierto_por, kept when it is marked
--          cumplido again); every allowed and forbidden transition; a motivo
--          only when discarding; the dirigido side, a stranger, a
--          supervisor, a leader who did not take part and no session are
--          refused and the acuerdo stays as it was.
--   S13.3  the leader side, the dirigido side (mis_acuerdos, counts in
--          mis_uno_a_uno) and the chain (uno_a_uno_supervision.acuerdos,
--          uno_a_uno_supervision_lideres counts) read them; the dirigido still
--          reads no resumen; nota_privada never reaches supervision;
--          mis_acuerdos gives mi_lado and lists the newest 1:1 first, each in
--          acuerdo order.
--   S13.4  the acuerdos of every 1:1 of a pair stay listed with vencido
--          (pendiente and fecha_limite before today in Caracas; today is not).
--   S13.5  a person with several leaders reads them apart per leader.
--   S13.15 after the person leaves the group, the leader who held the 1:1
--          still reads, marks and edits them, and the chain still reads them;
--          the person's current leader who did not take part reads none, not
--          even through their own chain (which holds MY and VZ, so it is not
--          empty).
--   S13.18 p_con_conyuge_lider / p_con_conyuge_dirigido leave a spouse out;
--          the default keeps both couples.
--   S13.19 editar changes texto, responsables and fecha_limite, marks editado
--          (who and when, read by both sides) and keeps the estado; discard
--          with motivo (≤ 300), without one or with a blank one, reopen;
--          cumplido_en / descartado_en / editado_en set only when they apply;
--          vencido only with a past date.
--   S13.21 a spouse who also leads the person but did not take part reads
--          neither that 1:1 nor its acuerdos, not even through their own
--          chain (which holds MY and VZ), and cannot act on them.
--   Prev   the old calls (no new arguments) behave as before, and the
--          previous columns of mis_uno_a_uno, uno_a_uno_supervision and
--          uno_a_uno_supervision_lideres keep their names and order.
--   P      catalog: one definition per function, privileges, security
--          definer with search_path, table closed with RLS and checks.
--
-- Same harness as uno-a-uno-supervision.test.sql. Run against STAGING inside
-- BEGIN…ROLLBACK; the last statement is a SELECT of the failing cases (0 = all
-- ok). Before the migration every case fails (RED) instead of aborting.
--
-- Identities (usuario n = auth n, apellido = label):
--   1 MA, 2 MB  married, both Líder of G1          → lead MX and MY
--   3 MX, 4 MY  married, both Miembro of G1; MX also voluntario in equipo E
--   5 L2        coordinador of equipo E             → leads MX
--   6 DE        director de etapa of G1             → leads MA and MB
--   7 EX        nobody's leader nor dirigido
--   8 ADM       admin
--   9 VZ        nobody until the chain section: then MY leads equipo E2 (a
--               sub-equipo of E) where VZ is voluntario, so L2 → MY → VZ
--               and MB → MY → VZ
--
-- 1:1s (key: leader side → dirigido side):
--   k1 MA+MB → MX+MY realizado, acuerdos A1 A2 A3, nota NOTA-SECRETA-1
--   k2 MA → MX (both spouses left out), agendado then registrar with B1
--   k3 L2 → MX realizado with C1
--   k4 MA+MB → MX+MY agendar + registrar, old calls, no acuerdos
--   k5 MA+MB → MY+MX registrar_sin_agenda, old positional call, no acuerdos
--   k6 MB → MY (both spouses left out), 20 acuerdos
--   k7 MA+MB → MY (dirigido spouse left out), agendado
--   k8 MA → MX+MY (leader spouse left out), agendado
--   k9 MY → VZ realizado with G1 (in the chains of MB and L2)

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_u13_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_u13_labels (id uuid PRIMARY KEY, label text NOT NULL, auth_id uuid NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE t_u13_ids (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
GRANT INSERT, SELECT ON t_u13_failures TO authenticated, anon;
GRANT SELECT ON t_u13_labels TO authenticated, anon;
GRANT INSERT, SELECT ON t_u13_ids TO authenticated, anon;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_u13_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
    INSERT INTO t_u13_ids (k, id) VALUES (p_key, v_id);
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'expected an id, got error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.k(p_key text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13_ids WHERE k = p_key;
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
  SELECT format('d3d13000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN '8001' WHEN 'us' THEN '8002' WHEN 'sg' THEN '8003'
                       WHEN 'sl' THEN '8004' WHEN 'gr' THEN '8005' WHEN 'te' THEN '8006'
                       WHEN 'eq' THEN '8007' WHEN 'ro' THEN '8008' WHEN 'sv' THEN '8009'
                       WHEN 'xx' THEN '800a' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.a(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT auth_id FROM t_u13_labels WHERE label = p_label;
$$;

CREATE OR REPLACE FUNCTION pg_temp.u(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13_labels WHERE label = p_label;
$$;

-- Today in Caracas, the day vencido compares against.
CREATE OR REPLACE FUNCTION pg_temp.hoy() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (now() AT TIME ZONE 'America/Caracas')::date;
$$;

-- The apellidos (= labels) of a jsonb array of {id, nombre, apellido}, joined by '+'.
CREATE OR REPLACE FUNCTION pg_temp.nombres(p jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(e ->> 'apellido', '+' ORDER BY (e ->> 'apellido') COLLATE "C"), '')
    FROM jsonb_array_elements(p) e;
$$;

-- A long text as lenN, a short one as it is.
CREATE OR REPLACE FUNCTION pg_temp.corto(p text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN char_length(p) > 20 THEN 'len' || char_length(p) ELSE p END;
$$;

-- `texto|responsables|fecha_limite - hoy|estado|vencido|motivo|editado_por`
-- of one acuerdo as the session reads it from mis_acuerdos(); NULL when the
-- session does not read it.
CREATE OR REPLACE FUNCTION pg_temp.ac_txt(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT pg_temp.corto(x.texto)
         || '|' || pg_temp.nombres(x.responsables)
         || '|' || coalesce((x.fecha_limite - pg_temp.hoy())::text, '-')
         || '|' || x.estado
         || '|' || coalesce(x.vencido::text, 'null')
         || '|' || coalesce(pg_temp.corto(x.motivo_descarte), '-')
         || '|' || coalesce((SELECT l.label FROM t_u13_labels l WHERE l.id = x.editado_por), '-')
    INTO v
    FROM public.mis_acuerdos() x
   WHERE x.id = p_id;
  RETURN v;
END;
$$;

-- `cumplido_en|descartado_en|editado_en` set (true) or null (false) for one
-- acuerdo as the session reads it from mis_acuerdos().
CREATE OR REPLACE FUNCTION pg_temp.marcas_txt(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT (x.cumplido_en IS NOT NULL)::text || '|' || (x.descartado_en IS NOT NULL)::text
         || '|' || (x.editado_en IS NOT NULL)::text
    INTO v
    FROM public.mis_acuerdos() x
   WHERE x.id = p_id;
  RETURN v;
END;
$$;

-- `key:count` of the fixture 1:1s whose acuerdos the session reads from mis_acuerdos().
CREATE OR REPLACE FUNCTION pg_temp.mis_ac_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(i.k || ':' || x.n, ',' ORDER BY i.k), '')
    INTO v
    FROM (SELECT m.uno_a_uno_id, count(*) AS n FROM public.mis_acuerdos() m GROUP BY m.uno_a_uno_id) x
    JOIN t_u13_ids i ON i.id = x.uno_a_uno_id;
  RETURN v;
END;
$$;

-- `lideres:count` of every acuerdo the session reads, per leader side.
CREATE OR REPLACE FUNCTION pg_temp.por_lider_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(x.l || ':' || x.n, ', ' ORDER BY x.l COLLATE "C"), '')
    INTO v
    FROM (SELECT pg_temp.nombres(m.lideres) AS l, count(*) AS n FROM public.mis_acuerdos() m GROUP BY 1) x;
  RETURN v;
END;
$$;

-- `estado|mi_lado|resumen|acuerdos_total|acuerdos_pendientes` of one 1:1 from mis_uno_a_uno().
CREATE OR REPLACE FUNCTION pg_temp.mis_uno_txt(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT x.estado || '|' || x.mi_lado || '|' || coalesce(x.resumen, '-') || '|'
         || x.acuerdos_total || '|' || x.acuerdos_pendientes
    INTO v
    FROM public.mis_uno_a_uno() x
   WHERE x.id = p_id;
  RETURN v;
END;
$$;

-- `lideres/dirigidos` of one 1:1 from mis_uno_a_uno().
CREATE OR REPLACE FUNCTION pg_temp.personas_txt(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT pg_temp.nombres(x.lideres) || '/' || pg_temp.nombres(x.dirigidos)
    INTO v
    FROM public.mis_uno_a_uno() x
   WHERE x.id = p_id;
  RETURN v;
END;
$$;

-- How many 1:1s the session reads in mis_uno_a_uno().
CREATE OR REPLACE FUNCTION pg_temp.mis_uno_n() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT count(*)::text INTO v FROM public.mis_uno_a_uno();
  RETURN v;
END;
$$;

-- Keys of the fixture 1:1s the session reads from uno_a_uno_supervision().
CREATE OR REPLACE FUNCTION pg_temp.sup_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(i.k, ',' ORDER BY i.k), '')
    INTO v
    FROM public.uno_a_uno_supervision() s
    JOIN t_u13_ids i ON i.id = s.id;
  RETURN v;
END;
$$;

-- `estado|lideres|dirigidos|resumen|celebracion` of one 1:1 in supervision.
CREATE OR REPLACE FUNCTION pg_temp.sup_uno_txt(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT s.estado || '|' || pg_temp.nombres(s.lideres) || '|' || pg_temp.nombres(s.dirigidos) || '|'
         || coalesce(s.resumen, '-') || '|' || coalesce(s.celebracion, '-')
    INTO v
    FROM public.uno_a_uno_supervision() s
   WHERE s.id = p_id;
  RETURN v;
END;
$$;

-- `texto|responsables|fecha_limite - hoy|estado|vencido;…` of the acuerdos of
-- one 1:1 in supervision, in their order; NULL when the 1:1 is not there.
CREATE OR REPLACE FUNCTION pg_temp.sup_ac_txt(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce((SELECT string_agg(pg_temp.corto(e ->> 'texto')
                                     || '|' || pg_temp.nombres(e -> 'responsables')
                                     || '|' || coalesce(((e ->> 'fecha_limite')::date - pg_temp.hoy())::text, '-')
                                     || '|' || (e ->> 'estado')
                                     || '|' || (e ->> 'vencido'), ';' ORDER BY t.o)
                     FROM jsonb_array_elements(s.acuerdos) WITH ORDINALITY AS t(e, o)), '')
    INTO v
    FROM public.uno_a_uno_supervision() s
   WHERE s.id = p_id;
  RETURN v;
END;
$$;

-- `pareja:dirigidos/realizados/agendados:acuerdos_pendientes/acuerdos_vencidos`
-- of the supervision_lideres row holding p_label.
CREATE OR REPLACE FUNCTION pg_temp.lider_txt(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT pg_temp.nombres(x.pareja) || ':' || x.dirigidos || '/' || x.realizados || '/' || x.agendados
         || ':' || x.acuerdos_pendientes || '/' || x.acuerdos_vencidos
    INTO v
    FROM public.uno_a_uno_supervision_lideres() x
   WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u(p_label)));
  RETURN v;
END;
$$;

-- Since 20261003110000 new postgres functions carry no PUBLIC EXECUTE, and these helpers run under SET LOCAL ROLE.
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO PUBLIC;

-- Fixtures (as postgres, before any role switch) ----------------------------

INSERT INTO t_u13_labels (id, label, auth_id)
SELECT pg_temp.id('us', n::int), l, pg_temp.id('au', n::int)
  FROM unnest(ARRAY['MA', 'MB', 'MX', 'MY', 'L2', 'DE', 'EX', 'ADM', 'VZ']) WITH ORDINALITY AS t(l, n);

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'u13-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 9) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT l.id, pg_temp.id('au', n), 'ZZ U13', l.label, 'u13-' || n || '@example.test', 'Casado', 'Otro'
  FROM generate_series(1, 9) AS n
  JOIN t_u13_labels l ON l.id = pg_temp.id('us', n);

INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion) VALUES
  (pg_temp.id('us', 1), pg_temp.id('us', 2), 'conyuge'),
  (pg_temp.id('us', 4), pg_temp.id('us', 3), 'conyuge');

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ U13 Matrimonios');

INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ U13 activa', '2026-01-01', '2027-12-31', true, 'activa');

INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gr', 1), 'ZZ U13 G1', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false);

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 1), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 2), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 3), 'Miembro', NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.id('us', 4), 'Miembro', NULL, 'activo');

INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 6), 'director_etapa');

INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1));

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'dps', NULL, 'ZZ U13 E', true);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 1), 'ZZ U13 coordinador', 'coordinador'),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 1), 'ZZ U13 voluntario', 'voluntario');

INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
  (pg_temp.id('sv', 1), pg_temp.id('us', 5), pg_temp.id('eq', 1), pg_temp.id('ro', 1), 'activo'),
  (pg_temp.id('sv', 2), pg_temp.id('us', 3), pg_temp.id('eq', 1), pg_temp.id('ro', 2), 'activo');

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.u('ADM'), id FROM public.roles_sistema WHERE nombre_interno = 'admin'
ON CONFLICT DO NOTHING;

-- ── P. catalog (as postgres) ────────────────────────────────────────

SELECT pg_temp.assert_eq('P: signature, privileges (anon/authenticated/service_role), definer and search_path of each new or changed function', $q$
  SELECT string_agg(p.proname || '(' || oidvectortypes(p.proargtypes) || '):' ||
           has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/' ||
           has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/' ||
           has_function_privilege('service_role', p.oid, 'EXECUTE')::text || '/' ||
           p.prosecdef::text || '/' ||
           coalesce(array_to_string(p.proconfig, ';'), '-'), ',' ORDER BY p.proname::text COLLATE "C")
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('uno_a_uno_crear', 'uno_a_uno_acuerdos_crear', 'uno_a_uno_agendar', 'uno_a_uno_registrar',
                       'uno_a_uno_registrar_sin_agenda', 'uno_a_uno_acuerdo_estado', 'uno_a_uno_acuerdo_editar',
                       'mis_acuerdos', 'mis_uno_a_uno', 'uno_a_uno_supervision', 'uno_a_uno_supervision_lideres')
$q$, 'mis_acuerdos():false/true/true/true/search_path=public,'
  || 'mis_uno_a_uno(timestamp with time zone, timestamp with time zone):false/true/true/true/search_path=public,'
  || 'uno_a_uno_acuerdo_editar(uuid, text, uuid[], date):false/true/true/true/search_path=public,'
  || 'uno_a_uno_acuerdo_estado(uuid, text, text):false/true/true/true/search_path=public,'
  || 'uno_a_uno_acuerdos_crear(uuid, uuid, jsonb):false/false/true/true/search_path=public,'
  || 'uno_a_uno_agendar(uuid, timestamp with time zone, text, boolean, boolean):false/true/true/true/search_path=public,'
  || 'uno_a_uno_crear(uuid, uuid, text, timestamp with time zone, text, text, text, text, boolean, boolean):false/false/true/true/search_path=public,'
  || 'uno_a_uno_registrar(uuid, text, text, timestamp with time zone, text, jsonb):false/true/true/true/search_path=public,'
  || 'uno_a_uno_registrar_sin_agenda(uuid, timestamp with time zone, text, text, text, text, jsonb, boolean, boolean):false/true/true/true/search_path=public,'
  || 'uno_a_uno_supervision(timestamp with time zone, timestamp with time zone):false/true/true/true/search_path=public,'
  || 'uno_a_uno_supervision_lideres(integer):false/true/true/true/search_path=public');

SELECT pg_temp.assert_eq('P: no PUBLIC execute on any of them', $q$
  SELECT count(*)::text
    FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('uno_a_uno_crear', 'uno_a_uno_acuerdos_crear', 'uno_a_uno_agendar', 'uno_a_uno_registrar',
                       'uno_a_uno_registrar_sin_agenda', 'uno_a_uno_acuerdo_estado', 'uno_a_uno_acuerdo_editar',
                       'mis_acuerdos', 'mis_uno_a_uno', 'uno_a_uno_supervision', 'uno_a_uno_supervision_lideres')
     AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
$q$, '0');

SELECT pg_temp.assert_eq('Prev: mis_uno_a_uno keeps its columns and adds the acuerdo counts at the end', $q$
  SELECT pg_get_function_result('public.mis_uno_a_uno(timestamptz, timestamptz)'::regprocedure)
$q$, 'TABLE(id uuid, estado text, fecha_hora timestamp with time zone, lugar text, mi_lado text, lideres jsonb, '
  || 'dirigidos jsonb, resumen text, nota_privada text, motivo_cancelacion text, realizado_en timestamp with time zone, '
  || 'cancelado_en timestamp with time zone, celebracion text, acuerdos_total integer, acuerdos_pendientes integer)');

SELECT pg_temp.assert_eq('Prev + S13.3: supervision keeps its columns, adds acuerdos, has no nota_privada', $q$
  SELECT pg_get_function_result('public.uno_a_uno_supervision(timestamptz, timestamptz)'::regprocedure)
$q$, 'TABLE(id uuid, estado text, fecha_hora timestamp with time zone, lugar text, lideres jsonb, dirigidos jsonb, '
  || 'resumen text, celebracion text, motivo_cancelacion text, realizado_en timestamp with time zone, '
  || 'cancelado_en timestamp with time zone, acuerdos jsonb)');

-- T13b (20261201110000) appends dias_esperados and atrasado after the acuerdo counts;
-- T13l (20261204100000) appends fila_id; T13m (20261205100000) appends acuerdos_vencidos_ids.
SELECT pg_temp.assert_eq('Prev: supervision_lideres keeps its columns and adds the acuerdo counts at the end', $q$
  SELECT pg_get_function_result('public.uno_a_uno_supervision_lideres(integer)'::regprocedure)
$q$, 'TABLE(usuario_id uuid, nombre text, apellido text, contextos text[], dirigidos integer, realizados integer, '
  || 'agendados integer, ultimo_realizado timestamp with time zone, ubicaciones jsonb, pareja jsonb, rango integer, '
  || 'rol text, acuerdos_pendientes integer, acuerdos_vencidos integer, dias_esperados integer, atrasado boolean, fila_id text, acuerdos_vencidos_ids uuid[])');

-- T13d-5 (20261201120000) appends reabierto_en and reabierto_por after editado_por.
SELECT pg_temp.assert_eq('P: mis_acuerdos returns the contract columns', $q$
  SELECT pg_get_function_result('public.mis_acuerdos()'::regprocedure)
$q$, 'TABLE(id uuid, uno_a_uno_id uuid, fecha_hora timestamp with time zone, mi_lado text, lideres jsonb, '
  || 'dirigidos jsonb, orden integer, texto text, responsables jsonb, fecha_limite date, estado text, vencido boolean, '
  || 'editado_en timestamp with time zone, cumplido_en timestamp with time zone, descartado_en timestamp with time zone, '
  || 'motivo_descarte text, editado_por uuid, reabierto_en timestamp with time zone, reabierto_por uuid)');

SELECT pg_temp.assert_eq('P: anon / authenticated hold no privilege on uno_a_uno_acuerdos; service_role does', $q$
  SELECT string_agg(r || '=' ||
           (has_table_privilege(r, 'public.uno_a_uno_acuerdos', 'SELECT') OR has_table_privilege(r, 'public.uno_a_uno_acuerdos', 'INSERT')
            OR has_table_privilege(r, 'public.uno_a_uno_acuerdos', 'UPDATE') OR has_table_privilege(r, 'public.uno_a_uno_acuerdos', 'DELETE'))::text,
           ',' ORDER BY r)
    FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) r
$q$, 'anon=false,authenticated=false,service_role=true');

SELECT pg_temp.assert_eq('P: RLS on, no policy', $q$
  SELECT c.relrowsecurity::text || '/' || (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'uno_a_uno_acuerdos')
    FROM pg_class c WHERE c.oid = 'public.uno_a_uno_acuerdos'::regclass
$q$, 'true/0');

-- Table checks: each statement makes its own 1:1 and is undone with its error.
SELECT pg_temp.assert_raises('P: the table refuses a texto of 301 characters', $q$
  WITH u AS (INSERT INTO public.uno_a_uno (estado, fecha_hora) VALUES ('agendado', now()) RETURNING id)
  INSERT INTO public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto) SELECT u.id, 1, repeat('x', 301) FROM u
$q$, '23514');
SELECT pg_temp.assert_raises('P: the table refuses an empty texto', $q$
  WITH u AS (INSERT INTO public.uno_a_uno (estado, fecha_hora) VALUES ('agendado', now()) RETURNING id)
  INSERT INTO public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto) SELECT u.id, 1, '' FROM u
$q$, '23514');
SELECT pg_temp.assert_raises('P: the table refuses an unknown estado', $q$
  WITH u AS (INSERT INTO public.uno_a_uno (estado, fecha_hora) VALUES ('agendado', now()) RETURNING id)
  INSERT INTO public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto, estado) SELECT u.id, 1, 'a', 'hecho' FROM u
$q$, '23514');
SELECT pg_temp.assert_raises('P: the table refuses cumplido without cumplido_en', $q$
  WITH u AS (INSERT INTO public.uno_a_uno (estado, fecha_hora) VALUES ('agendado', now()) RETURNING id)
  INSERT INTO public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto, estado) SELECT u.id, 1, 'a', 'cumplido' FROM u
$q$, '23514');
SELECT pg_temp.assert_raises('P: the table refuses descartado without descartado_en', $q$
  WITH u AS (INSERT INTO public.uno_a_uno (estado, fecha_hora) VALUES ('agendado', now()) RETURNING id)
  INSERT INTO public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto, estado) SELECT u.id, 1, 'a', 'descartado' FROM u
$q$, '23514');
SELECT pg_temp.assert_raises('P: the table refuses a motivo of 301 characters', $q$
  WITH u AS (INSERT INTO public.uno_a_uno (estado, fecha_hora) VALUES ('agendado', now()) RETURNING id)
  INSERT INTO public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto, motivo_descarte) SELECT u.id, 1, 'a', repeat('m', 301) FROM u
$q$, '23514');
SELECT pg_temp.assert_raises('P: the table refuses two acuerdos with the same orden in one 1:1', $q$
  WITH u AS (INSERT INTO public.uno_a_uno (estado, fecha_hora) VALUES ('agendado', now()) RETURNING id)
  INSERT INTO public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto) SELECT u.id, 1, 'a' FROM u UNION ALL SELECT u.id, 1, 'b' FROM u
$q$, '23505');

-- ── S13.1 registrar with acuerdos (as the leaders) ──────────────────

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.capture('S13.1: registrar_sin_agenda stores three acuerdos (1 and 300 characters, past and today dates)', 'k1', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 day',
           p_resumen => 'R1', p_nota_privada => 'NOTA-SECRETA-1', p_celebracion => 'C1',
           p_acuerdos => jsonb_build_array(
             jsonb_build_object('texto', 'x', 'responsables', jsonb_build_array(pg_temp.u('MX')), 'fecha_limite', pg_temp.hoy() - 1),
             jsonb_build_object('texto', repeat('y', 300), 'responsables', jsonb_build_array(pg_temp.u('MA'), pg_temp.u('MY'), pg_temp.u('MA')),
                                'fecha_limite', NULL),
             jsonb_build_object('texto', '  Tercero  ', 'fecha_limite', pg_temp.hoy())))$q$);
SELECT pg_temp.capture('fixture A1', 'A1', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k1') AND m.orden = 1$q$);
SELECT pg_temp.capture('fixture A2', 'A2', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k1') AND m.orden = 2$q$);
SELECT pg_temp.capture('fixture A3', 'A3', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k1') AND m.orden = 3$q$);

SELECT pg_temp.assert_eq('S13.1/S13.4: a 1-character acuerdo with a past fecha_limite is vencido', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1'))$q$, 'x|MX|-1|pendiente|true|-|-');
SELECT pg_temp.assert_eq('S13.19: a new acuerdo has no cumplido_en, descartado_en nor editado_en', $q$SELECT pg_temp.marcas_txt(pg_temp.k('A1'))$q$, 'false|false|false');
SELECT pg_temp.assert_eq('S13.1/S13.19: a 300-character acuerdo without fecha is not vencido', $q$SELECT pg_temp.ac_txt(pg_temp.k('A2'))$q$, 'len300|MA+MY|-|pendiente|false|-|-');
SELECT pg_temp.assert_eq('S13.1/S13.19: trimmed texto, no responsable, fecha today is not vencido', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'Tercero||0|pendiente|false|-|-');

SELECT pg_temp.assert_raises('S13.1: a 301-character acuerdo is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', repeat('z', 301))))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: a blank acuerdo is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', '   ')))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: 21 acuerdos are refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => (SELECT jsonb_agg(jsonb_build_object('texto', 'T' || n)) FROM generate_series(1, 21) n))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: a responsable who is not in the 1:1 (a stranger) is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'responsables', jsonb_build_array(pg_temp.u('EX')))))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1/S13.18: the spouse left out of the 1:1 cannot be its responsable', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'responsables', jsonb_build_array(pg_temp.u('MB')))),
           p_con_conyuge_lider => false)$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: a fecha_limite that is not a date is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'fecha_limite', 'mañana')))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: a responsable that is not a uuid is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'responsables', jsonb_build_array('abc'))))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: acuerdos that are not a list are refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => '{"texto": "a"}'::jsonb)$q$, '22023');
-- A JSON null is not read as "no acuerdos": it is not a list, so it is refused.
SELECT pg_temp.assert_raises('S13.1: p_acuerdos JSON null is refused, not read as no acuerdos', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => 'null'::jsonb)$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: an acuerdo that is not an object is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array('a'::text))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: a texto that is a JSON number is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 5)))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: responsables that are not a list are refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'responsables', pg_temp.u('MX'))))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: a null among the responsables is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a',
             'responsables', jsonb_build_array(pg_temp.u('MX'), NULL::uuid))))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: an out-of-range fecha_limite (2026-02-30) is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'fecha_limite', '2026-02-30')))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: fecha_limite infinity is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'fecha_limite', 'infinity')))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: an empty fecha_limite string is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'fecha_limite', '')))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: a fecha_limite that is a JSON number is refused', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'fecha_limite', 20261231)))$q$, '22023');
SELECT pg_temp.assert_eq('S13.1: the refused registrar_sin_agenda calls stored no 1:1', $q$SELECT pg_temp.mis_uno_n()$q$, '1');
SELECT pg_temp.assert_eq('S13.1: the refused registrar_sin_agenda calls stored no acuerdo', $q$SELECT pg_temp.mis_ac_txt()$q$, 'k1:3');

-- k2: MA alone with MX alone (S13.18), then registrar.
SELECT pg_temp.capture('S13.18: agendar leaving both spouses out', 'k2', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() + interval '2 days', p_lugar => 'Café',
           p_con_conyuge_lider => false, p_con_conyuge_dirigido => false)$q$);
SELECT pg_temp.assert_eq('S13.18: only MA and MX take part', $q$SELECT pg_temp.personas_txt(pg_temp.k('k2'))$q$, 'MA/MX');
SELECT pg_temp.assert_raises('S13.1: registrar refuses a responsable who is not in that 1:1 (the spouse left out)', $q$
  SELECT public.uno_a_uno_registrar(p_id => pg_temp.k('k2'), p_resumen => 'R2',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'a', 'responsables', jsonb_build_array(pg_temp.u('MB')))))$q$, '22023');
SELECT pg_temp.assert_raises('S13.1: registrar refuses 21 acuerdos', $q$
  SELECT public.uno_a_uno_registrar(p_id => pg_temp.k('k2'), p_resumen => 'R2',
           p_acuerdos => (SELECT jsonb_agg(jsonb_build_object('texto', 'T' || n)) FROM generate_series(1, 21) n))$q$, '22023');
SELECT pg_temp.assert_eq('S13.1: the refused registrar calls left the 1:1 agendado without acuerdos', $q$SELECT pg_temp.mis_uno_txt(pg_temp.k('k2'))$q$, 'agendado|lider|-|0|0');
SELECT pg_temp.assert_ok('S13.1: registrar stores an acuerdo', $q$
  SELECT public.uno_a_uno_registrar(p_id => pg_temp.k('k2'), p_resumen => 'R2',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'Solo con MA', 'responsables', jsonb_build_array(pg_temp.u('MX')))))$q$);
SELECT pg_temp.assert_eq('S13.1: registrar recorded the 1:1 with its acuerdo', $q$SELECT pg_temp.mis_uno_txt(pg_temp.k('k2'))$q$, 'realizado|lider|R2|1|1');
SELECT pg_temp.capture('fixture B1', 'B1', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k2') AND m.orden = 1$q$);

-- k4 / k5: the old calls, without the new arguments.
SELECT pg_temp.capture('Prev: agendar with its old positional arguments', 'k4', $q$
  SELECT public.uno_a_uno_agendar(pg_temp.u('MX'), now() + interval '5 days', 'Casa')$q$);
SELECT pg_temp.assert_eq('Prev: agendar without the new arguments takes both couples (S10.2)', $q$SELECT pg_temp.personas_txt(pg_temp.k('k4'))$q$, 'MA+MB/MX+MY');
SELECT pg_temp.assert_ok('Prev: registrar with its old positional arguments', $q$SELECT public.uno_a_uno_registrar(pg_temp.k('k4'), 'R4', 'N4')$q$);
SELECT pg_temp.assert_eq('Prev: registrar without p_acuerdos records it with no acuerdo', $q$SELECT pg_temp.mis_uno_txt(pg_temp.k('k4'))$q$, 'realizado|lider|R4|0|0');
SELECT pg_temp.capture('Prev: registrar_sin_agenda with its old positional arguments', 'k5', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(pg_temp.u('MY'), now() - interval '2 hours', 'R5', 'N5', 'Lugar', 'C5')$q$);
SELECT pg_temp.assert_eq('Prev: registrar_sin_agenda without the new arguments takes both couples', $q$SELECT pg_temp.personas_txt(pg_temp.k('k5'))$q$, 'MA+MB/MX+MY');
SELECT pg_temp.assert_eq('Prev: registrar_sin_agenda without p_acuerdos stores no acuerdo', $q$SELECT pg_temp.mis_uno_txt(pg_temp.k('k5'))$q$, 'realizado|lider|R5|0|0');

-- S13.18: one spouse out, the other in.
SELECT pg_temp.capture('S13.18: agendar leaving the dirigido''s spouse out', 'k7', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('MY'), p_fecha_hora => now() + interval '3 days', p_con_conyuge_dirigido => false)$q$);
SELECT pg_temp.assert_eq('S13.18: the leader couple with MY alone', $q$SELECT pg_temp.personas_txt(pg_temp.k('k7'))$q$, 'MA+MB/MY');
SELECT pg_temp.capture('S13.18: agendar leaving the leader''s spouse out', 'k8', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() + interval '4 days', p_con_conyuge_lider => false)$q$);
SELECT pg_temp.assert_eq('S13.18: MA alone with the dirigido couple', $q$SELECT pg_temp.personas_txt(pg_temp.k('k8'))$q$, 'MA/MX+MY');

SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.capture('S13.1/S13.18: 20 acuerdos, MB alone with MY alone', 'k6', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('MY'), p_fecha_hora => now() - interval '1 hour', p_resumen => 'R6',
           p_acuerdos => (SELECT jsonb_agg(jsonb_build_object('texto', 'T' || n) ORDER BY n) FROM generate_series(1, 20) n),
           p_con_conyuge_lider => false, p_con_conyuge_dirigido => false)$q$);
SELECT pg_temp.assert_eq('S13.18: only MB and MY take part', $q$SELECT pg_temp.personas_txt(pg_temp.k('k6'))$q$, 'MB/MY');
SELECT pg_temp.assert_eq('S13.1: the 20 acuerdos keep their order', $q$
  SELECT count(*)::text FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k6') AND m.texto = 'T' || m.orden AND m.orden BETWEEN 1 AND 20$q$, '20');
SELECT pg_temp.capture('fixture F1', 'F1', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k6') AND m.orden = 1$q$);

SELECT pg_temp.as_persona(pg_temp.a('L2'));
SELECT pg_temp.capture('S13.5: MX''s Dream Team leader records a 1:1 with an acuerdo', 'k3', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('MX'), p_fecha_hora => now() - interval '3 hours', p_resumen => 'R3',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'De L2', 'responsables', jsonb_build_array(pg_temp.u('L2')))))$q$);

-- ── S13.3 / S13.4 / S13.5 / S13.21 who reads them ───────────────────

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_eq('S13.3/S13.21: MA reads the acuerdos of the 1:1s MA took part in, not MB''s alone', $q$SELECT pg_temp.mis_ac_txt()$q$, 'k1:3,k2:1');
SELECT pg_temp.assert_eq('S13.3/S13.4: mis_acuerdos lists the newest 1:1 first, each in acuerdo order, mi_lado lider for the leader', $q$
  SELECT string_agg(i.k || ':' || m.orden || ':' || m.mi_lado, ',' ORDER BY m.ordinality)
    FROM public.mis_acuerdos() WITH ORDINALITY AS m JOIN t_u13_ids i ON i.id = m.uno_a_uno_id$q$,
  'k2:1:lider,k1:1:lider,k1:2:lider,k1:3:lider');
SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.assert_eq('S13.21: MB reads k1 and k6, never k2 where MB did not take part', $q$SELECT pg_temp.mis_ac_txt()$q$, 'k1:3,k6:20');
SELECT pg_temp.assert_eq('S13.21: MB does not read the 1:1 k2 itself', $q$SELECT count(*)::text FROM public.mis_uno_a_uno() x WHERE x.id IN (pg_temp.k('k2'), pg_temp.k('k8'))$q$, '0');
-- MB's supervision (with a chain that is not empty) is checked in the chain section below.
SELECT pg_temp.as_persona(pg_temp.a('MX'));
SELECT pg_temp.assert_eq('S13.3: the dirigido reads the acuerdos of every 1:1 they took part in', $q$SELECT pg_temp.mis_ac_txt()$q$, 'k1:3,k2:1,k3:1');
SELECT pg_temp.assert_eq('S13.3: mi_lado is dirigido for the dirigido', $q$SELECT string_agg(DISTINCT m.mi_lado, ',') FROM public.mis_acuerdos() m$q$, 'dirigido');
SELECT pg_temp.assert_eq('S13.5: the dirigido reads them apart per leader', $q$SELECT pg_temp.por_lider_txt()$q$, 'L2:1, MA:1, MA+MB:3');
SELECT pg_temp.assert_eq('S13.3/S13.4: the dirigido reads texto, responsables, fecha and vencido', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1'))$q$, 'x|MX|-1|pendiente|true|-|-');
SELECT pg_temp.assert_eq('S13.3: the dirigido reads the acuerdo counts and still no resumen', $q$SELECT pg_temp.mis_uno_txt(pg_temp.k('k1'))$q$, 'realizado|dirigido|-|3|3');
SELECT pg_temp.assert_eq('S13.3/Prev: the dirigido still reads no nota_privada nor celebración', $q$
  SELECT coalesce(x.nota_privada, '-') || '|' || coalesce(x.celebracion, '-') FROM public.mis_uno_a_uno() x WHERE x.id = pg_temp.k('k1')$q$, '-|-');
SELECT pg_temp.as_persona(pg_temp.a('MY'));
SELECT pg_temp.assert_eq('S13.3/S13.5: the dirigido''s spouse reads the 1:1s they took part in, per leader', $q$SELECT pg_temp.por_lider_txt()$q$, 'MA+MB:3, MB:20');
SELECT pg_temp.as_persona(pg_temp.a('L2'));
SELECT pg_temp.assert_eq('S13.15: MX''s current leader who did not take part reads only their own 1:1''s acuerdos', $q$SELECT pg_temp.mis_ac_txt()$q$, 'k3:1');
SELECT pg_temp.assert_eq('S13.15: … and only their own 1:1 in mis_uno_a_uno', $q$SELECT pg_temp.mis_uno_n()$q$, '1');
-- L2's supervision (with a chain that is not empty) is checked in the chain section below.
SELECT pg_temp.assert_eq('S13.15: … and no supervision_lideres row', $q$SELECT count(*)::text FROM public.uno_a_uno_supervision_lideres()$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('EX'));
SELECT pg_temp.assert_eq('S13.3: a stranger reads no acuerdo', $q$SELECT count(*)::text FROM public.mis_acuerdos()$q$, '0');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_eq('S13.3: no session reads no acuerdo', $q$SELECT count(*)::text FROM public.mis_acuerdos()$q$, '0');

-- The chain: DE leads MA and MB.
SELECT pg_temp.as_persona(pg_temp.a('DE'));
SELECT pg_temp.assert_eq('S13.3/Prev: the chain sees the leader side''s 1:1s as before', $q$SELECT pg_temp.sup_txt()$q$, 'k1,k2,k4,k5,k6,k7,k8');
SELECT pg_temp.assert_eq('Prev: supervision shows the same fields for k1', $q$SELECT pg_temp.sup_uno_txt(pg_temp.k('k1'))$q$, 'realizado|MA+MB|MX+MY|R1|C1');
SELECT pg_temp.assert_eq('S13.3: the chain reads the acuerdos in order', $q$SELECT pg_temp.sup_ac_txt(pg_temp.k('k1'))$q$,
  'x|MX|-1|pendiente|true;len300|MA+MY|-|pendiente|false;Tercero||0|pendiente|false');
SELECT pg_temp.assert_eq('S13.3: a 1:1 without acuerdos has an empty list', $q$SELECT pg_temp.sup_ac_txt(pg_temp.k('k4'))$q$, '');
SELECT pg_temp.assert_eq('S13.3: each acuerdo in supervision carries exactly texto, responsables, fecha_limite, estado, vencido', $q$
  SELECT string_agg(k, ',' ORDER BY k COLLATE "C")
    FROM public.uno_a_uno_supervision() s, jsonb_object_keys(s.acuerdos -> 0) k WHERE s.id = pg_temp.k('k1')$q$,
  'estado,fecha_limite,responsables,texto,vencido');
SELECT pg_temp.assert_eq('S13.3: nota_privada appears nowhere in the supervision row', $q$
  SELECT (s::text LIKE '%NOTA-SECRETA%')::text FROM public.uno_a_uno_supervision() s WHERE s.id = pg_temp.k('k1')$q$, 'false');
SELECT pg_temp.assert_eq('S13.3/Prev: supervision_lideres keeps its counts and adds pendientes/vencidos (each 1:1 once)', $q$SELECT pg_temp.lider_txt('MA')$q$,
  'MA+MB:2/5/2:24/1');
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.3: admin reads the acuerdos of any 1:1', $q$SELECT pg_temp.sup_ac_txt(pg_temp.k('k3'))$q$, 'De L2|L2|-|pendiente|false');

-- ── S13.2 / S13.19 who may act ──────────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('MX'));
SELECT pg_temp.assert_raises('S13.2: the dirigido cannot mark an acuerdo', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$, '42501');
SELECT pg_temp.assert_raises('S13.19: the dirigido cannot discard an acuerdo', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'descartado', 'no')$q$, '42501');
SELECT pg_temp.assert_raises('S13.19: the dirigido cannot edit an acuerdo', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A1'), 'otro', NULL, NULL)$q$, '42501');
SELECT pg_temp.as_persona(pg_temp.a('MY'));
SELECT pg_temp.assert_raises('S13.2: the dirigido''s spouse cannot mark an acuerdo', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$, '42501');
SELECT pg_temp.as_persona(pg_temp.a('EX'));
SELECT pg_temp.assert_raises('S13.2: a stranger cannot mark an acuerdo', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$, '42501');
SELECT pg_temp.assert_raises('S13.19: a stranger cannot edit an acuerdo', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A1'), 'otro', NULL, NULL)$q$, '42501');
SELECT pg_temp.assert_raises('S13.19: a stranger cannot discard an acuerdo', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'descartado')$q$, '42501');
SELECT pg_temp.as_persona(pg_temp.a('DE'));
SELECT pg_temp.assert_raises('S13.2: the chain reads but cannot mark', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$, '42501');
SELECT pg_temp.assert_raises('S13.19: the chain reads but cannot edit', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A1'), 'otro', NULL, NULL)$q$, '42501');
SELECT pg_temp.assert_raises('S13.19: the chain sending cumplido with a motivo is refused for not leading first', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido', 'Porque sí')$q$, '42501');
SELECT pg_temp.as_persona(pg_temp.a('L2'));
SELECT pg_temp.assert_raises('S13.15: MX''s current leader who did not take part cannot mark', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$, '42501');
SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.assert_raises('S13.21: the spouse who did not take part cannot mark', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('B1'), 'cumplido')$q$, '42501');
SELECT pg_temp.assert_raises('S13.21: the spouse who did not take part cannot edit', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('B1'), 'otro', NULL, NULL)$q$, '42501');
SELECT pg_temp.assert_raises('S13.21: the spouse who did not take part cannot discard', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('B1'), 'descartado')$q$, '42501');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_raises('S13.2: no session cannot mark', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$, '42501');
SELECT pg_temp.assert_raises('S13.19: no session cannot edit', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A1'), 'otro', NULL, NULL)$q$, '42501');

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_eq('S13.2: the refused calls left A1 as it was', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1'))$q$, 'x|MX|-1|pendiente|true|-|-');
SELECT pg_temp.assert_eq('S13.21: the refused calls left B1 as it was', $q$SELECT pg_temp.ac_txt(pg_temp.k('B1'))$q$, 'Solo con MA|MX|-|pendiente|false|-|-');
SELECT pg_temp.assert_raises('S13.2: an unknown acuerdo', $q$SELECT public.uno_a_uno_acuerdo_estado(gen_random_uuid(), 'cumplido')$q$, 'P0002');
SELECT pg_temp.assert_raises('S13.19: editing an unknown acuerdo', $q$SELECT public.uno_a_uno_acuerdo_editar(gen_random_uuid(), 'a', NULL, NULL)$q$, 'P0002');

-- ── S13.2 / S13.19 transitions (as MA, leader side of k1) ───────────

SELECT pg_temp.assert_raises('S13.19: a motivo when marking cumplido is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido', 'Porque sí')$q$, '22023');
SELECT pg_temp.assert_eq('S13.19: the refused motivo left A1 pendiente without marks', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1')) || '#' || pg_temp.marcas_txt(pg_temp.k('A1'))$q$,
  'x|MX|-1|pendiente|true|-|-#false|false|false');
SELECT pg_temp.assert_ok('S13.2: pendiente → cumplido', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$);
SELECT pg_temp.assert_eq('S13.2/S13.19: cumplido is not vencido', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1'))$q$, 'x|MX|-1|cumplido|false|-|-');
SELECT pg_temp.assert_eq('S13.2: cumplido sets cumplido_en only', $q$SELECT pg_temp.marcas_txt(pg_temp.k('A1'))$q$, 'true|false|false');
SELECT pg_temp.assert_raises('S13.2: cumplido → cumplido is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'cumplido')$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: cumplido → descartado is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'descartado')$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: a motivo when reopening is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'pendiente', 'Otra vez')$q$, '22023');
SELECT pg_temp.assert_eq('S13.2: the refused transitions left A1 cumplido', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1'))$q$, 'x|MX|-1|cumplido|false|-|-');
SELECT pg_temp.assert_ok('S13.2/S13.19: cumplido → pendiente (reopen)', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'pendiente')$q$);
SELECT pg_temp.assert_eq('S13.19: reopened past its fecha it is vencido again', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1'))$q$, 'x|MX|-1|pendiente|true|-|-');
SELECT pg_temp.assert_eq('S13.19: reopening clears cumplido_en', $q$SELECT pg_temp.marcas_txt(pg_temp.k('A1'))$q$, 'false|false|false');
SELECT pg_temp.assert_raises('S13.2: pendiente → pendiente is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'pendiente')$q$, '22023');
SELECT pg_temp.assert_raises('S13.2: an unknown estado is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), 'hecho')$q$, '22023');
SELECT pg_temp.assert_raises('S13.2: a null estado is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A1'), NULL)$q$, '22023');
SELECT pg_temp.assert_eq('S13.2: the refused transitions left A1 pendiente', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1'))$q$, 'x|MX|-1|pendiente|true|-|-');

SELECT pg_temp.assert_ok('S13.19: pendiente → descartado with a motivo', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A3'), 'descartado', '  Ya no aplica  ')$q$);
SELECT pg_temp.assert_eq('S13.19: descartado keeps the trimmed motivo and stops counting as pendiente', $q$
  SELECT pg_temp.ac_txt(pg_temp.k('A3')) || '#' || (SELECT x.acuerdos_pendientes FROM public.mis_uno_a_uno() x WHERE x.id = pg_temp.k('k1'))$q$,
  'Tercero||0|descartado|false|Ya no aplica|-#2');
SELECT pg_temp.assert_eq('S13.19: descartado sets descartado_en only', $q$SELECT pg_temp.marcas_txt(pg_temp.k('A3'))$q$, 'false|true|false');
SELECT pg_temp.as_persona(pg_temp.a('MX'));
SELECT pg_temp.assert_eq('S13.19: the dirigido still reads the descartado acuerdo and its motivo', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'Tercero||0|descartado|false|Ya no aplica|-');
SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_raises('S13.19: descartado → cumplido is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A3'), 'cumplido')$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: descartado → descartado is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A3'), 'descartado', 'otra vez')$q$, '22023');
SELECT pg_temp.assert_eq('S13.19: the refused transitions left A3 descartado with its motivo', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'Tercero||0|descartado|false|Ya no aplica|-');
SELECT pg_temp.assert_ok('S13.19: descartado → pendiente', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A3'), 'pendiente')$q$);
SELECT pg_temp.assert_eq('S13.19: reopening clears the motivo', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'Tercero||0|pendiente|false|-|-');

SELECT pg_temp.assert_raises('S13.19: a motivo of 301 characters is refused', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A2'), 'descartado', repeat('m', 301))$q$, '22023');
SELECT pg_temp.assert_eq('S13.19: the refused discard left A2 pendiente', $q$SELECT pg_temp.ac_txt(pg_temp.k('A2'))$q$, 'len300|MA+MY|-|pendiente|false|-|-');
SELECT pg_temp.assert_ok('S13.19: a motivo of 300 characters is kept', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A2'), 'descartado', repeat('m', 300))$q$);
SELECT pg_temp.assert_eq('S13.19: A2 descartado with its 300-character motivo', $q$SELECT pg_temp.ac_txt(pg_temp.k('A2'))$q$, 'len300|MA+MY|-|descartado|false|len300|-');
SELECT pg_temp.assert_ok('S13.19: A2 back to pendiente', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A2'), 'pendiente')$q$);

SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.assert_ok('S13.2: the spouse who took part on the leader side marks it', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('A2'), 'cumplido')$q$);
SELECT pg_temp.assert_eq('S13.2: A2 cumplido', $q$SELECT pg_temp.ac_txt(pg_temp.k('A2'))$q$, 'len300|MA+MY|-|cumplido|false|-|-');

-- ── S13.19 editar (as MA) ───────────────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_ok('S13.19: editar to 300 characters, no responsable, no fecha', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), repeat('e', 300), NULL, NULL)$q$);
SELECT pg_temp.assert_eq('S13.19: edited and marked editado by MA', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'len300||-|pendiente|false|-|MA');
SELECT pg_temp.assert_eq('S13.19: editar sets editado_en; the reopened A3 has no descartado_en', $q$SELECT pg_temp.marcas_txt(pg_temp.k('A3'))$q$, 'false|false|true');
SELECT pg_temp.assert_ok('S13.19: editar texto, responsables and fecha', $q$
  SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), '  Tercero editado  ', ARRAY[pg_temp.u('MY'), pg_temp.u('MX'), pg_temp.u('MY')], pg_temp.hoy() + 7)$q$);
SELECT pg_temp.assert_eq('S13.19: the new texto, responsables and fecha', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'Tercero editado|MX+MY|7|pendiente|false|-|MA');
SELECT pg_temp.assert_raises('S13.19: editar refuses an infinite fecha_limite', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), 'otro', NULL, 'infinity'::date)$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: editar refuses a minus-infinite fecha_limite', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), 'otro', NULL, '-infinity'::date)$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: editar refuses a fecha_limite before year 1', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), 'otro', NULL, '0044-03-15 BC'::date)$q$, '22023');
SELECT pg_temp.assert_eq('S13.19: the refused dates left A3 as edited', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'Tercero editado|MX+MY|7|pendiente|false|-|MA');
SELECT pg_temp.assert_raises('S13.19: editar refuses 301 characters', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), repeat('e', 301), NULL, NULL)$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: editar refuses a blank texto', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), '   ', NULL, NULL)$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: editar refuses a null texto', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), NULL, NULL, NULL)$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: editar refuses a stranger as responsable', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), 'a', ARRAY[pg_temp.u('EX')], NULL)$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: editar refuses the person''s other leader as responsable', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), 'a', ARRAY[pg_temp.u('L2')], NULL)$q$, '22023');
SELECT pg_temp.assert_raises('S13.19: editar refuses a null responsable', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A3'), 'a', ARRAY[NULL::uuid], NULL)$q$, '22023');
SELECT pg_temp.assert_eq('S13.19: the refused edits left A3 as it was', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'Tercero editado|MX+MY|7|pendiente|false|-|MA');
SELECT pg_temp.assert_ok('S13.19: editar a cumplido acuerdo with a past fecha', $q$
  SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A2'), 'Segundo', ARRAY[pg_temp.u('MA')], pg_temp.hoy() - 3)$q$);
SELECT pg_temp.assert_eq('S13.19: editar keeps the estado; a cumplido acuerdo is never vencido', $q$SELECT pg_temp.ac_txt(pg_temp.k('A2'))$q$, 'Segundo|MA|-3|cumplido|false|-|MA');
SELECT pg_temp.assert_eq('S13.19: an edited cumplido acuerdo has cumplido_en and editado_en', $q$SELECT pg_temp.marcas_txt(pg_temp.k('A2'))$q$, 'true|false|true');
SELECT pg_temp.as_persona(pg_temp.a('MX'));
SELECT pg_temp.assert_eq('S13.19: the dirigido side reads the editado mark and who', $q$SELECT pg_temp.ac_txt(pg_temp.k('A3'))$q$, 'Tercero editado|MX+MY|7|pendiente|false|-|MA');

-- ── S13.15 / S13.21 the chain of a leader who did not take part ──────
-- MY leads equipo E2, a sub-equipo of E, where VZ is voluntario: L2 (head of
-- E) leads MY, MY leads VZ. So the chains of MB (MB leads MY in G1) and of L2
-- hold MY and VZ, and uno_a_uno_supervision returns MY's 1:1 k9 to both. The
-- 1:1s MA led with MX without MB (k2, k8) stay out of both: supervision lists
-- 1:1s whose leader side is in the caller's chain, MA is MB's spouse (never in
-- MB's chain, uno_a_uno_supervisados_de) and is not below L2.

RESET ROLE;
INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 2), 'dps', pg_temp.id('eq', 1), 'ZZ U13 E2', true);
INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
  (pg_temp.id('ro', 3), pg_temp.id('eq', 2), 'ZZ U13 lider E2', 'lider'),
  (pg_temp.id('ro', 4), pg_temp.id('eq', 2), 'ZZ U13 voluntario E2', 'voluntario');
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
  (pg_temp.id('sv', 3), pg_temp.id('us', 4), pg_temp.id('eq', 2), pg_temp.id('ro', 3), 'activo'),
  (pg_temp.id('sv', 4), pg_temp.id('us', 9), pg_temp.id('eq', 2), pg_temp.id('ro', 4), 'activo');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('MY'));
SELECT pg_temp.capture('S13.3: MY records a 1:1 with VZ with an acuerdo', 'k9', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('VZ'), p_fecha_hora => now() - interval '30 minutes', p_resumen => 'R9',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'De MY')))$q$);
SELECT pg_temp.assert_eq('S13.3: only MY and VZ take part in k9', $q$SELECT pg_temp.personas_txt(pg_temp.k('k9'))$q$, 'MY/VZ');
SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.assert_eq('S13.21/por área: MB''s supervision holds neither k2 nor k8 (led by MB''s spouse without MB) nor k9 (MB leads MY in Grupos de Vida, MY leads VZ in Dream Team)', $q$SELECT pg_temp.sup_txt()$q$, '');
SELECT pg_temp.assert_eq('S13.3/por área: MB''s chain does not read k9 nor its acuerdos', $q$SELECT coalesce(pg_temp.sup_ac_txt(pg_temp.k('k9')), 'NONE')$q$, 'NONE');
SELECT pg_temp.as_persona(pg_temp.a('L2'));
SELECT pg_temp.assert_eq('S13.15: MX''s current leader finds in supervision only the 1:1 of L2''s chain (k9), not k1 nor k2 with MX', $q$SELECT pg_temp.sup_txt()$q$, 'k9');

-- ── S13.15 the structure changes: MX leaves G1 ──────────────────────

RESET ROLE;
UPDATE public.grupo_miembros SET fecha_salida = now()
 WHERE grupo_id = pg_temp.id('gr', 1) AND usuario_id = pg_temp.u('MX');
SELECT pg_temp.assert_eq('S13.15: MA no longer leads MX', format($q$
  SELECT coalesce(string_agg(l.label, '+' ORDER BY l.label COLLATE "C"), '')
    FROM public.uno_a_uno_dirigidos_de(%L) d JOIN t_u13_labels l ON l.id = d.usuario_id$q$, pg_temp.u('MA')), 'MY');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_eq('S13.15: MA still reads the acuerdos of the 1:1s with MX', $q$SELECT pg_temp.mis_ac_txt()$q$, 'k1:3,k2:1');
SELECT pg_temp.assert_ok('S13.15: MA still marks them', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('B1'), 'cumplido')$q$);
SELECT pg_temp.assert_eq('S13.15: B1 cumplido', $q$SELECT pg_temp.ac_txt(pg_temp.k('B1'))$q$, 'Solo con MA|MX|-|cumplido|false|-|-');
SELECT pg_temp.assert_ok('S13.15/S13.19: MA still edits them (1 character)', $q$SELECT public.uno_a_uno_acuerdo_editar(pg_temp.k('A1'), 'q', ARRAY[pg_temp.u('MX')], pg_temp.hoy() - 1)$q$);
SELECT pg_temp.assert_eq('S13.15: A1 edited', $q$SELECT pg_temp.ac_txt(pg_temp.k('A1'))$q$, 'q|MX|-1|pendiente|true|-|MA');
SELECT pg_temp.as_persona(pg_temp.a('MX'));
SELECT pg_temp.assert_eq('S13.15: MX still reads them', $q$SELECT pg_temp.mis_ac_txt()$q$, 'k1:3,k2:1,k3:1');
SELECT pg_temp.as_persona(pg_temp.a('DE'));
SELECT pg_temp.assert_eq('S13.15: the chain of whoever held the 1:1 still reads them', $q$SELECT pg_temp.sup_ac_txt(pg_temp.k('k2'))$q$, 'Solo con MA|MX|-|cumplido|false');
SELECT pg_temp.assert_eq('S13.15: supervision_lideres counts pendientes and vencidos of the 1:1s the row held', $q$SELECT pg_temp.lider_txt('MA')$q$,
  'MA+MB:1/5/2:22/1');
SELECT pg_temp.as_persona(pg_temp.a('L2'));
SELECT pg_temp.assert_eq('S13.15: MX''s current leader still reads none of them', $q$SELECT pg_temp.mis_ac_txt() || '#' || pg_temp.sup_txt()$q$, 'k3:1#k9');

-- ── S13.2 reopening records who and when; S13.19 discard without motivo ──

SELECT pg_temp.as_persona(pg_temp.a('MA'));
SELECT pg_temp.assert_ok('S13.2: cumplido → pendiente with a blank motivo (a blank motivo is none)', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('B1'), 'pendiente', '   ')$q$);
SELECT pg_temp.assert_eq('S13.2: B1 reopened, without cumplido_en', $q$SELECT pg_temp.ac_txt(pg_temp.k('B1')) || '#' || pg_temp.marcas_txt(pg_temp.k('B1'))$q$,
  'Solo con MA|MX|-|pendiente|false|-|-#false|false|false');
SELECT pg_temp.assert_ok('S13.2: a reopened acuerdo is marked cumplido again', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('B1'), 'cumplido')$q$);
SELECT pg_temp.assert_eq('S13.2: B1 cumplido again, with cumplido_en', $q$SELECT pg_temp.ac_txt(pg_temp.k('B1')) || '#' || pg_temp.marcas_txt(pg_temp.k('B1'))$q$,
  'Solo con MA|MX|-|cumplido|false|-|-#true|false|false');

SELECT pg_temp.as_persona(pg_temp.a('MB'));
SELECT pg_temp.capture('fixture F2', 'F2', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k6') AND m.orden = 2$q$);
SELECT pg_temp.capture('fixture F3', 'F3', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.uno_a_uno_id = pg_temp.k('k6') AND m.orden = 3$q$);
SELECT pg_temp.assert_ok('S13.19: discard without motivo', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('F2'), 'descartado')$q$);
SELECT pg_temp.assert_ok('S13.19: discard with a blank motivo', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('F3'), 'descartado', '   ')$q$);
SELECT pg_temp.assert_eq('S13.19: both descartado, with descartado_en and no motivo', $q$
  SELECT pg_temp.ac_txt(pg_temp.k('F2')) || '#' || pg_temp.marcas_txt(pg_temp.k('F2')) || ';'
         || pg_temp.ac_txt(pg_temp.k('F3')) || '#' || pg_temp.marcas_txt(pg_temp.k('F3'))$q$,
  'T2||-|descartado|false|-|-#false|true|false;T3||-|descartado|false|-|-#false|true|false');

SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_raises('P: authenticated cannot call uno_a_uno_acuerdos_crear', $q$
  SELECT public.uno_a_uno_acuerdos_crear(pg_temp.k('k1'), pg_temp.u('ADM'), '[]'::jsonb)$q$, '42501');
SELECT pg_temp.assert_raises('Prev: authenticated still cannot call uno_a_uno_crear (old 7-argument call)', format($q$
  SELECT public.uno_a_uno_crear(%L, %L, 'agendado', now() + interval '1 day', NULL, NULL, NULL)$q$, pg_temp.u('MA'), pg_temp.u('MY')), '42501');

RESET ROLE;

-- ── who and when (as postgres) ──────────────────────────────────────

SELECT pg_temp.assert_eq('S13.2: who met A2 and B1, and when', $q$
  SELECT string_agg(i.k || ':' || l.label || ':' || (a.cumplido_en IS NOT NULL)::text, ',' ORDER BY i.k)
    FROM public.uno_a_uno_acuerdos a JOIN t_u13_ids i ON i.id = a.id JOIN t_u13_labels l ON l.id = a.cumplido_por$q$,
  'A2:MB:true,B1:MA:true');
SELECT pg_temp.assert_eq('S13.19: reopened acuerdos keep no cumplido or descartado trace', $q$
  SELECT string_agg(i.k || ':' || (a.cumplido_en IS NULL AND a.cumplido_por IS NULL AND a.descartado_en IS NULL
                                   AND a.descartado_por IS NULL AND a.motivo_descarte IS NULL)::text, ',' ORDER BY i.k)
    FROM public.uno_a_uno_acuerdos a JOIN t_u13_ids i ON i.id = a.id WHERE i.k IN ('A1', 'A3')$q$,
  'A1:true,A3:true');
SELECT pg_temp.assert_eq('S13.2: who reopened, and when; kept when marked cumplido again (A2, B1); empty when never reopened (F1, F2)', $q$
  SELECT string_agg(i.k || ':' || coalesce(l.label, '-') || ':' || (a.reabierto_en IS NOT NULL)::text, ',' ORDER BY i.k)
    FROM public.uno_a_uno_acuerdos a JOIN t_u13_ids i ON i.id = a.id LEFT JOIN t_u13_labels l ON l.id = a.reabierto_por
   WHERE i.k IN ('A1', 'A2', 'A3', 'B1', 'F1', 'F2')$q$,
  'A1:MA:true,A2:MA:true,A3:MA:true,B1:MA:true,F1:-:false,F2:-:false');
SELECT pg_temp.assert_eq('S13.19: who edited, and when', $q$
  SELECT string_agg(i.k || ':' || coalesce(l.label, '-') || ':' || (a.editado_en IS NOT NULL)::text, ',' ORDER BY i.k)
    FROM public.uno_a_uno_acuerdos a JOIN t_u13_ids i ON i.id = a.id LEFT JOIN t_u13_labels l ON l.id = a.editado_por
   WHERE i.k IN ('A1', 'A2', 'A3', 'B1', 'F1')$q$,
  'A1:MA:true,A2:MA:true,A3:MA:true,B1:-:false,F1:-:false');
SELECT pg_temp.assert_eq('S13.1: responsables once each, in the order given', $q$
  SELECT string_agg(l.label, ',' ORDER BY r.n)
    FROM public.uno_a_uno_acuerdos a, unnest(a.responsables) WITH ORDINALITY AS r(id, n), t_u13_labels l
   WHERE a.id = pg_temp.k('A3') AND l.id = r.id$q$, 'MY,MX');
SELECT pg_temp.assert_eq('S13.1: creado_por is whoever recorded the 1:1', $q$
  SELECT string_agg(i.k || ':' || l.label || ':' || x.n, ',' ORDER BY i.k)
    FROM (SELECT a.uno_a_uno_id, a.creado_por, count(*) AS n FROM public.uno_a_uno_acuerdos a GROUP BY 1, 2) x
    JOIN t_u13_ids i ON i.id = x.uno_a_uno_id JOIN t_u13_labels l ON l.id = x.creado_por$q$,
  'k1:MA:3,k2:MA:1,k3:L2:1,k6:MB:20,k9:MY:1');
SELECT pg_temp.assert_eq('S13.1: the refused calls stored nothing (9 fixture 1:1s, 26 acuerdos)', $q$
  SELECT (SELECT count(*) FROM public.uno_a_uno o WHERE o.creado_por IN (SELECT id FROM t_u13_labels)) || '/' ||
         (SELECT count(*) FROM public.uno_a_uno_acuerdos a JOIN public.uno_a_uno o ON o.id = a.uno_a_uno_id
           WHERE o.creado_por IN (SELECT id FROM t_u13_labels))$q$, '9/26');

SELECT count(*) AS failing_cases, coalesce(string_agg(case_name, E'\n'), 'all cases ok') AS detail
  FROM t_u13_failures;

ROLLBACK;
