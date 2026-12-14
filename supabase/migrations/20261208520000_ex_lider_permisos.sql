-- A former Líder of a Grupo de Vida no longer reads the group's manual address
-- nor manages its members (odd/tasks/pendientes-tecnicos.md, T1, S2).
--
-- What was wrong:
--   1. puede_ver_direccion (20261031100000_campus_pastor_global.sql) gives the
--      group's manual address (grupos.direccion_anfitrion_id) to whoever
--      puede_ver_grupo lets in, and puede_ver_grupo
--      (20261003120000_ayudantes_persona_sesion.sql) accepts ANY grupo_miembros
--      row of the person: one with fecha_salida set, one with estado
--      'inactivo', or one in a group whose temporada ended.
--   2. puede_gestionar_miembros (20261002120000_definer_identidad_predicados.sql)
--      lets in any grupo_miembros row with rol 'Líder', with the same holes.
--
-- What changes (only these two functions; puede_ver_grupo is not touched,
-- other features rely on it):
--   * A link counts only when it is current: fecha_salida IS NULL and
--     COALESCE(estado, 'activo') = 'activo' (the rule of puede_editar_grupo
--     and the derived roles), in a group that is not over. "Over" is the rule
--     obtener_detalle_grupo already uses to hide the manual address
--     (20261208170000_gdv_ex_miembro_resumen.sql): eliminado, or estado_temporal
--     'pasado' (not future = fecha_inicio <= CURRENT_DATE, and not current =
--     NOT (activo AND fecha_fin >= CURRENT_DATE)). A group of a future
--     temporada is not over, so its Líder keeps both permissions.
--   * puede_gestionar_miembros: the Líder branch requires that current link.
--     admin, pastor, director general and director de etapa: unchanged
--     (es_superior plus puede_ver_grupo).
--   * puede_ver_direccion, group branch: still puede_ver_grupo, and when the
--     caller reached the group only through its member branch (not pastor,
--     not director general, not the director de etapa assigned to the group)
--     the caller also needs a current link of any rol (Líder, Colíder,
--     Miembro). So a former Colíder or Miembro loses the address too: the
--     same hole. admin (returns before), pastor, director general (inside
--     puede_ver_grupo it is gdv_dg_ve_grupo), the assigned director de etapa
--     and the person and familia branches: unchanged.
--   * Signatures, return types, language, volatility (puede_ver_direccion
--     STABLE, puede_gestionar_miembros VOLATILE), the definer flag,
--     search_path 'public', identity guards and grants: unchanged; grants
--     restated at the end.
--   * obtener_detalle_grupo (20261208170000_gdv_ex_miembro_resumen.sql) also
--     handed the full answer (manual address, private notes, meeting day and
--     hour, members with email and phone) to a Líder row, current or past
--     (its L3). Now the Líder exception to the summary needs a current link
--     in a group that is not over, so a former Líder, an inactive Líder or
--     the Líder of a group that is over gets only the summary, like any
--     former member (decision: «Sí, que vea solo el resumen»). The summary
--     already applies only without such a link, so the Líder exception is
--     dropped: with a current link in a group that is not over nobody gets
--     the summary. And 'direccion' is null unless the caller is admin,
--     pastor or director general (is_superior), the director de etapa
--     assigned to the group, or has a current link (any rol) in a group that
--     is not over (the rule above; v_grupo_pasado is that same rule). Every
--     other key, the summary shape, the visibility check, signature, STABLE,
--     the definer flag, search_path '' and grants: the previous text; grants
--     restated. puede_gestionar_miembros in its payload is the function
--     fixed here.
--
-- Rollback: recreate puede_ver_direccion from
-- 20261031100000_campus_pastor_global.sql, puede_gestionar_miembros from
-- 20261002120000_definer_identidad_predicados.sql and obtener_detalle_grupo
-- from 20261208170000_gdv_ex_miembro_resumen.sql.

CREATE OR REPLACE FUNCTION public.puede_ver_direccion(p_direccion_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_auth uuid := auth.uid();
  v_me uuid;
  v_es_pastor boolean := false;
  v_es_dg boolean := false;
  v_es_de boolean := false;
BEGIN
  IF v_auth IS NULL OR p_direccion_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT u.id INTO v_me FROM public.usuarios u WHERE u.auth_id = v_auth;
  IF v_me IS NULL THEN
    RETURN false;
  END IF;

  -- Only admin reads every address; pastor reaches one through a person or a
  -- group below.
  IF EXISTS (SELECT 1 FROM public.usuario_roles ur
               JOIN public.roles_sistema rs ON rs.id = ur.rol_id
              WHERE ur.usuario_id = v_me
                AND rs.nombre_interno = 'admin') THEN
    RETURN true;
  END IF;

  SELECT COALESCE(bool_or(rs.nombre_interno = 'pastor'), false),
         COALESCE(bool_or(rs.nombre_interno = 'director-general'), false),
         COALESCE(bool_or(rs.nombre_interno = 'director-etapa'), false)
    INTO v_es_pastor, v_es_dg, v_es_de
    FROM public.usuario_roles ur
    JOIN public.roles_sistema rs ON rs.id = ur.rol_id
   WHERE ur.usuario_id = v_me;

  RETURN EXISTS (SELECT 1 FROM public.usuarios u
                  WHERE u.direccion_id = p_direccion_id
                    AND (public.puede_ver_usuario(v_me, u.id)
                         OR public.puede_ver_usuario_ficha(v_auth, u.id)))
      OR EXISTS (SELECT 1 FROM public.familias f
                   JOIN public.usuarios u ON u.familia_id = f.id
                  WHERE f.direccion_id = p_direccion_id
                    AND (public.puede_ver_usuario(v_me, u.id)
                         OR public.puede_ver_usuario_ficha(v_auth, u.id)))
      OR EXISTS (SELECT 1 FROM public.grupos g
                  WHERE g.direccion_anfitrion_id = p_direccion_id
                    AND public.puede_ver_grupo(v_me, g.id)
                    AND (
                      -- puede_ver_grupo let them in by their office.
                      v_es_pastor
                      OR v_es_dg
                      OR (v_es_de AND EXISTS (
                            SELECT 1 FROM public.director_etapa_grupos deg
                              JOIN public.segmento_lideres sl ON sl.id = deg.director_etapa_id
                             WHERE deg.grupo_id = g.id
                               AND sl.usuario_id = v_me
                               AND sl.tipo_lider = 'director_etapa'))
                      -- Otherwise only a current link in a group that is not over.
                      OR EXISTS (
                            SELECT 1 FROM public.grupo_miembros gm
                              JOIN public.temporadas t ON t.id = g.temporada_id
                             WHERE gm.grupo_id = g.id
                               AND gm.usuario_id = v_me
                               AND gm.fecha_salida IS NULL
                               AND COALESCE(gm.estado, 'activo') = 'activo'
                               AND g.eliminado IS NOT TRUE
                               AND (t.fecha_inicio > CURRENT_DATE
                                    OR (g.activo = true AND t.fecha_fin >= CURRENT_DATE)))
                    ));
END;
$function$;

REVOKE ALL ON FUNCTION public.puede_ver_direccion(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_ver_direccion(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.puede_gestionar_miembros(p_auth_id uuid, p_grupo_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  internal_user_id uuid;
  es_superior boolean;
  es_lider_del_grupo boolean;
  -- auth.role() reads the request role from either PostgREST claim format.
  v_request_role text := auth.role();
BEGIN
  -- The caller is the person in the session; only service_role may act for
  -- somebody else.
  IF coalesce(v_request_role, '') <> 'service_role'
     AND (auth.uid() IS NULL OR p_auth_id IS DISTINCT FROM auth.uid()) THEN
    RETURN FALSE;
  END IF;

  -- Resolver usuario interno
  SELECT u.id INTO internal_user_id FROM public.usuarios u WHERE u.auth_id = p_auth_id;
  IF internal_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Roles con permiso explícito a nivel sistema
  SELECT EXISTS (
    SELECT 1
    FROM public.usuario_roles ur
    JOIN public.roles_sistema rs ON ur.rol_id = rs.id
    WHERE ur.usuario_id = internal_user_id
      AND rs.nombre_interno IN ('admin','pastor','director-general','director-etapa')
  ) INTO es_superior;

  IF es_superior THEN
    -- Validar visibilidad mínima del grupo
    IF public.puede_ver_grupo(internal_user_id, p_grupo_id) IS NOT TRUE THEN
      RETURN FALSE;
    END IF;
    RETURN TRUE;
  END IF;

  -- Only a current Líder of the group, in a group that is not over.
  SELECT EXISTS (
    SELECT 1
    FROM public.grupo_miembros gm
    JOIN public.grupos g ON g.id = gm.grupo_id
    JOIN public.temporadas t ON t.id = g.temporada_id
    WHERE gm.grupo_id = p_grupo_id
      AND gm.usuario_id = internal_user_id
      AND gm.rol = 'Líder'
      AND gm.fecha_salida IS NULL
      AND COALESCE(gm.estado, 'activo') = 'activo'
      AND g.eliminado IS NOT TRUE
      AND (t.fecha_inicio > CURRENT_DATE
           OR (g.activo = true AND t.fecha_fin >= CURRENT_DATE))
  ) INTO es_lider_del_grupo;

  IF es_lider_del_grupo THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$function$;

REVOKE ALL ON FUNCTION public.puede_gestionar_miembros(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_gestionar_miembros(uuid, uuid) TO authenticated, service_role;

-- obtener_detalle_grupo: the manual address only with a current link -------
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
  -- The caller does not get the manual address.
  v_sin_direccion boolean := false;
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

  -- A member of any rol, Líder included, gets only the summary when the
  -- membership is over or the group is over; the group's director de etapa
  -- keeps the full answer.
  v_solo_resumen := NOT is_superior
    AND EXISTS (
      SELECT 1 FROM public.grupo_miembros gm
      WHERE gm.grupo_id = p_grupo_id AND gm.usuario_id = internal_user_id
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

  -- The manual address: is_superior, the assigned director de etapa, or a
  -- current link (any rol) in a group that is not over.
  v_sin_direccion := NOT is_superior
    AND NOT EXISTS (
      SELECT 1
      FROM public.director_etapa_grupos deg
      JOIN public.segmento_lideres sl ON sl.id = deg.director_etapa_id
      WHERE deg.grupo_id = p_grupo_id
        AND sl.usuario_id = internal_user_id
        AND sl.tipo_lider = 'director_etapa'
    )
    AND (
      COALESCE(v_grupo_pasado, false)
      OR NOT EXISTS (
        SELECT 1 FROM public.grupo_miembros gm
        WHERE gm.grupo_id = p_grupo_id AND gm.usuario_id = internal_user_id
          AND gm.fecha_salida IS NULL
          AND COALESCE(gm.estado, 'activo') = 'activo'
      )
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

  IF v_sin_direccion THEN
    result := result || jsonb_build_object('direccion', NULL);
  END IF;

  RETURN result;
END;
$function$;

REVOKE ALL ON FUNCTION public.obtener_detalle_grupo(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.obtener_detalle_grupo(uuid, uuid) TO authenticated, service_role;
