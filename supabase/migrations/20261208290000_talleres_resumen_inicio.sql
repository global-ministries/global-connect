-- Talleres on the home screen, per role: counts only, scoped by the
-- existing authority (odd/tasks/talleres-rol.md, T1, S2 and S3).
--
-- Why: the home shows only «Explorar talleres». The líder has no read that
-- says how many classes still need attendance or whether the report is
-- unsigned, and coordination has no aggregate of its inbox (the
-- /talleres/pendientes loaders return rows with names, capped at 50, and
-- nothing counts aprobados sin grupo or ediciones abiertas). Both reads
-- below return counts and ids only: never a participant's name.
--
-- What (both run with definer rights, search_path '' and STABLE; EXECUTE
-- for authenticated only):
--   1. talleres_mi_liderazgo_resumen() (S2): a jsonb array, one object per
--      ACTIVE grupo (taller_grupos.estado = 'activo') the caller leads.
--      «Leads» is decided by talleres_rol_en_grupo(grupo) = 'lider', the
--      helper talleres_registrar_asistencia / talleres_cerrar_clase /
--      talleres_enviar_reporte use (nothing widened: a voluntario of the
--      grupo, or a coordinator by capability, is not listed). Per grupo:
--        - proxima_clase: the earliest taller_sesiones.fecha_programada on
--          or after talleres_hoy() of a clase still open (estado not
--          cerrada / cancelada); null when none.
--        - participantes: inscripciones aprobado placed in the grupo (the
--          ocupación rule of loadGruposInstanciados).
--        - asistencias_pendientes: clases dated BEFORE talleres_hoy() still
--          open (estado programada or en_curso): the grupo screen keeps
--          «Pasar lista» on every clase that is not cerrada, and
--          talleres_enviar_reporte counts exactly these as CLASES_ABIERTAS.
--          Today's clase is the próxima clase, not yet pending.
--        - reportes_sin_firmar: 1 when the grupo's latest taller_reportes
--          row (loadEquipoReporte's pick: created_at desc) is borrador or
--          reabierto (L3: not sent yet), else 0.
--      Not a líder of any active grupo: '[]'.
--   2. talleres_pendientes_resumen() (S3): one jsonb object of counts for
--      the caller's tree scope. Scope = the equipos where the caller holds
--      talleres_crecimiento.coordinator.read, .director.read or
--      .admin.manage through auth_has_talleres_capability_scoped (grant on
--      the equipo or an ancestor, or experience-wide): the non-personal
--      branches of taller_inscripciones_select and
--      taller_solicitudes_retiro_select, which feed the
--      /talleres/pendientes inbox. Each row is placed with the equipo its
--      own policy uses: the cohorte's (talleres_equipo_de_cohorte /
--      talleres_equipo_de_grupo), the solicitud's
--      (talleres_equipo_de_solicitud) or the taller's for an edición
--      (talleres_equipo_de_edicion).
--        - inscripciones_por_aprobar: inscripciones pendiente (the inbox
--          filter).
--        - retiros_pendientes: taller_solicitudes_retiro pendiente.
--        - aprobados_sin_grupo: inscripciones aprobado with grupo_id null
--          in an edición whose talleres_estado_efectivo is abierto or
--          en_curso.
--        - ediciones_abiertas: ediciones whose talleres_estado_efectivo is
--          abierto.
--        - reportes_por_revisar: grupos whose latest reporte is enviado
--          (what coordination closes or reopens).
--        - por_taller: the same five counts per taller (id and nombre),
--          only talleres with at least one, ordered by nombre.
--      No such capability over any taller: '{}'.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.talleres_pendientes_resumen();
--   DROP FUNCTION IF EXISTS public.talleres_mi_liderazgo_resumen();

-- ── 1. the líder's grupos ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.talleres_mi_liderazgo_resumen()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  WITH hoy AS (
    SELECT public.talleres_hoy() AS d
  ), candidatos AS (
    SELECT DISTINCT a.grupo_id
      FROM public.taller_grupo_asignaciones a
      JOIN public.usuarios u ON u.id = a.persona_id
     WHERE u.auth_id = auth.uid()
       AND a.activo
  ), grupos AS (
    SELECT g.id, g.nombre, c.taller_id AS edicion_id, e.nombre_snapshot AS edicion_nombre,
           t.id AS taller_id, t.nombre AS taller_nombre, t.slug AS taller_slug
      FROM candidatos k
      JOIN public.taller_grupos g ON g.id = k.grupo_id
      JOIN public.talleres_crecimiento_cohortes c ON c.id = g.cohorte_id
      LEFT JOIN public.taller_ediciones e ON e.id = c.taller_id
      LEFT JOIN public.talleres t ON t.id = e.taller_id
     WHERE g.estado = 'activo'
       AND public.talleres_rol_en_grupo(g.id) = 'lider'
  ), filas AS (
    SELECT g.*,
           (SELECT min(s.fecha_programada)
              FROM public.taller_sesiones s, hoy
             WHERE s.grupo_id = g.id
               AND s.estado NOT IN ('cerrada', 'cancelada')
               AND s.fecha_programada >= hoy.d) AS proxima_clase,
           (SELECT count(*)::int
              FROM public.taller_inscripciones i
             WHERE i.grupo_id = g.id
               AND i.estado = 'aprobado') AS participantes,
           (SELECT count(*)::int
              FROM public.taller_sesiones s, hoy
             WHERE s.grupo_id = g.id
               AND s.estado NOT IN ('cerrada', 'cancelada')
               AND s.fecha_programada < hoy.d) AS asistencias_pendientes,
           (SELECT count(*)::int
              FROM (SELECT r.estado
                      FROM public.taller_reportes r
                     WHERE r.grupo_id = g.id
                     ORDER BY r.created_at DESC, r.id DESC
                     LIMIT 1) ultimo
             WHERE ultimo.estado IN ('borrador', 'reabierto')) AS reportes_sin_firmar
      FROM grupos g
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'grupo_id', f.id,
        'grupo_nombre', f.nombre,
        'taller_id', f.taller_id,
        'taller_nombre', f.taller_nombre,
        'taller_slug', f.taller_slug,
        'edicion_id', f.edicion_id,
        'edicion_nombre', f.edicion_nombre,
        'proxima_clase', f.proxima_clase,
        'participantes', f.participantes,
        'asistencias_pendientes', f.asistencias_pendientes,
        'reportes_sin_firmar', f.reportes_sin_firmar
      )
      ORDER BY f.proxima_clase NULLS LAST, f.taller_nombre, f.nombre, f.id
    ),
    '[]'::jsonb
  )
    FROM filas f;
$$;

REVOKE ALL ON FUNCTION public.talleres_mi_liderazgo_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talleres_mi_liderazgo_resumen() TO authenticated;

-- ── 2. coordination's pending counts ────────────────────────────────

CREATE OR REPLACE FUNCTION public.talleres_pendientes_resumen()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  WITH alcance AS MATERIALIZED (
    -- Every equipo a taller, edición or cohorte can be placed on (NULL
    -- included: only an experience-wide grant reaches it, as in the
    -- policies), kept when the caller's capability reaches it.
    SELECT x.equipo_id
      FROM (SELECT t.dream_team_equipo_id AS equipo_id FROM public.talleres t
            UNION
            SELECT c.dream_team_equipo_id FROM public.talleres_crecimiento_cohortes c
            UNION
            SELECT NULL::uuid) x
     WHERE public.auth_has_talleres_capability_scoped('talleres_crecimiento.coordinator.read', x.equipo_id)
        OR public.auth_has_talleres_capability_scoped('talleres_crecimiento.director.read', x.equipo_id)
        OR public.auth_has_talleres_capability_scoped('talleres_crecimiento.admin.manage', x.equipo_id)
  ), items AS (
    SELECT e.taller_id, 'inscripciones_por_aprobar'::text AS clave
      FROM public.taller_inscripciones i
      JOIN public.talleres_crecimiento_cohortes c ON c.id = i.cohorte_id
      LEFT JOIN public.taller_ediciones e ON e.id = i.taller_id
     WHERE i.estado = 'pendiente'
       AND EXISTS (SELECT 1 FROM alcance a WHERE a.equipo_id IS NOT DISTINCT FROM c.dream_team_equipo_id)
    UNION ALL
    SELECT e.taller_id, 'aprobados_sin_grupo'
      FROM public.taller_inscripciones i
      JOIN public.talleres_crecimiento_cohortes c ON c.id = i.cohorte_id
      JOIN public.taller_ediciones e ON e.id = i.taller_id
     WHERE i.estado = 'aprobado'
       AND i.grupo_id IS NULL
       AND public.talleres_estado_efectivo(e) IN ('abierto', 'en_curso')
       AND EXISTS (SELECT 1 FROM alcance a WHERE a.equipo_id IS NOT DISTINCT FROM c.dream_team_equipo_id)
    UNION ALL
    SELECT coalesce(ei.taller_id, eg.taller_id), 'retiros_pendientes'
      FROM public.taller_solicitudes_retiro s
      LEFT JOIN public.taller_inscripciones i ON i.id = s.inscripcion_id
      LEFT JOIN public.taller_ediciones ei ON ei.id = i.taller_id
      LEFT JOIN public.taller_grupo_asignaciones ga ON ga.id = s.grupo_asignacion_id
      LEFT JOIN public.taller_grupos g ON g.id = ga.grupo_id
      LEFT JOIN public.talleres_crecimiento_cohortes cg ON cg.id = g.cohorte_id
      LEFT JOIN public.taller_ediciones eg ON eg.id = cg.taller_id
     WHERE s.estado = 'pendiente'
       AND EXISTS (SELECT 1 FROM alcance a
                    WHERE a.equipo_id IS NOT DISTINCT FROM
                          public.talleres_equipo_de_solicitud(s.inscripcion_id, s.grupo_asignacion_id))
    UNION ALL
    SELECT t.id, 'ediciones_abiertas'
      FROM public.taller_ediciones e
      JOIN public.talleres t ON t.id = e.taller_id
     WHERE public.talleres_estado_efectivo(e) = 'abierto'
       AND EXISTS (SELECT 1 FROM alcance a WHERE a.equipo_id IS NOT DISTINCT FROM t.dream_team_equipo_id)
    UNION ALL
    SELECT e.taller_id, 'reportes_por_revisar'
      FROM (SELECT DISTINCT ON (r.grupo_id) r.grupo_id, r.estado
              FROM public.taller_reportes r
             ORDER BY r.grupo_id, r.created_at DESC, r.id DESC) r
      JOIN public.taller_grupos g ON g.id = r.grupo_id
      JOIN public.talleres_crecimiento_cohortes c ON c.id = g.cohorte_id
      LEFT JOIN public.taller_ediciones e ON e.id = c.taller_id
     WHERE r.estado = 'enviado'
       AND EXISTS (SELECT 1 FROM alcance a WHERE a.equipo_id IS NOT DISTINCT FROM c.dream_team_equipo_id)
  ), por_taller AS (
    SELECT t.id, t.nombre,
           count(*) FILTER (WHERE it.clave = 'inscripciones_por_aprobar')::int AS inscripciones_por_aprobar,
           count(*) FILTER (WHERE it.clave = 'retiros_pendientes')::int AS retiros_pendientes,
           count(*) FILTER (WHERE it.clave = 'aprobados_sin_grupo')::int AS aprobados_sin_grupo,
           count(*) FILTER (WHERE it.clave = 'ediciones_abiertas')::int AS ediciones_abiertas,
           count(*) FILTER (WHERE it.clave = 'reportes_por_revisar')::int AS reportes_por_revisar
      FROM items it
      JOIN public.talleres t ON t.id = it.taller_id
     GROUP BY t.id, t.nombre
  )
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM alcance) THEN '{}'::jsonb
    ELSE jsonb_build_object(
      'inscripciones_por_aprobar', (SELECT count(*)::int FROM items WHERE clave = 'inscripciones_por_aprobar'),
      'retiros_pendientes', (SELECT count(*)::int FROM items WHERE clave = 'retiros_pendientes'),
      'aprobados_sin_grupo', (SELECT count(*)::int FROM items WHERE clave = 'aprobados_sin_grupo'),
      'ediciones_abiertas', (SELECT count(*)::int FROM items WHERE clave = 'ediciones_abiertas'),
      'reportes_por_revisar', (SELECT count(*)::int FROM items WHERE clave = 'reportes_por_revisar'),
      'por_taller', coalesce(
        (SELECT jsonb_agg(
                  jsonb_build_object(
                    'taller_id', p.id,
                    'taller_nombre', p.nombre,
                    'inscripciones_por_aprobar', p.inscripciones_por_aprobar,
                    'retiros_pendientes', p.retiros_pendientes,
                    'aprobados_sin_grupo', p.aprobados_sin_grupo,
                    'ediciones_abiertas', p.ediciones_abiertas,
                    'reportes_por_revisar', p.reportes_por_revisar
                  )
                  ORDER BY p.nombre, p.id)
           FROM por_taller p),
        '[]'::jsonb)
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.talleres_pendientes_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talleres_pendientes_resumen() TO authenticated;
