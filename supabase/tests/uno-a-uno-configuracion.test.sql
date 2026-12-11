-- T13b (odd/tasks/uno-a-uno.md) — expected frequency of the 1:1 and the
-- pastor's direct line (migration 20261201110000_uno_a_uno_configuracion.sql).
--
-- Covers:
--   S13.16 uno_a_uno_config_leer (any session; null without one) gives the
--          general days (30 with no row) and every active root equipo with its
--          own days or null; uno_a_uno_config_guardar is admin only (pastor,
--          director, member and no session get 42501 and nothing changes),
--          takes 7 and 365 and refuses 6, 366 and null for everybody and per
--          dirección, replaces the values of the active direcciones (null or
--          absent = removed) and keeps the stored value of an inactive one
--          (R3-004), and refuses a bad list (unknown, sub-equipo, inactive,
--          not a uuid, twice, days that are not a whole number, an item that
--          is not an object, an object, JSON null, SQL null) without writing
--          anything. uno_a_uno_dias_esperados_de / mis_dias_esperados give the
--          smallest of the person's direcciones, a dirección without its own
--          value counting as the general one, or the general one.
--          uno_a_uno_supervision_lideres adds dias_esperados and atrasado:
--          true one second past the limit, false exactly at it, true for
--          "never", and it follows a change of the configuration.
--   S13.20 the pastor's default line: the directors (nivel director, active
--          servicio) of each active root equipo of Dream Team and the
--          directores generales of Grupos de Vida who share a campus with the
--          pastor; never the pastor, the spouse, someone of another campus, the
--          director of a sub-equipo, a coordinador, a director whose servicio
--          is not activo nor the director of an inactive root. A pastor with no
--          campus has no default line and keeps what he leads by his other
--          roles. The admin adds someone of another campus (admin additions
--          are not filtered by campus). The admin lists the
--          pastors, reads one line with its origin, removes one person and adds
--          another, an adjustment equal to the default rule is not kept, and
--          null resets; only the admin may (42501), a non-pastor, the pastor,
--          the spouse and an unknown person are refused (22023 / P0002) and
--          nothing changes. A person loses the line with the pastor role.
--   S13.17 the pastor schedules a 1:1 with someone of the line and not with
--          someone outside it (42501, nothing stored); a pastor who also
--          directs an equipo keeps those dirigidos.
--   R      uno_a_uno_relaciones gives exactly uno_a_uno_dirigidos_de for the
--          fixture users, the pastor included, with the default line and with
--          the adjustments.
--   B      (decision 2026-12-01) the supervision chain never follows the
--          pastor line: LX, who leads PAS, and LY, who leads PA2, get neither
--          the line nor the 1:1s and acuerdos of those directors through
--          uno_a_uno_supervisados_de, uno_a_uno_supervision,
--          uno_a_uno_supervision_lideres or uno_a_uno_acceso; LX still sees
--          PAS's own 1:1s and what PAS leads as a director; PAS's own chain is
--          his D3 chain. mis_dirigidos, agendar and registrar_sin_agenda still
--          work for the pastor. The chain, supervision and leader-row cases of
--          LX, LY and PAS and LY's supervisa fail if a 'Pastor' row were
--          followed.
--   S13.24 uno_a_uno_crear stores por_linea_pastor: true for the pastor's
--          1:1s with people he leads only through his line (p1, p2, p4, p5),
--          false for one with someone he leads through D3 (p3), for one with
--          someone who was in his line and under him through D3 at that
--          moment (p6) and for every 1:1 created by a non-pastor (k1-k3, f1).
--          LX, who leads PAS, never reads p1, p2, p4, p5 nor their acuerdos,
--          and PAS's row for LX never counts them: after the admin removed
--          MEM (p4) and DR1 (p1) from the line, after DG also comes under PAS
--          through D3 (p2) and after PAS loses the pastor role; p6 stays
--          visible after DG is only in the line. Each of those would fail if
--          the rule were evaluated with today's structure. Admin and another
--          pastor read and count everything. reprogramar, registrar and
--          cancelar keep the stored value.
--   S12    a row that leads through the pastor line has rango 0 and rol
--          'Pastor' (also PAS, who directs D3), before every other rango.
--   Prev   dirigidos_de of a director, the pastor's spouse and a director
--          general stay as before; supervision_lideres keeps its columns,
--          p_dias window and its 22023 for p_dias 0 and 367.
--   P      catalog: one definition per function, privileges, security
--          definer with search_path, tables closed with RLS and checks, the
--          column uno_a_uno.por_linea_pastor (boolean, not null, false).
--
-- Same harness as uno-a-uno-acuerdos.test.sql. Run against STAGING inside
-- BEGIN…ROLLBACK; the last statement is a SELECT of the failing cases (0 = all
-- ok). Before the migration every case fails (RED) instead of aborting.
--
-- Identities (usuario n = auth n, apellido = label). Campus C1 and C2 are new,
-- so no real person shares a campus with the fixtures:
--   1 PAS  pastor, campus C1, director of root equipo D3, married to PSA
--   2 PSA  director of D1, campus C1 (the pastor's spouse, not a pastor)
--   3 DR1  director of D1, campus C1
--   4 DR2  director of D2, campus C1
--   5 DG   director general of segmento S1 (alcance segmento), campus C1
--   6 DE   director de etapa of S1, campus C1
--   7 CO   coordinador of D3, campus C1
--   8 FX   director of D1, campus C2
--   9 ADM  admin
--  10 MEM  no role, campus C1
--  11 MX1  lider in D1 and in D2
--  12 MX2  lider in D1 and in D3
--  13 SUB  director of D1A (a sub-equipo of D1), campus C1
--  14 LX   Líder of the GDV group G1 where PAS is Miembro and director of DL
--           where PAS is lider (LX leads PAS in both áreas: since
--           20261208390000 a GDV link alone opens no Dream Team chain)
--  15 LY   Líder of the GDV group G2 where PA2 is Miembro (LY leads PA2)
--  16 PA2  pastor, campus C2: his line is FX only; no other role
--  17 DI1  director of D1 with a servicio en_pausa, campus C1
--  18 DI2  director of D4 (inactive root), campus C1
--  19 PA3  pastor with no campus, Líder of the GDV group G3 where LY is Miembro
-- Equipos: D1, D2, D3 active roots; D1A child of D1; D4 inactive root; DL
-- active root of LX (not in t_u13b_eq: the configuration cases ignore it).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_u13b_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_u13b_labels (id uuid PRIMARY KEY, label text NOT NULL, auth_id uuid NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE t_u13b_eq (id uuid PRIMARY KEY, label text NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE t_u13b_ids (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
GRANT INSERT, SELECT ON t_u13b_failures TO authenticated, anon;
GRANT SELECT ON t_u13b_labels TO authenticated, anon;
GRANT SELECT ON t_u13b_eq TO authenticated, anon;
GRANT INSERT, SELECT ON t_u13b_ids TO authenticated, anon;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_u13b_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
    INSERT INTO t_u13b_ids (k, id) VALUES (p_key, v_id);
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'expected an id, got error ' || SQLSTATE || ' ' || SQLERRM);
END;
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
  SELECT format('d3d13b00-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN '8001' WHEN 'us' THEN '8002' WHEN 'sg' THEN '8003'
                       WHEN 'sl' THEN '8004' WHEN 'eq' THEN '8007' WHEN 'ro' THEN '8008'
                       WHEN 'sv' THEN '8009' WHEN 'xx' THEN '800a' WHEN 'ca' THEN '800b'
                       WHEN 'gr' THEN '8005' WHEN 'te' THEN '8006' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.a(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT auth_id FROM t_u13b_labels WHERE label = p_label;
$$;

CREATE OR REPLACE FUNCTION pg_temp.u(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13b_labels WHERE label = p_label;
$$;

CREATE OR REPLACE FUNCTION pg_temp.e(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13b_eq WHERE label = p_label;
$$;

-- `general;D1=n|-,…` of uno_a_uno_config_leer() for the fixture direcciones
-- it lists; NULL when it returns NULL.
CREATE OR REPLACE FUNCTION pg_temp.cfg_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v jsonb;
  r text;
BEGIN
  v := public.uno_a_uno_config_leer();
  IF v IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT coalesce(string_agg(q.label || '=' || coalesce(x.value ->> 'dias', '-'), ',' ORDER BY q.label COLLATE "C"), '')
    INTO r
    FROM jsonb_array_elements(v -> 'direcciones') x
    JOIN t_u13b_eq q ON q.id::text = x.value ->> 'direccion_id';
  RETURN (v ->> 'dias') || ';' || r;
END;
$$;

-- `LABEL:origen:incluido:contexto; …` of one pastor's line, as the admin reads it.
CREATE OR REPLACE FUNCTION pg_temp.linea_txt(p_pastor text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(coalesce(l.label, '?') || ':' || x.origen || ':' || x.incluido || ':' || coalesce(x.contexto, '-'),
                             '; ' ORDER BY coalesce(l.label, '?') COLLATE "C"), '')
    INTO v
    FROM public.uno_a_uno_linea_pastor_leer(pg_temp.u(p_pastor)) x
    LEFT JOIN t_u13b_labels l ON l.id = x.persona_id;
  RETURN v;
END;
$$;

-- `dias_esperados:atrasado:realizados` of the supervision_lideres row holding p_label.
CREATE OR REPLACE FUNCTION pg_temp.sl_txt(p_label text, p_dias int DEFAULT 30) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT x.dias_esperados || ':' || x.atrasado || ':' || x.realizados
    INTO v
    FROM public.uno_a_uno_supervision_lideres(p_dias) x
   WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u(p_label)));
  RETURN v;
END;
$$;

-- `contextos:dirigidos` of the supervision_lideres row holding p_label.
CREATE OR REPLACE FUNCTION pg_temp.sl_ctx(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT array_to_string(x.contextos, '|') || ':' || x.dirigidos
    INTO v
    FROM public.uno_a_uno_supervision_lideres() x
   WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u(p_label)));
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

-- As postgres: `LABEL[contexto|…], …` of uno_a_uno_dirigidos_de(p_label), '?' for a non-fixture person.
CREATE OR REPLACE FUNCTION pg_temp.dir_txt(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(coalesce(l.label, '?') || '[' || array_to_string(d.contextos, '|') || ']', ', '
                             ORDER BY coalesce(l.label, '?') COLLATE "C"), '')
    INTO v
    FROM public.uno_a_uno_dirigidos_de(pg_temp.u(p_label)) d
    LEFT JOIN t_u13b_labels l ON l.id = d.usuario_id;
  RETURN v;
END;
$$;

-- As postgres: how many fixture users get from uno_a_uno_relaciones something
-- other than what uno_a_uno_dirigidos_de gives them (the T7 R test, on the fixtures).
CREATE OR REPLACE FUNCTION pg_temp.rel_distintos() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  WITH rel AS MATERIALIZED (SELECT * FROM public.uno_a_uno_relaciones())
  SELECT count(*)::text
    INTO v
    FROM t_u13b_labels u
   WHERE (SELECT coalesce(string_agg(d.usuario_id::text || '[' || array_to_string(d.contextos, '|') || ']', ',' ORDER BY d.usuario_id), '')
            FROM public.uno_a_uno_dirigidos_de(u.id) d)
         IS DISTINCT FROM
         (SELECT coalesce(string_agg(x.d::text || '[' || x.c || ']', ',' ORDER BY x.d), '')
            FROM (SELECT r.dirigido_id AS d, array_to_string(array_agg(DISTINCT r.contexto ORDER BY r.contexto), '|') AS c
                    FROM rel r
                   WHERE r.lider_id = u.id
                   GROUP BY r.dirigido_id) x);
  RETURN v;
END;
$$;

-- As postgres: `LABEL=incluido, …` of the stored adjustments of the fixture pastors.
CREATE OR REPLACE FUNCTION pg_temp.ajustes_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(coalesce(l.label, '?') || '=' || a.incluido, ', ' ORDER BY coalesce(l.label, '?') COLLATE "C"), '')
    INTO v
    FROM public.uno_a_uno_linea_pastor a
    LEFT JOIN t_u13b_labels l ON l.id = a.persona_id
   WHERE a.pastor_id IN (SELECT id FROM t_u13b_labels);
  RETURN v;
END;
$$;

-- As postgres: the stored configuration, `general|D1=n,…` ('-' with no row).
CREATE OR REPLACE FUNCTION pg_temp.cfg_filas() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce((SELECT c.dias_esperados::text FROM public.uno_a_uno_config c), '-') || '|' ||
         coalesce((SELECT string_agg(coalesce(q.label, '?') || '=' || cd.dias_esperados, ',' ORDER BY coalesce(q.label, '?') COLLATE "C")
                     FROM public.uno_a_uno_config_direccion cd LEFT JOIN t_u13b_eq q ON q.id = cd.direccion_id), '')
    INTO v;
  RETURN v;
END;
$$;

-- As postgres: `LABEL=n,…` of uno_a_uno_dias_esperados_de for the given labels.
CREATE OR REPLACE FUNCTION pg_temp.dias_txt(p_labels text[]) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT string_agg(t.l || '=' || coalesce(public.uno_a_uno_dias_esperados_de(pg_temp.u(t.l))::text, 'null'), ',' ORDER BY t.l COLLATE "C")
    INTO v
    FROM unnest(p_labels) AS t(l);
  RETURN v;
END;
$$;

-- `key:acuerdos` of the fixture 1:1s the session reads from uno_a_uno_supervision().
CREATE OR REPLACE FUNCTION pg_temp.sup_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(i.k || ':' || jsonb_array_length(s.acuerdos), ',' ORDER BY i.k COLLATE "C"), '')
    INTO v
    FROM public.uno_a_uno_supervision() s
    JOIN t_u13b_ids i ON i.id = s.id;
  RETURN v;
END;
$$;

-- `LABEL:contextos:dirigidos:rol; …` of every row the session reads from
-- uno_a_uno_supervision_lideres(), '?' for a non-fixture person.
CREATE OR REPLACE FUNCTION pg_temp.lideres_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(coalesce(l.label, '?') || ':' || array_to_string(x.contextos, '|') || ':' || x.dirigidos || ':' || x.rol,
                             '; ' ORDER BY coalesce(l.label, '?') COLLATE "C"), '')
    INTO v
    FROM public.uno_a_uno_supervision_lideres() x
    LEFT JOIN t_u13b_labels l ON l.id = x.usuario_id;
  RETURN v;
END;
$$;

-- `realizados/agendados/acuerdos_pendientes/acuerdos_vencidos/último (Y|-)/atrasado`
-- of the supervision_lideres row holding p_label, as the session reads it.
CREATE OR REPLACE FUNCTION pg_temp.fila_txt(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT x.realizados || '/' || x.agendados || '/' || x.acuerdos_pendientes || '/' || x.acuerdos_vencidos || '/'
         || CASE WHEN x.ultimo_realizado IS NULL THEN '-' ELSE 'Y' END || '/' || x.atrasado
    INTO v
    FROM public.uno_a_uno_supervision_lideres() x
   WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u(p_label)));
  RETURN v;
END;
$$;

-- As postgres: `key=por_linea_pastor,…` of the fixture 1:1s.
CREATE OR REPLACE FUNCTION pg_temp.origen_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(i.k || '=' || o.por_linea_pastor, ',' ORDER BY i.k COLLATE "C"), '')
    INTO v
    FROM t_u13b_ids i
    JOIN public.uno_a_uno o ON o.id = i.id;
  RETURN v;
END;
$$;

-- `lidera/supervisa/participa` of uno_a_uno_acceso() as t/f.
CREATE OR REPLACE FUNCTION pg_temp.acceso_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
  v := public.uno_a_uno_acceso();
  RETURN left(v ->> 'lidera', 1) || '/' || left(v ->> 'supervisa', 1) || '/' || left(v ->> 'participa', 1);
END;
$$;

-- `LABEL[contexto|…], …` of mis_dirigidos() for the session.
CREATE OR REPLACE FUNCTION pg_temp.mis_dir_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(coalesce(l.label, '?') || '[' || array_to_string(d.contextos, '|') || ']', ', '
                             ORDER BY coalesce(l.label, '?') COLLATE "C"), '')
    INTO v
    FROM public.mis_dirigidos() d
    LEFT JOIN t_u13b_labels l ON l.id = d.usuario_id;
  RETURN v;
END;
$$;

-- As postgres: `LABEL,…` of uno_a_uno_supervisados_de(p_label), '?' for a non-fixture person.
CREATE OR REPLACE FUNCTION pg_temp.cadena_txt(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(coalesce(l.label, '?'), ',' ORDER BY coalesce(l.label, '?') COLLATE "C"), '')
    INTO v
    FROM public.uno_a_uno_supervisados_de(pg_temp.u(p_label)) s
    LEFT JOIN t_u13b_labels l ON l.id = s.usuario_id;
  RETURN v;
END;
$$;

-- Since 20261003110000 new postgres functions carry no PUBLIC EXECUTE, and these helpers run under SET LOCAL ROLE.
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO PUBLIC;

-- Fixtures (as postgres, before any role switch) ----------------------------

INSERT INTO t_u13b_labels (id, label, auth_id)
SELECT pg_temp.id('us', n::int), l, pg_temp.id('au', n::int)
  FROM unnest(ARRAY['PAS', 'PSA', 'DR1', 'DR2', 'DG', 'DE', 'CO', 'FX', 'ADM', 'MEM', 'MX1', 'MX2', 'SUB',
                    'LX', 'LY', 'PA2', 'DI1', 'DI2', 'PA3'])
       WITH ORDINALITY AS t(l, n);

INSERT INTO t_u13b_eq (id, label)
SELECT pg_temp.id('eq', n::int), l
  FROM unnest(ARRAY['D1', 'D2', 'D3', 'D1A', 'D4']) WITH ORDINALITY AS t(l, n);

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'u13b-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 19) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT l.id, pg_temp.id('au', n), 'ZZ T13b', l.label, 'u13b-' || n || '@example.test', 'Casado', 'Otro'
  FROM generate_series(1, 19) AS n
  JOIN t_u13b_labels l ON l.id = pg_temp.id('us', n);

INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion) VALUES
  (pg_temp.u('PAS'), pg_temp.u('PSA'), 'conyuge');

INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ T13b C1', 'ZZT13B1'),
  (pg_temp.id('ca', 2), 'ZZ T13b C2', 'ZZT13B2');

INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.u(l), pg_temp.id('ca', 1), true
  FROM unnest(ARRAY['PAS', 'PSA', 'DR1', 'DR2', 'DG', 'DE', 'CO', 'MEM', 'SUB']) AS t(l);
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal) VALUES
  (pg_temp.u('FX'), pg_temp.id('ca', 2), true),
  (pg_temp.u('PA2'), pg_temp.id('ca', 2), true),
  (pg_temp.u('DI1'), pg_temp.id('ca', 1), true),
  (pg_temp.u('DI2'), pg_temp.id('ca', 1), true);

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ T13b S1');

-- LX leads PAS and LY leads PA2 in two current GDV groups.
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ T13b activa', '2026-01-01', '2027-12-31', true, 'activa');

INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gr', 1), 'ZZ T13b G1', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false),
  (pg_temp.id('gr', 2), 'ZZ T13b G2', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false),
  (pg_temp.id('gr', 3), 'ZZ T13b G3', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false);

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.u('LX'),  'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.u('PAS'), 'Miembro', NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.u('LY'),  'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.u('PA2'), 'Miembro', NULL, 'activo'),
  (pg_temp.id('gr', 3), pg_temp.u('PA3'), 'Líder',   NULL, 'activo'),
  (pg_temp.id('gr', 3), pg_temp.u('LY'),  'Miembro', NULL, 'activo');

INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.u('DE'), 'director_etapa');

INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.u('DG'), pg_temp.id('sg', 1), 'segmento');

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'dps', NULL,                 'ZZ T13b D1',  true),
  (pg_temp.id('eq', 2), 'dps', NULL,                 'ZZ T13b D2',  true),
  (pg_temp.id('eq', 3), 'dps', NULL,                 'ZZ T13b D3',  true),
  (pg_temp.id('eq', 4), 'dps', pg_temp.id('eq', 1),  'ZZ T13b D1A', true),
  (pg_temp.id('eq', 5), 'dps', NULL,                 'ZZ T13b D4',  false);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 1), 'ZZ T13b director D1', 'director'),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 2), 'ZZ T13b director D2', 'director'),
  (pg_temp.id('ro', 3), pg_temp.id('eq', 3), 'ZZ T13b director D3', 'director'),
  (pg_temp.id('ro', 4), pg_temp.id('eq', 4), 'ZZ T13b director D1A', 'director'),
  (pg_temp.id('ro', 5), pg_temp.id('eq', 1), 'ZZ T13b lider D1', 'lider'),
  (pg_temp.id('ro', 6), pg_temp.id('eq', 2), 'ZZ T13b lider D2', 'lider'),
  (pg_temp.id('ro', 7), pg_temp.id('eq', 3), 'ZZ T13b lider D3', 'lider'),
  (pg_temp.id('ro', 8), pg_temp.id('eq', 3), 'ZZ T13b coordinador D3', 'coordinador'),
  (pg_temp.id('ro', 9), pg_temp.id('eq', 5), 'ZZ T13b director D4', 'director');

INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
  (pg_temp.id('sv', 1),  pg_temp.u('PSA'), pg_temp.id('eq', 1), pg_temp.id('ro', 1), 'activo'),
  (pg_temp.id('sv', 2),  pg_temp.u('DR1'), pg_temp.id('eq', 1), pg_temp.id('ro', 1), 'activo'),
  (pg_temp.id('sv', 3),  pg_temp.u('FX'),  pg_temp.id('eq', 1), pg_temp.id('ro', 1), 'activo'),
  (pg_temp.id('sv', 4),  pg_temp.u('DR2'), pg_temp.id('eq', 2), pg_temp.id('ro', 2), 'activo'),
  (pg_temp.id('sv', 5),  pg_temp.u('PAS'), pg_temp.id('eq', 3), pg_temp.id('ro', 3), 'activo'),
  (pg_temp.id('sv', 6),  pg_temp.u('SUB'), pg_temp.id('eq', 4), pg_temp.id('ro', 4), 'activo'),
  (pg_temp.id('sv', 7),  pg_temp.u('MX1'), pg_temp.id('eq', 1), pg_temp.id('ro', 5), 'activo'),
  (pg_temp.id('sv', 8),  pg_temp.u('MX1'), pg_temp.id('eq', 2), pg_temp.id('ro', 6), 'activo'),
  (pg_temp.id('sv', 9),  pg_temp.u('MX2'), pg_temp.id('eq', 1), pg_temp.id('ro', 5), 'activo'),
  (pg_temp.id('sv', 10), pg_temp.u('MX2'), pg_temp.id('eq', 3), pg_temp.id('ro', 7), 'activo'),
  (pg_temp.id('sv', 11), pg_temp.u('CO'),  pg_temp.id('eq', 3), pg_temp.id('ro', 8), 'activo'),
  (pg_temp.id('sv', 12), pg_temp.u('DI1'), pg_temp.id('eq', 1), pg_temp.id('ro', 1), 'en_pausa'),
  (pg_temp.id('sv', 13), pg_temp.u('DI2'), pg_temp.id('eq', 5), pg_temp.id('ro', 9), 'activo');

-- LX leads PAS in Dream Team too (DL), so the B and S13.24 cases read PAS's
-- D3 chain through the same área (odd/tasks/uno-a-uno-por-area.md, S2).
INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 6), 'dps', NULL, 'ZZ T13b DL', true);
INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
  (pg_temp.id('ro', 10), pg_temp.id('eq', 6), 'ZZ T13b director DL', 'director'),
  (pg_temp.id('ro', 11), pg_temp.id('eq', 6), 'ZZ T13b lider DL', 'lider');
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
  (pg_temp.id('sv', 15), pg_temp.u('LX'),  pg_temp.id('eq', 6), pg_temp.id('ro', 10), 'activo'),
  (pg_temp.id('sv', 16), pg_temp.u('PAS'), pg_temp.id('eq', 6), pg_temp.id('ro', 11), 'activo');

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.u('ADM'), id FROM public.roles_sistema WHERE nombre_interno = 'admin'
ON CONFLICT DO NOTHING;
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.u(t.l), rs.id FROM unnest(ARRAY['PAS', 'PA2', 'PA3']) AS t(l), public.roles_sistema rs WHERE rs.nombre_interno = 'pastor'
ON CONFLICT DO NOTHING;

-- Start from no configuration (undone by the ROLLBACK).
SELECT pg_temp.assert_ok('fixture: no value per dirección', $q$DELETE FROM public.uno_a_uno_config_direccion WHERE direccion_id IS NOT NULL$q$);
SELECT pg_temp.assert_ok('fixture: no general value', $q$DELETE FROM public.uno_a_uno_config WHERE id$q$);

-- ── P. catalog (as postgres) ────────────────────────────────────────

SELECT pg_temp.assert_eq('P: signature, privileges (anon/authenticated/service_role), definer and search_path of each new or changed function, one definition each', $q$
  SELECT string_agg(p.proname || '(' || oidvectortypes(p.proargtypes) || '):' ||
           has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/' ||
           has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/' ||
           has_function_privilege('service_role', p.oid, 'EXECUTE')::text || '/' ||
           p.prosecdef::text || '/' ||
           coalesce(array_to_string(p.proconfig, ';'), '-'), ',' ORDER BY p.proname::text COLLATE "C")
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('uno_a_uno_dias_esperados_en', 'uno_a_uno_dias_esperados_de', 'mis_dias_esperados',
                       'uno_a_uno_config_leer', 'uno_a_uno_config_guardar', 'uno_a_uno_lineas_pastor',
                       'uno_a_uno_dirigidos_de', 'uno_a_uno_relaciones', 'uno_a_uno_pastores',
                       'uno_a_uno_linea_pastor_leer', 'uno_a_uno_linea_pastor_ajustar', 'uno_a_uno_supervision_lideres',
                       'uno_a_uno_supervisados_de', 'uno_a_uno_acceso', 'uno_a_uno_crear', 'uno_a_uno_supervision')
$q$, 'mis_dias_esperados():false/true/true/true/search_path=public,'
  || 'uno_a_uno_acceso():false/true/true/true/search_path=public,'
  || 'uno_a_uno_config_guardar(integer, jsonb):false/true/true/true/search_path=public,'
  || 'uno_a_uno_config_leer():false/true/true/true/search_path=public,'
  || 'uno_a_uno_crear(uuid, uuid, text, timestamp with time zone, text, text, text, text, boolean, boolean):false/false/true/true/search_path=public,'
  || 'uno_a_uno_dias_esperados_de(uuid):false/false/true/true/search_path=public,'
  || 'uno_a_uno_dias_esperados_en(text[]):false/false/true/true/search_path=public,'
  || 'uno_a_uno_dirigidos_de(uuid):false/false/true/true/search_path=public,'
  || 'uno_a_uno_linea_pastor_ajustar(uuid, uuid, boolean):false/true/true/true/search_path=public,'
  || 'uno_a_uno_linea_pastor_leer(uuid):false/true/true/true/search_path=public,'
  || 'uno_a_uno_lineas_pastor(uuid):false/false/true/true/search_path=public,'
  || 'uno_a_uno_pastores():false/true/true/true/search_path=public,'
  || 'uno_a_uno_relaciones():false/false/true/true/search_path=public,'
  || 'uno_a_uno_supervisados_de(uuid):false/false/true/true/search_path=public,'
  || 'uno_a_uno_supervision(timestamp with time zone, timestamp with time zone):false/true/true/true/search_path=public,'
  || 'uno_a_uno_supervision_lideres(integer):false/true/true/true/search_path=public');

SELECT pg_temp.assert_eq('P: no PUBLIC execute on any of them', $q$
  SELECT count(*)::text
    FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('uno_a_uno_dias_esperados_en', 'uno_a_uno_dias_esperados_de', 'mis_dias_esperados',
                       'uno_a_uno_config_leer', 'uno_a_uno_config_guardar', 'uno_a_uno_lineas_pastor',
                       'uno_a_uno_dirigidos_de', 'uno_a_uno_relaciones', 'uno_a_uno_pastores',
                       'uno_a_uno_linea_pastor_leer', 'uno_a_uno_linea_pastor_ajustar', 'uno_a_uno_supervision_lideres',
                       'uno_a_uno_supervisados_de', 'uno_a_uno_acceso', 'uno_a_uno_crear', 'uno_a_uno_supervision')
     AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
$q$, '0');

SELECT pg_temp.assert_eq('P/S13.24: uno_a_uno.por_linea_pastor is boolean, not null, false by default', $q$
  SELECT format_type(a.atttypid, a.atttypmod) || '/' || a.attnotnull::text || '/' || coalesce(pg_get_expr(d.adbin, d.adrelid), '-')
    FROM pg_attribute a
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
   WHERE a.attrelid = 'public.uno_a_uno'::regclass
     AND a.attname = 'por_linea_pastor'
     AND NOT a.attisdropped
$q$, 'boolean/true/false');

SELECT pg_temp.assert_eq('Prev: supervision_lideres keeps its argument and columns and adds dias_esperados and atrasado at the end', $q$
  SELECT pg_get_function_arguments('public.uno_a_uno_supervision_lideres(integer)'::regprocedure) || ' -> '
      || pg_get_function_result('public.uno_a_uno_supervision_lideres(integer)'::regprocedure)
$q$, 'p_dias integer DEFAULT 30 -> '
  || 'TABLE(usuario_id uuid, nombre text, apellido text, contextos text[], dirigidos integer, realizados integer, '
  || 'agendados integer, ultimo_realizado timestamp with time zone, ubicaciones jsonb, pareja jsonb, rango integer, '
  -- T13l (20261204100000) appends fila_id; T13m (20261205100000) appends acuerdos_vencidos_ids.
  || 'rol text, acuerdos_pendientes integer, acuerdos_vencidos integer, dias_esperados integer, atrasado boolean, fila_id text, acuerdos_vencidos_ids uuid[])');

SELECT pg_temp.assert_eq('Prev: dirigidos_de and relaciones keep their columns', $q$
  SELECT pg_get_function_result('public.uno_a_uno_dirigidos_de(uuid)'::regprocedure) || ' / '
      || pg_get_function_result('public.uno_a_uno_relaciones()'::regprocedure)
$q$, 'TABLE(usuario_id uuid, contextos text[]) / TABLE(lider_id uuid, dirigido_id uuid, contexto text)');

SELECT pg_temp.assert_eq('P: arguments and results of the new functions', $q$
  SELECT string_agg(x, ' # ' ORDER BY n)
    FROM unnest(ARRAY[
      pg_get_function_arguments('public.uno_a_uno_config_guardar(integer, jsonb)'::regprocedure),
      pg_get_function_result('public.uno_a_uno_config_leer()'::regprocedure),
      pg_get_function_result('public.mis_dias_esperados()'::regprocedure),
      pg_get_function_result('public.uno_a_uno_pastores()'::regprocedure),
      pg_get_function_result('public.uno_a_uno_linea_pastor_leer(uuid)'::regprocedure),
      pg_get_function_arguments('public.uno_a_uno_linea_pastor_ajustar(uuid, uuid, boolean)'::regprocedure),
      pg_get_function_arguments('public.uno_a_uno_lineas_pastor(uuid)'::regprocedure) || ' -> '
        || pg_get_function_result('public.uno_a_uno_lineas_pastor(uuid)'::regprocedure)]) WITH ORDINALITY AS t(x, n)
$q$, 'p_dias integer, p_direcciones jsonb DEFAULT ''[]''::jsonb # jsonb # integer # '
  || 'TABLE(usuario_id uuid, nombre text, apellido text) # '
  || 'TABLE(persona_id uuid, nombre text, apellido text, contexto text, origen text, incluido boolean) # '
  || 'p_pastor uuid, p_persona uuid, p_incluido boolean # '
  || 'p_pastor uuid DEFAULT NULL::uuid -> TABLE(pastor_id uuid, persona_id uuid, contexto text, origen text, incluido boolean)');

SELECT pg_temp.assert_eq('P: anon / authenticated hold no privilege on the new tables; service_role does', $q$
  SELECT string_agg(t || ':' || r || '=' ||
           (has_table_privilege(r, t, 'SELECT') OR has_table_privilege(r, t, 'INSERT')
            OR has_table_privilege(r, t, 'UPDATE') OR has_table_privilege(r, t, 'DELETE'))::text, ',' ORDER BY t, r)
    FROM unnest(ARRAY['public.uno_a_uno_config', 'public.uno_a_uno_config_direccion', 'public.uno_a_uno_linea_pastor']) t
   CROSS JOIN unnest(ARRAY['anon', 'authenticated', 'service_role']) r
$q$, 'public.uno_a_uno_config:anon=false,public.uno_a_uno_config:authenticated=false,public.uno_a_uno_config:service_role=true,'
  || 'public.uno_a_uno_config_direccion:anon=false,public.uno_a_uno_config_direccion:authenticated=false,public.uno_a_uno_config_direccion:service_role=true,'
  || 'public.uno_a_uno_linea_pastor:anon=false,public.uno_a_uno_linea_pastor:authenticated=false,public.uno_a_uno_linea_pastor:service_role=true');

SELECT pg_temp.assert_eq('P: RLS on, no policy', $q$
  SELECT string_agg(c.relname || '=' || c.relrowsecurity::text || '/'
                    || (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)::text, ',' ORDER BY c.relname)
    FROM pg_class c
   WHERE c.oid IN ('public.uno_a_uno_config'::regclass, 'public.uno_a_uno_config_direccion'::regclass,
                   'public.uno_a_uno_linea_pastor'::regclass)
$q$, 'uno_a_uno_config=true/0,uno_a_uno_config_direccion=true/0,uno_a_uno_linea_pastor=true/0');

SELECT pg_temp.assert_raises('P: the table refuses 6 days for everybody', $q$
  INSERT INTO public.uno_a_uno_config (id, dias_esperados) VALUES (true, 6)$q$, '23514');
SELECT pg_temp.assert_raises('P: the table refuses 366 days for everybody', $q$
  INSERT INTO public.uno_a_uno_config (id, dias_esperados) VALUES (true, 366)$q$, '23514');
SELECT pg_temp.assert_raises('P: the table holds one row only', $q$
  INSERT INTO public.uno_a_uno_config (id, dias_esperados) VALUES (false, 30)$q$, '23514');
SELECT pg_temp.assert_raises('P: the table refuses 6 days for a dirección', format($q$
  INSERT INTO public.uno_a_uno_config_direccion (direccion_id, dias_esperados) VALUES (%L, 6)$q$, pg_temp.e('D1')), '23514');
SELECT pg_temp.assert_raises('P: the table refuses 366 days for a dirección', format($q$
  INSERT INTO public.uno_a_uno_config_direccion (direccion_id, dias_esperados) VALUES (%L, 366)$q$, pg_temp.e('D1')), '23514');
SELECT pg_temp.assert_raises('P: the table refuses the pastor in their own line', format($q$
  INSERT INTO public.uno_a_uno_linea_pastor (pastor_id, persona_id, incluido) VALUES (%1$L, %1$L, true)$q$, pg_temp.u('PAS')), '23514');
SELECT pg_temp.assert_eq('P: the refused inserts stored nothing', $q$SELECT pg_temp.cfg_filas() || '#' || pg_temp.ajustes_txt()$q$, '-|#');

-- ── S13.20 the default line, and the rule as before (as postgres) ───

SELECT pg_temp.assert_eq('S13.20/S13.17: the pastor leads the directors of each dirección and the director general of the campus, plus what he directs; never himself, his spouse, another campus, a sub-equipo director nor a coordinador', $q$SELECT pg_temp.dir_txt('PAS')$q$,
  'CO[Dream Team: ZZ T13b D3], DG[Pastor], DR1[Pastor], DR2[Pastor], MX2[Dream Team: ZZ T13b D3]');
SELECT pg_temp.assert_eq('S13.20/Prev: the pastor''s spouse leads by her own role only, no Pastor context', $q$SELECT pg_temp.dir_txt('PSA')$q$,
  'MX1[Dream Team: ZZ T13b D1], MX2[Dream Team: ZZ T13b D1], SUB[Dream Team: ZZ T13b D1A]');
SELECT pg_temp.assert_eq('Prev: a director of a dirección leads as before', $q$SELECT pg_temp.dir_txt('DR1')$q$,
  'MX1[Dream Team: ZZ T13b D1], MX2[Dream Team: ZZ T13b D1], SUB[Dream Team: ZZ T13b D1A]');
SELECT pg_temp.assert_eq('Prev: a director general leads as before', $q$SELECT pg_temp.dir_txt('DG')$q$,
  'DE[Director general: ZZ T13b S1]');
SELECT pg_temp.assert_eq('Prev: someone with no role leads nobody', $q$SELECT pg_temp.dir_txt('MEM')$q$, '');
SELECT pg_temp.assert_eq('R: relaciones gives exactly dirigidos_de for the fixture users, the pastor included', $q$SELECT pg_temp.rel_distintos()$q$, '0');
SELECT pg_temp.assert_eq('R: relaciones holds the pastor''s three Pastor rows', format($q$
  SELECT count(*)::text FROM public.uno_a_uno_relaciones() r WHERE r.lider_id = %L AND r.contexto = 'Pastor'$q$, pg_temp.u('PAS')), '3');
-- dirigidos_de asks for one pastor's line only; it must be that pastor's rows
-- of the full pass that uno_a_uno_relaciones reads.
SELECT pg_temp.assert_eq('R: lineas_pastor(p) is exactly the rows of lineas_pastor() for p, for every fixture user', $q$
  WITH todas AS MATERIALIZED (SELECT * FROM public.uno_a_uno_lineas_pastor())
  SELECT count(*)::text
    FROM t_u13b_labels u
   WHERE (SELECT coalesce(string_agg(x.pastor_id::text || '>' || x.persona_id::text || '|' || x.origen || '|' || x.incluido
                                     || '|' || coalesce(x.contexto, '-'), ',' ORDER BY x.persona_id), '')
            FROM public.uno_a_uno_lineas_pastor(u.id) x)
         IS DISTINCT FROM
         (SELECT coalesce(string_agg(x.pastor_id::text || '>' || x.persona_id::text || '|' || x.origen || '|' || x.incluido
                                     || '|' || coalesce(x.contexto, '-'), ',' ORDER BY x.persona_id), '')
            FROM todas x
           WHERE x.pastor_id = u.id)$q$, '0');
SELECT pg_temp.assert_eq('R: lineas_pastor(p) gives 3 rows for PAS, 1 for PA2, none for a non-pastor', $q$
  SELECT (SELECT count(*) FROM public.uno_a_uno_lineas_pastor(pg_temp.u('PAS'))) || ','
      || (SELECT count(*) FROM public.uno_a_uno_lineas_pastor(pg_temp.u('PA2'))) || ','
      || (SELECT count(*) FROM public.uno_a_uno_lineas_pastor(pg_temp.u('DR1')))$q$, '3,1,0');
SELECT pg_temp.assert_eq('S13.20: a director whose servicio is not activo and the director of an inactive root are not in any line', $q$
  SELECT count(*)::text FROM public.uno_a_uno_lineas_pastor() l WHERE l.persona_id IN (pg_temp.u('DI1'), pg_temp.u('DI2'))$q$, '0');
SELECT pg_temp.assert_eq('S13.20: a pastor with no campus has no default line and keeps what he leads as a GDV Líder', $q$
  SELECT (SELECT count(*) FROM public.uno_a_uno_lineas_pastor(pg_temp.u('PA3'))) || '#' || pg_temp.dir_txt('PA3')$q$,
  '0#LY[GDV: ZZ T13b G3]');

-- ── S13.16 read and save the configuration ──────────────────────────

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('MEM'));
SELECT pg_temp.assert_eq('S13.16: anyone reads 30 days with no row, and every active root equipo without a value (no sub-equipo, no inactive one)', $q$SELECT pg_temp.cfg_txt()$q$, '30;D1=-,D2=-,D3=-');
SELECT pg_temp.assert_eq('S13.16: mis_dias_esperados with no row and no dirección is 30', $q$SELECT public.mis_dias_esperados()::text$q$, '30');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_eq('S13.16: no session reads nothing', $q$SELECT coalesce(pg_temp.cfg_txt(), 'null')$q$, 'null');
SELECT pg_temp.assert_eq('S13.16: no session has no expected days', $q$SELECT coalesce(public.mis_dias_esperados()::text, 'null')$q$, 'null');

SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_raises('S13.16: 6 days are refused', $q$SELECT public.uno_a_uno_config_guardar(6)$q$, '22023');
SELECT pg_temp.assert_raises('S13.16: 366 days are refused', $q$SELECT public.uno_a_uno_config_guardar(366)$q$, '22023');
SELECT pg_temp.assert_raises('S13.16: no days are refused', $q$SELECT public.uno_a_uno_config_guardar(NULL)$q$, '22023');
SELECT pg_temp.assert_eq('S13.16: the refused values left the reading at 30', $q$SELECT pg_temp.cfg_txt()$q$, '30;D1=-,D2=-,D3=-');
RESET ROLE;
SELECT pg_temp.assert_eq('S13.16: the refused values stored no row', $q$SELECT pg_temp.cfg_filas()$q$, '-|');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_ok('S13.16: 7 days are taken', $q$SELECT public.uno_a_uno_config_guardar(7)$q$);
SELECT pg_temp.assert_eq('S13.16: 7 days for everybody', $q$SELECT pg_temp.cfg_txt()$q$, '7;D1=-,D2=-,D3=-');
SELECT pg_temp.assert_ok('S13.16: 365 days are taken', $q$SELECT public.uno_a_uno_config_guardar(365)$q$);
SELECT pg_temp.assert_eq('S13.16: 365 days for everybody', $q$SELECT pg_temp.cfg_txt()$q$, '365;D1=-,D2=-,D3=-');
SELECT pg_temp.assert_ok('S13.16: 7 and 365 days for two direcciones', format($q$
  SELECT public.uno_a_uno_config_guardar(45, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', 7),
                                                              jsonb_build_object('direccion_id', %L, 'dias', 365)))$q$,
  pg_temp.e('D1'), pg_temp.e('D2')));
SELECT pg_temp.assert_eq('S13.16: the values per dirección, the others use the general one', $q$SELECT pg_temp.cfg_txt()$q$, '45;D1=7,D2=365,D3=-');

-- Refused lists: p_dias 50 in each, so the general value is checked too.
SELECT pg_temp.assert_raises('S13.16: 6 days for a dirección are refused', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', 6)))$q$, pg_temp.e('D1')), '22023');
SELECT pg_temp.assert_raises('S13.16: 366 days for a dirección are refused', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', 366)))$q$, pg_temp.e('D1')), '22023');
SELECT pg_temp.assert_raises('S13.16: an unknown dirección is refused', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', 20)))$q$, pg_temp.id('xx', 1)), '22023');
SELECT pg_temp.assert_raises('S13.16: a sub-equipo is not a dirección', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', 20)))$q$, pg_temp.e('D1A')), '22023');
SELECT pg_temp.assert_raises('S13.16: an inactive dirección is refused', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', 20)))$q$, pg_temp.e('D4')), '22023');
SELECT pg_temp.assert_raises('S13.16: a direccion_id that is not a uuid is refused', $q$
  SELECT public.uno_a_uno_config_guardar(50, '[{"direccion_id": "abc", "dias": 20}]'::jsonb)$q$, '22023');
SELECT pg_temp.assert_raises('S13.16: a direccion_id that is not a string is refused', $q$
  SELECT public.uno_a_uno_config_guardar(50, '[{"direccion_id": 5, "dias": 20}]'::jsonb)$q$, '22023');
SELECT pg_temp.assert_raises('S13.16: the same dirección twice is refused', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_array(jsonb_build_object('direccion_id', %1$L, 'dias', 20),
                                                              jsonb_build_object('direccion_id', %1$L, 'dias', 30)))$q$, pg_temp.e('D1')), '22023');
SELECT pg_temp.assert_raises('S13.16: days as a string are refused', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', '20')))$q$, pg_temp.e('D1')), '22023');
SELECT pg_temp.assert_raises('S13.16: days that are not whole are refused', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', 20.5)))$q$, pg_temp.e('D1')), '22023');
SELECT pg_temp.assert_raises('S13.16: an item that is not an object is refused', $q$
  SELECT public.uno_a_uno_config_guardar(50, '["x"]'::jsonb)$q$, '22023');
SELECT pg_temp.assert_raises('S13.16: direcciones that are not a list are refused', format($q$
  SELECT public.uno_a_uno_config_guardar(50, jsonb_build_object('direccion_id', %L, 'dias', 20))$q$, pg_temp.e('D1')), '22023');
SELECT pg_temp.assert_raises('S13.16: direcciones JSON null are refused', $q$
  SELECT public.uno_a_uno_config_guardar(50, 'null'::jsonb)$q$, '22023');
SELECT pg_temp.assert_raises('S13.16: direcciones SQL null are refused', $q$
  SELECT public.uno_a_uno_config_guardar(50, NULL)$q$, '22023');
SELECT pg_temp.assert_eq('S13.16: the refused lists changed nothing, the general value included', $q$SELECT pg_temp.cfg_txt()$q$, '45;D1=7,D2=365,D3=-');

SELECT pg_temp.assert_ok('S13.16: 60 days in D1, 10 in D2, D3 null', format($q$
  SELECT public.uno_a_uno_config_guardar(45, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', 60),
                                                              jsonb_build_object('direccion_id', %L, 'dias', 10),
                                                              jsonb_build_object('direccion_id', %L, 'dias', NULL)))$q$,
  pg_temp.e('D1'), pg_temp.e('D2'), pg_temp.e('D3')));
SELECT pg_temp.assert_eq('S13.16: D1 60, D2 10, D3 the general one', $q$SELECT pg_temp.cfg_txt()$q$, '45;D1=60,D2=10,D3=-');

-- Only the admin saves.
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_raises('S13.16: the pastor cannot save', $q$SELECT public.uno_a_uno_config_guardar(50)$q$, '42501');
SELECT pg_temp.as_persona(pg_temp.a('DR1'));
SELECT pg_temp.assert_raises('S13.16: a director cannot save', $q$SELECT public.uno_a_uno_config_guardar(50)$q$, '42501');
SELECT pg_temp.as_persona(pg_temp.a('MEM'));
SELECT pg_temp.assert_raises('S13.16: a member cannot save', $q$SELECT public.uno_a_uno_config_guardar(50, '[]'::jsonb)$q$, '42501');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_raises('S13.16: no session cannot save', $q$SELECT public.uno_a_uno_config_guardar(50)$q$, '42501');
SELECT pg_temp.as_persona(pg_temp.a('MEM'));
SELECT pg_temp.assert_eq('S13.16: the refused saves changed nothing', $q$SELECT pg_temp.cfg_txt()$q$, '45;D1=60,D2=10,D3=-');

-- ── S13.16 expected days of a person ────────────────────────────────

RESET ROLE;
SELECT pg_temp.assert_eq('S13.16: the smallest of the person''s direcciones (one without a value counts as the general), or the general one', $q$
  SELECT pg_temp.dias_txt(ARRAY['CO', 'DG', 'DR1', 'DR2', 'MEM', 'MX1', 'MX2', 'PAS', 'SUB'])$q$,
  'CO=45,DG=45,DR1=60,DR2=10,MEM=45,MX1=10,MX2=45,PAS=45,SUB=60');
SELECT pg_temp.assert_eq('S13.16: dias_esperados_en for none, two overridden, one overridden and one not, an unknown id', format($q$
  SELECT public.uno_a_uno_dias_esperados_en('{}'::text[]) || ',' ||
         public.uno_a_uno_dias_esperados_en(ARRAY[%1$L, %2$L]) || ',' ||
         public.uno_a_uno_dias_esperados_en(ARRAY[%1$L, %3$L]) || ',' ||
         public.uno_a_uno_dias_esperados_en(ARRAY['grupos_vida'])$q$, pg_temp.e('D1'), pg_temp.e('D2'), pg_temp.e('D3')),
  '45,10,45,45');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('DR1'));
SELECT pg_temp.assert_eq('S13.16: mis_dias_esperados of a D1 director', $q$SELECT public.mis_dias_esperados()::text$q$, '60');
SELECT pg_temp.as_persona(pg_temp.a('MX1'));
SELECT pg_temp.assert_eq('S13.16: mis_dias_esperados of someone in D1 and D2', $q$SELECT public.mis_dias_esperados()::text$q$, '10');
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_raises('P: authenticated cannot call uno_a_uno_dias_esperados_de', format($q$
  SELECT public.uno_a_uno_dias_esperados_de(%L)$q$, pg_temp.u('DR1')), '42501');
SELECT pg_temp.assert_raises('P: authenticated cannot call uno_a_uno_dias_esperados_en', $q$
  SELECT public.uno_a_uno_dias_esperados_en('{}'::text[])$q$, '42501');
SELECT pg_temp.assert_raises('P: authenticated cannot call uno_a_uno_lineas_pastor', $q$
  SELECT count(*) FROM public.uno_a_uno_lineas_pastor()$q$, '42501');

-- ── S13.16 atrasado in supervision ──────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('DR2'));
SELECT pg_temp.capture('fixture: DR2 with MX1 ten days and one second ago', 'k1', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX1'),
           p_fecha_hora => now() - interval '10 days' - interval '1 second', p_resumen => 'R1')$q$);
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.16: one second past 10 days is atrasado', $q$SELECT pg_temp.sl_txt('DR2')$q$, '10:true:1');
SELECT pg_temp.as_persona(pg_temp.a('DR2'));
SELECT pg_temp.capture('fixture: DR2 with MX1 exactly ten days ago', 'k2', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX1'),
           p_fecha_hora => now() - interval '10 days', p_resumen => 'R2')$q$);
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.16: exactly 10 days is not atrasado', $q$SELECT pg_temp.sl_txt('DR2')$q$, '10:false:2');
SELECT pg_temp.assert_eq('Prev: p_dias still sets the realizados window (the 1:1 at exactly 10 days counts, the older one does not)', $q$SELECT pg_temp.sl_txt('DR2', 10)$q$, '10:false:1');
SELECT pg_temp.as_persona(pg_temp.a('DR1'));
SELECT pg_temp.capture('fixture: DR1 with MX2 exactly sixty days ago, with one acuerdo', 'k3', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX2'),
           p_fecha_hora => now() - interval '60 days', p_resumen => 'R3',
           p_acuerdos => '[{"texto": "Acuerdo de DR1"}]'::jsonb)$q$);
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.16: the D1 value (60) decides for its director', $q$SELECT pg_temp.sl_txt('DR1')$q$, '60:false:0');
SELECT pg_temp.assert_eq('S13.16: a leader who never held a 1:1 is atrasado', $q$SELECT pg_temp.sl_txt('DG')$q$, '45:true:0');

-- Removing values: null removes D1, D2 stays; then absent removes D2.
SELECT pg_temp.assert_ok('S13.16: D1 null, D2 kept', format($q$
  SELECT public.uno_a_uno_config_guardar(45, jsonb_build_array(jsonb_build_object('direccion_id', %L, 'dias', NULL),
                                                              jsonb_build_object('direccion_id', %L, 'dias', 10)))$q$,
  pg_temp.e('D1'), pg_temp.e('D2')));
SELECT pg_temp.assert_eq('S13.16: D1 back to the general value', $q$SELECT pg_temp.cfg_txt()$q$, '45;D1=-,D2=10,D3=-');
SELECT pg_temp.assert_eq('S13.16: the 60-day-old 1:1 is atrasado with 45 days', $q$SELECT pg_temp.sl_txt('DR1')$q$, '45:true:0');
RESET ROLE;
SELECT pg_temp.assert_ok('fixture: a value stored for D4, an inactive dirección', format($q$
  INSERT INTO public.uno_a_uno_config_direccion (direccion_id, dias_esperados) VALUES (%L, 20)$q$, pg_temp.e('D4')));
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_ok('S13.16: an empty list removes every value', $q$SELECT public.uno_a_uno_config_guardar(45)$q$);
SELECT pg_temp.assert_eq('S13.16: no dirección keeps a value', $q$SELECT pg_temp.cfg_txt()$q$, '45;D1=-,D2=-,D3=-');
SELECT pg_temp.assert_eq('S13.16: D2 follows the general value', $q$SELECT pg_temp.sl_txt('DR2')$q$, '45:false:2');
RESET ROLE;
SELECT pg_temp.assert_eq('S13.16/R3-004: what is stored: the general value and only the value of the inactive dirección, which the admin can neither list nor send', $q$SELECT pg_temp.cfg_filas()$q$, '45|D4=20');
SET LOCAL ROLE authenticated;

-- Prev: supervision_lideres keeps its errors and its empty answer without a session.
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_raises('Prev: p_dias 0 is refused', $q$SELECT count(*) FROM public.uno_a_uno_supervision_lideres(0)$q$, '22023');
SELECT pg_temp.assert_raises('Prev: p_dias 367 is refused', $q$SELECT count(*) FROM public.uno_a_uno_supervision_lideres(367)$q$, '22023');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_eq('Prev: no session gets no row', $q$SELECT count(*)::text FROM public.uno_a_uno_supervision_lideres()$q$, '0');

-- ── S13.20 the admin and the pastor's line ──────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.20: the admin lists the pastors', $q$
  SELECT string_agg(l.label, ',' ORDER BY l.label COLLATE "C") FROM public.uno_a_uno_pastores() p JOIN t_u13b_labels l ON l.id = p.usuario_id$q$, 'PA2,PA3,PAS');
SELECT pg_temp.assert_eq('S13.20: the admin reads the default line with what puts each one there', $q$SELECT pg_temp.linea_txt('PAS')$q$,
  'DG:defecto:true:Director general: ZZ T13b S1; DR1:defecto:true:Director: ZZ T13b D1; DR2:defecto:true:Director: ZZ T13b D2');

SELECT pg_temp.assert_raises('S13.20: reading the line of someone who is not a pastor is refused', format($q$
  SELECT count(*) FROM public.uno_a_uno_linea_pastor_leer(%L)$q$, pg_temp.u('DR1')), '22023');
SELECT pg_temp.assert_raises('S13.20: reading the line of nobody is refused', $q$
  SELECT count(*) FROM public.uno_a_uno_linea_pastor_leer(NULL)$q$, '22023');
SELECT pg_temp.assert_raises('S13.20: adjusting the line of someone who is not a pastor is refused', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('DR1'), pg_temp.u('MEM')), '22023');
SELECT pg_temp.assert_raises('S13.20: adjusting the line of nobody is refused', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(NULL, %L, true)$q$, pg_temp.u('MEM')), '22023');
SELECT pg_temp.assert_raises('S13.20: the pastor cannot be added to his own line', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%1$L, %1$L, true)$q$, pg_temp.u('PAS')), '22023');
SELECT pg_temp.assert_raises('S13.20: the pastor''s spouse cannot be added to his line', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('PAS'), pg_temp.u('PSA')), '22023');
SELECT pg_temp.assert_raises('S13.20: an unknown person is refused', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('PAS'), pg_temp.id('xx', 2)), 'P0002');
SELECT pg_temp.assert_raises('S13.20: no person is refused', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, NULL, true)$q$, pg_temp.u('PAS')), 'P0002');

-- Only the admin reads or adjusts.
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_raises('S13.20: the pastor cannot list the pastors', $q$SELECT count(*) FROM public.uno_a_uno_pastores()$q$, '42501');
SELECT pg_temp.assert_raises('S13.20: the pastor cannot read his line', format($q$
  SELECT count(*) FROM public.uno_a_uno_linea_pastor_leer(%L)$q$, pg_temp.u('PAS')), '42501');
SELECT pg_temp.assert_raises('S13.20: the pastor cannot adjust his line', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('PAS'), pg_temp.u('MEM')), '42501');
SELECT pg_temp.as_persona(pg_temp.a('DR1'));
SELECT pg_temp.assert_raises('S13.20: a director cannot list the pastors', $q$SELECT count(*) FROM public.uno_a_uno_pastores()$q$, '42501');
SELECT pg_temp.assert_raises('S13.20: a director cannot read the line', format($q$
  SELECT count(*) FROM public.uno_a_uno_linea_pastor_leer(%L)$q$, pg_temp.u('PAS')), '42501');
SELECT pg_temp.assert_raises('S13.20: a director cannot remove himself from the line', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, false)$q$, pg_temp.u('PAS'), pg_temp.u('DR1')), '42501');
SELECT pg_temp.as_persona(pg_temp.a('MEM'));
SELECT pg_temp.assert_raises('S13.20: a member cannot list the pastors', $q$SELECT count(*) FROM public.uno_a_uno_pastores()$q$, '42501');
SELECT pg_temp.assert_raises('S13.20: a member cannot read the line', format($q$
  SELECT count(*) FROM public.uno_a_uno_linea_pastor_leer(%L)$q$, pg_temp.u('PAS')), '42501');
SELECT pg_temp.assert_raises('S13.20: a member cannot add himself', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('PAS'), pg_temp.u('MEM')), '42501');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_raises('S13.20: no session cannot list the pastors', $q$SELECT count(*) FROM public.uno_a_uno_pastores()$q$, '42501');
SELECT pg_temp.assert_raises('S13.20: no session cannot read the line', format($q$
  SELECT count(*) FROM public.uno_a_uno_linea_pastor_leer(%L)$q$, pg_temp.u('PAS')), '42501');
SELECT pg_temp.assert_raises('S13.20: no session cannot adjust the line', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('PAS'), pg_temp.u('MEM')), '42501');
RESET ROLE;
SELECT pg_temp.assert_eq('S13.20: the refused calls stored no adjustment and the line is the default one', $q$
  SELECT pg_temp.ajustes_txt() || '#' || pg_temp.dir_txt('PAS')$q$,
  '#CO[Dream Team: ZZ T13b D3], DG[Pastor], DR1[Pastor], DR2[Pastor], MX2[Dream Team: ZZ T13b D3]');
SET LOCAL ROLE authenticated;

-- ── S13.17 the pastor schedules with the default line ───────────────

SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.capture('S13.17: the pastor schedules with a director of his line', 'p1', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DR1'), p_fecha_hora => now() + interval '1 day')$q$);
SELECT pg_temp.capture('S13.17: the pastor schedules with the director general of his line', 'p2', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DG'), p_fecha_hora => now() + interval '1 day')$q$);
SELECT pg_temp.capture('S13.17: a pastor who directs an equipo still schedules with its coordinador', 'p3', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('CO'), p_fecha_hora => now() + interval '1 day')$q$);
SELECT pg_temp.assert_raises('S13.17: not with a director de etapa (outside his line)', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DE'), p_fecha_hora => now() + interval '1 day')$q$, '42501');
SELECT pg_temp.assert_raises('S13.17: not with a director of another campus', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('FX'), p_fecha_hora => now() + interval '1 day')$q$, '42501');
SELECT pg_temp.assert_raises('S13.17: not with his spouse', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('PSA'), p_fecha_hora => now() + interval '1 day')$q$, '42501');
SELECT pg_temp.assert_raises('S13.17: not with the director of a sub-equipo', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('SUB'), p_fecha_hora => now() + interval '1 day')$q$, '42501');
SELECT pg_temp.assert_raises('S13.17: not with someone the admin has not added yet', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('MEM'), p_fecha_hora => now() + interval '1 day')$q$, '42501');
SELECT pg_temp.assert_eq('S13.17: the refused calls stored no 1:1', $q$SELECT pg_temp.mis_uno_n()$q$, '3');

SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.17: the pastor who directs an equipo keeps those dirigidos next to his line', $q$SELECT pg_temp.sl_ctx('PAS')$q$,
  'Dream Team: ZZ T13b D3|Pastor:5');

-- ── S13.20 adjust: remove one, add another, reset ───────────────────

SELECT pg_temp.assert_ok('S13.20: the admin removes DR2', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, false)$q$, pg_temp.u('PAS'), pg_temp.u('DR2')));
SELECT pg_temp.assert_ok('S13.20: the admin adds MEM', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('PAS'), pg_temp.u('MEM')));
SELECT pg_temp.assert_ok('S13.20: adding someone already in the default line keeps nothing', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('PAS'), pg_temp.u('DR1')));
SELECT pg_temp.assert_ok('S13.20: removing someone outside the line keeps nothing', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, false)$q$, pg_temp.u('PAS'), pg_temp.u('CO')));
SELECT pg_temp.assert_eq('S13.20: the admin reads the removed one (incluido false) and the added one', $q$SELECT pg_temp.linea_txt('PAS')$q$,
  'DG:defecto:true:Director general: ZZ T13b S1; DR1:defecto:true:Director: ZZ T13b D1; '
  || 'DR2:defecto:false:Director: ZZ T13b D2; MEM:agregado:true:-');
RESET ROLE;
SELECT pg_temp.assert_eq('S13.20: only the two differences are stored', $q$SELECT pg_temp.ajustes_txt()$q$, 'DR2=false, MEM=true');
SELECT pg_temp.assert_eq('S13.20: the pastor leads MEM and no longer DR2', $q$SELECT pg_temp.dir_txt('PAS')$q$,
  'CO[Dream Team: ZZ T13b D3], DG[Pastor], DR1[Pastor], MEM[Pastor], MX2[Dream Team: ZZ T13b D3]');
SELECT pg_temp.assert_eq('R: relaciones gives exactly dirigidos_de with the adjustments', $q$SELECT pg_temp.rel_distintos()$q$, '0');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_raises('S13.17: not with the director the admin removed', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DR2'), p_fecha_hora => now() + interval '1 day')$q$, '42501');
SELECT pg_temp.capture('S13.17: with the person the admin added', 'p4', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('MEM'), p_fecha_hora => now() + interval '1 day')$q$);
SELECT pg_temp.assert_eq('S13.17: the removed director got no 1:1', $q$SELECT pg_temp.mis_uno_n()$q$, '4');

SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_ok('S13.20: removing the added person drops the adjustment', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, false)$q$, pg_temp.u('PAS'), pg_temp.u('MEM')));
RESET ROLE;
SELECT pg_temp.assert_eq('S13.20: only DR2 stays adjusted', $q$SELECT pg_temp.ajustes_txt()$q$, 'DR2=false');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_ok('S13.20: null returns DR2 to the default rule', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, NULL)$q$, pg_temp.u('PAS'), pg_temp.u('DR2')));
SELECT pg_temp.assert_eq('S13.20: the line is the default one again', $q$SELECT pg_temp.linea_txt('PAS')$q$,
  'DG:defecto:true:Director general: ZZ T13b S1; DR1:defecto:true:Director: ZZ T13b D1; DR2:defecto:true:Director: ZZ T13b D2');
RESET ROLE;
SELECT pg_temp.assert_eq('S13.20: after the reset nothing is stored and the pastor leads his default line', $q$
  SELECT pg_temp.ajustes_txt() || '#' || pg_temp.dir_txt('PAS')$q$,
  '#CO[Dream Team: ZZ T13b D3], DG[Pastor], DR1[Pastor], DR2[Pastor], MX2[Dream Team: ZZ T13b D3]');
SELECT pg_temp.assert_eq('R: relaciones gives exactly dirigidos_de after the reset', $q$SELECT pg_temp.rel_distintos()$q$, '0');

-- S13.20: an admin addition is not filtered by campus (FX is in C2, PAS in C1).
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_ok('S13.20: the admin adds FX, of another campus', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, true)$q$, pg_temp.u('PAS'), pg_temp.u('FX')));
SELECT pg_temp.assert_eq('S13.20: FX is in the line as agregado', $q$SELECT pg_temp.linea_txt('PAS')$q$,
  'DG:defecto:true:Director general: ZZ T13b S1; DR1:defecto:true:Director: ZZ T13b D1; '
  || 'DR2:defecto:true:Director: ZZ T13b D2; FX:agregado:true:-');
RESET ROLE;
SELECT pg_temp.assert_eq('S13.20: the pastor leads FX of another campus', $q$SELECT pg_temp.dir_txt('PAS')$q$,
  'CO[Dream Team: ZZ T13b D3], DG[Pastor], DR1[Pastor], DR2[Pastor], FX[Pastor], MX2[Dream Team: ZZ T13b D3]');
SELECT pg_temp.assert_eq('R: relaciones gives exactly dirigidos_de with someone of another campus added', $q$SELECT pg_temp.rel_distintos()$q$, '0');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_ok('S13.20: null removes FX again', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, NULL)$q$, pg_temp.u('PAS'), pg_temp.u('FX')));
RESET ROLE;
SELECT pg_temp.assert_eq('S13.20: nothing stays adjusted', $q$SELECT pg_temp.ajustes_txt()$q$, '');

-- ── B. the supervision chain never follows the pastor line ──────────
-- PAS's line is the default one again: DG, DR1, DR2. 1:1s so far: k1, k2
-- (DR2 → MX1), k3 (DR1 → MX2, one acuerdo), p1..p4 (PAS → DR1, DG, CO, MEM;
-- MEM was in the line when p4 was created and the admin removed him since).

SELECT pg_temp.assert_eq('B: the chain of LX (who leads PAS) is PAS and his D3 chain, not his line', $q$SELECT pg_temp.cadena_txt('LX')$q$, 'CO,MX2,PAS');
SELECT pg_temp.assert_eq('B: the chain of LY (who leads PA2) is PA2 only, not FX', $q$SELECT pg_temp.cadena_txt('LY')$q$, 'PA2');
SELECT pg_temp.assert_eq('B: a pastor who directs an area keeps that area''s chain through his director role, not his line', $q$SELECT pg_temp.cadena_txt('PAS')$q$, 'CO,MX2');
SELECT pg_temp.assert_eq('B: PA2 leads FX through his line (the chain cut is not a missing line)', $q$SELECT pg_temp.dir_txt('PA2')$q$, 'FX[Pastor]');

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_eq('B/S13.17: mis_dirigidos still gives the pastor his line and his D3 people', $q$SELECT pg_temp.mis_dir_txt()$q$,
  'CO[Dream Team: ZZ T13b D3], DG[Pastor], DR1[Pastor], DR2[Pastor], MX2[Dream Team: ZZ T13b D3]');
SELECT pg_temp.capture('B/S13.17: the pastor records a 1:1 without agenda with someone of his line', 'p5', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('DR2'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'RP5', p_acuerdos => '[{"texto": "Acuerdo de PAS", "fecha_limite": "2020-01-01"}]'::jsonb)$q$);
SELECT pg_temp.as_persona(pg_temp.a('FX'));
SELECT pg_temp.capture('fixture: FX (PA2''s line) records a 1:1 with one acuerdo', 'f1', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('MX1'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'RF1', p_acuerdos => '[{"texto": "Acuerdo de FX"}]'::jsonb)$q$);

RESET ROLE;
SELECT pg_temp.assert_eq('S13.24: stored at creation: true for the pastor''s 1:1s with people he leads only through his line (p1, p2, p4, p5), false for the one through D3 (p3) and for every 1:1 created by a non-pastor (k1-k3, f1)', $q$SELECT pg_temp.origen_txt()$q$,
  'f1=false,k1=false,k2=false,k3=false,p1=true,p2=true,p3=false,p4=true,p5=true');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('LX'));
SELECT pg_temp.assert_eq('B/S13.24: LX supervises the pastor''s 1:1 with someone he leads through D3 (p3); not p1, p2, p5 nor p5''s acuerdo, not p4 although the admin removed MEM from the line, nor the directors'' own', $q$SELECT pg_temp.sup_txt()$q$,
  'p3:0');
SELECT pg_temp.assert_eq('B/S13.24: PAS''s row for LX counts only p3 (realizados/agendados/pendientes/vencidos/último/atrasado)', $q$SELECT pg_temp.fila_txt('PAS')$q$,
  '0/1/0/0/-/true');
SELECT pg_temp.assert_eq('B: LX''s leader rows are PAS and CO with what they lead as directors, no Pastor context, no line', $q$SELECT pg_temp.lideres_txt()$q$,
  'CO:Dream Team: ZZ T13b D3:1:Coordinador; PAS:Dream Team: ZZ T13b D3:2:Director');
SELECT pg_temp.assert_eq('B: LX leads and supervises (PAS leads CO as a director)', $q$SELECT pg_temp.acceso_txt()$q$, 't/t/f');

SELECT pg_temp.as_persona(pg_temp.a('LY'));
SELECT pg_temp.assert_eq('B: LY reads no 1:1 of FX nor its acuerdo', $q$SELECT pg_temp.sup_txt()$q$, '');
SELECT pg_temp.assert_eq('B: LY reads no leader row (PA2 leads only through his line)', $q$SELECT pg_temp.lideres_txt()$q$, '');
SELECT pg_temp.assert_eq('B: LY leads PA2 but does not supervise', $q$SELECT pg_temp.acceso_txt()$q$, 't/f/f');

SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.24: admin still reads every 1:1, p5 and its acuerdo included', $q$SELECT pg_temp.sup_txt()$q$,
  'f1:1,k1:0,k2:0,k3:1,p1:0,p2:0,p3:0,p4:0,p5:1');
SELECT pg_temp.assert_eq('S13.24: PAS''s row for admin counts every 1:1 of PAS', $q$SELECT pg_temp.fila_txt('PAS')$q$,
  '1/4/1/1/Y/false');
SELECT pg_temp.as_persona(pg_temp.a('PA2'));
SELECT pg_temp.assert_eq('S13.24: another pastor reads every 1:1, p5 and its acuerdo included', $q$SELECT pg_temp.sup_txt()$q$,
  'f1:1,k1:0,k2:0,k3:1,p1:0,p2:0,p3:0,p4:0,p5:1');

-- S13.24: the stored origin does not follow later changes of the structure.
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_ok('fixture: the admin removes DR1 from PAS''s line', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, false)$q$, pg_temp.u('PAS'), pg_temp.u('DR1')));
SELECT pg_temp.as_persona(pg_temp.a('LX'));
SELECT pg_temp.assert_eq('S13.24: after the admin removes DR1 from the line, LX still does not read p1', $q$SELECT pg_temp.sup_txt()$q$, 'p3:0');
SELECT pg_temp.assert_eq('S13.24: and PAS''s row for LX still does not count it', $q$SELECT pg_temp.fila_txt('PAS')$q$, '0/1/0/0/-/true');
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_ok('fixture: null returns DR1 to PAS''s line', format($q$
  SELECT public.uno_a_uno_linea_pastor_ajustar(%L, %L, NULL)$q$, pg_temp.u('PAS'), pg_temp.u('DR1')));

RESET ROLE;
SELECT pg_temp.assert_ok('fixture: DG serves as lider in D3', $q$
  INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado)
  VALUES (pg_temp.id('sv', 14), pg_temp.u('DG'), pg_temp.id('eq', 3), pg_temp.id('ro', 7), 'activo')$q$);
SELECT pg_temp.assert_eq('S13.24: DG is now both in PAS''s line and under him in D3', $q$SELECT pg_temp.dir_txt('PAS')$q$,
  'CO[Dream Team: ZZ T13b D3], DG[Dream Team: ZZ T13b D3|Pastor], DR1[Pastor], DR2[Pastor], MX2[Dream Team: ZZ T13b D3]');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('LX'));
SELECT pg_temp.assert_eq('S13.24: once DG is also under PAS through D3, LX still does not read p2', $q$SELECT pg_temp.sup_txt()$q$, 'p3:0');
SELECT pg_temp.assert_eq('S13.24: and PAS''s row for LX still does not count it', $q$SELECT pg_temp.fila_txt('PAS')$q$, '0/1/0/0/-/true');
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.capture('S13.24: the pastor schedules with DG while DG is also under him through D3', 'p6', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DG'), p_fecha_hora => now() + interval '1 day')$q$);

RESET ROLE;
SELECT pg_temp.assert_ok('fixture: DG''s D3 servicio is paused', $q$
  UPDATE public.dream_team_servicios SET estado = 'en_pausa' WHERE id = pg_temp.id('sv', 14)$q$);
SELECT pg_temp.assert_eq('S13.24: DG is now in PAS''s line only', $q$SELECT pg_temp.dir_txt('PAS')$q$,
  'CO[Dream Team: ZZ T13b D3], DG[Pastor], DR1[Pastor], DR2[Pastor], MX2[Dream Team: ZZ T13b D3]');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('LX'));
SELECT pg_temp.assert_eq('S13.24: p6 was born through D3 too, so LX keeps reading it now that DG is only in the line', $q$SELECT pg_temp.sup_txt()$q$,
  'p3:0,p6:0');
SELECT pg_temp.assert_eq('S13.24: and PAS''s row for LX counts it', $q$SELECT pg_temp.fila_txt('PAS')$q$, '0/2/0/0/-/true');

-- S13.24: reprogramar, registrar and cancelar keep the stored origin.
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_ok('S13.24: the pastor reprograms p1', $q$
  SELECT public.uno_a_uno_reprogramar((SELECT id FROM t_u13b_ids WHERE k = 'p1'), now() + interval '2 days')$q$);
SELECT pg_temp.assert_ok('S13.24: the pastor records p1 with one acuerdo', $q$
  SELECT public.uno_a_uno_registrar(p_id => (SELECT id FROM t_u13b_ids WHERE k = 'p1'), p_resumen => 'RP1',
           p_acuerdos => '[{"texto": "Acuerdo de p1"}]'::jsonb)$q$);
SELECT pg_temp.assert_ok('S13.24: the pastor cancels p4', $q$
  SELECT public.uno_a_uno_cancelar((SELECT id FROM t_u13b_ids WHERE k = 'p4'))$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('S13.24: p1 was recorded and p4 cancelled', $q$
  SELECT string_agg(i.k || '=' || o.estado, ',' ORDER BY i.k COLLATE "C")
    FROM t_u13b_ids i JOIN public.uno_a_uno o ON o.id = i.id
   WHERE i.k IN ('p1', 'p4')$q$, 'p1=realizado,p4=cancelado');
SELECT pg_temp.assert_eq('S13.24: reprogramar, registrar and cancelar keep the stored origin; p6 was born false', $q$SELECT pg_temp.origen_txt()$q$,
  'f1=false,k1=false,k2=false,k3=false,p1=true,p2=true,p3=false,p4=true,p5=true,p6=false');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('LX'));
SELECT pg_temp.assert_eq('S13.24: LX reads neither the recorded p1 nor its acuerdo', $q$SELECT pg_temp.sup_txt()$q$, 'p3:0,p6:0');
SELECT pg_temp.assert_eq('S13.24: PAS''s row for LX counts neither p1 nor its acuerdo', $q$SELECT pg_temp.fila_txt('PAS')$q$, '0/2/0/0/-/true');
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.24: admin reads every 1:1 and acuerdo', $q$SELECT pg_temp.sup_txt()$q$,
  'f1:1,k1:0,k2:0,k3:1,p1:1,p2:0,p3:0,p4:0,p5:1,p6:0');
SELECT pg_temp.assert_eq('S13.24: PAS''s row for admin counts every 1:1 and acuerdo of PAS', $q$SELECT pg_temp.fila_txt('PAS')$q$,
  '2/3/2/1/Y/false');
SELECT pg_temp.as_persona(pg_temp.a('PA2'));
SELECT pg_temp.assert_eq('S13.24: another pastor reads every 1:1 and acuerdo', $q$SELECT pg_temp.sup_txt()$q$,
  'f1:1,k1:0,k2:0,k3:1,p1:1,p2:0,p3:0,p4:0,p5:1,p6:0');
SELECT pg_temp.assert_eq('S13.24: PAS''s row for another pastor counts every 1:1 and acuerdo of PAS', $q$SELECT pg_temp.fila_txt('PAS')$q$,
  '2/3/2/1/Y/false');

-- S13.24 couples: every context of every participant pair counts.
RESET ROLE;
SELECT pg_temp.assert_ok('fixture: DG also lider in D1 (PSA leads him there); DR1 married to CO (PAS leads CO through D3)', $q$
  INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado)
  VALUES (pg_temp.id('sv', 90), pg_temp.u('DG'), pg_temp.id('eq', 1), pg_temp.id('ro', 5), 'activo');
  INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion)
  VALUES (pg_temp.u('DR1'), pg_temp.u('CO'), 'conyuge')$q$);
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.capture('S13.24: PAS with DG, PSA joins (leads DG through D1)', 'q1', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DG'), p_fecha_hora => now() + interval '3 days')$q$);
SELECT pg_temp.capture('S13.24: PAS alone with DG', 'q2', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DG'), p_fecha_hora => now() + interval '3 days',
           p_con_conyuge_lider => false)$q$);
SELECT pg_temp.capture('S13.24: PAS with DR1, CO joins (PAS leads CO through D3)', 'q3', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DR1'), p_fecha_hora => now() + interval '3 days')$q$);
SELECT pg_temp.capture('S13.24: PAS with DR1 without CO', 'q4', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DR1'), p_fecha_hora => now() + interval '3 days',
           p_con_conyuge_dirigido => false)$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('S13.24/S13.18: a spouse who leads by another role makes it false; without that spouse it is true', $q$
  SELECT string_agg(i.k || '=' || o.por_linea_pastor || ':' ||
           (SELECT count(*) FROM public.uno_a_uno_personas p WHERE p.uno_a_uno_id = o.id), ',' ORDER BY i.k)
    FROM t_u13b_ids i JOIN public.uno_a_uno o ON o.id = i.id WHERE i.k IN ('q1','q2','q3','q4')$q$,
  'q1=false:3,q2=true:2,q3=false:3,q4=true:2');
SELECT pg_temp.assert_ok('cleanup: q1-q4, the D1 servicio of DG and DR1-CO', $q$
  DELETE FROM public.uno_a_uno WHERE id IN (SELECT id FROM t_u13b_ids WHERE k IN ('q1','q2','q3','q4'));
  DELETE FROM t_u13b_ids WHERE k IN ('q1','q2','q3','q4');
  DELETE FROM public.dream_team_servicios WHERE id = pg_temp.id('sv', 90);
  DELETE FROM public.relaciones_usuarios WHERE tipo_relacion = 'conyuge'
     AND usuario1_id = pg_temp.u('DR1') AND usuario2_id = pg_temp.u('CO')$q$);
SET LOCAL ROLE authenticated;

-- S12 / T13b: rango 0 and rol Pastor, before every other rango.
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S12/T13b: a pastor with a line is rango 0 Pastor, also when he directs D3', $q$
  SELECT string_agg(l.label || ':' || x.rango || ':' || x.rol, ', ' ORDER BY l.label COLLATE "C")
    FROM public.uno_a_uno_supervision_lideres() x JOIN t_u13b_labels l ON l.id = x.usuario_id
   WHERE l.label IN ('PA2', 'PAS', 'DG', 'DR1')$q$,
  'DG:1:Director general, DR1:2:Director, PA2:0:Pastor, PAS:0:Pastor');
SELECT pg_temp.assert_eq('S12/T13b: the rango 0 rows come before the directores generales', $q$
  WITH x AS (SELECT * FROM public.uno_a_uno_supervision_lideres() WITH ORDINALITY AS x(usuario_id, nombre, apellido, contextos,
               dirigidos, realizados, agendados, ultimo_realizado, ubicaciones, pareja, rango, rol, acuerdos_pendientes,
               acuerdos_vencidos, dias_esperados, atrasado, fila_id, acuerdos_vencidos_ids, n))
  SELECT ((SELECT max(n) FROM x WHERE rango = 0) < (SELECT min(n) FROM x WHERE rango > 0))::text$q$, 'true');

RESET ROLE;

-- ── S13.20 the line belongs to the pastor role (as postgres) ────────

SELECT pg_temp.assert_ok('fixture: an adjustment for PAS', $q$
  INSERT INTO public.uno_a_uno_linea_pastor (pastor_id, persona_id, incluido) VALUES (pg_temp.u('PAS'), pg_temp.u('MEM'), true)$q$);
SELECT pg_temp.assert_ok('fixture: PAS loses the pastor role', $q$
  DELETE FROM public.usuario_roles ur
   USING public.roles_sistema rs
   WHERE rs.id = ur.rol_id AND rs.nombre_interno = 'pastor' AND ur.usuario_id = pg_temp.u('PAS')$q$);
SELECT pg_temp.assert_eq('S13.20: without the pastor role there is no line, adjustments included', $q$SELECT pg_temp.dir_txt('PAS')$q$,
  'CO[Dream Team: ZZ T13b D3], MX2[Dream Team: ZZ T13b D3]');
SELECT pg_temp.assert_eq('R: relaciones gives exactly dirigidos_de without the role', $q$SELECT pg_temp.rel_distintos()$q$, '0');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('LX'));
SELECT pg_temp.assert_eq('S13.24: after PAS loses the pastor role, LX still reads none of p1, p2, p4, p5', $q$SELECT pg_temp.sup_txt()$q$, 'p3:0,p6:0');
SELECT pg_temp.assert_eq('S13.24: and PAS''s row for LX still does not count them', $q$SELECT pg_temp.fila_txt('PAS')$q$, '0/2/0/0/-/true');
RESET ROLE;

SELECT pg_temp.assert_eq('S13.17: the 1:1s stored by this file (5 recorded without agenda, 5 scheduled)', $q$
  SELECT count(*)::text FROM public.uno_a_uno o WHERE o.creado_por IN (SELECT id FROM t_u13b_labels)$q$, '10');

SELECT count(*) AS failing_cases, coalesce(string_agg(case_name, E'\n'), 'all cases ok') AS detail
  FROM t_u13b_failures;

ROLLBACK;
