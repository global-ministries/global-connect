-- T1 (odd/tasks/uno-a-uno-por-area.md, S1-S3) — «Supervisión» of the 1:1
-- only inside one's own área (migration
-- 20261208390000_uno_a_uno_supervision_por_area.sql).
--
-- Covers:
--   A  uno_a_uno_contexto_area: 'GDV:', 'Director de etapa:' and 'Director
--      general:' are Grupos de Vida (gdv), 'Dream Team:' is dream_team,
--      'Pastor' (and anything else) has no área.
--   K  the chain walks one área at a time from the áreas the person leads
--      directly: EN (director of EQ, the Engels case) has MA, VO and DX, never
--      GM, LB, GB nor VB, although MA leads GM in a Grupo de Vida and DX is
--      director de etapa of LB; DX has LB and GB (gdv) and never VB (LB's
--      Dream Team). uno_a_uno_supervisados_de is that chain without the área.
--   E  EN: uno_a_uno_supervision gives the Dream Team 1:1 of his chain (k1)
--      and never the Grupos de Vida ones (k2 MA→GM, k3 DX→LB, k4, k5, k6);
--      uno_a_uno_supervision_cargos puts only MA's Dream Team links in his
--      chain and in a fila; uno_a_uno_supervision_lideres gives MA with the
--      Dream Team context only and k1 only, no row for DX nor LB;
--      uno_a_uno_supervision_lider gives MA's Dream Team first line and k1,
--      nothing for DX nor LB. EN2, whose only dirigido (DX) leads only in
--      Grupos de Vida, and MA, whose Dream Team dirigido DX leads only in
--      Grupos de Vida, supervise nothing: no 1:1, no row and
--      uno_a_uno_acceso().supervisa false.
--   G  DX (director de etapa) still supervises his Grupos de Vida chain: LB
--      with the GDV context, k4 (LB→GB) and k6 (LB with GX, who left the
--      group: no current link, the history stays); never k5 (LB→VB, Dream
--      Team), and supervisa stays true.
--   D  EN still supervises his Dream Team chain (k1) and supervisa stays true.
--   T  admin and pastor read every 1:1 and every leader with all its
--      contexts, as before.
--   M  a plain member (GM) and no session read nothing.
--   P  catalog: signatures, privileges, security definer with search_path,
--      one definition each.
--
-- Run against STAGING, after applying the migration, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. The public functions are
-- called under SET LOCAL ROLE authenticated with request.jwt.claim.sub set to
-- the fixture auth id. Before the migration the A, K, E, G and P cases fail
-- (the new functions do not exist; EN, EN2 and MA read the Grupos de Vida
-- 1:1s, rows and contexts; supervisa is true for EN2 and MA; DX reads k5);
-- D, T and M pass before and after (PRESERVE).
--
-- People (usuario n = auth n, fictitious "ZZ PA", apellido = label, no
-- campus, so no pastor line holds them):
--   1 EN   director of Dream Team equipo EQ (leads MA, VO, DX)
--   2 MA   lider of EQ (leads VO, DX); Líder of Grupo de Vida G1 (leads GM)
--   3 VO   voluntario of EQ
--   4 DX   voluntario of EQ and of EQ3; director de etapa of S1 with G2 (leads LB)
--   5 GM   Miembro of G1 (plain member)
--   6 LB   Líder of G2 (leads GB); lider of EQ2 (leads VB)
--   7 GB   Miembro of G2
--   8 VB   voluntario of EQ2
--   9 EN2  director of EQ3 (leads DX)
--  10 GX   left G2 thirty days ago
--  11 ADM  admin
--  12 PAS  pastor
--
-- 1:1s (key: leader → dirigido, realizado N days ago):
--   k1 MA→VO 2 (Dream Team)   k2 MA→GM 3 (GDV)   k3 DX→LB 4 (Director de etapa)
--   k4 LB→GB 5 (GDV)          k5 LB→VB 6 (Dream Team)   k6 LB→GX 7 (no current link)
--   k7 EN→MA 1 (Dream Team, EN takes part)

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_pa_failures (case_name text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_pa_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.labels() RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['EN', 'MA', 'VO', 'DX', 'GM', 'LB', 'GB', 'VB', 'EN2', 'GX', 'ADM', 'PAS'];
$$;

-- Fixture ids: kind picks the 4th uuid group, n the last 12 hex digits.
CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('e9a40000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a401' WHEN 'us' THEN 'a402' WHEN 'eq' THEN 'a403' WHEN 'ro' THEN 'a404'
                       WHEN 'sv' THEN 'a405' WHEN 'gr' THEN 'a406' WHEN 'sg' THEN 'a407' WHEN 'te' THEN 'a408'
                       WHEN 'sl' THEN 'a409' WHEN 'uo' THEN 'a40a' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- The usuario id of a label (computed, never read from a table, so it works under any role).
CREATE OR REPLACE FUNCTION pg_temp.u(p_label text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT pg_temp.id('us', array_position(pg_temp.labels(), p_label));
$$;

-- The label of a fixture usuario ('EN') or 1:1 ('k1'); NULL for anything else.
CREATE OR REPLACE FUNCTION pg_temp.l(p_id uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE left(p_id::text, 23)
           WHEN 'e9a40000-0000-4000-a402' THEN (pg_temp.labels())[('x' || lpad(right(p_id::text, 12), 16, '0'))::bit(64)::bigint::int]
           WHEN 'e9a40000-0000-4000-a40a' THEN 'k' || ('x' || lpad(right(p_id::text, 12), 16, '0'))::bit(64)::bigint
         END;
$$;

-- The session of a label (NULL: no session).
CREATE OR REPLACE FUNCTION pg_temp.como(p_label text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', '', true),
         set_config('request.jwt.claim.sub',
                    CASE WHEN p_label IS NULL THEN ''
                         ELSE pg_temp.id('au', array_position(pg_temp.labels(), p_label))::text END, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- The fixture 1:1s p_label reads from uno_a_uno_supervision(), 'k1,k2'; 'error <SQLSTATE>' on error.
CREATE OR REPLACE FUNCTION pg_temp.sup(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  PERFORM pg_temp.como(p_label);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(string_agg(pg_temp.l(s.id), ',' ORDER BY pg_temp.l(s.id) COLLATE "C"), '')
    INTO v
    FROM public.uno_a_uno_supervision() s
   WHERE pg_temp.l(s.id) IS NOT NULL;
  RESET ROLE;
  RETURN v;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- `LABEL:contextos:dirigidos:realizados, …` of the fixture rows p_label reads
-- from uno_a_uno_supervision_lideres(30), by label.
CREATE OR REPLACE FUNCTION pg_temp.filas(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  PERFORM pg_temp.como(p_label);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(string_agg(pg_temp.l(x.usuario_id) || ':' || array_to_string(x.contextos, '|') || ':' || x.dirigidos
                             || ':' || x.realizados, ', ' ORDER BY pg_temp.l(x.usuario_id) COLLATE "C"), '')
    INTO v
    FROM public.uno_a_uno_supervision_lideres(30) x
   WHERE pg_temp.l(x.usuario_id) IS NOT NULL;
  RESET ROLE;
  RETURN v;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- `FIRST,LINE#k1,k2` of the panel p_label reads for p_lider from
-- uno_a_uno_supervision_lider(p_lider) (every fila of p_lider); 'NONE' without a row.
CREATE OR REPLACE FUNCTION pg_temp.panel(p_label text, p_lider text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  PERFORM pg_temp.como(p_label);
  SET LOCAL ROLE authenticated;
  SELECT coalesce((SELECT string_agg(pg_temp.l((g ->> 'id')::uuid), ',' ORDER BY pg_temp.l((g ->> 'id')::uuid) COLLATE "C")
                     FROM jsonb_array_elements(x.personas) e
                     CROSS JOIN LATERAL jsonb_array_elements(e -> 'personas') g), '')
         || '#'
         || coalesce((SELECT string_agg(pg_temp.l(i.id), ',' ORDER BY pg_temp.l(i.id) COLLATE "C")
                        FROM unnest(x.uno_a_uno_ids) AS i(id)), '')
    INTO v
    FROM public.uno_a_uno_supervision_lider(pg_temp.u(p_lider)) x;
  RESET ROLE;
  RETURN coalesce(v, 'NONE');
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- `lidera/supervisa/participa` of uno_a_uno_acceso() for p_label, as t/f.
CREATE OR REPLACE FUNCTION pg_temp.acceso(p_label text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
  PERFORM pg_temp.como(p_label);
  SET LOCAL ROLE authenticated;
  v := public.uno_a_uno_acceso();
  RESET ROLE;
  RETURN left(v ->> 'lidera', 1) || '/' || left(v ->> 'supervisa', 1) || '/' || left(v ->> 'participa', 1);
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN 'error ' || SQLSTATE;
END;
$$;

-- Since 20261003110000 new postgres functions carry no PUBLIC EXECUTE, and these helpers run under SET LOCAL ROLE.
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO PUBLIC;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-pa-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 12) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', t.n::int), pg_temp.id('au', t.n::int), 'ZZ PA', t.l, 'zz-pa-' || t.n || '@example.test', 'Soltero', 'Otro'
  FROM unnest(pg_temp.labels()) WITH ORDINALITY AS t(l, n);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.u(x.l), rs.id
  FROM (VALUES ('ADM', 'admin'), ('PAS', 'pastor')) AS x(l, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol
ON CONFLICT DO NOTHING;

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ PA S1');

INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado)
VALUES (pg_temp.id('te', 1), 'ZZ PA activa', '2026-01-01', '2027-12-31', true, 'activa');

INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gr', 1), 'ZZ PA G1', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false),
  (pg_temp.id('gr', 2), 'ZZ PA G2', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false);

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, fecha_salida, estado) VALUES
  (pg_temp.id('gr', 1), pg_temp.u('MA'), 'Líder'::public.enum_rol_grupo,   NULL, 'activo'),
  (pg_temp.id('gr', 1), pg_temp.u('GM'), 'Miembro'::public.enum_rol_grupo, NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.u('LB'), 'Líder'::public.enum_rol_grupo,   NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.u('GB'), 'Miembro'::public.enum_rol_grupo, NULL, 'activo'),
  (pg_temp.id('gr', 2), pg_temp.u('GX'), 'Miembro'::public.enum_rol_grupo, now() - interval '30 days', 'activo');

INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider)
VALUES (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.u('DX'), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES (pg_temp.id('sl', 1), pg_temp.id('gr', 2));

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo) VALUES
  (pg_temp.id('eq', 1), 'dps', NULL, 'ZZ PA EQ',  true),
  (pg_temp.id('eq', 2), 'dps', NULL, 'ZZ PA EQ2', true),
  (pg_temp.id('eq', 3), 'dps', NULL, 'ZZ PA EQ3', true);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel) VALUES
  (pg_temp.id('ro', 1), pg_temp.id('eq', 1), 'ZZ PA director EQ',    'director'),
  (pg_temp.id('ro', 2), pg_temp.id('eq', 1), 'ZZ PA lider EQ',       'lider'),
  (pg_temp.id('ro', 3), pg_temp.id('eq', 1), 'ZZ PA voluntario EQ',  'voluntario'),
  (pg_temp.id('ro', 4), pg_temp.id('eq', 2), 'ZZ PA lider EQ2',      'lider'),
  (pg_temp.id('ro', 5), pg_temp.id('eq', 2), 'ZZ PA voluntario EQ2', 'voluntario'),
  (pg_temp.id('ro', 6), pg_temp.id('eq', 3), 'ZZ PA director EQ3',   'director'),
  (pg_temp.id('ro', 7), pg_temp.id('eq', 3), 'ZZ PA voluntario EQ3', 'voluntario');

INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado) VALUES
  (pg_temp.id('sv', 1), pg_temp.u('EN'),  pg_temp.id('eq', 1), pg_temp.id('ro', 1), 'activo'),
  (pg_temp.id('sv', 2), pg_temp.u('MA'),  pg_temp.id('eq', 1), pg_temp.id('ro', 2), 'activo'),
  (pg_temp.id('sv', 3), pg_temp.u('VO'),  pg_temp.id('eq', 1), pg_temp.id('ro', 3), 'activo'),
  (pg_temp.id('sv', 4), pg_temp.u('DX'),  pg_temp.id('eq', 1), pg_temp.id('ro', 3), 'activo'),
  (pg_temp.id('sv', 5), pg_temp.u('LB'),  pg_temp.id('eq', 2), pg_temp.id('ro', 4), 'activo'),
  (pg_temp.id('sv', 6), pg_temp.u('VB'),  pg_temp.id('eq', 2), pg_temp.id('ro', 5), 'activo'),
  (pg_temp.id('sv', 7), pg_temp.u('EN2'), pg_temp.id('eq', 3), pg_temp.id('ro', 6), 'activo'),
  (pg_temp.id('sv', 8), pg_temp.u('DX'),  pg_temp.id('eq', 3), pg_temp.id('ro', 7), 'activo');

-- The 1:1s, stored directly (k6: GX has left G2 since).
INSERT INTO public.uno_a_uno (id, estado, fecha_hora, resumen, creado_por, realizado_en)
SELECT pg_temp.id('uo', x.n), 'realizado', now() - make_interval(days => x.d), 'R-PA-' || x.n, pg_temp.u(x.l),
       now() - make_interval(days => x.d)
  FROM (VALUES (1, 'MA', 2), (2, 'MA', 3), (3, 'DX', 4), (4, 'LB', 5), (5, 'LB', 6), (6, 'LB', 7), (7, 'EN', 1)) AS x(n, l, d);

INSERT INTO public.uno_a_uno_personas (uno_a_uno_id, usuario_id, lado)
SELECT pg_temp.id('uo', x.n), pg_temp.u(x.l), x.lado
  FROM (VALUES (1, 'MA', 'lider'), (1, 'VO', 'dirigido'),
               (2, 'MA', 'lider'), (2, 'GM', 'dirigido'),
               (3, 'DX', 'lider'), (3, 'LB', 'dirigido'),
               (4, 'LB', 'lider'), (4, 'GB', 'dirigido'),
               (5, 'LB', 'lider'), (5, 'VB', 'dirigido'),
               (6, 'LB', 'lider'), (6, 'GX', 'dirigido'),
               (7, 'EN', 'lider'), (7, 'MA', 'dirigido')) AS x(n, l, lado);

-- ── the structure the cases rely on (as postgres) ───────────────────

SELECT pg_temp.assert_eq('fixture: who leads whom among the fixtures', $q$
  SELECT string_agg(pg_temp.l(r.lider_id) || '>' || pg_temp.l(r.dirigido_id) || ':' || r.contexto, ', '
                    ORDER BY (pg_temp.l(r.lider_id) || '>' || pg_temp.l(r.dirigido_id) || ':' || r.contexto) COLLATE "C")
    FROM public.uno_a_uno_relaciones() r
   WHERE pg_temp.l(r.lider_id) IS NOT NULL AND pg_temp.l(r.dirigido_id) IS NOT NULL$q$,
  'DX>LB:Director de etapa: ZZ PA S1, EN2>DX:Dream Team: ZZ PA EQ3, EN>DX:Dream Team: ZZ PA EQ, '
  || 'EN>MA:Dream Team: ZZ PA EQ, EN>VO:Dream Team: ZZ PA EQ, LB>GB:GDV: ZZ PA G2, LB>VB:Dream Team: ZZ PA EQ2, '
  || 'MA>DX:Dream Team: ZZ PA EQ, MA>GM:GDV: ZZ PA G1, MA>VO:Dream Team: ZZ PA EQ');

-- ── A. the área of a context ─────────────────────────────────────────

SELECT pg_temp.assert_eq('A: GDV, Director de etapa and Director general are gdv, Dream Team is dream_team, Pastor and others none', $q$
  SELECT string_agg(coalesce(public.uno_a_uno_contexto_area(t.c), '-'), ',' ORDER BY t.n)
    FROM unnest(ARRAY['GDV: x', 'Director de etapa: x', 'Director general: x', 'Dream Team: x', 'Pastor', 'Estudiantes: x'])
         WITH ORDINALITY AS t(c, n)$q$,
  'gdv,gdv,gdv,dream_team,-,-');

-- ── K. the chain, one área at a time (as postgres) ──────────────────

SELECT pg_temp.assert_eq('K: EN''s chain is his Dream Team only, never what MA or DX lead in Grupos de Vida', $q$
  SELECT string_agg(pg_temp.l(s.usuario_id) || ':' || s.area, ',' ORDER BY (pg_temp.l(s.usuario_id) || ':' || s.area) COLLATE "C")
    FROM public.uno_a_uno_supervisados_por_area(pg_temp.u('EN')) s$q$,
  'DX:dream_team,MA:dream_team,VO:dream_team');
SELECT pg_temp.assert_eq('K: DX''s chain is his Grupos de Vida only, never what LB leads in Dream Team', $q$
  SELECT string_agg(pg_temp.l(s.usuario_id) || ':' || s.area, ',' ORDER BY (pg_temp.l(s.usuario_id) || ':' || s.area) COLLATE "C")
    FROM public.uno_a_uno_supervisados_por_area(pg_temp.u('DX')) s$q$,
  'GB:gdv,LB:gdv');
SELECT pg_temp.assert_eq('K: uno_a_uno_supervisados_de is that chain without the área', $q$
  SELECT string_agg(pg_temp.l(s.usuario_id), ',' ORDER BY pg_temp.l(s.usuario_id) COLLATE "C")
    FROM public.uno_a_uno_supervisados_de(pg_temp.u('EN')) s$q$,
  'DX,MA,VO');
SELECT pg_temp.assert_eq('K/E: cargos for EN: only MA''s Dream Team links are in his chain and in a fila', $q$
  SELECT coalesce(string_agg(pg_temp.l(x.lider_id) || '>' || pg_temp.l(x.dirigido_id) || ':' || x.contexto
                             || ':' || x.en_cadena::text || ':' || (x.fila_id IS NOT NULL)::text, ', '
                             ORDER BY (pg_temp.l(x.lider_id) || '>' || pg_temp.l(x.dirigido_id) || ':' || x.contexto) COLLATE "C"), '')
    FROM public.uno_a_uno_supervision_cargos(pg_temp.u('EN'), false) x
   WHERE pg_temp.l(x.lider_id) IS NOT NULL AND pg_temp.l(x.dirigido_id) IS NOT NULL
     AND (x.en_cadena OR x.fila_id IS NOT NULL)$q$,
  'MA>DX:Dream Team: ZZ PA EQ:true:true, MA>VO:Dream Team: ZZ PA EQ:true:true');

-- ── E. the Engels case: a Dream Team director never reads Grupos de Vida ──

SELECT pg_temp.assert_eq('E/D: EN reads the Dream Team 1:1 of his chain (k1), never k2 (MA→GM), k3 (DX→LB), k4, k5 nor k6', $q$
  SELECT pg_temp.sup('EN')$q$, 'k1');
SELECT pg_temp.assert_eq('E: EN''s rows: MA with the Dream Team context and k1 only; no row for DX nor LB', $q$
  SELECT pg_temp.filas('EN')$q$, 'MA:Dream Team: ZZ PA EQ:2:1');
SELECT pg_temp.assert_eq('E: EN''s panel of MA: his Dream Team first line and k1 only', $q$
  SELECT pg_temp.panel('EN', 'MA')$q$, 'DX,VO#k1');
SELECT pg_temp.assert_eq('E: EN gets no panel for DX nor LB', $q$
  SELECT pg_temp.panel('EN', 'DX') || ' ' || pg_temp.panel('EN', 'LB')$q$, 'NONE NONE');
SELECT pg_temp.assert_eq('E/D: EN still leads, supervises (MA leads VO in Dream Team) and takes part', $q$
  SELECT pg_temp.acceso('EN')$q$, 't/t/t');
SELECT pg_temp.assert_eq('E: EN2, whose dirigido DX leads only in Grupos de Vida, reads no 1:1, no row and no panel', $q$
  SELECT pg_temp.sup('EN2') || '|' || pg_temp.filas('EN2') || '|' || pg_temp.panel('EN2', 'DX')$q$, '||NONE');
SELECT pg_temp.assert_eq('E: EN2 leads but does not supervise through Grupos de Vida', $q$
  SELECT pg_temp.acceso('EN2')$q$, 't/f/f');
SELECT pg_temp.assert_eq('E: MA, whose Dream Team dirigido DX leads only in Grupos de Vida, reads no 1:1 and no row', $q$
  SELECT pg_temp.sup('MA') || '|' || pg_temp.filas('MA')$q$, '|');
SELECT pg_temp.assert_eq('E: MA leads and takes part but does not supervise', $q$
  SELECT pg_temp.acceso('MA')$q$, 't/f/t');

-- ── G. a director de etapa keeps his Grupos de Vida chain ───────────

SELECT pg_temp.assert_eq('G: DX reads k4 and k6 (GX left: history), never k5 (LB→VB, Dream Team)', $q$
  SELECT pg_temp.sup('DX')$q$, 'k4,k6');
SELECT pg_temp.assert_eq('G: DX''s row for LB has the GDV context only and counts k4 and k6', $q$
  SELECT pg_temp.filas('DX')$q$, 'LB:GDV: ZZ PA G2:1:2');
SELECT pg_temp.assert_eq('G: DX''s panel of LB: GB and k4, k6', $q$
  SELECT pg_temp.panel('DX', 'LB')$q$, 'GB#k4,k6');
SELECT pg_temp.assert_eq('G: DX leads, supervises and takes part', $q$
  SELECT pg_temp.acceso('DX')$q$, 't/t/t');

-- ── T. admin and pastor read everything, as before ──────────────────

SELECT pg_temp.assert_eq('T: admin reads every 1:1', $q$SELECT pg_temp.sup('ADM')$q$, 'k1,k2,k3,k4,k5,k6,k7');
SELECT pg_temp.assert_eq('T: pastor reads every 1:1', $q$SELECT pg_temp.sup('PAS')$q$, 'k1,k2,k3,k4,k5,k6,k7');
SELECT pg_temp.assert_eq('T: admin reads every leader with all its contexts', $q$SELECT pg_temp.filas('ADM')$q$,
  'DX:Director de etapa: ZZ PA S1:1:1, EN:Dream Team: ZZ PA EQ:3:1, EN2:Dream Team: ZZ PA EQ3:1:0, '
  || 'LB:Dream Team: ZZ PA EQ2|GDV: ZZ PA G2:2:3, MA:Dream Team: ZZ PA EQ|GDV: ZZ PA G1:3:2');
SELECT pg_temp.assert_eq('T: pastor reads the same leaders', $q$SELECT pg_temp.filas('PAS') = pg_temp.filas('ADM')$q$, 'true');
SELECT pg_temp.assert_eq('T: admin''s panel of LB holds both áreas', $q$SELECT pg_temp.panel('ADM', 'LB')$q$, 'GB,VB#k4,k5,k6');
SELECT pg_temp.assert_eq('T: admin and pastor supervise', $q$SELECT pg_temp.acceso('ADM') || ' ' || pg_temp.acceso('PAS')$q$, 'f/t/f f/t/f');

-- ── M. a plain member and no session ────────────────────────────────

SELECT pg_temp.assert_eq('M: a plain member reads nothing and only takes part', $q$
  SELECT pg_temp.sup('GM') || '|' || pg_temp.filas('GM') || '|' || pg_temp.panel('GM', 'MA') || '|' || pg_temp.acceso('GM')$q$,
  '||NONE|f/f/t');
SELECT pg_temp.assert_eq('M: no session reads nothing', $q$
  SELECT pg_temp.sup(NULL) || '|' || pg_temp.filas(NULL) || '|' || pg_temp.panel(NULL, 'MA') || '|' || pg_temp.acceso(NULL)$q$,
  '||NONE|f/f/f');

-- ── P. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('P: signature, privileges (anon/authenticated/service_role), definer and search_path, one definition each', $q$
  SELECT string_agg(p.oid::regprocedure::text || ':'
                    || has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/'
                    || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/'
                    || has_function_privilege('service_role', p.oid, 'EXECUTE')::text || '/'
                    || p.prosecdef::text || '/' || coalesce(array_to_string(p.proconfig, ';'), '-'),
                    ', ' ORDER BY p.proname::text COLLATE "C")
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('uno_a_uno_contexto_area', 'uno_a_uno_supervisados_por_area', 'uno_a_uno_supervisados_de',
                       'uno_a_uno_supervision', 'uno_a_uno_supervision_cargos', 'uno_a_uno_supervision_lideres',
                       'uno_a_uno_supervision_lider', 'uno_a_uno_acceso')$q$,
  'uno_a_uno_acceso():false/true/true/true/search_path=public, '
  || 'uno_a_uno_contexto_area(text):false/false/true/false/-, '
  || 'uno_a_uno_supervisados_de(uuid):false/false/true/true/search_path=public, '
  || 'uno_a_uno_supervisados_por_area(uuid):false/false/true/true/search_path=public, '
  || 'uno_a_uno_supervision(timestamp with time zone,timestamp with time zone):false/true/true/true/search_path=public, '
  || 'uno_a_uno_supervision_cargos(uuid,boolean):false/false/true/true/search_path=public, '
  || 'uno_a_uno_supervision_lider(uuid,integer,text):false/true/true/true/search_path=public, '
  || 'uno_a_uno_supervision_lideres(integer):false/true/true/true/search_path=public');
SELECT pg_temp.assert_eq('P: the área helper is immutable, the chain stable', $q$
  SELECT string_agg(p.proname || '=' || p.provolatile::text, ',' ORDER BY p.proname::text COLLATE "C")
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('uno_a_uno_contexto_area', 'uno_a_uno_supervisados_por_area')$q$,
  'uno_a_uno_contexto_area=i,uno_a_uno_supervisados_por_area=s');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_pa_failures);
END;
$$;
