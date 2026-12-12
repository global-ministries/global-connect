-- S8 (odd/tasks/copiloto.md, L24: "debe ser la asistencia segun los grupos
-- activos, si un grupo no reporto es una alerta porque todos deberian
-- reportar"; «Por grupo, sin reporte = 0 %») — migration
-- 20261208460000_gdv_asistencia_todos_los_grupos.sql: the attendance % of
-- gdv_iglesia_salud (por_semana) and gdv_segmentos_resumen (segmentos) is the
-- average over the scoped groups running that week (season overlaps the
-- week, fecha_creacion by its Sunday; other weeks left out, not 0) of each
-- group's % (presente marks / marks of that group that week, no_hubo_reunion
-- events out); a group with no report that week, or with a meeting (event
-- not marked no_hubo_reunion) without any mark, is sin reporte and counts
-- 0 % (also in grupos_con_reporte and totales); a group whose events that
-- week are all «no hubo reunión» reported and is left out of the average;
-- NULL when no group is in it. por_semana.grupos_activos = M of «N de M».
--
-- Covers:
--   p. gdv_iglesia_salud: Seg 1, three groups at 100 %, 50 % and no report:
--      50 (the marks would give 67); the week before, one group at 50 % and
--      two without report: 17. Seg 2: the «no hubo reunión» group is out
--      (80 % and no report: 40, not 27). Seg 3: a group of ten at 10 % and a
--      group of one at 100 %: 55, sizes do not weigh (the marks would give
--      18). Seg 5: its only group did not report: 0, not NULL. Seg 4: its
--      only group reported «no hubo reunión»: NULL. The director general
--      (Seg 1 and Seg 2): 46, and 8 the week before. Seg 6: a meeting
--      without marks is an incomplete report, 0 %: with a group at 100 %, 50
--      (not 100); sin reporte: out of grupos_con_reporte, in
--      requieren_atencion. Seg 7: G13's season starts in the last complete
--      week and G14 was created in the week before: 50 (G13 100, G14 0),
--      then 0 (only G14), then NULL (nobody ran), with grupos_activos 2, 1, 0.
--   s. gdv_segmentos_resumen, same rule per segmento: p_semanas 1 and 2
--      (one value per group and week), the order by porcentaje; the director
--      general his segments; the Dirección de GdV what the admin reads.
--   t. totales (sanos, requieren_atencion, en_riesgo), presentes (distinct
--      people) and grupos_con_reporte of groups that reported with marks.
--   k. Payload keys of both: por_semana adds grupos_activos.
--   a. Unchanged audiences: admin 'iglesia', director general
--      'director_general', Dirección de GdV 'direccion_gdv', a plain member
--      sin_autoridad (42501).
--   c. Unchanged catalog: definer, stable, empty search_path, one signature,
--      EXECUTE for authenticated only.
--
-- Run against STAGING, after applying the migration, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state is written as the connection role. Against the first version of
-- 20261208460000 (no per-week eligibility, a meeting without marks counted
-- as reported), p1-p9, s1, s2, s4, t2 and k1 fail (no grupos_activos, G11
-- reported, Seg 7's earlier weeks 0) (RED); t1, s3, a0-a1 and c1 pin
-- behavior that does not change.
--
-- Staging must hold the Grupos de Vida root (a0).
--
-- Dates: H = talleres_hoy() (H - 7 is in the last complete week, H - 14 in
-- the one before); L1 = the Monday of the last complete week. Every group
-- was created on 2000-01-01 but G14 (L1 - 4, the Thursday of the week
-- before); every group is in the 2000-2099 season but G13 (from L1).
--
-- People (usuario n, «ZZ AsgP», apellido 'U' || n; account for 1-4):
--   1 ADMIN · 2 DG (director-general, Seg 1 and Seg 2) · 3 DGDV
--   (dream_team.direct on the staging Grupos de Vida root) · 4 MIEMBRO (no
--   role) · 20-45 GdV members, each in one group.
-- Grupos de Vida (group: segmento; marks presente/total):
--   Seg 1: G1 H-7 2/2 (100 %), H-14 1/2 (50 %) · G2 H-7 2/4 (50 %) · G3 no
--   report.
--   Seg 2: G4 H-7 no_hubo_reunion (1 presente mark) · G5 H-7 4/5 (80 %) · G6
--   no report.
--   Seg 3: G7 H-7 1/10 (10 %) · G8 H-7 1/1 (100 %).
--   Seg 4: G9 H-7 no_hubo_reunion (1 presente mark).
--   Seg 5: G10 no report.
--   Seg 6: G11 H-7 a meeting (not no_hubo_reunion) without marks · G12 H-7
--   1/1 (100 %).
--   Seg 7: G13 (season from L1) H-7 1/1 (100 %) · G14 (created L1 - 4) no
--   report.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_asg_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_asg_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_asg_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0b50000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'ev' THEN 'a00b' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v::date FROM t_asg_ctx WHERE k = p_k;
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

-- gdv_iglesia_salud(p_semanas, Seg p_seg) as person p_n.
CREATE OR REPLACE FUNCTION pg_temp.salud(p_n int, p_semanas int, p_seg int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.llamar(p_n, format('SELECT public.gdv_iglesia_salud(%s, %L::uuid)', p_semanas,
                                    CASE WHEN p_seg IS NOT NULL THEN pg_temp.id('sg', p_seg) END));
$$;

-- gdv: 'alcance|grupos|sanos|requieren_atencion|en_riesgo'.
CREATE OR REPLACE FUNCTION pg_temp.gdv_tot(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text
              ELSE concat_ws('|', p ->> 'alcance', p -> 'totales' ->> 'grupos', p -> 'totales' ->> 'sanos',
                             p -> 'totales' ->> 'requieren_atencion', p -> 'totales' ->> 'en_riesgo') END;
$$;

-- gdv: 'porcentaje:presentes:grupos_con_reporte/grupos_activos' per week, most recent first (NULL = '-').
CREATE OR REPLACE FUNCTION pg_temp.gdv_sem(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(coalesce(w ->> 'porcentaje', '-') || ':' || (w ->> 'presentes') || ':' || (w ->> 'grupos_con_reporte')
                      || '/' || coalesce(w ->> 'grupos_activos', 'none'),
                      ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'por_semana') WITH ORDINALITY AS x(w, o)) END;
$$;

-- Segments: the fixture segments in payload order, 'segmento:grupos:porcentaje'
-- («ZZ Asg » cut, NULL = '-'), 'none' without any.
CREATE OR REPLACE FUNCTION pg_temp.segs(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE coalesce((
    SELECT string_agg(replace(s ->> 'segmento', 'ZZ Asg ', '') || ':' || (s ->> 'grupos') || ':'
                      || coalesce(s ->> 'porcentaje', '-'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'segmentos') WITH ORDINALITY AS x(s, o)
     WHERE s ->> 'segmento' LIKE 'ZZ Asg %'), 'none') END;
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

-- Both RPCs called without arguments by person p_n:
-- 'fn:alcance' or 'fn:SQLSTATE message', comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.audiencia(p_n int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_fn text;
  v_r jsonb;
  v_out text[] := ARRAY[]::text[];
BEGIN
  FOREACH v_fn IN ARRAY ARRAY['gdv_iglesia_salud', 'gdv_segmentos_resumen'] LOOP
    v_r := pg_temp.llamar(p_n, 'SELECT public.' || v_fn || '()');
    v_out := v_out || (v_fn || ':' || CASE WHEN v_r ? 'error' THEN (v_r ->> 'error') || ' ' || (v_r ->> 'msg')
                                           ELSE coalesce(v_r ->> 'alcance', 'null') END);
  END LOOP;
  RETURN array_to_string(v_out, ',');
END;
$$;

-- ── fixture 1: people and roles (as the connection role) ─────────────

INSERT INTO t_asg_ctx (k, v) VALUES
  ('h', public.talleres_hoy()::text),
  ('lunes1', (public.talleres_hoy() - (extract(isodow FROM public.talleres_hoy())::int - 1) - 7)::text),
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1));

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-asg-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 4) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 4 THEN pg_temp.id('au', n) END, 'ZZ AsgP', 'U' || n,
       CASE WHEN n <= 4 THEN 'zz-asg-' || n || '@example.test' END,
       '98766' || lpad(n::text, 3, '0'), '0414781' || lpad(n::text, 4, '0'), DATE '1990-05-17',
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM (SELECT generate_series(1, 4) UNION ALL SELECT generate_series(20, 45)) AS s(n);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'director-general')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

-- Only what the fixture grants.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 45) n);
-- DGDV directs the Grupos de Vida root. A missing staging root must never
-- become a global (NULL scope) grant; a0 reports it.
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', 3), 'dream_team.direct', 'dream_team', 'equipo', v FROM t_asg_ctx
 WHERE k = 'gdv_raiz' AND v IS NOT NULL;

-- ── fixture 2: Grupos de Vida ────────────────────────────────────────

INSERT INTO public.segmentos (id, nombre)
SELECT pg_temp.id('sg', n), 'ZZ Asg Seg ' || n FROM generate_series(1, 7) AS n;
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Asg Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Asg Temporada 2', pg_temp.d('lunes1'), DATE '2099-12-31', true, 'activa');
-- (grupo, segmento, temporada, created days before L1; NULL = 2000-01-01).
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion)
SELECT pg_temp.id('gr', x.n), 'ZZ Asg G' || x.n, pg_temp.id('te', x.te), pg_temp.id('sg', x.sg), true, 'aprobado', false,
       coalesce(pg_temp.d('lunes1') - x.antes, DATE '2000-01-01')::timestamptz
  FROM (VALUES (1, 1, 1, NULL::int), (2, 1, 1, NULL), (3, 1, 1, NULL), (4, 2, 1, NULL), (5, 2, 1, NULL),
               (6, 2, 1, NULL), (7, 3, 1, NULL), (8, 3, 1, NULL), (9, 4, 1, NULL), (10, 5, 1, NULL), (11, 6, 1, NULL),
               (12, 6, 1, NULL), (13, 7, 2, NULL), (14, 7, 1, 4))
       AS x(n, sg, te, antes);
INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 2), pg_temp.id('sg', 1), 'segmento'),
  (pg_temp.id('us', 2), pg_temp.id('sg', 2), 'segmento');
-- (grupo, first member, last member).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', u.n), 'Miembro'::public.enum_rol_grupo, 'activo', pg_temp.d('h') - 100, NULL
  FROM (VALUES (1, 20, 21), (2, 22, 25), (4, 26, 26), (5, 27, 31), (7, 32, 41), (8, 42, 42), (9, 43, 43),
               (12, 44, 44), (13, 45, 45)) AS m(g, desde, hasta)
  CROSS JOIN LATERAL generate_series(m.desde, m.hasta) AS u(n);
-- (evento, grupo, days before H, no_hubo_reunion).
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', x.ev), pg_temp.id('gr', x.g), pg_temp.d('h') - x.dias, x.no_hubo, 0
  FROM (VALUES (1, 1, 7, false), (2, 2, 7, false), (3, 4, 7, true), (4, 5, 7, false),
               (5, 7, 7, false), (6, 8, 7, false), (7, 9, 7, true), (8, 1, 14, false),
               (9, 11, 7, false), (10, 12, 7, false), (11, 13, 7, false)) AS x(ev, g, dias, no_hubo);
-- (evento, first member, last member, presente).
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia)
SELECT pg_temp.id('ev', a.ev), pg_temp.id('us', u.n), a.p, CASE WHEN a.p THEN 'presente' ELSE 'ausente' END
  FROM (VALUES (1, 20, 21, true),
               (2, 22, 23, true), (2, 24, 25, false),
               (3, 26, 26, true),
               (4, 27, 30, true), (4, 31, 31, false),
               (5, 32, 32, true), (5, 33, 41, false),
               (6, 42, 42, true),
               (7, 43, 43, true),
               (8, 20, 20, true), (8, 21, 21, false),
               (10, 44, 44, true),
               (11, 45, 45, true)) AS a(ev, desde, hasta, p)
  CROSS JOIN LATERAL generate_series(a.desde, a.hasta) AS u(n);

SELECT pg_temp.assert_eq('a0: staging holds the Grupos de Vida root',
  $q$SELECT (EXISTS (SELECT 1 FROM t_asg_ctx WHERE k = 'gdv_raiz' AND v IS NOT NULL))::text$q$, 'true');

-- ── p. gdv_iglesia_salud ─────────────────────────────────────────────

SELECT pg_temp.assert_eq('p1: Seg 1, groups at 100 %, 50 % and without report: 50 (marks 4 of 6 would be 67)',
  $q$SELECT pg_temp.gdv_sem(pg_temp.salud(1, 1, 1))$q$,
  '50:4:2/3');
SELECT pg_temp.assert_eq('p2: … the week before, G1 at 50 % and G2, G3 without report: 17 (marks 1 of 2 would be 50)',
  $q$SELECT pg_temp.gdv_sem(pg_temp.salud(1, 2, 1))$q$,
  '50:4:2/3,17:1:1/3');
SELECT pg_temp.assert_eq('p3: Seg 2, the «no hubo reunión» group is out: 80 % and no report give 40 (not 27, nor 80)',
  $q$SELECT pg_temp.gdv_sem(pg_temp.salud(1, 1, 2))$q$,
  '40:4:2/3');
SELECT pg_temp.assert_eq('p4: Seg 3, ten people at 10 % and one at 100 %: 55, sizes do not weigh (marks 2 of 11 would be 18)',
  $q$SELECT pg_temp.gdv_sem(pg_temp.salud(1, 1, 3))$q$,
  '55:2:2/2');
SELECT pg_temp.assert_eq('p5: Seg 5, its only group without report: 0, not NULL',
  $q$SELECT pg_temp.gdv_sem(pg_temp.salud(1, 1, 5))$q$,
  '0:0:0/1');
SELECT pg_temp.assert_eq('p6: the director general (Seg 1 and 2): 100, 50, 0, 80, 0 (G4 out) → 46; the week before 50 and five 0 → 8',
  $q$SELECT pg_temp.gdv_sem(pg_temp.llamar(2, 'SELECT public.gdv_iglesia_salud(2)'))$q$,
  '46:8:4/6,8:1:1/6');
SELECT pg_temp.assert_eq('p7: Seg 4, its only group reported «no hubo reunión»: NULL (nobody in the average), reported',
  $q$SELECT pg_temp.gdv_sem(pg_temp.salud(1, 1, 4))$q$,
  '-:0:1/1');
SELECT pg_temp.assert_eq('p8: Seg 6, a meeting without marks (G11) is an incomplete report, 0 %: with G12 at 100 %, 50 (not 100); G11 sin reporte: 1 of 2 reported, requieren_atencion',
  $q$SELECT pg_temp.gdv_sem(pg_temp.salud(1, 1, 6)) || ' / ' || pg_temp.gdv_tot(pg_temp.salud(1, 1, 6))$q$,
  '50:1:1/2 / iglesia|2|1|1|0');
SELECT pg_temp.assert_eq('p9: Seg 7, G13 (season from L1) and G14 (created the week before) enter only the weeks they ran: 50 of 2, 0 of 1 (G13 out, not 0), NULL of 0',
  $q$SELECT pg_temp.gdv_sem(pg_temp.salud(1, 3, 7)) || ' / ' || pg_temp.gdv_tot(pg_temp.salud(1, 3, 7))$q$,
  '50:1:1/2,0:0:0/1,-:0:0/0 / iglesia|2|1|1|0');

-- ── s. gdv_segmentos_resumen ─────────────────────────────────────────

SELECT pg_temp.assert_eq('s1: p_semanas 1, the admin: Seg 3 55, Seg 1 50, Seg 6 50 (G11 meeting without marks 0), Seg 7 50, Seg 2 40 (G4 out), Seg 5 0, Seg 4 NULL last',
  $q$SELECT pg_temp.segs(pg_temp.llamar(1, 'SELECT public.gdv_segmentos_resumen(1)'))$q$,
  'Seg 3:2:55,Seg 1:3:50,Seg 6:2:50,Seg 7:2:50,Seg 2:3:40,Seg 5:1:0,Seg 4:1:-');
SELECT pg_temp.assert_eq('s2: p_semanas 2, one value per running group and week: Seg 1 200/6, Seg 7 100/3 (G13 out the week before, not 0), Seg 3 110/4, Seg 6 100/4, Seg 2 80/5, Seg 4 and 5 0',
  $q$SELECT pg_temp.segs(pg_temp.llamar(1, 'SELECT public.gdv_segmentos_resumen(2)'))$q$,
  'Seg 1:3:33,Seg 7:2:33,Seg 3:2:28,Seg 6:2:25,Seg 2:3:16,Seg 4:1:0,Seg 5:1:0');
SELECT pg_temp.assert_eq('s3: the director general gets his Seg 1 and Seg 2 with the same rule',
  $q$SELECT pg_temp.segs(pg_temp.llamar(2, 'SELECT public.gdv_segmentos_resumen(1)'))$q$,
  'Seg 1:3:50,Seg 2:3:40');
SELECT pg_temp.assert_eq('s4: the Dirección de GdV reads the admin''s segments (p_semanas 1)',
  $q$SELECT (d ->> 'alcance') || '|' || ((d -> 'segmentos') = (a -> 'segmentos'))::text || '|' || pg_temp.segs(d)
       FROM (SELECT pg_temp.llamar(1, 'SELECT public.gdv_segmentos_resumen(1)') AS a,
                    pg_temp.llamar(3, 'SELECT public.gdv_segmentos_resumen(1)') AS d) x$q$,
  'direccion_gdv|true|Seg 3:2:55,Seg 1:3:50,Seg 6:2:50,Seg 7:2:50,Seg 2:3:40,Seg 5:1:0,Seg 4:1:-');

-- ── t. totales and the Dirección de GdV ──────────────────────────────

SELECT pg_temp.assert_eq('t1: totales: Seg 1 G1, G2 (50 % is not < 50) sanos, G3 sin reporte; Seg 3 G7 en riesgo; the DG''s six',
  $q$SELECT pg_temp.gdv_tot(pg_temp.salud(1, 8, 1)) || ' / ' || pg_temp.gdv_tot(pg_temp.salud(1, 8, 3)) || ' / '
            || pg_temp.gdv_tot(pg_temp.llamar(2, 'SELECT public.gdv_iglesia_salud()'))$q$,
  'iglesia|3|2|1|0 / iglesia|2|1|0|1 / director_general|6|4|2|0');
SELECT pg_temp.assert_eq('t2: the Dirección de GdV reads the admin''s payload but alcance (Seg 1, two weeks)',
  $q$SELECT (d ->> 'alcance') || '|' || ((d - 'alcance') = (a - 'alcance'))::text || '|' || pg_temp.gdv_sem(d)
       FROM (SELECT pg_temp.salud(1, 2, 1) AS a, pg_temp.salud(3, 2, 1) AS d) x$q$,
  'direccion_gdv|true|50:4:2/3,17:1:1/3');

-- ── k. keys ──────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('k1: exact key sets of both payloads: por_semana adds grupos_activos',
  $q$SELECT concat_ws(' ; ', pg_temp.claves(g), pg_temp.claves(g -> 'totales'), pg_temp.claves_filas(g -> 'por_semana'),
                      pg_temp.claves(s), pg_temp.claves_filas(s -> 'segmentos'))
       FROM (SELECT pg_temp.llamar(2, 'SELECT public.gdv_iglesia_salud()') AS g,
                    pg_temp.llamar(2, 'SELECT public.gdv_segmentos_resumen()') AS s) x$q$,
  'alcance,por_semana,totales ; en_riesgo,grupos,requieren_atencion,sanos ; en_receso,grupos_activos,grupos_con_reporte,porcentaje,presentes,reunidos_en_receso,semana'
  || ' ; alcance,segmentos ; grupos,porcentaje,segmento,segmento_id');

-- ── a. audiences ─────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: admin iglesia, DG director_general, Dirección de GdV direccion_gdv, member 42501',
  $q$SELECT pg_temp.audiencia(1) || ' / ' || pg_temp.audiencia(2) || ' / ' || pg_temp.audiencia(3) || ' / '
            || pg_temp.audiencia(4)$q$,
  'gdv_iglesia_salud:iglesia,gdv_segmentos_resumen:iglesia'
  || ' / gdv_iglesia_salud:director_general,gdv_segmentos_resumen:director_general'
  || ' / gdv_iglesia_salud:direccion_gdv,gdv_segmentos_resumen:direccion_gdv'
  || ' / gdv_iglesia_salud:42501 sin_autoridad,gdv_segmentos_resumen:42501 sin_autoridad');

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
        AND p.proname IN ('gdv_iglesia_salud', 'gdv_segmentos_resumen')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'gdv_iglesia_salud|p_semanas integer, p_segmento uuid|t|s|search_path=""|t|f|f'
  || ' ; gdv_segmentos_resumen|p_semanas integer|t|s|search_path=""|t|f|f');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_asg_failures);
END;
$$;
