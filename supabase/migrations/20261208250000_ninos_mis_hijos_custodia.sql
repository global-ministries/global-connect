-- Niños: «Mis hijos» leaves out a child the caller is restricted from
-- (odd/tasks/mis-hijos-unificado.md, H3 of L12; S2 and the F3-0 custody rule
-- «a restricted person can neither see nor operate the child»).
--
-- Why: ninos_mis_hijos (20261012150000) lists every child of the caller by
-- the relation rule of ninos_familia_hijos, so a linked parent named by an
-- active custody restriction of a child still got that child's ficha, its
-- authorized pickups and the other parents, and kept the Mis hijos tab of
-- /perfil for it. 20261208160000 left it unchanged («the ficha is decided in
-- the report»); mis_hijos_resumen (20261208220000) and ninos_mis_hijos_guardar
-- (20261208190000) already leave that child out or refuse it.
--
-- What: ninos_mis_hijos() — the body of 20261012150000 (same signature,
-- definer, empty search_path, grants) plus one condition: a child for
-- whom ninos_custodia_restringe(child, caller) (20261208160000) is true is
-- left out. Everyone who does not match keeps exactly the previous answer.
--
-- Blast radius: one function replaced; no table, policy or row changes.
--
-- Rollback: re-run ninos_mis_hijos() from 20261012150000_ninos_mis_hijos_equipo.sql
-- (with its REVOKE / GRANT).

CREATE OR REPLACE FUNCTION public.ninos_mis_hijos()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  -- An account whose birth date says under 18 has no Mis hijos (G8).
  IF NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', u.id, 'nombre', u.nombre, 'apellido', u.apellido,
             'fecha_nacimiento', u.fecha_nacimiento, 'genero', u.genero,
             'edad', extract(year FROM age(public.ninos_hoy()::timestamp, u.fecha_nacimiento::timestamp))::integer,
             'tiene_ficha', f.usuario_id IS NOT NULL,
             'grado', f.grado, 'alergias', f.alergias, 'necesidades_especiales', f.necesidades_especiales,
             'habitos', f.habitos, 'notas', f.notas, 'puede_comer', f.puede_comer,
             'cambio_panal', f.cambio_panal, 'autoriza_imagen', f.autoriza_imagen,
             'escolarizado', f.escolarizado,
             'autorizados', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                                'id', a.id, 'nombre', a.nombre, 'telefono', a.telefono, 'relacion', a.relacion)
                                ORDER BY a.created_at, a.nombre), '[]'::jsonb)
                               FROM public.ninos_autorizados_retiro a WHERE a.nino_id = u.id AND a.activo),
             'otros_padres', (SELECT coalesce(jsonb_agg(jsonb_build_object('nombre', pa.nombre, 'apellido', pa.apellido)
                                 ORDER BY pa.apellido, pa.nombre), '[]'::jsonb)
                                FROM public.usuarios pa
                               WHERE pa.id <> v_yo
                                 AND pa.id IN (SELECT r.usuario2_id FROM public.relaciones_usuarios r
                                                WHERE r.usuario1_id = u.id AND r.tipo_relacion IN ('padre', 'tutor')
                                               UNION
                                               SELECT r.usuario1_id FROM public.relaciones_usuarios r
                                                WHERE r.usuario2_id = u.id AND r.tipo_relacion = 'hijo')),
             'puede_editar_identidad', u.auth_id IS NULL)
             ORDER BY u.fecha_nacimiento, u.nombre), '[]'::jsonb)
    FROM public.usuarios u
    LEFT JOIN public.ninos_fichas f ON f.usuario_id = u.id
    WHERE u.id IN (SELECT (e.h ->> 'id')::uuid FROM jsonb_array_elements(public.ninos_familia_hijos(v_yo)) e(h))
      -- A child the caller matches an active custody restriction of is left out (H3, F3-0).
      AND NOT public.ninos_custodia_restringe(u.id, v_yo)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_mis_hijos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_mis_hijos() TO authenticated;
