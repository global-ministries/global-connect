-- The participant's Talleres on the home screen (odd/tasks/talleres-rol.md,
-- T2, S1): their talleres in progress with the estado and the next class,
-- and their new certificates (L3: «certificado nuevo» = issued in the last
-- 30 days).
--
-- Why: the participant can already read their own inscripciones and
-- certificados through RLS (lib/platform/talleres/participante.ts), but not
-- their grupo nor its sesiones: taller_grupos_select and
-- taller_sesiones_select only admit the team (capabilities) and the grupo's
-- asignaciones (talleres_es_miembro_del_grupo: lider / voluntario), never a
-- participant placed through taller_inscripciones.grupo_id. So the grupo
-- name and the next class need a definer, and the home screen gets all of
-- it in one call.
--
-- What: talleres_mis_talleres_inicio() — definer rights, STABLE, search_path
-- '', EXECUTE for authenticated only. Only the caller's own rows: the caller
-- is the usuarios row of auth.uid() (as talleres_mis_cambios_de_fecha).
--   {
--     "talleres": [{ "inscripcion_id", "taller", "edicion", "estado",
--                    "grupo", "proxima_clase", "hora" }],
--     "certificados": [{ "id", "taller", "fecha" }]
--   }
--   - talleres: the inscripciones where the caller is the persona principal
--     or the companero, estado pendiente/aprobado, no unit_estado yet, in an
--     edición whose effective estado (talleres_estado_efectivo) is not
--     cerrado or cancelado. taller = talleres.nombre (else the edición's
--     nombre_snapshot), edicion = nombre_snapshot, estado = the
--     inscripción's, grupo = the name of its grupo when assigned and not
--     cancelado (else null). proxima_clase = the first programada sesión of
--     that grupo from talleres_hoy() on ('YYYY-MM-DD'; null without grupo or
--     sesión); hora = 'HH:MM' of that sesión's meeting_time_override, else
--     the edición's recurrence_rule.start_time (as the notices read it; null
--     without proxima_clase). Ordered by proxima_clase (nulls last), taller.
--   - certificados: the caller's own (persona_id), not revoked, with
--     fecha_completitud in the last 30 days. taller = nombre_taller_snapshot,
--     fecha = fecha_completitud. Newest first.
--   A caller without a usuarios row gets {"talleres": [], "certificados": []}.
--   Nothing about other people (no partner, leader or classmate).
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.talleres_mis_talleres_inicio();

CREATE OR REPLACE FUNCTION public.talleres_mis_talleres_inicio()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH yo AS (
    SELECT (SELECT u.id FROM public.usuarios u WHERE u.auth_id = auth.uid()) AS id
  ), en_curso AS (
    SELECT i.id AS inscripcion_id,
           coalesce(t.nombre, e.nombre_snapshot) AS taller,
           e.nombre_snapshot AS edicion,
           i.estado,
           g.nombre AS grupo,
           s.fecha_programada AS proxima_clase,
           CASE WHEN s.fecha_programada IS NOT NULL THEN left(coalesce(
             s.meeting_time_override,
             CASE WHEN e.recurrence_rule ->> 'start_time' ~ '^\d{2}:\d{2}'
                  THEN substring(e.recurrence_rule ->> 'start_time' FROM '^\d{2}:\d{2}')::time END)::text, 5)
           END AS hora
      FROM yo
      JOIN public.taller_inscripciones i ON yo.id IN (i.persona_principal_id, i.companero_id)
      JOIN public.taller_ediciones e ON e.id = i.taller_id
      LEFT JOIN public.talleres t ON t.id = e.taller_id
      LEFT JOIN public.taller_grupos g ON g.id = i.grupo_id AND g.estado <> 'cancelado'
      LEFT JOIN LATERAL (
        SELECT s.fecha_programada, s.meeting_time_override
          FROM public.taller_sesiones s
         WHERE s.grupo_id = g.id AND s.estado = 'programada' AND s.fecha_programada >= public.talleres_hoy()
         ORDER BY s.fecha_programada, s.numero, s.id
         LIMIT 1
      ) s ON true
     WHERE i.estado IN ('pendiente', 'aprobado')
       AND i.unit_estado IS NULL
       AND public.talleres_estado_efectivo(e) NOT IN ('cerrado', 'cancelado')
  )
  SELECT jsonb_build_object(
    'talleres', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'inscripcion_id', x.inscripcion_id, 'taller', x.taller, 'edicion', x.edicion, 'estado', x.estado,
               'grupo', x.grupo, 'proxima_clase', x.proxima_clase, 'hora', x.hora)
             ORDER BY x.proxima_clase NULLS LAST, x.taller, x.inscripcion_id)
        FROM en_curso x), '[]'::jsonb),
    'certificados', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', c.id, 'taller', c.nombre_taller_snapshot, 'fecha', c.fecha_completitud)
             ORDER BY c.fecha_completitud DESC, c.id)
        FROM yo
        JOIN public.taller_certificados c ON c.persona_id = yo.id
       WHERE c.revocado_at IS NULL
         AND c.fecha_completitud >= now() - interval '30 days'), '[]'::jsonb));
$function$;

COMMENT ON FUNCTION public.talleres_mis_talleres_inicio() IS
  'T2 (talleres-rol, S1): the caller''s own talleres in progress (pendiente/aprobado, no unit_estado, edición not cerrado/cancelado) with grupo and next programada clase (fecha, hora), and their non-revoked certificates of the last 30 days. Home screen. Authenticated only.';

REVOKE ALL ON FUNCTION public.talleres_mis_talleres_inicio() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talleres_mis_talleres_inicio() TO authenticated;
