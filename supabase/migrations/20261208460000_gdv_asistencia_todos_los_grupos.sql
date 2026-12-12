-- Grupos de Vida attendance over every active group (odd/tasks/copiloto.md,
-- S8, L24: "debe ser la asistencia segun los grupos activos, si un grupo no
-- reporto es una alerta porque todos deberian reportar"; chosen rule «Por
-- grupo, sin reporte = 0 %»).
--
-- Two RPCs in production computed their attendance % over the marks of the
-- groups that reported: a group without a report did not lower it, and a big
-- group weighed more than a small one. Same signatures, audiences, scopes and
-- privileges; payload keys unchanged except one added key (grupos_activos):
--
--   Rules shared by both (one value per group and week):
--   - A group is in a week only when it was running that week: its season
--     (temporadas.fecha_inicio..fecha_fin) overlaps the week and it already
--     existed (grupos.fecha_creacion::date <= the week's Sunday). Weeks
--     before its season or before it existed are left out, not 0.
--   - It reported that week when it has attendance marks in a meeting (an
--     event not marked no_hubo_reunion), or when every event of its week is
--     «no hubo reunión». No event, or a meeting without any mark (incomplete
--     report), is «sin reporte».
--   - Its % that week = 100 * presente marks / marks of its meetings; 0 when
--     sin reporte; out of the average when it only reported «no hubo
--     reunión» (there was no attendance to measure).
--
--   1. gdv_iglesia_salud(p_semanas integer DEFAULT 8, p_segmento uuid DEFAULT NULL)
--      (last replaced by 20261208450000)
--      Before: por_semana.porcentaje = round(100 * presente marks / marks) of
--      the week's events (no_hubo_reunion excluded) of the scoped groups whose
--      season overlapped the last complete week.
--      After: por_semana.porcentaje = round(average of the % of the scoped
--      groups running that week); NULL when no group is in the average (no
--      group running, or all of them only «no hubo reunión»).
--      por_semana.grupos_activos (new) = scoped groups running that week;
--      grupos_con_reporte = those of them that reported («N de M»);
--      presentes = distinct people present in their meetings.
--      totales (last complete week) over the groups running that week:
--      grupos, sanos (reported, not en riesgo), requieren_atencion (sin
--      reporte, now including a meeting without marks), en_riesgo
--      (attendance < 50 %).
--
--   2. gdv_segmentos_resumen(p_semanas integer DEFAULT 4)
--      (last replaced by 20261208420000)
--      Before: segmentos[].porcentaje = round(100 * presente marks / marks)
--      over the segmento's groups and the p_semanas weeks.
--      After: round(average of the % of each of its scoped groups in each of
--      the p_semanas complete weeks it was running); NULL when no group-week
--      of the segmento is in the average. grupos = its groups running the
--      last complete week (as before); the order (porcentaje desc, NULL last,
--      segmento, segmento_id) unchanged.
--
-- Blast radius: two function bodies replaced. The % goes down where groups
-- of the scope did not report, and moves when groups of different sizes
-- attend differently; weeks where groups ran without any report read 0,
-- weeks where no group ran read NULL. A meeting without marks moves its
-- group from sanos to requieren_atencion and out of grupos_con_reporte. A
-- group created after the last complete week leaves totales; a group whose
-- season ended inside the window now counts in the weeks it ran. No table,
-- policy, row or other function changes.
--
-- Rollback: re-run, with its COMMENT, REVOKE and GRANT, gdv_iglesia_salud
-- from 20261208450000_copiloto_conteos_distintos.sql and
-- gdv_segmentos_resumen from 20261208420000_copiloto_direcciones.sql.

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
      SELECT gr.id, s.k, s.desde
        FROM grupos gr
        JOIN semanas s ON gr.fecha_inicio <= s.desde + 6 AND gr.fecha_fin >= s.desde AND gr.creado <= s.desde + 6
    ), por_grupo AS (
      SELECT ac.id, ac.k, r.presentes, r.marcas,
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
      -- S6: each person once per week, whatever running groups or events they were present in.
      SELECT ac.k, count(DISTINCT a.usuario_id)::int AS presentes
        FROM activos ac
        JOIN public.eventos_grupo e
          ON e.grupo_id = ac.id AND e.fecha BETWEEN ac.desde AND ac.desde + 6 AND e.no_hubo_reunion IS NOT TRUE
        JOIN public.asistencia a ON a.evento_grupo_id = e.id AND a.presente
       GROUP BY ac.k
    ), ultima AS (
      SELECT pg.con_reporte,
             coalesce(pg.marcas > 0 AND round(100.0 * pg.presentes / nullif(pg.marcas, 0))::int < 50, false)
               AS en_riesgo
        FROM por_grupo pg
       WHERE pg.k = 1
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
                 'grupos_activos', w.activos) ORDER BY w.k)
          FROM (SELECT s.k, s.desde,
                       -- S8: the group's % that week; sin reporte 0; only «no hubo reunión» NULL (out); a week
                       -- without running groups (the LEFT JOIN's empty row) stays NULL, not 0.
                       avg(CASE WHEN pg.marcas > 0 THEN 100.0 * pg.presentes / pg.marcas
                                WHEN pg.id IS NULL OR pg.con_reporte THEN NULL
                                ELSE 0 END) AS porcentaje,
                       (count(*) FILTER (WHERE pg.con_reporte))::int AS con_reporte,
                       count(pg.id)::int AS activos
                  FROM semanas s
                  LEFT JOIN por_grupo pg ON pg.k = s.k
                 GROUP BY s.k, s.desde) w
          LEFT JOIN personas pe ON pe.k = w.k))
  );
END;
$function$;

COMMENT ON FUNCTION public.gdv_iglesia_salud(integer, uuid) IS
  'T3/T5/S6/S8 (copiloto, S1/S2/S4): health of the Grupos de Vida (admin/pastor and the Dirección de Grupos de '
  'Vida every group, director general gdv_dg_grupos_visibles; p_segmento narrows to one segmento). A group counts '
  'in a week only when it ran that week (season overlaps it, fecha_creacion by its Sunday). totales from the last '
  'complete week (sanos, requieren_atencion = sin reporte or a meeting without marks, en_riesgo = attendance < '
  '50%) and por_semana (last p_semanas complete weeks, 1..12, default 8: porcentaje = average over the running '
  'groups of each group''s % that week, 0 without a report, a group with only «no hubo reunión» left out, NULL '
  'when no group is in it; presentes = distinct people present; grupos_con_reporte of grupos_activos). Counts '
  'only; others sin_autoridad.';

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
      -- reunión».
      SELECT ac.segmento_id,
             CASE WHEN r.marcas > 0 THEN 100.0 * r.presentes / r.marcas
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
  'T5/S8 (copiloto, S4): attendance per segmento of the Grupos de Vida over the last p_semanas complete weeks '
  '(1..12, default 4): grupos (running the last complete week) and porcentaje (average over its groups and the '
  'weeks each one ran (season overlaps it, fecha_creacion by its Sunday) of the group''s % that week, 0 without a '
  'report or with a meeting without marks, a group-week with only «no hubo reunión» left out), for admin/pastor '
  'and the Dirección de Grupos de Vida (every group) or a director general (gdv_dg_grupos_visibles). Counts only; '
  'others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_segmentos_resumen(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_segmentos_resumen(integer) TO authenticated;
