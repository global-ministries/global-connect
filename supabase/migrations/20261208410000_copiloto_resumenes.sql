-- Copiloto del pastor y admin (odd/tasks/copiloto.md, T3, S1-S3; S4 ready):
-- the church-wide data the copiloto still lacked (L2 «Faltan»), as seven
-- read-only RPCs of counts only. Never a person's name or id (S3).
--
-- Every RPC is session-bound (no identity parameter: the caller is the
-- usuarios row of auth.uid(), ninos_usuario_actual()), LANGUAGE plpgsql,
-- STABLE, definer rights, search_path '', EXECUTE for authenticated only.
-- Each checks its audience first and answers in the caller's scope; the
-- payload says which in "alcance":
--   'iglesia'           admin or pastor (es_admin_o_pastor): the whole church.
--   'director_general'  role director-general (obtener_roles_usuario): the
--                       groups of gdv_dg_grupos_visibles (director_general_
--                       segmentos.alcance, the D8c rule), Grupos de Vida only.
--   'dream_team'        a Dream Team director: an active dream_team.direct,
--                       dream_team.director.coordinate or dream_team.org.manage
--                       grant. Scope = copiloto_equipos_dirigidos(), the
--                       subtrees of those grants (scope_id NULL = every
--                       equipo): the rule of auth_has_dream_team_capability_
--                       in_tree, computed once with auth_dream_team_alcance_
--                       global / _equipos (20261113120000). This is the scope
--                       a line-1 director (Experiencia, Conexión, Grupos de
--                       Vida) and each of their directors (DPS, Niños,
--                       Estudiantes…) get with their own grants (S4).
--   'cadena'            1 a 1 only: a director general or Dream Team director
--                       reads their own supervision chain.
--   Anybody else, or no session: sin_autoridad (42501). The higher audience
--   wins (an admin who is also a director gets 'iglesia').
--
-- What:
--   0. copiloto_equipos_dirigidos() → uuid[] (internal: no EXECUTE for
--      PUBLIC, anon or authenticated). The equipos (active or not, so the
--      history of an inactive área still counts) in the caller's Dream Team
--      director subtrees; '{}' for nobody.
--
--   1. gdv_iglesia_salud(p_semanas integer DEFAULT 8, p_segmento uuid DEFAULT NULL)
--      Audience iglesia or director_general.
--      {"alcance",
--       "totales": {"grupos", "sanos", "requieren_atencion", "en_riesgo"},
--       "por_semana": [{"semana", "porcentaje", "presentes", "grupos_con_reporte"}]}
--      Groups: running ones (activo, not eliminado, temporada running today:
--      the rule of gdv_etapa_salud), every one for iglesia, those of
--      gdv_dg_grupos_visibles for director_general; p_segmento (the scope
--      parameter of the DG's segment control, design 04) keeps one segmento,
--      never widening (a segmento outside the DG's scope gives 0 groups).
--      Weeks: the last p_semanas complete weeks, Monday to Sunday, before the
--      current one in talleres_hoy(), as gdv_etapa_salud; p_semanas bounded
--      to 1..12 (NULL = 8). por_semana is most recent first: semana = its
--      Monday; presentes = presente marks of the week's events not marked
--      no_hubo_reunion; porcentaje = round(100 * presentes / marks) over all
--      those groups' marks, null without marks; grupos_con_reporte = groups
--      with an eventos_grupo row that week («no hubo reunión» counts).
--      totales, from the last complete week (gdv_etapa_salud's per-group
--      rule): en_riesgo = its porcentaje below 50 (UMBRAL_RIESGO of the home,
--      baja_asistencia); requieren_atencion = not en_riesgo and no report that
--      week (the «Grupos sin reporte» count); sanos = the rest.
--
--   2. dream_team_iglesia_resumen()
--      Audience iglesia or dream_team.
--      {"alcance", "servidores_activos", "personas", "personas_en_orden",
--       "porcentaje_en_orden",
--       "pendientes": {"areas_sin_servidores", "sin_cedula", "fecha_nacimiento",
--                      "sin_telefono", "genero_estado_civil", "sin_cuenta",
--                      "invitaciones_vencidas", "por_activar", "sin_turno",
--                      "solicitudes"},
--       "turnos_sin_cubrir"}
--      personas, personas_en_orden, porcentaje_en_orden and pendientes are
--      dream_team_pendientes_resumen() as is (its Mi equipo scope: admin and
--      pastor every equipo through dream_team_equipos_registrables, a
--      director their grant subtrees), turnos_sin_cubrir is
--      dream_team_cobertura_urgentes() as is: nothing widened, the numbers
--      match Servidores / Mi equipo / Pendientes. servidores_activos (L2: the
--      client paged it) = distinct people with a servicio 'activo' in an
--      active equipo of that same scope (dream_team_pendientes_filas'
--      grants, written with the once-per-statement helpers, plus
--      dream_team_equipos_registrables()).
--
--   3. ninos_iglesia_serie(p_semanas integer DEFAULT 8)
--      Audience iglesia or dream_team.
--      {"alcance", "domingos": [{"fecha", "ninos", "checkins"}]}
--      The last p_semanas Sundays up to ninos_hoy() (today when it is a
--      Sunday, so that point can still grow), most recent first, every one
--      listed (0 without check-ins); p_semanas 1..12 (NULL = 8). Per Sunday,
--      over the ninos_checkins of that fecha in the salones of the scope
--      (every salón for iglesia, those whose equipo is in
--      copiloto_equipos_dirigidos for dream_team): ninos = distinct children,
--      checkins = rows (a child in two turnos counts twice). Counts only.
--
--   4. estudiantes_iglesia_serie(p_semanas integer DEFAULT 8)
--      Audience iglesia or dream_team.
--      {"alcance",
--       "domingos": [{"fecha", "presentes",
--                     "por_turno": [{"turno_id", "turno", "presentes"}]}]}
--      Same Sundays as (3). Over the estudiantes_reuniones of that fecha in
--      the groups of the scope (every group for iglesia, those whose
--      sub-área is in copiloto_equipos_dirigidos for dream_team) and their
--      'presente' marks: presentes = distinct people that Sunday; por_turno =
--      one item per turno with a meeting that Sunday (The Living Room's
--      meetings carry no turno: only in the day's presentes), distinct
--      people per turno, by the turno's hora, orden and nombre. Counts only.
--
--   5. talleres_iglesia_resumen()
--      Audience iglesia or dream_team.
--      {"alcance", "ediciones_abiertas", "inscritos_activos",
--       "inscripciones_por_aprobar", "aprobados_sin_grupo",
--       "certificados_del_mes"}
--      Each row is placed on the equipo talleres_pendientes_resumen uses:
--      an edición on its taller's, an inscripción on its cohorte's, a
--      certificado on its edición's taller's. Kept when that equipo is in
--      copiloto_equipos_dirigidos (dream_team); iglesia keeps every row
--      (also an equipo-less one).
--        ediciones_abiertas         talleres_estado_efectivo = 'abierto'.
--        inscritos_activos          inscripciones 'aprobado' placed in a
--                                   taller_grupos row 'activo' (the
--                                   participantes of talleres_mi_liderazgo_
--                                   resumen, design «participantes en grupos
--                                   activos»). Rows, as that count.
--        inscripciones_por_aprobar  inscripciones 'pendiente'.
--        aprobados_sin_grupo        'aprobado', no grupo, edición abierto or
--                                   en_curso (talleres_pendientes_resumen).
--        certificados_del_mes       taller_certificados not revoked whose
--                                   fecha_completitud falls in the current
--                                   month of talleres_hoy() (church zone).
--
--   6. soporte_resumen()
--      Audience iglesia only (the director general sees no Soporte, design
--      04). {"alcance", "abiertos", "sin_asignar"}: support_tickets in
--      received, in_review or in_progress; of those, without assignee.
--
--   7. uno_a_uno_iglesia_resumen()
--      Audience iglesia, or cadena (director general or Dream Team
--      director). {"alcance", "lideres", "al_dia", "atrasados"}: the rows
--      (cargos) of uno_a_uno_supervision_lideres() for the caller, as is
--      (admin and pastor every leader; otherwise the caller's chain per área,
--      20261208390000): lideres = rows, atrasados = rows with atrasado (no
--      realizado 1 a 1 within the expected days of their cargo, the
--      Configuración de 1 a 1 rule: «Líderes atrasados con sus 1 a 1», L4),
--      al_dia = lideres - atrasados. Counts only: no name, no content, no
--      acuerdos.
--
-- Not done here: custody restrictions (ninos_custodia_restringe) do not
-- reduce the Niños counts, as the En vivo totals of ninos_en_vivo keep them:
-- a count names nobody.
--
-- Blast radius: eight new read-only functions. No table, policy, row or
-- existing function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.uno_a_uno_iglesia_resumen();
--   DROP FUNCTION IF EXISTS public.soporte_resumen();
--   DROP FUNCTION IF EXISTS public.talleres_iglesia_resumen();
--   DROP FUNCTION IF EXISTS public.estudiantes_iglesia_serie(integer);
--   DROP FUNCTION IF EXISTS public.ninos_iglesia_serie(integer);
--   DROP FUNCTION IF EXISTS public.dream_team_iglesia_resumen();
--   DROP FUNCTION IF EXISTS public.gdv_iglesia_salud(integer, uuid);
--   DROP FUNCTION IF EXISTS public.copiloto_equipos_dirigidos();

-- ── 0. the Dream Team director's equipos (internal) ─────────────────

CREATE OR REPLACE FUNCTION public.copiloto_equipos_dirigidos()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT coalesce(array_agg(e.id), '{}'::uuid[])
    FROM public.dream_team_equipos e
   WHERE auth.uid() IS NOT NULL
     AND ((SELECT public.auth_dream_team_alcance_global(
                    ARRAY['dream_team.direct', 'dream_team.director.coordinate', 'dream_team.org.manage']))
          OR e.id = ANY ((SELECT public.auth_dream_team_alcance_equipos(
                                   ARRAY['dream_team.direct', 'dream_team.director.coordinate',
                                         'dream_team.org.manage']))::uuid[]));
$function$;

COMMENT ON FUNCTION public.copiloto_equipos_dirigidos() IS
  'T3 (copiloto): the equipos (active or not) in the subtrees of the caller''s active dream_team.direct, '
  'dream_team.director.coordinate or dream_team.org.manage grants (NULL scope = every equipo), the rule of '
  'auth_has_dream_team_capability_in_tree computed once. ''{}'' for nobody. Internal.';

REVOKE ALL ON FUNCTION public.copiloto_equipos_dirigidos() FROM PUBLIC, anon, authenticated;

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
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSIF 'director-general' = ANY (coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])) THEN
    v_alcance := 'director_general';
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
         AND (v_alcance = 'iglesia'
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
                 'porcentaje', CASE WHEN w.marcas > 0 THEN round(100.0 * w.presentes / w.marcas)::int END,
                 'presentes', w.presentes,
                 'grupos_con_reporte', w.con_reporte) ORDER BY w.k)
          FROM (SELECT s.k, s.desde,
                       coalesce(sum(pg.presentes), 0)::int AS presentes,
                       coalesce(sum(pg.marcas), 0)::int AS marcas,
                       (count(*) FILTER (WHERE pg.con_reporte))::int AS con_reporte
                  FROM semanas s
                  LEFT JOIN por_grupo pg ON pg.k = s.k
                 GROUP BY s.k, s.desde) w))
  );
END;
$function$;

COMMENT ON FUNCTION public.gdv_iglesia_salud(integer, uuid) IS
  'T3 (copiloto, S1/S2): health of the running Grupos de Vida (admin/pastor every group, director general '
  'gdv_dg_grupos_visibles; p_segmento narrows to one segmento): totales from the last complete week (sanos, '
  'requieren_atencion = sin reporte, en_riesgo = attendance < 50%) and por_semana (last p_semanas complete '
  'weeks, 1..12, default 8: porcentaje, presentes, grupos_con_reporte). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_iglesia_salud(integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_iglesia_salud(integer, uuid) TO authenticated;

-- ── 2. Dream Team ───────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.dream_team_iglesia_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  -- The grants of dream_team_pendientes_filas' scope.
  v_claves constant text[] := ARRAY['dream_team.org.manage', 'dream_team.director.coordinate', 'dream_team.direct',
                                    'dream_team.coordinate', 'dream_team.metrics.read'];
  v_alcance text;
  v_activos integer;
  r record;
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSIF cardinality(public.copiloto_equipos_dirigidos()) > 0 THEN
    v_alcance := 'dream_team';
  ELSE
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO r FROM public.dream_team_pendientes_resumen();

  SELECT count(DISTINCT s.persona_id)::int
    INTO v_activos
    FROM public.dream_team_servicios s
    JOIN public.dream_team_equipos e ON e.id = s.equipo_id AND e.activo
   WHERE s.estado = 'activo'
     AND ((SELECT public.auth_dream_team_alcance_global(v_claves))
          OR e.id = ANY ((SELECT public.auth_dream_team_alcance_equipos(v_claves))::uuid[])
          OR e.id IN (SELECT x.equipo_id FROM public.dream_team_equipos_registrables() x));

  RETURN jsonb_build_object(
    'alcance', v_alcance,
    'servidores_activos', v_activos,
    'personas', r.personas_total,
    'personas_en_orden', r.personas_en_orden,
    'porcentaje_en_orden', r.porcentaje,
    'pendientes', jsonb_build_object(
      'areas_sin_servidores', r.areas_sin_servidores,
      'sin_cedula', r.sin_cedula,
      'fecha_nacimiento', r.fecha_nacimiento,
      'sin_telefono', r.sin_telefono,
      'genero_estado_civil', r.genero_estado_civil,
      'sin_cuenta', r.sin_cuenta,
      'invitaciones_vencidas', r.invitaciones_vencidas,
      'por_activar', r.por_activar,
      'sin_turno', r.sin_turno,
      'solicitudes', r.solicitudes),
    'turnos_sin_cubrir', public.dream_team_cobertura_urgentes());
END;
$function$;

COMMENT ON FUNCTION public.dream_team_iglesia_resumen() IS
  'T3 (copiloto, S1): Dream Team summary for admin/pastor (whole church) or a Dream Team director (their '
  'scope): distinct servidores activos, dream_team_pendientes_resumen (personas, en orden, porcentaje, '
  'pendientes por tipo) and dream_team_cobertura_urgentes (turnos sin cubrir), unchanged. Counts only.';

REVOKE ALL ON FUNCTION public.dream_team_iglesia_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dream_team_iglesia_resumen() TO authenticated;

-- ── 3. Niños per Sunday ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_iglesia_serie(p_semanas integer DEFAULT 8)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
  v_equipos uuid[];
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
    WITH params AS (
      SELECT public.ninos_hoy() AS hoy, greatest(1, least(coalesce(p_semanas, 8), 12)) AS n
    ), domingos AS (
      -- k = 0 is the last Sunday up to today.
      SELECT k, p.hoy - extract(dow FROM p.hoy)::int - 7 * k AS fecha
        FROM params p
        CROSS JOIN generate_series(0, p.n - 1) AS k
    ), conteos AS (
      SELECT c.fecha, count(DISTINCT c.nino_id)::int AS ninos, count(*)::int AS checkins
        FROM public.ninos_checkins c
        JOIN public.ninos_salones s ON s.id = c.salon_id
       WHERE c.fecha IN (SELECT d.fecha FROM domingos d)
         AND (v_alcance = 'iglesia' OR s.equipo_id = ANY (v_equipos))
       GROUP BY c.fecha
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'domingos', (SELECT jsonb_agg(jsonb_build_object(
                            'fecha', d.fecha,
                            'ninos', coalesce(x.ninos, 0),
                            'checkins', coalesce(x.checkins, 0)) ORDER BY d.k)
                     FROM domingos d
                     LEFT JOIN conteos x ON x.fecha = d.fecha))
  );
END;
$function$;

COMMENT ON FUNCTION public.ninos_iglesia_serie(integer) IS
  'T3 (copiloto, S1): Niños per Sunday (last p_semanas Sundays up to today, 1..12, default 8): distinct '
  'children and check-ins in the salones of the scope (admin/pastor all, a Dream Team director their '
  'subtrees). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.ninos_iglesia_serie(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_iglesia_serie(integer) TO authenticated;

-- ── 4. Estudiantes per Sunday and turno ─────────────────────────────

CREATE OR REPLACE FUNCTION public.estudiantes_iglesia_serie(p_semanas integer DEFAULT 8)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
  v_equipos uuid[];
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
    WITH params AS (
      SELECT public.ninos_hoy() AS hoy, greatest(1, least(coalesce(p_semanas, 8), 12)) AS n
    ), domingos AS (
      SELECT k, p.hoy - extract(dow FROM p.hoy)::int - 7 * k AS fecha
        FROM params p
        CROSS JOIN generate_series(0, p.n - 1) AS k
    ), reuniones AS (
      SELECT r.id, r.fecha, r.turno_id
        FROM public.estudiantes_reuniones r
        JOIN public.estudiantes_grupos g ON g.id = r.grupo_id
       WHERE r.fecha IN (SELECT d.fecha FROM domingos d)
         AND (v_alcance = 'iglesia' OR g.subarea_id = ANY (v_equipos))
    ), presentes AS (
      SELECT r.fecha, r.turno_id, a.persona_id
        FROM reuniones r
        JOIN public.estudiantes_asistencias a ON a.reunion_id = r.id AND a.estado = 'presente'
    ), turnos AS (
      SELECT x.fecha, x.turno_id, t.nombre, t.hora, t.orden,
             (SELECT count(DISTINCT p.persona_id) FROM presentes p
               WHERE p.fecha = x.fecha AND p.turno_id = x.turno_id)::int AS presentes
        FROM (SELECT DISTINCT r.fecha, r.turno_id FROM reuniones r WHERE r.turno_id IS NOT NULL) x
        JOIN public.dream_team_turnos t ON t.id = x.turno_id
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'domingos', (SELECT jsonb_agg(jsonb_build_object(
                            'fecha', d.fecha,
                            'presentes', (SELECT count(DISTINCT p.persona_id) FROM presentes p
                                           WHERE p.fecha = d.fecha)::int,
                            'por_turno', coalesce((
                              SELECT jsonb_agg(jsonb_build_object(
                                       'turno_id', t.turno_id, 'turno', t.nombre, 'presentes', t.presentes)
                                     ORDER BY t.hora, t.orden, t.nombre, t.turno_id)
                                FROM turnos t WHERE t.fecha = d.fecha), '[]'::jsonb)) ORDER BY d.k)
                     FROM domingos d))
  );
END;
$function$;

COMMENT ON FUNCTION public.estudiantes_iglesia_serie(integer) IS
  'T3 (copiloto, S1): Estudiantes per Sunday (last p_semanas Sundays up to today, 1..12, default 8): distinct '
  'people marked presente, in total and per turno, in the groups of the scope (admin/pastor all, a Dream Team '
  'director their subtrees). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.estudiantes_iglesia_serie(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estudiantes_iglesia_serie(integer) TO authenticated;

-- ── 5. Talleres ─────────────────────────────────────────────────────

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
    WITH inscripciones AS (
      SELECT i.estado, i.grupo_id, i.taller_id AS edicion_id
        FROM public.taller_inscripciones i
        LEFT JOIN public.talleres_crecimiento_cohortes c ON c.id = i.cohorte_id
       WHERE v_alcance = 'iglesia' OR c.dream_team_equipo_id = ANY (v_equipos)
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
        SELECT count(*)::int
          FROM inscripciones i
          JOIN public.taller_grupos g ON g.id = i.grupo_id
         WHERE i.estado = 'aprobado' AND g.estado = 'activo'),
      'inscripciones_por_aprobar', (
        SELECT count(*)::int FROM inscripciones i WHERE i.estado = 'pendiente'),
      'aprobados_sin_grupo', (
        SELECT count(*)::int
          FROM inscripciones i
          JOIN public.taller_ediciones e ON e.id = i.edicion_id
         WHERE i.estado = 'aprobado'
           AND i.grupo_id IS NULL
           AND public.talleres_estado_efectivo(e) IN ('abierto', 'en_curso')),
      'certificados_del_mes', (
        SELECT count(*)::int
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
  'T3 (copiloto, S1): Talleres counts for admin/pastor (whole church) or a Dream Team director (talleres of '
  'their subtrees): ediciones abiertas, inscritos activos (aprobado in an active grupo), inscripciones por '
  'aprobar, aprobados sin grupo and certificados of the current month. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.talleres_iglesia_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talleres_iglesia_resumen() TO authenticated;

-- ── 6. Soporte ──────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.soporte_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.es_admin_o_pastor(auth.uid()) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT jsonb_build_object(
             'alcance', 'iglesia',
             'abiertos', count(*)::int,
             'sin_asignar', (count(*) FILTER (WHERE t.assignee_usuario_id IS NULL))::int)
      FROM public.support_tickets t
     WHERE t.status IN ('received', 'in_review', 'in_progress')
  );
END;
$function$;

COMMENT ON FUNCTION public.soporte_resumen() IS
  'T3 (copiloto, S1): open support tickets (received, in_review, in_progress) and those without assignee, '
  'for admin/pastor only. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.soporte_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soporte_resumen() TO authenticated;

-- ── 7. 1 a 1 ────────────────────────────────────────────────────────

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
    SELECT jsonb_build_object(
             'alcance', v_alcance,
             'lideres', count(*)::int,
             'al_dia', (count(*) FILTER (WHERE NOT coalesce(l.atrasado, false)))::int,
             'atrasados', (count(*) FILTER (WHERE coalesce(l.atrasado, false)))::int)
      FROM public.uno_a_uno_supervision_lideres() l
  );
END;
$function$;

COMMENT ON FUNCTION public.uno_a_uno_iglesia_resumen() IS
  'T3 (copiloto, S1/S3): counts of uno_a_uno_supervision_lideres for the caller (admin/pastor every leader; a '
  'director general or Dream Team director their chain): lideres, al_dia and atrasados (past the expected '
  'days of their cargo without a realizado 1 a 1). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.uno_a_uno_iglesia_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.uno_a_uno_iglesia_resumen() TO authenticated;
