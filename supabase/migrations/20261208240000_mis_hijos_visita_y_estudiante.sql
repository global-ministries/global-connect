-- Mis hijos: the active visit with the pickup code, the teen's group and the
-- «Tu hijo está en este salón» signal (odd/tasks/mis-hijos-unificado.md, T4,
-- S4, S5, S7).
--
-- Why:
--   S5 the pickup code shows on the parent's phone only for the padre / tutor
--      of that child, only during the active visit, and never for whoever an
--      active custody restriction names. The code was only sent by email; no
--      RPC gave it to the parent (L2).
--   S4 the parent sees their teen's group, schedule and attendance history,
--      without the leader's notes or the 1 a 1.
--   S7 a volunteer who is also a parent sees «Tu hijo está en este salón» on
--      their own child in the salón; the salón list carries no such signal (L7).
--
-- What (definer functions, empty search path, fully qualified names):
--   1. mis_hijos_de(p_persona uuid) → setof uuid, internal (no API role runs
--      it): the children of p_persona by the relation rule of
--      mis_hijos_resumen (20261208220000) — the child is usuario1 with
--      p_persona as padre or tutor, or usuario2 with p_persona's relation
--      'hijo' — minus every child an active custody restriction matching
--      p_persona covers (ninos_custodia_restringe, 20261208160000). Other
--      relation types (abuelo, tío, …) give nothing.
--   2. mis_hijos_visita_activa() → table (nino_id, nombre, salon, entrada_at,
--      estado, codigo): for each child of (1) with a check-in of today
--      (ninos_hoy(), the Caracas date the desk sends to ninos_checkin) that
--      has not left (salida_at IS NULL): the child's first name, the salón it
--      is in now, when it entered, estado 'en_salon' and the pickup code.
--      Ended visits and other days give nothing. No allergies, ficha or
--      custody data.
--   3. mis_hijos_estudiante(p_hijo uuid) → jsonb, only for a child of (1):
--        {grupos: [{id, nombre, subarea,
--                   horario: [{nombre, dia_semana, hora}],
--                   lideres: [{nombre, apellido}],
--                   asistencia: [{fecha, estado}]}]}
--      grupos = the child's active memberships in active groups, by name.
--      horario: The Living Room groups have their own day and hour (nombre
--      NULL); Transit / Inside Out meet in the weekly Dream Team turnos of the
--      ámbito on the group's campus (dream_team_turnos_del_equipo, as
--      estudiantes_sesion_validar uses them). lideres: the current periods
--      (hasta IS NULL) of active servicios, names only. asistencia: the
--      child's own marks (presente | ausente) of the last 12 meetings of that
--      group where they were marked, newest first. No other member, no phone,
--      no ficha, no leader notes, no 1 a 1.
--      Errors: sin_autoridad (42501) when p_hijo is not a child of (1).
--   4. ninos_mis_hijos_en_salon(p_salon uuid, p_fecha date DEFAULT NULL) →
--      table (nino_id): the children of (1) inside that salón on that date
--      (default ninos_hoy()) who have not left. Nothing about other children.
--   (2)-(4) raise sin_autoridad (42501) without a person or for a minor
--   (ninos_es_mayor_de_edad, as mis_hijos_resumen). EXECUTE on (2)-(4):
--   authenticated only (not PUBLIC, not anon).
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.ninos_mis_hijos_en_salon(uuid, date);
--   DROP FUNCTION IF EXISTS public.mis_hijos_estudiante(uuid);
--   DROP FUNCTION IF EXISTS public.mis_hijos_visita_activa();
--   DROP FUNCTION IF EXISTS public.mis_hijos_de(uuid);

-- ── 1. the caller's children, custody-filtered (internal) ────────────

CREATE OR REPLACE FUNCTION public.mis_hijos_de(p_persona uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT h.id
    FROM (SELECT r.usuario1_id AS id FROM public.relaciones_usuarios r
           WHERE r.usuario2_id = p_persona AND r.tipo_relacion IN ('padre', 'tutor')
          UNION
          SELECT r.usuario2_id FROM public.relaciones_usuarios r
           WHERE r.usuario1_id = p_persona AND r.tipo_relacion = 'hijo') h
   WHERE NOT public.ninos_custodia_restringe(h.id, p_persona);
$$;
REVOKE ALL ON FUNCTION public.mis_hijos_de(uuid) FROM PUBLIC, anon, authenticated;

-- ── 2. the active visit and its pickup code (S5) ─────────────────────

CREATE OR REPLACE FUNCTION public.mis_hijos_visita_activa()
RETURNS TABLE (nino_id uuid, nombre text, salon text, entrada_at timestamptz, estado text, codigo text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT c.nino_id, u.nombre::text, s.nombre::text, c.entrada_at, 'en_salon'::text, c.codigo::text
    FROM public.ninos_checkins c
    JOIN public.usuarios u ON u.id = c.nino_id
    JOIN public.ninos_salones s ON s.id = c.salon_id
   WHERE c.nino_id IN (SELECT public.mis_hijos_de(v_yo))
     AND c.fecha = public.ninos_hoy()
     AND c.salida_at IS NULL
   ORDER BY c.entrada_at, u.nombre, c.nino_id;
END;
$$;
REVOKE ALL ON FUNCTION public.mis_hijos_visita_activa() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_hijos_visita_activa() TO authenticated;

-- ── 3. the teen's group, schedule and attendance (S4) ────────────────

CREATE OR REPLACE FUNCTION public.mis_hijos_estudiante(p_hijo uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_hijo IS NULL OR NOT EXISTS (SELECT 1 FROM public.mis_hijos_de(v_yo) h WHERE h = p_hijo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object('grupos', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', g.id,
             'nombre', g.nombre,
             'subarea', s.label,
             'horario', CASE
               WHEN g.dia_semana IS NOT NULL THEN
                 jsonb_build_array(jsonb_build_object('nombre', NULL, 'dia_semana', g.dia_semana, 'hora', g.hora))
               ELSE (
                 SELECT coalesce(jsonb_agg(jsonb_build_object('nombre', t.nombre, 'dia_semana', t.dia_semana, 'hora', t.hora)
                                           ORDER BY t.dia_semana, t.hora, t.nombre), '[]'::jsonb)
                   FROM public.dream_team_turnos t
                  WHERE t.id IN (SELECT public.dream_team_turnos_del_equipo(g.ambito_id, g.campus_id))
                    AND t.tipo = 'semanal')
             END,
             'lideres', (
               SELECT coalesce(jsonb_agg(jsonb_build_object('nombre', u.nombre, 'apellido', u.apellido)
                                         ORDER BY u.apellido, u.nombre, u.id), '[]'::jsonb)
                 FROM public.estudiantes_grupo_lideres gl
                 JOIN public.dream_team_servicios sv ON sv.id = gl.servicio_id
                 JOIN public.usuarios u ON u.id = sv.persona_id
                WHERE gl.grupo_id = g.id AND gl.hasta IS NULL AND sv.estado = 'activo'),
             'asistencia', (
               SELECT coalesce(jsonb_agg(jsonb_build_object('fecha', x.fecha, 'estado', x.estado)
                                         ORDER BY x.fecha DESC, x.marcado_at DESC), '[]'::jsonb)
                 FROM (SELECT r.fecha, a.estado, a.marcado_at
                         FROM public.estudiantes_asistencias a
                         JOIN public.estudiantes_reuniones r ON r.id = a.reunion_id
                        WHERE r.grupo_id = g.id AND a.persona_id = p_hijo
                        ORDER BY r.fecha DESC, a.marcado_at DESC
                        LIMIT 12) x))
           ORDER BY g.nombre, g.id), '[]'::jsonb)
      FROM public.estudiantes_grupo_miembros m
      JOIN public.estudiantes_grupos g ON g.id = m.grupo_id
      JOIN public.dream_team_equipos s ON s.id = g.subarea_id
     WHERE m.persona_id = p_hijo AND m.activo AND g.activo));
END;
$$;
REVOKE ALL ON FUNCTION public.mis_hijos_estudiante(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_hijos_estudiante(uuid) TO authenticated;

-- ── 4. «Tu hijo está en este salón» (S7) ─────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_mis_hijos_en_salon(p_salon uuid, p_fecha date DEFAULT NULL)
RETURNS TABLE (nino_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT DISTINCT c.nino_id
    FROM public.ninos_checkins c
   WHERE c.salon_id = p_salon
     AND c.fecha = coalesce(p_fecha, public.ninos_hoy())
     AND c.salida_at IS NULL
     AND c.nino_id IN (SELECT public.mis_hijos_de(v_yo));
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_mis_hijos_en_salon(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_mis_hijos_en_salon(uuid, date) TO authenticated;
