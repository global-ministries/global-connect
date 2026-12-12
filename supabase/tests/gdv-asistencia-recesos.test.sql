-- Recesos T2 (odd/tasks/recesos-y-temporadas.md, S1: "si las ultimas dos
-- semanas de diciembre no hay grupos de vida eso no deberia contar, pero si
-- me gustaria saber que grupos se reunen esas semanas"; "es posible las
-- fechas pasadas configurar esos dias para que no cuente??") — migration
-- 20261208480000_gdv_asistencia_sin_recesos.sql: a group-week in receso
-- (gdv_semana_en_receso) leaves the attendance % and «sin reporte» of every
-- Grupos de Vida statistic; what was recorded that week is kept but does not
-- count; gdv_iglesia_salud.por_semana adds en_receso and reunidos_en_receso.
--
-- Covers (fixed numbers; k = complete weeks back, k = 1 the last one):
--   b. Before any receso the results are the ones without recesos (b1-b6);
--      then the admin saves, with past dates (recesos_guardar), a Seg 1
--      receso on week k = 2 and a whole-church receso on week k = 3, and the
--      same calls change (S1: past weeks change).
--   p. gdv_iglesia_salud: the church-wide week: NULL %, 0 of 0 groups, 4 en
--      receso, 1 reunido (G3 met); the Seg 1 week: only Seg 2 counts (100 %),
--      G1 met in receso (reunidos 1, its 1 present out of presentes);
--      p_segmento Seg 2 is untouched by the Seg 1 receso; totales leave the
--      groups in receso the last complete week (t1, t2).
--   s. gdv_segmentos_resumen: the receso group-weeks leave the average.
--   e. gdv_etapa_salud: % NULL in receso weeks, semanas_sin_reporte skips
--      them (G4: 1, was 3).
--   w. obtener_reporte_semanal_asistencia: kpis, segments and trend without
--      the groups in receso; the church-wide week leaves the trend; the
--      variación compares with the last week not entirely in receso (w1: k4,
--      k3 skipped); p_incluir_todos = true (w3); a caller with no visible
--      active group keeps the 8 weeks in 0, before and after the recesos
--      (b8, w4).
--   d. obtener_dashboard_riesgo: trend without receso events; no group «sin
--      reunión» when this week is in receso.
--   g. obtener_reporte_asistencia_grupo and obtener_ranking_asistencia_grupo:
--      the receso week's event leaves kpis, series and ranking, stays in the
--      history.
--   v. v_salud_miembros_grupo: pct_asistencia and totals without the receso
--      event; semanas_ausente without the receso weeks (u25: 2 fewer); a
--      member whose only events are in receso weeks (u26) is 'normal' with 0
--      weeks absent, not 'critico' by 99; a member without any event (u27)
--      stays 'critico' (99) as before; read as authenticated through its
--      consumer obtener_miembros_en_riesgo (DG3).
--   k. gdv_iglesia_salud keys: por_semana adds en_receso, reunidos_en_receso.
--   x. obtener_reporte_semanal_asistencia audience: the Dirección de Grupos
--      de Vida without a director role reads the whole church (the admin's
--      report); a plain member keeps 'No tienes permisos para ver este
--      reporte'; the director de etapa keeps his groups (w1).
--
-- Run against STAGING, after applying 20261208470000 and 20261208480000,
-- inside a transaction that is discarded. The last statement raises
-- 'SUITE_RESULT: ALL OK' (or the failing cases), which also rolls everything
-- back. Calls run under SET LOCAL ROLE authenticated with
-- request.jwt.claim.sub set to the fixture auth id; state is written as the
-- connection role. With 20261208470000 only (functions not replaced) every
-- «after» case fails (RED); b-cases pin that nothing moves without recesos.
--
-- Staging must hold no Grupos de Vida receso from week k = 4 to next week
-- (a0), and the Grupos de Vida root (a2).
--
-- Dates: H = talleres_hoy(); Lk = the Monday of week k (L1 = the last
-- complete week); every event is on Lk + 2 (Wednesday). Every group is in the
-- 2000-2099 season and was created on 2000-01-01.
--
-- People (usuario n, «ZZ ArcP», apellido 'U' || n; account for 1-7):
--   1 ADMIN · 2 DG (director-general, Seg 1 and Seg 2) · 3 DE (director de
--   etapa of G1-G4) · 4 DGDV (dream_team.direct on the Grupos de Vida root,
--   no director role) · 5 MIEMBRO (no role) · 6 DG0 (director-general without
--   segments: no visible group) · 7 DG3 (director-general, Seg 3) · 20-27
--   GdV members.
-- Grupos de Vida (marks presente/total per week):
--   Seg 1: G1 (u20, u21) k1 2/2, k2 1/2 (u21 absent), k4 1/1 (u20)
--          G2 (u22, u23) k1 1/2, k4 1/1
--          G4 (u25)      k4 1/1
--   Seg 2: G3 (u24)      k2 1/1, k3 1/1, k4 1/1
--   Seg 3: G5 (u26, u27) k3 1/1 (u26); u27 has no event
-- Recesos (saved in the test): Seg 1 on week k = 2; whole church on k = 3.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_arc_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_arc_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_arc_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0b70000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'ev' THEN 'a00b' WHEN 'sl' THEN 'a00d' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- The Monday of week k (k = 0 the current week).
CREATE OR REPLACE FUNCTION pg_temp.lunes(p_k int) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (SELECT v::date FROM t_arc_ctx WHERE k = 'lunes1') - 7 * (p_k - 1);
$$;

-- 'k<n>' for the Monday of week n (1..8), the date otherwise.
CREATE OR REPLACE FUNCTION pg_temp.k(p_dia date) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT 'k' || n FROM generate_series(0, 8) n WHERE pg_temp.lunes(n) = p_dia), p_dia::text);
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

-- recesos_guardar as the admin (whole church when p_seg is NULL) on week p_k.
CREATE OR REPLACE FUNCTION pg_temp.receso(p_k int, p_seg int, p_motivo text) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.llamar(1, format('SELECT to_jsonb(public.recesos_guardar(''grupos_vida'', %L::date, %L::date, %L, %L::uuid))',
                                  pg_temp.lunes(p_k), pg_temp.lunes(p_k) + 6, p_motivo,
                                  CASE WHEN p_seg IS NOT NULL THEN pg_temp.id('sg', p_seg) END)) #>> '{}';
$$;

-- gdv_iglesia_salud(p_semanas, Seg p_seg) as person p_n.
CREATE OR REPLACE FUNCTION pg_temp.salud(p_n int, p_semanas int, p_seg int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.llamar(p_n, format('SELECT public.gdv_iglesia_salud(%s, %L::uuid)', p_semanas,
                                    CASE WHEN p_seg IS NOT NULL THEN pg_temp.id('sg', p_seg) END));
$$;

-- 'porcentaje:presentes:grupos_con_reporte/grupos_activos:en_receso:reunidos_en_receso' per week, k = 1
-- first (NULL '-', a missing key 'none').
CREATE OR REPLACE FUNCTION pg_temp.sem(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(coalesce(w ->> 'porcentaje', '-') || ':' || (w ->> 'presentes') || ':' || (w ->> 'grupos_con_reporte')
                      || '/' || (w ->> 'grupos_activos') || ':' || coalesce(w ->> 'en_receso', 'none') || ':'
                      || coalesce(w ->> 'reunidos_en_receso', 'none'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'por_semana') WITH ORDINALITY AS x(w, o)) END;
$$;

-- 'alcance|grupos|sanos|requieren_atencion|en_riesgo'.
CREATE OR REPLACE FUNCTION pg_temp.tot(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text
              ELSE concat_ws('|', p ->> 'alcance', p -> 'totales' ->> 'grupos', p -> 'totales' ->> 'sanos',
                             p -> 'totales' ->> 'requieren_atencion', p -> 'totales' ->> 'en_riesgo') END;
$$;

-- Segments 'segmento:grupos:porcentaje' in payload order («ZZ Arc » cut).
CREATE OR REPLACE FUNCTION pg_temp.segs(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE coalesce((
    SELECT string_agg(replace(s ->> 'segmento', 'ZZ Arc ', '') || ':' || (s ->> 'grupos') || ':'
                      || coalesce(s ->> 'porcentaje', '-'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'segmentos') WITH ORDINALITY AS x(s, o)
     WHERE s ->> 'segmento' LIKE 'ZZ Arc %'), 'none') END;
$$;

-- gdv_etapa_salud: 'G<n>:pct/con_reporte,… (k = 1 first):semanas_sin_reporte:baja' per group, then totales.
CREATE OR REPLACE FUNCTION pg_temp.etapa(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(replace(g ->> 'nombre', 'ZZ Arc ', '') || ':'
                      || (SELECT string_agg(coalesce(w ->> 'porcentaje', '-') || '/' || left(w ->> 'con_reporte', 1), ',' ORDER BY o2)
                            FROM jsonb_array_elements(g -> 'asistencia') WITH ORDINALITY AS y(w, o2))
                      || ':' || (g ->> 'semanas_sin_reporte') || ':' || left(g ->> 'baja_asistencia', 1), ' ' ORDER BY o)
      FROM jsonb_array_elements(p -> 'grupos') WITH ORDINALITY AS x(g, o))
    || ' / ' || concat_ws('|', p -> 'totales' ->> 'grupos', p -> 'totales' ->> 'con_baja_asistencia', p -> 'totales' ->> 'sin_reporte')
  END;
$$;

-- obtener_reporte_semanal_asistencia (DE) for week p_k (p_incluir_todos = p_todos): kpis
-- 'porcentaje|variacion|reuniones|grupos_con_reunion|grupos_activos|asistentes|miembros'
-- / segments 'segmento:porcentaje:reuniones' / trend 'k:porcentaje' for k 2..4.
CREATE OR REPLACE FUNCTION pg_temp.semanal(p_k int, p_todos boolean DEFAULT false) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := pg_temp.llamar(3, format('SELECT public.obtener_reporte_semanal_asistencia(%L::uuid, %L::date, %L::boolean)',
                                      pg_temp.id('au', 3), pg_temp.lunes(p_k), p_todos));
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  RETURN concat_ws('|', p -> 'kpis_globales' ->> 'porcentaje_asistencia_global', p -> 'kpis_globales' ->> 'variacion_semana_anterior',
                   coalesce(p -> 'kpis_globales' ->> 'total_reuniones_registradas', '-'),
                   coalesce(p -> 'kpis_globales' ->> 'total_grupos_con_reunion', '-'),
                   p -> 'kpis_globales' ->> 'total_grupos_activos', p -> 'kpis_globales' ->> 'total_miembros_asistentes',
                   p -> 'kpis_globales' ->> 'total_miembros_en_grupos')
    || ' / ' || coalesce((SELECT string_agg(replace(s ->> 'nombre', 'ZZ Arc ', '') || ':' || (s ->> 'porcentaje_asistencia') || ':'
                                            || (s ->> 'total_reuniones'), ',' ORDER BY o)
                            FROM jsonb_array_elements(p -> 'asistencia_por_segmento') WITH ORDINALITY AS x(s, o)), 'none')
    || ' / ' || coalesce((SELECT string_agg(pg_temp.k(left(t ->> 'semana_inicio', 10)::date) || ':' || (t ->> 'porcentaje'), ',' ORDER BY o)
                            FROM jsonb_array_elements(p -> 'tendencia_asistencia_global') WITH ORDINALITY AS x(t, o)
                           WHERE left(t ->> 'semana_inicio', 10)::date BETWEEN pg_temp.lunes(4) AND pg_temp.lunes(2)), 'none');
END;
$$;

-- obtener_dashboard_riesgo (DE): trend 'k:pct' for weeks 1..3 / grupos_sin_reunion_esta_semana:fixture groups in the detail.
CREATE OR REPLACE FUNCTION pg_temp.tablero() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := pg_temp.llamar(3, format('SELECT public.obtener_dashboard_riesgo(%L::uuid)', pg_temp.id('au', 3)));
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  RETURN coalesce((SELECT string_agg(n.k || ':' || (t ->> 'pct'), ',' ORDER BY o)
                     FROM jsonb_array_elements(p -> 'tendencia_asistencia_4_semanas') WITH ORDINALITY AS x(t, o)
                     JOIN (SELECT 'k' || n AS k, to_char(pg_temp.lunes(n), 'DD Mon') AS etiqueta FROM generate_series(1, 3) n) n
                       ON n.etiqueta = t ->> 'semana'), 'none')
    || ' / ' || (p ->> 'grupos_sin_reunion_esta_semana') || ':'
    || (SELECT count(*) FROM jsonb_array_elements(p -> 'grupos_sin_reunion_detalle') d WHERE d ->> 'grupo_nombre' LIKE 'ZZ Arc %')::text;
END;
$$;

-- G1's report and ranking as the admin, weeks 4..1:
-- 'promedio|reuniones|series k:pct|historial' / 'total_eventos|U<n>:asistencias:ausencias,…'.
CREATE OR REPLACE FUNCTION pg_temp.grupo() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := pg_temp.llamar(1, format('SELECT public.obtener_reporte_asistencia_grupo(%L::uuid, %L::uuid, %L::date, %L::date)',
                                      pg_temp.id('gr', 1), pg_temp.id('au', 1), pg_temp.lunes(4), pg_temp.lunes(1) + 6));
  k jsonb := pg_temp.llamar(1, format('SELECT public.obtener_ranking_asistencia_grupo(%L::uuid, %L::uuid, ''constantes'', %L::date, %L::date)',
                                      pg_temp.id('gr', 1), pg_temp.id('au', 1), pg_temp.lunes(4), pg_temp.lunes(1) + 6));
BEGIN
  IF r ? 'error' OR k ? 'error' THEN RETURN r::text || ' ' || k::text; END IF;
  RETURN concat_ws('|', r -> 'kpis' ->> 'asistencia_promedio', r -> 'kpis' ->> 'total_reuniones',
                   (SELECT string_agg(pg_temp.k((s ->> 'semana')::date) || ':' || (s ->> 'porcentaje'), ',' ORDER BY s ->> 'semana')
                      FROM jsonb_array_elements(r -> 'series_temporales') s),
                   jsonb_array_length(r -> 'eventos_historial'))
    || ' / ' || (k ->> 'total_eventos') || '|'
    || (SELECT string_agg(split_part(m ->> 'nombre', ' ', 3) || ':' || (m ->> 'asistencias') || ':' || (m ->> 'ausencias'), ','
                          ORDER BY m ->> 'nombre')
          FROM jsonb_array_elements(k -> 'miembros') m);
END;
$$;

-- v_salud_miembros_grupo (as the connection role) for usuario p_n:
-- 'eventos|presencias|ausencias|pct|ultima (k)'.
CREATE OR REPLACE FUNCTION pg_temp.salud_miembro(p_n int) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT concat_ws('|', v.total_eventos, v.total_presencias, v.total_ausencias, v.pct_asistencia,
                   pg_temp.k(v.ultima_vez_presente - 2))
    FROM public.v_salud_miembros_grupo v
   WHERE v.usuario_id = pg_temp.id('us', p_n);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ausente(p_n int) RETURNS int LANGUAGE sql STABLE AS $$
  SELECT v.semanas_ausente FROM public.v_salud_miembros_grupo v WHERE v.usuario_id = pg_temp.id('us', p_n);
$$;

-- v_salud_miembros_grupo (as the connection role) for usuario p_n: 'nivel_riesgo:total_eventos:semanas_ausente'.
-- VOLATILE and called in its own statement, after the recesos are written.
CREATE OR REPLACE FUNCTION pg_temp.riesgo(p_n int) RETURNS text LANGUAGE sql VOLATILE AS $$
  SELECT concat_ws(':', v.nivel_riesgo, v.total_eventos, v.semanas_ausente)
    FROM public.v_salud_miembros_grupo v WHERE v.usuario_id = pg_temp.id('us', p_n);
$$;

-- obtener_miembros_en_riesgo (the view's consumer) as person p_n, authenticated: 'U<n>:nivel,…' by name, 'none'
-- when empty, the error otherwise. VOLATILE and called in its own statement.
CREATE OR REPLACE FUNCTION pg_temp.en_riesgo(p_n int) RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  p jsonb := pg_temp.llamar(p_n, format('SELECT public.obtener_miembros_en_riesgo(%L::uuid)', pg_temp.id('au', p_n)));
BEGIN
  IF jsonb_typeof(p) <> 'array' THEN RETURN p::text; END IF;
  RETURN coalesce((SELECT string_agg(split_part(m ->> 'nombre_completo', ' ', 3) || ':' || (m ->> 'nivel_riesgo'), ','
                                     ORDER BY m ->> 'nombre_completo')
                     FROM jsonb_array_elements(p) m), 'none');
END;
$$;

-- tendencia_asistencia_global of person p_n's weekly report of week p_k: 'weeks:distinct porcentajes'; 'none'
-- without a trend, the error otherwise. VOLATILE and called in its own statement.
CREATE OR REPLACE FUNCTION pg_temp.tendencia(p_n int, p_k int) RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  p jsonb := pg_temp.llamar(p_n, format('SELECT public.obtener_reporte_semanal_asistencia(%L::uuid, %L::date, false)',
                                        pg_temp.id('au', p_n), pg_temp.lunes(p_k)));
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  RETURN coalesce((SELECT count(*) || ':' || string_agg(DISTINCT t ->> 'porcentaje', ',')
                     FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p -> 'tendencia_asistencia_global') = 'array'
                                                    THEN p -> 'tendencia_asistencia_global' ELSE '[]'::jsonb END) t),
                  'none');
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO t_arc_ctx (k, v) VALUES
  ('lunes1', (public.talleres_hoy() - (extract(isodow FROM public.talleres_hoy())::int - 1) - 7)::text),
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1));

SELECT pg_temp.assert_eq('a0: staging holds no Grupos de Vida receso from week 4 to next week',
  $q$SELECT count(*)::text FROM public.recesos r
      WHERE r.ambito = 'grupos_vida' AND r.fecha_inicio <= pg_temp.lunes(-1) + 6 AND r.fecha_fin >= pg_temp.lunes(4)$q$,
  '0');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-arc-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 7) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 7 THEN pg_temp.id('au', n) END, 'ZZ ArcP', 'U' || n,
       CASE WHEN n <= 7 THEN 'zz-arc-' || n || '@example.test' END,
       '98768' || lpad(n::text, 3, '0'), '0414783' || lpad(n::text, 4, '0'), DATE '1990-05-17',
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM (SELECT generate_series(1, 7) UNION ALL SELECT generate_series(20, 27)) AS s(n);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'director-general'), (6, 'director-general'), (7, 'director-general')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

-- Only what the fixture grants. DGDV directs the Grupos de Vida root; a
-- missing root must never become a global (NULL scope) grant: a2 reports it.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 27) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', 4), 'dream_team.direct', 'dream_team', 'equipo', v FROM t_arc_ctx
 WHERE k = 'gdv_raiz' AND v IS NOT NULL;

INSERT INTO public.segmentos (id, nombre)
SELECT pg_temp.id('sg', n), 'ZZ Arc Seg ' || n FROM generate_series(1, 3) AS n;
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Arc Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion)
SELECT pg_temp.id('gr', x.n), 'ZZ Arc G' || x.n, pg_temp.id('te', 1), pg_temp.id('sg', x.sg), true, 'aprobado', false,
       DATE '2000-01-01'::timestamptz
  FROM (VALUES (1, 1), (2, 1), (3, 2), (4, 1), (5, 3)) AS x(n, sg);
INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 2), pg_temp.id('sg', 1), 'segmento'),
  (pg_temp.id('us', 2), pg_temp.id('sg', 2), 'segmento'),
  (pg_temp.id('us', 7), pg_temp.id('sg', 3), 'segmento');
-- DE: director de etapa of G1-G4 (the roles trigger gives director-etapa).
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 3), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id)
SELECT pg_temp.id('sl', 1), pg_temp.id('gr', n) FROM generate_series(1, 4) AS n;
-- (grupo, usuario).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), 'Miembro'::public.enum_rol_grupo, 'activo', public.talleres_hoy() - 100, NULL
  FROM (VALUES (1, 20), (1, 21), (2, 22), (2, 23), (3, 24), (4, 25), (5, 26), (5, 27)) AS m(g, u);
-- (evento, grupo, week k): on the week's Wednesday.
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', x.ev), pg_temp.id('gr', x.g), pg_temp.lunes(x.k) + 2, false, 0
  FROM (VALUES (1, 1, 1), (2, 1, 2), (3, 1, 4), (4, 2, 1), (5, 2, 4), (6, 3, 2), (7, 3, 3), (8, 3, 4), (9, 4, 4),
               (10, 5, 3))
       AS x(ev, g, k);
-- (evento, usuario, presente).
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia)
SELECT pg_temp.id('ev', a.ev), pg_temp.id('us', a.u), a.p, CASE WHEN a.p THEN 'presente' ELSE 'ausente' END
  FROM (VALUES (1, 20, true), (1, 21, true), (2, 20, true), (2, 21, false), (3, 20, true),
               (4, 22, true), (4, 23, false), (5, 22, true),
               (6, 24, true), (7, 24, true), (8, 24, true),
               (9, 25, true), (10, 26, true)) AS a(ev, u, p);

SELECT pg_temp.assert_eq('a1: DE holds director-etapa; DG, DG0 and DG3 director-general',
  $q$SELECT string_agg(u.apellido || ':' || rs.nombre_interno, ' ' ORDER BY u.apellido)
       FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
       JOIN public.usuarios u ON u.id = ur.usuario_id
      WHERE u.nombre = 'ZZ ArcP' AND rs.nombre_interno IN ('director-etapa', 'director-general')$q$,
  'U2:director-general U3:director-etapa U6:director-general U7:director-general');
SELECT pg_temp.assert_eq('a2: staging holds the Grupos de Vida root; DGDV and MIEMBRO hold none of admin, pastor, director-general, director-etapa',
  $q$SELECT ((SELECT v FROM t_arc_ctx WHERE k = 'gdv_raiz') IS NOT NULL)::text || ' '
            || (SELECT count(*) FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
                 WHERE ur.usuario_id IN (pg_temp.id('us', 4), pg_temp.id('us', 5))
                   AND rs.nombre_interno IN ('admin', 'pastor', 'director-general', 'director-etapa'))::text$q$,
  'true 0');

-- ── b. before any receso ─────────────────────────────────────────────

SELECT pg_temp.assert_eq('b1: gdv_iglesia_salud (DG, 4 weeks) without recesos: k1 38 (100, 50, 0, 0), k2 38 (50, 0, 100, 0), k3 25, k4 100; nobody in receso',
  $q$SELECT pg_temp.sem(pg_temp.salud(2, 4, NULL))$q$,
  '38:3:2/4:0:0,38:2:2/4:0:0,25:1:1/4:0:0,100:4:4/4:0:0');
SELECT pg_temp.assert_eq('b2: gdv_segmentos_resumen (DG, 4 weeks) without recesos: Seg 2 300/4, Seg 1 500/12',
  $q$SELECT pg_temp.segs(pg_temp.llamar(2, 'SELECT public.gdv_segmentos_resumen(4)'))$q$,
  'Seg 2:1:75,Seg 1:3:42');
SELECT pg_temp.assert_eq('b3: gdv_etapa_salud (DE, 4 weeks) without recesos: G4 three weeks without report',
  $q$SELECT pg_temp.etapa(pg_temp.llamar(3, 'SELECT public.gdv_etapa_salud(4)'))$q$,
  'G1:100/t,50/t,-/f,100/t:0:f G2:50/t,-/f,-/f,100/t:0:f G3:-/f,100/t,100/t,100/t:1:f G4:-/f,-/f,-/f,100/t:3:f / 4|0|2');
SELECT pg_temp.assert_eq('b4: weekly report (DE) of week 2 without recesos: 2 of 3 marks, 4 groups, Seg 2 and Seg 1, trend k2-k4',
  $q$SELECT pg_temp.semanal(2)$q$,
  '66.7|-33.3|2|2|4|2|6 / Seg 2:100.0:1,Seg 1:50.0:1 / k4:100.0,k3:100.0,k2:66.7');
SELECT pg_temp.assert_eq('b5: risk dashboard (DE) trend without recesos: k3 100, k2 2 of 3, k1 3 of 4',
  $q$SELECT split_part(pg_temp.tablero(), ' / ', 1)$q$,
  'k3:100.0,k2:66.7,k1:75.0');
SELECT pg_temp.assert_eq('b6: G1 report and ranking (admin) without recesos: 3 meetings, u21 one absence',
  $q$SELECT pg_temp.grupo()$q$,
  '83.3|3|k4:100.0,k2:50.0,k1:100.0|3 / 3|U20:3:0,U21:1:1');
SELECT pg_temp.assert_eq('b7: v_salud_miembros_grupo u21 without recesos: 2 events, 1 absence, 50 %',
  $q$SELECT pg_temp.salud_miembro(21)$q$, '2|1|1|50.0|k1');

SELECT pg_temp.assert_eq('b8: weekly report of a caller with no visible active group (DG0) without recesos: the 8 weeks in 0',
  $q$SELECT pg_temp.tendencia(6, 2)$q$, '8:0');
SELECT pg_temp.assert_eq('b9: v_salud_miembros_grupo without recesos: u26 (present on k3) normal with 1 event; u27 (no event) critico, 99',
  $q$SELECT split_part(pg_temp.riesgo(26), ':', 1) || ':' || split_part(pg_temp.riesgo(26), ':', 2) || ' / ' || pg_temp.riesgo(27)$q$,
  'normal:1 / critico:0:99');
SELECT pg_temp.assert_eq('b10: its consumer obtener_miembros_en_riesgo as DG3 (authenticated): only u27',
  $q$SELECT pg_temp.en_riesgo(7)$q$, 'U27:critico');

INSERT INTO t_arc_ctx (k, v) VALUES ('ausente25', pg_temp.ausente(25)::text);

-- ── the admin saves the recesos, with past dates ─────────────────────

SELECT pg_temp.assert_eq('r1: the admin saves a Seg 1 receso on week 2 and a whole-church one on week 3 (past dates)',
  $q$SELECT (pg_temp.receso(2, 1, 'ZZ Arc Seg 1') ~ '^[0-9a-f]{8}-')::text || ' '
            || (pg_temp.receso(3, NULL, 'ZZ Arc Iglesia') ~ '^[0-9a-f]{8}-')::text$q$,
  'true true');

-- ── p. gdv_iglesia_salud ─────────────────────────────────────────────

SELECT pg_temp.assert_eq('p1: DG: k2 only Seg 2 counts (G3 100), 3 in receso, G1 met (its present out of presentes); k3 church-wide: NULL, 0 of 0, 4 in receso, G3 met; k1 and k4 unchanged',
  $q$SELECT pg_temp.sem(pg_temp.salud(2, 4, NULL))$q$,
  '38:3:2/4:0:0,100:1:1/1:3:1,-:0:0/0:4:1,100:4:4/4:0:0');
SELECT pg_temp.assert_eq('p2: p_segmento Seg 2: the Seg 1 receso does not touch it (k2 counted), the church-wide week does',
  $q$SELECT pg_temp.sem(pg_temp.salud(1, 4, 2))$q$,
  '0:0:0/1:0:0,100:1:1/1:0:0,-:0:0/0:1:1,100:1:1/1:0:0');
SELECT pg_temp.assert_eq('p3: p_segmento Seg 1: k1 50 (100, 50, 0); k2 and k3 out (G1 met on k2)',
  $q$SELECT pg_temp.sem(pg_temp.salud(1, 4, 1))$q$,
  '50:3:2/3:0:0,-:0:0/0:3:1,-:0:0/0:3:0,100:3:3/3:0:0');
SELECT pg_temp.assert_eq('t1: totales (DG) of the last complete week, not in receso: 4 groups, 2 sanos, G3 and G4 sin reporte',
  $q$SELECT pg_temp.tot(pg_temp.salud(2, 1, NULL))$q$,
  'director_general|4|2|2|0');

SELECT pg_temp.receso(1, 2, 'ZZ Arc Seg 2 k1');
SELECT pg_temp.assert_eq('t2: with Seg 2 in receso the last complete week: G3 leaves totales and «sin reporte»; k1 50 of 3, 1 in receso, none met',
  $q$SELECT pg_temp.tot(pg_temp.salud(2, 1, NULL)) || ' / ' || pg_temp.sem(pg_temp.salud(2, 1, NULL))$q$,
  'director_general|3|2|1|0 / 50:3:2/3:1:0');
SELECT pg_temp.assert_eq('t3: the admin deletes it (recesos_eliminar): G3 is back',
  $q$SELECT (pg_temp.llamar(1, format('SELECT to_jsonb(public.recesos_eliminar(%L::uuid))',
                                      (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Arc Seg 2 k1'))) ? 'error')::text
            || ' / ' || pg_temp.tot(pg_temp.salud(2, 1, NULL))$q$,
  'false / director_general|4|2|2|0');

-- ── s. gdv_segmentos_resumen ─────────────────────────────────────────

SELECT pg_temp.assert_eq('s1: DG, 4 weeks: Seg 1 (100, 100, 50, 100, 0, 100)/6 = 75, Seg 2 (0, 100, 100)/3 = 67; receso group-weeks out',
  $q$SELECT pg_temp.segs(pg_temp.llamar(2, 'SELECT public.gdv_segmentos_resumen(4)'))$q$,
  'Seg 1:3:75,Seg 2:1:67');

-- ── e. gdv_etapa_salud ───────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: DE: % NULL in receso weeks (con_reporte still says G1 and G3 met); G4 one week without report (receso weeks skipped, was 3)',
  $q$SELECT pg_temp.etapa(pg_temp.llamar(3, 'SELECT public.gdv_etapa_salud(4)'))$q$,
  'G1:100/t,-/t,-/f,100/t:0:f G2:50/t,-/f,-/f,100/t:0:f G3:-/f,100/t,-/t,100/t:1:f G4:-/f,-/f,-/f,100/t:1:f / 4|0|2');

-- ── w. weekly report ─────────────────────────────────────────────────

SELECT pg_temp.assert_eq('w1: DE, week 2: only G3 (Seg 2) counts: 100 %, 1 of 1 group, 1 member; the week before (k3) is church-wide in receso, so the variación compares with k4 (4 of 4, 100): 0; Seg 1 leaves the segments; the church-wide week 3 leaves the trend',
  $q$SELECT pg_temp.semanal(2)$q$,
  '100.0|0.0|1|1|1|1|1 / Seg 2:100.0:1 / k4:100.0,k2:100.0');
SELECT pg_temp.assert_eq('w2: DE, the church-wide week 3: no group counts',
  $q$SELECT split_part(split_part(pg_temp.semanal(3), ' / ', 1), '|', 5) || ' / ' || split_part(pg_temp.semanal(3), ' / ', 2)$q$,
  '0 / none');
SELECT pg_temp.assert_eq('w3: DE, week 1, p_incluir_todos = true: average of G1 100, G2 50, G3 0, G4 0 = 37.5; variación against k2 where only G3 counts (100): -62.5; segments Seg 1 (100, 50, 0) 50, Seg 2 0; trend k2 only G3, k3 left out',
  $q$SELECT pg_temp.semanal(1, true)$q$,
  '37.5|-62.5|2|2|4|3|6 / Seg 1:50.0:2,Seg 2:0.0:0 / k4:100.0,k2:100.0');
SELECT pg_temp.assert_eq('w4: a caller with no visible active group (DG0) after the recesos still gets the 8 weeks in 0',
  $q$SELECT pg_temp.tendencia(6, 2)$q$, '8:0');

-- ── x. weekly report audience ───────────────────────────────────────

SELECT pg_temp.assert_eq('x1: the Dirección de GdV without a director role gets the weekly report of the whole church (the admin''s, week 2)',
  $q$SELECT (NOT (d ? 'error'))::text || ' ' || (d = a)::text || ' ' || ((d -> 'kpis_globales' ->> 'total_grupos_activos')::int >= 1)::text
       FROM (SELECT pg_temp.llamar(4, format('SELECT public.obtener_reporte_semanal_asistencia(%L::uuid, %L::date, false)',
                                             pg_temp.id('au', 4), pg_temp.lunes(2))) AS d,
                    pg_temp.llamar(1, format('SELECT public.obtener_reporte_semanal_asistencia(%L::uuid, %L::date, false)',
                                             pg_temp.id('au', 1), pg_temp.lunes(2))) AS a) x$q$,
  'true true true');
SELECT pg_temp.assert_eq('x2: a plain member keeps the denial',
  $q$SELECT concat_ws(' ', p ->> 'error', p ->> 'msg')
       FROM (SELECT pg_temp.llamar(5, format('SELECT public.obtener_reporte_semanal_asistencia(%L::uuid, %L::date, false)',
                                             pg_temp.id('au', 5), pg_temp.lunes(2))) AS p) x$q$,
  'P0001 No tienes permisos para ver este reporte');

-- ── d. risk dashboard ────────────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: DE trend: k2 only G3 (100), k3 left out, k1 unchanged',
  $q$SELECT split_part(pg_temp.tablero(), ' / ', 1)$q$,
  'k2:100.0,k1:75.0');

-- ── g. one group ─────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('g1: G1 (admin): the week-2 meeting leaves kpis, series and ranking (u21 no absence), stays in the history',
  $q$SELECT pg_temp.grupo()$q$,
  '100.0|2|k4:100.0,k1:100.0|3 / 2|U20:2:0,U21:1:0');

-- ── v. member health view ────────────────────────────────────────────

SELECT pg_temp.assert_eq('v1: u21: the receso-week absence leaves the totals: 1 event, 100 %',
  $q$SELECT pg_temp.salud_miembro(21)$q$, '1|1|0|100.0|k1');
SELECT pg_temp.assert_eq('v2: u25 (G4, last present week 4): weeks 3 and 2 were receso weeks, 2 fewer absent weeks',
  $q$SELECT ((SELECT v::int FROM t_arc_ctx WHERE k = 'ausente25') - pg_temp.ausente(25))::text$q$, '2');
SELECT pg_temp.assert_eq('v3: u26, whose only event is in the church-wide receso week k3: no data that counts, normal with 0 weeks absent (not critico by 99); u27 (no event) still critico, 99',
  $q$SELECT pg_temp.riesgo(26) || ' / ' || pg_temp.riesgo(27)$q$, 'normal:0:0 / critico:0:99');
SELECT pg_temp.assert_eq('v4: its consumer obtener_miembros_en_riesgo as DG3 (authenticated) reads the view with the receso: only u27',
  $q$SELECT pg_temp.en_riesgo(7)$q$, 'U27:critico');

-- ── k. keys ──────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('k1: gdv_iglesia_salud keys: por_semana adds en_receso and reunidos_en_receso',
  $q$SELECT (SELECT string_agg(DISTINCT x.keys, '|')
               FROM (SELECT (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(w) k) AS keys
                       FROM jsonb_array_elements(pg_temp.salud(2, 4, NULL) -> 'por_semana') w) x)$q$,
  'en_receso,grupos_activos,grupos_con_reporte,porcentaje,presentes,reunidos_en_receso,semana');

-- ── d2. no group «sin reunión» while this week is in receso (last) ───

SELECT pg_temp.receso(0, NULL, 'ZZ Arc Esta semana');
SELECT pg_temp.receso(1, NULL, 'ZZ Arc Semana pasada');
SELECT pg_temp.assert_eq('d2: DE, this week and last week church-wide in receso: 0 groups without meeting, none listed',
  $q$SELECT split_part(pg_temp.tablero(), ' / ', 2)$q$,
  '0:0');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_arc_failures);
END;
$$;
