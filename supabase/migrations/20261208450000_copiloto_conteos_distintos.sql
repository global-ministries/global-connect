-- Copiloto: each person counts once per number (odd/tasks/copiloto.md, S6,
-- L19: "no deberia contar el mismo voluntario en dos filas.. revisa todo para
-- que podamos tener datos fiables").
--
-- Four RPCs already in production (20261208410000, interes_grupo_vida_metrica
-- of 20261208370000, and gdv_iglesia_salud as last replaced by
-- 20261208430000) counted rows where the payload means people. Same signatures, payload keys, audiences, scopes and privileges;
-- only what is counted changes:
--
--   1. uno_a_uno_iglesia_resumen()
--      Before: lideres / atrasados = rows (filas) of
--      uno_a_uno_supervision_lideres(); a person with two filas (their own
--      cargo and the one they lead as a couple, 20261208390000) counted twice.
--      After: lideres = distinct usuario_id of those rows; atrasados = the
--      persons with atrasado in any of their rows (bool_or); al_dia = lideres -
--      atrasados. A couple's fila counts one person, its usuario_id (the first
--      of the two by name); the partner counts only when they also have a
--      fila of their own.
--
--   2. talleres_iglesia_resumen()
--      Before: inscritos_activos, inscripciones_por_aprobar and
--      aprobados_sin_grupo counted taller_inscripciones rows, certificados_
--      del_mes taller_certificados rows: someone in two talleres (or two
--      ediciones) counted twice.
--      After: each counts distinct persons. The persons of an inscripción are
--      persona_principal_id and, in a couple taller, companero_id (one row
--      holds both, so a couple inscripción, one before, counts two now); a
--      person who is companero in one inscripción and principal in another
--      counts once. A certificado's person is persona_id. Scope rules as
--      before (an inscripción on its cohorte's equipo, a certificado on its
--      edición's taller's equipo).
--
--   3. gdv_iglesia_salud(p_semanas integer DEFAULT 8, p_segmento uuid DEFAULT NULL)
--      Before: por_semana.presentes = presente marks of the week, summed over
--      the groups: someone present in two groups (or two events) of the same
--      week counted twice.
--      After: presentes = distinct asistencia.usuario_id marked presente that
--      week in the events (not no_hubo_reunion) of the scoped groups.
--      porcentaje stays marks-based (presente marks over marks), and totales
--      (per group) are unchanged. This is the body of 20261208430000 (with
--      the direccion_gdv audience) and supersedes it: it applies after it.
--
--   4. interes_grupo_vida_metrica(p_campus uuid DEFAULT NULL)
--      Before: every interes_grupo_vida row counted. Only one abierto row per
--      person is unique (interes_grupo_vida_abierto_uq); once it is marked
--      ubicado or descartado, registering again inserts a second row, so the
--      same person counted twice in totales (and in a week with both).
--      After: totales count each person once (interesados), in
--      iniciaron_corto_plazo / entraron_grupo_vida when the funnel rule holds
--      for any of their interests (bool_or), sin_accion when it holds for
--      none; por_semana counts each person once per week of registration (a
--      person who registered in two weeks shows in both weeks, never twice in
--      totales). Audience, scope and the funnel rule unchanged.
--
-- Blast radius: four function bodies replaced. Numbers go down where a
-- person was counted in more than one row; the three Talleres inscripción
-- counts can also go up, since a couple inscripción (one row) now counts
-- its two persons. No table, policy, row or other function changes.
--
-- Rollback: re-run, with their COMMENT, REVOKE and GRANT,
-- uno_a_uno_iglesia_resumen and talleres_iglesia_resumen from
-- 20261208410000_copiloto_resumenes.sql, interes_grupo_vida_metrica from
-- 20261208370000_interes_grupo_vida.sql and gdv_iglesia_salud from
-- 20261208430000_copiloto_direcciones_2.sql.

-- ── 1. 1 a 1: distinct leaders ──────────────────────────────────────

CREATE OR REPLACE FUNCTION public.uno_a_uno_iglesia_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSIF 'director-general' = ANY (coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[]))
        OR cardinality(public.copiloto_equipos_dirigidos()) > 0 THEN
    v_alcance := 'cadena';
  ELSE
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN (
    -- One row per person (a couple's fila is its usuario_id): atrasado in any of their filas.
    WITH personas AS (
      SELECT l.usuario_id, bool_or(coalesce(l.atrasado, false)) AS atrasado
        FROM public.uno_a_uno_supervision_lideres() l
       GROUP BY l.usuario_id
    )
    SELECT jsonb_build_object(
             'alcance', v_alcance,
             'lideres', count(*)::int,
             'al_dia', (count(*) FILTER (WHERE NOT p.atrasado))::int,
             'atrasados', (count(*) FILTER (WHERE p.atrasado))::int)
      FROM personas p
  );
END;
$function$;

COMMENT ON FUNCTION public.uno_a_uno_iglesia_resumen() IS
  'T3/S6 (copiloto, S1/S3): distinct leaders (usuario_id) of uno_a_uno_supervision_lideres for the caller '
  '(admin/pastor every leader; a director general or Dream Team director their chain): lideres, atrasados (past '
  'the expected days of any of their cargos without a realizado 1 a 1) and al_dia = lideres - atrasados. A '
  'couple''s fila counts its usuario_id only. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.uno_a_uno_iglesia_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.uno_a_uno_iglesia_resumen() TO authenticated;

-- ── 2. Talleres: distinct persons ───────────────────────────────────

CREATE OR REPLACE FUNCTION public.talleres_iglesia_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
  v_equipos uuid[];
  v_hoy date := public.talleres_hoy();
  v_zona text := coalesce(nullif(current_setting('app.zona_horaria', true), ''), 'America/Caracas');
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSE
    v_equipos := public.copiloto_equipos_dirigidos();
    IF cardinality(v_equipos) = 0 THEN
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
    END IF;
    v_alcance := 'dream_team';
  END IF;

  RETURN (
    -- One row per person of each inscripción in scope: the principal and, in a couple taller, the companero.
    WITH inscripciones AS (
      SELECT i.estado, i.grupo_id, i.taller_id AS edicion_id, p.persona_id
        FROM public.taller_inscripciones i
        LEFT JOIN public.talleres_crecimiento_cohortes c ON c.id = i.cohorte_id
        CROSS JOIN LATERAL unnest(ARRAY[i.persona_principal_id, i.companero_id]) AS p(persona_id)
       WHERE p.persona_id IS NOT NULL
         AND (v_alcance = 'iglesia' OR c.dream_team_equipo_id = ANY (v_equipos))
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'ediciones_abiertas', (
        SELECT count(*)::int
          FROM public.taller_ediciones e
          JOIN public.talleres t ON t.id = e.taller_id
         WHERE public.talleres_estado_efectivo(e) = 'abierto'
           AND (v_alcance = 'iglesia' OR t.dream_team_equipo_id = ANY (v_equipos))),
      'inscritos_activos', (
        SELECT count(DISTINCT i.persona_id)::int
          FROM inscripciones i
          JOIN public.taller_grupos g ON g.id = i.grupo_id
         WHERE i.estado = 'aprobado' AND g.estado = 'activo'),
      'inscripciones_por_aprobar', (
        SELECT count(DISTINCT i.persona_id)::int FROM inscripciones i WHERE i.estado = 'pendiente'),
      'aprobados_sin_grupo', (
        SELECT count(DISTINCT i.persona_id)::int
          FROM inscripciones i
          JOIN public.taller_ediciones e ON e.id = i.edicion_id
         WHERE i.estado = 'aprobado'
           AND i.grupo_id IS NULL
           AND public.talleres_estado_efectivo(e) IN ('abierto', 'en_curso')),
      'certificados_del_mes', (
        SELECT count(DISTINCT ce.persona_id)::int
          FROM public.taller_certificados ce
          LEFT JOIN public.taller_ediciones e ON e.id = ce.taller_id
          LEFT JOIN public.talleres t ON t.id = e.taller_id
         WHERE ce.revocado_at IS NULL
           AND (ce.fecha_completitud AT TIME ZONE v_zona)::date >= date_trunc('month', v_hoy)::date
           AND (ce.fecha_completitud AT TIME ZONE v_zona)::date < (date_trunc('month', v_hoy) + interval '1 month')::date
           AND (v_alcance = 'iglesia' OR t.dream_team_equipo_id = ANY (v_equipos))))
  );
END;
$function$;

COMMENT ON FUNCTION public.talleres_iglesia_resumen() IS
  'T3/S6 (copiloto, S1): Talleres counts for admin/pastor (whole church) or a Dream Team director (talleres of '
  'their subtrees): ediciones abiertas, and distinct persons (principal and companero of an inscripción, the '
  'persona of a certificado) inscritos activos (aprobado in an active grupo), por aprobar, aprobados sin grupo '
  'and certificados of the current month. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.talleres_iglesia_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talleres_iglesia_resumen() TO authenticated;

-- ── 3. Grupos de Vida health: distinct presentes per week ───────────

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
             m.presentes, m.marcas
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
                 'porcentaje', CASE WHEN w.marcas > 0 THEN round(100.0 * w.marcas_presente / w.marcas)::int END,
                 'presentes', coalesce(pe.presentes, 0),
                 'grupos_con_reporte', w.con_reporte) ORDER BY w.k)
          FROM (SELECT s.k, s.desde,
                       coalesce(sum(pg.presentes), 0)::int AS marcas_presente,
                       coalesce(sum(pg.marcas), 0)::int AS marcas,
                       (count(*) FILTER (WHERE pg.con_reporte))::int AS con_reporte
                  FROM semanas s
                  LEFT JOIN por_grupo pg ON pg.k = s.k
                 GROUP BY s.k, s.desde) w
          LEFT JOIN personas pe ON pe.k = w.k))
  );
END;
$function$;

COMMENT ON FUNCTION public.gdv_iglesia_salud(integer, uuid) IS
  'T3/T5/S6 (copiloto, S1/S2/S4): health of the running Grupos de Vida (admin/pastor and the Dirección de Grupos '
  'de Vida every group, director general gdv_dg_grupos_visibles; p_segmento narrows to one segmento): totales '
  'from the last complete week (sanos, requieren_atencion = sin reporte, en_riesgo = attendance < 50%) and '
  'por_semana (last p_semanas complete weeks, 1..12, default 8: porcentaje over the marks, presentes = distinct '
  'people present that week, grupos_con_reporte). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_iglesia_salud(integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_iglesia_salud(integer, uuid) TO authenticated;

-- ── 4. Interesados in Grupos de Vida: distinct persons ──────────────

CREATE OR REPLACE FUNCTION public.interes_grupo_vida_metrica(p_campus uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_direccion boolean;
  v_campus_de uuid[];
  v_resultado jsonb;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  v_direccion := coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])
                 && ARRAY['admin', 'pastor', 'director-general'];
  IF NOT v_direccion THEN
    IF NOT EXISTS (SELECT 1 FROM public.segmento_lideres sl
                    WHERE sl.usuario_id = v_yo AND sl.tipo_lider = 'director_etapa') THEN
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
    END IF;
    SELECT coalesce(array_agg(DISTINCT g.campus_id), ARRAY[]::uuid[])
      INTO v_campus_de
      FROM public.segmento_lideres sl
      JOIN public.director_etapa_grupos deg ON deg.director_etapa_id = sl.id
      JOIN public.grupos g ON g.id = deg.grupo_id
     WHERE sl.usuario_id = v_yo
       AND sl.tipo_lider = 'director_etapa'
       AND g.eliminado = false
       AND g.campus_id IS NOT NULL;
  END IF;

  WITH base AS (
    SELECT i.usuario_id,
           date_trunc('week', i.created_at AT TIME ZONE
             coalesce(nullif(current_setting('app.zona_horaria', true), ''), 'America/Caracas'))::date AS semana,
           f.corto_plazo,
           f.grupo_vida
      FROM public.interes_grupo_vida i
     CROSS JOIN LATERAL public.interes_grupo_vida_embudo(i.usuario_id, i.created_at) f
     WHERE (p_campus IS NULL
            OR EXISTS (SELECT 1 FROM public.usuario_campus uc
                        WHERE uc.usuario_id = i.usuario_id AND uc.campus_id = p_campus))
       AND CASE WHEN v_direccion THEN public.puede_ver_usuario(v_yo, i.usuario_id)
                ELSE EXISTS (SELECT 1 FROM public.usuario_campus uc
                              WHERE uc.usuario_id = i.usuario_id AND uc.campus_id = ANY (v_campus_de))
           END
  ), por_semana AS (
    -- S6: each person once per week (any of their interests that week).
    SELECT b.semana, b.usuario_id, bool_or(b.corto_plazo) AS corto_plazo, bool_or(b.grupo_vida) AS grupo_vida
      FROM base b
     GROUP BY b.semana, b.usuario_id
  ), semanas AS (
    SELECT p.semana,
           count(*)::int AS interesados,
           (count(*) FILTER (WHERE p.corto_plazo))::int AS iniciaron_corto_plazo,
           (count(*) FILTER (WHERE p.grupo_vida))::int AS entraron_grupo_vida,
           (count(*) FILTER (WHERE NOT p.corto_plazo AND NOT p.grupo_vida))::int AS sin_accion
      FROM por_semana p
     GROUP BY p.semana
  ), personas AS (
    -- S6: each person once in totales (any of their interests).
    SELECT b.usuario_id, bool_or(b.corto_plazo) AS corto_plazo, bool_or(b.grupo_vida) AS grupo_vida
      FROM base b
     GROUP BY b.usuario_id
  )
  SELECT jsonb_build_object(
           'totales', (
             SELECT jsonb_build_object(
                      'interesados', count(*)::int,
                      'iniciaron_corto_plazo', (count(*) FILTER (WHERE p.corto_plazo))::int,
                      'entraron_grupo_vida', (count(*) FILTER (WHERE p.grupo_vida))::int,
                      'sin_accion', (count(*) FILTER (WHERE NOT p.corto_plazo AND NOT p.grupo_vida))::int)
               FROM personas p),
           'por_semana', coalesce((
             SELECT jsonb_agg(jsonb_build_object(
                      'semana', s.semana,
                      'interesados', s.interesados,
                      'iniciaron_corto_plazo', s.iniciaron_corto_plazo,
                      'entraron_grupo_vida', s.entraron_grupo_vida,
                      'sin_accion', s.sin_accion) ORDER BY s.semana DESC)
               FROM semanas s), '[]'::jsonb))
    INTO v_resultado;

  RETURN v_resultado;
END;
$function$;

COMMENT ON FUNCTION public.interes_grupo_vida_metrica(uuid) IS
  'S4/S6: Grupo de Vida funnel counts of distinct persons (interesados, iniciaron_corto_plazo, entraron_grupo_vida, '
  'sin_accion; 12 weeks from each registration, a person counting in a column when any of their interests does), '
  'totals (each person once) and by week of registration (each person once per week). Dirección within '
  'puede_ver_usuario; a director de etapa within the campuses of their groups. Counts only.';

REVOKE ALL ON FUNCTION public.interes_grupo_vida_metrica(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_grupo_vida_metrica(uuid) TO authenticated;
