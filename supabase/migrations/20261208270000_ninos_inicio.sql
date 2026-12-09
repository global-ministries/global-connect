-- Niños on the home screen, per role: the caller's own service today and
-- counts only (odd/tasks/ninos-estudiantes-rol.md, T1, S1-S4).
--
-- Why: the home screen shows nothing of Niños today. The existing reads
-- (ninos_salon_estado, ninos_lista_salon, ninos_prechecks_pendientes,
-- ninos_en_vivo) return children's names, allergies and custody, and
-- ninos_voluntarios_planilla is VOLATILE and freezes the roster, so none can
-- feed the home screen (S4: only counts, never names, allergies or custody).
--
-- What (every function runs with definer rights, search_path '' and STABLE;
-- EXECUTE for authenticated only):
--   1. ninos_mi_servicio_hoy() (S1): the caller's Niños services today
--      (ninos_hoy): one row per active turno occurring today whose roster
--      (ninos_voluntarios_del_turno) calls one of the caller's servicios, with
--      the turno's hour (ninos_turno_hora_en), the salón of that service (the
--      ninos_voluntario_salon_dia row, else the habitual ninos_voluntario_salon;
--      salon_id NULL = «Anfitriones / mesa», as the planilla groups it) and the
--      servicio's rol label. Only the caller's own rows; nothing about children.
--   2. ninos_inicio_resumen(p_campus, p_turno) (S2-S4): counts only, per role
--      the caller holds, each derived with the existing helper (nothing widened):
--        - salones: every active salón with ninos_puede_ver_salon, for each
--          turno of its campus occurring today: niños dentro (as
--          ninos_lista_salon), con alertas (a child inside whose ficha has an
--          alert of alertasDeLista in lib/platform/ninos/salon.ts: alergias,
--          necesidades especiales, cambio de pañal, no merienda, sin fotos),
--          pre-check llegando (as ninos_salon_estado «esperados»: today, inside
--          the window, pending, not checked in, expected in this salón),
--          voluntarios esperados and presentes (as ninos_salon_voluntarios: the
--          roster whose effective salón is this one; called, and marked
--          presente).
--        - operador (a campus with an area the caller may operate,
--          ninos_puede_operar): per turno today, the entries of the desk's
--          «Llegando» (ninos_prechecks_pendientes: one per parent with a
--          pending child, plus each pending preregistro notice; window rule
--          included).
--        - coordinador (ninos_puede_configurar_algun_area_campus): per turno
--          today, the En vivo totals (adentro, salieron, esperados as
--          ninos_en_vivo) and voluntarios faltantes (per active salón of the
--          campus, the planilla's rule: needed = max(min_voluntarios,
--          ceil(children inside / ninos_por_voluntario)), none without a rule,
--          minus the volunteers marked presente); and turnos_sin_cubrir: the
--          occurrences of the campus turnos in the next 7 days (ninos_hoy + 1
--          to + 7) where some active salón with min_voluntarios > 0 has fewer
--          called volunteers (effective salón) than that minimum. The
--          children-per-volunteer part needs children inside, so it does not
--          apply ahead of time. p_turno does not filter this count.
--      A child for whom ninos_custodia_restringe(child, caller) is true is
--      left out of every count of children (also from the En vivo totals,
--      which ninos_en_vivo keeps). The children inside that size the
--      volunteers needed stay whole, as in the planilla: it is a count of
--      volunteers. p_campus and p_turno (NULL = all) narrow the scope; a
--      caller with no role inside it gets '{}'. The roster is read with
--      ninos_voluntarios_del_turno (STABLE): it never freezes a roster.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.ninos_inicio_resumen(uuid, uuid);
--   DROP FUNCTION IF EXISTS public.ninos_mi_servicio_hoy();

-- ── 1. the caller's service today ───────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_mi_servicio_hoy()
RETURNS TABLE (turno_id uuid, turno text, hora time, salon_id uuid, salon text, rol text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  WITH yo AS (
    SELECT public.ninos_usuario_actual() AS id, public.ninos_hoy() AS hoy
  ), turnos AS (
    SELECT t.id, t.nombre, t.orden, public.ninos_turno_hora_en(t.id, yo.hoy) AS hora, yo.hoy, yo.id AS yo
      FROM yo
      JOIN public.dream_team_turnos t ON t.activo
     WHERE yo.id IS NOT NULL
       -- Only campuses where the caller serves in Niños (the roster below decides).
       AND t.campus_id IN (SELECT q.campus_id
                             FROM public.ninos_voluntarios_equipos(NULL) q
                             JOIN public.dream_team_servicios sv ON sv.equipo_id = q.equipo_id
                            WHERE sv.persona_id = yo.id AND sv.estado = 'activo')
       AND public.ninos_turno_ocurre_en(t.id, yo.hoy)
  )
  SELECT t.id, t.nombre::text, t.hora, x.salon_id, s.nombre::text, ro.label::text
    FROM turnos t
    CROSS JOIN LATERAL public.ninos_voluntarios_del_turno(t.id, t.hoy) r
    JOIN public.dream_team_servicios sv ON sv.id = r.servicio_id AND sv.persona_id = t.yo
    LEFT JOIN public.ninos_voluntario_salon h ON h.servicio_id = r.servicio_id
    LEFT JOIN public.ninos_voluntario_salon_dia d
      ON d.servicio_id = r.servicio_id AND d.turno_id = t.id AND d.fecha = t.hoy
    CROSS JOIN LATERAL (SELECT CASE WHEN d.servicio_id IS NOT NULL THEN d.salon_id ELSE h.salon_id END AS salon_id) x
    LEFT JOIN public.ninos_salones s ON s.id = x.salon_id
    LEFT JOIN public.dream_team_roles ro ON ro.id = sv.rol_id
   WHERE r.esperado
   ORDER BY t.hora, t.orden, t.nombre, s.nombre;
$$;
REVOKE ALL ON FUNCTION public.ninos_mi_servicio_hoy() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_mi_servicio_hoy() TO authenticated;

-- ── 2. counts per role ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_inicio_resumen(p_campus uuid DEFAULT NULL, p_turno uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_hoy date := public.ninos_hoy();
  v_salones uuid[];
  v_operar uuid[];
  v_coordinar uuid[];
BEGIN
  IF v_yo IS NULL THEN
    RETURN '{}'::jsonb;
  END IF;

  -- The roles, each with its existing helper, inside the campus filter.
  WITH areas AS (
    SELECT DISTINCT s.campus_id, s.equipo_id FROM public.ninos_salones s
     WHERE s.activo AND (p_campus IS NULL OR s.campus_id = p_campus)
  ), ver AS (
    SELECT a.campus_id, a.equipo_id, public.ninos_puede_operar(a.equipo_id) AS operar
      FROM areas a
     WHERE public.ninos_puede_ver_salon(a.equipo_id)
  )
  SELECT coalesce((SELECT array_agg(s.id) FROM public.ninos_salones s JOIN ver v
                     ON v.campus_id = s.campus_id AND v.equipo_id = s.equipo_id
                    WHERE s.activo), '{}'::uuid[]),
         coalesce((SELECT array_agg(DISTINCT v.campus_id) FROM ver v WHERE v.operar), '{}'::uuid[]),
         coalesce((SELECT array_agg(c.campus_id) FROM (SELECT DISTINCT a.campus_id FROM areas a) c
                    WHERE public.ninos_puede_configurar_algun_area_campus(c.campus_id)), '{}'::uuid[])
    INTO v_salones, v_operar, v_coordinar;

  IF cardinality(v_salones) = 0 AND cardinality(v_operar) = 0 AND cardinality(v_coordinar) = 0 THEN
    RETURN '{}'::jsonb;
  END IF;

  RETURN (
    WITH turnos AS (
      -- The turnos of today in the caller's campuses.
      SELECT t.id, t.campus_id, t.nombre, t.orden, public.ninos_turno_hora_en(t.id, v_hoy) AS hora,
             public.ninos_precheck_en_ventana(t.id) AS ventana
        FROM public.dream_team_turnos t
       WHERE t.activo AND (p_turno IS NULL OR t.id = p_turno)
         AND (t.campus_id IN (SELECT s.campus_id FROM public.ninos_salones s WHERE s.id = ANY (v_salones))
              OR t.campus_id = ANY (v_coordinar))
         AND public.ninos_turno_ocurre_en(t.id, v_hoy)
    ), visitas AS (
      SELECT c.salon_id, c.turno_id, c.campus_id, c.salida_at,
             public.ninos_custodia_restringe(c.nino_id, v_yo) AS oculto,
             (coalesce(f.alergias, '') <> '' OR coalesce(f.necesidades_especiales, '') <> ''
              OR f.cambio_panal IS TRUE OR f.puede_comer IS FALSE OR f.autoriza_imagen IS FALSE) AS alerta
        FROM public.ninos_checkins c
        JOIN turnos t ON t.id = c.turno_id
        LEFT JOIN public.ninos_fichas f ON f.usuario_id = c.nino_id
       WHERE c.fecha = v_hoy
    ), pendientes AS (
      -- Pending pre-checks inside the window and not checked in (the desk's and the salón's rule).
      SELECT p.nino_id, p.turno_id, p.solicitado_por, public.ninos_custodia_restringe(p.nino_id, v_yo) AS oculto
        FROM public.ninos_prechecks p
        JOIN turnos t ON t.id = p.turno_id AND t.ventana
       WHERE p.fecha = v_hoy AND p.estado = 'pendiente'
         AND NOT EXISTS (SELECT 1 FROM public.ninos_checkins c
                          WHERE c.nino_id = p.nino_id AND c.turno_id = p.turno_id AND c.fecha = p.fecha)
    ), roster AS (
      -- Each roster volunteer with the effective salón of the service (day row, else habitual).
      SELECT t.id AS turno_id, r.esperado,
             CASE WHEN d.servicio_id IS NOT NULL THEN d.salon_id ELSE h.salon_id END AS salon_id,
             EXISTS (SELECT 1 FROM public.dream_team_asistencias a
                      WHERE a.servicio_id = r.servicio_id AND a.turno_id = t.id AND a.fecha = v_hoy
                        AND a.estado = 'presente') AS presente
        FROM turnos t
        CROSS JOIN LATERAL public.ninos_voluntarios_del_turno(t.id, v_hoy) r
        LEFT JOIN public.ninos_voluntario_salon h ON h.servicio_id = r.servicio_id
        LEFT JOIN public.ninos_voluntario_salon_dia d
          ON d.servicio_id = r.servicio_id AND d.turno_id = t.id AND d.fecha = v_hoy
    )
    SELECT jsonb_build_object('fecha', v_hoy)
      || CASE WHEN cardinality(v_salones) > 0 THEN jsonb_build_object('salones', coalesce((
           SELECT jsonb_agg(jsonb_build_object(
                    'salon_id', s.id, 'salon', s.nombre, 'campus_id', s.campus_id,
                    'turno_id', t.id, 'turno', t.nombre, 'hora', t.hora,
                    'ninos_dentro', (SELECT count(*) FROM visitas v
                                      WHERE v.salon_id = s.id AND v.turno_id = t.id AND v.salida_at IS NULL
                                        AND NOT v.oculto),
                    'con_alertas', (SELECT count(*) FROM visitas v
                                     WHERE v.salon_id = s.id AND v.turno_id = t.id AND v.salida_at IS NULL
                                       AND NOT v.oculto AND v.alerta),
                    'precheck_llegando', (SELECT count(*) FROM pendientes p
                                           WHERE p.turno_id = t.id AND NOT p.oculto
                                             AND public.ninos_salon_esperado(p.nino_id, s.campus_id, v_hoy) = s.id),
                    'voluntarios_esperados', (SELECT count(*) FROM roster r
                                               WHERE r.turno_id = t.id AND r.salon_id = s.id AND r.esperado),
                    'voluntarios_presentes', (SELECT count(*) FROM roster r
                                               WHERE r.turno_id = t.id AND r.salon_id = s.id AND r.presente))
                  ORDER BY t.hora, t.orden, t.nombre, s.orden, s.nombre, s.id)
             FROM public.ninos_salones s
             JOIN turnos t ON t.campus_id = s.campus_id
            WHERE s.id = ANY (v_salones)), '[]'::jsonb))
         ELSE '{}'::jsonb END
      || CASE WHEN cardinality(v_operar) > 0 THEN jsonb_build_object('operador', jsonb_build_object('prechecks', coalesce((
           SELECT jsonb_agg(jsonb_build_object(
                    'campus_id', t.campus_id, 'turno_id', t.id, 'turno', t.nombre, 'hora', t.hora,
                    'pendientes',
                      (SELECT count(DISTINCT p.solicitado_por) FROM pendientes p
                        WHERE p.turno_id = t.id AND NOT p.oculto)
                      + (SELECT count(*) FROM public.ninos_preregistro_avisos a
                           JOIN public.ninos_preregistros r ON r.id = a.preregistro_id AND r.campus_id = t.campus_id
                          WHERE t.ventana AND a.turno_id = t.id AND a.fecha = v_hoy AND r.estado = 'pendiente'))
                  ORDER BY t.hora, t.orden, t.nombre, t.id)
             FROM turnos t
            WHERE t.campus_id = ANY (v_operar)), '[]'::jsonb)))
         ELSE '{}'::jsonb END
      || CASE WHEN cardinality(v_coordinar) > 0 THEN jsonb_build_object('coordinador', jsonb_build_object(
           'en_vivo', coalesce((
             SELECT jsonb_agg(jsonb_build_object(
                      'campus_id', t.campus_id, 'turno_id', t.id, 'turno', t.nombre, 'hora', t.hora,
                      'adentro', (SELECT count(*) FROM visitas v
                                   WHERE v.turno_id = t.id AND v.campus_id = t.campus_id AND v.salida_at IS NULL
                                     AND NOT v.oculto),
                      'salieron', (SELECT count(*) FROM visitas v
                                    WHERE v.turno_id = t.id AND v.campus_id = t.campus_id AND v.salida_at IS NOT NULL
                                      AND NOT v.oculto),
                      'esperados', (SELECT count(*) FROM pendientes p WHERE p.turno_id = t.id AND NOT p.oculto),
                      'voluntarios_faltantes', (
                        SELECT coalesce(sum(greatest(0,
                                 greatest(s.min_voluntarios,
                                          CASE WHEN s.ninos_por_voluntario > 0
                                               THEN ceil((SELECT count(*) FROM visitas v
                                                           WHERE v.salon_id = s.id AND v.turno_id = t.id
                                                             AND v.salida_at IS NULL)::numeric
                                                         / s.ninos_por_voluntario)::int
                                               ELSE 0 END)
                                 - (SELECT count(*) FROM roster r
                                     WHERE r.turno_id = t.id AND r.salon_id = s.id AND r.presente))), 0)::int
                          FROM public.ninos_salones s
                         WHERE s.campus_id = t.campus_id AND s.activo
                           AND (s.min_voluntarios > 0 OR s.ninos_por_voluntario > 0)))
                    ORDER BY t.hora, t.orden, t.nombre, t.id)
               FROM turnos t
              WHERE t.campus_id = ANY (v_coordinar)), '[]'::jsonb),
           'turnos_sin_cubrir', (
             WITH ocurrencias AS (
               SELECT t.id AS turno_id, t.campus_id, v_hoy + g.i AS fecha
                 FROM public.dream_team_turnos t
                 CROSS JOIN generate_series(1, 7) AS g(i)
                WHERE t.activo AND t.campus_id = ANY (v_coordinar)
                  AND public.ninos_turno_ocurre_en(t.id, v_hoy + g.i)
             ), llamados AS (
               SELECT o.turno_id, o.fecha,
                      CASE WHEN d.servicio_id IS NOT NULL THEN d.salon_id ELSE h.salon_id END AS salon_id
                 FROM ocurrencias o
                 CROSS JOIN LATERAL public.ninos_voluntarios_del_turno(o.turno_id, o.fecha) r
                 LEFT JOIN public.ninos_voluntario_salon h ON h.servicio_id = r.servicio_id
                 LEFT JOIN public.ninos_voluntario_salon_dia d
                   ON d.servicio_id = r.servicio_id AND d.turno_id = o.turno_id AND d.fecha = o.fecha
                WHERE r.esperado
             )
             SELECT count(*) FROM ocurrencias o
              WHERE EXISTS (SELECT 1 FROM public.ninos_salones s
                             WHERE s.campus_id = o.campus_id AND s.activo AND s.min_voluntarios > 0
                               AND (SELECT count(*) FROM llamados l
                                     WHERE l.turno_id = o.turno_id AND l.fecha = o.fecha AND l.salon_id = s.id)
                                   < s.min_voluntarios))))
         ELSE '{}'::jsonb END
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_inicio_resumen(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_inicio_resumen(uuid, uuid) TO authenticated;
