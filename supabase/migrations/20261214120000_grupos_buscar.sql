-- Grupos de Vida: search the group list by name, leader, segment or zone
-- (odd/tasks/legacy-screens-anti-ai.md, S17; decisions in its Log, L14).
--
-- WHY
--   Isaac: "en grupo de vida tenga un buscador que pueda buscar por nombre,
--   lider, segmento, etc.. asi como el buscador de usuarios". The list pages
--   100 groups per tab on the server, so the search has to run in the RPC,
--   as the Usuarios search does (20261030100000_usuarios_lista_v2.sql).
--
-- WHAT
--   public.obtener_grupos_para_usuario gains a last parameter
--   p_busqueda text DEFAULT NULL. The body is the latest definition
--   (20261002100000_definer_identidad_lecturas_grupos.sql, which added the
--   identity guard and the search_path to the one of
--   20260929150000_gdv_dg_regla_en_grupos.sql) with ONE more condition in the
--   base WHERE:
--     * p_busqueda NULL or blank: no condition, the result is the one of
--       today (same rows, same columns, same total_count and hay_mis_grupos).
--     * Otherwise the trimmed text, without accents and in lower case
--       (dream_team_normalizar_etiqueta, the fixed Spanish accent map; the
--       unaccent extension is not installed, see
--       20261121110000_personas_buscar_sin_acentos.sql), is one LIKE pattern
--       with '\', '%' and '_' escaped (as Usuarios does) and must be contained
--       in one of, normalized the same way: the group name; "nombre apellido"
--       of a Líder or Colíder (the people the lideres column lists); the
--       segmento, temporada, municipio or parroquia name.
--   The search is an AND with every other filter and with the audience rule
--   (admin/pastor, director general scope, puede_ver_grupo), which is
--   unchanged: nobody finds a group they cannot see. total_count and
--   hay_mis_grupos are computed over the filtered rows, like the other
--   filters.
--
-- SIGNATURE
--   Adding a parameter makes a new function, so the old 11-argument one is
--   dropped first (otherwise PostgREST would see two overloads). Language,
--   definer rights, search_path, return type, grants and comment are
--   restated as the current function has them (grants of 20261002100000,
--   comment of 20260326_scoping_dg_visibilidad.sql). Nothing in the database
--   depends on the function; its only caller is app/(auth)/grupos-vida/page.tsx
--   (named arguments, so the old calls keep working).
--
-- Suite: supabase/tests/grupos-buscar.test.sql.
--
-- ROLLBACK
--   DROP FUNCTION IF EXISTS public.obtener_grupos_para_usuario(uuid, uuid, uuid, boolean, uuid, uuid, integer, integer, boolean, text, boolean, text);
--   then re-run the CREATE OR REPLACE of obtener_grupos_para_usuario in
--   20261002100000_definer_identidad_lecturas_grupos.sql with its REVOKE and
--   GRANT, and the COMMENT of 20260326_scoping_dg_visibilidad.sql.

DROP FUNCTION IF EXISTS public.obtener_grupos_para_usuario(uuid, uuid, uuid, boolean, uuid, uuid, integer, integer, boolean, text, boolean);

CREATE FUNCTION public.obtener_grupos_para_usuario(p_auth_id uuid, p_segmento_id uuid DEFAULT NULL::uuid, p_temporada_id uuid DEFAULT NULL::uuid, p_activo boolean DEFAULT NULL::boolean, p_municipio_id uuid DEFAULT NULL::uuid, p_parroquia_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0, p_eliminado boolean DEFAULT false, p_estado_temporal text DEFAULT NULL::text, p_solo_mios boolean DEFAULT false, p_busqueda text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, nombre text, activo boolean, eliminado boolean, segmento_nombre text, temporada_nombre text, fecha_creacion timestamp with time zone, municipio_id uuid, municipio_nombre text, parroquia_id uuid, parroquia_nombre text, lideres json, miembros_count integer, supervisado_por_mi boolean, soy_miembro boolean, soy_lider boolean, hay_mis_grupos boolean, estado_temporal text, total_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- auth.role() uses the legacy per-claim request.jwt.claim.role when it is
  -- set and otherwise the role inside the JSON request.jwt.claims, so both
  -- PostgREST generations are covered.
  v_request_role text := auth.role();
  internal_user_id uuid;
  is_admin boolean;
  is_dg boolean;
  -- The search, trimmed, without accents and lower-cased; NULL when blank.
  v_busqueda text := nullif(public.dream_team_normalizar_etiqueta(coalesce(p_busqueda, '')), '');
  v_patron text;
BEGIN
  -- The caller is the person in the session; only service_role may act for
  -- somebody else.
  IF coalesce(v_request_role, '') <> 'service_role'
     AND (auth.uid() IS NULL OR p_auth_id IS DISTINCT FROM auth.uid()) THEN
    RETURN;
  END IF;

  IF p_auth_id IS NULL THEN RETURN; END IF;
  SELECT u.id INTO internal_user_id FROM public.usuarios u WHERE u.auth_id = p_auth_id;
  IF internal_user_id IS NULL THEN RETURN; END IF;

  -- '%' and '_' in the search are literal.
  IF v_busqueda IS NOT NULL THEN
    v_patron := '%'
      || replace(replace(replace(v_busqueda, '\', '\\'), '%', '\%'), '_', '\_')
      || '%';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.usuario_roles ur
    JOIN public.roles_sistema rs ON ur.rol_id = rs.id
    WHERE ur.usuario_id = internal_user_id AND rs.nombre_interno IN ('admin','pastor')
  ) INTO is_admin;

  SELECT EXISTS (
    SELECT 1 FROM public.usuario_roles ur
    JOIN public.roles_sistema rs ON ur.rol_id = rs.id
    WHERE ur.usuario_id = internal_user_id AND rs.nombre_interno = 'director-general'
  ) INTO is_dg;

  RETURN QUERY WITH base AS (
    SELECT 
      g.id AS id,
      g.nombre AS nombre,
      g.activo AS activo,
      g.eliminado AS eliminado,
      s.nombre AS segmento_nombre,
      t.nombre AS temporada_nombre,
      g.fecha_creacion AS fecha_creacion,
      m.id AS municipio_id,
      m.nombre AS municipio_nombre,
      p.id AS parroquia_id,
      p.nombre AS parroquia_nombre,
      (
        SELECT json_agg(json_build_object(
          'id', u.id,
          'nombre_completo', trim(coalesce(u.nombre,'') || ' ' || coalesce(u.apellido,'')),
          'rol', gm.rol
        ) ORDER BY gm.rol, u.apellido)
        FROM public.grupo_miembros gm
        JOIN public.usuarios u ON u.id = gm.usuario_id
        WHERE gm.grupo_id = g.id AND gm.rol IN ('Líder','Colíder')
      ) AS lideres,
      (SELECT count(*)::int FROM public.grupo_miembros gm2 WHERE gm2.grupo_id = g.id) AS miembros_count,
      (
        SELECT EXISTS(
          SELECT 1
          FROM public.director_etapa_grupos deg
          JOIN public.segmento_lideres sl ON sl.id = deg.director_etapa_id
          WHERE deg.grupo_id = g.id AND sl.usuario_id = internal_user_id AND sl.tipo_lider = 'director_etapa'
        )
      ) AS supervisado_por_mi,
      (
        SELECT EXISTS(
          SELECT 1 FROM public.grupo_miembros gm3 WHERE gm3.grupo_id = g.id AND gm3.usuario_id = internal_user_id
        )
      ) AS soy_miembro,
      (
        SELECT EXISTS(
          SELECT 1 FROM public.grupo_miembros gm4
          WHERE gm4.grupo_id = g.id AND gm4.usuario_id = internal_user_id AND gm4.rol IN ('Líder','Colíder')
        )
      ) AS soy_lider,
      CASE
        WHEN t.fecha_inicio > CURRENT_DATE THEN 'futuro'
        WHEN g.activo = true AND t.fecha_inicio <= CURRENT_DATE AND t.fecha_fin >= CURRENT_DATE THEN 'actual'
        ELSE 'pasado'
      END AS estado_temporal
    FROM public.grupos g
    LEFT JOIN public.segmentos s ON s.id = g.segmento_id
    LEFT JOIN public.temporadas t ON t.id = g.temporada_id
    LEFT JOIN public.direcciones d ON d.id = g.direccion_anfitrion_id
    LEFT JOIN public.parroquias p ON p.id = d.parroquia_id
    LEFT JOIN public.municipios m ON m.id = p.municipio_id
    WHERE
      (
        is_admin
        OR (is_dg AND g.id IN (
          SELECT public.gdv_dg_grupos_visibles(internal_user_id)
        ))
        OR public.puede_ver_grupo(internal_user_id, g.id)
      )
      AND (p_segmento_id IS NULL OR g.segmento_id = p_segmento_id)
      AND (p_temporada_id IS NULL OR g.temporada_id = p_temporada_id)
      AND (p_activo IS NULL OR g.activo = p_activo)
      AND (p_municipio_id IS NULL OR m.id = p_municipio_id)
      AND (p_parroquia_id IS NULL OR p.id = p_parroquia_id)
      AND (g.eliminado = COALESCE(p_eliminado, false))
      AND (NOT p_solo_mios OR EXISTS (
            SELECT 1 FROM public.grupo_miembros gm3
            WHERE gm3.grupo_id = g.id AND gm3.usuario_id = internal_user_id
          ))
      AND (
        p_estado_temporal IS NULL OR (
          CASE
            WHEN t.fecha_inicio > CURRENT_DATE THEN 'futuro'
            WHEN g.activo = true AND t.fecha_inicio <= CURRENT_DATE AND t.fecha_fin >= CURRENT_DATE THEN 'actual'
            ELSE 'pasado'
          END
        ) = p_estado_temporal
      )
      AND (
        v_patron IS NULL
        OR public.dream_team_normalizar_etiqueta(g.nombre) LIKE v_patron ESCAPE '\'
        OR public.dream_team_normalizar_etiqueta(s.nombre) LIKE v_patron ESCAPE '\'
        OR public.dream_team_normalizar_etiqueta(t.nombre) LIKE v_patron ESCAPE '\'
        OR public.dream_team_normalizar_etiqueta(m.nombre) LIKE v_patron ESCAPE '\'
        OR public.dream_team_normalizar_etiqueta(p.nombre) LIKE v_patron ESCAPE '\'
        OR EXISTS (
          SELECT 1
          FROM public.grupo_miembros gm5
          JOIN public.usuarios u5 ON u5.id = gm5.usuario_id
          WHERE gm5.grupo_id = g.id AND gm5.rol IN ('Líder','Colíder')
            AND public.dream_team_normalizar_etiqueta(
                  trim(coalesce(u5.nombre,'') || ' ' || coalesce(u5.apellido,''))
                ) LIKE v_patron ESCAPE '\'
        )
      )
  ), stats AS (
    SELECT coalesce(bool_or(b.soy_miembro), false) AS hay_mis_grupos FROM base b
  ), counted AS (
    SELECT b.*, count(*) OVER() AS total_count FROM base b
  )
  SELECT
    c.id,
    c.nombre,
    c.activo,
    c.eliminado,
    c.segmento_nombre,
    c.temporada_nombre,
    c.fecha_creacion,
    c.municipio_id,
    c.municipio_nombre,
    c.parroquia_id,
    c.parroquia_nombre,
    c.lideres,
    c.miembros_count,
    c.supervisado_por_mi,
    c.soy_miembro,
    c.soy_lider,
    s.hay_mis_grupos,
    c.estado_temporal,
    c.total_count
  FROM counted c
  CROSS JOIN stats s
  ORDER BY c.fecha_creacion DESC NULLS LAST, c.nombre ASC
  LIMIT p_limit OFFSET p_offset;
END;
$function$;

-- Execution rights: signed-in people and the service client only (as 20261002100000).
REVOKE ALL ON FUNCTION public.obtener_grupos_para_usuario(uuid, uuid, uuid, boolean, uuid, uuid, integer, integer, boolean, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.obtener_grupos_para_usuario(uuid, uuid, uuid, boolean, uuid, uuid, integer, integer, boolean, text, boolean, text) TO authenticated, service_role;

COMMENT ON FUNCTION public.obtener_grupos_para_usuario(uuid, uuid, uuid, boolean, uuid, uuid, integer, integer, boolean, text, boolean, text) IS 'Lista grupos para usuario. DG scopeado por director_general_segmentos. Admin/Pastor ven todo.';
