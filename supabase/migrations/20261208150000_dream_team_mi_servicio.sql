-- Mi servicio de Dream Team (odd/tasks/mi-servicio-dream-team.md, T1, S2).
--
-- What:
--   1. dream_team_mi_servicio() → jsonb: a list with one entry per active
--      servicio of the caller (estado 'activo' in an active equipo), oldest
--      first:
--        servicio_id;
--        equipo {id, nombre, ruta: labels from the root down to the equipo};
--        rol {nombre, nivel};
--        turnos [{id, nombre, dia_semana, hora 'HH:MM', tipo, frecuencia,
--                 fecha_ancla, fechas [{fecha, hora 'HH:MM'}]}] in the order
--          of the turno list (orden, hora, nombre). fechas is filled only for
--          a dated turno (tipo 'fechas'): the planned dates from today
--          (ninos_hoy, America/Caracas) on which the caller serves
--          (dream_team_turno_fecha_servidores), with the date's own hour or
--          the turno's. A weekly turno carries its frequency; its dates are
--          computed by the app (lib/platform/dream-team/mi-servicio.ts).
--          Only active turnos (t.activo), as every other turno reader.
--        companeros [{persona_id, nombre, apellido, rol}]: the other people
--          with an active servicio in the same equipo, one entry per person
--          (their highest-nivel rol there), by nivel then name. No phone,
--          email, cédula or any other contact field.
--      A person without an active servicio gets []. A session without a
--      person is refused (42501 'sin_autoridad'), as dps_mis_servicios.
--   2. dream_team_tiene_servicio() → boolean: whether the caller has an
--      active servicio in an active equipo (the menu credential of S4).
--      false without a person.
--
-- Why: S2 — each servidor sees their equipo, rol, next turnos and teammates
-- (S1, S3, S4). The servicio and turno tables follow the RLS of whoever
-- manages them, so a plain servidor cannot read teammates or the per-date
-- assignments of the equipo; the function reads them as its owner and
-- answers only about the caller.
--
-- How: both functions run as their owner (definer), search_path '', take no
-- parameter and resolve the caller with ninos_usuario_actual() (usuarios by
-- auth.uid()), so nobody can ask about another person. "Active servicio" is
-- the rule of ninos_sirve_en_subarea and dream_team_pendientes: estado
-- 'activo' and the equipo activo. A dated turno happens only on its planned
-- dates and a weekly one on its weekday (dream_team_turno_activo_en), so
-- dates are listed only for tipo 'fechas' (a turno turned back to weekly
-- keeps old planned dates that no longer count). EXECUTE revoked from PUBLIC
-- and anon, granted to authenticated.
--
-- Blast radius: two new read-only functions. No table, policy, data or
-- existing function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.dream_team_tiene_servicio();
--   DROP FUNCTION IF EXISTS public.dream_team_mi_servicio();

CREATE OR REPLACE FUNCTION public.dream_team_mi_servicio()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_actor uuid := public.ninos_usuario_actual();
  v_hoy date := public.ninos_hoy();
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
             'servicio_id', s.id,
             'equipo', jsonb_build_object(
               'id', e.id,
               'nombre', e.label,
               'ruta', (WITH RECURSIVE sube AS (
                          SELECT x.parent_equipo_id, x.label, 0 AS profundidad
                            FROM public.dream_team_equipos x
                           WHERE x.id = e.id
                          UNION ALL
                          SELECT p.parent_equipo_id, p.label, u.profundidad + 1
                            FROM public.dream_team_equipos p
                            JOIN sube u ON p.id = u.parent_equipo_id
                           WHERE u.profundidad < 16)
                        SELECT jsonb_agg(u.label ORDER BY u.profundidad DESC) FROM sube u)),
             'rol', jsonb_build_object('nombre', r.label, 'nivel', r.nivel),
             'turnos', coalesce((
               SELECT jsonb_agg(jsonb_build_object(
                        'id', t.id,
                        'nombre', t.nombre,
                        'dia_semana', t.dia_semana,
                        'hora', left(t.hora::text, 5),
                        'tipo', t.tipo,
                        'frecuencia', st.frecuencia,
                        'fecha_ancla', st.fecha_ancla,
                        'fechas', CASE WHEN t.tipo = 'fechas' THEN coalesce((
                                    SELECT jsonb_agg(jsonb_build_object(
                                             'fecha', f.fecha,
                                             'hora', left(coalesce(f.hora, t.hora)::text, 5))
                                           ORDER BY f.fecha)
                                      FROM public.dream_team_turno_fecha_servidores fs
                                      JOIN public.dream_team_turno_fechas f ON f.id = fs.turno_fecha_id
                                     WHERE fs.servicio_id = s.id
                                       AND fs.turno_id = t.id
                                       AND f.fecha >= v_hoy), '[]'::jsonb)
                                  ELSE '[]'::jsonb END)
                      ORDER BY t.orden, t.hora, t.nombre)
                 FROM public.dream_team_servicio_turnos st
                 JOIN public.dream_team_turnos t ON t.id = st.turno_id
                WHERE st.servicio_id = s.id
                  AND t.activo), '[]'::jsonb),
             'companeros', coalesce((
               SELECT jsonb_agg(jsonb_build_object(
                        'persona_id', c.persona_id,
                        'nombre', c.nombre,
                        'apellido', c.apellido,
                        'rol', c.rol)
                      ORDER BY c.rango, c.nombre, c.apellido, c.persona_id)
                 FROM (SELECT DISTINCT ON (o.persona_id)
                              o.persona_id, u.nombre, u.apellido, ro.label AS rol,
                              CASE ro.nivel WHEN 'director' THEN 1 WHEN 'coordinador' THEN 2
                                            WHEN 'lider' THEN 3 ELSE 4 END AS rango
                         FROM public.dream_team_servicios o
                         JOIN public.usuarios u ON u.id = o.persona_id
                         JOIN public.dream_team_roles ro ON ro.id = o.rol_id
                        WHERE o.equipo_id = s.equipo_id
                          AND o.estado = 'activo'
                          AND o.persona_id <> v_actor
                        ORDER BY o.persona_id, rango, ro.label) c), '[]'::jsonb))
           ORDER BY s.fecha_inicio, s.id)
      FROM public.dream_team_servicios s
      JOIN public.dream_team_equipos e ON e.id = s.equipo_id
      JOIN public.dream_team_roles r ON r.id = s.rol_id
     WHERE s.persona_id = v_actor
       AND s.estado = 'activo'
       AND e.activo), '[]'::jsonb);
END;
$$;

COMMENT ON FUNCTION public.dream_team_mi_servicio() IS
  'The caller''s active Dream Team servicios: equipo and route, rol and nivel, turnos (dated ones with the caller''s dates from today) and teammates (name and rol only).';

REVOKE ALL ON FUNCTION public.dream_team_mi_servicio() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dream_team_mi_servicio() TO authenticated;

CREATE OR REPLACE FUNCTION public.dream_team_tiene_servicio()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.dream_team_servicios s
      JOIN public.dream_team_equipos e ON e.id = s.equipo_id
     WHERE s.persona_id = public.ninos_usuario_actual()
       AND s.estado = 'activo'
       AND e.activo
  );
$$;

COMMENT ON FUNCTION public.dream_team_tiene_servicio() IS
  'Whether the caller has an active Dream Team servicio in an active equipo (menu credential).';

REVOKE ALL ON FUNCTION public.dream_team_tiene_servicio() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dream_team_tiene_servicio() TO authenticated;
