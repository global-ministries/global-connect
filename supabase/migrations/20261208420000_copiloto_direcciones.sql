-- Copilotos de los directores (odd/tasks/copiloto.md, T5 data part, S4-S5):
-- the pieces the approved artboards 06-11 mark «Falta construir» / «Por
-- confirmar», as four read-only RPCs of counts only. Never a person's name or
-- id (S3); equipo, segmento and edición ids and labels are not personal.
--
-- Same conventions as 20261208410000_copiloto_resumenes.sql: session-bound
-- (the caller is ninos_usuario_actual()), LANGUAGE plpgsql, STABLE, definer
-- rights, search_path '', EXECUTE for authenticated only. Each checks its
-- audience first and says in "alcance" which scope it answered in:
--   'iglesia'        admin or pastor (es_admin_o_pastor).
--   'dream_team'     a Dream Team director: copiloto_equipos_dirigidos() is
--                    not empty (an active dream_team.direct,
--                    dream_team.director.coordinate or dream_team.org.manage
--                    grant): the Dirección de Experiencia, DPS, Niños,
--                    Estudiantes… each with their own grants (S4).
--   'direccion_gdv'  Grupos de Vida only: the Dirección de Grupos de Vida
--                    (line 1). Rule: the Grupos de Vida root equipo (parent
--                    NULL, experiencia 'grupos_vida', active, the first by
--                    created_at: the node dream_team_gdv_visibilidad reads) is
--                    in copiloto_equipos_dirigidos(), i.e. a director grant on
--                    that root (or a global one). dream_team_gdv_visibilidad
--                    already gives such a caller every group ('todo'), so this
--                    widens nothing.
--   'director_general'  Grupos de Vida only: role director-general, the
--                    groups of gdv_dg_grupos_visibles (D8c).
--   Anybody else, or no session: sin_autoridad (42501). The higher audience
--   wins, in the order listed.
--
-- What:
--   0. copiloto_equipos_pendientes() → uuid[] (internal: no EXECUTE for
--      PUBLIC, anon or authenticated). The active equipos of the
--      dream_team_pendientes_filas scope (Mi equipo: the subtrees of the
--      caller's active org.manage, director.coordinate, direct, coordinate or
--      metrics.read grants, scope NULL = every equipo, plus
--      dream_team_equipos_registrables()), as dream_team_iglesia_resumen
--      counts servidores_activos. '{}' for nobody. Shared by (1) and (2).
--
--   1. dream_team_areas_resumen()
--      Audience iglesia or dream_team. The desglose por área / por equipo
--      (06, 07, 08, 10, 11) of dream_team_pendientes_resumen and
--      dream_team_cobertura_resumen, never wider than they are.
--      {"alcance",
--       "equipos": [{"equipo_id", "padre_id", "equipo", "nivel",
--                    "servidores_activos", "personas", "personas_en_orden",
--                    "porcentaje_en_orden", "sin_cuenta", "por_activar",
--                    "por_activar_sin_proximo_paso", "turnos_sin_cubrir",
--                    "puestos", "puestos_cubiertos", "porcentaje_cobertura"}]}
--      One item per equipo of (0), depth first by label: padre_id = its
--      parent when that is in the list too (else NULL: a top of the caller's
--      scope, nivel 0), nivel = depth below that top. Each item counts its
--      whole subtree within the list (the screen picks a level: 06 the
--      children of Experiencia, 10 the equipos of Niños):
--        personas            distinct people with a servicio not retirado.
--        servidores_activos  distinct people with a servicio 'activo'.
--        personas_en_orden   of personas, those without any person-level
--                            alert of dream_team_pendientes_filas() (the
--                            same rows dream_team_pendientes_resumen counts;
--                            a person is en orden or not everywhere).
--        porcentaje_en_orden round(100 * en orden / personas), NULL without
--                            people.
--        sin_cuenta          of personas, its 'sin_cuenta' rows.
--        por_activar         distinct people with a servicio postulado or
--                            en_orientacion there.
--        por_activar_sin_proximo_paso  of those, people without Próximo
--                            Paso (proximo_paso_hecho: mark or certificate):
--                            «Voluntarios sin la marca» per área.
--      Coverage, over hoy .. hoy + 6 as dream_team_cobertura_resumen, and
--      only for equipos of dream_team_cobertura_equipos() (the same scope
--      without the Niños / Estudiantes equipos, which have their own coverage
--      screens): NULL in all four when the subtree holds none of them.
--        turnos_sin_cubrir   rows of dream_team_cobertura_sin_cubrir (the
--                            urgentes_turnos rule) in the subtree.
--        puestos             sum of min_servidores over the occurrences of
--                            the subtree's turnos with a minimum (the
--                            occurrences dream_team_cobertura_sin_cubrir
--                            checks).
--        puestos_cubiertos   puestos minus the faltan of turnos_sin_cubrir.
--        porcentaje_cobertura round(100 * cubiertos / puestos), NULL without
--                            puestos.
--
--   2. proximo_paso_resumen()
--      Audience iglesia or dream_team. Próximo Paso for DPS / Experiencia
--      (06, 07; L9) and the «Marcar Próximo Paso» count of any director (10).
--      {"alcance", "ediciones": [{"edicion_id", "fecha_inicio", "inscritos"}],
--       "terminados_30_dias", "voluntarios_sin_marca"}
--        ediciones            the open ediciones of proximo_paso_ediciones_
--                             abiertas() (the public listing rule), by
--                             fecha_inicio; inscritos = the ocupados of
--                             talleres_cupo_edicion_calculo (pendiente +
--                             aprobado).
--        terminados_30_dias   distinct people with a certificate, not
--                             revoked, of the taller proximo-paso whose
--                             fecha_completitud (church zone) falls in
--                             talleres_hoy() - 29 .. talleres_hoy().
--        Both NULL unless iglesia or proximo_paso_nodo() is in
--        copiloto_equipos_dirigidos() (the director of DPS or Experiencia,
--        or a grant on the node itself): the taller is theirs.
--        voluntarios_sin_marca distinct people with a servicio postulado or
--                             en_orientacion in an equipo of (0) without
--                             Próximo Paso (proximo_paso_hecho).
--      Not built: «Quiero servir sin Próximo Paso». interes_servir_registrar
--      refuses a person without Próximo Paso (falta_proximo_paso), so no
--      request reaches that state.
--
--   3. ninos_programas_serie(p_semanas integer DEFAULT 8)
--      Audience and scope of ninos_iglesia_serie (iglesia every salón;
--      dream_team the salones whose equipo is in copiloto_equipos_dirigidos).
--      {"alcance",
--       "domingos": [{"fecha", "primera_vez",
--                     "por_programa": [{"programa", "ninos", "checkins",
--                                       "primera_vez"}]}]}
--      The Sundays of ninos_iglesia_serie (last p_semanas up to ninos_hoy(),
--      1..12, NULL = 8, most recent first, every one listed). por_programa
--      has 'waumba' then 'upstreet' (ninos_salones.area), always both:
--      ninos = distinct children, checkins = rows, in that program's salones
--      that Sunday. primera_vez = children whose first check-in ever (any
--      salón, by fecha then entrada_at: the «nuevos» rule of
--      ninos_reporte_asistencia) is that Sunday in a salón of the scope,
--      counted in the program of that salón; the day's primera_vez is their
--      total. The totals per Sunday stay in ninos_iglesia_serie.
--
--   4. gdv_segmentos_resumen(p_semanas integer DEFAULT 4)
--      Audience iglesia, direccion_gdv (every group) or director_general
--      (gdv_dg_grupos_visibles). Asistencia por segmento (09; also the DG's
--      04). {"alcance", "segmentos": [{"segmento_id", "segmento", "grupos",
--      "porcentaje"}]}
--      Groups and weeks as gdv_iglesia_salud: running groups (activo, not
--      eliminado, season overlapping the last complete week); the last
--      p_semanas complete weeks (1..12, NULL = 4, the design's «Últimas 4
--      semanas»). One item per segmento with a group in scope: grupos =
--      those groups; porcentaje = round(100 * presente marks / marks) of
--      their events in those weeks not marked no_hubo_reunion, NULL without
--      marks. Order: porcentaje desc (NULL last), segmento, segmento_id.
--
-- Not done here (for the parent): gdv_iglesia_salud and the 1 a 1 per
-- segmento (09) do not admit the direccion_gdv audience; Niños coverage
-- (10, 11) is not the Dream Team coverage rule (Niños equipos are outside
-- dream_team_cobertura_equipos).
--
-- Blast radius: five new read-only functions. No table, policy, row or
-- existing function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.gdv_segmentos_resumen(integer);
--   DROP FUNCTION IF EXISTS public.ninos_programas_serie(integer);
--   DROP FUNCTION IF EXISTS public.proximo_paso_resumen();
--   DROP FUNCTION IF EXISTS public.dream_team_areas_resumen();
--   DROP FUNCTION IF EXISTS public.copiloto_equipos_pendientes();

-- ── 0. the Mi equipo scope (internal) ───────────────────────────────

CREATE OR REPLACE FUNCTION public.copiloto_equipos_pendientes()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT coalesce(array_agg(e.id), '{}'::uuid[])
    FROM public.dream_team_equipos e
   WHERE auth.uid() IS NOT NULL
     AND e.activo
     AND ((SELECT public.auth_dream_team_alcance_global(
                    ARRAY['dream_team.org.manage', 'dream_team.director.coordinate', 'dream_team.direct',
                          'dream_team.coordinate', 'dream_team.metrics.read']))
          OR e.id = ANY ((SELECT public.auth_dream_team_alcance_equipos(
                                   ARRAY['dream_team.org.manage', 'dream_team.director.coordinate',
                                         'dream_team.direct', 'dream_team.coordinate',
                                         'dream_team.metrics.read']))::uuid[])
          OR e.id IN (SELECT r.equipo_id FROM public.dream_team_equipos_registrables() r));
$function$;

COMMENT ON FUNCTION public.copiloto_equipos_pendientes() IS
  'T5 (copiloto): the active equipos of the dream_team_pendientes_filas scope (grant subtrees of org.manage, '
  'director.coordinate, direct, coordinate, metrics.read, plus dream_team_equipos_registrables). ''{}'' for '
  'nobody. Internal.';

REVOKE ALL ON FUNCTION public.copiloto_equipos_pendientes() FROM PUBLIC, anon, authenticated;

-- ── 1. Dream Team por área ──────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.dream_team_areas_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
  v_equipos uuid[];
  v_cobertura uuid[];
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

  v_equipos := public.copiloto_equipos_pendientes();
  SELECT coalesce(array_agg(c.equipo_id), '{}'::uuid[]) INTO v_cobertura
    FROM public.dream_team_cobertura_equipos() c;

  RETURN (
    WITH RECURSIVE
    eq AS MATERIALIZED (
      SELECT e.id, e.label::text AS label,
             CASE WHEN e.parent_equipo_id = ANY (v_equipos) THEN e.parent_equipo_id END AS padre
        FROM public.dream_team_equipos e
       WHERE e.id = ANY (v_equipos)
    ),
    -- Depth and label path below each top of the scope.
    arbol AS (
      SELECT q.id, 0 AS nivel, ARRAY[q.label] AS ruta FROM eq q WHERE q.padre IS NULL
      UNION ALL
      SELECT h.id, a.nivel + 1, a.ruta || h.label
        FROM eq h
        JOIN arbol a ON h.padre = a.id
       WHERE a.nivel < 16
    ),
    -- (raiz, id): every equipo of the scope under each one, itself included.
    bajo AS (
      SELECT q.id AS raiz, q.id, 0 AS profundidad FROM eq q
      UNION ALL
      SELECT b.raiz, h.id, b.profundidad + 1
        FROM eq h
        JOIN bajo b ON h.padre = b.id
       WHERE b.profundidad < 16
    ),
    servicios AS MATERIALIZED (
      SELECT s.persona_id, s.equipo_id, s.estado::text AS estado
        FROM public.dream_team_servicios s
       WHERE s.equipo_id = ANY (v_equipos)
         AND s.estado <> 'retirado'
    ),
    -- The person-level alerts dream_team_pendientes_resumen counts.
    alertas AS MATERIALIZED (
      SELECT f.tipo, f.persona_id
        FROM public.dream_team_pendientes_filas() f
       WHERE f.tipo IN ('sin_cedula', 'fecha_nacimiento', 'sin_telefono', 'genero_estado_civil', 'sin_cuenta',
                        'invitacion_vencida', 'por_activar', 'sin_turno')
    ),
    sin_proximo_paso AS MATERIALIZED (
      SELECT x.persona_id
        FROM (SELECT DISTINCT s.persona_id FROM servicios s WHERE s.estado IN ('postulado', 'en_orientacion')) x
       WHERE NOT public.proximo_paso_hecho(x.persona_id)
    ),
    miembros AS (
      SELECT b.raiz, s.persona_id, s.estado,
             s.persona_id IN (SELECT a.persona_id FROM alertas a) AS con_pendientes,
             s.persona_id IN (SELECT a.persona_id FROM alertas a WHERE a.tipo = 'sin_cuenta') AS sin_cuenta,
             s.persona_id IN (SELECT p.persona_id FROM sin_proximo_paso p) AS sin_pp
        FROM bajo b
        JOIN servicios s ON s.equipo_id = b.id
    ),
    conteos AS (
      SELECT m.raiz,
             count(DISTINCT m.persona_id)::int AS personas,
             (count(DISTINCT m.persona_id) FILTER (WHERE m.estado = 'activo'))::int AS activos,
             (count(DISTINCT m.persona_id) FILTER (WHERE NOT m.con_pendientes))::int AS en_orden,
             (count(DISTINCT m.persona_id) FILTER (WHERE m.sin_cuenta))::int AS sin_cuenta,
             (count(DISTINCT m.persona_id) FILTER (WHERE m.estado IN ('postulado', 'en_orientacion')))::int
               AS por_activar,
             (count(DISTINCT m.persona_id) FILTER (WHERE m.estado IN ('postulado', 'en_orientacion') AND m.sin_pp))::int
               AS por_activar_sin_pp
        FROM miembros m
       GROUP BY m.raiz
    ),
    -- The occurrences dream_team_cobertura_sin_cubrir checks (hoy .. hoy + 6).
    ocurrencias AS (
      SELECT et.equipo_id, et.min_servidores AS minimo
        FROM public.dream_team_equipo_turnos et
        JOIN public.dream_team_turnos t ON t.id = et.turno_id AND t.activo
        CROSS JOIN LATERAL (SELECT public.ninos_hoy() + g AS fecha FROM generate_series(0, 6) AS g) d
       WHERE et.equipo_id = ANY (v_cobertura)
         AND et.min_servidores > 0
         AND public.dream_team_turno_activo_en(t.id, d.fecha)
    ),
    sin_cubrir AS MATERIALIZED (
      SELECT s.equipo_id, s.faltan FROM public.dream_team_cobertura_sin_cubrir(v_cobertura) s
    ),
    puestos AS (
      SELECT b.raiz, sum(o.minimo)::int AS puestos
        FROM bajo b JOIN ocurrencias o ON o.equipo_id = b.id
       GROUP BY b.raiz
    ),
    faltas AS (
      SELECT b.raiz, count(*)::int AS turnos, sum(s.faltan)::int AS faltan
        FROM bajo b JOIN sin_cubrir s ON s.equipo_id = b.id
       GROUP BY b.raiz
    ),
    cubre AS (
      SELECT DISTINCT b.raiz FROM bajo b WHERE b.id = ANY (v_cobertura)
    ),
    filas AS (
      SELECT a.id, a.nivel, a.ruta, q.padre, q.label,
             coalesce(c.personas, 0) AS personas, coalesce(c.activos, 0) AS activos,
             coalesce(c.en_orden, 0) AS en_orden, coalesce(c.sin_cuenta, 0) AS sin_cuenta,
             coalesce(c.por_activar, 0) AS por_activar, coalesce(c.por_activar_sin_pp, 0) AS por_activar_sin_pp,
             cu.raiz IS NOT NULL AS cubre,
             coalesce(p.puestos, 0) AS puestos, coalesce(f.turnos, 0) AS turnos, coalesce(f.faltan, 0) AS faltan
        FROM arbol a
        JOIN eq q ON q.id = a.id
        LEFT JOIN conteos c ON c.raiz = a.id
        LEFT JOIN cubre cu ON cu.raiz = a.id
        LEFT JOIN puestos p ON p.raiz = a.id
        LEFT JOIN faltas f ON f.raiz = a.id
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'equipos', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'equipo_id', f.id,
                 'padre_id', f.padre,
                 'equipo', f.label,
                 'nivel', f.nivel,
                 'servidores_activos', f.activos,
                 'personas', f.personas,
                 'personas_en_orden', f.en_orden,
                 'porcentaje_en_orden', CASE WHEN f.personas > 0 THEN round(100.0 * f.en_orden / f.personas)::int END,
                 'sin_cuenta', f.sin_cuenta,
                 'por_activar', f.por_activar,
                 'por_activar_sin_proximo_paso', f.por_activar_sin_pp,
                 'turnos_sin_cubrir', CASE WHEN f.cubre THEN f.turnos END,
                 'puestos', CASE WHEN f.cubre THEN f.puestos END,
                 'puestos_cubiertos', CASE WHEN f.cubre THEN f.puestos - f.faltan END,
                 'porcentaje_cobertura', CASE WHEN f.cubre AND f.puestos > 0
                                              THEN round(100.0 * (f.puestos - f.faltan) / f.puestos)::int END)
               ORDER BY f.ruta, f.id)
          FROM filas f), '[]'::jsonb))
  );
END;
$function$;

COMMENT ON FUNCTION public.dream_team_areas_resumen() IS
  'T5 (copiloto, S4): per equipo of the caller''s Mi equipo scope (admin/pastor the whole church, a Dream Team '
  'director their subtrees), counting its subtree: servidores activos, personas, en orden (no alert of '
  'dream_team_pendientes_filas), sin cuenta, por activar (and without Próximo Paso), and the coverage of '
  'hoy .. hoy + 6 (turnos sin cubrir, puestos, cubiertos; NULL outside dream_team_cobertura_equipos). Counts only.';

REVOKE ALL ON FUNCTION public.dream_team_areas_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dream_team_areas_resumen() TO authenticated;

-- ── 2. Próximo Paso ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.proximo_paso_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
  v_taller boolean;
  v_equipos uuid[];
  v_hoy date := public.talleres_hoy();
  v_zona text := coalesce(nullif(current_setting('app.zona_horaria', true), ''), 'America/Caracas');
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
    v_taller := true;
  ELSE
    v_equipos := public.copiloto_equipos_dirigidos();
    IF cardinality(v_equipos) = 0 THEN
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
    END IF;
    v_alcance := 'dream_team';
    v_taller := coalesce(public.proximo_paso_nodo() = ANY (v_equipos), false);
  END IF;

  v_equipos := public.copiloto_equipos_pendientes();

  RETURN jsonb_build_object(
    'alcance', v_alcance,
    'ediciones', CASE WHEN v_taller THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('edicion_id', a.edicion_id, 'fecha_inicio', a.fecha_inicio,
                                          'inscritos', c.ocupados)
                       ORDER BY a.fecha_inicio, a.edicion_id)
        FROM public.proximo_paso_ediciones_abiertas() a
        CROSS JOIN LATERAL public.talleres_cupo_edicion_calculo(a.edicion_id) c), '[]'::jsonb) END,
    'terminados_30_dias', CASE WHEN v_taller THEN (
      SELECT count(DISTINCT ce.persona_id)::int
        FROM public.taller_certificados ce
        JOIN public.taller_ediciones e ON e.id = ce.taller_id
        JOIN public.talleres t ON t.id = e.taller_id
       WHERE t.slug = 'proximo-paso'
         AND ce.revocado_at IS NULL
         AND (ce.fecha_completitud AT TIME ZONE v_zona)::date BETWEEN v_hoy - 29 AND v_hoy) END,
    'voluntarios_sin_marca', (
      SELECT count(*)::int
        FROM (SELECT DISTINCT s.persona_id
                FROM public.dream_team_servicios s
               WHERE s.equipo_id = ANY (v_equipos)
                 AND s.estado IN ('postulado', 'en_orientacion')) x
       WHERE NOT public.proximo_paso_hecho(x.persona_id)));
END;
$function$;

COMMENT ON FUNCTION public.proximo_paso_resumen() IS
  'T5 (copiloto, S4): Próximo Paso for admin/pastor or a Dream Team director: open ediciones with inscritos '
  'and people who finished it in the last 30 days (only iglesia or a director whose subtree holds the '
  'Próximo Paso node; else NULL), and voluntarios por activar without Próximo Paso in the caller''s Mi equipo '
  'scope. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.proximo_paso_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proximo_paso_resumen() TO authenticated;

-- ── 3. Niños per Sunday and program ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_programas_serie(p_semanas integer DEFAULT 8)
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
    ), salones AS MATERIALIZED (
      SELECT s.id, s.area
        FROM public.ninos_salones s
       WHERE v_alcance = 'iglesia' OR s.equipo_id = ANY (v_equipos)
    ), checkins AS MATERIALIZED (
      SELECT c.fecha, c.nino_id, sa.area
        FROM public.ninos_checkins c
        JOIN salones sa ON sa.id = c.salon_id
       WHERE c.fecha IN (SELECT d.fecha FROM domingos d)
    ), primera AS (
      -- First check-in ever, any salón (ninos_reporte_asistencia's «nuevos»).
      SELECT DISTINCT ON (c.nino_id) c.nino_id, c.fecha, c.salon_id
        FROM public.ninos_checkins c
       WHERE c.nino_id IN (SELECT x.nino_id FROM checkins x)
       ORDER BY c.nino_id, c.fecha, c.entrada_at, c.id
    ), nuevos AS MATERIALIZED (
      SELECT p.fecha, sa.area, p.nino_id
        FROM primera p
        JOIN salones sa ON sa.id = p.salon_id
       WHERE p.fecha IN (SELECT d.fecha FROM domingos d)
    ), programas AS (
      SELECT v.programa, v.orden FROM (VALUES ('waumba'::text, 1), ('upstreet', 2)) AS v(programa, orden)
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'domingos', (
        SELECT jsonb_agg(jsonb_build_object(
                 'fecha', d.fecha,
                 'primera_vez', (SELECT count(*) FROM nuevos n WHERE n.fecha = d.fecha)::int,
                 'por_programa', (
                   SELECT jsonb_agg(jsonb_build_object(
                            'programa', pr.programa,
                            'ninos', (SELECT count(DISTINCT x.nino_id) FROM checkins x
                                       WHERE x.fecha = d.fecha AND x.area = pr.programa)::int,
                            'checkins', (SELECT count(*) FROM checkins x
                                          WHERE x.fecha = d.fecha AND x.area = pr.programa)::int,
                            'primera_vez', (SELECT count(*) FROM nuevos n
                                             WHERE n.fecha = d.fecha AND n.area = pr.programa)::int)
                          ORDER BY pr.orden)
                     FROM programas pr)) ORDER BY d.k)
          FROM domingos d))
  );
END;
$function$;

COMMENT ON FUNCTION public.ninos_programas_serie(integer) IS
  'T5 (copiloto, S4): Niños per Sunday (the Sundays of ninos_iglesia_serie) and program (waumba, upstreet): '
  'distinct children, check-ins and primera vez (first check-in ever that Sunday, in a salón of the scope), '
  'for admin/pastor (every salón) or a Dream Team director (their subtrees). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.ninos_programas_serie(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_programas_serie(integer) TO authenticated;

-- ── 4. Grupos de Vida por segmento ──────────────────────────────────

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
    ), rango AS (
      -- From the Monday of the oldest of the p_semanas complete weeks to the Sunday of the last one.
      SELECT p.hoy - (extract(isodow FROM p.hoy)::int - 1) - 7 * p.n AS desde,
             p.hoy - extract(isodow FROM p.hoy)::int AS hasta
        FROM params p
    ), marcas AS (
      SELECT gr.segmento_id,
             (count(*) FILTER (WHERE a.presente))::int AS presentes,
             count(*)::int AS marcas
        FROM grupos gr
        JOIN public.eventos_grupo e ON e.grupo_id = gr.id AND e.no_hubo_reunion IS NOT TRUE
        JOIN public.asistencia a ON a.evento_grupo_id = e.id
       WHERE e.fecha BETWEEN (SELECT r.desde FROM rango r) AND (SELECT r.hasta FROM rango r)
       GROUP BY gr.segmento_id
    ), por_segmento AS (
      SELECT gr.segmento_id, s.nombre, count(*)::int AS grupos,
             CASE WHEN m.marcas > 0 THEN round(100.0 * m.presentes / m.marcas)::int END AS porcentaje
        FROM grupos gr
        JOIN public.segmentos s ON s.id = gr.segmento_id
        LEFT JOIN marcas m ON m.segmento_id = gr.segmento_id
       GROUP BY gr.segmento_id, s.nombre, m.presentes, m.marcas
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
  'T5 (copiloto, S4): attendance per segmento of the running Grupos de Vida over the last p_semanas complete '
  'weeks (1..12, default 4): grupos and porcentaje (presente marks / marks, no «no hubo reunión»), for '
  'admin/pastor and the Dirección de Grupos de Vida (every group) or a director general '
  '(gdv_dg_grupos_visibles). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_segmentos_resumen(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_segmentos_resumen(integer) TO authenticated;
