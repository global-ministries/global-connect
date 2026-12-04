-- Niños: «En vivo», the live panel of a campus during a service
-- (odd/tasks/ninos-checkin-pco.md, T5c, S11, S9.1, S9.2, S7; artboard
-- design/ninos-checkin-pco/04-admin-en-vivo.html).
--
-- Why: coordination and dirección need one screen with every salón of the
-- campus during a service: how full each one is, who is on the way, whether
-- there are enough volunteers, and what happened (arrivals, pickups, forced
-- entries, moves, custody alerts). Every figure already exists; this only
-- reads it.
--
-- What: ninos_en_vivo(campus, turno, fecha) → jsonb, read-only.
--   Authority: whoever configures some Niños area of the campus
--   (ninos_puede_configurar_algun_area_campus: coordinación / dirección,
--   admin, pastor). Anfitriones, Líderes and anon are refused.
--   salones     the active salones of the campus in order, each with
--               adentro (open check-ins of the service), capacidad,
--               cupo_visitantes, abierto, esperados (today's pending
--               pre-checks of the turno inside its window, not checked in,
--               whose salón is this one: ninos_salon_esperado, exactly the
--               «Esperados» of the salón screen), voluntarios_llegaron
--               (roster volunteers whose salón that service is this one,
--               marked presente: the «Llegó» of ninos_salon_voluntarios) and
--               the volunteer rule (ninos_por_voluntario, min_voluntarios);
--               the screen derives the needed volunteers with the same
--               function as the salón screen (voluntariosNecesarios).
--   totales     adentro, salieron, esperados of the whole service.
--   llegadas / retiros  the last 8 entries / pickups (name, salón, time).
--   forzados    entries over the quota (forzado_por, S9.1) with who forced.
--   movimientos salón changes of the service (ninos_checkin_movimientos).
--   custodia    children inside with an active custody restriction: only
--               the child's name and salón; never the restricted person.
--   Children's data is the name and the salón only.
--
-- Errors: the message is a short code (42501 sin_autoridad; 22023 for the
-- rest) and the HINT a Spanish sentence the screen shows as is.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.ninos_en_vivo(uuid, uuid, date);

CREATE OR REPLACE FUNCTION public.ninos_en_vivo(p_campus_id uuid, p_turno_id uuid, p_fecha date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_ventana boolean;
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.ninos_puede_configurar_algun_area_campus(p_campus_id) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo coordinación o dirección de Niños de este campus ve el check-in en vivo.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dream_team_turnos t WHERE t.id = p_turno_id AND t.campus_id = p_campus_id) THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023',
      HINT = 'El horario no es de este campus.';
  END IF;
  IF p_fecha IS NULL THEN
    RAISE EXCEPTION 'fecha_invalida' USING ERRCODE = '22023',
      HINT = 'Indica la fecha del servicio.';
  END IF;

  -- Pre-checks count only today inside the window, as the salón's «Esperados».
  v_ventana := p_fecha = public.ninos_hoy() AND public.ninos_precheck_en_ventana(p_turno_id);

  RETURN (
    WITH visitas AS (
      SELECT c.id, c.nino_id, c.salon_id, c.entrada_at, c.salida_at, c.forzado_por, s.nombre AS salon,
             u.nombre, u.apellido
        FROM public.ninos_checkins c
        JOIN public.ninos_salones s ON s.id = c.salon_id
        JOIN public.usuarios u ON u.id = c.nino_id
       WHERE c.campus_id = p_campus_id AND c.turno_id = p_turno_id AND c.fecha = p_fecha
    ), esperados AS (
      SELECT public.ninos_salon_esperado(p.nino_id, p_campus_id, p_fecha) AS salon_id
        FROM public.ninos_prechecks p
       WHERE v_ventana AND p.turno_id = p_turno_id AND p.fecha = p_fecha AND p.estado = 'pendiente'
         AND NOT EXISTS (SELECT 1 FROM public.ninos_checkins c
                          WHERE c.nino_id = p.nino_id AND c.turno_id = p.turno_id AND c.fecha = p.fecha)
    ), voluntarios AS (
      SELECT CASE WHEN d.servicio_id IS NOT NULL THEN d.salon_id ELSE h.salon_id END AS salon_id
        FROM public.ninos_voluntarios_del_turno(p_turno_id, p_fecha) r
        LEFT JOIN public.ninos_voluntario_salon h ON h.servicio_id = r.servicio_id
        LEFT JOIN public.ninos_voluntario_salon_dia d
          ON d.servicio_id = r.servicio_id AND d.turno_id = p_turno_id AND d.fecha = p_fecha
        JOIN public.dream_team_asistencias a
          ON a.servicio_id = r.servicio_id AND a.turno_id = p_turno_id AND a.fecha = p_fecha AND a.estado = 'presente'
    )
    SELECT jsonb_build_object(
      'salones', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'id', s.id, 'nombre', s.nombre, 'area', s.area, 'capacidad', s.capacidad,
                 'cupo_visitantes', s.cupo_visitantes, 'abierto', s.abierto,
                 'ninos_por_voluntario', s.ninos_por_voluntario, 'min_voluntarios', s.min_voluntarios,
                 'adentro', (SELECT count(*) FROM visitas v WHERE v.salon_id = s.id AND v.salida_at IS NULL),
                 'esperados', (SELECT count(*) FROM esperados e WHERE e.salon_id = s.id),
                 'voluntarios_llegaron', (SELECT count(*) FROM voluntarios o WHERE o.salon_id = s.id))
               ORDER BY s.orden, s.nombre)
          FROM public.ninos_salones s
         WHERE s.campus_id = p_campus_id AND s.activo), '[]'::jsonb),
      'totales', jsonb_build_object(
        'adentro', (SELECT count(*) FROM visitas v WHERE v.salida_at IS NULL),
        'salieron', (SELECT count(*) FROM visitas v WHERE v.salida_at IS NOT NULL),
        'esperados', (SELECT count(*) FROM esperados)),
      'llegadas', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', l.nino_id, 'nombre', l.nombre, 'apellido', l.apellido,
                                            'salon', l.salon, 'hora', l.entrada_at) ORDER BY l.entrada_at DESC, l.id)
          FROM (SELECT * FROM visitas v ORDER BY v.entrada_at DESC, v.id LIMIT 8) l), '[]'::jsonb),
      'retiros', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', l.nino_id, 'nombre', l.nombre, 'apellido', l.apellido,
                                            'salon', l.salon, 'hora', l.salida_at) ORDER BY l.salida_at DESC, l.id)
          FROM (SELECT * FROM visitas v WHERE v.salida_at IS NOT NULL ORDER BY v.salida_at DESC, v.id LIMIT 8) l), '[]'::jsonb),
      'forzados', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', v.nino_id, 'nombre', v.nombre, 'apellido', v.apellido,
                                            'salon', v.salon, 'hora', v.entrada_at,
                                            'forzado_por', btrim(concat_ws(' ', f.nombre, f.apellido)))
                         ORDER BY v.entrada_at DESC, v.id)
          FROM visitas v JOIN public.usuarios f ON f.id = v.forzado_por), '[]'::jsonb),
      'movimientos', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', v.nino_id, 'nombre', v.nombre, 'apellido', v.apellido,
                                            'desde', so.nombre, 'hacia', sd.nombre, 'hora', m.movido_at)
                         ORDER BY m.movido_at DESC, m.id)
          FROM public.ninos_checkin_movimientos m
          JOIN visitas v ON v.id = m.checkin_id
          JOIN public.ninos_salones so ON so.id = m.salon_origen_id
          JOIN public.ninos_salones sd ON sd.id = m.salon_destino_id), '[]'::jsonb),
      'custodia', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', v.nino_id, 'nombre', v.nombre, 'apellido', v.apellido,
                                            'salon', v.salon) ORDER BY v.apellido, v.nombre, v.nino_id)
          FROM visitas v
         WHERE v.salida_at IS NULL
           AND EXISTS (SELECT 1 FROM public.ninos_custodia_restricciones r WHERE r.nino_id = v.nino_id AND r.activa)),
        '[]'::jsonb))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_en_vivo(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_en_vivo(uuid, uuid, date) TO authenticated;
