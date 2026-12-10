-- T13j (odd/tasks/uno-a-uno.md, S13.26, S13.3, S13.7, S13.24) — the leader
-- panel of «Supervisión» (migration
-- 20261202100000_uno_a_uno_supervision_personas.sql).
--
-- Covers:
--   W  who may call uno_a_uno_supervision_lider and for whom: exactly the rows
--      of uno_a_uno_supervision_lideres. A row for the director above (DIR),
--      the director two levels above (TOP), a GDV leader of the leader (GL),
--      admin (ADM) and a pastor (PAS); no row (never an error) for the leader
--      himself, his spouse, a peer coordinador, a member of his line, someone
--      in the chain who leads nobody, a stranger, no session, an unknown id
--      and null; p_dias 0, 367 and null are 22023 as in
--      uno_a_uno_supervision_lideres.
--   U  a couple who lead the same thing is one unit, as in
--      uno_a_uno_supervision_lideres: either spouse gives the same result for
--      DIR; GL, who has only LID in his chain, gets LID alone (the 1:1 only
--      LSP led is not his to count).
--   L  «lo lidera»: DIR and TOP read DIR only (GL is outside their chain),
--      GL reads himself only, admin and pastor read DIR and GL; the leader of
--      the pastor reads himself.
--   P  the first line: a couple of dirigidos as one entry, each entry with its
--      contexts, its last realizado 1:1 with the unit (an agendado one is not
--      «último»; never = '-'), its acuerdos pendientes (vencidos included) and
--      vencidos: vencido exactly yesterday, not today; oldest first, never
--      before every date. The totals match the row of
--      uno_a_uno_supervision_lideres (people, pendientes, vencidos).
--   C  acuerdos cumplidos of the period against those due in it: due from
--      today - p_dias up to yesterday (today - p_dias in, today - p_dias - 1
--      and today out), descartados out; p_dias 1, 30 and 31.
--   S13.24 for GLP, who leads the pastor PAS, the person PAS leads only
--      through the pastor line (DX) is not in the first line and the 1:1 born
--      through that line counts nowhere; admin reads both.
--   N  nothing written in a 1:1 (resumen, nota privada, celebración, acuerdo
--      text) is in any result.
--   A1 the first line is exactly the people the row counts (uno_a_uno_relaciones):
--      TM, whom LID leads only through The Living Room (uno_a_uno_dirigidos_de
--      has him, uno_a_uno_relaciones does not), is in no result.
--   V  (verifier) admin reads no row for his own spouse (PEER; a pastor does);
--      «lo lidera» never names a leader joined only by a 'Pastor' edge (PAS
--      and PA2 lead DX only through their line: GLP reads PM, admin reads the
--      three); a leader who leads only through the pastor line (PA2, in GLP's
--      chain) gives no row to GLP and one to admin; a couple in the chain with
--      no shared context (K1 in D, K2 in E) stays two units.
--   Cat signature, privileges, security definer with search_path, no PUBLIC
--      execute.
--
-- Same harness as uno-a-uno-configuracion.test.sql. Run against STAGING inside
-- BEGIN…ROLLBACK; the last statement is a SELECT of the failing cases (0 = all
-- ok). Before the migration every case fails (RED) instead of aborting.
--
-- Identities (usuario n = auth n, apellido = label). Equipos: T root; R child
-- of T; A, B, D and E children of R; X root; Experiencia root > The Living
-- Room > «Grupos de Chicas» (GC). Campus CZ is new.
--   1 TOP   director of T (leads DIR)
--   2 DIR   director of R (leads LID, LSP and PEER)
--   3 LID   coordinador of A, married to LSP; Miembro of GDV G1 (GL leads him);
--           lider of GC and of its The Living Room group T1 (leads TM there)
--   4 LSP   coordinador of A, married to LID
--   5 M1    voluntario of A
--   6 M2    voluntario of A
--   7 C1    voluntario of A, married to C2
--   8 C2    voluntario of A
--   9 PEER  coordinador of B, married to ADM
--  10 M3    voluntario of B
--  11 GL    Líder of G1; director of GQ (a root), where LID is lider: GL leads
--           LID in both áreas (since 20261208390000 a GDV link alone opens
--           no Dream Team line)
--  12 ADM   admin, married to PEER
--  13 PAS   pastor, campus CZ; Líder of G2 (PM), Miembro of G3 (GLP leads him)
--  14 PM    Miembro of G2, Líder of G4
--  15 DX    director of X, campus CZ (PAS's and PA2's line by default);
--           Miembro of G4 (PM leads him); Líder of G5 (leads TM there), so
--           GLP, whose chain holds DX in Grupos de Vida only, has a panel of DX
--           (since 20261208390000 DX's Dream Team line X is not GLP's)
--  16 GLP   Líder of G3
--  17 STR   no role
--  18 TM    miembro of The Living Room group T1 (LID leads him only there);
--           Miembro of G5 (DX leads him)
--  19 DXM   voluntario of X
--  20 PA2   pastor, campus CZ (his line is DX); Miembro of G3 (GLP leads him)
--  21 K1    coordinador of D, married to K2
--  22 K2    coordinador of E, married to K1
--  23 KM1   voluntario of D
--  24 KM2   voluntario of E

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_u13j_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_u13j_labels (id uuid PRIMARY KEY, label text NOT NULL, auth_id uuid NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE t_u13j_ids (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
GRANT INSERT, SELECT ON t_u13j_failures TO authenticated, anon;
GRANT SELECT ON t_u13j_labels TO authenticated, anon;
GRANT INSERT, SELECT ON t_u13j_ids TO authenticated, anon;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_u13j_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
    INSERT INTO t_u13j_ids (k, id) VALUES (p_key, v_id);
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
  SELECT format('d3d1310a-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN '8001' WHEN 'us' THEN '8002' WHEN 'sg' THEN '8003'
                       WHEN 'gr' THEN '8005' WHEN 'te' THEN '8006' WHEN 'eq' THEN '8007'
                       WHEN 'ro' THEN '8008' WHEN 'sv' THEN '8009' WHEN 'xx' THEN '800a'
                       WHEN 'ca' THEN '800b' WHEN 'eg' THEN '800c' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.a(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT auth_id FROM t_u13j_labels WHERE label = p_label;
$$;

CREATE OR REPLACE FUNCTION pg_temp.u(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13j_labels WHERE label = p_label;
$$;

CREATE OR REPLACE FUNCTION pg_temp.k(p_key text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13j_ids WHERE k = p_key;
$$;

-- Today in Caracas, the day vencido and the period are measured against.
CREATE OR REPLACE FUNCTION pg_temp.hoy_mas(p_dias int) RETURNS text LANGUAGE sql AS $$
  SELECT to_char((now() AT TIME ZONE 'America/Caracas')::date + p_dias, 'YYYY-MM-DD');
$$;

-- `LABEL+LABEL` of a jsonb list of {id, …}, in its order, '?' for a non-fixture person.
CREATE OR REPLACE FUNCTION pg_temp.etiquetas(p_lista jsonb, p_sep text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(coalesce(l.label, '?'), p_sep ORDER BY x.n), '')
    FROM jsonb_array_elements(p_lista) WITH ORDINALITY AS x(v, n)
    LEFT JOIN t_u13j_labels l ON l.id = (x.v ->> 'id')::uuid;
$$;

-- How many rows the session gets for p_lider.
CREATE OR REPLACE FUNCTION pg_temp.filas(p_lider uuid, p_dias int DEFAULT 30) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT count(*)::text INTO v FROM public.uno_a_uno_supervision_lider(p_lider, p_dias);
  RETURN v;
END;
$$;

-- `LABEL,…` of who leads p_label as the session reads it; 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.lideres_txt(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT pg_temp.etiquetas(x.lideres, ',') INTO v FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_label)) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `LABEL+LABEL[contexto|…]:días desde el último (- = nunca):pendientes:vencidos; …`
-- of the first line of p_label as the session reads it, in its order; 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.personas_txt(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce((SELECT string_agg(pg_temp.etiquetas(e.v -> 'personas', '+')
                                     || '[' || coalesce((SELECT string_agg(c, '|' ORDER BY n)
                                                           FROM jsonb_array_elements_text(e.v -> 'contextos') WITH ORDINALITY AS t(c, n)), '') || ']:'
                                     || coalesce(extract(day FROM now() - (e.v ->> 'ultimo_realizado')::timestamptz)::int::text, '-') || ':'
                                     || (e.v ->> 'acuerdos_pendientes') || ':' || (e.v ->> 'acuerdos_vencidos'),
                                     '; ' ORDER BY e.n)
                     FROM jsonb_array_elements(x.personas) WITH ORDINALITY AS e(v, n)), '')
    INTO v
    FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_label)) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `cumplidos/vencian` of p_label as the session reads it; 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.totales_txt(p_label text, p_dias int DEFAULT 30) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT x.acuerdos_cumplidos || '/' || x.acuerdos_vencian INTO v
    FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_label), p_dias) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- The whole result for p_label as text ('NONE' without a row).
CREATE OR REPLACE FUNCTION pg_temp.crudo(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT string_agg(x::text, '#') INTO v FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_label)) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `personas/pendientes/vencidos` summed over the first line of p_label, and the same three of
-- its uno_a_uno_supervision_lideres row (dirigidos/acuerdos_pendientes/acuerdos_vencidos).
CREATE OR REPLACE FUNCTION pg_temp.cuadre_txt(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT (SELECT sum(jsonb_array_length(e -> 'personas')) || '/' || sum((e ->> 'acuerdos_pendientes')::int) || '/'
                 || sum((e ->> 'acuerdos_vencidos')::int)
            FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_label)) x
            CROSS JOIN jsonb_array_elements(x.personas) e)
         || ' = '
         || (SELECT r.dirigidos || '/' || r.acuerdos_pendientes || '/' || r.acuerdos_vencidos
               FROM public.uno_a_uno_supervision_lideres() r
              WHERE r.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u(p_label))))
    INTO v;
  RETURN v;
END;
$$;

-- Since 20261003110000 new postgres functions carry no PUBLIC EXECUTE, and these helpers run under SET LOCAL ROLE.
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO PUBLIC;

-- Fixtures (as postgres, before any role switch) ----------------------------

SELECT pg_temp.assert_ok('fixture: labels', $q$
  INSERT INTO t_u13j_labels (id, label, auth_id)
  SELECT pg_temp.id('us', n::int), l, pg_temp.id('au', n::int)
    FROM unnest(ARRAY['TOP', 'DIR', 'LID', 'LSP', 'M1', 'M2', 'C1', 'C2', 'PEER', 'M3', 'GL', 'ADM', 'PAS', 'PM',
                      'DX', 'GLP', 'STR', 'TM', 'DXM', 'PA2', 'K1', 'K2', 'KM1', 'KM2']) WITH ORDINALITY AS t(l, n)$q$);

SELECT pg_temp.assert_ok('fixture: auth users', $q$
  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'u13j-' || n || '@example.test', now(),
         '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
    FROM generate_series(1, 24) AS n$q$);

SELECT pg_temp.assert_ok('fixture: usuarios', $q$
  INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
  SELECT l.id, l.auth_id, 'ZZ T13j', l.label, 'u13j-' || n || '@example.test', 'Casado', 'Otro'
    FROM generate_series(1, 24) AS n
    JOIN t_u13j_labels l ON l.id = pg_temp.id('us', n)$q$);

SELECT pg_temp.assert_ok('fixture: four couples', $q$
  INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion) VALUES
    (pg_temp.u('LID'), pg_temp.u('LSP'), 'conyuge'),
    (pg_temp.u('C1'), pg_temp.u('C2'), 'conyuge'),
    (pg_temp.u('ADM'), pg_temp.u('PEER'), 'conyuge'),
    (pg_temp.u('K1'), pg_temp.u('K2'), 'conyuge')$q$);

SELECT pg_temp.assert_ok('fixture: campus CZ', $q$
  INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ T13j CZ', 'ZZT13J1')$q$);
SELECT pg_temp.assert_ok('fixture: PAS, PA2 and DX in campus CZ', $q$
  INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
  SELECT pg_temp.u(t.l), pg_temp.id('ca', 1), true FROM unnest(ARRAY['PAS', 'PA2', 'DX']) AS t(l)$q$);

SELECT pg_temp.assert_ok('fixture: Dream Team equipos', $q$
  INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
    (pg_temp.id('eq', 1), 'dps', NULL,                'ZZ T13j T', true),
    (pg_temp.id('eq', 2), 'dps', pg_temp.id('eq', 1), 'ZZ T13j R', true),
    (pg_temp.id('eq', 3), 'dps', pg_temp.id('eq', 2), 'ZZ T13j A', true),
    (pg_temp.id('eq', 4), 'dps', pg_temp.id('eq', 2), 'ZZ T13j B', true),
    (pg_temp.id('eq', 5), 'dps', NULL,                'ZZ T13j X', true),
    (pg_temp.id('eq', 6), 'dps', pg_temp.id('eq', 2), 'ZZ T13j D', true),
    (pg_temp.id('eq', 7), 'dps', pg_temp.id('eq', 2), 'ZZ T13j E', true)$q$);
-- Experiencia > The Living Room > «Grupos de Chicas», as uno-a-uno-cierres.test.sql builds it:
-- estudiantes_grupos_validar needs that sub-área label under a the_living_room ámbito, and
-- estudiantes_grupo_lideres_validar a rol labelled «lider».
SELECT pg_temp.assert_ok('fixture: The Living Room equipos', $q$
  INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
    (pg_temp.id('eq', 8),  'experiencia',     NULL,                'ZZ T13j Experiencia', true),
    (pg_temp.id('eq', 9),  'the_living_room', pg_temp.id('eq', 8), 'ZZ T13j The Living Room', true),
    (pg_temp.id('eq', 10), 'the_living_room', pg_temp.id('eq', 9), 'Grupos de Chicas', true)$q$);

SELECT pg_temp.assert_ok('fixture: Dream Team roles', $q$
  INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
    (pg_temp.id('ro', 1), pg_temp.id('eq', 1), 'ZZ T13j director T', 'director'),
    (pg_temp.id('ro', 2), pg_temp.id('eq', 2), 'ZZ T13j director R', 'director'),
    (pg_temp.id('ro', 3), pg_temp.id('eq', 3), 'ZZ T13j coordinador A', 'coordinador'),
    (pg_temp.id('ro', 4), pg_temp.id('eq', 3), 'ZZ T13j voluntario A', 'voluntario'),
    (pg_temp.id('ro', 5), pg_temp.id('eq', 4), 'ZZ T13j coordinador B', 'coordinador'),
    (pg_temp.id('ro', 6), pg_temp.id('eq', 4), 'ZZ T13j voluntario B', 'voluntario'),
    (pg_temp.id('ro', 7), pg_temp.id('eq', 5), 'ZZ T13j director X', 'director'),
    (pg_temp.id('ro', 8), pg_temp.id('eq', 6), 'ZZ T13j coordinador D', 'coordinador'),
    (pg_temp.id('ro', 9), pg_temp.id('eq', 6), 'ZZ T13j voluntario D', 'voluntario'),
    (pg_temp.id('ro', 10), pg_temp.id('eq', 7), 'ZZ T13j coordinador E', 'coordinador'),
    (pg_temp.id('ro', 11), pg_temp.id('eq', 7), 'ZZ T13j voluntario E', 'voluntario'),
    (pg_temp.id('ro', 12), pg_temp.id('eq', 5), 'ZZ T13j voluntario X', 'voluntario'),
    (pg_temp.id('ro', 13), pg_temp.id('eq', 10), 'lider', 'lider')$q$);

SELECT pg_temp.assert_ok('fixture: Dream Team servicios', $q$
  INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
    (pg_temp.id('sv', 1),  pg_temp.u('TOP'),  pg_temp.id('eq', 1), pg_temp.id('ro', 1), 'activo'),
    (pg_temp.id('sv', 2),  pg_temp.u('DIR'),  pg_temp.id('eq', 2), pg_temp.id('ro', 2), 'activo'),
    (pg_temp.id('sv', 3),  pg_temp.u('LID'),  pg_temp.id('eq', 3), pg_temp.id('ro', 3), 'activo'),
    (pg_temp.id('sv', 4),  pg_temp.u('LSP'),  pg_temp.id('eq', 3), pg_temp.id('ro', 3), 'activo'),
    (pg_temp.id('sv', 5),  pg_temp.u('M1'),   pg_temp.id('eq', 3), pg_temp.id('ro', 4), 'activo'),
    (pg_temp.id('sv', 6),  pg_temp.u('M2'),   pg_temp.id('eq', 3), pg_temp.id('ro', 4), 'activo'),
    (pg_temp.id('sv', 7),  pg_temp.u('C1'),   pg_temp.id('eq', 3), pg_temp.id('ro', 4), 'activo'),
    (pg_temp.id('sv', 8),  pg_temp.u('C2'),   pg_temp.id('eq', 3), pg_temp.id('ro', 4), 'activo'),
    (pg_temp.id('sv', 9),  pg_temp.u('PEER'), pg_temp.id('eq', 4), pg_temp.id('ro', 5), 'activo'),
    (pg_temp.id('sv', 10), pg_temp.u('M3'),   pg_temp.id('eq', 4), pg_temp.id('ro', 6), 'activo'),
    (pg_temp.id('sv', 11), pg_temp.u('DX'),   pg_temp.id('eq', 5), pg_temp.id('ro', 7), 'activo'),
    (pg_temp.id('sv', 12), pg_temp.u('K1'),   pg_temp.id('eq', 6), pg_temp.id('ro', 8), 'activo'),
    (pg_temp.id('sv', 13), pg_temp.u('KM1'),  pg_temp.id('eq', 6), pg_temp.id('ro', 9), 'activo'),
    (pg_temp.id('sv', 14), pg_temp.u('K2'),   pg_temp.id('eq', 7), pg_temp.id('ro', 10), 'activo'),
    (pg_temp.id('sv', 15), pg_temp.u('KM2'),  pg_temp.id('eq', 7), pg_temp.id('ro', 11), 'activo'),
    (pg_temp.id('sv', 16), pg_temp.u('DXM'),  pg_temp.id('eq', 5), pg_temp.id('ro', 12), 'activo'),
    (pg_temp.id('sv', 17), pg_temp.u('LID'),  pg_temp.id('eq', 10), pg_temp.id('ro', 13), 'activo')$q$);

-- GL leads LID in Dream Team too, so the GL cases read LID's Dream Team line
-- through the same área (odd/tasks/uno-a-uno-por-area.md, S2).
SELECT pg_temp.assert_ok('fixture: GL directs GQ, where LID is lider', $q$
  INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
    (pg_temp.id('eq', 11), 'dps', NULL, 'ZZ T13j GQ', true);
  INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
    (pg_temp.id('ro', 14), pg_temp.id('eq', 11), 'ZZ T13j director GQ', 'director'),
    (pg_temp.id('ro', 15), pg_temp.id('eq', 11), 'ZZ T13j lider GQ', 'lider');
  INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
    (pg_temp.id('sv', 18), pg_temp.u('GL'),  pg_temp.id('eq', 11), pg_temp.id('ro', 14), 'activo'),
    (pg_temp.id('sv', 19), pg_temp.u('LID'), pg_temp.id('eq', 11), pg_temp.id('ro', 15), 'activo')$q$);

SELECT pg_temp.assert_ok('fixture: The Living Room group T1', $q$
  INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio, activo) VALUES
    (pg_temp.id('eg', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 10), 'ZZ T13j T1', NULL, true)$q$);
SELECT pg_temp.assert_ok('fixture: LID leads T1', $q$
  INSERT INTO public.estudiantes_grupo_lideres (grupo_id, servicio_id, desde, hasta) VALUES
    (pg_temp.id('eg', 1), pg_temp.id('sv', 17), timestamptz '2026-01-01 12:00+00', NULL)$q$);
SELECT pg_temp.assert_ok('fixture: TM is a miembro of T1', $q$
  INSERT INTO public.estudiantes_grupo_miembros (grupo_id, persona_id, estado, activo) VALUES
    (pg_temp.id('eg', 1), pg_temp.u('TM'), 'miembro', true)$q$);

SELECT pg_temp.assert_ok('fixture: an active temporada', $q$
  INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado)
  VALUES (pg_temp.id('te', 1), 'ZZ T13j activa', '2026-01-01', '2027-12-31', true, 'activa')$q$);
SELECT pg_temp.assert_ok('fixture: a segmento', $q$
  INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ T13j S1')$q$);
SELECT pg_temp.assert_ok('fixture: GDV groups G1, G2, G3, G4, G5', $q$
  INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado)
  SELECT pg_temp.id('gr', n), 'ZZ T13j G' || n, pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false
    FROM generate_series(1, 5) AS n$q$);
SELECT pg_temp.assert_ok('fixture: G1 (GL leads LID), G2 (PAS leads PM), G3 (GLP leads PAS and PA2), G4 (PM leads DX), G5 (DX leads TM)', $q$
  INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado)
  SELECT pg_temp.id('gr', x.g), pg_temp.u(x.l), x.rol::public.enum_rol_grupo, NULL, 'activo'
    FROM (VALUES (1, 'GL', 'Líder'), (1, 'LID', 'Miembro'),
                 (2, 'PAS', 'Líder'), (2, 'PM', 'Miembro'),
                 (3, 'GLP', 'Líder'), (3, 'PAS', 'Miembro'), (3, 'PA2', 'Miembro'),
                 (4, 'PM', 'Líder'), (4, 'DX', 'Miembro'),
                 (5, 'DX', 'Líder'), (5, 'TM', 'Miembro')) AS x(g, l, rol)$q$);

SELECT pg_temp.assert_ok('fixture: ADM admin, PAS and PA2 pastors', $q$
  INSERT INTO public.usuario_roles (usuario_id, rol_id)
  SELECT pg_temp.u(x.l), rs.id
    FROM (VALUES ('ADM', 'admin'), ('PAS', 'pastor'), ('PA2', 'pastor')) AS x(l, rol)
    JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol
  ON CONFLICT DO NOTHING$q$);

-- The structure the cases rely on (as postgres).
SELECT pg_temp.assert_eq('fixture: LID and LSP lead M1, M2, C1 and C2; DIR leads K1, K2, LID, LSP and PEER; PAS leads DX through his line and PM', $q$
  SELECT string_agg(l.label || '>' || d.label || ':' || r.contexto, ', ' ORDER BY l.label COLLATE "C", d.label COLLATE "C")
    FROM public.uno_a_uno_relaciones() r
    JOIN t_u13j_labels l ON l.id = r.lider_id
    JOIN t_u13j_labels d ON d.id = r.dirigido_id
   WHERE l.label IN ('DIR', 'LID', 'LSP', 'PAS')$q$,
  'DIR>K1:Dream Team: ZZ T13j D, DIR>K2:Dream Team: ZZ T13j E, '
  || 'DIR>LID:Dream Team: ZZ T13j A, DIR>LSP:Dream Team: ZZ T13j A, DIR>PEER:Dream Team: ZZ T13j B, '
  || 'LID>C1:Dream Team: ZZ T13j A, LID>C2:Dream Team: ZZ T13j A, LID>M1:Dream Team: ZZ T13j A, LID>M2:Dream Team: ZZ T13j A, '
  || 'LSP>C1:Dream Team: ZZ T13j A, LSP>C2:Dream Team: ZZ T13j A, LSP>M1:Dream Team: ZZ T13j A, LSP>M2:Dream Team: ZZ T13j A, '
  || 'PAS>DX:Pastor, PAS>PM:GDV: ZZ T13j G2');
SELECT pg_temp.assert_eq('fixture: DX leads DXM and is led by PM, and through the pastor line by PA2 (and PAS); K1 and K2 lead through different equipos', $q$
  SELECT string_agg(l.label || '>' || d.label || ':' || r.contexto, ', ' ORDER BY l.label COLLATE "C", d.label COLLATE "C")
    FROM public.uno_a_uno_relaciones() r
    JOIN t_u13j_labels l ON l.id = r.lider_id
    JOIN t_u13j_labels d ON d.id = r.dirigido_id
   WHERE l.label IN ('DX', 'K1', 'K2', 'PA2', 'PM')$q$,
  'DX>DXM:Dream Team: ZZ T13j X, DX>TM:GDV: ZZ T13j G5, K1>KM1:Dream Team: ZZ T13j D, K2>KM2:Dream Team: ZZ T13j E, '
  || 'PA2>DX:Pastor, PM>DX:GDV: ZZ T13j G4');
SELECT pg_temp.assert_eq('fixture/A1: LID leads TM through The Living Room in dirigidos_de, never in relaciones', $q$
  SELECT (SELECT array_to_string(d.contextos, '|') FROM public.uno_a_uno_dirigidos_de(pg_temp.u('LID')) d
           WHERE d.usuario_id = pg_temp.u('TM')) || '/'
      || (SELECT count(*) FROM public.uno_a_uno_relaciones() r
           WHERE r.lider_id = pg_temp.u('LID') AND r.dirigido_id = pg_temp.u('TM'))$q$, 'Estudiantes: ZZ T13j T1/0');
SELECT pg_temp.assert_eq('fixture/V: PA2 is in the chain of GLP', $q$
  SELECT count(*)::text FROM public.uno_a_uno_supervisados_de(pg_temp.u('GLP')) s WHERE s.usuario_id = pg_temp.u('PA2')$q$, '1');

-- ── Cat. catalog (as postgres) ──────────────────────────────────────

SELECT pg_temp.assert_eq('Cat: signature, result, privileges (anon/authenticated/service_role), definer and search_path', $q$
  SELECT pg_get_function_arguments(p.oid) || ' -> ' || pg_get_function_result(p.oid) || ' : '
      || has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/'
      || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/'
      || has_function_privilege('service_role', p.oid, 'EXECUTE')::text || '/'
      || p.prosecdef::text || '/' || coalesce(array_to_string(p.proconfig, ';'), '-')
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'uno_a_uno_supervision_lider'$q$,
  -- T13l (20261204100000) appends p_fila and the column uno_a_uno_ids.
  'p_lider uuid, p_dias integer DEFAULT 30, p_fila text DEFAULT NULL::text -> TABLE(lideres jsonb, personas jsonb, acuerdos_cumplidos integer, '
  || 'acuerdos_vencian integer, uno_a_uno_ids uuid[]) : false/true/true/true/search_path=public');

SELECT pg_temp.assert_eq('Cat: no PUBLIC execute', $q$
  SELECT count(*)::text
    FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'uno_a_uno_supervision_lider'
     AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'$q$, '0');

-- ── The 1:1s (as each leader) ───────────────────────────────────────

SET LOCAL ROLE authenticated;

-- LID alone with M1, 40 days ago: vencido yesterday (a), due today (b), no date (c), and every text written.
SELECT pg_temp.as_persona(pg_temp.a('LID'));
SELECT pg_temp.capture('fixture: LID with M1 forty days ago', 'u1', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('M1'), p_fecha_hora => now() - interval '40 days',
           p_resumen => 'R-SECRETO-1', p_nota_privada => 'NP-SECRETO-1', p_celebracion => 'CEL-SECRETO-1',
           p_acuerdos => jsonb_build_array(
             jsonb_build_object('texto', 'AC-SECRETO-a', 'fecha_limite', pg_temp.hoy_mas(-1)),
             jsonb_build_object('texto', 'AC-SECRETO-b', 'fecha_limite', pg_temp.hoy_mas(0)),
             jsonb_build_object('texto', 'AC-SECRETO-c')),
           p_con_conyuge_lider => false)$q$);
-- LID alone with M1, 10 days ago: due today - 30 (d, cumplido), today - 31 (e, cumplido),
-- today - 5 (f, descartado), today - 2 (g, pendiente).
SELECT pg_temp.capture('fixture: LID with M1 ten days ago', 'u2', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('M1'), p_fecha_hora => now() - interval '10 days', p_resumen => 'R-SECRETO-2',
           p_acuerdos => jsonb_build_array(
             jsonb_build_object('texto', 'AC-SECRETO-d', 'fecha_limite', pg_temp.hoy_mas(-30)),
             jsonb_build_object('texto', 'AC-SECRETO-e', 'fecha_limite', pg_temp.hoy_mas(-31)),
             jsonb_build_object('texto', 'AC-SECRETO-f', 'fecha_limite', pg_temp.hoy_mas(-5)),
             jsonb_build_object('texto', 'AC-SECRETO-g', 'fecha_limite', pg_temp.hoy_mas(-2))),
           p_con_conyuge_lider => false)$q$);
-- LID and LSP with C1 and C2 (both couples join), 20 days ago: due today - 3 (h, cumplido).
SELECT pg_temp.capture('fixture: LID and LSP with C1 and C2 twenty days ago', 'u3', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('C1'), p_fecha_hora => now() - interval '20 days', p_resumen => 'R-SECRETO-3',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'AC-SECRETO-h', 'fecha_limite', pg_temp.hoy_mas(-3))))$q$);
-- LID alone with M2, scheduled in two days: not a «último».
SELECT pg_temp.capture('fixture: LID schedules M2', 'u4', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('M2'), p_fecha_hora => now() + interval '2 days',
                                  p_con_conyuge_lider => false)$q$);
SELECT pg_temp.capture('fixture: acuerdo d', 'd', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.texto = 'AC-SECRETO-d'$q$);
SELECT pg_temp.capture('fixture: acuerdo e', 'e', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.texto = 'AC-SECRETO-e'$q$);
SELECT pg_temp.capture('fixture: acuerdo f', 'f', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.texto = 'AC-SECRETO-f'$q$);
SELECT pg_temp.capture('fixture: acuerdo h', 'h', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.texto = 'AC-SECRETO-h'$q$);
SELECT pg_temp.assert_ok('fixture: d cumplido', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('d'), 'cumplido')$q$);
SELECT pg_temp.assert_ok('fixture: e cumplido', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('e'), 'cumplido')$q$);
SELECT pg_temp.assert_ok('fixture: f descartado', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('f'), 'descartado', 'MOTIVO-SECRETO')$q$);
SELECT pg_temp.assert_ok('fixture: h cumplido', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('h'), 'cumplido')$q$);

-- LSP alone with M2, 15 days ago: due today - 4 (i, pendiente).
SELECT pg_temp.as_persona(pg_temp.a('LSP'));
SELECT pg_temp.capture('fixture: LSP with M2 fifteen days ago', 'u5', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('M2'), p_fecha_hora => now() - interval '15 days', p_resumen => 'R-SECRETO-5',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'AC-SECRETO-i', 'fecha_limite', pg_temp.hoy_mas(-4))),
           p_con_conyuge_lider => false)$q$);

-- PAS with DX (only through his line), 3 days ago: due yesterday (j, pendiente).
-- PAS with PM (GDV), 5 days ago: due today - 2 (k, cumplido).
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.capture('fixture: PAS with DX three days ago', 'p1', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('DX'), p_fecha_hora => now() - interval '3 days', p_resumen => 'R-SECRETO-P1',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'AC-SECRETO-j', 'fecha_limite', pg_temp.hoy_mas(-1))))$q$);
SELECT pg_temp.capture('fixture: PAS with PM five days ago', 'p2', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(
           p_dirigido_id => pg_temp.u('PM'), p_fecha_hora => now() - interval '5 days', p_resumen => 'R-SECRETO-P2',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'AC-SECRETO-k', 'fecha_limite', pg_temp.hoy_mas(-2))))$q$);
SELECT pg_temp.capture('fixture: acuerdo k', 'kk', $q$SELECT m.id FROM public.mis_acuerdos() m WHERE m.texto = 'AC-SECRETO-k'$q$);
SELECT pg_temp.assert_ok('fixture: k cumplido', $q$SELECT public.uno_a_uno_acuerdo_estado(pg_temp.k('kk'), 'cumplido')$q$);

RESET ROLE;
SELECT pg_temp.assert_eq('fixture: the 1:1 with DX was born through the pastor line, the one with PM was not', $q$
  SELECT (SELECT o.por_linea_pastor FROM public.uno_a_uno o WHERE o.id = pg_temp.k('p1')) || '/'
      || (SELECT o.por_linea_pastor FROM public.uno_a_uno o WHERE o.id = pg_temp.k('p2'))$q$, 'true/false');
SELECT pg_temp.assert_eq('fixture: who sits on each side of u3 (both couples) and u5 (LSP alone)', $q$
  SELECT string_agg(i.k || ':' || l.label || '=' || p.lado, ', ' ORDER BY i.k, l.label COLLATE "C")
    FROM t_u13j_ids i
    JOIN public.uno_a_uno_personas p ON p.uno_a_uno_id = i.id
    JOIN t_u13j_labels l ON l.id = p.usuario_id
   WHERE i.k IN ('u3', 'u5')$q$,
  'u3:C1=dirigido, u3:C2=dirigido, u3:LID=lider, u3:LSP=lider, u5:LSP=lider, u5:M2=dirigido');
SET LOCAL ROLE authenticated;

-- ── W. who may call it and for whom ─────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('DIR'));
SELECT pg_temp.assert_eq('W: the director above reads one row for LID', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '1');
SELECT pg_temp.assert_eq('W: the director above reads one row for PEER', $q$SELECT pg_temp.filas(pg_temp.u('PEER'))$q$, '1');
SELECT pg_temp.assert_eq('W: someone of his chain who leads nobody (M1) gives no row', $q$SELECT pg_temp.filas(pg_temp.u('M1'))$q$, '0');
SELECT pg_temp.assert_eq('W: himself gives no row', $q$SELECT pg_temp.filas(pg_temp.u('DIR'))$q$, '0');
SELECT pg_temp.assert_eq('W: an unknown id gives no row', $q$SELECT pg_temp.filas(pg_temp.id('xx', 1))$q$, '0');
SELECT pg_temp.assert_eq('W: null gives no row', $q$SELECT pg_temp.filas(NULL)$q$, '0');
SELECT pg_temp.assert_raises('W: p_dias 0 is refused', $q$SELECT pg_temp.filas(pg_temp.u('LID'), 0)$q$, '22023');
SELECT pg_temp.assert_raises('W: p_dias 367 is refused', $q$SELECT pg_temp.filas(pg_temp.u('LID'), 367)$q$, '22023');
SELECT pg_temp.assert_raises('W: p_dias null is refused', $q$SELECT pg_temp.filas(pg_temp.u('LID'), NULL)$q$, '22023');
SELECT pg_temp.assert_eq('W: p_dias 1 and 366 are taken', $q$
  SELECT pg_temp.filas(pg_temp.u('LID'), 1) || ',' || pg_temp.filas(pg_temp.u('LID'), 366)$q$, '1,1');

SELECT pg_temp.as_persona(pg_temp.a('TOP'));
SELECT pg_temp.assert_eq('W: the director two levels above reads one row for LID', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '1');
SELECT pg_temp.as_persona(pg_temp.a('GL'));
SELECT pg_temp.assert_eq('W: the GDV leader of LID reads one row for LID', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '1');
SELECT pg_temp.assert_eq('W: the GDV leader of LID reads no row for LSP (not in his chain)', $q$SELECT pg_temp.filas(pg_temp.u('LSP'))$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('W: admin reads one row for LID', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '1');
SELECT pg_temp.assert_eq('W: admin reads no row for someone who leads nobody (M1)', $q$SELECT pg_temp.filas(pg_temp.u('M1'))$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_eq('W: a pastor reads one row for LID', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '1');
SELECT pg_temp.assert_eq('W: a pastor reads no row for himself', $q$SELECT pg_temp.filas(pg_temp.u('PAS'))$q$, '0');

SELECT pg_temp.as_persona(pg_temp.a('LID'));
SELECT pg_temp.assert_eq('W: the leader himself gives no row', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '0');
SELECT pg_temp.assert_eq('W: the leader''s spouse gives no row', $q$SELECT pg_temp.filas(pg_temp.u('LSP'))$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('PEER'));
SELECT pg_temp.assert_eq('W: a peer coordinador gives no row', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('M1'));
SELECT pg_temp.assert_eq('W: a member of the line gives no row', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('STR'));
SELECT pg_temp.assert_eq('W: a stranger gives no row', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '0');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_eq('W: no session gives no row', $q$SELECT pg_temp.filas(pg_temp.u('LID'))$q$, '0');

-- ── L. «lo lidera» ──────────────────────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('DIR'));
SELECT pg_temp.assert_eq('L: the director above reads himself, not GL (outside his chain)', $q$SELECT pg_temp.lideres_txt('LID')$q$, 'DIR');
SELECT pg_temp.as_persona(pg_temp.a('TOP'));
SELECT pg_temp.assert_eq('L: two levels above reads DIR, who is in his chain, not himself nor GL', $q$SELECT pg_temp.lideres_txt('LID')$q$, 'DIR');
SELECT pg_temp.as_persona(pg_temp.a('GL'));
SELECT pg_temp.assert_eq('L: the GDV leader reads himself, not DIR (outside his chain)', $q$SELECT pg_temp.lideres_txt('LID')$q$, 'GL');
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('L: admin reads everybody who leads the couple', $q$SELECT pg_temp.lideres_txt('LID')$q$, 'DIR,GL');
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_eq('L: a pastor reads everybody who leads the couple', $q$SELECT pg_temp.lideres_txt('LID')$q$, 'DIR,GL');
SELECT pg_temp.as_persona(pg_temp.a('GLP'));
SELECT pg_temp.assert_eq('L: the leader of the pastor reads himself', $q$SELECT pg_temp.lideres_txt('PAS')$q$, 'GLP');

-- ── P / U. the first line ───────────────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('DIR'));
SELECT pg_temp.assert_eq('P/U: the couple LID and LSP: C1 and C2 as one entry, oldest last 1:1 first, M2 through LSP, M1 vencido yesterday and not today', $q$
  SELECT pg_temp.personas_txt('LID')$q$,
  'C1+C2[Dream Team: ZZ T13j A]:20:0:0; M2[Dream Team: ZZ T13j A]:15:1:1; M1[Dream Team: ZZ T13j A]:10:4:2');
SELECT pg_temp.assert_eq('U: either spouse of the couple gives the same result', $q$
  SELECT (pg_temp.crudo('LID') = pg_temp.crudo('LSP'))::text$q$, 'true');
SELECT pg_temp.assert_eq('P: the first line adds up to the row of uno_a_uno_supervision_lideres (people/pendientes/vencidos)', $q$
  SELECT pg_temp.cuadre_txt('LID')$q$, '4/5/3 = 4/5/3');

SELECT pg_temp.as_persona(pg_temp.a('GL'));
SELECT pg_temp.assert_eq('U/P: GL has LID alone: the 1:1 only LSP led does not count, and a scheduled one is not «último» (never first)', $q$
  SELECT pg_temp.personas_txt('LID')$q$,
  'M2[Dream Team: ZZ T13j A]:-:0:0; C1+C2[Dream Team: ZZ T13j A]:20:0:0; M1[Dream Team: ZZ T13j A]:10:4:2');

SELECT pg_temp.as_persona(pg_temp.a('DIR'));
SELECT pg_temp.assert_eq('P: PEER''s line has M3, never 1:1', $q$SELECT pg_temp.personas_txt('PEER')$q$, 'M3[Dream Team: ZZ T13j B]:-:0:0');

-- ── C. cumplidos of the period ──────────────────────────────────────
-- Due in [today - p_dias, today): a (-1), d (-30, cumplido), g (-2), h (-3, cumplido), i (-4);
-- out: b (today), e (-31, cumplido), c (no date), f (-5, descartado).

SELECT pg_temp.assert_eq('C: 30 days: d and h cumplidos of a, d, g, h, i', $q$SELECT pg_temp.totales_txt('LID')$q$, '2/5');
SELECT pg_temp.assert_eq('C: 31 days takes e (today - 31)', $q$SELECT pg_temp.totales_txt('LID', 31)$q$, '3/6');
SELECT pg_temp.assert_eq('C: 1 day is yesterday only (a), never today (b)', $q$SELECT pg_temp.totales_txt('LID', 1)$q$, '0/1');
SELECT pg_temp.as_persona(pg_temp.a('GL'));
SELECT pg_temp.assert_eq('C: GL, with LID alone, does not count i (LSP''s 1:1)', $q$SELECT pg_temp.totales_txt('LID')$q$, '2/4');

-- ── S13.24 the pastor line ──────────────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('GLP'));
SELECT pg_temp.assert_eq('S13.24: the leader of the pastor reads PM only, never DX (only through the pastor line)', $q$
  SELECT pg_temp.personas_txt('PAS')$q$, 'PM[GDV: ZZ T13j G2]:5:0:0');
SELECT pg_temp.assert_eq('S13.24: the 1:1 born through the pastor line counts nowhere for him', $q$SELECT pg_temp.totales_txt('PAS')$q$, '1/1');
SELECT pg_temp.assert_eq('S13.24: nothing of DX in his whole result', $q$
  SELECT (position(pg_temp.u('DX')::text IN pg_temp.crudo('PAS')) = 0)::text$q$, 'true');
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.24: admin reads DX with its Pastor context and its 1:1', $q$
  SELECT pg_temp.personas_txt('PAS')$q$, 'PM[GDV: ZZ T13j G2]:5:0:0; DX[Pastor]:3:1:1');
SELECT pg_temp.assert_eq('S13.24: admin counts the acuerdo of that 1:1', $q$SELECT pg_temp.totales_txt('PAS')$q$, '1/2');

-- ── N. nothing written in a 1:1 ─────────────────────────────────────

SELECT pg_temp.assert_eq('N: no resumen, nota privada, celebración, motivo nor acuerdo text for admin (LID, PAS)', $q$
  SELECT (pg_temp.crudo('LID') NOT LIKE '%SECRETO%' AND pg_temp.crudo('PAS') NOT LIKE '%SECRETO%'
          AND pg_temp.crudo('LID') <> 'NONE' AND pg_temp.crudo('PAS') <> 'NONE')::text$q$, 'true');
SELECT pg_temp.as_persona(pg_temp.a('DIR'));
SELECT pg_temp.assert_eq('N: nor for the director above', $q$
  SELECT (pg_temp.crudo('LID') NOT LIKE '%SECRETO%' AND pg_temp.crudo('LID') <> 'NONE')::text$q$, 'true');

-- ── A1. only the people the row counts ─────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('DIR'));
SELECT pg_temp.assert_eq('A1: TM (The Living Room only) is not in LID''s panel for the director above', $q$
  SELECT (position(pg_temp.u('TM')::text IN pg_temp.crudo('LID')) = 0 AND pg_temp.crudo('LID') <> 'NONE')::text$q$, 'true');
SELECT pg_temp.as_persona(pg_temp.a('GL'));
SELECT pg_temp.assert_eq('A1: nor for the GDV leader, and the list still adds up to the row', $q$
  SELECT (position(pg_temp.u('TM')::text IN pg_temp.crudo('LID')) = 0)::text || '#' || pg_temp.cuadre_txt('LID')$q$,
  'true#4/4/2 = 4/4/2');
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('A1: nor for admin', $q$
  SELECT (position(pg_temp.u('TM')::text IN pg_temp.crudo('LID')) = 0 AND pg_temp.crudo('LID') <> 'NONE')::text$q$, 'true');

-- ── V. the verifier's rules ─────────────────────────────────────────

SELECT pg_temp.assert_eq('V: admin reads no row for his own spouse (PEER)', $q$SELECT pg_temp.filas(pg_temp.u('PEER'))$q$, '0');
SELECT pg_temp.assert_eq('V: admin reads every leader of DX, through the pastor line too', $q$SELECT pg_temp.lideres_txt('DX')$q$, 'PA2,PAS,PM');
SELECT pg_temp.assert_eq('V: admin reads a row for PA2, who leads only through the pastor line', $q$SELECT pg_temp.filas(pg_temp.u('PA2'))$q$, '1');
SELECT pg_temp.as_persona(pg_temp.a('PAS'));
SELECT pg_temp.assert_eq('V: a pastor reads the row of PEER, whose spouse is the admin', $q$SELECT pg_temp.filas(pg_temp.u('PEER'))$q$, '1');
SELECT pg_temp.as_persona(pg_temp.a('GLP'));
SELECT pg_temp.assert_eq('V: «lo lidera» of DX names PM, never PAS nor PA2 (only a Pastor edge)', $q$SELECT pg_temp.lideres_txt('DX')$q$, 'PM');
SELECT pg_temp.assert_eq('V: PA2, in his chain but leading only through the pastor line, gives no row', $q$SELECT pg_temp.filas(pg_temp.u('PA2'))$q$, '0');
SELECT pg_temp.as_persona(pg_temp.a('DIR'));
SELECT pg_temp.assert_eq('V: K1 and K2, a couple with no shared context, stay two units', $q$
  SELECT pg_temp.personas_txt('K1') || ' # ' || pg_temp.personas_txt('K2')$q$,
  'KM1[Dream Team: ZZ T13j D]:-:0:0 # KM2[Dream Team: ZZ T13j E]:-:0:0');
SELECT pg_temp.assert_eq('V: K1''s panel adds up to his own row, not a couple row', $q$SELECT pg_temp.cuadre_txt('K1')$q$, '1/0/0 = 1/0/0');

RESET ROLE;

SELECT count(*) AS failing_cases, coalesce(string_agg(case_name, E'\n'), 'all cases ok') AS detail
  FROM t_u13j_failures;

ROLLBACK;
