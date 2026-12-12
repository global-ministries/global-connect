-- T6, S6 (odd/tasks/recesos-y-temporadas.md: "Lista de grupos sin reporte con
-- su líder y semanas sin reportar") — migration
-- 20261208490000_gdv_grupos_sin_reporte.sql: gdv_grupos_sin_reporte lists the
-- scoped active groups running the last complete week (season overlaps it,
-- fecha_creacion by its Sunday) that did not report it (no event, or a
-- meeting without marks; only «no hubo reunión» counts as reported), with
-- segmento, campus, current leaders (name, phone), last report, weeks
-- without report and weeks running of the last p_semanas.
--
-- Covers:
--   l. The list: G1 (marks) and G4 (only «no hubo reunión») reported, G6
--      (season ended before the last complete week) and G7 (activo false)
--      are out; G2 (never reported) 4 of 4; G3 (a meeting without marks the
--      last week, marks the week before, nothing the third, «no hubo
--      reunión» the fourth) 2 of 4, last report H-14, campus, two current
--      leaders (the one who left is out); G5 (created the week before) 2 of
--      2; G8 (season from the last complete week) 1 of 1; G9 (the last
--      week a «no hubo reunión» and a meeting without marks: not a report,
--      so its last report is H-21) 3 of 4, its leader without apellido
--      named without a trailing space; G10 (marks in the current incomplete
--      week, after the window, which do not count) 3 of 4, last report
--      H-14. Order by weeks without report, segmento, nombre. p_semanas 1.
--   w. semana (Monday of the last complete week) and p_semanas bounded to
--      1..12 (the weeks G2, which never reported, ran in the window).
--   s. Scopes: the director general his Seg 1 (gdv_dg_grupos_visibles); the
--      Dirección de GdV the admin's payload; a director de etapa the groups
--      linked to him (G2, G5; G1 reported); a director de etapa without
--      links nothing.
--   k. Payload keys.
--   a. Audiences: admin 'iglesia', director general 'director_general',
--      Dirección de GdV 'direccion_gdv', directores de etapa
--      'director_etapa', a plain member and no session sin_autoridad
--      (42501).
--   d. gdv_dirige_grupos_vida: true only for the Dirección de GdV (not the
--      admin, the director general, a director de etapa, a member nor
--      without session).
--   c. Catalog: definer, stable, empty search_path, one signature, EXECUTE
--      for authenticated only (both functions).
--   r. Recesos (S1: a receso week does not count; run last, they add
--      recesos): a Seg 2 receso over the last complete week drops every
--      Seg 2 group (G5, G8, G9, G10) and leaves Seg 1 as it was; then a
--      Seg 1 receso over the third week (H-21) leaves it out of N and M:
--      G2 3/3, G3 1/3.
--
-- Run against STAGING, after applying the migration, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state is written as the connection role. Without the migration every case
-- but a0 fails (no function) (RED).
--
-- Staging must hold the Grupos de Vida root and a campus (a0).
--
-- Dates: H = talleres_hoy() (H - 7 is in the last complete week, H - 14,
-- H - 21 and H - 28 in the three before); L1 = the Monday of the last
-- complete week.
--
-- People (usuario n, «ZZ GsrP», apellido 'L' || n but 13 ''; account for 1-6):
--   1 ADMIN · 2 DG (director-general, Seg 1) · 3 DGDV (dream_team.direct on
--   the staging Grupos de Vida root) · 4 MIEMBRO (no role) · 5 DE
--   (director-etapa, linked to G1, G2, G5) · 6 DE without links · 10, 11
--   leaders of G3 (10 with phone) · 12 left G3 · 13 leader of G9 · 20-23
--   members.
-- Grupos de Vida (group: segmento, season, events):
--   Seg 1: G1 H-7 1/1 · G2 none · G3 (campus) H-7 a meeting without marks,
--   H-14 1/1, H-28 «no hubo reunión» · G4 H-7 «no hubo reunión» · G7
--   activo false, none.
--   Seg 2: G5 created L1 - 4, none · G6 season ended L1 - 1, none · G8
--   season from L1, none · G9 L1 «no hubo reunión», L1 + 6 a meeting
--   without marks, H-21 1/1 · G10 H-14 1/1, L1 + 7 (current week) 1/1.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_gsr_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_gsr_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_gsr_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c5e10000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'ev' THEN 'a00b' WHEN 'sl' THEN 'a00c' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v::date FROM t_gsr_ctx WHERE k = p_k;
$$;

-- What p_sql returns to person p_n as authenticated (NULL: no session); {"error": SQLSTATE, "msg": SQLERRM}
-- on error. p_sql must not call pg_temp.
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

-- gdv_grupos_sin_reporte(p_semanas) as person p_n; p_semanas NULL calls it without arguments.
CREATE OR REPLACE FUNCTION pg_temp.lista(p_n int, p_semanas int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.llamar(p_n, CASE WHEN p_semanas IS NULL THEN 'SELECT public.gdv_grupos_sin_reporte()'
                                  ELSE format('SELECT public.gdv_grupos_sin_reporte(%s)', p_semanas) END);
$$;

-- The fixture groups in payload order:
-- 'G|sin reporte/activo|last report (H-n, -)|Seg n|campus (campus = the staging campus, -)|leader:phone+…|id ok'.
CREATE OR REPLACE FUNCTION pg_temp.grupos(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE coalesce((
    SELECT string_agg(concat_ws('|',
             replace(g ->> 'nombre', 'ZZ Gsr ', ''),
             (g ->> 'semanas_sin_reporte') || '/' || (g ->> 'semanas_activo'),
             CASE WHEN g ->> 'ultimo_reporte' IS NULL THEN '-'
                  ELSE 'H-' || (pg_temp.d('h') - (g ->> 'ultimo_reporte')::date) END,
             replace(g ->> 'segmento', 'ZZ Gsr ', ''),
             CASE WHEN g ->> 'campus' IS NULL THEN '-'
                  WHEN g ->> 'campus' = (SELECT v FROM t_gsr_ctx WHERE k = 'campus_nombre') THEN 'campus'
                  ELSE g ->> 'campus' END,
             coalesce((SELECT string_agg(replace(l ->> 'nombre', 'ZZ GsrP ', '') || ':' || coalesce(l ->> 'telefono', '-'),
                                         '+' ORDER BY ol)
                         FROM jsonb_array_elements(g -> 'lideres') WITH ORDINALITY AS y(l, ol)), '-'),
             CASE WHEN (g ->> 'grupo_id')::uuid = pg_temp.id('gr', substr(g ->> 'nombre', 9)::int)
                  THEN 'id ok' ELSE 'id ' || (g ->> 'grupo_id') END),
           ' ; ' ORDER BY o)
      FROM jsonb_array_elements(p -> 'grupos') WITH ORDINALITY AS x(g, o)
     WHERE g ->> 'nombre' LIKE 'ZZ Gsr G%'), '') END;
$$;

-- The keys of an object, sorted and comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(p) k)
              ELSE coalesce(p::text, 'NULL') END;
$$;

-- The distinct key sets of the objects of a jsonb array, '|'-joined.
CREATE OR REPLACE FUNCTION pg_temp.claves_filas(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT string_agg(DISTINCT pg_temp.claves(x), '|') FROM jsonb_array_elements(p) x;
$$;

-- 'alcance' or 'SQLSTATE message'.
CREATE OR REPLACE FUNCTION pg_temp.alcance(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN (p ->> 'error') || ' ' || (p ->> 'msg') ELSE coalesce(p ->> 'alcance', 'null') END;
$$;

-- ── fixture 1: people and roles (as the connection role) ─────────────

INSERT INTO t_gsr_ctx (k, v) VALUES
  ('h', public.talleres_hoy()::text),
  ('lunes1', (public.talleres_hoy() - (extract(isodow FROM public.talleres_hoy())::int - 1) - 7)::text),
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1)),
  ('campus', (SELECT c.id::text FROM public.campus c ORDER BY c.id LIMIT 1));
INSERT INTO t_gsr_ctx (k, v)
SELECT 'campus_nombre', c.nombre FROM public.campus c WHERE c.id = (SELECT v::uuid FROM t_gsr_ctx WHERE k = 'campus');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-gsr-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 6) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, telefono, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 6 THEN pg_temp.id('au', n) END, 'ZZ GsrP', CASE WHEN n = 13 THEN '' ELSE 'L' || n END,
       CASE WHEN n <= 6 THEN 'zz-gsr-' || n || '@example.test' END,
       CASE WHEN n = 10 THEN '04147820010' END, 'Soltero', 'Femenino'
  FROM (SELECT generate_series(1, 6) UNION ALL SELECT generate_series(10, 13) UNION ALL SELECT generate_series(20, 23)) AS s(n);

-- Only the recesos the fixture adds (r): a staging receso over the window
-- would change every case. Rolled back with the suite.
DELETE FROM public.recesos WHERE ambito = 'grupos_vida';

-- Only what the fixture grants.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 21) n);
-- DGDV directs the Grupos de Vida root. A missing staging root must never
-- become a global (NULL scope) grant; a0 reports it.
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', 3), 'dream_team.direct', 'dream_team', 'equipo', v FROM t_gsr_ctx
 WHERE k = 'gdv_raiz' AND v IS NOT NULL;

-- ── fixture 2: Grupos de Vida ────────────────────────────────────────

INSERT INTO public.segmentos (id, nombre)
SELECT pg_temp.id('sg', n), 'ZZ Gsr Seg ' || n FROM generate_series(1, 2) AS n;
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Gsr Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Gsr Temporada nueva', pg_temp.d('lunes1'), DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 3), 'ZZ Gsr Temporada que terminó', DATE '2000-01-01', pg_temp.d('lunes1') - 1, true, 'activa');
-- (grupo, segmento, temporada, activo, created days before L1 (NULL = 2000-01-01), campus).
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion, campus_id)
SELECT pg_temp.id('gr', x.n), 'ZZ Gsr G' || x.n, pg_temp.id('te', x.te), pg_temp.id('sg', x.sg), x.activo, 'aprobado', false,
       coalesce(pg_temp.d('lunes1') - x.antes, DATE '2000-01-01')::timestamptz,
       CASE WHEN x.campus THEN (SELECT v::uuid FROM t_gsr_ctx WHERE k = 'campus') END
  FROM (VALUES (1, 1, 1, true, NULL::int, false), (2, 1, 1, true, NULL, false), (3, 1, 1, true, NULL, true),
               (4, 1, 1, true, NULL, false), (5, 2, 1, true, 4, false), (6, 2, 3, true, NULL, false),
               (7, 1, 1, false, NULL, false), (8, 2, 2, true, NULL, false), (9, 2, 1, true, NULL, false),
               (10, 2, 1, true, NULL, false))
       AS x(n, sg, te, activo, antes, campus);

-- (grupo, usuario, rol, left).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, 'activo', pg_temp.d('h') - 100,
       CASE WHEN m.salio THEN pg_temp.d('h') - 30 END
  FROM (VALUES (3, 10, 'Líder', false), (3, 11, 'Líder', false), (3, 12, 'Líder', true),
               (1, 20, 'Miembro', false), (3, 21, 'Miembro', false), (9, 13, 'Líder', false),
               (9, 22, 'Miembro', false), (10, 23, 'Miembro', false)) AS m(g, u, rol, salio);

-- (evento, grupo, days before H, no_hubo_reunion).
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', x.ev), pg_temp.id('gr', x.g), pg_temp.d('h') - x.dias, x.no_hubo, 0
  FROM (VALUES (1, 1, 7, false), (2, 3, 7, false), (3, 3, 14, false), (4, 3, 28, true), (5, 4, 7, true))
       AS x(ev, g, dias, no_hubo);
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia) VALUES
  (pg_temp.id('ev', 1), pg_temp.id('us', 20), true, 'presente'),
  (pg_temp.id('ev', 3), pg_temp.id('us', 21), true, 'presente');
-- G9 and G10 by date: (evento, grupo, fecha, no_hubo_reunion, presente mark of 22 / 23 or none).
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', x.ev), pg_temp.id('gr', x.g), x.fecha, x.no_hubo, 0
  FROM (VALUES (6, 9, pg_temp.d('lunes1'), true), (7, 9, pg_temp.d('lunes1') + 6, false),
               (8, 9, pg_temp.d('h') - 21, false), (9, 10, pg_temp.d('h') - 14, false),
               (10, 10, pg_temp.d('lunes1') + 7, false)) AS x(ev, g, fecha, no_hubo);
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia) VALUES
  (pg_temp.id('ev', 8), pg_temp.id('us', 22), true, 'presente'),
  (pg_temp.id('ev', 9), pg_temp.id('us', 23), true, 'presente'),
  (pg_temp.id('ev', 10), pg_temp.id('us', 23), true, 'presente');

INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 2), pg_temp.id('sg', 1), 'segmento');
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 5), 'director_etapa'),
  (pg_temp.id('sl', 2), pg_temp.id('sg', 2), pg_temp.id('us', 5), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id)
SELECT pg_temp.id('sl', l.sl), pg_temp.id('gr', l.g)
  FROM (VALUES (1, 1), (1, 2), (2, 5)) AS l(sl, g);

-- After the links: a trigger may already derive director-etapa from them.
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'director-general'), (5, 'director-etapa'), (6, 'director-etapa')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol
ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING;

SELECT pg_temp.assert_eq('a0: staging holds the Grupos de Vida root and a campus',
  $q$SELECT (EXISTS (SELECT 1 FROM t_gsr_ctx WHERE k = 'gdv_raiz' AND v IS NOT NULL)
             AND EXISTS (SELECT 1 FROM t_gsr_ctx WHERE k = 'campus_nombre' AND v IS NOT NULL))::text$q$, 'true');

-- ── l. the list ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('l1: the admin, 4 weeks: G2 4/4 never; G10 3/4 last H-14 (not the current week); G9 3/4 last H-21 (the mixed week is no report), its leader without apellido; G3 2/4 last H-14 with campus and its two current leaders; G5 2/2; G8 1/1; G1, G4, G6, G7 out',
  $q$SELECT pg_temp.grupos(pg_temp.lista(1, NULL))$q$,
  'G2|4/4|-|Seg 1|-|-|id ok ; G10|3/4|H-14|Seg 2|-|-|id ok ; G9|3/4|H-21|Seg 2|-|ZZ GsrP:-|id ok'
  || ' ; G3|2/4|H-14|Seg 1|campus|L10:04147820010+L11:-|id ok ; G5|2/2|-|Seg 2|-|-|id ok ; G8|1/1|-|Seg 2|-|-|id ok');
SELECT pg_temp.assert_eq('l2: p_semanas 1: every group 1/1, by segmento and nombre; the last report is not cut by the window''s start',
  $q$SELECT pg_temp.grupos(pg_temp.lista(1, 1))$q$,
  'G2|1/1|-|Seg 1|-|-|id ok ; G3|1/1|H-14|Seg 1|campus|L10:04147820010+L11:-|id ok ; G10|1/1|H-14|Seg 2|-|-|id ok'
  || ' ; G5|1/1|-|Seg 2|-|-|id ok ; G8|1/1|-|Seg 2|-|-|id ok ; G9|1/1|H-21|Seg 2|-|ZZ GsrP:-|id ok');

-- ── w. weeks ─────────────────────────────────────────────────────────

-- G2's 'sin reporte/activo' for p_semanas n.
CREATE OR REPLACE FUNCTION pg_temp.g2(p_semanas int) RETURNS text LANGUAGE sql AS $$
  SELECT split_part(split_part(pg_temp.grupos(pg_temp.lista(1, p_semanas)), ' ; ', 1), '|', 2);
$$;

SELECT pg_temp.assert_eq('w1: semana is L1; p_semanas NULL 4, 99 12, 0 1, 2 2',
  $q$SELECT concat_ws('|', ((pg_temp.lista(1, NULL) ->> 'semana')::date = pg_temp.d('lunes1'))::text,
                      pg_temp.g2(NULL), pg_temp.g2(99), pg_temp.g2(0), pg_temp.g2(2))$q$,
  'true|4/4|12/12|1/1|2/2');

-- ── s. scopes ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('s1: the director general, his Seg 1: G2 and G3',
  $q$SELECT pg_temp.grupos(pg_temp.lista(2, NULL))$q$,
  'G2|4/4|-|Seg 1|-|-|id ok ; G3|2/4|H-14|Seg 1|campus|L10:04147820010+L11:-|id ok');
SELECT pg_temp.assert_eq('s2: the Dirección de GdV reads the admin''s payload but alcance',
  $q$SELECT (d ->> 'alcance') || '|' || ((d - 'alcance') = (a - 'alcance'))::text
       FROM (SELECT pg_temp.lista(1, NULL) AS a, pg_temp.lista(3, NULL) AS d) x$q$,
  'direccion_gdv|true');
SELECT pg_temp.assert_eq('s3: a director de etapa, the groups linked to him: G2 and G5 (G1 reported)',
  $q$SELECT pg_temp.grupos(pg_temp.lista(5, NULL)) || ' / ' || jsonb_array_length(pg_temp.lista(5, NULL) -> 'grupos')$q$,
  'G2|4/4|-|Seg 1|-|-|id ok ; G5|2/2|-|Seg 2|-|-|id ok / 2');
SELECT pg_temp.assert_eq('s4: a director de etapa without links: no group',
  $q$SELECT pg_temp.alcance(p) || '|' || (p -> 'grupos')::text FROM (SELECT pg_temp.lista(6, NULL) AS p) x$q$,
  'director_etapa|[]');

-- ── k. keys ──────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('k1: exact key sets of the payload, its groups and their leaders',
  $q$SELECT concat_ws(' ; ', pg_temp.claves(p), pg_temp.claves_filas(p -> 'grupos'),
                      (SELECT pg_temp.claves_filas(g -> 'lideres') FROM jsonb_array_elements(p -> 'grupos') g
                        WHERE g ->> 'nombre' = 'ZZ Gsr G3'))
       FROM (SELECT pg_temp.lista(2, NULL) AS p) x$q$,
  'alcance,grupos,semana ; campus,grupo_id,lideres,nombre,segmento,semanas_activo,semanas_sin_reporte,ultimo_reporte'
  || ' ; id,nombre,telefono');

-- ── a. audiences ─────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: admin iglesia, DG director_general, Dirección de GdV direccion_gdv, directores de etapa director_etapa, member and no session 42501',
  $q$SELECT string_agg(pg_temp.alcance(pg_temp.lista(n, NULL)), ',' ORDER BY o)
       FROM unnest(ARRAY[1, 2, 3, 5, 6, 4, NULL]) WITH ORDINALITY AS x(n, o)$q$,
  'iglesia,director_general,direccion_gdv,director_etapa,director_etapa,42501 sin_autoridad,42501 sin_autoridad');

-- ── d. the Dirección de GdV fact ─────────────────────────────────────

SELECT pg_temp.assert_eq('d1: gdv_dirige_grupos_vida for admin, DG, DGDV, DE, member, no session',
  $q$SELECT string_agg(coalesce(r ->> 'error', r ->> 'v'), ',' ORDER BY o)
       FROM unnest(ARRAY[1, 2, 3, 5, 4, NULL]) WITH ORDINALITY AS x(n, o)
       CROSS JOIN LATERAL pg_temp.llamar(n, 'SELECT jsonb_build_object(''v'', public.gdv_dirige_grupos_vida())') AS r$q$,
  'false,false,true,false,false,false');

-- ── c. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: definer, stable, empty search_path, authenticated only, one signature each',
  $q$SELECT string_agg(concat_ws('|', p.proname, pg_get_function_identity_arguments(p.oid), p.prosecdef,
                                 p.provolatile::text, array_to_string(p.proconfig, ','),
                                 has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                                 has_function_privilege('anon', p.oid, 'EXECUTE'),
                                 EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')),
                       ' ; ' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('gdv_dirige_grupos_vida', 'gdv_grupos_sin_reporte')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'gdv_dirige_grupos_vida||t|s|search_path=""|t|f|f ; gdv_grupos_sin_reporte|p_semanas integer|t|s|search_path=""|t|f|f');

-- ── r. recesos (last: they change the list) ───────────────────────────────

-- Seg 2 in receso the whole last complete week (L1 .. L1 + 6).
INSERT INTO public.recesos (ambito, fecha_inicio, fecha_fin, motivo, segmento_id) VALUES
  ('grupos_vida', pg_temp.d('lunes1'), pg_temp.d('lunes1') + 6, 'ZZ Gsr receso Seg 2', pg_temp.id('sg', 2));

SELECT pg_temp.assert_eq('r1: Seg 2 in receso the last complete week: G5, G8, G9, G10 out; Seg 1 unchanged',
  $q$SELECT pg_temp.grupos(pg_temp.lista(1, NULL))$q$,
  'G2|4/4|-|Seg 1|-|-|id ok ; G3|2/4|H-14|Seg 1|campus|L10:04147820010+L11:-|id ok');

-- Seg 1 in receso the third week of the window (L1 - 14 .. L1 - 8, the week of H - 21).
INSERT INTO public.recesos (ambito, fecha_inicio, fecha_fin, motivo, segmento_id) VALUES
  ('grupos_vida', pg_temp.d('lunes1') - 14, pg_temp.d('lunes1') - 8, 'ZZ Gsr receso Seg 1', pg_temp.id('sg', 1));

SELECT pg_temp.assert_eq('r2: a Seg 1 receso week inside the window is out of N and M: G2 3/3, G3 1/3 (its empty third week)',
  $q$SELECT pg_temp.grupos(pg_temp.lista(1, NULL))$q$,
  'G2|3/3|-|Seg 1|-|-|id ok ; G3|1/3|H-14|Seg 1|campus|L10:04147820010+L11:-|id ok');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_gsr_failures);
END;
$$;
