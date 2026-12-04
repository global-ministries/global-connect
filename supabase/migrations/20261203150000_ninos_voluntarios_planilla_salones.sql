-- Niños › Voluntarios: the hour of each mark and the children and volunteers
-- of each salón in the planilla (odd/tasks/ninos-checkin-pco.md, T5b2, S11,
-- S7; artboards design/ninos-checkin-pco/11 and 12).
--
-- Why: the redesigned planilla shows «Llegó 09:05» next to each mark and
-- «Faltan voluntarios · falta N» per salón, with the rule of the salón screen
-- (lib/platform/ninos/salon-voluntarios.ts: needed = max(min_voluntarios,
-- ceil(children inside / ninos_por_voluntario)); only who arrived counts).
-- ninos_voluntarios_planilla returned neither the hour nor the salones.
--
-- What: ninos_voluntarios_planilla(turno, fecha) keeps its signature,
-- authority, grants and every key it returned, and adds:
--   1. `marcado_at` to each volunteer (dream_team_asistencias.marcado_at;
--      NULL while unmarked).
--   2. A top-level `salones` array: each active salón of the turno's campus
--      in salón order with id, nombre, ninos_adentro (check-ins of that turno
--      and fecha not picked up yet: ninos_checkins.salida_at IS NULL, as the
--      salón list), ninos_por_voluntario, min_voluntarios and
--      voluntarios_llegaron: the roster volunteers (ninos_voluntarios_del_turno)
--      whose salón of that service is this one (the day row of
--      ninos_voluntario_salon_dia, else the habitual ninos_voluntario_salon,
--      as ninos_voluntarios_salones / ninos_salon_voluntarios) and who are
--      marked presente. Like the salón screen it counts every equipo, not only
--      the ones the caller may mark, so both screens give the same verdict.
--      Only counts leave the function: names stay limited to the markable
--      equipos, and the callers are the same as before.
--
-- Every other line of the body is the latest one (20261108110000).
--
-- Rollback: re-run the ninos_voluntarios_planilla body of
-- 20261108110000_ninos_horario_ventana.sql (same signature, no DROP needed).

CREATE OR REPLACE FUNCTION public.ninos_voluntarios_planilla(p_turno_id uuid, p_fecha date)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_turno public.dream_team_turnos%ROWTYPE;
  v_hoy date := public.ninos_hoy();
  v_equipos uuid[];
  v_areas uuid[];
  v_areas_json jsonb;
  v_voluntarios jsonb;
  v_fechas date[];
  v_salones jsonb;
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  SELECT t.* INTO v_turno FROM public.dream_team_turnos t
   WHERE t.id = p_turno_id AND t.activo
     AND (t.tipo = 'semanal' OR EXISTS (SELECT 1 FROM public.ninos_evento_horarios h WHERE h.turno_id = t.id));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023';
  END IF;
  IF NOT public.ninos_turno_ocurre_en(p_turno_id, p_fecha) THEN
    RAISE EXCEPTION 'fecha_invalida' USING ERRCODE = '22023';
  END IF;
  IF v_turno.tipo = 'fechas' THEN
    SELECT coalesce(array_agg(f.fecha ORDER BY f.fecha), ARRAY[]::date[]) INTO v_fechas
      FROM public.dream_team_turno_fechas f WHERE f.turno_id = p_turno_id;
  END IF;

  SELECT coalesce(array_agg(m.equipo_id), ARRAY[]::uuid[]), coalesce(array_agg(DISTINCT m.area_id), ARRAY[]::uuid[])
    INTO v_equipos, v_areas
    FROM public.ninos_voluntarios_marcables(v_turno.campus_id) m;
  IF cardinality(v_equipos) = 0 THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  PERFORM public.ninos_voluntarios_congelar(p_turno_id, p_fecha);

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.label) ORDER BY a.label), '[]'::jsonb)
    INTO v_areas_json
    FROM public.dream_team_equipos a
   WHERE a.id = ANY (v_areas);

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'servicio_id', r.servicio_id, 'nombre', u.nombre, 'apellido', u.apellido,
           'area_id', r.area_id, 'area', ea.label, 'equipo_id', r.equipo_id, 'equipo', e.label,
           'rol', ro.label, 'esperado', r.esperado, 'sin_turno', r.sin_turno, 'estado', a.estado,
           'marcado_at', a.marcado_at)
         ORDER BY ea.label, e.label, u.nombre, u.apellido), '[]'::jsonb)
    INTO v_voluntarios
    FROM public.ninos_voluntarios_del_turno(p_turno_id, p_fecha) r
    JOIN public.dream_team_servicios sv ON sv.id = r.servicio_id
    JOIN public.usuarios u ON u.id = sv.persona_id
    JOIN public.dream_team_equipos e ON e.id = r.equipo_id
    JOIN public.dream_team_equipos ea ON ea.id = r.area_id
    JOIN public.dream_team_roles ro ON ro.id = sv.rol_id
    LEFT JOIN public.dream_team_asistencias a
      ON a.servicio_id = r.servicio_id AND a.turno_id = p_turno_id AND a.fecha = p_fecha
   WHERE r.equipo_id = ANY (v_equipos);

  -- Per salón: children inside and volunteers who arrived (salón of the service = day row, else habitual).
  WITH llegaron AS (
    SELECT CASE WHEN d.servicio_id IS NOT NULL THEN d.salon_id ELSE h.salon_id END AS salon_id, count(*)::int AS n
      FROM public.ninos_voluntarios_del_turno(p_turno_id, p_fecha) r
      JOIN public.dream_team_asistencias a
        ON a.servicio_id = r.servicio_id AND a.turno_id = p_turno_id AND a.fecha = p_fecha AND a.estado = 'presente'
      LEFT JOIN public.ninos_voluntario_salon h ON h.servicio_id = r.servicio_id
      LEFT JOIN public.ninos_voluntario_salon_dia d
        ON d.servicio_id = r.servicio_id AND d.turno_id = p_turno_id AND d.fecha = p_fecha
     GROUP BY 1
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'nombre', s.nombre,
           'ninos_adentro', (SELECT count(*)::int FROM public.ninos_checkins c
                              WHERE c.salon_id = s.id AND c.turno_id = p_turno_id AND c.fecha = p_fecha
                                AND c.salida_at IS NULL),
           'ninos_por_voluntario', s.ninos_por_voluntario, 'min_voluntarios', s.min_voluntarios,
           'voluntarios_llegaron', coalesce(l.n, 0))
         ORDER BY s.orden, s.nombre), '[]'::jsonb)
    INTO v_salones
    FROM public.ninos_salones s
    LEFT JOIN llegaron l ON l.salon_id = s.id
   WHERE s.campus_id = v_turno.campus_id AND s.activo;

  RETURN jsonb_build_object(
    'turno_id', v_turno.id, 'turno', v_turno.nombre, 'dia_semana', v_turno.dia_semana,
    'tipo', v_turno.tipo, 'fechas', to_jsonb(v_fechas),
    'fecha', p_fecha, 'hoy', v_hoy, 'editable', p_fecha BETWEEN v_hoy - 14 AND v_hoy,
    'areas', v_areas_json, 'voluntarios', v_voluntarios, 'salones', v_salones);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_voluntarios_planilla(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_voluntarios_planilla(uuid, date) TO authenticated;
