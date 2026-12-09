-- A former member of a Grupo de Vida, or a member of a group that is over,
-- sees only the group's summary (odd/tasks/gdv-lider-miembro.md, T0, S5, L3).
--
-- What was wrong: obtener_detalle_grupo lets in whoever puede_ver_grupo lets
-- in, and puede_ver_grupo accepts ANY grupo_miembros row of the person, also
-- one with fecha_salida set (20261003120000_ayudantes_persona_sesion.sql, the
-- last EXISTS of puede_ver_grupo). So a person who left a group kept receiving
-- the host address with its coordinates, the private notes, the meeting day
-- and hour, and the email and phone of every current member. A member of a
-- group whose temporada ended, or of an inactive or eliminado group, kept
-- receiving the same.
--
-- What changes (only obtener_detalle_grupo; puede_ver_grupo is not touched,
-- other features rely on it):
--   * "Summary only": the caller is not admin, pastor or director general, is
--     not the director de etapa assigned to the group (director_etapa_grupos,
--     the rule of puede_ver_grupo and puede_editar_grupo), has at least one
--     grupo_miembros row in the group, none of them with rol 'Líder' (a Líder
--     row, current or past, keeps the full answer, L3), and either
--       - none of the rows is current (current = fecha_salida IS NULL AND
--         COALESCE(estado, 'activo') = 'activo', the rule of
--         puede_editar_grupo and the derived roles), or
--       - the group is over: eliminado, or estado_temporal 'pasado' as
--         obtener_grupos_para_usuario computes it
--         (20261002100000_definer_identidad_lecturas_grupos.sql:509-513: not
--         'futuro' = fecha_inicio > CURRENT_DATE, and not 'actual' = activo
--         AND fecha_inicio <= CURRENT_DATE AND fecha_fin >= CURRENT_DATE; so a
--         temporada that ended or an inactive group).
--   * For that caller the answer keeps every key, with dia_reunion,
--     hora_reunion, notas_privadas and direccion set to null, and miembros
--     reduced to the group's current Líderes with id, nombre, apellido and rol
--     only (no email, telefono or foto_perfil_url). id, nombre, segmento,
--     temporada, activo, puede_gestionar_miembros and rol_en_grupo are as
--     before.
--   * Everybody else (Líderes of the group, current or past; current members
--     of a group that is not over; admin, pastor, director general, the
--     assigned director de etapa; callers who see the group with no
--     grupo_miembros row) gets exactly the previous answer: the query that
--     builds it is the previous text.
--   * search_path is now empty (every object in the body is schema-qualified).
--     Signature, return type, STABLE, the definer flag, owner, identity guard
--     and grants are unchanged; the grants are restated at the end.
--
-- Rollback: recreate obtener_detalle_grupo from
-- 20261002100000_definer_identidad_lecturas_grupos.sql.

CREATE OR REPLACE FUNCTION public.obtener_detalle_grupo(p_auth_id uuid, p_grupo_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  -- auth.role() uses the legacy per-claim request.jwt.claim.role when it is
  -- set and otherwise the role inside the JSON request.jwt.claims, so both
  -- PostgREST generations are covered.
  v_request_role text := auth.role();
  internal_user_id uuid;
  is_superior boolean := false;
  -- The group is over (eliminado or estado_temporal 'pasado').
  v_grupo_pasado boolean := false;
  -- The caller gets only the summary.
  v_solo_resumen boolean := false;
  result jsonb;
BEGIN
  -- The caller is the person in the session; only service_role may act for
  -- somebody else.
  IF coalesce(v_request_role, '') <> 'service_role'
     AND (auth.uid() IS NULL OR p_auth_id IS DISTINCT FROM auth.uid()) THEN
    RETURN NULL;
  END IF;

  -- Mapear auth_id al id interno del usuario
  IF p_auth_id IS NOT NULL THEN
    SELECT u.id INTO internal_user_id FROM public.usuarios u WHERE u.auth_id = p_auth_id;
    IF internal_user_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.usuario_roles ur
        JOIN public.roles_sistema rs ON ur.rol_id = rs.id
        WHERE ur.usuario_id = internal_user_id AND rs.nombre_interno IN ('admin','pastor','director-general')
      ) INTO is_superior;
    END IF;
  END IF;

  -- Validación de visibilidad
  IF NOT (is_superior OR public.puede_ver_grupo(internal_user_id, p_grupo_id) = true) THEN
    RETURN NULL;
  END IF;

  -- estado_temporal 'pasado' of obtener_grupos_para_usuario, or eliminado.
  SELECT (NOT (t.fecha_inicio > CURRENT_DATE)
          AND NOT (g.activo = true AND t.fecha_inicio <= CURRENT_DATE AND t.fecha_fin >= CURRENT_DATE))
         OR g.eliminado
    INTO v_grupo_pasado
  FROM public.grupos g
  JOIN public.temporadas t ON t.id = g.temporada_id
  WHERE g.id = p_grupo_id;

  -- A member who is not a Líder of the group gets only the summary when the
  -- membership is over or the group is over; the group's director de etapa
  -- keeps the full answer.
  v_solo_resumen := NOT is_superior
    AND EXISTS (
      SELECT 1 FROM public.grupo_miembros gm
      WHERE gm.grupo_id = p_grupo_id AND gm.usuario_id = internal_user_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.grupo_miembros gm
      WHERE gm.grupo_id = p_grupo_id AND gm.usuario_id = internal_user_id
        AND gm.rol = 'Líder'
    )
    AND (
      COALESCE(v_grupo_pasado, false)
      OR NOT EXISTS (
        SELECT 1 FROM public.grupo_miembros gm
        WHERE gm.grupo_id = p_grupo_id AND gm.usuario_id = internal_user_id
          AND gm.fecha_salida IS NULL
          AND COALESCE(gm.estado, 'activo') = 'activo'
      )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.director_etapa_grupos deg
      JOIN public.segmento_lideres sl ON sl.id = deg.director_etapa_id
      WHERE deg.grupo_id = p_grupo_id
        AND sl.usuario_id = internal_user_id
        AND sl.tipo_lider = 'director_etapa'
    );

  SELECT jsonb_build_object(
    'id', g.id,
    'nombre', g.nombre,
    'segmento_id', g.segmento_id,
    'temporada_id', g.temporada_id,
    'segmento_nombre', s.nombre,
    'temporada_nombre', t.nombre,
    'dia_reunion', g.dia_reunion,
    'hora_reunion', g.hora_reunion,
    'activo', g.activo,
    'notas_privadas', g.notas_privadas,
    'direccion', CASE WHEN d.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', d.id,
      'calle', d.calle,
      'barrio', d.barrio,
      'codigo_postal', d.codigo_postal,
      'referencia', d.referencia,
      'latitud', d.latitud,
      'longitud', d.longitud,
      'parroquia', CASE WHEN pa.id IS NULL THEN NULL ELSE jsonb_build_object('id', pa.id, 'nombre', pa.nombre) END
    ) END,
    'miembros', COALESCE(miembros_data.lista, '[]'::jsonb),
    'puede_gestionar_miembros', public.puede_gestionar_miembros(p_auth_id, p_grupo_id),
    'rol_en_grupo', (
      SELECT gm.rol FROM public.grupo_miembros gm
      WHERE gm.grupo_id = g.id AND gm.usuario_id = internal_user_id
        AND gm.fecha_salida IS NULL
      LIMIT 1
    )
  )
  INTO result
  FROM public.grupos g
  LEFT JOIN public.segmentos s ON s.id = g.segmento_id
  LEFT JOIN public.temporadas t ON t.id = g.temporada_id
  LEFT JOIN public.direcciones d ON d.id = g.direccion_anfitrion_id
  LEFT JOIN public.parroquias pa ON pa.id = d.parroquia_id
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', u.id,
        'nombre', u.nombre,
        'apellido', u.apellido,
        'email', u.email,
        'telefono', u.telefono,
        'rol', gm.rol,
        'foto_perfil_url', u.foto_perfil_url
      )
      ORDER BY 
        CASE WHEN gm.rol = 'Líder' THEN 1 
             WHEN gm.rol = 'Colíder' THEN 2 
             ELSE 3 END,
        COALESCE(
          LEAST(u.id, (
            SELECT CASE 
              WHEN ru.usuario1_id = u.id THEN ru.usuario2_id 
              ELSE ru.usuario1_id 
            END
            FROM public.relaciones_usuarios ru
            WHERE ru.tipo_relacion = 'conyuge'
              AND (ru.usuario1_id = u.id OR ru.usuario2_id = u.id)
              AND EXISTS (
                SELECT 1 FROM public.grupo_miembros gm2
                WHERE gm2.grupo_id = g.id
                  AND gm2.fecha_salida IS NULL
                  AND gm2.usuario_id = CASE 
                    WHEN ru.usuario1_id = u.id THEN ru.usuario2_id 
                    ELSE ru.usuario1_id 
                  END
              )
            LIMIT 1
          )),
          u.id
        ),
        CASE WHEN u.genero = 'Masculino' THEN 1 
             WHEN u.genero = 'Femenino' THEN 2 
             ELSE 3 END,
        u.nombre, 
        u.apellido
    ) AS lista
    FROM public.grupo_miembros gm
    JOIN public.usuarios u ON u.id = gm.usuario_id
    WHERE gm.grupo_id = g.id
      AND gm.fecha_salida IS NULL
  ) miembros_data ON TRUE
  WHERE g.id = p_grupo_id;

  -- Summary: no place, meeting time, private notes or member contacts; of the
  -- members, only who leads the group today, by name.
  IF v_solo_resumen THEN
    result := result || jsonb_build_object(
      'dia_reunion', NULL,
      'hora_reunion', NULL,
      'notas_privadas', NULL,
      'direccion', NULL,
      'miembros', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object('id', u.id, 'nombre', u.nombre, 'apellido', u.apellido, 'rol', gm.rol)
          ORDER BY u.nombre, u.apellido, u.id
        )
        FROM public.grupo_miembros gm
        JOIN public.usuarios u ON u.id = gm.usuario_id
        WHERE gm.grupo_id = p_grupo_id
          AND gm.fecha_salida IS NULL
          AND gm.rol = 'Líder'
      ), '[]'::jsonb)
    );
  END IF;

  RETURN result;
END;
$function$;

REVOKE ALL ON FUNCTION public.obtener_detalle_grupo(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.obtener_detalle_grupo(uuid, uuid) TO authenticated, service_role;
