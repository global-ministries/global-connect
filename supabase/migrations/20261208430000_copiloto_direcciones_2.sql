-- Copilotos de los directores, second part (odd/tasks/copiloto.md, T5,
-- S4-S5; L14 open data gaps): the Dirección de Grupos de Vida reads the
-- church-wide GdV health and its 1 a 1 per segmento (09), and Conexión reads
-- Talleres per taller (08). Counts only: never a person's name or id (S3);
-- segmento and taller ids and labels are not personal.
--
-- Same conventions as 20261208410000 / 20261208420000: session-bound (the
-- caller is ninos_usuario_actual()), LANGUAGE plpgsql, STABLE, definer
-- rights, search_path '', EXECUTE for authenticated only. Each checks its
-- audience first and says in "alcance" which scope it answered in; anybody
-- else, or no session, gets sin_autoridad (42501).
--
-- What:
--   0. copiloto_es_direccion_gdv() → boolean (internal: no EXECUTE for
--      PUBLIC, anon or authenticated). The direccion_gdv rule of
--      gdv_segmentos_resumen (20261208420000), unchanged: the Grupos de Vida
--      root equipo (parent NULL, experiencia 'grupos_vida', active, the first
--      by created_at) is in copiloto_equipos_dirigidos(). False without
--      session or root.
--
--   1. gdv_iglesia_salud(p_semanas integer DEFAULT 8, p_segmento uuid DEFAULT NULL)
--      Replaced (same signature, payload, privileges) to admit the
--      direccion_gdv audience with the iglesia scope (every running group;
--      p_segmento narrows to any one segmento). dream_team_gdv_visibilidad
--      already gives that caller every group ('todo'), so nothing widens.
--      Additive only: the audiences are checked in the order iglesia,
--      director_general, direccion_gdv, so every caller who got an answer
--      before gets the same one (a director general who also directs the
--      Grupos de Vida root keeps 'director_general' and their groups here,
--      while gdv_segmentos_resumen answers them as 'direccion_gdv'); only
--      callers refused before can now read as 'direccion_gdv'.
--      20261208450000 replaces this body again (same audiences) so that
--      por_semana.presentes counts distinct people (S6).
--
--   2. uno_a_uno_segmentos_resumen()
--      Audience iglesia or direccion_gdv (0). «Líderes atrasados con sus 1 a
--      1» per segmento (09). Over the rows (filas, one per cargo) of
--      uno_a_uno_supervision_lideres() for the caller, as is, the source of
--      uno_a_uno_iglesia_resumen: admin and pastor every leader, the
--      Dirección de GdV their own chain per área (20261208390000). Nothing
--      widens: a Dirección de GdV with no Grupos de Vida chain in who leads
--      whom (not a director general or director de etapa there) gets no
--      segmento.
--      {"alcance",
--       "totales": {"lideres", "al_dia", "atrasados"},
--       "segmentos": [{"segmento_id", "segmento", "lideres", "al_dia",
--                      "atrasados"}]}
--      A fila is of Grupos de Vida when one of its contextos is of the gdv
--      área (uno_a_uno_contexto_area: 'GDV:', 'Director de etapa:',
--      'Director general:'); it is in segmento S when one of its ubicaciones
--      (uno_a_uno_ubicaciones: the group's segmento for a líder, the
--      segmento for a director de etapa or general) has area_id = S. Each
--      number counts persons, not filas (S6, L19): a fila is the person of its
--      usuario_id (a couple's fila counts that one; the partner only through a
--      fila of their own), and a person with two filas counts once. Per
--      segmento: lideres = distinct persons with a fila in it, atrasados =
--      those with atrasado in any of those filas (bool_or; no realizado 1 a 1
--      within the expected days of their cargo, the Configuración de 1 a 1
--      rule, L4), al_dia = lideres - atrasados. A person in two segmentos
--      counts in both rows; totales counts each person in some segmento once
--      (atrasado in any of those filas), so the rows are never summed (design
--      09: «48 de 52», «4»). Order: atrasados desc, segmento, segmento_id.
--      Only segmentos with a fila.
--
--   3. talleres_por_taller_resumen()
--      Audience and scope of talleres_iglesia_resumen: iglesia every taller,
--      dream_team (copiloto_equipos_dirigidos not empty) the grupos whose
--      cohorte's equipo is in it (the equipo talleres_iglesia_resumen places
--      an inscripción on). Talleres de Corto Plazo per taller (08).
--      {"alcance", "asistencia",
--       "talleres": [{"taller_id", "taller", "grupos", "participantes",
--                     "asistencia"}]}
--      Over the active grupos (taller_grupos.estado 'activo') of the scope,
--      each under its cohorte's edición's taller: grupos = those grupos;
--      participantes = distinct persons (principal and, in a couple taller,
--      companero) of the inscripciones 'aprobado' placed in them (the
--      inscritos_activos rule of 20261208450000; a person in two talleres
--      counts in each, so the items are not summed); asistencia =
--      round(100 * presente / (presente + ausente)) over the taller_asistencias
--      of their sesiones not cancelada ('no_aplica' is not a mark), NULL
--      without marks. The top-level asistencia is the same over every listed
--      grupo («asistencia promedio» of 08). One item per taller with an
--      active grupo in scope, by nombre then id. A grupo whose edición has no
--      taller is left out.
--
-- Not done here (for the parent):
--   - Niños volunteer coverage with the Dream Team rule (L15): not built.
--     dream_team_cobertura_equipos() leaves out dream_team_asistencia_propias()
--     (the Niños and Estudiantes equipos) and is shared by
--     dream_team_cobertura_resumen, dream_team_cobertura_urgentes (the
--     Pendientes counter and dream_team_iglesia_resumen.turnos_sin_cubrir)
--     and dream_team_areas_resumen; dream_team_asistencia_esperados also
--     reads through dream_team_asistencia_equipos (minus the propias), so a
--     Niños equipo always has 0 expected servers there. Including them would
--     change existing Dream Team numbers as soon as a Niños turno has a
--     minimum.
--   - «Por aprobar» per taller (08): talleres_pendientes_resumen.por_taller,
--     under its own capability scope.
--
-- Blast radius: three new read-only functions and the body of
-- gdv_iglesia_salud (same signature, payload keys and privileges; one more
-- audience). No table, policy, row or other function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.talleres_por_taller_resumen();
--   DROP FUNCTION IF EXISTS public.uno_a_uno_segmentos_resumen();
--   re-run gdv_iglesia_salud (CREATE OR REPLACE, COMMENT, REVOKE, GRANT) from
--   20261208410000_copiloto_resumenes.sql, then
--   DROP FUNCTION IF EXISTS public.copiloto_es_direccion_gdv();

-- ── 0. the Dirección de Grupos de Vida (internal) ───────────────────

CREATE OR REPLACE FUNCTION public.copiloto_es_direccion_gdv()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT coalesce((SELECT e.id
                     FROM public.dream_team_equipos e
                    WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                    ORDER BY e.created_at, e.id
                    LIMIT 1) = ANY (public.copiloto_equipos_dirigidos()),
                  false);
$function$;

COMMENT ON FUNCTION public.copiloto_es_direccion_gdv() IS
  'T5 (copiloto): whether the caller directs the Grupos de Vida root equipo (the first active root with '
  'experiencia grupos_vida is in copiloto_equipos_dirigidos), the direccion_gdv rule of gdv_segmentos_resumen. '
  'Internal.';

REVOKE ALL ON FUNCTION public.copiloto_es_direccion_gdv() FROM PUBLIC, anon, authenticated;

-- ── 1. Grupos de Vida health, also for the Dirección de GdV ─────────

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
  -- Additive: the audiences of 20261208410000 first, so none of them changes.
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
  'T3/T5 (copiloto, S1/S2/S4): health of the running Grupos de Vida (admin/pastor and the Dirección de Grupos '
  'de Vida every group, director general gdv_dg_grupos_visibles; p_segmento narrows to one segmento): totales '
  'from the last complete week (sanos, requieren_atencion = sin reporte, en_riesgo = attendance < 50%) and '
  'por_semana (last p_semanas complete weeks, 1..12, default 8: porcentaje, presentes, grupos_con_reporte). '
  'Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_iglesia_salud(integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_iglesia_salud(integer, uuid) TO authenticated;

-- ── 2. 1 a 1 per segmento ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.uno_a_uno_segmentos_resumen()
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
  ELSIF public.copiloto_es_direccion_gdv() THEN
    v_alcance := 'direccion_gdv';
  ELSE
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH filas AS MATERIALIZED (
      -- The caller's filas of Grupos de Vida, as uno_a_uno_iglesia_resumen reads them.
      SELECT l.usuario_id, l.ubicaciones, coalesce(l.atrasado, false) AS atrasado
        FROM public.uno_a_uno_supervision_lideres() l
       WHERE EXISTS (SELECT 1 FROM unnest(l.contextos) AS c(contexto)
                      WHERE public.uno_a_uno_contexto_area(c.contexto) = 'gdv')
    ), en_segmento AS MATERIALIZED (
      -- One row per person and segmento (S6): atrasado in any of their filas there.
      SELECT f.usuario_id, bool_or(f.atrasado) AS atrasado, s.id AS segmento_id, s.nombre::text AS segmento
        FROM filas f
        CROSS JOIN LATERAL jsonb_array_elements(f.ubicaciones) AS u(lugar)
        JOIN public.segmentos s ON s.id::text = u.lugar ->> 'area_id'
       GROUP BY f.usuario_id, s.id, s.nombre
    ), por_segmento AS (
      SELECT x.segmento_id, x.segmento, count(*)::int AS lideres, (count(*) FILTER (WHERE x.atrasado))::int AS atrasados
        FROM en_segmento x
       GROUP BY x.segmento_id, x.segmento
    ), unicas AS (
      SELECT x.usuario_id, bool_or(x.atrasado) AS atrasado FROM en_segmento x GROUP BY x.usuario_id
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'totales', (
        SELECT jsonb_build_object('lideres', count(*)::int,
                                  'al_dia', (count(*) FILTER (WHERE NOT u.atrasado))::int,
                                  'atrasados', (count(*) FILTER (WHERE u.atrasado))::int)
          FROM unicas u),
      'segmentos', coalesce((
        SELECT jsonb_agg(jsonb_build_object('segmento_id', p.segmento_id, 'segmento', p.segmento,
                                            'lideres', p.lideres, 'al_dia', p.lideres - p.atrasados,
                                            'atrasados', p.atrasados)
                         ORDER BY p.atrasados DESC, p.segmento, p.segmento_id)
          FROM por_segmento p), '[]'::jsonb))
  );
END;
$function$;

COMMENT ON FUNCTION public.uno_a_uno_segmentos_resumen() IS
  'T5/S6 (copiloto, S3/S4): per segmento, the distinct leaders (usuario_id) of the Grupos de Vida filas of '
  'uno_a_uno_supervision_lideres for the caller (admin/pastor every leader, the Dirección de Grupos de Vida their '
  'own chain): lideres, al_dia and atrasados (past the expected days of any of their cargos without a realizado '
  '1 a 1), and those persons once in totales. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.uno_a_uno_segmentos_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.uno_a_uno_segmentos_resumen() TO authenticated;

-- ── 3. Talleres per taller ──────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.talleres_por_taller_resumen()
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
    WITH grupos AS MATERIALIZED (
      SELECT g.id, t.id AS taller_id, t.nombre::text AS taller
        FROM public.taller_grupos g
        JOIN public.talleres_crecimiento_cohortes c ON c.id = g.cohorte_id
        JOIN public.taller_ediciones e ON e.id = c.taller_id
        JOIN public.talleres t ON t.id = e.taller_id
       WHERE g.estado = 'activo'
         AND (v_alcance = 'iglesia' OR c.dream_team_equipo_id = ANY (v_equipos))
    ), participantes AS (
      -- S6: distinct persons per taller (principal and, in a couple taller, companero).
      SELECT gr.taller_id, count(DISTINCT p.persona_id)::int AS participantes
        FROM grupos gr
        JOIN public.taller_inscripciones i ON i.grupo_id = gr.id AND i.estado = 'aprobado'
        CROSS JOIN LATERAL unnest(ARRAY[i.persona_principal_id, i.companero_id]) AS p(persona_id)
       WHERE p.persona_id IS NOT NULL
       GROUP BY gr.taller_id
    ), marcas AS MATERIALIZED (
      SELECT gr.taller_id,
             (count(*) FILTER (WHERE a.estado = 'presente'))::int AS presentes,
             count(*)::int AS marcas
        FROM grupos gr
        JOIN public.taller_sesiones s ON s.grupo_id = gr.id AND s.estado <> 'cancelada'
        JOIN public.taller_asistencias a ON a.sesion_id = s.id AND a.estado IN ('presente', 'ausente')
       GROUP BY gr.taller_id
    ), por_taller AS (
      SELECT gr.taller_id, gr.taller, count(*)::int AS grupos
        FROM grupos gr
       GROUP BY gr.taller_id, gr.taller
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'asistencia', (
        SELECT CASE WHEN sum(m.marcas) > 0 THEN round(100.0 * sum(m.presentes) / sum(m.marcas))::int END
          FROM marcas m),
      'talleres', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'taller_id', p.taller_id,
                 'taller', p.taller,
                 'grupos', p.grupos,
                 'participantes', coalesce(pa.participantes, 0),
                 'asistencia', CASE WHEN m.marcas > 0 THEN round(100.0 * m.presentes / m.marcas)::int END)
               ORDER BY p.taller, p.taller_id)
          FROM por_taller p
          LEFT JOIN participantes pa ON pa.taller_id = p.taller_id
          LEFT JOIN marcas m ON m.taller_id = p.taller_id), '[]'::jsonb))
  );
END;
$function$;

COMMENT ON FUNCTION public.talleres_por_taller_resumen() IS
  'T5 (copiloto, S4): per taller with an active grupo in the caller''s scope (admin/pastor every taller, a Dream '
  'Team director the grupos whose cohorte is in their subtrees): grupos activos, participantes (distinct persons '
  'aprobado in them) and asistencia (presente over presente + ausente marks of their sesiones not cancelada), plus that '
  'asistencia over every listed grupo. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.talleres_por_taller_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talleres_por_taller_resumen() TO authenticated;
