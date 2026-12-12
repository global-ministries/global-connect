-- «Grupos sin reporte» (odd/tasks/recesos-y-temporadas.md, T6, S6: "Lista de
-- grupos sin reporte con su líder y semanas sin reportar"): the scoped active
-- Grupos de Vida that did not report the last complete week, for the page
-- /grupos-vida/reportes/sin-reporte (the copiloto's «N grupos sin reporte»).
--
-- What: gdv_grupos_sin_reporte(p_semanas integer DEFAULT 4) → jsonb. Definer
-- rights, STABLE, search_path '', EXECUTE for authenticated only. No identity
-- parameter: the caller is the usuarios row of auth.uid()
-- (ninos_usuario_actual()).
--   {
--     "alcance", "semana",
--     "grupos": [{
--       "grupo_id", "nombre", "segmento", "campus",
--       "lideres": [{ "id", "nombre", "telefono" }],
--       "ultimo_reporte", "semanas_sin_reporte", "semanas_activo"
--     }]
--   }
--   * Audiences, checked in the order of gdv_iglesia_salud
--     (20261208460000), plus the director de etapa:
--       admin / pastor               'iglesia'          every group
--       director general (role)      'director_general' gdv_dg_grupos_visibles
--       Dirección de GdV             'direccion_gdv'    every group
--                                    (copiloto_es_direccion_gdv)
--       director de etapa (role)     'director_etapa'   the groups linked to
--                                    them (segmento_lideres 'director_etapa'
--                                    → director_etapa_grupos, the scope of
--                                    gdv_etapa_salud); none without links
--     anyone else, or no session or usuarios row: sin_autoridad (42501).
--   * Weeks: the last p_semanas complete weeks, Monday to Sunday, before the
--     current one in the church's day (talleres_hoy()); p_semanas bounded to
--     1..12 (NULL = 4). semana = the Monday of the last complete week.
--   * The rules of gdv_iglesia_salud (S8 of odd/tasks/copiloto.md):
--     - a group (activo, not eliminado) is in a week only when it was
--       running: its season overlaps the week and fecha_creacion::date is by
--       the week's Sunday;
--     - it reported that week when a meeting (event not no_hubo_reunion) has
--       attendance marks, or when every event of its week is «no hubo
--       reunión»; no event, or a meeting without marks, is sin reporte.
--   * Recesos (T1, S1 of odd/tasks/recesos-y-temporadas.md: a receso week
--     "no deberia contar"): a group's week in receso
--     (gdv_semana_en_receso, 20261208470000) is not one of its weeks: it is
--     neither sin reporte nor counted in semanas_activo, and a group whose
--     last complete week is in receso is not listed.
--   * grupos: the groups running the last complete week (not in receso for
--     them) that did not report it. semanas_sin_reporte = the window's
--     weeks it ran without a report; semanas_activo = the window's weeks it
--     ran (fewer for a group that started inside the window or with
--     receso weeks in it); ultimo_reporte = the date of its latest
--     meeting with marks or «no hubo reunión» event in a week that counts
--     as reported by the rule above, up to the end of the last complete
--     week (null: never);
--     segmento and campus names (campus null without one); lideres = its
--     current Líder rows (estado activo, no fecha_salida) with name and
--     phone, by name. Order: semanas_sin_reporte desc, segmento, nombre, id.
--   Names and phones: a management list for who directs these groups (T6).
--
-- And gdv_dirige_grupos_vida() → boolean (definer, STABLE, search_path '',
-- authenticated only): copiloto_es_direccion_gdv() for the caller, the light
-- fact the page guard reads so the Dirección de GdV without a direction role
-- opens /grupos-vida/reportes (lib/navegacion/acceso.ts). False without
-- session or root.
--
-- Blast radius: two new read-only functions. No table, policy, data or
-- existing function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.gdv_dirige_grupos_vida();
--   DROP FUNCTION IF EXISTS public.gdv_grupos_sin_reporte(integer);

CREATE OR REPLACE FUNCTION public.gdv_grupos_sin_reporte(p_semanas integer DEFAULT 4)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_roles text[];
  v_alcance text;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  v_roles := coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[]);
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSIF 'director-general' = ANY (v_roles) THEN
    v_alcance := 'director_general';
  ELSIF public.copiloto_es_direccion_gdv() THEN
    v_alcance := 'direccion_gdv';
  ELSIF 'director-etapa' = ANY (v_roles) THEN
    v_alcance := 'director_etapa';
  ELSE
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH params AS (
      SELECT public.talleres_hoy() AS hoy, greatest(1, least(coalesce(p_semanas, 4), 12)) AS n
    ), grupos AS (
      SELECT g.id, g.nombre, g.segmento_id, g.campus_id, t.fecha_inicio, t.fecha_fin, g.fecha_creacion::date AS creado
        FROM public.grupos g
        JOIN public.temporadas t ON t.id = g.temporada_id
       WHERE g.activo = true
         AND g.eliminado = false
         AND (v_alcance IN ('iglesia', 'direccion_gdv')
              OR (v_alcance = 'director_general'
                  AND g.id IN (SELECT v.id FROM public.gdv_dg_grupos_visibles(v_yo) AS v(id)))
              OR (v_alcance = 'director_etapa'
                  AND g.id IN (SELECT deg.grupo_id
                                 FROM public.segmento_lideres sl
                                 JOIN public.director_etapa_grupos deg ON deg.director_etapa_id = sl.id
                                WHERE sl.usuario_id = v_yo AND sl.tipo_lider = 'director_etapa')))
    ), semanas AS (
      -- The window's weeks: k = 1 is the last complete week; desde is its Monday. Every rule below reads its
      -- weeks from this set, per group through activos.
      SELECT k, p.hoy - (extract(isodow FROM p.hoy)::int - 1) - 7 * k AS desde
        FROM params p
        CROSS JOIN generate_series(1, p.n) AS k
    ), ultima AS (
      SELECT s.k, s.desde FROM semanas s ORDER BY s.k LIMIT 1
    ), activos AS (
      -- S8: a group is in a week only when it was running: its season overlaps the week and it already
      -- existed by the week's Sunday. Recesos (S1): a week in receso for the group is not one of its weeks.
      SELECT gr.id, s.k, s.desde
        FROM grupos gr
        JOIN semanas s ON gr.fecha_inicio <= s.desde + 6 AND gr.fecha_fin >= s.desde AND gr.creado <= s.desde + 6
       WHERE NOT coalesce(public.gdv_semana_en_receso(gr.id, s.desde), false)
    ), por_grupo AS (
      SELECT ac.id, ac.k,
             -- S8: reported = marks in a meeting, or only «no hubo reunión» events; no event or a meeting
             -- without marks (incomplete report) is sin reporte.
             (r.marcas > 0 OR (r.eventos > 0 AND r.reuniones = 0)) AS con_reporte
        FROM activos ac
        CROSS JOIN LATERAL (
          SELECT count(DISTINCT e.id)::int AS eventos,
                 (count(DISTINCT e.id) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE))::int AS reuniones,
                 (count(a.evento_grupo_id) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE))::int AS marcas
            FROM public.eventos_grupo e
            LEFT JOIN public.asistencia a ON a.evento_grupo_id = e.id
           WHERE e.grupo_id = ac.id
             AND e.fecha BETWEEN ac.desde AND ac.desde + 6
        ) r
    ), sin_reporte AS (
      -- The groups running the last complete week (not in receso for them) that did not report it, with their
      -- weeks in the window.
      SELECT pg.id,
             (count(*) FILTER (WHERE NOT pg.con_reporte))::int AS semanas_sin_reporte,
             count(*)::int AS semanas_activo
        FROM por_grupo pg
       WHERE pg.id IN (SELECT x.id FROM por_grupo x JOIN ultima u ON u.k = x.k WHERE NOT x.con_reporte)
       GROUP BY pg.id
    ), filas AS (
      SELECT gr.id, gr.nombre, sg.nombre AS segmento, c.nombre AS campus, sr.semanas_sin_reporte, sr.semanas_activo,
             -- The last week it reported by the same rule as con_reporte (any week up to the end of the last
             -- counted week, never after it): the date of its latest meeting with marks or «no hubo reunión».
             (SELECT max(w.ultimo)
                FROM (SELECT max(e.fecha) FILTER (WHERE e.no_hubo_reunion IS TRUE OR a.evento_grupo_id IS NOT NULL) AS ultimo,
                             count(DISTINCT e.id) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE) AS reuniones,
                             count(a.evento_grupo_id) FILTER (WHERE e.no_hubo_reunion IS NOT TRUE) AS marcas
                        FROM public.eventos_grupo e
                        LEFT JOIN public.asistencia a ON a.evento_grupo_id = e.id
                       WHERE e.grupo_id = gr.id
                         AND e.fecha <= (SELECT u.desde + 6 FROM ultima u)
                       GROUP BY e.fecha - (extract(isodow FROM e.fecha)::int - 1)) w
               WHERE w.marcas > 0 OR w.reuniones = 0) AS ultimo_reporte,
             coalesce((
               -- concat_ws: a missing or empty nombre or apellido never drops the leader nor leaves a stray space.
               SELECT jsonb_agg(jsonb_build_object('id', u.id,
                                                   'nombre', concat_ws(' ', nullif(btrim(u.nombre), ''), nullif(btrim(u.apellido), '')),
                                                   'telefono', u.telefono)
                                ORDER BY u.nombre, u.apellido, u.id)
                 FROM public.grupo_miembros gm
                 JOIN public.usuarios u ON u.id = gm.usuario_id
                WHERE gm.grupo_id = gr.id
                  AND gm.rol = 'Líder'
                  AND coalesce(gm.estado, 'activo') = 'activo'
                  AND gm.fecha_salida IS NULL), '[]'::jsonb) AS lideres
        FROM sin_reporte sr
        JOIN grupos gr ON gr.id = sr.id
        LEFT JOIN public.segmentos sg ON sg.id = gr.segmento_id
        LEFT JOIN public.campus c ON c.id = gr.campus_id
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'semana', (SELECT u.desde FROM ultima u),
      'grupos', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'grupo_id', f.id, 'nombre', f.nombre, 'segmento', f.segmento, 'campus', f.campus,
                 'lideres', f.lideres, 'ultimo_reporte', f.ultimo_reporte,
                 'semanas_sin_reporte', f.semanas_sin_reporte, 'semanas_activo', f.semanas_activo)
               ORDER BY f.semanas_sin_reporte DESC, f.segmento, f.nombre, f.id)
          FROM filas f), '[]'::jsonb))
  );
END;
$function$;

COMMENT ON FUNCTION public.gdv_grupos_sin_reporte(integer) IS
  'T6/S6 (recesos-y-temporadas): the active Grupos de Vida that did not report the last complete week (running '
  'that week: season overlaps it, fecha_creacion by its Sunday; reported = a meeting with marks or only «no hubo '
  'reunión»), each with segmento, campus, current leaders (name, phone), last report and weeks without report of '
  'the weeks it ran in the last p_semanas (1..12, default 4). A group''s week in receso (gdv_semana_en_receso) is '
  'not one of its weeks: never sin reporte, not counted, and a group whose last week is in receso is not listed. '
  'Admin/pastor and the Dirección de GdV every group, '
  'director general gdv_dg_grupos_visibles, director de etapa director_etapa_grupos; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_grupos_sin_reporte(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_grupos_sin_reporte(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.gdv_dirige_grupos_vida()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT public.copiloto_es_direccion_gdv();
$function$;

COMMENT ON FUNCTION public.gdv_dirige_grupos_vida() IS
  'T6 (recesos-y-temporadas): whether the caller is the Dirección de Grupos de Vida (copiloto_es_direccion_gdv), '
  'the page guard''s fact for /grupos-vida/reportes. Authenticated only.';

REVOKE ALL ON FUNCTION public.gdv_dirige_grupos_vida() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_dirige_grupos_vida() TO authenticated;
