-- Grupos de Vida attendance without the receso weeks
-- (odd/tasks/recesos-y-temporadas.md, T2, S1: "si las ultimas dos semanas de
-- diciembre no hay grupos de vida eso no deberia contar, pero si me gustaria
-- saber que grupos se reunen esas semanas"; "es posible las fechas pasadas
-- configurar esos dias para que no cuente??").
--
-- Rule shared by every function below: a group-week in receso
-- (gdv_semana_en_receso, 20261208470000: the grupos_vida recesos of the
-- group's scope cover at least 4 days of that Monday-Sunday week) leaves the
-- attendance % and «sin reporte»; the attendance recorded that week stays in
-- the tables (registrar_asistencia is unchanged) but does not count. Recesos
-- are read when the function runs, so a receso saved with past dates changes
-- past weeks. Signatures, audiences, privileges and payload keys unchanged
-- except the two keys added to gdv_iglesia_salud.por_semana.
--
--  1. gdv_iglesia_salud(integer, uuid) (last 20261208460000)
--     por_semana: porcentaje, presentes, grupos_con_reporte and grupos_activos
--     over the running groups not in receso that week (porcentaje NULL when
--     every running group is in receso). New keys: en_receso = running groups
--     in receso that week; reunidos_en_receso = those of them that met (an
--     event not marked «no hubo reunión»). totales: the groups in receso the
--     last complete week are out of grupos, sanos, requieren_atencion and
--     en_riesgo.
--  2. gdv_segmentos_resumen(integer) (last 20261208460000)
--     porcentaje: the group-weeks in receso are out of the average (NULL when
--     none is left). grupos (running the last complete week) unchanged.
--  3. gdv_etapa_salud(integer) (last 20261208320000)
--     asistencia[].porcentaje NULL in a receso week (con_reporte still says
--     whether it has an event); semanas_sin_reporte counts the weeks not in
--     receso before the latest one not in receso with a report (it was the
--     weeks before the latest report); baja_asistencia false when the last
--     complete week is in receso; totales follow.
--  4. obtener_reporte_semanal_asistencia(uuid, date, boolean)
--     (last 20261002110000) The groups in receso in the report's week leave
--     kpis_globales (porcentaje, reuniones, grupos con reunión, grupos
--     activos, asistentes, miembros), asistencia_por_segmento and the three
--     group lists. variacion_semana_anterior compares with the last week
--     before, up to 53 back, not entirely in receso (some visible active group
--     not in receso, or no visible active group at all), without its groups
--     in receso; the week before when there is none (as without recesos).
--     tendencia_asistencia_global: each week without its groups in receso; a
--     week where every visible active group is in receso (at least one) is
--     left out, so a caller with no visible active group keeps the 8 weeks.
--     Audience: the Dirección de Grupos de Vida (copiloto_es_direccion_gdv)
--     without admin, pastor, director-general or director-etapa now reads
--     every group (as admin/pastor) instead of 'No tienes permisos para ver
--     este reporte'; every other caller keeps its scope and its denial.
--  5. obtener_dashboard_riesgo(uuid, uuid) (last 20261002110000)
--     grupos_sin_reunion_esta_semana and grupos_sin_reunion_detalle leave the
--     groups in receso this week or last week (the 7-day window spans both);
--     tendencia_asistencia_4_semanas leaves the events of receso weeks (a week
--     with only those is left out). The member counts read view 8.
--  6. obtener_reporte_asistencia_grupo(uuid, uuid, date, date)
--     (last 20261002110000) kpis and series_temporales leave the events of
--     the group's receso weeks; eventos_historial still lists them.
--  7. obtener_ranking_asistencia_grupo(uuid, uuid, text, date, date)
--     (last 20261002110000) total_eventos and miembros leave the events of the
--     group's receso weeks.
--  8. view v_salud_miembros_grupo (last 20260318_001) The events of the
--     group's receso weeks leave ultima_vez_presente and the totals (so
--     pct_asistencia); semanas_ausente no longer counts the group's receso
--     weeks after the last presence. A member whose only events are in the
--     group's receso weeks has no data that counts: nivel_riesgo 'normal' and
--     semanas_ausente 0 (not 'critico' by 99; nivel_riesgo keeps its four
--     values); a member without any event keeps 99 and 'critico'. Same
--     columns; its grants (none for anon and authenticated, 20261004100000)
--     are kept by CREATE OR REPLACE VIEW. It calls gdv_semana_en_receso,
--     which authenticated and service_role may run (20261208470000).
--
-- Not replaced: obtener_kpis_grupos_para_usuario (only the (uuid, uuid)
-- overload is left, 20261003150000 dropped (uuid)) computes no attendance
-- (groups, leaders, approval, members, director). registrar_asistencia is
-- unchanged: recording stays allowed in a receso week.
--
-- Blast radius: seven function bodies and one view replaced. With no receso
-- saved every result is the previous one. With recesos the % moves to the
-- weeks and groups not in receso, «sin reporte» and «sin reunión» drop the
-- groups in receso, gdv_iglesia_salud.por_semana gains two keys. The
-- Dirección de Grupos de Vida gains the weekly report (4). No table, policy,
-- row or privilege changes.
--
-- Rollback: re-run, with their COMMENT, REVOKE and GRANT, gdv_iglesia_salud
-- and gdv_segmentos_resumen from 20261208460000_gdv_asistencia_todos_los_grupos.sql,
-- gdv_etapa_salud from 20261208320000_gdv_etapa_salud.sql, functions 4-7 from
-- 20261002110000_definer_identidad_reportes.sql, and the view from
-- 20260318_001_fix_nivel_riesgo_falso_positivo.sql (then the REVOKE of
-- 20261004100000_vistas_restantes.sql).

-- ── 1. Grupos de Vida health ────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.gdv_iglesia_salud(p_semanas integer DEFAULT 8, p_segmento uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_alcance text;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  -- The audiences of 20261208430000, in its order.
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSIF 'director-general' = ANY (coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])) THEN
    v_alcance := 'director_general';
  ELSIF public.copiloto_es_direccion_gdv() THEN
    v_alcance := 'direccion_gdv';
  ELSE
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH params AS (
      SELECT public.talleres_hoy() AS hoy, greatest(1, least(coalesce(p_semanas, 8), 12)) AS n
    ), grupos AS (
      SELECT g.id, t.fecha_inicio, t.fecha_fin, g.fecha_creacion::date AS creado
        FROM public.grupos g
        JOIN public.temporadas t ON t.id = g.temporada_id
       WHERE g.activo = true
         AND g.eliminado = false
         AND (p_segmento IS NULL OR g.segmento_id = p_segmento)
         AND (v_alcance IN ('iglesia', 'direccion_gdv')
              OR g.id IN (SELECT v.id FROM public.gdv_dg_grupos_visibles(v_yo) AS v(id)))
    ), semanas AS (
      -- k = 1 is the last complete week; desde is its Monday.
      SELECT k, p.hoy - (extract(isodow FROM p.hoy)::int - 1) - 7 * k AS desde
        FROM params p
        CROSS JOIN generate_series(1, p.n) AS k
    ), activos AS (
      -- S8: a group is in a week only when it was running: its season overlaps the week (church-local dates)
      -- and it already existed by the week's Sunday. Other weeks are left out, not 0.
      -- Recesos S1: en_receso, the group-week does not count (its attendance is kept, not counted).
      SELECT gr.id, s.k, s.desde, public.gdv_semana_en_receso(gr.id, s.desde) AS en_receso
        FROM grupos gr
        JOIN semanas s ON gr.fecha_inicio <= s.desde + 6 AND gr.fecha_fin >= s.desde AND gr.creado <= s.desde + 6
    ), por_grupo AS (
      SELECT ac.id, ac.k, ac.en_receso, r.presentes, r.marcas, r.reuniones,
             -- S8: reported = marks in a meeting, or only «no hubo reunión» events; no event or a meeting
             -- without marks (incomplete report) is sin reporte.
             (r.marcas > 0 OR (r.eventos > 0 AND r.reuniones = 0)) AS con_reporte
        FROM activos ac
        CROSS JOIN LATERAL (
          SELECT count(DISTINCT e.id)::int AS eventos,
                 (count(DISTINCT e.id) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE))::int AS reuniones,
                 (count(*) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE AND a.presente))::int AS presentes,
                 (count(a.evento_grupo_id) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE))::int AS marcas
            FROM public.eventos_grupo e
            LEFT JOIN public.asistencia a ON a.evento_grupo_id = e.id
           WHERE e.grupo_id = ac.id
             AND e.fecha BETWEEN ac.desde AND ac.desde + 6
        ) r
    ), personas AS (
      -- S6: each person once per week, whatever running groups or events they were present in; not the
      -- groups in receso that week.
      SELECT ac.k, count(DISTINCT a.usuario_id)::int AS presentes
        FROM activos ac
        JOIN public.eventos_grupo e
          ON e.grupo_id = ac.id AND e.fecha BETWEEN ac.desde AND ac.desde + 6 AND e.no_hubo_reunion IS NOT TRUE
        JOIN public.asistencia a ON a.evento_grupo_id = e.id AND a.presente
       WHERE NOT ac.en_receso
       GROUP BY ac.k
    ), ultima AS (
      SELECT pg.con_reporte,
             coalesce(pg.marcas > 0 AND round(100.0 * pg.presentes / nullif(pg.marcas, 0))::int < 50, false)
               AS en_riesgo
        FROM por_grupo pg
       WHERE pg.k = 1
         AND NOT pg.en_receso
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'totales', (
        SELECT jsonb_build_object(
                 'grupos', count(*)::int,
                 'sanos', (count(*) FILTER (WHERE NOT u.en_riesgo AND u.con_reporte))::int,
                 'requieren_atencion', (count(*) FILTER (WHERE NOT u.en_riesgo AND NOT u.con_reporte))::int,
                 'en_riesgo', (count(*) FILTER (WHERE u.en_riesgo))::int)
          FROM ultima u),
      'por_semana', (
        SELECT jsonb_agg(jsonb_build_object(
                 'semana', w.desde,
                 'porcentaje', round(w.porcentaje)::int,
                 'presentes', coalesce(pe.presentes, 0),
                 'grupos_con_reporte', w.con_reporte,
                 'grupos_activos', w.activos,
                 'en_receso', w.en_receso,
                 'reunidos_en_receso', w.reunidos_en_receso) ORDER BY w.k)
          FROM (SELECT s.k, s.desde,
                       -- S8: the group's % that week; sin reporte 0; only «no hubo reunión» NULL (out); a week
                       -- without running groups (the LEFT JOIN's empty row) stays NULL, not 0. Recesos: a
                       -- group in receso that week is out (NULL), whatever it recorded.
                       avg(CASE WHEN pg.en_receso THEN NULL
                                WHEN pg.marcas > 0 THEN 100.0 * pg.presentes / pg.marcas
                                WHEN pg.id IS NULL OR pg.con_reporte THEN NULL
                                ELSE 0 END) AS porcentaje,
                       (count(*) FILTER (WHERE pg.con_reporte AND NOT pg.en_receso))::int AS con_reporte,
                       (count(pg.id) FILTER (WHERE NOT pg.en_receso))::int AS activos,
                       (count(pg.id) FILTER (WHERE pg.en_receso))::int AS en_receso,
                       (count(pg.id) FILTER (WHERE pg.en_receso AND pg.reuniones > 0))::int AS reunidos_en_receso
                  FROM semanas s
                  LEFT JOIN por_grupo pg ON pg.k = s.k
                 GROUP BY s.k, s.desde) w
          LEFT JOIN personas pe ON pe.k = w.k))
  );
END;
$function$;

COMMENT ON FUNCTION public.gdv_iglesia_salud(integer, uuid) IS
  'T3/T5/S6/S8 (copiloto, S1/S2/S4), recesos T2: health of the Grupos de Vida (admin/pastor and the Dirección de '
  'Grupos de Vida every group, director general gdv_dg_grupos_visibles; p_segmento narrows to one segmento). A '
  'group counts in a week only when it ran that week (season overlaps it, fecha_creacion by its Sunday) and the '
  'week is not a receso week for it (gdv_semana_en_receso). totales from the last complete week (sanos, '
  'requieren_atencion = sin reporte or a meeting without marks, en_riesgo = attendance < 50%) and por_semana '
  '(last p_semanas complete weeks, 1..12, default 8: porcentaje = average over the counted groups of each '
  'group''s % that week, 0 without a report, a group with only «no hubo reunión» left out, NULL when no group is '
  'in it; presentes = distinct people present; grupos_con_reporte of grupos_activos; en_receso = running groups '
  'in receso, reunidos_en_receso = those of them that met). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_iglesia_salud(integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_iglesia_salud(integer, uuid) TO authenticated;

-- ── 2. Grupos de Vida por segmento ──────────────────────────────────

CREATE OR REPLACE FUNCTION public.gdv_segmentos_resumen(p_semanas integer DEFAULT 4)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_alcance text;
  v_raiz uuid;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSE
    SELECT e.id INTO v_raiz
      FROM public.dream_team_equipos e
     WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
     ORDER BY e.created_at, e.id
     LIMIT 1;
    IF v_raiz IS NOT NULL AND v_raiz = ANY (public.copiloto_equipos_dirigidos()) THEN
      v_alcance := 'direccion_gdv';
    ELSIF 'director-general' = ANY (coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])) THEN
      v_alcance := 'director_general';
    ELSE
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN (
    WITH params AS (
      SELECT public.talleres_hoy() AS hoy, greatest(1, least(coalesce(p_semanas, 4), 12)) AS n
    ), grupos AS (
      SELECT g.id, g.segmento_id, t.fecha_inicio, t.fecha_fin, g.fecha_creacion::date AS creado
        FROM public.grupos g
        JOIN public.temporadas t ON t.id = g.temporada_id
       WHERE g.activo = true
         AND g.eliminado = false
         AND (v_alcance IN ('iglesia', 'direccion_gdv')
              OR g.id IN (SELECT v.id FROM public.gdv_dg_grupos_visibles(v_yo) AS v(id)))
    ), semanas AS (
      -- The p_semanas complete weeks; desde is the Monday of each (k = 1 the last one).
      SELECT k, p.hoy - (extract(isodow FROM p.hoy)::int - 1) - 7 * k AS desde
        FROM params p
        CROSS JOIN generate_series(1, p.n) AS k
    ), activos AS (
      -- S8: as gdv_iglesia_salud, a group is in a week only when it was running: its season overlaps the
      -- week and it already existed by the week's Sunday. Other weeks are left out, not 0.
      SELECT gr.id, gr.segmento_id, s.k, s.desde
        FROM grupos gr
        JOIN semanas s ON gr.fecha_inicio <= s.desde + 6 AND gr.fecha_fin >= s.desde AND gr.creado <= s.desde + 6
    ), por_grupo AS (
      -- S8: one value per running group and week, as gdv_iglesia_salud: the group's % that week; sin reporte
      -- (no event, or a meeting without marks) 0; NULL (out of the average) when it only reported «no hubo
      -- reunión», or (recesos S1) when the week is a receso week for it.
      SELECT ac.segmento_id,
             CASE WHEN public.gdv_semana_en_receso(ac.id, ac.desde) THEN NULL
                  WHEN r.marcas > 0 THEN 100.0 * r.presentes / r.marcas
                  WHEN r.eventos > 0 AND r.reuniones = 0 THEN NULL
                  ELSE 0
             END AS porcentaje
        FROM activos ac
        CROSS JOIN LATERAL (
          SELECT count(DISTINCT e.id)::int AS eventos,
                 (count(DISTINCT e.id) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE))::int AS reuniones,
                 (count(*) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE AND a.presente))::int AS presentes,
                 (count(a.evento_grupo_id) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE))::int AS marcas
            FROM public.eventos_grupo e
            LEFT JOIN public.asistencia a ON a.evento_grupo_id = e.id
           WHERE e.grupo_id = ac.id
             AND e.fecha BETWEEN ac.desde AND ac.desde + 6
        ) r
    ), promedios AS (
      SELECT pg.segmento_id, avg(pg.porcentaje) AS porcentaje
        FROM por_grupo pg
       GROUP BY pg.segmento_id
    ), por_segmento AS (
      -- The segmentos with groups running the last complete week, as before.
      SELECT ac.segmento_id, s.nombre, count(*)::int AS grupos, round(pr.porcentaje)::int AS porcentaje
        FROM activos ac
        JOIN public.segmentos s ON s.id = ac.segmento_id
        LEFT JOIN promedios pr ON pr.segmento_id = ac.segmento_id
       WHERE ac.k = 1
       GROUP BY ac.segmento_id, s.nombre, pr.porcentaje
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'segmentos', coalesce((
        SELECT jsonb_agg(jsonb_build_object('segmento_id', x.segmento_id, 'segmento', x.nombre,
                                            'grupos', x.grupos, 'porcentaje', x.porcentaje)
                         ORDER BY x.porcentaje DESC NULLS LAST, x.nombre, x.segmento_id)
          FROM por_segmento x), '[]'::jsonb))
  );
END;
$function$;

COMMENT ON FUNCTION public.gdv_segmentos_resumen(integer) IS
  'T5/S8 (copiloto, S4), recesos T2: attendance per segmento of the Grupos de Vida over the last p_semanas '
  'complete weeks (1..12, default 4): grupos (running the last complete week) and porcentaje (average over its '
  'groups and the weeks each one ran (season overlaps it, fecha_creacion by its Sunday) of the group''s % that '
  'week, 0 without a report or with a meeting without marks, a group-week with only «no hubo reunión» or in '
  'receso (gdv_semana_en_receso) left out), for admin/pastor and the Dirección de Grupos de Vida (every group) or '
  'a director general (gdv_dg_grupos_visibles). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_segmentos_resumen(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_segmentos_resumen(integer) TO authenticated;

-- ── 3. director de etapa ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.gdv_etapa_salud(p_semanas integer DEFAULT 4)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH params AS (
    SELECT public.ninos_usuario_actual() AS yo,
           public.talleres_hoy() AS hoy,
           greatest(1, least(coalesce(p_semanas, 4), 12)) AS n
  ), mis_grupos AS (
    SELECT DISTINCT g.id, g.nombre
      FROM params p
      JOIN public.segmento_lideres sl ON sl.usuario_id = p.yo AND sl.tipo_lider = 'director_etapa'
      JOIN public.director_etapa_grupos deg ON deg.director_etapa_id = sl.id
      JOIN public.grupos g ON g.id = deg.grupo_id
      JOIN public.temporadas t ON t.id = g.temporada_id
     WHERE g.activo = true
       AND g.eliminado = false
       AND t.fecha_inicio <= CURRENT_DATE
       AND t.fecha_fin >= CURRENT_DATE
  ), semanas AS (
    -- k = 1 is the last complete week; desde is its Monday.
    SELECT k, p.hoy - (extract(isodow FROM p.hoy)::int - 1) - 7 * k AS desde
      FROM params p
      CROSS JOIN generate_series(1, p.n) AS k
  ), grupo_semanas AS (
    -- Recesos S1: a receso week of the group does not count (its attendance is kept).
    SELECT mg.id AS grupo_id, s.k, s.desde, public.gdv_semana_en_receso(mg.id, s.desde) AS en_receso
      FROM mis_grupos mg
      CROSS JOIN semanas s
  ), por_semana AS (
    SELECT gs.grupo_id,
           gs.k,
           gs.desde,
           gs.en_receso,
           EXISTS (
             SELECT 1 FROM public.eventos_grupo e
              WHERE e.grupo_id = gs.grupo_id AND e.fecha BETWEEN gs.desde AND gs.desde + 6) AS con_reporte,
           CASE WHEN NOT gs.en_receso THEN
             (SELECT CASE WHEN count(*) > 0
                          THEN round(100.0 * count(*) FILTER (WHERE a.presente) / count(*))::int END
                FROM public.eventos_grupo e
                JOIN public.asistencia a ON a.evento_grupo_id = e.id
               WHERE e.grupo_id = gs.grupo_id
                 AND e.fecha BETWEEN gs.desde AND gs.desde + 6
                 AND e.no_hubo_reunion IS NOT TRUE)
           END AS porcentaje
      FROM grupo_semanas gs
  ), resumen AS (
    SELECT mg.id,
           mg.nombre,
           (SELECT jsonb_agg(jsonb_build_object('semana', ps.desde, 'porcentaje', ps.porcentaje,
                                                'con_reporte', ps.con_reporte) ORDER BY ps.k)
              FROM por_semana ps WHERE ps.grupo_id = mg.id) AS asistencia,
           -- The weeks not in receso before the latest one not in receso with a report (all of them without
           -- any): a receso week neither breaks nor extends the run.
           (SELECT count(*)::int
              FROM por_semana ps
             WHERE ps.grupo_id = mg.id
               AND NOT ps.en_receso
               AND ps.k < coalesce((SELECT min(p2.k) FROM por_semana p2
                                     WHERE p2.grupo_id = mg.id AND p2.con_reporte AND NOT p2.en_receso),
                                   ps.k + 1)) AS semanas_sin_reporte,
           coalesce((SELECT ps.porcentaje < 50 FROM por_semana ps WHERE ps.grupo_id = mg.id AND ps.k = 1),
                    false) AS baja_asistencia
      FROM mis_grupos mg
  )
  SELECT jsonb_build_object(
    'grupos', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'grupo_id', r.id, 'nombre', r.nombre, 'asistencia', r.asistencia,
               'semanas_sin_reporte', r.semanas_sin_reporte, 'baja_asistencia', r.baja_asistencia)
             ORDER BY r.nombre, r.id)
        FROM resumen r), '[]'::jsonb),
    'totales', (
      SELECT jsonb_build_object(
               'grupos', count(*)::int,
               'con_baja_asistencia', (count(*) FILTER (WHERE r.baja_asistencia))::int,
               'sin_reporte', (count(*) FILTER (WHERE r.semanas_sin_reporte > 0))::int)
        FROM resumen r));
$function$;

COMMENT ON FUNCTION public.gdv_etapa_salud(integer) IS
  'T1 (director-etapa, S1/S5), recesos T2: for the running groups linked to the caller as director de etapa (director_etapa_grupos), attendance per complete week (last p_semanas, 1..12; NULL in a receso week, gdv_semana_en_receso), consecutive weeks without report (receso weeks skipped), baja_asistencia (last week < 50%), and totals. No visitors nor new members (closed groups). Counts only. Authenticated only.';

REVOKE ALL ON FUNCTION public.gdv_etapa_salud(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_etapa_salud(integer) TO authenticated;

-- ── 4. weekly attendance report ──────────────────────────────────────

CREATE OR REPLACE FUNCTION public.obtener_reporte_semanal_asistencia(p_auth_id uuid, p_fecha_semana date DEFAULT NULL::date, p_incluir_todos boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- auth.role() uses the legacy per-claim request.jwt.claim.role when it is
  -- set and otherwise the role inside the JSON request.jwt.claims, so both
  -- PostgREST generations are covered.
  v_request_role text := auth.role();
  v_user_id uuid;
  v_rol_nombre text;
  v_fecha_inicio date;
  v_fecha_fin date;
  v_numero_semana int;
  v_fecha_inicio_anterior date;
  v_fecha_fin_anterior date;
  v_n int;
  v_result jsonb;
  v_kpis_globales jsonb;
  v_tendencia jsonb;
  v_por_segmento jsonb;
  v_grupos_perfectos jsonb;
  v_grupos_riesgo jsonb;
  v_grupos_riesgo_todos jsonb;
  -- The Dirección de Grupos de Vida without a director role reads every group, as admin/pastor.
  v_toda_iglesia boolean := false;
BEGIN
  -- The caller is the person in the session; only service_role may act for
  -- somebody else.
  IF coalesce(v_request_role, '') <> 'service_role'
     AND (auth.uid() IS NULL OR p_auth_id IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'No tienes permisos para ver este reporte';
  END IF;

  SELECT u.id, rs.nombre_interno
  INTO v_user_id, v_rol_nombre
  FROM public.usuarios u
  JOIN public.usuario_roles ur ON ur.usuario_id = u.id
  JOIN public.roles_sistema rs ON rs.id = ur.rol_id
  WHERE u.auth_id = p_auth_id
    AND rs.nombre_interno IN ('admin', 'pastor', 'director-general', 'director-etapa')
  ORDER BY CASE rs.nombre_interno
    WHEN 'admin' THEN 1
    WHEN 'pastor' THEN 2
    WHEN 'director-general' THEN 3
    WHEN 'director-etapa' THEN 4
    ELSE 99
  END
  LIMIT 1;

  -- The Dirección de Grupos de Vida (copiloto_es_direccion_gdv, about the session person) without any of the
  -- four roles: the whole church. Whoever has one of them keeps its scope.
  IF v_user_id IS NULL
     AND auth.uid() IS NOT NULL AND p_auth_id IS NOT DISTINCT FROM auth.uid()
     AND public.copiloto_es_direccion_gdv() THEN
    SELECT u.id INTO v_user_id FROM public.usuarios u WHERE u.auth_id = p_auth_id;
    v_rol_nombre := 'direccion_gdv';
    v_toda_iglesia := v_user_id IS NOT NULL;
  END IF;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No tienes permisos para ver este reporte';
  END IF;

  IF p_fecha_semana IS NULL THEN p_fecha_semana := CURRENT_DATE; END IF;
  v_fecha_inicio := p_fecha_semana - (((EXTRACT(ISODOW FROM p_fecha_semana)::int + 6) % 7));
  v_fecha_fin := v_fecha_inicio + INTERVAL '6 days';
  v_numero_semana := EXTRACT(WEEK FROM v_fecha_inicio)::int;
  -- Recesos (T2, S1): the variación compares with the last week before (up to 53 back) not entirely in receso:
  -- some visible active group is not in receso, or there is no visible active group (as the trend). None: the
  -- week before, as without recesos.
  v_fecha_inicio_anterior := v_fecha_inicio - 7;
  FOR v_n IN 1..53 LOOP
    IF EXISTS (SELECT 1 FROM public.grupos g
                WHERE g.activo = true
                  AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
                  AND NOT public.gdv_semana_en_receso(g.id, v_fecha_inicio - 7 * v_n))
       OR NOT EXISTS (SELECT 1 FROM public.grupos g
                       WHERE g.activo = true
                         AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))) THEN
      v_fecha_inicio_anterior := v_fecha_inicio - 7 * v_n;
      EXIT;
    END IF;
  END LOOP;
  v_fecha_fin_anterior := v_fecha_inicio_anterior + 6;

  -- Recesos (T2, S1): a group in receso in a week (gdv_semana_en_receso) is out of that week's figures.
  WITH grupos_visibles AS (
    SELECT g.id, g.segmento_id
    FROM public.grupos g
    WHERE g.activo = true
      AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
  ),
  grupos_activos AS (
    SELECT gv.id, gv.segmento_id
    FROM grupos_visibles gv
    WHERE NOT public.gdv_semana_en_receso(gv.id, v_fecha_inicio)
  ),
  grupos_activos_ant AS (
    SELECT gv.id
    FROM grupos_visibles gv
    WHERE NOT public.gdv_semana_en_receso(gv.id, v_fecha_inicio_anterior)
  ),
  eventos_semana AS (
    SELECT eg.id AS evento_id, eg.grupo_id, ga.segmento_id,
           COUNT(a.id) AS total_registros,
           COUNT(a.id) FILTER (WHERE a.presente = true) AS total_presentes
    FROM public.eventos_grupo eg
    JOIN grupos_activos ga ON ga.id = eg.grupo_id
    LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
    WHERE eg.fecha >= v_fecha_inicio AND eg.fecha <= v_fecha_fin
    GROUP BY eg.id, eg.grupo_id, ga.segmento_id
  ),
  eventos_por_grupo AS (
    SELECT es.grupo_id, es.segmento_id,
           SUM(es.total_registros) AS total_registros,
           SUM(es.total_presentes) AS total_presentes,
           COUNT(DISTINCT es.evento_id) AS total_eventos
    FROM eventos_semana es
    GROUP BY es.grupo_id, es.segmento_id
  ),
  base_grupos_semana AS (
    SELECT ga.id AS grupo_id, ga.segmento_id,
           COALESCE(eg.total_registros,0) AS total_registros,
           COALESCE(eg.total_presentes,0) AS total_presentes,
           COALESCE(eg.total_eventos,0) AS total_eventos
    FROM grupos_activos ga
    LEFT JOIN eventos_por_grupo eg ON eg.grupo_id = ga.id
  ),
  kpis AS (
    SELECT
      CASE WHEN p_incluir_todos = false THEN
        COALESCE(ROUND((SUM(es.total_presentes)::numeric / NULLIF(SUM(es.total_registros),0)::numeric) * 100, 1), 0)
      ELSE
        COALESCE(ROUND(AVG(CASE WHEN bgs.total_registros>0 THEN (bgs.total_presentes::numeric / bgs.total_registros::numeric)*100 ELSE 0 END), 1), 0)
      END AS porcentaje_asistencia_global,
      SUM(CASE WHEN p_incluir_todos = false THEN es.total_eventos ELSE bgs.total_eventos END) AS total_reuniones_registradas,
      SUM(CASE WHEN p_incluir_todos = false THEN CASE WHEN es.total_eventos>0 THEN 1 ELSE 0 END ELSE CASE WHEN bgs.total_eventos>0 THEN 1 ELSE 0 END END) AS total_grupos_con_reunion,
      (SELECT COUNT(*) FROM grupos_activos) AS total_grupos_activos,
      COALESCE(SUM(bgs.total_presentes), 0) AS total_miembros_asistentes,
      (
        SELECT COUNT(*)
        FROM public.grupo_miembros gm
        JOIN grupos_activos ga2 ON ga2.id = gm.grupo_id
      ) AS total_miembros_en_grupos
    FROM eventos_por_grupo es
    FULL JOIN base_grupos_semana bgs ON bgs.grupo_id = es.grupo_id
  ),
  eventos_semana_ant AS (
    SELECT eg.id AS evento_id, eg.grupo_id,
           COUNT(a.id) AS total_registros,
           COUNT(a.id) FILTER (WHERE a.presente = true) AS total_presentes
    FROM public.eventos_grupo eg
    JOIN grupos_activos_ant ga ON ga.id = eg.grupo_id
    LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
    WHERE eg.fecha >= v_fecha_inicio_anterior AND eg.fecha <= v_fecha_fin_anterior
    GROUP BY eg.id, eg.grupo_id
  ),
  eventos_por_grupo_ant AS (
    SELECT es.grupo_id,
           SUM(es.total_registros) AS total_registros,
           SUM(es.total_presentes) AS total_presentes
    FROM eventos_semana_ant es
    GROUP BY es.grupo_id
  ),
  base_grupos_semana_ant AS (
    SELECT ga.id AS grupo_id,
           COALESCE(eg.total_registros,0) AS total_registros,
           COALESCE(eg.total_presentes,0) AS total_presentes
    FROM grupos_activos_ant ga
    LEFT JOIN eventos_por_grupo_ant eg ON eg.grupo_id = ga.id
  ),
  kpis_ant AS (
    SELECT
      CASE WHEN p_incluir_todos = false THEN
        COALESCE(ROUND((SUM(es.total_presentes)::numeric / NULLIF(SUM(es.total_registros),0)::numeric) * 100, 1), 0)
      ELSE
        COALESCE(ROUND(AVG(CASE WHEN bga.total_registros>0 THEN (bga.total_presentes::numeric/bga.total_registros::numeric)*100 ELSE 0 END),1),0)
      END AS porcentaje
    FROM eventos_por_grupo_ant es
    FULL JOIN base_grupos_semana_ant bga ON bga.grupo_id = es.grupo_id
  )
  SELECT jsonb_build_object(
    'porcentaje_asistencia_global', k.porcentaje_asistencia_global,
    'variacion_semana_anterior', ROUND(k.porcentaje_asistencia_global - ka.porcentaje, 1),
    'total_reuniones_registradas', k.total_reuniones_registradas,
    'total_grupos_con_reunion', k.total_grupos_con_reunion,
    'total_grupos_activos', k.total_grupos_activos,
    'total_miembros_asistentes', k.total_miembros_asistentes,
    'total_miembros_en_grupos', k.total_miembros_en_grupos
  ) INTO v_kpis_globales
  FROM kpis k, kpis_ant ka;

  v_tendencia := (
    WITH semanas AS (
      SELECT v_fecha_inicio - (n * INTERVAL '7 days') AS semana_inicio,
             v_fecha_fin - (n * INTERVAL '7 days') AS semana_fin
      FROM generate_series(0,7) AS n
    ),
    trend AS (
      SELECT s.semana_inicio,
        CASE WHEN p_incluir_todos = false THEN
          COALESCE(ROUND((COUNT(a.id) FILTER (WHERE a.presente = true)::numeric / NULLIF(COUNT(a.id),0)::numeric) * 100, 1), 0)
        ELSE (
          SELECT COALESCE(ROUND(AVG(CASE WHEN epg.total_registros>0 THEN (epg.total_presentes::numeric/epg.total_registros::numeric)*100 ELSE 0 END),1),0)
          FROM (
            SELECT g.id AS grupo_id
            FROM public.grupos g
            WHERE g.activo = true
              AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
              AND NOT public.gdv_semana_en_receso(g.id, s.semana_inicio::date)
          ) gperm
          LEFT JOIN (
            SELECT eg.grupo_id,
                   COUNT(a.id) AS total_registros,
                   COUNT(a.id) FILTER (WHERE a.presente = true) AS total_presentes
            FROM public.eventos_grupo eg
            LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
            WHERE eg.fecha >= s.semana_inicio AND eg.fecha <= s.semana_fin
            GROUP BY eg.grupo_id
          ) epg ON epg.grupo_id = gperm.grupo_id
        ) END AS porcentaje
      FROM semanas s
      LEFT JOIN public.eventos_grupo eg
        ON eg.fecha >= s.semana_inicio
       AND eg.fecha <= s.semana_fin
       AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, eg.grupo_id))
       AND NOT public.gdv_semana_en_receso(eg.grupo_id, s.semana_inicio::date)
      LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
      -- A week where every visible active group (at least one) is in receso is left out; with no visible active
      -- group every week stays, in 0, as without recesos.
      WHERE EXISTS (
        SELECT 1
        FROM public.grupos g
        WHERE g.activo = true
          AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
          AND NOT public.gdv_semana_en_receso(g.id, s.semana_inicio::date)
      )
      OR NOT EXISTS (
        SELECT 1
        FROM public.grupos g
        WHERE g.activo = true
          AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
      )
      GROUP BY s.semana_inicio, s.semana_fin
      ORDER BY s.semana_inicio
    )
    SELECT jsonb_agg(jsonb_build_object('semana_inicio', semana_inicio, 'porcentaje', porcentaje)) FROM trend
  );

  v_por_segmento := (
    WITH grupos_perm AS (
      SELECT g.id, g.segmento_id
      FROM public.grupos g
      WHERE g.activo = true
        AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
        AND NOT public.gdv_semana_en_receso(g.id, v_fecha_inicio)
    ),
    eventos_agreg AS (
      SELECT eg.grupo_id,
             COUNT(a.id) AS total_registros,
             COUNT(a.id) FILTER (WHERE a.presente = true) AS total_presentes
      FROM public.eventos_grupo eg
      JOIN grupos_perm gp ON gp.id = eg.grupo_id
      LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
      WHERE eg.fecha >= v_fecha_inicio AND eg.fecha <= v_fecha_fin
      GROUP BY eg.grupo_id
    ),
    grupo_stats AS (
      SELECT gp.segmento_id, gp.id AS grupo_id,
             COALESCE(e.total_registros,0) AS total_registros,
             COALESCE(e.total_presentes,0) AS total_presentes,
             CASE WHEN COALESCE(e.total_registros,0)>0 THEN (COALESCE(e.total_presentes,0)::numeric/COALESCE(e.total_registros,0)::numeric)*100 ELSE 0 END AS pct_grupo
      FROM grupos_perm gp
      LEFT JOIN eventos_agreg e ON e.grupo_id = gp.id
    ),
    seg AS (
      SELECT segmento_id,
        CASE WHEN p_incluir_todos = true THEN ROUND(AVG(pct_grupo),1)
             ELSE COALESCE(ROUND((SUM(total_presentes)::numeric/NULLIF(SUM(total_registros),0)::numeric)*100,1),0)
        END AS porcentaje,
        SUM(total_registros) AS registros
      FROM grupo_stats
      GROUP BY segmento_id
    ),
    eventos_por_segmento AS (
      SELECT gp.segmento_id, COUNT(DISTINCT eg.id) AS total_reuniones
      FROM public.eventos_grupo eg
      JOIN grupos_perm gp ON gp.id = eg.grupo_id
      WHERE eg.fecha >= v_fecha_inicio AND eg.fecha <= v_fecha_fin
      GROUP BY gp.segmento_id
    )
    SELECT jsonb_agg(jsonb_build_object(
      'id', s.segmento_id,
      'nombre', COALESCE(se.nombre,'Sin segmento'),
      'porcentaje_asistencia', s.porcentaje,
      'total_reuniones', COALESCE(eps.total_reuniones,0)
    ) ORDER BY s.porcentaje DESC)
    FROM seg s
    LEFT JOIN public.segmentos se ON se.id = s.segmento_id
    LEFT JOIN eventos_por_segmento eps ON eps.segmento_id = s.segmento_id
  );

  v_grupos_perfectos := (
    WITH grupos_perm AS (
      SELECT g.id
      FROM public.grupos g
      WHERE g.activo = true
        AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
        AND NOT public.gdv_semana_en_receso(g.id, v_fecha_inicio)
    ),
    eventos_agreg AS (
      SELECT eg.grupo_id,
             COUNT(a.id) AS total_registros,
             COUNT(a.id) FILTER (WHERE a.presente = true) AS total_presentes
      FROM public.eventos_grupo eg
      JOIN grupos_perm gp ON gp.id = eg.grupo_id
      LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
      WHERE eg.fecha >= v_fecha_inicio AND eg.fecha <= v_fecha_fin
      GROUP BY eg.grupo_id
    )
    SELECT jsonb_agg(jsonb_build_object('id', x.grupo_id, 'nombre', g.nombre, 'lideres', COALESCE(l.lideres,'Sin líderes asignados')))
    FROM (
      SELECT grupo_id
      FROM eventos_agreg
      GROUP BY grupo_id
      HAVING ROUND((SUM(total_presentes)::numeric / NULLIF(SUM(total_registros),0)::numeric) * 100,1) = 100
      ORDER BY grupo_id
      LIMIT 5
    ) x
    JOIN public.grupos g ON g.id = x.grupo_id
    LEFT JOIN (
      SELECT gm.grupo_id, STRING_AGG(DISTINCT u.nombre || ' ' || u.apellido, ', ' ORDER BY u.nombre||' '||u.apellido) AS lideres
      FROM public.grupo_miembros gm
      JOIN public.usuarios u ON u.id = gm.usuario_id
      WHERE gm.rol = 'Líder'
      GROUP BY gm.grupo_id
    ) l ON l.grupo_id = x.grupo_id
  );

  v_grupos_riesgo := (
    WITH grupos_perm AS (
      SELECT g.id
      FROM public.grupos g
      WHERE g.activo = true
        AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
        AND NOT public.gdv_semana_en_receso(g.id, v_fecha_inicio)
    ),
    eventos_agreg AS (
      SELECT eg.grupo_id,
             COUNT(a.id) AS total_registros,
             COUNT(a.id) FILTER (WHERE a.presente = true) AS total_presentes
      FROM public.eventos_grupo eg
      JOIN grupos_perm gp ON gp.id = eg.grupo_id
      LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
      WHERE eg.fecha >= v_fecha_inicio AND eg.fecha <= v_fecha_fin
      GROUP BY eg.grupo_id
    ),
    pct AS (
      SELECT gp.id AS grupo_id,
             COALESCE(ROUND((CASE WHEN COALESCE(e.total_registros,0)>0 THEN (COALESCE(e.total_presentes,0)::numeric/COALESCE(e.total_registros,0)::numeric)*100 ELSE 0 END),1),0) AS porcentaje,
             COALESCE(e.total_registros,0) AS total_registros
      FROM grupos_perm gp
      LEFT JOIN eventos_agreg e ON e.grupo_id = gp.id
    )
    SELECT jsonb_agg(jsonb_build_object('id', o.grupo_id, 'nombre', g.nombre, 'porcentaje_asistencia', o.porcentaje, 'lideres', COALESCE(l.lideres,'Sin líderes asignados')))
    FROM (
      SELECT grupo_id, porcentaje
      FROM pct
      WHERE (p_incluir_todos = true OR total_registros > 0)
        AND porcentaje > 0
        AND porcentaje < 70
      ORDER BY porcentaje ASC, grupo_id
      LIMIT 5
    ) o
    JOIN public.grupos g ON g.id = o.grupo_id
    LEFT JOIN (
      SELECT gm.grupo_id, STRING_AGG(DISTINCT u.nombre || ' ' || u.apellido, ', ' ORDER BY u.nombre||' '||u.apellido) AS lideres
      FROM public.grupo_miembros gm
      JOIN public.usuarios u ON u.id = gm.usuario_id
      WHERE gm.rol = 'Líder'
      GROUP BY gm.grupo_id
    ) l ON l.grupo_id = o.grupo_id
  );

  v_grupos_riesgo_todos := (
    WITH grupos_perm AS (
      SELECT g.id
      FROM public.grupos g
      WHERE g.activo = true
        AND (v_toda_iglesia OR public.puede_ver_grupo_reporte_asistencia(p_auth_id, g.id))
        AND NOT public.gdv_semana_en_receso(g.id, v_fecha_inicio)
    ),
    eventos_agreg AS (
      SELECT eg.grupo_id,
             COUNT(a.id) AS total_registros,
             COUNT(a.id) FILTER (WHERE a.presente = true) AS total_presentes
      FROM public.eventos_grupo eg
      JOIN grupos_perm gp ON gp.id = eg.grupo_id
      LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
      WHERE eg.fecha >= v_fecha_inicio AND eg.fecha <= v_fecha_fin
      GROUP BY eg.grupo_id
    ),
    pct AS (
      SELECT gp.id AS grupo_id,
             COALESCE(ROUND((CASE WHEN COALESCE(e.total_registros,0)>0 THEN (COALESCE(e.total_presentes,0)::numeric/COALESCE(e.total_registros,0)::numeric)*100 ELSE 0 END),1),0) AS porcentaje,
             COALESCE(e.total_registros,0) AS total_registros
      FROM grupos_perm gp
      LEFT JOIN eventos_agreg e ON e.grupo_id = gp.id
    )
    SELECT jsonb_agg(jsonb_build_object('id', o.grupo_id, 'nombre', g.nombre, 'porcentaje_asistencia', o.porcentaje, 'lideres', COALESCE(l.lideres,'Sin líderes asignados')))
    FROM (
      SELECT grupo_id, porcentaje
      FROM pct
      WHERE (p_incluir_todos = true OR total_registros > 0)
        AND porcentaje < 70
      ORDER BY porcentaje ASC, grupo_id
    ) o
    JOIN public.grupos g ON g.id = o.grupo_id
    LEFT JOIN (
      SELECT gm.grupo_id, STRING_AGG(DISTINCT u.nombre || ' ' || u.apellido, ', ' ORDER BY u.nombre||' '||u.apellido) AS lideres
      FROM public.grupo_miembros gm
      JOIN public.usuarios u ON u.id = gm.usuario_id
      WHERE gm.rol = 'Líder'
      GROUP BY gm.grupo_id
    ) l ON l.grupo_id = o.grupo_id
  );

  v_result := jsonb_build_object(
    'semana', jsonb_build_object('inicio', v_fecha_inicio, 'fin', v_fecha_fin, 'numero', v_numero_semana),
    'kpis_globales', v_kpis_globales,
    'tendencia_asistencia_global', COALESCE(v_tendencia, '[]'::jsonb),
    'asistencia_por_segmento', COALESCE(v_por_segmento, '[]'::jsonb),
    'top_5_grupos_perfectos', COALESCE(v_grupos_perfectos, '[]'::jsonb),
    'top_5_grupos_en_riesgo', COALESCE(v_grupos_riesgo, '[]'::jsonb),
    'grupos_en_riesgo_todos', COALESCE(v_grupos_riesgo_todos, '[]'::jsonb)
  );

  RETURN v_result;
END;
$function$;

-- ── 5. risk dashboard ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.obtener_dashboard_riesgo(p_auth_id uuid, p_campus_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- auth.role() uses the legacy per-claim request.jwt.claim.role when it is
  -- set and otherwise the role inside the JSON request.jwt.claims, so both
  -- PostgREST generations are covered.
  v_request_role text := auth.role();
  v_user_id uuid; v_rol text; v_resultado jsonb;
BEGIN
  -- The caller is the person in the session; only service_role may act for
  -- somebody else.
  IF coalesce(v_request_role, '') <> 'service_role'
     AND (auth.uid() IS NULL OR p_auth_id IS DISTINCT FROM auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Usuario no encontrado');
  END IF;

  SELECT id INTO v_user_id FROM usuarios WHERE auth_id = p_auth_id;
  IF v_user_id IS NULL THEN RETURN jsonb_build_object('error', 'Usuario no encontrado'); END IF;
  SELECT rs.nombre_interno INTO v_rol FROM usuario_roles ur JOIN roles_sistema rs ON rs.id = ur.rol_id
  WHERE ur.usuario_id = v_user_id AND rs.nombre_interno IN ('admin', 'pastor', 'director-general', 'director-etapa')
  ORDER BY CASE rs.nombre_interno WHEN 'admin' THEN 1 WHEN 'pastor' THEN 2 WHEN 'director-general' THEN 3 WHEN 'director-etapa' THEN 4 END LIMIT 1;
  IF v_rol IS NULL THEN RETURN jsonb_build_object('error', 'Sin permisos'); END IF;

  WITH grupos_visibles AS (
    -- Recesos (T2, S1): en_receso = this week or last week (the 7-day window of «sin reunión») is a receso
    -- week for the group (gdv_semana_en_receso).
    SELECT g.id AS grupo_id,
           (public.gdv_semana_en_receso(g.id, CURRENT_DATE)
            OR public.gdv_semana_en_receso(g.id, CURRENT_DATE - 7)) AS en_receso
    FROM grupos g
    WHERE g.activo = true AND (p_campus_id IS NULL OR g.campus_id = p_campus_id) AND (
      v_rol IN ('admin', 'pastor')
      OR (v_rol = 'director-general' AND g.id IN (SELECT public.gdv_dg_grupos_visibles(v_user_id)))
      OR (v_rol = 'director-etapa' AND g.id IN (
        SELECT deg.grupo_id FROM director_etapa_grupos deg
        JOIN segmento_lideres sl ON deg.director_etapa_id = sl.id
        WHERE sl.usuario_id = v_user_id AND sl.tipo_lider = 'director_etapa'))
    )
  ),
  stats AS (
    SELECT COUNT(DISTINCT gv.grupo_id) AS total_grupos,
      COUNT(DISTINCT gv.grupo_id) FILTER (WHERE NOT gv.en_receso AND NOT EXISTS (SELECT 1 FROM eventos_grupo eg WHERE eg.grupo_id = gv.grupo_id AND eg.fecha >= (CURRENT_DATE - interval '7 days'))) AS grupos_sin_reunion_esta_semana,
      COUNT(DISTINCT v.usuario_id) FILTER (WHERE v.nivel_riesgo = 'critico') AS miembros_criticos,
      COUNT(DISTINCT v.usuario_id) FILTER (WHERE v.nivel_riesgo = 'riesgo') AS miembros_en_riesgo,
      COUNT(DISTINCT v.usuario_id) FILTER (WHERE v.nivel_riesgo = 'atencion') AS miembros_en_atencion,
      COUNT(DISTINCT v.usuario_id) FILTER (WHERE v.nivel_riesgo = 'normal') AS miembros_sanos,
      COUNT(DISTINCT v.usuario_id) AS total_miembros,
      (SELECT COUNT(*) FROM solicitudes_grupo sg WHERE sg.grupo_id IN (SELECT grupo_id FROM grupos_visibles) AND sg.estado = 'pendiente') AS solicitudes_pendientes,
      COALESCE(SUM(eg2.conteo_visitantes) FILTER (WHERE eg2.fecha >= date_trunc('month', now())), 0) AS visitantes_del_mes
    FROM grupos_visibles gv LEFT JOIN v_salud_miembros_grupo v ON v.grupo_id = gv.grupo_id LEFT JOIN eventos_grupo eg2 ON eg2.grupo_id = gv.grupo_id
  ),
  distribucion AS (
    SELECT jsonb_agg(jsonb_build_object('nivel', sub.nivel, 'cantidad', sub.cantidad, 'porcentaje', CASE WHEN sub.total > 0 THEN ROUND(sub.cantidad::numeric / sub.total * 100, 1) ELSE 0 END)) AS datos
    FROM (SELECT unnest(ARRAY['normal', 'atencion', 'riesgo', 'critico']) AS nivel, unnest(ARRAY[COUNT(*) FILTER (WHERE v.nivel_riesgo = 'normal'), COUNT(*) FILTER (WHERE v.nivel_riesgo = 'atencion'), COUNT(*) FILTER (WHERE v.nivel_riesgo = 'riesgo'), COUNT(*) FILTER (WHERE v.nivel_riesgo = 'critico')]) AS cantidad, COUNT(*) AS total FROM v_salud_miembros_grupo v WHERE v.grupo_id IN (SELECT grupo_id FROM grupos_visibles)) sub
  ),
  top_riesgo AS (
    SELECT jsonb_agg(sub ORDER BY sub.criticos DESC, sub.riesgo_total DESC) AS top_5
    FROM (SELECT g.id AS grupo_id, g.nombre AS grupo_nombre, COUNT(*) FILTER (WHERE v.nivel_riesgo = 'critico') AS criticos, COUNT(*) FILTER (WHERE v.nivel_riesgo IN ('riesgo', 'critico')) AS riesgo_total, COUNT(*) AS total_miembros FROM grupos g JOIN v_salud_miembros_grupo v ON v.grupo_id = g.id WHERE g.id IN (SELECT grupo_id FROM grupos_visibles) GROUP BY g.id, g.nombre HAVING COUNT(*) FILTER (WHERE v.nivel_riesgo IN ('riesgo', 'critico')) > 0 ORDER BY criticos DESC, riesgo_total DESC LIMIT 5) sub
  ),
  miembros_crit AS (
    SELECT jsonb_agg(jsonb_build_object('usuario_id', v.usuario_id, 'nombre', v.nombre_completo, 'grupo_nombre', g.nombre, 'grupo_id', g.id, 'semanas_ausente', v.semanas_ausente, 'pct_asistencia', v.pct_asistencia, 'nivel_riesgo', v.nivel_riesgo) ORDER BY v.semanas_ausente DESC, v.pct_asistencia ASC) AS datos
    FROM (SELECT * FROM v_salud_miembros_grupo WHERE nivel_riesgo IN ('critico', 'riesgo') AND grupo_id IN (SELECT grupo_id FROM grupos_visibles) ORDER BY semanas_ausente DESC, pct_asistencia ASC LIMIT 10) v JOIN grupos g ON g.id = v.grupo_id
  ),
  segmentos_riesgo AS (
    SELECT jsonb_agg(jsonb_build_object('segmento_nombre', sub.segmento_nombre, 'criticos', sub.criticos, 'riesgo', sub.en_riesgo, 'atencion', sub.en_atencion, 'normal', sub.normales, 'total', sub.total_seg) ORDER BY sub.criticos DESC, sub.en_riesgo DESC) AS datos
    FROM (SELECT COALESCE(s.nombre, 'Sin segmento') AS segmento_nombre, COUNT(*) FILTER (WHERE v.nivel_riesgo = 'critico') AS criticos, COUNT(*) FILTER (WHERE v.nivel_riesgo = 'riesgo') AS en_riesgo, COUNT(*) FILTER (WHERE v.nivel_riesgo = 'atencion') AS en_atencion, COUNT(*) FILTER (WHERE v.nivel_riesgo = 'normal') AS normales, COUNT(*) AS total_seg FROM v_salud_miembros_grupo v JOIN grupos g ON g.id = v.grupo_id LEFT JOIN segmentos s ON s.id = g.segmento_id WHERE g.id IN (SELECT grupo_id FROM grupos_visibles) GROUP BY s.nombre) sub
  ),
  sin_reunion AS (
    SELECT jsonb_agg(jsonb_build_object('grupo_id', sub.grupo_id, 'grupo_nombre', sub.grupo_nombre, 'lider_nombre', sub.lider_nombre) ORDER BY sub.grupo_nombre) AS datos
    FROM (SELECT g.id AS grupo_id, g.nombre AS grupo_nombre, COALESCE((SELECT u.nombre || ' ' || u.apellido FROM grupo_miembros gm JOIN usuarios u ON u.id = gm.usuario_id WHERE gm.grupo_id = g.id AND gm.rol = 'Líder' AND gm.estado = 'activo' LIMIT 1), 'Sin líder') AS lider_nombre FROM grupos g WHERE g.id IN (SELECT grupo_id FROM grupos_visibles WHERE NOT en_receso) AND NOT EXISTS (SELECT 1 FROM eventos_grupo eg WHERE eg.grupo_id = g.id AND eg.fecha >= (CURRENT_DATE - interval '7 days')) ORDER BY g.nombre LIMIT 10) sub
  ),
  tendencia AS (
    SELECT jsonb_agg(jsonb_build_object('semana', to_char(semana, 'DD Mon'), 'pct', CASE WHEN total > 0 THEN ROUND(presentes::numeric / total * 100, 1) ELSE 0 END) ORDER BY semana) AS datos
    FROM (SELECT date_trunc('week', eg.fecha)::date AS semana, COUNT(*) FILTER (WHERE a.tipo_presencia IN ('presente', 'tarde')) AS presentes, COUNT(*) AS total FROM asistencia a JOIN eventos_grupo eg ON eg.id = a.evento_grupo_id WHERE eg.fecha >= now() - interval '4 weeks' AND eg.grupo_id IN (SELECT grupo_id FROM grupos_visibles) AND NOT public.gdv_semana_en_receso(eg.grupo_id, eg.fecha) GROUP BY 1) sub
  )
  SELECT jsonb_build_object(
    'total_grupos', s.total_grupos, 'grupos_sin_reunion_esta_semana', s.grupos_sin_reunion_esta_semana,
    'miembros_criticos', s.miembros_criticos, 'miembros_en_riesgo', s.miembros_en_riesgo,
    'miembros_en_atencion', s.miembros_en_atencion, 'miembros_sanos', s.miembros_sanos,
    'total_miembros', s.total_miembros, 'solicitudes_pendientes', s.solicitudes_pendientes,
    'visitantes_del_mes', s.visitantes_del_mes,
    'top_5_grupos_riesgo', COALESCE(tr.top_5, '[]'::jsonb),
    'tendencia_asistencia_4_semanas', COALESCE(t.datos, '[]'::jsonb),
    'distribucion_riesgo', COALESCE(dr.datos, '[]'::jsonb),
    'miembros_criticos_detalle', COALESCE(mc.datos, '[]'::jsonb),
    'segmentos_riesgo', COALESCE(sr.datos, '[]'::jsonb),
    'grupos_sin_reunion_detalle', COALESCE(snr.datos, '[]'::jsonb)
  ) INTO v_resultado FROM stats s CROSS JOIN top_riesgo tr CROSS JOIN tendencia t CROSS JOIN distribucion dr CROSS JOIN miembros_crit mc CROSS JOIN segmentos_riesgo sr CROSS JOIN sin_reunion snr;
  RETURN v_resultado;
END; $function$;

-- ── 6. one group's attendance report ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.obtener_reporte_asistencia_grupo(p_grupo_id uuid, p_auth_id uuid, p_fecha_inicio date DEFAULT NULL::date, p_fecha_fin date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- auth.role() uses the legacy per-claim request.jwt.claim.role when it is
  -- set and otherwise the role inside the JSON request.jwt.claims, so both
  -- PostgREST generations are covered.
  v_request_role text := auth.role();
  v_user_id uuid;
  v_puede_ver boolean;
  v_result jsonb;
  v_kpis jsonb;
  v_series_temporales jsonb;
  v_eventos_historial jsonb;
BEGIN
  -- The caller is the person in the session; only service_role may act for
  -- somebody else.
  IF coalesce(v_request_role, '') <> 'service_role'
     AND (auth.uid() IS NULL OR p_auth_id IS DISTINCT FROM auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Usuario no encontrado');
  END IF;

  -- 1. Obtener el user_id interno desde auth_id
  SELECT id INTO v_user_id
  FROM public.usuarios
  WHERE auth_id = p_auth_id;

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Usuario no encontrado');
  END IF;

  -- 2. Validar permisos con puede_ver_grupo
  SELECT public.puede_ver_grupo(v_user_id, p_grupo_id) INTO v_puede_ver;
  
  IF NOT v_puede_ver THEN
    RETURN jsonb_build_object('error', 'Sin permisos para ver este grupo');
  END IF;

  -- 3. Establecer fechas por defecto si no se proporcionan (últimos 6 meses)
  IF p_fecha_inicio IS NULL THEN
    p_fecha_inicio := CURRENT_DATE - INTERVAL '6 months';
  END IF;
  
  IF p_fecha_fin IS NULL THEN
    p_fecha_fin := CURRENT_DATE;
  END IF;

  -- 4. Calcular KPIs (recesos T2: sin los eventos de las semanas de receso del grupo)
  WITH eventos_filtrados AS (
    SELECT 
      eg.id,
      eg.fecha,
      eg.tema,
      COUNT(a.id) AS total_miembros,
      COUNT(a.id) FILTER (WHERE a.presente = true) AS presentes
    FROM public.eventos_grupo eg
    LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
    WHERE eg.grupo_id = p_grupo_id
      AND eg.fecha >= p_fecha_inicio
      AND eg.fecha <= p_fecha_fin
      AND NOT public.gdv_semana_en_receso(p_grupo_id, eg.fecha)
    GROUP BY eg.id, eg.fecha, eg.tema
  ),
  kpis_calc AS (
    SELECT
      COALESCE(
        ROUND(
          AVG(
            CASE 
              WHEN total_miembros > 0 
              THEN (presentes::numeric / total_miembros::numeric) * 100 
              ELSE 0 
            END
          ), 1
        ), 0
      ) AS asistencia_promedio,
      COUNT(*) AS total_reuniones,
      -- Miembro más constante
      (
        SELECT jsonb_build_object(
          'id', u.id,
          'nombre', u.nombre || ' ' || u.apellido,
          'asistencias', COUNT(a.id) FILTER (WHERE a.presente = true)
        )
        FROM public.asistencia a
        JOIN public.usuarios u ON u.id = a.usuario_id
        WHERE a.evento_grupo_id IN (SELECT id FROM eventos_filtrados)
        GROUP BY u.id, u.nombre, u.apellido
        ORDER BY COUNT(a.id) FILTER (WHERE a.presente = true) DESC
        LIMIT 1
      ) AS miembro_mas_constante,
      -- Miembro con más ausencias
      (
        SELECT jsonb_build_object(
          'id', u.id,
          'nombre', u.nombre || ' ' || u.apellido,
          'ausencias', COUNT(a.id) FILTER (WHERE a.presente = false)
        )
        FROM public.asistencia a
        JOIN public.usuarios u ON u.id = a.usuario_id
        WHERE a.evento_grupo_id IN (SELECT id FROM eventos_filtrados)
        GROUP BY u.id, u.nombre, u.apellido
        ORDER BY COUNT(a.id) FILTER (WHERE a.presente = false) DESC
        LIMIT 1
      ) AS miembro_mas_ausencias
    FROM eventos_filtrados
  )
  SELECT jsonb_build_object(
    'asistencia_promedio', asistencia_promedio,
    'total_reuniones', total_reuniones,
    'miembro_mas_constante', COALESCE(miembro_mas_constante, jsonb_build_object('id', null, 'nombre', 'N/D', 'asistencias', 0)),
    'miembro_mas_ausencias', COALESCE(miembro_mas_ausencias, jsonb_build_object('id', null, 'nombre', 'N/D', 'ausencias', 0))
  )
  INTO v_kpis
  FROM kpis_calc;

  -- 5. Calcular series temporales (agrupadas por semana; sin las semanas de receso del grupo)
  WITH eventos_con_semana AS (
    SELECT 
      eg.id,
      eg.fecha,
      DATE_TRUNC('week', eg.fecha::timestamp)::date AS semana,
      COUNT(a.id) AS total_miembros,
      COUNT(a.id) FILTER (WHERE a.presente = true) AS presentes
    FROM public.eventos_grupo eg
    LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
    WHERE eg.grupo_id = p_grupo_id
      AND eg.fecha >= p_fecha_inicio
      AND eg.fecha <= p_fecha_fin
      AND NOT public.gdv_semana_en_receso(p_grupo_id, eg.fecha)
    GROUP BY eg.id, eg.fecha
  ),
  series_semanales AS (
    SELECT
      semana,
      COALESCE(
        ROUND(
          AVG(
            CASE 
              WHEN total_miembros > 0 
              THEN (presentes::numeric / total_miembros::numeric) * 100 
              ELSE 0 
            END
          ), 1
        ), 0
      ) AS porcentaje_promedio
    FROM eventos_con_semana
    GROUP BY semana
    ORDER BY semana
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'semana', semana,
      'porcentaje', porcentaje_promedio
    )
  )
  INTO v_series_temporales
  FROM series_semanales;

  -- 6. Obtener lista de eventos históricos (todos, también los de receso: la asistencia se conserva)
  WITH eventos_detalle AS (
    SELECT 
      eg.id,
      eg.fecha,
      eg.tema,
      COUNT(a.id) AS total,
      COUNT(a.id) FILTER (WHERE a.presente = true) AS presentes,
      CASE 
        WHEN COUNT(a.id) > 0 
        THEN ROUND((COUNT(a.id) FILTER (WHERE a.presente = true)::numeric / COUNT(a.id)::numeric) * 100, 1)
        ELSE 0 
      END AS porcentaje
    FROM public.eventos_grupo eg
    LEFT JOIN public.asistencia a ON a.evento_grupo_id = eg.id
    WHERE eg.grupo_id = p_grupo_id
      AND eg.fecha >= p_fecha_inicio
      AND eg.fecha <= p_fecha_fin
    GROUP BY eg.id, eg.fecha, eg.tema
    ORDER BY eg.fecha DESC
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', id,
      'fecha', fecha,
      'tema', COALESCE(tema, 'Sin tema'),
      'presentes', presentes,
      'total', total,
      'porcentaje', porcentaje
    )
  )
  INTO v_eventos_historial
  FROM eventos_detalle;

  -- 7. Construir el resultado final
  v_result := jsonb_build_object(
    'kpis', COALESCE(v_kpis, '{}'::jsonb),
    'series_temporales', COALESCE(v_series_temporales, '[]'::jsonb),
    'eventos_historial', COALESCE(v_eventos_historial, '[]'::jsonb)
  );

  RETURN v_result;
END;
$function$;

-- ── 7. one group's attendance ranking ────────────────────────────────

CREATE OR REPLACE FUNCTION public.obtener_ranking_asistencia_grupo(p_grupo_id uuid, p_auth_id uuid, p_modo text DEFAULT 'constantes'::text, p_fecha_inicio date DEFAULT NULL::date, p_fecha_fin date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- auth.role() uses the legacy per-claim request.jwt.claim.role when it is
  -- set and otherwise the role inside the JSON request.jwt.claims, so both
  -- PostgREST generations are covered.
  v_request_role text := auth.role();
  v_user_id uuid;
  v_puede_ver boolean;
  v_result jsonb;
BEGIN
  -- The caller is the person in the session; only service_role may act for
  -- somebody else.
  IF coalesce(v_request_role, '') <> 'service_role'
     AND (auth.uid() IS NULL OR p_auth_id IS DISTINCT FROM auth.uid()) THEN
    RETURN jsonb_build_object('error', 'Usuario no encontrado');
  END IF;

  SELECT id INTO v_user_id
  FROM public.usuarios
  WHERE auth_id = p_auth_id;

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Usuario no encontrado');
  END IF;

  SELECT public.puede_ver_grupo(v_user_id, p_grupo_id) INTO v_puede_ver;

  IF NOT v_puede_ver THEN
    RETURN jsonb_build_object('error', 'Sin permisos para ver este grupo');
  END IF;

  IF p_fecha_inicio IS NULL THEN
    p_fecha_inicio := CURRENT_DATE - INTERVAL '6 months';
  END IF;

  IF p_fecha_fin IS NULL THEN
    p_fecha_fin := CURRENT_DATE;
  END IF;

  WITH eventos_filtrados AS (
    -- Recesos (T2, S1): the events of the group's receso weeks do not count.
    SELECT eg.id
    FROM public.eventos_grupo eg
    WHERE eg.grupo_id = p_grupo_id
      AND eg.fecha >= p_fecha_inicio
      AND eg.fecha <= p_fecha_fin
      AND NOT public.gdv_semana_en_receso(p_grupo_id, eg.fecha)
  ),
  total_eventos AS (
    SELECT COUNT(*) AS total FROM eventos_filtrados
  ),
  ranking AS (
    SELECT
      u.id,
      u.nombre || ' ' || u.apellido AS nombre_completo,
      u.email,
      COUNT(a.id) FILTER (WHERE a.presente = true) AS asistencias,
      COUNT(a.id) FILTER (WHERE a.presente = false) AS ausencias,
      COUNT(a.id) AS total_registros,
      CASE
        WHEN COUNT(a.id) > 0
        THEN ROUND((COUNT(a.id) FILTER (WHERE a.presente = true)::numeric / COUNT(a.id)::numeric) * 100, 1)
        ELSE 0
      END AS porcentaje_asistencia
    FROM public.asistencia a
    JOIN public.usuarios u ON u.id = a.usuario_id
    WHERE a.evento_grupo_id IN (SELECT id FROM eventos_filtrados)
    GROUP BY u.id, u.nombre, u.apellido, u.email
    ORDER BY
      CASE WHEN p_modo = 'constantes'
        THEN COUNT(a.id) FILTER (WHERE a.presente = true)
        ELSE COUNT(a.id) FILTER (WHERE a.presente = false)
      END DESC,
      u.nombre ASC
  )
  SELECT jsonb_build_object(
    'total_eventos', (SELECT total FROM total_eventos),
    'miembros', COALESCE(
      (SELECT jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'nombre', r.nombre_completo,
          'email', r.email,
          'asistencias', r.asistencias,
          'ausencias', r.ausencias,
          'total_registros', r.total_registros,
          'porcentaje', r.porcentaje_asistencia
        )
      ) FROM ranking r),
      '[]'::jsonb
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.obtener_dashboard_riesgo(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.obtener_ranking_asistencia_grupo(uuid, uuid, text, date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.obtener_reporte_asistencia_grupo(uuid, uuid, date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.obtener_reporte_semanal_asistencia(uuid, date, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.obtener_dashboard_riesgo(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.obtener_ranking_asistencia_grupo(uuid, uuid, text, date, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.obtener_reporte_asistencia_grupo(uuid, uuid, date, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.obtener_reporte_semanal_asistencia(uuid, date, boolean) TO authenticated, service_role;

-- ── 8. member health view ────────────────────────────────────────────

CREATE OR REPLACE VIEW public.v_salud_miembros_grupo AS
WITH candidatos AS (
  -- The Mondays of the weeks a grupos_vida receso touches (the only weeks that can be receso weeks).
  SELECT DISTINCT gs.lunes::date AS lunes
  FROM public.recesos r
  CROSS JOIN LATERAL generate_series(r.fecha_inicio - (extract(isodow FROM r.fecha_inicio)::int - 1), r.fecha_fin,
                                     interval '7 days') AS gs(lunes)
  WHERE r.ambito = 'grupos_vida'
),
alcances AS (
  -- gdv_semana_en_receso reads only the group's segmento_id and campus_id: one group per pair decides for all.
  SELECT DISTINCT ON (g.segmento_id, g.campus_id) g.id AS grupo_id, g.segmento_id, g.campus_id
  FROM public.grupos g
  ORDER BY g.segmento_id, g.campus_id, g.id
),
semanas_receso AS (
  -- (group, Monday) of every receso week of every group.
  SELECT g.id AS grupo_id, x.lunes
  FROM (SELECT al.segmento_id, al.campus_id, c.lunes
          FROM alcances al
          CROSS JOIN candidatos c
         WHERE public.gdv_semana_en_receso(al.grupo_id, c.lunes)) x
  JOIN public.grupos g ON g.segmento_id IS NOT DISTINCT FROM x.segmento_id
                      AND g.campus_id IS NOT DISTINCT FROM x.campus_id
),
ultima_asistencia AS (
  -- Recesos (T2, S1): the events of the group's receso weeks are kept but do not count.
  SELECT
    a.usuario_id,
    eg.grupo_id,
    MAX(eg.fecha) FILTER (WHERE a.tipo_presencia IN ('presente', 'tarde')) AS ultima_vez_presente,
    COUNT(*) FILTER (WHERE a.tipo_presencia IN ('presente', 'tarde')) AS total_presencias,
    COUNT(*) FILTER (WHERE a.tipo_presencia = 'ausente') AS total_ausencias,
    COUNT(*) AS total_eventos
  FROM public.asistencia a
  JOIN public.eventos_grupo eg ON eg.id = a.evento_grupo_id
  WHERE eg.tipo = 'regular' AND NOT eg.no_hubo_reunion
    AND NOT EXISTS (SELECT 1 FROM semanas_receso sr
                     WHERE sr.grupo_id = eg.grupo_id
                       AND sr.lunes = eg.fecha - (extract(isodow FROM eg.fecha)::int - 1))
  GROUP BY a.usuario_id, eg.grupo_id
),
eventos_en_receso AS (
  -- Members with an event in one of the group's receso weeks. Without any other event (no ultima_asistencia
  -- row) they have no data that counts: 'normal', 0 weeks absent, not 'critico' by 99.
  SELECT DISTINCT a.usuario_id, eg.grupo_id
  FROM semanas_receso sr
  JOIN public.eventos_grupo eg ON eg.grupo_id = sr.grupo_id AND eg.fecha BETWEEN sr.lunes AND sr.lunes + 6
  JOIN public.asistencia a ON a.evento_grupo_id = eg.id
  WHERE eg.tipo = 'regular' AND NOT eg.no_hubo_reunion
),
semanas_sin_ir AS (
  SELECT
    gm.usuario_id,
    gm.grupo_id,
    -- The group's receso weeks after the last presence do not count as absent weeks (never below 0; 99
    -- without presence, as before).
    COALESCE(sa.semanas - least(sa.en_receso, greatest(sa.semanas, 0)), 99) AS semanas_ausente
  FROM public.grupo_miembros gm
  LEFT JOIN ultima_asistencia ua
    ON ua.usuario_id = gm.usuario_id AND ua.grupo_id = gm.grupo_id
  CROSS JOIN LATERAL (
    SELECT FLOOR(EXTRACT(EPOCH FROM age(now(), ua.ultima_vez_presente)) / 604800)::int AS semanas,
           (SELECT count(*) FROM semanas_receso sr
             WHERE sr.grupo_id = gm.grupo_id AND sr.lunes > ua.ultima_vez_presente
               AND sr.lunes <= CURRENT_DATE)::int AS en_receso
  ) sa
  WHERE gm.estado = 'activo'
),
config_efectiva AS (
  SELECT
    g.id AS grupo_id,
    COALESCE(
      (SELECT c2.umbral_atencion FROM public.configuracion_grupos_vida c2 WHERE c2.campus_id = g.campus_id),
      (SELECT c2.umbral_atencion FROM public.configuracion_grupos_vida c2 WHERE c2.campus_id IS NULL),
      2
    ) AS umbral_atencion,
    COALESCE(
      (SELECT c2.umbral_riesgo FROM public.configuracion_grupos_vida c2 WHERE c2.campus_id = g.campus_id),
      (SELECT c2.umbral_riesgo FROM public.configuracion_grupos_vida c2 WHERE c2.campus_id IS NULL),
      4
    ) AS umbral_riesgo,
    COALESCE(
      (SELECT c2.umbral_critico FROM public.configuracion_grupos_vida c2 WHERE c2.campus_id = g.campus_id),
      (SELECT c2.umbral_critico FROM public.configuracion_grupos_vida c2 WHERE c2.campus_id IS NULL),
      8
    ) AS umbral_critico
  FROM public.grupos g
)
SELECT
  gm.usuario_id,
  gm.grupo_id,
  gm.rol,
  u.nombre || ' ' || u.apellido AS nombre_completo,
  COALESCE(ua.ultima_vez_presente, NULL) AS ultima_vez_presente,
  COALESCE(ua.total_presencias, 0) AS total_presencias,
  COALESCE(ua.total_ausencias, 0) AS total_ausencias,
  COALESCE(ua.total_eventos, 0) AS total_eventos,
  CASE WHEN COALESCE(ua.total_eventos, 0) > 0
    THEN ROUND(ua.total_presencias::numeric / ua.total_eventos * 100, 1)
    ELSE 0
  END AS pct_asistencia,
  CASE WHEN ua.usuario_id IS NULL AND er.usuario_id IS NOT NULL THEN 0
       ELSE COALESCE(sw.semanas_ausente, 99)
  END AS semanas_ausente,
  CASE
    -- Recesos T2: solo eventos en semanas de receso = sin datos que cuenten, 'normal' (no 'critico' por 99)
    WHEN ua.usuario_id IS NULL AND er.usuario_id IS NOT NULL THEN 'normal'
    -- Si no tiene ausencias reales y tiene eventos registrados, siempre es 'normal'
    WHEN COALESCE(ua.total_ausencias, 0) = 0 AND COALESCE(ua.total_eventos, 0) > 0 THEN 'normal'
    -- Si tiene ausencias o no tiene eventos, usar semanas_ausente + umbrales
    WHEN COALESCE(sw.semanas_ausente, 99) >= ce.umbral_critico THEN 'critico'
    WHEN COALESCE(sw.semanas_ausente, 99) >= ce.umbral_riesgo THEN 'riesgo'
    WHEN COALESCE(sw.semanas_ausente, 99) >= ce.umbral_atencion THEN 'atencion'
    ELSE 'normal'
  END AS nivel_riesgo
FROM public.grupo_miembros gm
JOIN public.usuarios u ON u.id = gm.usuario_id
JOIN public.grupos g ON g.id = gm.grupo_id
LEFT JOIN config_efectiva ce ON ce.grupo_id = gm.grupo_id
LEFT JOIN ultima_asistencia ua ON ua.usuario_id = gm.usuario_id AND ua.grupo_id = gm.grupo_id
LEFT JOIN semanas_sin_ir sw ON sw.usuario_id = gm.usuario_id AND sw.grupo_id = gm.grupo_id
LEFT JOIN eventos_en_receso er ON er.usuario_id = gm.usuario_id AND er.grupo_id = gm.grupo_id
WHERE gm.estado = 'activo';

COMMENT ON VIEW public.v_salud_miembros_grupo IS 'Vista de salud por miembro: asistencia, semanas ausente, nivel de riesgo dinámico. Usa COALESCE para config campus y solo marca riesgo con ausencias reales. Recesos T2: las semanas de receso del grupo (gdv_semana_en_receso) no cuentan; con eventos solo en semanas de receso, normal y 0 semanas ausente.';
