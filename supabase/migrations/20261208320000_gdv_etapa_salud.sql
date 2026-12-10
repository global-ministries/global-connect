-- Health of the director de etapa's groups (odd/tasks/director-etapa.md, T1,
-- S1 and S5): a light read for the DE's home with counts only.
--
-- What: gdv_etapa_salud(p_semanas int default 4) → jsonb. Definer rights,
-- STABLE, search_path '', EXECUTE for authenticated only. No identity
-- parameter: the caller is the usuarios row of auth.uid()
-- (ninos_usuario_actual(), as gdv_mi_proxima_reunion).
--   {
--     "grupos": [{
--       "grupo_id", "nombre",
--       "asistencia": [{ "semana", "porcentaje", "con_reporte" }],
--       "semanas_sin_reporte", "baja_asistencia",
--       "visitantes_semana", "nuevos_semana"
--     }],
--     "totales": { "grupos", "con_baja_asistencia", "sin_reporte",
--                  "visitantes_semana", "nuevos_semana" }
--   }
--   * Scope (S5): only the groups linked to the caller as director de etapa:
--     director_etapa_grupos → segmento_lideres with usuario_id = caller and
--     tipo_lider 'director_etapa' (any of the caller's etapas; a group linked
--     twice comes once). Never the whole segment (no es_director_de_grupo),
--     and admin / pastor get nothing beyond their own links. Only running
--     groups: activo, not eliminado, temporada running today
--     (fecha_inicio <= CURRENT_DATE AND fecha_fin >= CURRENT_DATE), the rule
--     of gdv_mi_proxima_reunion (#785).
--   * Weeks: the last p_semanas complete weeks, Monday to Sunday, before the
--     current one, in the church's day (talleres_hoy(), America/Caracas by
--     default), as the home's resumirGrupos (lib/inicio/cargar-a-cargo.ts,
--     semanaAnterior). p_semanas is bounded to 1..12 (NULL = 4).
--     asistencia has one item per week, most recent first: semana = its
--     Monday ('YYYY-MM-DD'); con_reporte = the group has an eventos_grupo row
--     that week (a «no hubo reunión» counts as a report); porcentaje =
--     round(100 * presentes / marks) over the asistencia rows of that week's
--     events not marked no_hubo_reunion (presente is true for presente and
--     tarde), null without marks.
--   * semanas_sin_reporte: consecutive weeks without report counted back from
--     the last complete week (0 when it reported; p_semanas at most).
--   * baja_asistencia: the last complete week's porcentaje is below 50, the
--     group-level «en riesgo» threshold of the home (UMBRAL_RIESGO in
--     lib/inicio/cargar-a-cargo.ts); false without marks.
--   * visitantes_semana: sum of eventos_grupo.conteo_visitantes (the count
--     the leader records with the attendance; GdV visitors are not people)
--     of the events dated in the last 7 days (today - 6 .. today).
--   * nuevos_semana: current members (fecha_salida IS NULL and estado
--     'activo' or null, any rol) whose fecha_asignacion is on or after
--     today - 6.
--   * totales: grupos = number of groups; con_baja_asistencia = groups with
--     baja_asistencia; sin_reporte = groups without report in the last
--     complete week; visitantes_semana and nuevos_semana summed.
--   Groups by nombre. Counts only: no person's name or id. A caller without
--   links (or without session or usuarios row) gets
--   {"grupos": [], "totales": {all 0}}.
--
-- Blast radius: one new read-only function. No table, policy, data or
-- existing function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.gdv_etapa_salud(integer);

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
  ), por_semana AS (
    SELECT mg.id AS grupo_id,
           s.k,
           s.desde,
           EXISTS (
             SELECT 1 FROM public.eventos_grupo e
              WHERE e.grupo_id = mg.id AND e.fecha BETWEEN s.desde AND s.desde + 6) AS con_reporte,
           (SELECT CASE WHEN count(*) > 0
                        THEN round(100.0 * count(*) FILTER (WHERE a.presente) / count(*))::int END
              FROM public.eventos_grupo e
              JOIN public.asistencia a ON a.evento_grupo_id = e.id
             WHERE e.grupo_id = mg.id
               AND e.fecha BETWEEN s.desde AND s.desde + 6
               AND e.no_hubo_reunion IS NOT TRUE) AS porcentaje
      FROM mis_grupos mg
      CROSS JOIN semanas s
  ), resumen AS (
    SELECT mg.id,
           mg.nombre,
           (SELECT jsonb_agg(jsonb_build_object('semana', ps.desde, 'porcentaje', ps.porcentaje,
                                                'con_reporte', ps.con_reporte) ORDER BY ps.k)
              FROM por_semana ps WHERE ps.grupo_id = mg.id) AS asistencia,
           (SELECT coalesce(min(ps.k) FILTER (WHERE ps.con_reporte) - 1, max(ps.k))
              FROM por_semana ps WHERE ps.grupo_id = mg.id) AS semanas_sin_reporte,
           coalesce((SELECT ps.porcentaje < 50 FROM por_semana ps WHERE ps.grupo_id = mg.id AND ps.k = 1),
                    false) AS baja_asistencia,
           (SELECT coalesce(sum(e.conteo_visitantes), 0)::int
              FROM params p
              JOIN public.eventos_grupo e ON e.grupo_id = mg.id
             WHERE e.fecha BETWEEN p.hoy - 6 AND p.hoy) AS visitantes_semana,
           (SELECT count(DISTINCT gm.usuario_id)::int
              FROM params p
              JOIN public.grupo_miembros gm ON gm.grupo_id = mg.id
             WHERE gm.fecha_salida IS NULL
               AND coalesce(gm.estado, 'activo') = 'activo'
               AND gm.fecha_asignacion >= p.hoy - 6) AS nuevos_semana
      FROM mis_grupos mg
  )
  SELECT jsonb_build_object(
    'grupos', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'grupo_id', r.id, 'nombre', r.nombre, 'asistencia', r.asistencia,
               'semanas_sin_reporte', r.semanas_sin_reporte, 'baja_asistencia', r.baja_asistencia,
               'visitantes_semana', r.visitantes_semana, 'nuevos_semana', r.nuevos_semana)
             ORDER BY r.nombre, r.id)
        FROM resumen r), '[]'::jsonb),
    'totales', (
      SELECT jsonb_build_object(
               'grupos', count(*)::int,
               'con_baja_asistencia', (count(*) FILTER (WHERE r.baja_asistencia))::int,
               'sin_reporte', (count(*) FILTER (WHERE r.semanas_sin_reporte > 0))::int,
               'visitantes_semana', coalesce(sum(r.visitantes_semana), 0)::int,
               'nuevos_semana', coalesce(sum(r.nuevos_semana), 0)::int)
        FROM resumen r));
$function$;

COMMENT ON FUNCTION public.gdv_etapa_salud(integer) IS
  'T1 (director-etapa, S1/S5): for the running groups linked to the caller as director de etapa (director_etapa_grupos), attendance per complete week (last p_semanas, 1..12), consecutive weeks without report, baja_asistencia (last week < 50%), visitors and new members of the last 7 days, and totals. Counts only. Authenticated only.';

REVOKE ALL ON FUNCTION public.gdv_etapa_salud(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_etapa_salud(integer) TO authenticated;
