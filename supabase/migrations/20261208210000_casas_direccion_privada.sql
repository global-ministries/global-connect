-- The street and coordinates of a Casa Anfitriona go only to its group, its
-- leaders and the direction (odd/tasks/gdv-lider-miembro.md, T5, S5, L3, L7).
--
-- What was wrong (L7):
--   1. direcciones_select_segun_ficha_grupo_o_casa
--      (20261004120000_direcciones_y_usuarios_columnas.sql) had the branch
--      OR EXISTS (casa with that direccion_id): every signed-in session read
--      the street, reference and coordinates of every casa (approved casas
--      are visible to anybody through casas_select).
--   2. v_mapa_grupos_vida (street and coordinates of every host home) was
--      readable by authenticated. Its only app reader, obtenerDatosMapaGrupos
--      in lib/actions/casas-anfitrionas.actions.ts, has no caller (dead).
--   3. casas_map_user_can_view_group accepted an inactive member (estado
--      'inactivo' without fecha_salida) as a member.
--   4. gdv_mi_proxima_reunion took the address from grupos.direccion_anfitrion_id
--      instead of the address of the group's casa.
--
-- What changes:
--   * New puede_ver_direccion_casa(p_casa_id): true for the session person
--     when they are
--       - admin or pastor;
--       - the casa's owner (usuario_id) or co-host (co_anfitrion_id);
--       - a current member of a group that meets there: grupo_miembros row
--         with fecha_salida IS NULL and COALESCE(estado, 'activo') = 'activo',
--         or a current Líder row (fecha_salida IS NULL), in a group with
--         activo true, eliminado false and casa_anfitriona_id = the casa,
--         whose temporada is current (estado_temporal 'actual', the rule of
--         20261208170000_gdv_ex_miembro_resumen.sql: fecha_inicio <=
--         CURRENT_DATE AND fecha_fin >= CURRENT_DATE); a member of a group
--         whose temporada ended does not read the street;
--       - a director with scope over such a group: director general with the
--         role and gdv_dg_ve_grupo (the single DG rule), or director de etapa
--         with the role and assigned to the group (director_etapa_grupos ->
--         segmento_lideres tipo 'director_etapa'). These are the director
--         branches of puede_ver_grupo without its member branch: puede_ver_grupo
--         is too broad (any grupo_miembros row, also a former one), and
--         es_director_de_grupo grants by segment, not by assignment;
--       - somebody who may edit the casa (puede_editar_casa_anfitriona).
--     Definer, stable, search_path '', the caller from auth.uid(); EXECUTE for
--     authenticated only (the policy runs as authenticated).
--   * direcciones SELECT policy: only the casa branch changes, to
--     EXISTS (casa c WHERE c.direccion_id = direcciones.id AND
--     puede_ver_direccion_casa(c.id)). puede_ver_direccion and the insert and
--     update policies are not touched. Everybody else keeps the name, barrio
--     and capacity of the casas they may list through casas_zona.
--   * REVOKE ALL on v_mapa_grupos_vida from authenticated (service_role keeps
--     it).
--   * casas_map_user_can_view_group: the member branch also requires
--     COALESCE(estado, 'activo') = 'activo'. The rest is the text of
--     20260621190000_casas_map_location_review.sql; grants restated as they
--     are (no PUBLIC, anon or authenticated).
--   * gdv_mi_proxima_reunion: the address is COALESCE(casa.direccion_id,
--     grupos.direccion_anfitrion_id). Caller scope, columns and grants as in
--     20261208180000_gdv_mi_proxima_reunion.sql.
--   * New casas_zona(p_casa_ids uuid[]): id, nombre_lugar, barrio, capacidad
--     of the casas in p_casa_ids that obtener_casas_visibles_ids gives the
--     caller; no street, reference or coordinates. Definer, stable,
--     search_path '', EXECUTE for authenticated only.
--
-- Not changed: casas_select, puede_ver_direccion, puede_editar_direccion, the
-- other policies on direcciones, obtener_detalle_grupo, the definer map RPCs.
-- The app pages that read a casa with the service client now take the street
-- from the session client (RLS) and the barrio from casas_zona.
--
-- Rollback:
--   ALTER POLICY "direcciones_select_segun_ficha_grupo_o_casa" ON public.direcciones
--     USING (public.puede_ver_direccion(id)
--            OR EXISTS (SELECT 1 FROM public.casas_anfitrionas c WHERE c.direccion_id = direcciones.id));
--   GRANT SELECT ON public.v_mapa_grupos_vida TO authenticated;
--   casas_map_user_can_view_group from 20260621190000_casas_map_location_review.sql;
--   gdv_mi_proxima_reunion from 20261208180000_gdv_mi_proxima_reunion.sql;
--   DROP FUNCTION IF EXISTS public.casas_zona(uuid[]);
--   DROP FUNCTION IF EXISTS public.puede_ver_direccion_casa(uuid);

-- 1. Who sees the street of a casa -------------------------------------------
CREATE OR REPLACE FUNCTION public.puede_ver_direccion_casa(p_casa_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_auth uuid := auth.uid();
  v_me uuid;
  v_es_superior boolean := false;
  v_es_dg boolean := false;
  v_es_de boolean := false;
BEGIN
  IF v_auth IS NULL OR p_casa_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT u.id INTO v_me FROM public.usuarios u WHERE u.auth_id = v_auth;
  IF v_me IS NULL THEN
    RETURN false;
  END IF;

  SELECT COALESCE(bool_or(rs.nombre_interno IN ('admin', 'pastor')), false),
         COALESCE(bool_or(rs.nombre_interno = 'director-general'), false),
         COALESCE(bool_or(rs.nombre_interno = 'director-etapa'), false)
    INTO v_es_superior, v_es_dg, v_es_de
    FROM public.usuario_roles ur
    JOIN public.roles_sistema rs ON rs.id = ur.rol_id
   WHERE ur.usuario_id = v_me;

  IF v_es_superior THEN
    RETURN true;
  END IF;

  -- Owner or co-host.
  IF EXISTS (SELECT 1 FROM public.casas_anfitrionas c
              WHERE c.id = p_casa_id
                AND (c.usuario_id = v_me OR c.co_anfitrion_id = v_me)) THEN
    RETURN true;
  END IF;

  -- Its group, the group's Líder and the directors over the group.
  IF EXISTS (
    SELECT 1
      FROM public.grupos g
     WHERE g.casa_anfitriona_id = p_casa_id
       AND g.activo = true
       AND g.eliminado = false
       AND (
         (EXISTS (SELECT 1 FROM public.temporadas t
                   WHERE t.id = g.temporada_id
                     AND t.fecha_inicio <= CURRENT_DATE
                     AND t.fecha_fin >= CURRENT_DATE)
          AND EXISTS (SELECT 1 FROM public.grupo_miembros gm
                       WHERE gm.grupo_id = g.id
                         AND gm.usuario_id = v_me
                         AND gm.fecha_salida IS NULL
                         AND (COALESCE(gm.estado, 'activo') = 'activo' OR gm.rol = 'Líder')))
         OR (v_es_dg AND public.gdv_dg_ve_grupo(v_me, g.id))
         OR (v_es_de AND EXISTS (
               SELECT 1 FROM public.director_etapa_grupos deg
                 JOIN public.segmento_lideres sl ON sl.id = deg.director_etapa_id
                WHERE deg.grupo_id = g.id
                  AND sl.usuario_id = v_me
                  AND sl.tipo_lider = 'director_etapa'))
       )
  ) THEN
    RETURN true;
  END IF;

  -- Whoever may edit the casa.
  RETURN COALESCE(public.puede_editar_casa_anfitriona(v_auth, p_casa_id), false);
END;
$function$;

COMMENT ON FUNCTION public.puede_ver_direccion_casa(uuid) IS
  'Whether the session person may see the street and coordinates of a casa anfitriona: admin, pastor, owner, co-host, current members and Líder of an active group of the current temporada meeting there, the directors over that group, and whoever may edit the casa.';

REVOKE ALL ON FUNCTION public.puede_ver_direccion_casa(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_ver_direccion_casa(uuid) TO authenticated;

ALTER POLICY "direcciones_select_segun_ficha_grupo_o_casa" ON public.direcciones
  USING (
    public.puede_ver_direccion(id)
    OR EXISTS (SELECT 1 FROM public.casas_anfitrionas c
                WHERE c.direccion_id = direcciones.id
                  AND public.puede_ver_direccion_casa(c.id))
  );

-- 2. The map view with every street -------------------------------------------
REVOKE ALL ON public.v_mapa_grupos_vida FROM authenticated;

-- 3. Inactive members are not members of the map ------------------------------
CREATE OR REPLACE FUNCTION public.casas_map_user_can_view_group(p_auth_id uuid, p_grupo_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid;
  v_is_admin boolean := false;
  v_is_pastor boolean := false;
  v_is_dg boolean := false;
  v_is_de boolean := false;
BEGIN
  IF p_grupo_id IS NULL OR NOT public.casas_map_auth_matches_actor(p_auth_id) THEN RETURN false; END IF;

  SELECT id INTO v_user_id FROM public.usuarios WHERE auth_id = p_auth_id;
  IF v_user_id IS NULL THEN RETURN false; END IF;

  SELECT COALESCE(bool_or(rs.nombre_interno = 'admin'), false),
         COALESCE(bool_or(rs.nombre_interno = 'pastor'), false),
         COALESCE(bool_or(rs.nombre_interno = 'director-general'), false),
         COALESCE(bool_or(rs.nombre_interno = 'director-etapa'), false)
  INTO v_is_admin, v_is_pastor, v_is_dg, v_is_de
  FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
  WHERE ur.usuario_id = v_user_id;

  IF v_is_admin OR v_is_pastor THEN RETURN true; END IF;
  IF v_is_dg AND public.casas_map_director_general_can_view_group(v_user_id, p_grupo_id) THEN RETURN true; END IF;
  IF v_is_de AND EXISTS (
    SELECT 1 FROM public.director_etapa_grupos deg
    JOIN public.segmento_lideres sl ON sl.id = deg.director_etapa_id
    WHERE deg.grupo_id = p_grupo_id AND sl.usuario_id = v_user_id AND sl.tipo_lider = 'director_etapa'
  ) THEN RETURN true; END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.grupo_miembros gm
    WHERE gm.grupo_id = p_grupo_id AND gm.usuario_id = v_user_id AND gm.fecha_salida IS NULL
      AND COALESCE(gm.estado, 'activo') = 'activo'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.casas_map_user_can_view_group(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- 4. The next meeting takes the casa's address ---------------------------------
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
    LEFT JOIN public.direcciones d ON d.id = COALESCE(c.direccion_id, g.direccion_anfitrion_id)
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

REVOKE ALL ON FUNCTION public.gdv_mi_proxima_reunion() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_mi_proxima_reunion() TO authenticated;

-- 5. The zone of the casas a person may list -----------------------------------
CREATE OR REPLACE FUNCTION public.casas_zona(p_casa_ids uuid[])
RETURNS TABLE (
  id uuid,
  nombre_lugar text,
  barrio text,
  capacidad integer
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_auth uuid := auth.uid();
  v_visibles uuid[];
BEGIN
  IF v_auth IS NULL OR p_casa_ids IS NULL OR cardinality(p_casa_ids) = 0 THEN
    RETURN;
  END IF;

  v_visibles := public.obtener_casas_visibles_ids(v_auth);

  RETURN QUERY
  SELECT c.id,
         c.nombre_lugar::text,
         d.barrio::text,
         c.capacidad_maxima::integer
    FROM public.casas_anfitrionas c
    LEFT JOIN public.direcciones d ON d.id = c.direccion_id
   WHERE c.id = ANY (p_casa_ids)
     AND c.id = ANY (v_visibles)
   ORDER BY c.nombre_lugar, c.id;
END;
$function$;

COMMENT ON FUNCTION public.casas_zona(uuid[]) IS
  'Name, barrio and capacity (never the street or coordinates) of the given casas anfitrionas that obtener_casas_visibles_ids gives the session person.';

REVOKE ALL ON FUNCTION public.casas_zona(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.casas_zona(uuid[]) TO authenticated;
