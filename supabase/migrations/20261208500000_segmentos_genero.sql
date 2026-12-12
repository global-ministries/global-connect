-- Género por segmento (odd/tasks/recesos-y-temporadas.md, T5; S5 «Avisar y
-- listar para corregir», never block; S7 "en grupos de mujeres aparecian
-- hombres"; L2: 4 men in 4 groups of Mujeres segments; L3: segmentos had no
-- gender, only the name).
--
--   1. segmentos.genero text NOT NULL DEFAULT 'mixto', one of 'mujeres',
--      'hombres', 'mixto' (CHECK segmentos_genero_check). Backfilled from the
--      name only when this migration creates the column (a re-run never
--      overwrites a gender an admin chose): a name that starts with «Mujer»
--      (case-insensitive, after trimming) is 'mujeres', «Hombre» is
--      'hombres', anything else stays 'mixto'. A NOTICE lists the resulting
--      mapping («nombre → genero»).
--      Editable as the rest of the segment: same table, same policies.
--
--   2. gdv_genero_no_coincide() RETURNS jsonb
--      {alcance, casos: [{grupo_id, grupo, segmento_id, segmento,
--      segmento_genero, campus, usuario_id, nombre, apellido, genero, rol}]}:
--      the current members (grupo_miembros.fecha_salida IS NULL and estado
--      'activo', a NULL estado counting as activo as in
--      roles_derivados_sincronizacion; 'inactivo' is not current) of the
--      active groups whose usuarios.genero does not match the genero of the
--      group's segment: a 'Masculino' in a 'mujeres' segment or a 'Femenino'
--      in a 'hombres' segment. 'Otro', no gender and 'mixto' segments are
--      never listed. Active is the rule of gdv_iglesia_salud
--      (20261208460000): activo, not eliminado, its season
--      (temporadas.fecha_inicio..fecha_fin) running today (talleres_hoy())
--      and created by today. campus = the group's campus, else its
--      segment's. rol = the role in the group (Líder, Colíder, Miembro).
--      Ordered by segmento, grupo, apellido, nombre, usuario_id.
--      Audiences (the order of gdv_iglesia_salud, plus the director de
--      etapa as in gdv_grupos_sin_reporte): admin/pastor 'iglesia' and the
--      Dirección de Grupos de Vida (copiloto_es_direccion_gdv())
--      'direccion_gdv' every group; a director general 'director_general'
--      the groups of gdv_dg_grupos_visibles; a director de etapa (role)
--      'director_etapa' the groups linked to them (segmento_lideres
--      'director_etapa' → director_etapa_grupos), none without links; anyone
--      else, or no session or usuarios row (and anon), sin_autoridad
--      (42501).
--
-- Blast radius: one column added to segmentos (default 'mixto', every
-- existing row backfilled once) and one new read-only function. No other
-- function, policy or row changes; existing readers of segmentos select
-- their columns by name.
--
-- Rollback: drop public.gdv_genero_no_coincide(), then the genero column
-- of public.segmentos (with its CHECK).

-- ── 1. segmentos.genero ──────────────────────────────────────────────

-- Column, CHECK and backfill from the name together, only when the column is created: a re-run never
-- overwrites a gender an admin chose.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'segmentos' AND column_name = 'genero') THEN
    ALTER TABLE public.segmentos
      ADD COLUMN genero text NOT NULL DEFAULT 'mixto'
      CONSTRAINT segmentos_genero_check CHECK (genero IN ('mujeres', 'hombres', 'mixto'));
    UPDATE public.segmentos
       SET genero = CASE WHEN btrim(nombre) ~* '^mujer' THEN 'mujeres' ELSE 'hombres' END
     WHERE btrim(nombre) ~* '^mujer' OR btrim(nombre) ~* '^hombre';
  END IF;
END;
$$;

COMMENT ON COLUMN public.segmentos.genero IS
  'T5 (recesos-y-temporadas, S5/S7): who the segment''s groups are for: mujeres, hombres or mixto. A member whose '
  'usuarios.genero does not match is warned about (planner) and listed (gdv_genero_no_coincide), never blocked.';

DO $$
BEGIN
  RAISE NOTICE 'segmentos.genero: %',
    coalesce((SELECT string_agg(nombre || ' → ' || genero, '; ' ORDER BY genero, nombre) FROM public.segmentos), '(sin segmentos)');
END;
$$;

-- ── 2. People in a group whose segment is not for their gender ──────

CREATE OR REPLACE FUNCTION public.gdv_genero_no_coincide()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_roles text[];
  v_alcance text;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  v_roles := coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[]);
  -- The audiences of gdv_iglesia_salud, in its order, then the director de etapa.
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSIF 'director-general' = ANY (v_roles) THEN
    v_alcance := 'director_general';
  ELSIF public.copiloto_es_direccion_gdv() THEN
    v_alcance := 'direccion_gdv';
  ELSIF 'director-etapa' = ANY (v_roles) THEN
    v_alcance := 'director_etapa';
  ELSE
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'alcance', v_alcance,
    'casos', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'grupo_id', x.grupo_id, 'grupo', x.grupo, 'segmento_id', x.segmento_id, 'segmento', x.segmento,
               'segmento_genero', x.segmento_genero, 'campus', x.campus, 'usuario_id', x.usuario_id,
               'nombre', x.nombre, 'apellido', x.apellido, 'genero', x.genero, 'rol', x.rol)
             ORDER BY x.segmento, x.grupo, x.apellido, x.nombre, x.usuario_id)
        FROM (
          SELECT g.id AS grupo_id, g.nombre AS grupo, s.id AS segmento_id, s.nombre AS segmento,
                 s.genero AS segmento_genero, c.nombre AS campus, u.id AS usuario_id, u.nombre, u.apellido,
                 u.genero::text AS genero, gm.rol::text AS rol
            FROM public.grupos g
            JOIN public.temporadas t ON t.id = g.temporada_id
            JOIN public.segmentos s ON s.id = g.segmento_id
            JOIN public.grupo_miembros gm ON gm.grupo_id = g.id AND gm.fecha_salida IS NULL
                                         AND coalesce(gm.estado, 'activo') = 'activo'
            JOIN public.usuarios u ON u.id = gm.usuario_id
            LEFT JOIN public.campus c ON c.id = coalesce(g.campus_id, s.campus_id)
           WHERE g.activo = true
             AND g.eliminado = false
             AND t.fecha_inicio <= public.talleres_hoy()
             AND t.fecha_fin >= public.talleres_hoy()
             AND g.fecha_creacion::date <= public.talleres_hoy()
             AND ((s.genero = 'mujeres' AND u.genero::text = 'Masculino')
                  OR (s.genero = 'hombres' AND u.genero::text = 'Femenino'))
             AND (v_alcance IN ('iglesia', 'direccion_gdv')
                  OR (v_alcance = 'director_general'
                      AND g.id IN (SELECT v.id FROM public.gdv_dg_grupos_visibles(v_yo) AS v(id)))
                  OR (v_alcance = 'director_etapa'
                      AND g.id IN (SELECT deg.grupo_id
                                     FROM public.segmento_lideres sl
                                     JOIN public.director_etapa_grupos deg ON deg.director_etapa_id = sl.id
                                    WHERE sl.usuario_id = v_yo AND sl.tipo_lider = 'director_etapa')))
        ) x
    ), '[]'::jsonb)
  );
END;
$function$;

COMMENT ON FUNCTION public.gdv_genero_no_coincide() IS
  'T5 (recesos-y-temporadas, S5/S7): current members (no fecha_salida, estado activo) of the active Grupos de Vida '
  '(gdv_iglesia_salud rule: activo, '
  'not eliminado, season running today) whose usuarios.genero does not match segmentos.genero (Masculino in '
  'mujeres, Femenino in hombres; Otro and mixto never), with group, segmento, campus, person and role. Admin/pastor '
  'and the Dirección de Grupos de Vida every group, a director general gdv_dg_grupos_visibles, a director de etapa '
  'director_etapa_grupos; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_genero_no_coincide() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_genero_no_coincide() TO authenticated;
