-- The next meeting of my Grupo de Vida (odd/tasks/gdv-lider-miembro.md, T2, S3).
--
-- What: gdv_mi_proxima_reunion() → one row per Grupo de Vida where the caller
-- is a current member, by group name: grupo_id, grupo_nombre, dia_reunion,
-- hora_reunion (text as stored), casa_nombre (casas_anfitrionas.nombre_lugar
-- of grupos.casa_anfitriona_id), calle, barrio, referencia, latitud and
-- longitud (the group's direccion_anfitrion_id, the address
-- obtener_detalle_grupo gives). A group without casa or address comes with
-- those fields null.
--   * Current member: a grupo_miembros row of the caller (any rol) with
--     fecha_salida IS NULL AND COALESCE(estado, 'activo') = 'activo', the rule
--     of puede_editar_grupo, the derived roles and
--     20261208170000_gdv_ex_miembro_resumen.sql.
--   * Running group: activo, not eliminado, and its temporada running today
--     (fecha_inicio <= CURRENT_DATE AND fecha_fin >= CURRENT_DATE), the
--     estado_temporal 'actual' of obtener_grupos_para_usuario.
--   A former or inactive member, a member of an ended, inactive or eliminado
--   group and a person with no group get no row.
--
-- Why: S3 — the member's home shows the next meeting with the host home's
-- name and a read-only map. The address and coordinates go only to current
-- members of a running group (S5: a former member gets only the summary).
--
-- How: runs as its owner (definer), search_path '', takes no parameter and
-- resolves the caller with ninos_usuario_actual() (usuarios by auth.uid()), so
-- nobody can ask about another person. EXECUTE revoked from PUBLIC and anon,
-- granted to authenticated.
--
-- Blast radius: one new read-only function. No table, policy, data or
-- existing function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.gdv_mi_proxima_reunion();

CREATE OR REPLACE FUNCTION public.gdv_mi_proxima_reunion()
RETURNS TABLE (
  grupo_id uuid,
  grupo_nombre text,
  dia_reunion text,
  hora_reunion text,
  casa_nombre text,
  calle text,
  barrio text,
  referencia text,
  latitud double precision,
  longitud double precision
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT g.id,
         g.nombre::text,
         g.dia_reunion::text,
         g.hora_reunion::text,
         c.nombre_lugar::text,
         d.calle::text,
         d.barrio::text,
         d.referencia::text,
         d.latitud::double precision,
         d.longitud::double precision
    FROM public.grupos g
    JOIN public.temporadas t ON t.id = g.temporada_id
    LEFT JOIN public.casas_anfitrionas c ON c.id = g.casa_anfitriona_id
    LEFT JOIN public.direcciones d ON d.id = g.direccion_anfitrion_id
   WHERE g.activo = true
     AND g.eliminado = false
     AND t.fecha_inicio <= CURRENT_DATE
     AND t.fecha_fin >= CURRENT_DATE
     AND EXISTS (
       SELECT 1 FROM public.grupo_miembros gm
        WHERE gm.grupo_id = g.id
          AND gm.usuario_id = public.ninos_usuario_actual()
          AND gm.fecha_salida IS NULL
          AND COALESCE(gm.estado, 'activo') = 'activo')
   ORDER BY g.nombre, g.id;
$$;

COMMENT ON FUNCTION public.gdv_mi_proxima_reunion() IS
  'The caller''s running Grupos de Vida where they are a current member: day, hour, host home name, address and coordinates.';

REVOKE ALL ON FUNCTION public.gdv_mi_proxima_reunion() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_mi_proxima_reunion() TO authenticated;
