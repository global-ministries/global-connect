-- Upcoming birthdays of my students and my Dream Team volunteers, labelled by
-- tipo (odd/tasks/ninos-estudiantes-rol.md, T3, S6).
--
-- Why: S6 (D5b, user) — "los cumpleaños de estudiantes miembros lo ven sus
-- compañeros de grupo, lider, y hacia arriba en roles superiores pero se debe
-- saber que estos cumpleañeros son estudiantes o coluntarios" and "cumpleaños
-- de voluntarios". proximos_cumpleanos_mis_personas (20261208200000) answers
-- only for Grupos de Vida (tipo 'grupo_vida'); this adds two tipos to the same
-- function, so the home keeps one call and one section.
--
-- What: CREATE OR REPLACE public.proximos_cumpleanos_mis_personas(p_dias int
-- DEFAULT 30) with the same signature, return columns, owner rights and
-- grants. Every grupo_vida rule of 20261208200000 is unchanged (its CTEs are
-- copied as they were; the 'grupo_vida' literal moved into the union that
-- feeds con_dia). Added:
--   · tipo 'estudiante', contexto the group name, actual true. The birthday
--     people are the active miembros (activo, estado 'miembro': the user's
--     "estudiantes miembros"; a visitante is not listed and does not see) of
--     the active Estudiantes groups the caller may see:
--       - their own: the caller is an active miembro of the group;
--       - the groups they lead: a current period (hasta IS NULL) of an active
--         servicio of the group's sub-área, and estudiantes_nivel_grupo >= 1
--         (the lider rule of estudiantes_inicio_resumen);
--       - higher roles: estudiantes_nivel_en_campus(sub-área, campus) >= 1,
--         i.e. entrenador (2), director de grupo / coordinate / direct /
--         org.manage on the sub-área or an ancestor, admin and the pastor of
--         the campus (3), always within the campuses they see. No helper is
--         widened.
--     A student in several visible groups comes once: their shared group
--     first, then by group name.
--   · tipo 'voluntario', contexto the equipo label, actual true. The birthday
--     people hold an active servicio (estado 'activo' in an active equipo, the
--     rule of dream_team_mi_servicio) in:
--       - an equipo where the caller holds an active servicio (teammates, as
--         dream_team_mi_servicio's companeros), or
--       - an active equipo where the caller has dream_team.direct or
--         dream_team.coordinate on it or an ancestor
--         (auth_has_dream_team_capability_in_tree: the grants of the director
--         and coordinador niveles, the area the home shows in «A tu cargo»).
--     A volunteer in several equipos comes once: a shared equipo first, then
--     by label.
--   · One row per (person, tipo): a person who comes by several tipos gets
--     one row each. The home lists each person once (cargarCumpleanosGrupos
--     with unirCumpleanos: current over past, then Grupo de Vida, estudiante,
--     voluntario), so the label shown is the closest relation.
--   · Unchanged for every tipo: never the caller, nobody without
--     fecha_nacimiento, never the birth year nor the age (proxima is the next
--     birthday in [today, today + p_dias], p_dias clamped to 1..60); ordered
--     by proxima, nombre, apellido (then tipo).
--
-- Blast radius: one function replaced, same signature and grants (EXECUTE
-- revoked from PUBLIC and anon, granted to authenticated). Definer with an
-- empty search_path and fully qualified names. New exposure: name and next
-- birthday date (no year) of the students (minors) of the caller's group or
-- of the groups they lead or oversee, and of the volunteers of their equipos
-- or of the area they direct or coordinate. No table, policy or data change.
-- Cost: the direct / coordinate tree check runs per active equipo only when
-- the caller holds one of those grants (a cheap gate before it).
--
-- Rollback: re-apply the CREATE OR REPLACE and COMMENT of
--   20261208200000_proximos_cumpleanos_mis_personas.sql.

CREATE OR REPLACE FUNCTION public.proximos_cumpleanos_mis_personas(p_dias integer DEFAULT 30)
RETURNS TABLE (
  usuario_id uuid,
  nombre text,
  apellido text,
  proxima date,
  tipo text,
  contexto text,
  actual boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  WITH params AS (
    SELECT (now() AT TIME ZONE 'America/Caracas')::date AS hoy,
           LEAST(GREATEST(COALESCE(p_dias, 30), 1), 60) AS dias,
           public.ninos_usuario_actual() AS yo
  ),
  ultimas_temporadas AS (
    SELECT t.id
      FROM public.temporadas t
      CROSS JOIN params p
     WHERE t.fecha_inicio <= p.hoy
     ORDER BY t.fecha_inicio DESC, t.fecha_fin DESC, t.id
     LIMIT 2
  ),
  mis_filas AS (
    SELECT gm.grupo_id,
           g.nombre::text AS grupo_nombre,
           g.temporada_id,
           gm.rol::text AS rol,
           gm.fecha_asignacion::date AS desde,
           gm.fecha_salida::date AS hasta,
           (gm.fecha_salida IS NULL
            AND COALESCE(gm.estado, 'activo') = 'activo'
            AND g.activo
            AND t.fecha_fin >= p.hoy) AS actual
      FROM params p
      JOIN public.grupo_miembros gm ON gm.usuario_id = p.yo
      JOIN public.grupos g ON g.id = gm.grupo_id AND NOT g.eliminado
      JOIN public.temporadas t ON t.id = g.temporada_id
  ),
  personas AS (
    SELECT gm.usuario_id, mf.grupo_nombre, true AS actual
      FROM mis_filas mf
      JOIN public.grupo_miembros gm ON gm.grupo_id = mf.grupo_id
     WHERE mf.actual
       AND gm.fecha_salida IS NULL
       AND COALESCE(gm.estado, 'activo') = 'activo'
    UNION ALL
    SELECT gm.usuario_id, mf.grupo_nombre, false
      FROM mis_filas mf
      JOIN public.grupo_miembros gm ON gm.grupo_id = mf.grupo_id
     WHERE NOT mf.actual
       AND COALESCE(gm.estado, 'activo') = 'activo'
       AND (mf.rol = 'Líder' OR mf.temporada_id IN (SELECT ut.id FROM ultimas_temporadas ut))
       AND gm.fecha_asignacion::date <= COALESCE(mf.hasta, 'infinity'::date)
       AND mf.desde <= COALESCE(gm.fecha_salida::date, 'infinity'::date)
  ),
  una_vez AS (
    SELECT DISTINCT ON (pe.usuario_id) pe.usuario_id, pe.grupo_nombre, pe.actual
      FROM personas pe
      CROSS JOIN params p
     WHERE pe.usuario_id <> p.yo
     ORDER BY pe.usuario_id, pe.actual DESC, pe.grupo_nombre
  ),
  -- Estudiantes (S6): the (sub-área, campus) pairs where the caller is
  -- entrenador or higher; one level check per pair, not per group.
  est_alcance AS MATERIALIZED (
    SELECT x.subarea_id, x.campus_id
      FROM (SELECT DISTINCT g.subarea_id, g.campus_id
              FROM public.estudiantes_grupos g
             WHERE g.activo) x
     WHERE public.estudiantes_nivel_en_campus(x.subarea_id, x.campus_id) >= 1
  ),
  -- The active groups whose students the caller sees: their own, the ones
  -- they lead, the ones of their scope.
  est_grupos AS (
    SELECT eg.id, eg.nombre, eg.propio
      FROM (SELECT g.id, g.nombre::text AS nombre, g.subarea_id, g.campus_id,
                   EXISTS (SELECT 1
                             FROM public.estudiantes_grupo_miembros m
                            WHERE m.grupo_id = g.id AND m.persona_id = p.yo
                              AND m.activo AND m.estado = 'miembro') AS propio,
                   EXISTS (SELECT 1
                             FROM public.estudiantes_grupo_lideres gl
                             JOIN public.dream_team_servicios sv ON sv.id = gl.servicio_id
                            WHERE gl.grupo_id = g.id AND gl.hasta IS NULL AND sv.estado = 'activo'
                              AND sv.equipo_id = g.subarea_id AND sv.persona_id = p.yo) AS lidera
              FROM public.estudiantes_grupos g
              CROSS JOIN params p
             WHERE g.activo) eg
     WHERE eg.propio
        OR (eg.lidera AND public.estudiantes_nivel_grupo(eg.id) >= 1)
        OR (eg.subarea_id, eg.campus_id) IN (SELECT ea.subarea_id, ea.campus_id FROM est_alcance ea)
  ),
  estudiantes AS (
    SELECT DISTINCT ON (m.persona_id) m.persona_id AS usuario_id, eg.nombre AS contexto
      FROM est_grupos eg
      JOIN public.estudiantes_grupo_miembros m ON m.grupo_id = eg.id
     WHERE m.activo AND m.estado = 'miembro'
     ORDER BY m.persona_id, eg.propio DESC, eg.nombre
  ),
  -- Dream Team (S6): active servicios, estado activo in an active equipo.
  dt_activos AS (
    SELECT sv.persona_id, sv.equipo_id, e.label::text AS equipo
      FROM public.dream_team_servicios sv
      JOIN public.dream_team_equipos e ON e.id = sv.equipo_id AND e.activo
     WHERE sv.estado = 'activo'
  ),
  mis_equipos AS (
    SELECT DISTINCT d.equipo_id
      FROM dt_activos d
      CROSS JOIN params p
     WHERE d.persona_id = p.yo
  ),
  -- The active equipos under the caller's dream_team.direct or
  -- dream_team.coordinate; the tree check runs only for whoever holds one.
  dt_alcance AS MATERIALIZED (
    SELECT e.id
      FROM public.dream_team_equipos e
     WHERE e.activo
       AND EXISTS (SELECT 1
                     FROM public.dream_team_capability_grants cg
                     CROSS JOIN params p
                    WHERE cg.persona_id = p.yo AND cg.revoked_at IS NULL
                      AND cg.capability_key IN ('dream_team.direct', 'dream_team.coordinate'))
       AND (public.auth_has_dream_team_capability_in_tree('dream_team.direct', e.id)
            OR public.auth_has_dream_team_capability_in_tree('dream_team.coordinate', e.id))
  ),
  voluntarios AS (
    SELECT DISTINCT ON (d.persona_id) d.persona_id AS usuario_id, d.equipo AS contexto
      FROM dt_activos d
      LEFT JOIN mis_equipos me ON me.equipo_id = d.equipo_id
     WHERE me.equipo_id IS NOT NULL
        OR d.equipo_id IN (SELECT a.id FROM dt_alcance a)
     ORDER BY d.persona_id, (me.equipo_id IS NOT NULL) DESC, d.equipo
  ),
  -- One row per person and tipo, never the caller.
  otros AS (
    SELECT o.usuario_id, o.contexto, o.tipo
      FROM (SELECT es.usuario_id, es.contexto, 'estudiante'::text AS tipo FROM estudiantes es
            UNION ALL
            SELECT vo.usuario_id, vo.contexto, 'voluntario'::text FROM voluntarios vo) o
      CROSS JOIN params p
     WHERE o.usuario_id <> p.yo
  ),
  con_dia AS (
    SELECT u.id, u.nombre::text AS nombre, u.apellido::text AS apellido, uv.grupo_nombre, uv.actual, uv.tipo,
           EXTRACT(MONTH FROM u.fecha_nacimiento)::integer AS mes,
           EXTRACT(DAY FROM u.fecha_nacimiento)::integer AS dia
      FROM (SELECT una.usuario_id, una.grupo_nombre, una.actual, 'grupo_vida'::text AS tipo FROM una_vez una
            UNION ALL
            SELECT ot.usuario_id, ot.contexto, true, ot.tipo FROM otros ot) uv
      JOIN public.usuarios u ON u.id = uv.usuario_id
     WHERE u.fecha_nacimiento IS NOT NULL
  ),
  con_fecha AS (
    SELECT c.*,
           (SELECT min(f.fecha)
              FROM (SELECT make_date(a.anio, c.mes,
                             CASE WHEN c.mes = 2
                                  THEN LEAST(c.dia, EXTRACT(DAY FROM make_date(a.anio, 3, 1) - 1)::integer)
                                  ELSE c.dia END) AS fecha
                      FROM (VALUES (EXTRACT(YEAR FROM p.hoy)::integer),
                                   (EXTRACT(YEAR FROM p.hoy)::integer + 1)) AS a(anio)) f
             WHERE f.fecha >= p.hoy) AS proxima
      FROM con_dia c
      CROSS JOIN params p
  )
  SELECT cf.id, cf.nombre, cf.apellido, cf.proxima, cf.tipo, cf.grupo_nombre, cf.actual
    FROM con_fecha cf
    CROSS JOIN params p
   WHERE cf.proxima <= p.hoy + p.dias
   ORDER BY cf.proxima, cf.nombre, cf.apellido, cf.tipo;
$$;

COMMENT ON FUNCTION public.proximos_cumpleanos_mis_personas(integer) IS
  'Upcoming birthdays (next date, never the year) of the caller''s people, one row per person and tipo: grupo_vida '
  '(current groupmates, and from past groups who overlapped in time; Miembro/Colíder: last two temporadas; Líder: no '
  'limit), estudiante (miembros of their own group, of the groups they lead or of their Estudiantes scope) and '
  'voluntario (active teammates of their equipos, or of the area they direct or coordinate).';

REVOKE ALL ON FUNCTION public.proximos_cumpleanos_mis_personas(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proximos_cumpleanos_mis_personas(integer) TO authenticated;
