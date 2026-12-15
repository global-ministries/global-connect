-- Weekly report counts never NULL (odd/tasks/legacy-screens-anti-ai.md, T1,
-- S1: "Weekly report \"Grupos con Reunión\" shows \"/ 0\": SUM over no rows
-- returns NULL → COALESCE the numerator").
--
-- obtener_reporte_semanal_asistencia(uuid, date, boolean) (last
-- 20261208480000_gdv_asistencia_sin_recesos.sql): its kpis CTE aggregates
-- eventos_por_grupo FULL JOIN base_grupos_semana. When the caller has no
-- active group that week (every visible group in receso, or none visible) the
-- join has no rows and total_reuniones_registradas and
-- total_grupos_con_reunion were SUMs over nothing, NULL; with
-- p_incluir_todos = false and active groups without any meeting,
-- total_reuniones_registradas was NULL too. Both are now COALESCE(…, 0).
-- Nothing else changes: same body, signature, audience, payload keys and
-- privileges (re-stated below because CREATE OR REPLACE keeps the ACL).
--
-- Rollback: re-run the CREATE OR REPLACE of section 4 of
-- 20261208480000_gdv_asistencia_sin_recesos.sql and its REVOKE/GRANT lines.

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
      COALESCE(SUM(CASE WHEN p_incluir_todos = false THEN es.total_eventos ELSE bgs.total_eventos END), 0) AS total_reuniones_registradas,
      COALESCE(SUM(CASE WHEN p_incluir_todos = false THEN CASE WHEN es.total_eventos>0 THEN 1 ELSE 0 END ELSE CASE WHEN bgs.total_eventos>0 THEN 1 ELSE 0 END END), 0) AS total_grupos_con_reunion,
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

REVOKE ALL ON FUNCTION public.obtener_reporte_semanal_asistencia(uuid, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.obtener_reporte_semanal_asistencia(uuid, date, boolean) TO authenticated, service_role;
