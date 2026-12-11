-- T13l (odd/tasks/uno-a-uno.md, S13.29, S13.24, S13.26, S13.7) — in
-- «Supervisión» a row is one cargo, not the sum of everything a person leads
-- (migration 20261204100000_uno_a_uno_supervision_cargos.sql).
--
-- Covers:
--   F  the filas: JG and ML, spouses and both pastors with the same line, JG
--      also director general and ML also director of a dirección, are three
--      filas: «JG+ML» (Pastor), «JG» (Director general) and «ML» (Dream
--      Team); P1 and P2, who lead the same group and nothing else, are one
--      fila (as T11); K1 and K2, spouses with nothing in common, are two (as
--      T11); SL, one person with several cargos, is one fila (as T12); Q1 and
--      Q2 lead D together and Q2 alone leads E: «Q1+Q2» and «Q2». Each
--      fila's contexts, dirigidos (distinct people of its contexts), rango and
--      rol; the contexts of a person are split, never repeated, and together
--      are what the person leads; the order (rango, then longest without a
--      1:1).
--   C  the counts of each fila and «counted once»: a 1:1 JG and ML held
--      together with someone only ML leads counts in ML's fila; a 1:1 with
--      someone two filas lead (H1: the pastor line and ML's Dream Team)
--      counts in the fila of higher rango; a 1:1 with someone no fila leads
--      counts in the own fila of who held it; the realizados of JG's and ML's
--      filas add up to their 1:1s; acuerdos, último, atrasado and the
--      expected days per fila.
--   U  ubicaciones per fila: the places that give its contexts (none for
--      'Pastor'); Q2's two places split between «Q1+Q2» and «Q2».
--   I  fila_id: ids ascending joined by '+', the same for every p_dias and
--      every caller, unique over the whole result, unchanged when a fila
--      gains a context.
--   P  the panel per fila (uno_a_uno_supervision_lider with p_fila): its
--      first line, «lo lidera» and cumplidos of that fila, adding up to its
--      row; p_lider outside the fila, an unknown fila and no fila; without
--      p_fila the panel is the whole unit as before (either spouse the same).
--   W  who sees what does not change: the leader of a pastor (LP) reads JG's
--      own fila only, never ML, the 'Pastor' context nor the 1:1 born through
--      the pastor line; a supervisor who is not a pastor (TD) reads «Q1+Q2»
--      and «Q2»; a peer, a member, a stranger and no session read nothing;
--      admin and a pastor read every fila; a spouse never reads their own
--      nor their spouse's filas.
--   N  nothing written in a 1:1 is in any panel.
--   B1 (verifier) a 1:1 counts once per group of filas that share a person of
--      its leader side: K1 and K2, spouses with nothing in common (two filas),
--      both count the 1:1 K1 held with KM1 when K2 joined it (KM1 is also
--      K2's voluntario): realizados 1, not atrasado, and the 1:1 in both
--      panels.
--   B2 (verifier) uno_a_uno_ids of the panel: the ids of exactly the 1:1s its
--      fila counts (every 1:1 of the unit without p_fila), never one with
--      por_linea_pastor for a caller who is not admin nor pastor, and no row
--      for a fila the caller cannot see.
--   S13.30/S13.31 a 1:1 JG and ML held together with someone each leads by
--      their own cargo counts in both own filas, and its overdue acuerdo is
--      in the acuerdos_vencidos_ids of both, once in their union; every fila
--      lists as many distinct ids as its acuerdos_vencidos.
--   Cat signatures, privileges, security definer with search_path, one
--      definition each, no PUBLIC execute, the internal function closed.
--
-- Same harness as uno-a-uno-supervision-personas.test.sql. Run against
-- STAGING inside BEGIN…ROLLBACK; the last statement is a SELECT of the
-- failing cases (0 = all ok). Before the migration every case fails (RED)
-- instead of aborting.
--
-- Identities (usuario n = auth n, apellido = label). Campus CZ is new, so the
-- pastors' default line holds fixtures only. Equipos: EXP, RT, RX and TK
-- roots; AR1 and AR2 children of EXP; D, E and F children of TK. Segmentos
-- S1, S2, S3; groups G1, G2, G3, G4, G9 in S3.
--   1 JG   pastor, campus CZ, director general of S1, Miembro of G9; married to ML
--   2 ML   pastor, campus CZ, director of EXP
--   3 DE1  director de etapa of S1      4 DE2  director de etapa of S1
--   5 H1   coordinador of AR1 and director of RT, campus CZ (in both lines)
--   6 H2   coordinador of AR2
--   7 R1   director of RX, campus CZ (in both lines)
--   8 DG2  director general of S2, campus CZ (in both lines; JG's peer)
--   9 P1, 10 P2  married, both Líder of G1   11 PM  Miembro of G1
--  12 TD   director of TK
--  13 Q1   coordinador of D, married to Q2   14 Q2  coordinador of D and of E
--  15 QM1  voluntario of D                   16 QM2 voluntario of E
--  17 SL   Líder of G2 and coordinador of F  18 SM1 Miembro of G2  19 FV1 voluntario of F
--  20 K1   Líder of G3, married to K2        21 K2  Líder of G4
--  22 KM1  Miembro of G3                     23 KM2 Miembro of G4
--  24 LP   Líder of G9 (leads JG)
--  25 ADM  admin                             26 PA3 pastor without campus (no line)
--  27 STR  no role
--
-- 1:1s (key: leader side → dirigido side, when; counted in the fila):
--   c1 JG+ML → H1 realizado −2 d (JG+ML)    c2 ML → H2 realizado −5 d, acuerdo vencido (ML)
--   c3 JG → DE1 realizado −10 d, acuerdo without date (JG)
--   c4 JG+ML → H2 realizado −3 d, stored directly (ML: only ML leads H2)
--   c5 ML → H1 realizado −1 d (JG+ML: rango 0 before ML's rango 2)
--   c6 JG → STR realizado −20 d, stored directly (JG: nobody leads STR)
--   c7 JG+ML → DG2 agendado +2 d, por_linea_pastor (JG+ML)
--   c8 P1+P2 → PM −7 d   c9 Q2 → QM2 −4 d   c10 Q1+Q2 → QM1 −6 d
--   c11 SL → SM1 −8 d    c12 SL → FV1 agendado +1 d

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_u13l_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_u13l_labels (id uuid PRIMARY KEY, label text NOT NULL, auth_id uuid NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE t_u13l_ids (k text PRIMARY KEY, id uuid) ON COMMIT DROP;
GRANT INSERT, SELECT ON t_u13l_failures TO authenticated, anon;
GRANT SELECT ON t_u13l_labels TO authenticated, anon;
GRANT INSERT, SELECT ON t_u13l_ids TO authenticated, anon;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_u13l_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
    INSERT INTO t_u13l_ids (k, id) VALUES (p_key, v_id);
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
  SELECT format('d3d13c10-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN '8001' WHEN 'us' THEN '8002' WHEN 'sg' THEN '8003'
                       WHEN 'sl' THEN '8004' WHEN 'gr' THEN '8005' WHEN 'te' THEN '8006'
                       WHEN 'eq' THEN '8007' WHEN 'ro' THEN '8008' WHEN 'sv' THEN '8009'
                       WHEN 'xx' THEN '800a' WHEN 'ca' THEN '800b' WHEN 'uo' THEN '800c' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.a(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT auth_id FROM t_u13l_labels WHERE label = p_label;
$$;

CREATE OR REPLACE FUNCTION pg_temp.u(p_label text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13l_labels WHERE label = p_label;
$$;

CREATE OR REPLACE FUNCTION pg_temp.k(p_key text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM t_u13l_ids WHERE k = p_key;
$$;

-- Today in Caracas plus p_dias, as 'YYYY-MM-DD'.
CREATE OR REPLACE FUNCTION pg_temp.hoy_mas(p_dias int) RETURNS text LANGUAGE sql AS $$
  SELECT to_char((now() AT TIME ZONE 'America/Caracas')::date + p_dias, 'YYYY-MM-DD');
$$;

-- The fila_id expected for `LABEL+LABEL`: the ids ascending, joined by '+'.
CREATE OR REPLACE FUNCTION pg_temp.fila(p_gente text) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(pg_temp.u(t.l)::text, '+' ORDER BY pg_temp.u(t.l)::text COLLATE "C")
    FROM unnest(string_to_array(p_gente, '+')) AS t(l);
$$;

-- `LABEL+LABEL` of a jsonb list of {id, …}, by label; '?' for a non-fixture person.
CREATE OR REPLACE FUNCTION pg_temp.gente(p_lista jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(coalesce(l.label, '?'), '+' ORDER BY coalesce(l.label, '?') COLLATE "C"), '')
    FROM jsonb_array_elements(p_lista) AS x(v)
    LEFT JOIN t_u13l_labels l ON l.id = (x.v ->> 'id')::uuid;
$$;

-- `LABEL,…` of a jsonb list of {id, …}, in its order.
CREATE OR REPLACE FUNCTION pg_temp.etiquetas(p_lista jsonb, p_sep text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(coalesce(l.label, '?'), p_sep ORDER BY x.n), '')
    FROM jsonb_array_elements(p_lista) WITH ORDINALITY AS x(v, n)
    LEFT JOIN t_u13l_labels l ON l.id = (x.v ->> 'id')::uuid;
$$;

-- `PEOPLE:contextos:dirigidos:rango:rol; …` of the fixture filas the session reads, in RPC order.
CREATE OR REPLACE FUNCTION pg_temp.filas_txt() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce(string_agg(pg_temp.gente(x.pareja) || ':' || array_to_string(x.contextos, '|') || ':' || x.dirigidos
                             || ':' || x.rango || ':' || x.rol, '; ' ORDER BY x.ordinality), '')
    INTO v
    FROM public.uno_a_uno_supervision_lideres() WITH ORDINALITY AS x
   WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(x.pareja) e JOIN t_u13l_labels l ON l.id = (e ->> 'id')::uuid);
  RETURN v;
END;
$$;

-- `realizados/agendados/pendientes/vencidos/días desde el último (- = nunca)/atrasado/dias_esperados`
-- of the fila of exactly p_gente (`LABEL+LABEL`); 'NONE' without one.
CREATE OR REPLACE FUNCTION pg_temp.cuentas_txt(p_gente text, p_dias int DEFAULT 30) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT string_agg(x.realizados || '/' || x.agendados || '/' || x.acuerdos_pendientes || '/' || x.acuerdos_vencidos || '/'
                    || coalesce(extract(day FROM now() - x.ultimo_realizado)::int::text, '-') || '/' || x.atrasado
                    || '/' || x.dias_esperados, '#')
    INTO v
    FROM public.uno_a_uno_supervision_lideres(p_dias) x
   WHERE pg_temp.gente(x.pareja) = p_gente;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `key,…` of acuerdos_vencidos_ids of the fila of exactly p_gente ('?' for an acuerdo of no key,
-- '-' for none); 'NONE' without the fila.
CREATE OR REPLACE FUNCTION pg_temp.vencidos_txt(p_gente text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT string_agg(coalesce((SELECT string_agg(coalesce(i.k, '?'), ',' ORDER BY coalesce(i.k, '?') COLLATE "C")
                                FROM unnest(x.acuerdos_vencidos_ids) AS t(id)
                                LEFT JOIN t_u13l_ids i ON i.id = t.id), '-'), '#')
    INTO v
    FROM public.uno_a_uno_supervision_lideres() x
   WHERE pg_temp.gente(x.pareja) = p_gente;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- The fila_id of the fila of exactly p_gente; 'NONE' without one.
CREATE OR REPLACE FUNCTION pg_temp.fila_de(p_gente text, p_dias int DEFAULT 30) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT string_agg(x.fila_id, '#') INTO v
    FROM public.uno_a_uno_supervision_lideres(p_dias) x
   WHERE pg_temp.gente(x.pareja) = p_gente;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `dirección>área>equipo|…` of the fila of exactly p_gente, 'GDV' for the Grupos de Vida dirección.
CREATE OR REPLACE FUNCTION pg_temp.lugares_txt(p_gente text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce((SELECT string_agg(t.lugar, '|' ORDER BY t.lugar COLLATE "C")
                     FROM (SELECT CASE WHEN (e ->> 'area') LIKE 'ZZ T13l S%' THEN 'GDV' ELSE e ->> 'direccion' END
                                  || '>' || coalesce(e ->> 'area', '-') || '>' || coalesce(e ->> 'equipo', '-') AS lugar
                             FROM jsonb_array_elements(x.ubicaciones) e) t), '')
    INTO v
    FROM public.uno_a_uno_supervision_lideres() x
   WHERE pg_temp.gente(x.pareja) = p_gente;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- How many panel rows the session gets for p_lider and p_fila.
CREATE OR REPLACE FUNCTION pg_temp.panel_n(p_lider uuid, p_fila text, p_dias int DEFAULT 30) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT count(*)::text INTO v FROM public.uno_a_uno_supervision_lider(p_lider, p_dias, p_fila);
  RETURN v;
END;
$$;

-- `LABEL+LABEL[contexto|…]:días desde el último (- = nunca):pendientes:vencidos; …` of the panel; 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.personas_txt(p_lider text, p_fila text) RETURNS text LANGUAGE plpgsql AS $$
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
    FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_lider), 30, p_fila) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `LABEL,…` of «lo lidera» of the panel; 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.lo_lidera_txt(p_lider text, p_fila text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT pg_temp.etiquetas(x.lideres, ',') INTO v FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_lider), 30, p_fila) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `key,…` of uno_a_uno_ids of the panel ('?' for a 1:1 of no fixture); 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.ids_txt(p_lider text, p_fila text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT coalesce((SELECT string_agg(coalesce(i.k, '?'), ',' ORDER BY coalesce(i.k, '?') COLLATE "C")
                     FROM unnest(x.uno_a_uno_ids) AS t(id)
                     LEFT JOIN t_u13l_ids i ON i.id = t.id), '')
    INTO v
    FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_lider), 30, p_fila) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `cumplidos/vencian` of the panel; 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.totales_txt(p_lider text, p_fila text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT x.acuerdos_cumplidos || '/' || x.acuerdos_vencian INTO v
    FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_lider), 30, p_fila) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- The whole panel as text; 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.crudo(p_lider text, p_fila text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT string_agg(x::text, '#') INTO v FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_lider), 30, p_fila) x;
  RETURN coalesce(v, 'NONE');
END;
$$;

-- `personas/pendientes/vencidos` summed over the panel of the fila of p_gente (opened by
-- p_lider) and the same three of its row (dirigidos/acuerdos_pendientes/acuerdos_vencidos).
CREATE OR REPLACE FUNCTION pg_temp.cuadre_txt(p_lider text, p_gente text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  SELECT (SELECT coalesce(sum(jsonb_array_length(e -> 'personas')), 0) || '/' || coalesce(sum((e ->> 'acuerdos_pendientes')::int), 0)
                 || '/' || coalesce(sum((e ->> 'acuerdos_vencidos')::int), 0)
            FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_lider), 30, pg_temp.fila(p_gente)) x
            CROSS JOIN jsonb_array_elements(x.personas) e)
         || ' = '
         || (SELECT r.dirigidos || '/' || r.acuerdos_pendientes || '/' || r.acuerdos_vencidos
               FROM public.uno_a_uno_supervision_lideres() r
              WHERE r.fila_id = pg_temp.fila(p_gente))
    INTO v;
  RETURN v;
END;
$$;

-- Since 20261003110000 new postgres functions carry no PUBLIC EXECUTE, and these helpers run under SET LOCAL ROLE.
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO PUBLIC;

-- Fixtures (as postgres, before any role switch) ----------------------------

SELECT pg_temp.assert_ok('fixture: labels', $q$
  INSERT INTO t_u13l_labels (id, label, auth_id)
  SELECT pg_temp.id('us', n::int), l, pg_temp.id('au', n::int)
    FROM unnest(ARRAY['JG', 'ML', 'DE1', 'DE2', 'H1', 'H2', 'R1', 'DG2', 'P1', 'P2', 'PM', 'TD', 'Q1', 'Q2', 'QM1',
                      'QM2', 'SL', 'SM1', 'FV1', 'K1', 'K2', 'KM1', 'KM2', 'LP', 'ADM', 'PA3', 'STR'])
         WITH ORDINALITY AS t(l, n)$q$);

SELECT pg_temp.assert_ok('fixture: auth users', $q$
  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'u13l-' || n || '@example.test', now(),
         '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
    FROM generate_series(1, 27) AS n$q$);

SELECT pg_temp.assert_ok('fixture: usuarios', $q$
  INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
  SELECT l.id, l.auth_id, 'ZZ T13l', l.label, 'u13l-' || n || '@example.test', 'Casado', 'Otro'
    FROM generate_series(1, 27) AS n
    JOIN t_u13l_labels l ON l.id = pg_temp.id('us', n)$q$);

SELECT pg_temp.assert_ok('fixture: four couples', $q$
  INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion) VALUES
    (pg_temp.u('JG'), pg_temp.u('ML'), 'conyuge'),
    (pg_temp.u('P2'), pg_temp.u('P1'), 'conyuge'),
    (pg_temp.u('Q1'), pg_temp.u('Q2'), 'conyuge'),
    (pg_temp.u('K1'), pg_temp.u('K2'), 'conyuge')$q$);

SELECT pg_temp.assert_ok('fixture: campus CZ', $q$
  INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ T13l CZ', 'ZZT13L1')$q$);
SELECT pg_temp.assert_ok('fixture: JG, ML, H1, R1 and DG2 in campus CZ', $q$
  INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
  SELECT pg_temp.u(t.l), pg_temp.id('ca', 1), true FROM unnest(ARRAY['JG', 'ML', 'H1', 'R1', 'DG2']) AS t(l)$q$);

SELECT pg_temp.assert_ok('fixture: segmentos', $q$
  INSERT INTO public.segmentos (id, nombre) VALUES
    (pg_temp.id('sg', 1), 'ZZ T13l S1'),
    (pg_temp.id('sg', 2), 'ZZ T13l S2'),
    (pg_temp.id('sg', 3), 'ZZ T13l S3')$q$);
SELECT pg_temp.assert_ok('fixture: DE1 and DE2 directores de etapa of S1', $q$
  INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
    (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.u('DE1'), 'director_etapa'),
    (pg_temp.id('sl', 2), pg_temp.id('sg', 1), pg_temp.u('DE2'), 'director_etapa')$q$);
SELECT pg_temp.assert_ok('fixture: JG director general of S1, DG2 of S2', $q$
  INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
    (pg_temp.u('JG'), pg_temp.id('sg', 1), 'segmento'),
    (pg_temp.u('DG2'), pg_temp.id('sg', 2), 'segmento')$q$);

SELECT pg_temp.assert_ok('fixture: an active temporada', $q$
  INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado)
  VALUES (pg_temp.id('te', 1), 'ZZ T13l activa', '2026-01-01', '2027-12-31', true, 'activa')$q$);
SELECT pg_temp.assert_ok('fixture: GDV groups G1, G2, G3, G4, G9', $q$
  INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado)
  SELECT pg_temp.id('gr', n), 'ZZ T13l G' || n, pg_temp.id('te', 1), pg_temp.id('sg', 3), true, 'aprobado', false
    FROM unnest(ARRAY[1, 2, 3, 4, 9]) AS n$q$);
SELECT pg_temp.assert_ok('fixture: G1 (P1 and P2 lead PM), G2 (SL leads SM1), G3 (K1 leads KM1), G4 (K2 leads KM2), G9 (LP leads JG)', $q$
  INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado)
  SELECT pg_temp.id('gr', x.g), pg_temp.u(x.l), x.rol::public.enum_rol_grupo, NULL, 'activo'
    FROM (VALUES (1, 'P1', 'Líder'), (1, 'P2', 'Líder'), (1, 'PM', 'Miembro'),
                 (2, 'SL', 'Líder'), (2, 'SM1', 'Miembro'),
                 (3, 'K1', 'Líder'), (3, 'KM1', 'Miembro'),
                 (4, 'K2', 'Líder'), (4, 'KM2', 'Miembro'),
                 (9, 'LP', 'Líder'), (9, 'JG', 'Miembro')) AS x(g, l, rol)$q$);

SELECT pg_temp.assert_ok('fixture: Dream Team equipos', $q$
  INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
    (pg_temp.id('eq', 1), 'dps', NULL,                'ZZ T13l EXP', true),
    (pg_temp.id('eq', 2), 'dps', pg_temp.id('eq', 1), 'ZZ T13l AR1', true),
    (pg_temp.id('eq', 3), 'dps', pg_temp.id('eq', 1), 'ZZ T13l AR2', true),
    (pg_temp.id('eq', 4), 'dps', NULL,                'ZZ T13l RT', true),
    (pg_temp.id('eq', 5), 'dps', NULL,                'ZZ T13l RX', true),
    (pg_temp.id('eq', 6), 'dps', NULL,                'ZZ T13l TK', true),
    (pg_temp.id('eq', 7), 'dps', pg_temp.id('eq', 6), 'ZZ T13l D', true),
    (pg_temp.id('eq', 8), 'dps', pg_temp.id('eq', 6), 'ZZ T13l E', true),
    (pg_temp.id('eq', 9), 'dps', pg_temp.id('eq', 6), 'ZZ T13l F', true)$q$);

SELECT pg_temp.assert_ok('fixture: Dream Team roles', $q$
  INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
    (pg_temp.id('ro', 1),  pg_temp.id('eq', 1), 'ZZ T13l director EXP', 'director'),
    (pg_temp.id('ro', 2),  pg_temp.id('eq', 2), 'ZZ T13l coordinador AR1', 'coordinador'),
    (pg_temp.id('ro', 3),  pg_temp.id('eq', 3), 'ZZ T13l coordinador AR2', 'coordinador'),
    (pg_temp.id('ro', 4),  pg_temp.id('eq', 4), 'ZZ T13l director RT', 'director'),
    (pg_temp.id('ro', 5),  pg_temp.id('eq', 5), 'ZZ T13l director RX', 'director'),
    (pg_temp.id('ro', 6),  pg_temp.id('eq', 6), 'ZZ T13l director TK', 'director'),
    (pg_temp.id('ro', 7),  pg_temp.id('eq', 7), 'ZZ T13l coordinador D', 'coordinador'),
    (pg_temp.id('ro', 8),  pg_temp.id('eq', 7), 'ZZ T13l voluntario D', 'voluntario'),
    (pg_temp.id('ro', 9),  pg_temp.id('eq', 8), 'ZZ T13l coordinador E', 'coordinador'),
    (pg_temp.id('ro', 10), pg_temp.id('eq', 8), 'ZZ T13l voluntario E', 'voluntario'),
    (pg_temp.id('ro', 11), pg_temp.id('eq', 9), 'ZZ T13l coordinador F', 'coordinador'),
    (pg_temp.id('ro', 12), pg_temp.id('eq', 9), 'ZZ T13l voluntario F', 'voluntario')$q$);

SELECT pg_temp.assert_ok('fixture: Dream Team servicios', $q$
  INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
    (pg_temp.id('sv', 1),  pg_temp.u('ML'),  pg_temp.id('eq', 1), pg_temp.id('ro', 1),  'activo'),
    (pg_temp.id('sv', 2),  pg_temp.u('H1'),  pg_temp.id('eq', 2), pg_temp.id('ro', 2),  'activo'),
    (pg_temp.id('sv', 3),  pg_temp.u('H2'),  pg_temp.id('eq', 3), pg_temp.id('ro', 3),  'activo'),
    (pg_temp.id('sv', 4),  pg_temp.u('H1'),  pg_temp.id('eq', 4), pg_temp.id('ro', 4),  'activo'),
    (pg_temp.id('sv', 5),  pg_temp.u('R1'),  pg_temp.id('eq', 5), pg_temp.id('ro', 5),  'activo'),
    (pg_temp.id('sv', 6),  pg_temp.u('TD'),  pg_temp.id('eq', 6), pg_temp.id('ro', 6),  'activo'),
    (pg_temp.id('sv', 7),  pg_temp.u('Q1'),  pg_temp.id('eq', 7), pg_temp.id('ro', 7),  'activo'),
    (pg_temp.id('sv', 8),  pg_temp.u('Q2'),  pg_temp.id('eq', 7), pg_temp.id('ro', 7),  'activo'),
    (pg_temp.id('sv', 9),  pg_temp.u('QM1'), pg_temp.id('eq', 7), pg_temp.id('ro', 8),  'activo'),
    (pg_temp.id('sv', 10), pg_temp.u('Q2'),  pg_temp.id('eq', 8), pg_temp.id('ro', 9),  'activo'),
    (pg_temp.id('sv', 11), pg_temp.u('QM2'), pg_temp.id('eq', 8), pg_temp.id('ro', 10), 'activo'),
    (pg_temp.id('sv', 12), pg_temp.u('SL'),  pg_temp.id('eq', 9), pg_temp.id('ro', 11), 'activo'),
    (pg_temp.id('sv', 13), pg_temp.u('FV1'), pg_temp.id('eq', 9), pg_temp.id('ro', 12), 'activo')$q$);

SELECT pg_temp.assert_ok('fixture: ADM admin; JG, ML and PA3 pastors', $q$
  INSERT INTO public.usuario_roles (usuario_id, rol_id)
  SELECT pg_temp.u(x.l), rs.id
    FROM (VALUES ('ADM', 'admin'), ('JG', 'pastor'), ('ML', 'pastor'), ('PA3', 'pastor')) AS x(l, rol)
    JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol
  ON CONFLICT DO NOTHING$q$);

-- The expected days: no general value (30) and 14 for EXP (undone by the ROLLBACK).
SELECT pg_temp.assert_ok('fixture: no value per dirección', $q$DELETE FROM public.uno_a_uno_config_direccion WHERE direccion_id IS NOT NULL$q$);
SELECT pg_temp.assert_ok('fixture: no general value', $q$DELETE FROM public.uno_a_uno_config WHERE id$q$);
SELECT pg_temp.assert_ok('fixture: 14 days for EXP', $q$
  INSERT INTO public.uno_a_uno_config_direccion (direccion_id, dias_esperados) VALUES (pg_temp.id('eq', 1), 14)$q$);

-- The structure the cases rely on (as postgres).
SELECT pg_temp.assert_eq('fixture: JG and ML lead their line (H1, R1, DG2) through Pastor; JG DE1 and DE2 as director general; ML H1 and H2 as director of EXP', $q$
  SELECT string_agg(l.label || '>' || d.label || ':' || r.contexto, ', '
                    ORDER BY l.label COLLATE "C", d.label COLLATE "C", r.contexto COLLATE "C")
    FROM public.uno_a_uno_relaciones() r
    JOIN t_u13l_labels l ON l.id = r.lider_id
    JOIN t_u13l_labels d ON d.id = r.dirigido_id
   WHERE l.label IN ('JG', 'ML')$q$,
  'JG>DE1:Director general: ZZ T13l S1, JG>DE2:Director general: ZZ T13l S1, JG>DG2:Pastor, JG>H1:Pastor, JG>R1:Pastor, '
  || 'ML>DG2:Pastor, ML>H1:Dream Team: ZZ T13l AR1, ML>H1:Pastor, ML>H2:Dream Team: ZZ T13l AR2, ML>R1:Pastor');
SELECT pg_temp.assert_eq('fixture: who the other leaders lead', $q$
  SELECT string_agg(l.label || '>' || d.label || ':' || r.contexto, ', '
                    ORDER BY l.label COLLATE "C", d.label COLLATE "C", r.contexto COLLATE "C")
    FROM public.uno_a_uno_relaciones() r
    JOIN t_u13l_labels l ON l.id = r.lider_id
    JOIN t_u13l_labels d ON d.id = r.dirigido_id
   WHERE l.label NOT IN ('JG', 'ML')$q$,
  'K1>KM1:GDV: ZZ T13l G3, K2>KM2:GDV: ZZ T13l G4, LP>JG:GDV: ZZ T13l G9, P1>PM:GDV: ZZ T13l G1, P2>PM:GDV: ZZ T13l G1, '
  || 'Q1>QM1:Dream Team: ZZ T13l D, Q2>QM1:Dream Team: ZZ T13l D, Q2>QM2:Dream Team: ZZ T13l E, '
  || 'SL>FV1:Dream Team: ZZ T13l F, SL>SM1:GDV: ZZ T13l G2, '
  || 'TD>Q1:Dream Team: ZZ T13l D, TD>Q2:Dream Team: ZZ T13l D, TD>Q2:Dream Team: ZZ T13l E, TD>SL:Dream Team: ZZ T13l F');

-- ── Cat. catalog (as postgres) ──────────────────────────────────────

SELECT pg_temp.assert_eq('Cat: arguments, result, privileges (anon/authenticated/service_role), definer and search_path', $q$
  SELECT string_agg(p.proname || '(' || pg_get_function_arguments(p.oid) || ') -> ' || pg_get_function_result(p.oid) || ' : '
           || has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/'
           || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/'
           || has_function_privilege('service_role', p.oid, 'EXECUTE')::text || '/'
           || p.prosecdef::text || '/' || coalesce(array_to_string(p.proconfig, ';'), '-'),
           ' # ' ORDER BY p.proname::text COLLATE "C")
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('uno_a_uno_supervision_cargos', 'uno_a_uno_supervision_lider', 'uno_a_uno_supervision_lideres')$q$,
  'uno_a_uno_supervision_cargos(p_caller uuid, p_todo boolean) -> TABLE(lider_id uuid, dirigido_id uuid, contexto text, '
  || 'en_cadena boolean, fila_id text, fila_ids uuid[], fila_rango integer) : false/false/true/true/search_path=public # '
  || 'uno_a_uno_supervision_lider(p_lider uuid, p_dias integer DEFAULT 30, p_fila text DEFAULT NULL::text) -> '
  || 'TABLE(lideres jsonb, personas jsonb, acuerdos_cumplidos integer, acuerdos_vencian integer, uno_a_uno_ids uuid[]) : '
  || 'false/true/true/true/search_path=public # '
  || 'uno_a_uno_supervision_lideres(p_dias integer DEFAULT 30) -> TABLE(usuario_id uuid, nombre text, apellido text, '
  || 'contextos text[], dirigidos integer, realizados integer, agendados integer, ultimo_realizado timestamp with time zone, '
  || 'ubicaciones jsonb, pareja jsonb, rango integer, rol text, acuerdos_pendientes integer, acuerdos_vencidos integer, '
  || 'dias_esperados integer, atrasado boolean, fila_id text, acuerdos_vencidos_ids uuid[]) : false/true/true/true/search_path=public');

SELECT pg_temp.assert_eq('Cat: no PUBLIC execute on any of the three', $q$
  SELECT count(*)::text
    FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('uno_a_uno_supervision_cargos', 'uno_a_uno_supervision_lider', 'uno_a_uno_supervision_lideres')
     AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'$q$, '0');

-- ── The 1:1s ────────────────────────────────────────────────────────

SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(pg_temp.a('JG'));
SELECT pg_temp.capture('fixture: c1 JG with H1 (ML joins: she leads H1 too)', 'c1', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('H1'), p_fecha_hora => now() - interval '2 days',
           p_resumen => 'R-SECRETO-1', p_nota_privada => 'NP-SECRETO-1', p_celebracion => 'CEL-SECRETO-1')$q$);
SELECT pg_temp.capture('fixture: c3 JG with DE1, one acuerdo without date', 'c3', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('DE1'), p_fecha_hora => now() - interval '10 days',
           p_resumen => 'R-SECRETO-3', p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'AC-SECRETO-3')))$q$);
SELECT pg_temp.capture('fixture: c7 JG schedules DG2 (ML joins; only through the pastor line)', 'c7', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('DG2'), p_fecha_hora => now() + interval '2 days')$q$);

SELECT pg_temp.as_persona(pg_temp.a('ML'));
SELECT pg_temp.capture('fixture: c2 ML with H2, one acuerdo vencido yesterday', 'c2', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('H2'), p_fecha_hora => now() - interval '5 days',
           p_resumen => 'R-SECRETO-2',
           p_acuerdos => jsonb_build_array(jsonb_build_object('texto', 'AC-SECRETO-2', 'fecha_limite', pg_temp.hoy_mas(-1))))$q$);
SELECT pg_temp.capture('fixture: c5 ML alone with H1', 'c5', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('H1'), p_fecha_hora => now() - interval '1 day',
           p_resumen => 'R-SECRETO-5', p_con_conyuge_lider => false)$q$);

SELECT pg_temp.as_persona(pg_temp.a('P1'));
SELECT pg_temp.capture('fixture: c8 P1 with PM (P2 joins)', 'c8', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('PM'), p_fecha_hora => now() - interval '7 days',
           p_resumen => 'R8')$q$);
SELECT pg_temp.as_persona(pg_temp.a('Q2'));
SELECT pg_temp.capture('fixture: c9 Q2 with QM2 (Q1 does not lead QM2)', 'c9', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('QM2'), p_fecha_hora => now() - interval '4 days',
           p_resumen => 'R9')$q$);
SELECT pg_temp.as_persona(pg_temp.a('Q1'));
SELECT pg_temp.capture('fixture: c10 Q1 with QM1 (Q2 joins)', 'c10', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('QM1'), p_fecha_hora => now() - interval '6 days',
           p_resumen => 'R10')$q$);
SELECT pg_temp.as_persona(pg_temp.a('SL'));
SELECT pg_temp.capture('fixture: c11 SL with SM1', 'c11', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('SM1'), p_fecha_hora => now() - interval '8 days',
           p_resumen => 'R11')$q$);
SELECT pg_temp.capture('fixture: c12 SL schedules FV1', 'c12', $q$
  SELECT public.uno_a_uno_agendar(p_dirigido_id => pg_temp.u('FV1'), p_fecha_hora => now() + interval '1 day')$q$);

RESET ROLE;

-- c4 and c6 cannot be made through the functions today (a spouse joins only when they lead the
-- dirigido too; nobody leads STR); older 1:1s and structure changes leave such rows.
SELECT pg_temp.assert_ok('fixture: c4 JG and ML with H2 (only ML leads H2), three days ago', $q$
  INSERT INTO public.uno_a_uno (id, estado, fecha_hora, resumen, creado_por, realizado_en)
  VALUES (pg_temp.id('uo', 4), 'realizado', now() - interval '3 days', 'R-SECRETO-4', pg_temp.u('ML'), now() - interval '3 days');
  INSERT INTO public.uno_a_uno_personas (uno_a_uno_id, usuario_id, lado) VALUES
    (pg_temp.id('uo', 4), pg_temp.u('JG'), 'lider'),
    (pg_temp.id('uo', 4), pg_temp.u('ML'), 'lider'),
    (pg_temp.id('uo', 4), pg_temp.u('H2'), 'dirigido');
  INSERT INTO t_u13l_ids (k, id) VALUES ('c4', pg_temp.id('uo', 4))$q$);
SELECT pg_temp.assert_ok('fixture: c6 JG with STR (nobody leads STR), twenty days ago', $q$
  INSERT INTO public.uno_a_uno (id, estado, fecha_hora, resumen, creado_por, realizado_en)
  VALUES (pg_temp.id('uo', 6), 'realizado', now() - interval '20 days', 'R-SECRETO-6', pg_temp.u('JG'), now() - interval '20 days');
  INSERT INTO public.uno_a_uno_personas (uno_a_uno_id, usuario_id, lado) VALUES
    (pg_temp.id('uo', 6), pg_temp.u('JG'), 'lider'),
    (pg_temp.id('uo', 6), pg_temp.u('STR'), 'dirigido');
  INSERT INTO t_u13l_ids (k, id) VALUES ('c6', pg_temp.id('uo', 6))$q$);

SELECT pg_temp.assert_eq('fixture: who sits on each side of c1, c4, c5, c7, c10', $q$
  SELECT string_agg(i.k || ':' || l.label || '=' || p.lado, ', ' ORDER BY i.k COLLATE "C", l.label COLLATE "C")
    FROM t_u13l_ids i
    JOIN public.uno_a_uno_personas p ON p.uno_a_uno_id = i.id
    JOIN t_u13l_labels l ON l.id = p.usuario_id
   WHERE i.k IN ('c1', 'c4', 'c5', 'c7', 'c10')$q$,
  'c1:H1=dirigido, c1:JG=lider, c1:ML=lider, c10:Q1=lider, c10:Q2=lider, c10:QM1=dirigido, '
  || 'c4:H2=dirigido, c4:JG=lider, c4:ML=lider, c5:H1=dirigido, c5:ML=lider, c7:DG2=dirigido, c7:JG=lider, c7:ML=lider');
SELECT pg_temp.assert_eq('fixture: only c7 was born through the pastor line (ML leads H1 through AR1 too)', $q$
  SELECT string_agg(i.k || '=' || o.por_linea_pastor, ',' ORDER BY i.k COLLATE "C")
    FROM t_u13l_ids i JOIN public.uno_a_uno o ON o.id = i.id
   WHERE i.k IN ('c1', 'c5', 'c7')$q$, 'c1=false,c5=false,c7=true');

SET LOCAL ROLE authenticated;

-- ── F. the filas (admin) ────────────────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('F: one fila per cargo, each with its contexts, dirigidos, rango and rol, by rango then longest without a 1:1', $q$
  SELECT pg_temp.filas_txt()$q$,
  'JG+ML:Pastor:3:0:Pastor; '
  || 'JG:Director general: ZZ T13l S1:2:1:Director general; '
  || 'TD:Dream Team: ZZ T13l D|Dream Team: ZZ T13l E|Dream Team: ZZ T13l F:3:2:Director; '
  || 'ML:Dream Team: ZZ T13l AR1|Dream Team: ZZ T13l AR2:2:2:Director; '
  || 'SL:Dream Team: ZZ T13l F|GDV: ZZ T13l G2:2:3:Coordinador; '
  || 'Q1+Q2:Dream Team: ZZ T13l D:1:3:Coordinador; '
  || 'Q2:Dream Team: ZZ T13l E:1:3:Coordinador; '
  || 'K1:GDV: ZZ T13l G3:1:4:Líder; '
  || 'K2:GDV: ZZ T13l G4:1:4:Líder; '
  || 'LP:GDV: ZZ T13l G9:1:4:Líder; '
  || 'P1+P2:GDV: ZZ T13l G1:1:4:Líder');
SELECT pg_temp.assert_eq('F: each context of JG and ML is in exactly one fila, and together they are everything the two lead', $q$
  SELECT count(*) || '/' || count(DISTINCT c) || '/' || string_agg(DISTINCT c, '|' ORDER BY c)
    FROM public.uno_a_uno_supervision_lideres() x
   CROSS JOIN LATERAL unnest(x.contextos) AS c
   WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('JG')))
      OR x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('ML')))$q$,
  '4/4/Director general: ZZ T13l S1|Dream Team: ZZ T13l AR1|Dream Team: ZZ T13l AR2|Pastor');
SELECT pg_temp.assert_eq('F: the couple fila names JG first (by name), with both in pareja', $q$
  SELECT x.apellido || ':' || pg_temp.etiquetas(x.pareja, '+') FROM public.uno_a_uno_supervision_lideres() x
   WHERE x.fila_id = pg_temp.fila('JG+ML')$q$, 'JG:JG+ML');

-- ── C. counts per fila (admin) ──────────────────────────────────────

SELECT pg_temp.assert_eq('C: JG+ML counts c1 and c5 (H1 is also ML''s, rango 0 wins) and c7 (agendado)', $q$
  SELECT pg_temp.cuentas_txt('JG+ML')$q$, '2/1/0/0/1/false/30');
SELECT pg_temp.assert_eq('C: JG counts c3 with its acuerdo and c6 (nobody leads STR: JG''s own fila)', $q$
  SELECT pg_temp.cuentas_txt('JG')$q$, '2/0/1/0/10/false/30');
SELECT pg_temp.assert_eq('C: ML counts c2 with its vencido and c4 (held with JG, but only ML leads H2); EXP expects 14 days', $q$
  SELECT pg_temp.cuentas_txt('ML')$q$, '2/0/1/1/3/false/14');
SELECT pg_temp.assert_eq('C: with 1 day only c5 counts, in JG+ML', $q$
  SELECT pg_temp.cuentas_txt('JG+ML', 1) || ' # ' || pg_temp.cuentas_txt('JG', 1) || ' # ' || pg_temp.cuentas_txt('ML', 1)$q$,
  '1/1/0/0/1/false/30 # 0/0/1/0/10/false/30 # 0/0/1/1/3/false/14');
SELECT pg_temp.assert_eq('C: with 4 days c4 is in ML''s fila', $q$SELECT pg_temp.cuentas_txt('ML', 4)$q$, '1/0/1/1/3/false/14');
-- S13.30: a 1:1 the spouses held together with someone each leads by their own cargo counts in
-- both own filas, not in the couple fila. The fixture is removed afterwards.
RESET ROLE;
SELECT pg_temp.assert_ok('fixture: DE1 (JG leads as director general) also serves in AR2 (ML leads); cj JG and ML with DE1 and an overdue acuerdo, six hours ago', $q$
  INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado)
  VALUES (pg_temp.id('sv', 16), pg_temp.u('DE1'), pg_temp.id('eq', 3), pg_temp.id('ro', 3), 'activo');
  INSERT INTO public.uno_a_uno (id, estado, fecha_hora, resumen, creado_por, realizado_en)
  VALUES (pg_temp.id('uo', 30), 'realizado', now() - interval '6 hours', 'R-SECRETO-J', pg_temp.u('JG'), now() - interval '6 hours');
  INSERT INTO public.uno_a_uno_personas (uno_a_uno_id, usuario_id, lado) VALUES
    (pg_temp.id('uo', 30), pg_temp.u('JG'), 'lider'),
    (pg_temp.id('uo', 30), pg_temp.u('ML'), 'lider'),
    (pg_temp.id('uo', 30), pg_temp.u('DE1'), 'dirigido');
  INSERT INTO public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto, fecha_limite)
  VALUES (pg_temp.id('uo', 30), 1, 'Acuerdo de los dos', current_date - 3);
  INSERT INTO t_u13l_ids (k, id) VALUES ('cj', pg_temp.id('uo', 30));
  INSERT INTO t_u13l_ids (k, id) SELECT 'a-cj', ac.id FROM public.uno_a_uno_acuerdos ac WHERE ac.uno_a_uno_id = pg_temp.id('uo', 30);
  INSERT INTO t_u13l_ids (k, id) SELECT 'a-c2', ac.id FROM public.uno_a_uno_acuerdos ac WHERE ac.uno_a_uno_id = pg_temp.k('c2')$q$);
SELECT pg_temp.assert_eq('fixture: JG and ML each lead DE1 by their own cargo, not through Pastor', $q$
  SELECT string_agg(l.label || ':' || (r.contexto <> 'Pastor')::text, ', ' ORDER BY l.label COLLATE "C")
    FROM public.uno_a_uno_relaciones() r
    JOIN t_u13l_labels l ON l.id = r.lider_id
   WHERE r.dirigido_id = pg_temp.u('DE1') AND l.label IN ('JG', 'ML')$q$, 'JG:true, ML:true');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('S13.30: a 1:1 held together with someone each leads by own cargo counts in both own filas with its acuerdo, not in the couple', $q$
  SELECT pg_temp.cuentas_txt('JG+ML') || ' # ' || pg_temp.cuentas_txt('JG') || ' # ' || pg_temp.cuentas_txt('ML')$q$,
  '2/1/0/0/1/false/30 # 3/0/2/1/0/false/30 # 3/0/2/2/0/false/14');
SELECT pg_temp.assert_eq('S13.30: its id is in both own panels, not in the couple panel, once in the unit', $q$
  SELECT pg_temp.ids_txt('JG', pg_temp.fila('JG+ML')) || ' # ' || pg_temp.ids_txt('JG', pg_temp.u('JG')::text)
      || ' # ' || pg_temp.ids_txt('ML', pg_temp.u('ML')::text) || ' # ' || pg_temp.ids_txt('JG', NULL)$q$,
  'c1,c5,c7 # c3,c6,cj # c2,c4,cj # c1,c2,c3,c4,c5,c6,c7,cj');
SELECT pg_temp.assert_eq('S13.31: its overdue acuerdo is in the acuerdos_vencidos_ids of both own filas, not in the couple', $q$
  SELECT pg_temp.vencidos_txt('JG+ML') || ' # ' || pg_temp.vencidos_txt('JG') || ' # ' || pg_temp.vencidos_txt('ML')$q$,
  '- # a-cj # a-c2,a-cj');
SELECT pg_temp.assert_eq('S13.31: the union over JG''s and ML''s filas has the two overdue acuerdos, while their acuerdos_vencidos add up to 3', $q$
  SELECT (SELECT string_agg(DISTINCT coalesce(i.k, '?'), ',' ORDER BY coalesce(i.k, '?'))
            FROM public.uno_a_uno_supervision_lideres() x
            CROSS JOIN LATERAL unnest(x.acuerdos_vencidos_ids) AS t(id)
            LEFT JOIN t_u13l_ids i ON i.id = t.id
           WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('JG')))
              OR x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('ML'))))
      || ' / ' || (SELECT sum(x.acuerdos_vencidos)
                     FROM public.uno_a_uno_supervision_lideres() x
                    WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('JG')))
                       OR x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('ML'))))$q$,
  'a-c2,a-cj / 3');
SELECT pg_temp.assert_eq('S13.31: every fila of the whole result lists as many distinct ids as its acuerdos_vencidos', $q$
  SELECT count(*)::text FROM public.uno_a_uno_supervision_lideres() x
   WHERE x.acuerdos_vencidos_ids IS NULL
      OR cardinality(x.acuerdos_vencidos_ids) <> x.acuerdos_vencidos
      OR (SELECT count(DISTINCT t.id) FROM unnest(x.acuerdos_vencidos_ids) AS t(id)) <> x.acuerdos_vencidos$q$, '0');
RESET ROLE;
SELECT pg_temp.assert_ok('fixture: remove cj and DE1 from AR2', $q$
  DELETE FROM public.uno_a_uno_acuerdos WHERE uno_a_uno_id = pg_temp.id('uo', 30);
  DELETE FROM public.uno_a_uno_personas WHERE uno_a_uno_id = pg_temp.id('uo', 30);
  DELETE FROM public.uno_a_uno WHERE id = pg_temp.id('uo', 30);
  DELETE FROM t_u13l_ids WHERE k IN ('cj', 'a-cj', 'a-c2');
  DELETE FROM public.dream_team_servicios WHERE id = pg_temp.id('sv', 16)$q$);
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('C: counted once: the realizados of JG''s and ML''s filas add up to their six 1:1s', $q$
  SELECT sum(x.realizados)::text FROM public.uno_a_uno_supervision_lideres(366) x
   WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('JG')))
      OR x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('ML')))$q$, '6');
SELECT pg_temp.assert_eq('C: the other filas (P1+P2, Q1+Q2, Q2, SL, TD, K1)', $q$
  SELECT pg_temp.cuentas_txt('P1+P2') || ' # ' || pg_temp.cuentas_txt('Q1+Q2') || ' # ' || pg_temp.cuentas_txt('Q2')
      || ' # ' || pg_temp.cuentas_txt('SL') || ' # ' || pg_temp.cuentas_txt('TD') || ' # ' || pg_temp.cuentas_txt('K1')$q$,
  '1/0/0/0/7/false/30 # 1/0/0/0/6/false/30 # 1/0/0/0/4/false/30 # 1/1/0/0/8/false/30 # 0/0/0/0/-/true/30 # 0/0/0/0/-/true/30');

-- ── U. places per fila (admin) ──────────────────────────────────────

SELECT pg_temp.assert_eq('U: each fila sits where its contexts are; Pastor gives no place', $q$
  SELECT string_agg(t.g || '=' || pg_temp.lugares_txt(t.g), ', ' ORDER BY t.n)
    FROM unnest(ARRAY['JG+ML', 'JG', 'ML', 'TD', 'Q1+Q2', 'Q2', 'SL', 'P1+P2']) WITH ORDINALITY AS t(g, n)$q$,
  'JG+ML=, JG=GDV>ZZ T13l S1>-, ML=ZZ T13l EXP>->-, TD=ZZ T13l TK>->-, Q1+Q2=ZZ T13l TK>ZZ T13l D>-, '
  || 'Q2=ZZ T13l TK>ZZ T13l E>-, SL=GDV>ZZ T13l S3>ZZ T13l G2|ZZ T13l TK>ZZ T13l F>-, P1+P2=GDV>ZZ T13l S3>ZZ T13l G1');

-- ── I. fila_id ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('I: a couple fila is both ids ascending joined by +, an own fila the id', $q$
  SELECT (pg_temp.fila_de('JG+ML') = pg_temp.fila('JG+ML'))::text || ','
      || (pg_temp.fila_de('JG') = pg_temp.u('JG')::text)::text || ','
      || (pg_temp.fila_de('ML') = pg_temp.u('ML')::text)::text || ','
      || (pg_temp.fila_de('Q1+Q2') = pg_temp.fila('Q1+Q2'))::text$q$, 'true,true,true,true');
SELECT pg_temp.assert_eq('I: every row''s fila_id is its people''s ids, ascending, joined by + (the whole result)', $q$
  SELECT count(*)::text FROM public.uno_a_uno_supervision_lideres() x
   WHERE x.fila_id IS DISTINCT FROM (SELECT string_agg(e ->> 'id', '+' ORDER BY (e ->> 'id') COLLATE "C")
                                       FROM jsonb_array_elements(x.pareja) e)$q$, '0');
SELECT pg_temp.assert_eq('I: fila_id is unique over the whole result', $q$
  SELECT (count(*) = count(DISTINCT x.fila_id))::text FROM public.uno_a_uno_supervision_lideres() x$q$, 'true');
SELECT pg_temp.assert_eq('I: the same fila_ids for any p_dias', $q$
  SELECT ((SELECT string_agg(x.fila_id, ',' ORDER BY x.fila_id) FROM public.uno_a_uno_supervision_lideres(30) x)
        = (SELECT string_agg(x.fila_id, ',' ORDER BY x.fila_id) FROM public.uno_a_uno_supervision_lideres(7) x))::text$q$, 'true');

-- ── P. the panel per fila (admin) ───────────────────────────────────

SELECT pg_temp.assert_eq('P: the couple fila: its line through Pastor only, last 1:1 from the 1:1s it counts (c5)', $q$
  SELECT pg_temp.personas_txt('JG', pg_temp.fila('JG+ML'))$q$,
  'DG2[Pastor]:-:0:0; R1[Pastor]:-:0:0; H1[Pastor]:1:0:0');
SELECT pg_temp.assert_eq('P: either spouse opens the couple fila the same', $q$
  SELECT (pg_temp.crudo('JG', pg_temp.fila('JG+ML')) = pg_temp.crudo('ML', pg_temp.fila('JG+ML')))::text$q$, 'true');
SELECT pg_temp.assert_eq('P: ML''s fila: H1 through AR1 with no 1:1 of its own (c1 and c5 count in the couple), H2 with c2 and c4', $q$
  SELECT pg_temp.personas_txt('ML', pg_temp.u('ML')::text)$q$,
  'H1[Dream Team: ZZ T13l AR1]:-:0:0; H2[Dream Team: ZZ T13l AR2]:3:1:1');
SELECT pg_temp.assert_eq('P: JG''s fila: his directores de etapa', $q$
  SELECT pg_temp.personas_txt('JG', pg_temp.u('JG')::text)$q$,
  'DE2[Director general: ZZ T13l S1]:-:0:0; DE1[Director general: ZZ T13l S1]:10:1:0');
SELECT pg_temp.assert_eq('P: each panel adds up to its row (people/pendientes/vencidos)', $q$
  SELECT pg_temp.cuadre_txt('JG', 'JG+ML') || ' # ' || pg_temp.cuadre_txt('JG', 'JG') || ' # ' || pg_temp.cuadre_txt('ML', 'ML')
      || ' # ' || pg_temp.cuadre_txt('Q2', 'Q1+Q2') || ' # ' || pg_temp.cuadre_txt('Q2', 'Q2')$q$,
  '3/0/0 = 3/0/0 # 2/1/0 = 2/1/0 # 2/1/1 = 2/1/1 # 1/0/0 = 1/0/0 # 1/0/0 = 1/0/0');
SELECT pg_temp.assert_eq('P: «lo lidera» of each fila: who leads its people', $q$
  SELECT pg_temp.lo_lidera_txt('JG', pg_temp.fila('JG+ML')) || ' # ' || pg_temp.lo_lidera_txt('JG', pg_temp.u('JG')::text)
      || ' # ' || pg_temp.lo_lidera_txt('ML', pg_temp.u('ML')::text) || ' # ' || pg_temp.lo_lidera_txt('Q2', pg_temp.u('Q2')::text)$q$,
  'LP # LP #  # TD');
SELECT pg_temp.assert_eq('P: acuerdos cumplidos per fila (c2''s acuerdo was due yesterday, pendiente)', $q$
  SELECT pg_temp.totales_txt('ML', pg_temp.u('ML')::text) || ' # ' || pg_temp.totales_txt('JG', pg_temp.u('JG')::text)
      || ' # ' || pg_temp.totales_txt('JG', pg_temp.fila('JG+ML'))$q$, '0/1 # 0/0 # 0/0');
SELECT pg_temp.assert_eq('B2: each panel gives the ids of exactly the 1:1s its fila counts; without a fila, every 1:1 of the unit', $q$
  SELECT pg_temp.ids_txt('JG', pg_temp.fila('JG+ML')) || ' # ' || pg_temp.ids_txt('ML', pg_temp.fila('JG+ML'))
      || ' # ' || pg_temp.ids_txt('JG', pg_temp.u('JG')::text) || ' # ' || pg_temp.ids_txt('ML', pg_temp.u('ML')::text)
      || ' # ' || pg_temp.ids_txt('JG', NULL)$q$,
  'c1,c5,c7 # c1,c5,c7 # c3,c6 # c2,c4 # c1,c2,c3,c4,c5,c6,c7');
SELECT pg_temp.assert_eq('P: no row when p_lider is not in the fila, for an unknown fila or an empty one', $q$
  SELECT pg_temp.panel_n(pg_temp.u('JG'), pg_temp.u('ML')::text) || ',' || pg_temp.panel_n(pg_temp.u('ML'), pg_temp.u('JG')::text) || ','
      || pg_temp.panel_n(pg_temp.u('P1'), pg_temp.fila('JG+ML')) || ',' || pg_temp.panel_n(pg_temp.u('JG'), 'x') || ','
      || pg_temp.panel_n(pg_temp.u('JG'), '') || ',' || pg_temp.panel_n(NULL, pg_temp.u('JG')::text)$q$, '0,0,0,0,0,0');
SELECT pg_temp.assert_raises('P: p_dias 0 is refused with a fila', $q$SELECT pg_temp.panel_n(pg_temp.u('JG'), pg_temp.u('JG')::text, 0)$q$, '22023');
SELECT pg_temp.assert_raises('P: p_dias 367 is refused with a fila', $q$SELECT pg_temp.panel_n(pg_temp.u('JG'), pg_temp.u('JG')::text, 367)$q$, '22023');
SELECT pg_temp.assert_eq('P: without p_fila, the whole unit as before T13l, the same from either spouse', $q$
  SELECT pg_temp.personas_txt('JG', NULL) || ' # ' || (pg_temp.crudo('JG', NULL) = pg_temp.crudo('ML', NULL))::text$q$,
  'DE2[Director general: ZZ T13l S1]:-:0:0; DG2[Pastor]:-:0:0; R1[Pastor]:-:0:0; DE1[Director general: ZZ T13l S1]:10:1:0; '
  || 'H2[Dream Team: ZZ T13l AR2]:3:1:1; H1[Dream Team: ZZ T13l AR1|Pastor]:1:0:0 # true');

-- ── N. nothing written in a 1:1 ─────────────────────────────────────

SELECT pg_temp.assert_eq('N: no resumen, nota privada, celebración nor acuerdo text in any panel', $q$
  SELECT (pg_temp.crudo('JG', pg_temp.fila('JG+ML')) || pg_temp.crudo('JG', pg_temp.u('JG')::text)
          || pg_temp.crudo('ML', pg_temp.u('ML')::text) || pg_temp.crudo('JG', NULL) NOT LIKE '%SECRETO%')::text
      || ',' || (pg_temp.crudo('ML', pg_temp.u('ML')::text) <> 'NONE')::text$q$, 'true,true');

-- ── W. who sees what ────────────────────────────────────────────────

SELECT pg_temp.as_persona(pg_temp.a('PA3'));
SELECT pg_temp.assert_eq('W: a pastor reads the same filas as admin', $q$SELECT pg_temp.filas_txt()$q$,
  'JG+ML:Pastor:3:0:Pastor; '
  || 'JG:Director general: ZZ T13l S1:2:1:Director general; '
  || 'TD:Dream Team: ZZ T13l D|Dream Team: ZZ T13l E|Dream Team: ZZ T13l F:3:2:Director; '
  || 'ML:Dream Team: ZZ T13l AR1|Dream Team: ZZ T13l AR2:2:2:Director; '
  || 'SL:Dream Team: ZZ T13l F|GDV: ZZ T13l G2:2:3:Coordinador; '
  || 'Q1+Q2:Dream Team: ZZ T13l D:1:3:Coordinador; '
  || 'Q2:Dream Team: ZZ T13l E:1:3:Coordinador; '
  || 'K1:GDV: ZZ T13l G3:1:4:Líder; '
  || 'K2:GDV: ZZ T13l G4:1:4:Líder; '
  || 'LP:GDV: ZZ T13l G9:1:4:Líder; '
  || 'P1+P2:GDV: ZZ T13l G1:1:4:Líder');
SELECT pg_temp.assert_eq('W: a pastor counts like admin and opens the couple fila', $q$
  SELECT pg_temp.cuentas_txt('JG+ML') || ' # ' || pg_temp.panel_n(pg_temp.u('JG'), pg_temp.fila('JG+ML'))$q$, '2/1/0/0/1/false/30 # 1');

SELECT pg_temp.as_persona(pg_temp.a('JG'));
SELECT pg_temp.assert_eq('W: a pastor reads no fila of himself nor of his spouse, and still reads the others', $q$
  SELECT (SELECT count(*) FROM public.uno_a_uno_supervision_lideres() x
           WHERE x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('JG')))
              OR x.pareja @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('ML'))))::text
      || '/' || pg_temp.fila_de('TD')$q$, '0/' || pg_temp.u('TD')::text);
SELECT pg_temp.assert_eq('W: nor their panels', $q$
  SELECT pg_temp.panel_n(pg_temp.u('ML'), pg_temp.u('ML')::text) || ',' || pg_temp.panel_n(pg_temp.u('ML'), pg_temp.fila('JG+ML'))
      || ',' || pg_temp.panel_n(pg_temp.u('ML'), NULL)$q$, '0,0,0');

SELECT pg_temp.as_persona(pg_temp.a('LP'));
SELECT pg_temp.assert_eq('W: the leader of a pastor reads JG''s own fila only: no ML, no Pastor', $q$SELECT pg_temp.filas_txt()$q$,
  'JG:Director general: ZZ T13l S1:2:1:Director general');
SELECT pg_temp.assert_eq('W: with the same fila_id admin reads', $q$SELECT pg_temp.fila_de('JG')$q$, pg_temp.u('JG')::text);
SELECT pg_temp.assert_eq('W/S13.24: it counts every 1:1 JG led except c7 (born through the pastor line), as before T13l', $q$
  SELECT pg_temp.cuentas_txt('JG')$q$, '4/0/1/0/2/false/30');
SELECT pg_temp.assert_eq('W: the couple fila and ML''s fila give no panel', $q$
  SELECT pg_temp.panel_n(pg_temp.u('JG'), pg_temp.fila('JG+ML')) || ',' || pg_temp.panel_n(pg_temp.u('ML'), pg_temp.u('ML')::text)
      || ',' || pg_temp.panel_n(pg_temp.u('ML'), NULL)$q$, '0,0,0');
SELECT pg_temp.assert_eq('B2/S13.24: the ids of JG''s fila for him never hold c7 (born through the pastor line), with or without the fila', $q$
  SELECT pg_temp.ids_txt('JG', pg_temp.u('JG')::text) || ' # ' || pg_temp.ids_txt('JG', NULL)$q$, 'c1,c3,c4,c6 # c1,c3,c4,c6');
SELECT pg_temp.assert_eq('B2: no ids for a fila he cannot see (the couple''s, ML''s)', $q$
  SELECT pg_temp.ids_txt('JG', pg_temp.fila('JG+ML')) || ',' || pg_temp.ids_txt('ML', pg_temp.u('ML')::text)$q$, 'NONE,NONE');
SELECT pg_temp.assert_eq('W: JG''s fila gives his directores de etapa and «lo lidera» LP', $q$
  SELECT pg_temp.personas_txt('JG', pg_temp.u('JG')::text) || ' # ' || pg_temp.lo_lidera_txt('JG', pg_temp.u('JG')::text)$q$,
  'DE2[Director general: ZZ T13l S1]:-:0:0; DE1[Director general: ZZ T13l S1]:10:1:0 # LP');
SELECT pg_temp.assert_eq('W: nothing of ML, her line nor her people in JG''s panel, with or without the fila', $q$
  SELECT (SELECT count(*) FROM unnest(ARRAY['ML', 'H1', 'H2', 'R1', 'DG2', 'STR']) AS t(l)
           WHERE position(pg_temp.u(t.l)::text IN pg_temp.crudo('JG', pg_temp.u('JG')::text) || pg_temp.crudo('JG', NULL)) > 0)::text
      || ',' || (pg_temp.crudo('JG', NULL) <> 'NONE')::text$q$, '0,true');

SELECT pg_temp.as_persona(pg_temp.a('TD'));
SELECT pg_temp.assert_eq('W: a supervisor who is not a pastor reads «Q1+Q2» and «Q2» and SL, SL with the Dream Team context only (por área: never SL''s G2)', $q$SELECT pg_temp.filas_txt()$q$,
  'SL:Dream Team: ZZ T13l F:1:3:Coordinador; Q1+Q2:Dream Team: ZZ T13l D:1:3:Coordinador; '
  || 'Q2:Dream Team: ZZ T13l E:1:3:Coordinador');
SELECT pg_temp.assert_eq('W: with their own counts and panels', $q$
  SELECT pg_temp.cuentas_txt('Q1+Q2') || ' # ' || pg_temp.cuentas_txt('Q2') || ' # '
      || pg_temp.personas_txt('Q2', pg_temp.fila('Q1+Q2')) || ' # ' || pg_temp.personas_txt('Q2', pg_temp.u('Q2')::text)
      || ' # ' || pg_temp.lo_lidera_txt('Q2', pg_temp.u('Q2')::text)$q$,
  '1/0/0/0/6/false/30 # 1/0/0/0/4/false/30 # QM1[Dream Team: ZZ T13l D]:6:0:0 # QM2[Dream Team: ZZ T13l E]:4:0:0 # TD');
SELECT pg_temp.assert_eq('B2: a supervisor who is not a pastor gets the ids of each fila of the couple', $q$
  SELECT pg_temp.ids_txt('Q2', pg_temp.fila('Q1+Q2')) || ' # ' || pg_temp.ids_txt('Q2', pg_temp.u('Q2')::text)$q$, 'c10 # c9');
SELECT pg_temp.assert_eq('W: Q1 is not in Q2''s own fila', $q$SELECT pg_temp.panel_n(pg_temp.u('Q1'), pg_temp.u('Q2')::text)$q$, '0');

SELECT pg_temp.as_persona(pg_temp.a('DG2'));
SELECT pg_temp.assert_eq('W: a peer of JG reads no fila and no panel', $q$
  SELECT pg_temp.filas_txt() || '#' || pg_temp.panel_n(pg_temp.u('JG'), pg_temp.u('JG')::text)
      || ',' || pg_temp.panel_n(pg_temp.u('JG'), NULL)$q$, '#0,0');
SELECT pg_temp.assert_eq('B2: nor any id', $q$SELECT pg_temp.ids_txt('JG', pg_temp.u('JG')::text)$q$, 'NONE');
SELECT pg_temp.as_persona(pg_temp.a('DE1'));
SELECT pg_temp.assert_eq('W: a member of JG''s line reads no fila and no panel', $q$
  SELECT pg_temp.filas_txt() || '#' || pg_temp.panel_n(pg_temp.u('JG'), pg_temp.u('JG')::text)$q$, '#0');
SELECT pg_temp.as_persona(pg_temp.a('PM'));
SELECT pg_temp.assert_eq('W: a member of a couple''s group reads no fila and no panel', $q$
  SELECT pg_temp.filas_txt() || '#' || pg_temp.panel_n(pg_temp.u('P1'), pg_temp.fila('P1+P2'))$q$, '#0');
SELECT pg_temp.as_persona(pg_temp.a('STR'));
SELECT pg_temp.assert_eq('W: a stranger reads no fila and no panel', $q$
  SELECT pg_temp.filas_txt() || '#' || pg_temp.panel_n(pg_temp.u('JG'), pg_temp.u('JG')::text)$q$, '#0');
SELECT pg_temp.as_nobody();
SELECT pg_temp.assert_eq('W: no session reads no fila and no panel', $q$
  SELECT (SELECT count(*) FROM public.uno_a_uno_supervision_lideres())::text || '#'
      || pg_temp.panel_n(pg_temp.u('JG'), pg_temp.u('JG')::text)$q$, '0#0');

SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_raises('Cat: authenticated cannot call uno_a_uno_supervision_cargos', format($q$
  SELECT count(*) FROM public.uno_a_uno_supervision_cargos(%L, true)$q$, pg_temp.u('ADM')), '42501');

-- ── I. a new context keeps the fila ids (as postgres, then admin) ───

RESET ROLE;
SELECT pg_temp.assert_ok('fixture: ML also leads SM1 as Líder of G2', $q$
  INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado)
  VALUES (pg_temp.id('gr', 2), pg_temp.u('ML'), 'Líder'::public.enum_rol_grupo, NULL, 'activo')$q$);
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('I: ML''s fila gains the context and keeps its id, rango and the other filas', $q$
  SELECT pg_temp.fila_de('ML') || '|' || pg_temp.fila_de('JG+ML') || '|' || pg_temp.fila_de('JG') || '|'
      || (SELECT array_to_string(x.contextos, '|') || ':' || x.dirigidos || ':' || x.rol
            FROM public.uno_a_uno_supervision_lideres() x WHERE x.fila_id = pg_temp.u('ML')::text)$q$,
  pg_temp.u('ML')::text || '|' || pg_temp.fila('JG+ML') || '|' || pg_temp.u('JG')::text || '|'
  || 'Dream Team: ZZ T13l AR1|Dream Team: ZZ T13l AR2|GDV: ZZ T13l G2:3:Director');

-- ── B1. spouses with nothing in common who led the same 1:1 ─────────

RESET ROLE;
SELECT pg_temp.assert_ok('fixture: K2 coordinadora of KR, a new root, where KM1 is voluntario', $q$
  INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
  VALUES (pg_temp.id('eq', 10), 'dps', NULL, 'ZZ T13l KR', true);
  INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
    (pg_temp.id('ro', 13), pg_temp.id('eq', 10), 'ZZ T13l coordinador KR', 'coordinador'),
    (pg_temp.id('ro', 14), pg_temp.id('eq', 10), 'ZZ T13l voluntario KR', 'voluntario');
  INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
    (pg_temp.id('sv', 14), pg_temp.u('K2'), pg_temp.id('eq', 10), pg_temp.id('ro', 13), 'activo'),
    (pg_temp.id('sv', 15), pg_temp.u('KM1'), pg_temp.id('eq', 10), pg_temp.id('ro', 14), 'activo')$q$);
SELECT pg_temp.assert_eq('fixture: K1 leads KM1 through G3, K2 through KR; nothing in common', $q$
  SELECT string_agg(l.label || '>' || d.label || ':' || r.contexto, ', '
                    ORDER BY l.label COLLATE "C", d.label COLLATE "C", r.contexto COLLATE "C")
    FROM public.uno_a_uno_relaciones() r
    JOIN t_u13l_labels l ON l.id = r.lider_id
    JOIN t_u13l_labels d ON d.id = r.dirigido_id
   WHERE l.label IN ('K1', 'K2')$q$,
  'K1>KM1:GDV: ZZ T13l G3, K2>KM1:Dream Team: ZZ T13l KR, K2>KM2:GDV: ZZ T13l G4');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('K1'));
SELECT pg_temp.capture('fixture: k1 K1 with KM1 an hour ago (K2 joins: she leads KM1 too)', 'k1', $q$
  SELECT public.uno_a_uno_registrar_sin_agenda(p_dirigido_id => pg_temp.u('KM1'), p_fecha_hora => now() - interval '1 hour',
           p_resumen => 'R-SECRETO-K1')$q$);
RESET ROLE;
SELECT pg_temp.assert_eq('fixture: K1 and K2 on the leader side of k1', $q$
  SELECT string_agg(l.label || '=' || p.lado, ', ' ORDER BY l.label COLLATE "C")
    FROM public.uno_a_uno_personas p JOIN t_u13l_labels l ON l.id = p.usuario_id
   WHERE p.uno_a_uno_id = pg_temp.k('k1')$q$, 'K1=lider, K2=lider, KM1=dirigido');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(pg_temp.a('ADM'));
SELECT pg_temp.assert_eq('B1: K1 and K2 stay two filas and each counts the 1:1 they led together', $q$
  SELECT pg_temp.fila_de('K1') || ',' || pg_temp.fila_de('K2') || ' # ' || pg_temp.cuentas_txt('K1') || ' # ' || pg_temp.cuentas_txt('K2')$q$,
  pg_temp.u('K1')::text || ',' || pg_temp.u('K2')::text || ' # 1/0/0/0/0/false/30 # 1/0/0/0/0/false/30');
SELECT pg_temp.assert_eq('B1: both panels show it: KM1''s last 1:1 and the id', $q$
  SELECT pg_temp.personas_txt('K1', pg_temp.u('K1')::text) || ' # ' || pg_temp.ids_txt('K1', pg_temp.u('K1')::text)
      || ' # ' || pg_temp.ids_txt('K2', pg_temp.u('K2')::text)$q$,
  'KM1[GDV: ZZ T13l G3]:0:0:0 # k1 # k1');

RESET ROLE;

SELECT case_name FROM t_u13l_failures;
SELECT count(*) AS failing_cases FROM t_u13l_failures;

ROLLBACK;
