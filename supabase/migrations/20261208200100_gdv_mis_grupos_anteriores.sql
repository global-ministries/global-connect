-- What became of my past Grupos de Vida (odd/tasks/gdv-lider-miembro.md, T3,
-- S4, S5).
--
-- Why: S4 — "poder saber qué fue de su grupo anterior y así identificar más
-- rápido": whether it still runs, its temporada and who leads it today (only
-- the name, no phones). S5 — a former member gets only that summary. Under
-- RLS a former member cannot read the group's current Líderes; this function
-- answers exactly that and nothing else.
--
-- What: gdv_mis_grupos_anteriores() → one row per past group of the caller,
-- by name: grupo_id, nombre, temporada (its name), sigue_activo, eliminado,
-- lideres (text[] "nombre apellido" of its current Líderes, by name).
--   * Caller: ninos_usuario_actual() (usuarios by auth.uid()); no parameter.
--   * Past group: the caller has a grupo_miembros row in it that is not
--     current: fecha_salida set, COALESCE(estado, 'activo') <> 'activo', the
--     group inactive or eliminado, or its temporada ended (fecha_fin < today,
--     the Caracas date) — the rule of aMisGruposVida and of
--     20261208170000_gdv_ex_miembro_resumen.sql.
--   * sigue_activo: the group is activo, not eliminado and its temporada has
--     not ended.
--   * lideres: rows with rol 'Líder', fecha_salida IS NULL and estado activo
--     (the current Líderes of 20261208170000); names only, never email,
--     phone or photo. Empty when it has none.
--
-- Blast radius: one new read-only function. No table, policy, data or
-- existing function changes. Definer with an empty search_path and fully
-- qualified names; EXECUTE revoked from PUBLIC and anon, granted to
-- authenticated.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.gdv_mis_grupos_anteriores();

CREATE OR REPLACE FUNCTION public.gdv_mis_grupos_anteriores()
RETURNS TABLE (
  grupo_id uuid,
  nombre text,
  temporada text,
  sigue_activo boolean,
  eliminado boolean,
  lideres text[]
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  WITH params AS (
    SELECT (now() AT TIME ZONE 'America/Caracas')::date AS hoy,
           public.ninos_usuario_actual() AS yo
  )
  SELECT g.id,
         g.nombre::text,
         t.nombre::text,
         (g.activo AND NOT g.eliminado AND t.fecha_fin >= p.hoy),
         g.eliminado,
         ARRAY(SELECT concat_ws(' ', u.nombre, u.apellido)
                 FROM public.grupo_miembros l
                 JOIN public.usuarios u ON u.id = l.usuario_id
                WHERE l.grupo_id = g.id
                  AND l.rol = 'Líder'
                  AND l.fecha_salida IS NULL
                  AND COALESCE(l.estado, 'activo') = 'activo'
                ORDER BY u.nombre, u.apellido, u.id)
    FROM params p
    CROSS JOIN public.grupos g
    JOIN public.temporadas t ON t.id = g.temporada_id
   WHERE EXISTS (
           SELECT 1 FROM public.grupo_miembros gm
            WHERE gm.grupo_id = g.id
              AND gm.usuario_id = p.yo
              AND (gm.fecha_salida IS NOT NULL
                   OR COALESCE(gm.estado, 'activo') <> 'activo'
                   OR NOT g.activo
                   OR g.eliminado
                   OR t.fecha_fin < p.hoy))
   ORDER BY g.nombre, g.id;
$$;

COMMENT ON FUNCTION public.gdv_mis_grupos_anteriores() IS
  'The caller''s past Grupos de Vida: name, temporada, whether it still runs, whether it was eliminado and its current Líderes (names only).';

REVOKE ALL ON FUNCTION public.gdv_mis_grupos_anteriores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_mis_grupos_anteriores() TO authenticated;
