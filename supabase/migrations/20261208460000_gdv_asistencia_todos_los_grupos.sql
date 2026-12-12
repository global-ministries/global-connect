-- Grupos de Vida attendance over every active group (odd/tasks/copiloto.md,
-- S8, L24: "debe ser la asistencia segun los grupos activos, si un grupo no
-- reporto es una alerta porque todos deberian reportar"; chosen rule «Por
-- grupo, sin reporte = 0 %»).
--
-- Two RPCs in production computed their attendance % over the marks of the
-- groups that reported: a group without a report did not lower it, and a big
-- group weighed more than a small one. Same signatures, payload keys,
-- audiences, scopes and privileges; only the % changes:
--
--   1. gdv_iglesia_salud(p_semanas integer DEFAULT 8, p_segmento uuid DEFAULT NULL)
--      (last replaced by 20261208450000)
--      Before: por_semana.porcentaje = round(100 * presente marks / marks) of
--      the week's events (no_hubo_reunion excluded) of the scoped groups.
--      After: por_semana.porcentaje = round(average, over the scoped active
--      groups, of each group's % that week). A group's % that week =
--      100 * its presente marks / its marks in its events of the week not
--      marked no_hubo_reunion; 0 when the group has no event that week (sin
--      reporte) or has a meeting (an event not marked no_hubo_reunion)
--      without any mark (incomplete report); out of the average only when
--      every event of the group that week is «no hubo reunión» (it reported,
--      there was no attendance to measure). NULL only when no group is in
--      the average.
--      totales (sanos, requieren_atencion, en_riesgo < 50 %), presentes
--      (distinct people) and grupos_con_reporte are unchanged.
--
--   2. gdv_segmentos_resumen(p_semanas integer DEFAULT 4)
--      (last replaced by 20261208420000)
--      Before: segmentos[].porcentaje = round(100 * presente marks / marks)
--      over the segmento's groups and the p_semanas weeks.
--      After: the same rule per segmento: round(average of the % of each of
--      its scoped groups in each of the p_semanas complete weeks), one value
--      per group and week, with the same 0 / out-of-average cases. NULL only
--      when no group-week of the segmento is in the average. grupos and the
--      order (porcentaje desc, NULL last, segmento, segmento_id) unchanged.
--
-- Blast radius: two function bodies replaced. The % goes down where groups
-- of the scope did not report, and moves when groups of different sizes
-- attend differently; weeks without any report now read 0 instead of NULL.
-- No table, policy, row or other function changes.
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
      SELECT g.id
        FROM public.grupos g
        JOIN public.temporadas t ON t.id = g.temporada_id
       WHERE g.activo = true
         AND g.eliminado = false
         -- Season must overlap the last complete week (church-local dates), the week totals are read from.
         AND t.fecha_inicio <= (SELECT p.hoy - extract(isodow FROM p.hoy)::int FROM params p)
         AND t.fecha_fin >= (SELECT p.hoy - extract(isodow FROM p.hoy)::int - 6 FROM params p)
         AND (p_segmento IS NULL OR g.segmento_id = p_segmento)
         AND (v_alcance IN ('iglesia', 'direccion_gdv')
              OR g.id IN (SELECT v.id FROM public.gdv_dg_grupos_visibles(v_yo) AS v(id)))
    ), semanas AS (
      -- k = 1 is the last complete week; desde is its Monday.
      SELECT k, p.hoy - (extract(isodow FROM p.hoy)::int - 1) - 7 * k AS desde
        FROM params p
        CROSS JOIN generate_series(1, p.n) AS k
    ), por_grupo AS (
      SELECT gr.id, s.k, s.desde,
             EXISTS (SELECT 1 FROM public.eventos_grupo e
                      WHERE e.grupo_id = gr.id AND e.fecha BETWEEN s.desde AND s.desde + 6) AS con_reporte,
             m.presentes, m.marcas,
             -- S8: the group's % that week; sin reporte or a meeting without marks 0; NULL (out of the
             -- average) only when every event of the week is «no hubo reunión».
             CASE WHEN m.marcas > 0 THEN 100.0 * m.presentes / m.marcas
                  WHEN EXISTS (SELECT 1 FROM public.eventos_grupo e
                                WHERE e.grupo_id = gr.id AND e.fecha BETWEEN s.desde AND s.desde + 6)
                       AND NOT EXISTS (SELECT 1 FROM public.eventos_grupo e
                                        WHERE e.grupo_id = gr.id AND e.fecha BETWEEN s.desde AND s.desde + 6
                                          AND e.no_hubo_reunion IS NOT TRUE) THEN NULL
                  ELSE 0
             END AS valor
        FROM grupos gr
        CROSS JOIN semanas s
        CROSS JOIN LATERAL (
          SELECT (count(*) FILTER (WHERE a.presente))::int AS presentes, count(*)::int AS marcas
            FROM public.eventos_grupo e
            JOIN public.asistencia a ON a.evento_grupo_id = e.id
           WHERE e.grupo_id = gr.id
             AND e.fecha BETWEEN s.desde AND s.desde + 6
             AND e.no_hubo_reunion IS NOT TRUE
        ) m
    ), personas AS (
      -- S6: each person once per week, whatever groups or events they were present in.
      SELECT s.k, count(DISTINCT a.usuario_id)::int AS presentes
        FROM semanas s
        JOIN public.eventos_grupo e ON e.fecha BETWEEN s.desde AND s.desde + 6 AND e.no_hubo_reunion IS NOT TRUE
        JOIN grupos gr ON gr.id = e.grupo_id
        JOIN public.asistencia a ON a.evento_grupo_id = e.id AND a.presente
       GROUP BY s.k
    ), ultima AS (
      SELECT pg.id,
             pg.con_reporte,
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
                 'grupos_con_reporte', w.con_reporte) ORDER BY w.k)
          FROM (SELECT s.k, s.desde,
                       avg(pg.valor) AS porcentaje,
                       (count(*) FILTER (WHERE pg.con_reporte))::int AS con_reporte
                  FROM semanas s
                  LEFT JOIN por_grupo pg ON pg.k = s.k
                 GROUP BY s.k, s.desde) w
          LEFT JOIN personas pe ON pe.k = w.k))
  );
END;
$function$;

COMMENT ON FUNCTION public.gdv_iglesia_salud(integer, uuid) IS
  'T3/T5/S6/S8 (copiloto, S1/S2/S4): health of the running Grupos de Vida (admin/pastor and the Dirección de '
  'Grupos de Vida every group, director general gdv_dg_grupos_visibles; p_segmento narrows to one segmento): '
  'totales from the last complete week (sanos, requieren_atencion = sin reporte, en_riesgo = attendance < 50%) '
  'and por_semana (last p_semanas complete weeks, 1..12, default 8: porcentaje = average over the groups of each '
  'group''s % that week, 0 without a report or with a meeting without marks, a group with only «no hubo reunión» '
  'left out; presentes = distinct '
  'people present that week; grupos_con_reporte). Counts only; others sin_autoridad.';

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
      SELECT g.id, g.segmento_id
        FROM public.grupos g
        JOIN public.temporadas t ON t.id = g.temporada_id
       WHERE g.activo = true
         AND g.eliminado = false
         -- Season must overlap the last complete week, as gdv_iglesia_salud.
         AND t.fecha_inicio <= (SELECT p.hoy - extract(isodow FROM p.hoy)::int FROM params p)
         AND t.fecha_fin >= (SELECT p.hoy - extract(isodow FROM p.hoy)::int - 6 FROM params p)
         AND (v_alcance IN ('iglesia', 'direccion_gdv')
              OR g.id IN (SELECT v.id FROM public.gdv_dg_grupos_visibles(v_yo) AS v(id)))
    ), semanas AS (
      -- The p_semanas complete weeks; desde is the Monday of each.
      SELECT k, p.hoy - (extract(isodow FROM p.hoy)::int - 1) - 7 * k AS desde
        FROM params p
        CROSS JOIN generate_series(1, p.n) AS k
    ), por_grupo AS (
      -- S8: one value per group and week, as gdv_iglesia_salud: the group's % that week; sin reporte or a
      -- meeting without marks 0; NULL (out of the average) only when every event of the week is «no hubo reunión».
      SELECT gr.segmento_id,
             CASE WHEN m.marcas > 0 THEN 100.0 * m.presentes / m.marcas
                  WHEN EXISTS (SELECT 1 FROM public.eventos_grupo e
                                WHERE e.grupo_id = gr.id AND e.fecha BETWEEN s.desde AND s.desde + 6)
                       AND NOT EXISTS (SELECT 1 FROM public.eventos_grupo e
                                        WHERE e.grupo_id = gr.id AND e.fecha BETWEEN s.desde AND s.desde + 6
                                          AND e.no_hubo_reunion IS NOT TRUE) THEN NULL
                  ELSE 0
             END AS porcentaje
        FROM grupos gr
        CROSS JOIN semanas s
        CROSS JOIN LATERAL (
          SELECT (count(*) FILTER (WHERE a.presente))::int AS presentes, count(*)::int AS marcas
            FROM public.eventos_grupo e
            JOIN public.asistencia a ON a.evento_grupo_id = e.id
           WHERE e.grupo_id = gr.id
             AND e.fecha BETWEEN s.desde AND s.desde + 6
             AND e.no_hubo_reunion IS NOT TRUE
        ) m
    ), promedios AS (
      SELECT pg.segmento_id, avg(pg.porcentaje) AS porcentaje
        FROM por_grupo pg
       GROUP BY pg.segmento_id
    ), por_segmento AS (
      SELECT gr.segmento_id, s.nombre, count(*)::int AS grupos, round(pr.porcentaje)::int AS porcentaje
        FROM grupos gr
        JOIN public.segmentos s ON s.id = gr.segmento_id
        LEFT JOIN promedios pr ON pr.segmento_id = gr.segmento_id
       GROUP BY gr.segmento_id, s.nombre, pr.porcentaje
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
  'T5/S8 (copiloto, S4): attendance per segmento of the running Grupos de Vida over the last p_semanas complete '
  'weeks (1..12, default 4): grupos and porcentaje (average over its groups and weeks of each group''s % that '
  'week, 0 without a report or with a meeting without marks, a group-week with only «no hubo reunión» left '
  'out), for admin/pastor and the '
  'Dirección de Grupos de Vida (every group) or a director general (gdv_dg_grupos_visibles). Counts only; '
  'others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_segmentos_resumen(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_segmentos_resumen(integer) TO authenticated;
