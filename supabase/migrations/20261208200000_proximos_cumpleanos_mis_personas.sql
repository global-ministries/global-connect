-- Upcoming birthdays of the people of my Grupos de Vida, current and past
-- (odd/tasks/gdv-lider-miembro.md, T3, S4, S6).
--
-- Why: S4 — "cumpleaños de las personas de sus grupos de vida, tanto el actual
-- como grupos anteriores ... esto mismo creo que aplica para todos". S6 —
-- "miembros: quienes coincidieron conmigo las últimas dos temporadas, líderes:
-- sin límite de temporadas". proximos_cumpleanos_mis_grupos
-- (20261110110000) answers only for the current groups; this function answers
-- for every person, current and past groups, with a label by tipo.
--
-- What:
--   public.proximos_cumpleanos_mis_personas(p_dias int DEFAULT 30) → TABLE
--   (usuario_id, nombre, apellido, proxima, tipo, contexto, actual):
--     · the caller is ninos_usuario_actual() (usuarios by auth.uid()); no
--       session, no rows; no parameter names another person;
--     · the caller's rows are their grupo_miembros rows in groups not
--       eliminado. A row is current when fecha_salida IS NULL,
--       COALESCE(estado, 'activo') = 'activo', the group is activo and its
--       temporada has not ended (fecha_fin >= today); any other row is past
--       (the rule of aMisGruposVida and of 20261208170000_gdv_ex_miembro_resumen);
--     · current row → the other current members of that group
--       (fecha_salida IS NULL, estado activo), actual true;
--     · past row → the other members of that group (estado activo, left or
--       not) whose time in it [fecha_asignacion, fecha_salida or open]
--       overlaps the caller's row, actual false, only when
--         - the caller's row is rol 'Líder': no temporada limit (whoever was a
--           member while they led), or
--         - otherwise (Miembro, Colíder): the group's temporada is one of the
--           last two temporadas (the two most recent with fecha_inicio <=
--           today, the running one included);
--     · each person once: current wins over past, then by group name;
--     · tipo 'grupo_vida' (the label of the home; Dream Team and Estudiantes
--       can add their own tipo later); contexto the group name;
--     · never the caller, nobody without fecha_nacimiento, never the birth
--       year nor the age: proxima is the next birthday in [today, today +
--       p_dias], today the Caracas date; 29 Feb falls on 28 Feb when the year
--       is not leap; p_dias clamped to 1..60 (NULL → 30);
--     · ordered by proxima, nombre, apellido.
--
-- Blast radius: one new read-only function. No table, policy, data or
-- existing function changes. Definer with an empty search_path and fully
-- qualified names; EXECUTE revoked from PUBLIC and anon, granted to
-- authenticated. Exposure: name and next birthday date of people who shared a
-- group with the caller, bounded by S6.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.proximos_cumpleanos_mis_personas(integer);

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
  con_dia AS (
    SELECT u.id, u.nombre::text AS nombre, u.apellido::text AS apellido, uv.grupo_nombre, uv.actual,
           EXTRACT(MONTH FROM u.fecha_nacimiento)::integer AS mes,
           EXTRACT(DAY FROM u.fecha_nacimiento)::integer AS dia
      FROM una_vez uv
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
  SELECT cf.id, cf.nombre, cf.apellido, cf.proxima, 'grupo_vida'::text, cf.grupo_nombre, cf.actual
    FROM con_fecha cf
    CROSS JOIN params p
   WHERE cf.proxima <= p.hoy + p.dias
   ORDER BY cf.proxima, cf.nombre, cf.apellido;
$$;

COMMENT ON FUNCTION public.proximos_cumpleanos_mis_personas(integer) IS
  'Upcoming birthdays (next date, never the year) of the people of the caller''s Grupos de Vida: current '
  'groupmates, and from past groups who overlapped in time (Miembro/Colíder: last two temporadas; Líder: no limit).';

REVOKE ALL ON FUNCTION public.proximos_cumpleanos_mis_personas(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proximos_cumpleanos_mis_personas(integer) TO authenticated;
