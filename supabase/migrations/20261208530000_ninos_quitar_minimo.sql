-- Quitar un mínimo guardado de Niños (odd/tasks/pendientes-tecnicos.md, T3,
-- S4: «quitar un mínimo guardado de Niños (volver a la suma de salones)»).
--
-- What: ninos_cobertura_minimo_fijar(p_equipo, p_turno, p_minimo) (defined in
-- 20261208440000_ninos_cobertura.sql) now accepts p_minimo NULL = remove the
-- director's saved minimum of (p_equipo, p_turno): the row of
-- ninos_cobertura_minimos is deleted (nothing happens when there is none) and
-- the function returns the effective minimum that applies from then on, the
-- sum of min_voluntarios of the área's active salones in the turno's campus
-- (read through ninos_cobertura_area_turnos, the one owner of that rule).
-- A non-null p_minimo works as before: 0..100 upserted and returned.
--
-- Unchanged: signature, return type, definer rights, search_path '',
-- volatility, grants (EXECUTE for authenticated only), authority
-- (ninos_puede_configurar) and every error with its order:
--   42501 'sin_autoridad'     no session, or no authority on p_equipo.
--   22023 'minimo_invalido'   outside 0..100 (NULL is no longer an error).
--   22023 'turno_invalido'    unknown or inactive turno.
--   22023 'equipo_invalido'   not a Niños equipo of the turno's campus.
--   22023 'equipo_no_es_area' a Niños sub-área, not the área.
--   22023 'turno_invalido'    a turno the área does not serve.
-- A removal is validated the same way as a write.
--
-- Blast radius: one function body and its comment. No table, row or policy
-- changes.
--
-- Rollback: re-run section 2 of 20261208440000_ninos_cobertura.sql (NULL is
-- minimo_invalido again).

CREATE OR REPLACE FUNCTION public.ninos_cobertura_minimo_fijar(p_equipo uuid, p_turno uuid, p_minimo integer)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_campus uuid;
  v_minimo integer;
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.ninos_puede_configurar(p_equipo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo la dirección o la coordinación de Niños fija el mínimo por turno.';
  END IF;
  IF p_minimo NOT BETWEEN 0 AND 100 THEN
    RAISE EXCEPTION 'minimo_invalido' USING ERRCODE = '22023',
      HINT = 'El mínimo por turno va de 0 a 100.';
  END IF;
  SELECT t.campus_id INTO v_campus FROM public.dream_team_turnos t WHERE t.id = p_turno AND t.activo;
  IF v_campus IS NULL THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023',
      HINT = 'El turno no existe o no está activo.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ninos_voluntarios_equipos(v_campus) q WHERE q.equipo_id = p_equipo) THEN
    RAISE EXCEPTION 'equipo_invalido' USING ERRCODE = '22023',
      HINT = 'Ese equipo no es de Niños en el campus del turno.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ninos_voluntarios_equipos(v_campus) q WHERE q.area_id = p_equipo) THEN
    RAISE EXCEPTION 'equipo_no_es_area' USING ERRCODE = '22023',
      HINT = 'El mínimo se fija por área de Niños (Waumba Land, UpStreet), no por sub-área.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dream_team_turnos_del_equipo(p_equipo, v_campus) AS d(turno_id)
                  WHERE d.turno_id = p_turno) THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023',
      HINT = 'Ese turno no está entre los turnos del área.';
  END IF;

  IF p_minimo IS NULL THEN
    -- Remove the saved minimum: the área's salón minimums add up again.
    DELETE FROM public.ninos_cobertura_minimos m
     WHERE m.equipo_id = p_equipo AND m.turno_id = p_turno;
    -- A new statement, so its snapshot no longer sees the deleted row.
    SELECT h.minimo_efectivo INTO v_minimo
      FROM public.ninos_cobertura_area_turnos(ARRAY[p_equipo]) h
     WHERE h.turno_id = p_turno;
    RETURN v_minimo;
  END IF;

  INSERT INTO public.ninos_cobertura_minimos AS m (equipo_id, turno_id, minimo) -- noqa: insert-into
  VALUES (p_equipo, p_turno, p_minimo)
  ON CONFLICT (equipo_id, turno_id) DO UPDATE SET minimo = excluded.minimo
  RETURNING m.minimo INTO v_minimo;

  RETURN v_minimo;
END;
$function$;

COMMENT ON FUNCTION public.ninos_cobertura_minimo_fijar(uuid, uuid, integer) IS
  'Cobertura de Niños (copiloto, L16, S6): sets the minimum of volunteers of a Niños área on one of its turnos '
  '(0..100, 0 = none, overriding its salón minimums); returns it. NULL removes the saved minimum and returns '
  'the effective one (the sum of the área''s active salón minimums). Áreas only (not sub-áreas). Niños '
  'director or coordinator only (ninos_puede_configurar). Errors: sin_autoridad, minimo_invalido, '
  'turno_invalido, equipo_invalido, equipo_no_es_area.';

REVOKE ALL ON FUNCTION public.ninos_cobertura_minimo_fijar(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_cobertura_minimo_fijar(uuid, uuid, integer) TO authenticated;
