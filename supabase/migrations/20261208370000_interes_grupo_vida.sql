-- noqa: insert-into (one seed row of reference data, located by label; the other INSERT lives in a function body)
-- Interés en Grupo de Vida (odd/tasks/recien-llegados.md, T1, S1-S4): a
-- person registers «Me interesa» with optional preferences; dirección lists
-- and marks them; the funnel metric counts who started Corto Plazo or entered
-- a Grupo de Vida within 12 weeks.
--
-- What:
--   1. embudo_direcciones_corto_plazo(equipo_id): the dream_team_equipos nodes
--      whose talleres are «Corto Plazo» (S2). Seeded with «Dirección de
--      Conexión › Grupos de Corto Plazo» (20260910130000), found by label and
--      parent like that seed, no fixed id; idempotent. The future «Dirección
--      de Crecimiento» is one more row. RLS on, no policy, no privilege for
--      anon / authenticated: written by admin (SQL / service_role) only.
--      taller_es_corto_plazo(p_taller) = the taller's dream_team_equipo_id is
--      a configured node or a descendant (talleres_nodo_en_arbol). Próximo
--      Paso hangs from DPS since 20260911130000, so it is not Corto Plazo.
--   2. interes_grupo_vida: one row per registration. dia_preferido one of the
--      enum_dia_semana names (grupos.dia_reunion) or NULL; zona ≤ 80 chars or
--      NULL; estado abierto | ubicado | descartado; campus_id = the person's
--      usuario_campus when they have exactly one, else NULL. At most one
--      abierto row per person. RLS on, no policy, no privilege for anon /
--      authenticated: RPCs only.
--
-- RPCs (definer, search_path '', EXECUTE for authenticated only; the caller
-- is the usuarios row of auth.uid(), ninos_usuario_actual()):
--   * interes_grupo_vida_registrar(p_dia, p_zona) → uuid. Errors: sin_ficha
--     (42501, no usuarios row), dia_invalido (22023), texto_muy_largo (22023,
--     zona > 80 after trim; blank = NULL), menor_de_edad (42501,
--     ninos_es_mayor_de_edad: a known birth date under 18), ya_en_grupo_de_vida
--     (23505: a grupo_miembros row of any rol with fecha_salida NULL and
--     coalesce(estado,'activo') = 'activo' in a group activo, not eliminado,
--     whose temporada runs today, the rule of gdv_mi_proxima_reunion). With an
--     abierto row it updates dia_preferido and zona (both overwritten) and
--     returns the same id; created_at and campus_id stay.
--   * interes_grupo_vida_mio() → jsonb {id, dia_preferido, zona, estado,
--     created_at} of the caller's abierto row, or NULL.
--   * interes_grupo_vida_listado(p_campus) → rows. Dirección only: admin,
--     pastor or director-general (obtener_roles_usuario), else sin_autoridad
--     (42501). Scope = puede_ver_usuario(caller, person), the directory rule:
--     admin everybody; pastor and director general the people who share one
--     of their usuario_campus (plus the DG's group branch). telefono and email
--     come with every row because that same rule opens the usuarios row.
--     p_campus keeps the people with a usuario_campus row in that campus.
--     inicio_corto_plazo / entro_grupo_vida: the funnel rule below. Every
--     estado, newest first.
--   * interes_grupo_vida_marcar(p_id, p_estado): dirección sets ubicado or
--     descartado. sin_autoridad (42501), estado_invalido (22023),
--     interes_no_encontrado (P0002: missing or outside puede_ver_usuario).
--   * interes_grupo_vida_metrica(p_campus) → jsonb
--       {"totales": {interesados, iniciaron_corto_plazo, entraron_grupo_vida,
--                    sin_accion},
--        "por_semana": [{semana 'YYYY-MM-DD' (Monday, church day), same four}]}
--     newest week first. Every interest in scope counts (any estado).
--     Audience (S4): dirección with the listado scope; otherwise a director de
--     etapa (segmento_lideres tipo director_etapa) with this scope: people with
--     a usuario_campus row in a campus of the groups linked to them
--     (director_etapa_grupos → grupos.campus_id, not eliminado). Segments
--     carry no demographic rule (segmentos: nombre, campus_id), so a person
--     with no group can only be placed by campus. Counts only. Anybody else:
--     sin_autoridad (42501).
--   Funnel rule (interes_grupo_vida_embudo, internal), within 12 weeks
--   [created_at, created_at + 84 days):
--     iniciaron_corto_plazo: a taller_inscripciones row with the person as
--       principal or companero, estado 'aprobado' (pendiente, no_aprobado and
--       retirado do not count), created in the window, of an edición whose
--       taller is Corto Plazo.
--     entraron_grupo_vida: a grupo_miembros row (any rol, kept even if they
--       left later) with fecha_asignacion in the window, group not eliminado.
--     sin_accion: neither. The first two may overlap.
--
-- Blast radius: two new tables, seven new functions, one seed row. No
-- existing table, function, policy or row changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.interes_grupo_vida_metrica(uuid);
--   DROP FUNCTION IF EXISTS public.interes_grupo_vida_marcar(uuid, text);
--   DROP FUNCTION IF EXISTS public.interes_grupo_vida_listado(uuid);
--   DROP FUNCTION IF EXISTS public.interes_grupo_vida_mio();
--   DROP FUNCTION IF EXISTS public.interes_grupo_vida_registrar(text, text);
--   DROP FUNCTION IF EXISTS public.interes_grupo_vida_embudo(uuid, timestamptz);
--   DROP FUNCTION IF EXISTS public.taller_es_corto_plazo(uuid);
--   DROP TABLE IF EXISTS public.interes_grupo_vida;
--   DROP TABLE IF EXISTS public.embudo_direcciones_corto_plazo;
--
-- Test: supabase/tests/interes-grupo-vida.test.sql

-- ── 1. Corto Plazo ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.embudo_direcciones_corto_plazo (
  equipo_id uuid PRIMARY KEY REFERENCES public.dream_team_equipos(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.embudo_direcciones_corto_plazo IS
  'Dream Team nodes whose talleres (the node or any descendant) are «Corto Plazo» for the Grupo de Vida funnel (S2). Admin-only writes.';

ALTER TABLE public.embudo_direcciones_corto_plazo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.embudo_direcciones_corto_plazo FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.embudo_direcciones_corto_plazo TO service_role;

INSERT INTO public.embudo_direcciones_corto_plazo (equipo_id)
SELECT gcp.id
  FROM public.dream_team_equipos gcp
  JOIN public.dream_team_equipos con
    ON con.id = gcp.parent_equipo_id
   AND con.parent_equipo_id IS NULL
   AND con.label = 'Dirección de Conexión'
 WHERE gcp.label = 'Grupos de Corto Plazo'
ON CONFLICT (equipo_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.taller_es_corto_plazo(p_taller uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.talleres t
      JOIN public.embudo_direcciones_corto_plazo d
        ON public.talleres_nodo_en_arbol(t.dream_team_equipo_id, d.equipo_id)
     WHERE t.id = p_taller);
$function$;

COMMENT ON FUNCTION public.taller_es_corto_plazo(uuid) IS
  'S2: true when the taller''s dream_team_equipo_id is a node of embudo_direcciones_corto_plazo or one of its descendants.';

REVOKE ALL ON FUNCTION public.taller_es_corto_plazo(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.taller_es_corto_plazo(uuid) TO authenticated;

-- ── 2. The interests ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.interes_grupo_vida (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  dia_preferido text CHECK (dia_preferido IS NULL OR dia_preferido IN
    ('Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo')),
  zona text CHECK (zona IS NULL OR char_length(zona) BETWEEN 1 AND 80),
  estado text NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'ubicado', 'descartado')),
  campus_id uuid REFERENCES public.campus(id)
);

COMMENT ON TABLE public.interes_grupo_vida IS
  'A person''s «Me interesa» in Grupos de Vida (S1) with optional day and zone; dirección marks it ubicado or descartado (S3). RPCs only.';

CREATE UNIQUE INDEX IF NOT EXISTS interes_grupo_vida_abierto_uq
  ON public.interes_grupo_vida (usuario_id) WHERE estado = 'abierto';

ALTER TABLE public.interes_grupo_vida ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.interes_grupo_vida FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.interes_grupo_vida TO service_role;

-- ── 3. The funnel rule (internal) ────────────────────────────────────

CREATE OR REPLACE FUNCTION public.interes_grupo_vida_embudo(p_usuario uuid, p_desde timestamptz)
RETURNS TABLE (corto_plazo boolean, grupo_vida boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT
    EXISTS (
      SELECT 1
        FROM public.taller_inscripciones i
        JOIN public.taller_ediciones e ON e.id = i.taller_id
       WHERE p_usuario IN (i.persona_principal_id, i.companero_id)
         AND i.estado = 'aprobado'
         AND i.created_at >= p_desde
         AND i.created_at < p_desde + interval '84 days'
         AND public.taller_es_corto_plazo(e.taller_id)),
    EXISTS (
      SELECT 1
        FROM public.grupo_miembros gm
        JOIN public.grupos g ON g.id = gm.grupo_id
       WHERE gm.usuario_id = p_usuario
         AND g.eliminado = false
         AND gm.fecha_asignacion >= p_desde
         AND gm.fecha_asignacion < p_desde + interval '84 days');
$function$;

COMMENT ON FUNCTION public.interes_grupo_vida_embudo(uuid, timestamptz) IS
  'S4 funnel rule: within 12 weeks from p_desde, an approved Corto Plazo inscripción (corto_plazo) and a Grupo de Vida assignment (grupo_vida). Internal.';

REVOKE ALL ON FUNCTION public.interes_grupo_vida_embudo(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.interes_grupo_vida_embudo(uuid, timestamptz) TO service_role;

-- ── 4. Register (S1) ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.interes_grupo_vida_registrar(p_dia text DEFAULT NULL, p_zona text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_zona text := nullif(btrim(p_zona), '');
  v_id uuid;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_ficha' USING ERRCODE = '42501';
  END IF;
  IF p_dia IS NOT NULL
     AND p_dia NOT IN (SELECT d::text FROM unnest(enum_range(NULL::public.enum_dia_semana)) AS d) THEN
    RAISE EXCEPTION 'dia_invalido' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_zona) > 80 THEN
    RAISE EXCEPTION 'texto_muy_largo' USING ERRCODE = '22023';
  END IF;
  IF NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'menor_de_edad' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.grupo_miembros gm
      JOIN public.grupos g ON g.id = gm.grupo_id
      JOIN public.temporadas t ON t.id = g.temporada_id
     WHERE gm.usuario_id = v_yo
       AND gm.fecha_salida IS NULL
       AND coalesce(gm.estado, 'activo') = 'activo'
       AND g.activo = true
       AND g.eliminado = false
       AND t.fecha_inicio <= CURRENT_DATE
       AND t.fecha_fin >= CURRENT_DATE
  ) THEN
    RAISE EXCEPTION 'ya_en_grupo_de_vida' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.interes_grupo_vida AS i (usuario_id, dia_preferido, zona, campus_id)
  VALUES (v_yo, p_dia, v_zona,
          (SELECT CASE WHEN count(*) = 1 THEN (array_agg(uc.campus_id))[1] END
             FROM public.usuario_campus uc WHERE uc.usuario_id = v_yo))
  ON CONFLICT (usuario_id) WHERE estado = 'abierto'
  DO UPDATE SET dia_preferido = EXCLUDED.dia_preferido, zona = EXCLUDED.zona
  RETURNING i.id INTO v_id;

  RETURN v_id;
END;
$function$;

COMMENT ON FUNCTION public.interes_grupo_vida_registrar(text, text) IS
  'S1: the caller registers interest in Grupos de Vida (adults not in a running group). Re-registering updates the preferences of the open row and returns its id.';

REVOKE ALL ON FUNCTION public.interes_grupo_vida_registrar(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_grupo_vida_registrar(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.interes_grupo_vida_mio()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT jsonb_build_object('id', i.id, 'dia_preferido', i.dia_preferido, 'zona', i.zona,
                            'estado', i.estado, 'created_at', i.created_at)
    FROM public.interes_grupo_vida i
   WHERE i.usuario_id = public.ninos_usuario_actual()
     AND i.estado = 'abierto';
$function$;

COMMENT ON FUNCTION public.interes_grupo_vida_mio() IS
  'S1: the caller''s open interest in Grupos de Vida, or NULL.';

REVOKE ALL ON FUNCTION public.interes_grupo_vida_mio() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_grupo_vida_mio() TO authenticated;

-- ── 5. Dirección: list and mark (S3) ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.interes_grupo_vida_listado(p_campus uuid DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  usuario_id uuid,
  nombre text,
  apellido text,
  telefono text,
  email text,
  dia_preferido text,
  zona text,
  campus_id uuid,
  created_at timestamptz,
  estado text,
  inicio_corto_plazo boolean,
  entro_grupo_vida boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
#variable_conflict use_column
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL
     OR NOT (coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])
             && ARRAY['admin', 'pastor', 'director-general']) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT i.id, i.usuario_id, u.nombre::text, u.apellido::text, u.telefono::text, u.email::text,
         i.dia_preferido, i.zona, i.campus_id, i.created_at, i.estado, f.corto_plazo, f.grupo_vida
    FROM public.interes_grupo_vida i
    JOIN public.usuarios u ON u.id = i.usuario_id
   CROSS JOIN LATERAL public.interes_grupo_vida_embudo(i.usuario_id, i.created_at) f
   WHERE public.puede_ver_usuario(v_yo, i.usuario_id)
     AND (p_campus IS NULL
          OR EXISTS (SELECT 1 FROM public.usuario_campus uc
                      WHERE uc.usuario_id = i.usuario_id AND uc.campus_id = p_campus))
   ORDER BY i.created_at DESC, i.id;
END;
$function$;

COMMENT ON FUNCTION public.interes_grupo_vida_listado(uuid) IS
  'S3: interests in Grupos de Vida with contact, preferences, estado and funnel status, for admin, pastor and director general within puede_ver_usuario.';

REVOKE ALL ON FUNCTION public.interes_grupo_vida_listado(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_grupo_vida_listado(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.interes_grupo_vida_marcar(p_id uuid, p_estado text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL
     OR NOT (coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])
             && ARRAY['admin', 'pastor', 'director-general']) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_estado IS NULL OR p_estado NOT IN ('ubicado', 'descartado') THEN
    RAISE EXCEPTION 'estado_invalido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.interes_grupo_vida i
     SET estado = p_estado
   WHERE i.id = p_id
     AND public.puede_ver_usuario(v_yo, i.usuario_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'interes_no_encontrado' USING ERRCODE = 'P0002';
  END IF;
END;
$function$;

COMMENT ON FUNCTION public.interes_grupo_vida_marcar(uuid, text) IS
  'S3: admin, pastor or director general marks an interest ubicado or descartado (within puede_ver_usuario).';

REVOKE ALL ON FUNCTION public.interes_grupo_vida_marcar(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_grupo_vida_marcar(uuid, text) TO authenticated;

-- ── 6. The funnel metric (S4) ────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.interes_grupo_vida_metrica(p_campus uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_direccion boolean;
  v_campus_de uuid[];
  v_resultado jsonb;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  v_direccion := coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])
                 && ARRAY['admin', 'pastor', 'director-general'];
  IF NOT v_direccion THEN
    IF NOT EXISTS (SELECT 1 FROM public.segmento_lideres sl
                    WHERE sl.usuario_id = v_yo AND sl.tipo_lider = 'director_etapa') THEN
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
    END IF;
    SELECT coalesce(array_agg(DISTINCT g.campus_id), ARRAY[]::uuid[])
      INTO v_campus_de
      FROM public.segmento_lideres sl
      JOIN public.director_etapa_grupos deg ON deg.director_etapa_id = sl.id
      JOIN public.grupos g ON g.id = deg.grupo_id
     WHERE sl.usuario_id = v_yo
       AND sl.tipo_lider = 'director_etapa'
       AND g.eliminado = false
       AND g.campus_id IS NOT NULL;
  END IF;

  WITH base AS (
    SELECT date_trunc('week', i.created_at AT TIME ZONE
             coalesce(nullif(current_setting('app.zona_horaria', true), ''), 'America/Caracas'))::date AS semana,
           f.corto_plazo,
           f.grupo_vida
      FROM public.interes_grupo_vida i
     CROSS JOIN LATERAL public.interes_grupo_vida_embudo(i.usuario_id, i.created_at) f
     WHERE (p_campus IS NULL
            OR EXISTS (SELECT 1 FROM public.usuario_campus uc
                        WHERE uc.usuario_id = i.usuario_id AND uc.campus_id = p_campus))
       AND CASE WHEN v_direccion THEN public.puede_ver_usuario(v_yo, i.usuario_id)
                ELSE EXISTS (SELECT 1 FROM public.usuario_campus uc
                              WHERE uc.usuario_id = i.usuario_id AND uc.campus_id = ANY (v_campus_de))
           END
  ), semanas AS (
    SELECT b.semana,
           count(*)::int AS interesados,
           (count(*) FILTER (WHERE b.corto_plazo))::int AS iniciaron_corto_plazo,
           (count(*) FILTER (WHERE b.grupo_vida))::int AS entraron_grupo_vida,
           (count(*) FILTER (WHERE NOT b.corto_plazo AND NOT b.grupo_vida))::int AS sin_accion
      FROM base b
     GROUP BY b.semana
  )
  SELECT jsonb_build_object(
           'totales', jsonb_build_object(
             'interesados', coalesce(sum(s.interesados), 0)::int,
             'iniciaron_corto_plazo', coalesce(sum(s.iniciaron_corto_plazo), 0)::int,
             'entraron_grupo_vida', coalesce(sum(s.entraron_grupo_vida), 0)::int,
             'sin_accion', coalesce(sum(s.sin_accion), 0)::int),
           'por_semana', coalesce(jsonb_agg(jsonb_build_object(
             'semana', s.semana,
             'interesados', s.interesados,
             'iniciaron_corto_plazo', s.iniciaron_corto_plazo,
             'entraron_grupo_vida', s.entraron_grupo_vida,
             'sin_accion', s.sin_accion) ORDER BY s.semana DESC), '[]'::jsonb))
    INTO v_resultado
    FROM semanas s;

  RETURN v_resultado;
END;
$function$;

COMMENT ON FUNCTION public.interes_grupo_vida_metrica(uuid) IS
  'S4: Grupo de Vida funnel counts (interesados, iniciaron_corto_plazo, entraron_grupo_vida, sin_accion; 12 weeks from each registration), totals and by week. Dirección within puede_ver_usuario; a director de etapa within the campuses of their groups. Counts only.';

REVOKE ALL ON FUNCTION public.interes_grupo_vida_metrica(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_grupo_vida_metrica(uuid) TO authenticated;
