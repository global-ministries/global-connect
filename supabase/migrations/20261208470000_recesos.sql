-- Recesos: weeks or days without activity that do not count in the
-- statistics (odd/tasks/recesos-y-temporadas.md, T1, S1-S3):
--   S1 "en el sistema deberiamos poder cargar esas semanas para que no cuente
--      en el % de asistencia general" … "es posible las fechas pasadas
--      configurar esos dias para que no cuente??" → past dates are allowed.
--   S2 "se debe poder configurar por segmento, area, etc." → one table for
--      every ámbito, scoped to the whole church, a segmento (Grupos de Vida),
--      a campus or a Dream Team equipo (área).
--   S3 «Admin, pastor y Dirección de GdV» configure them.
--
-- 1. public.recesos (new table): id, ambito ('grupos_vida', 'dream_team',
--    'ninos', 'estudiantes'), fecha_inicio, fecha_fin (>= fecha_inicio, at
--    most 366 days after it: a receso is a vacation or a holiday, not a
--    season; a longer range is a typing mistake that would erase a year),
--    motivo (not blank), scope columns segmento_id (only grupos_vida),
--    campus_id (any ámbito), equipo_id (any ámbito but grupos_vida),
--    created_by, created_at, updated_at. Scope: every non-NULL scope column
--    must match (all NULL = the whole church for that ámbito; segmento_id and
--    campus_id together = that segmento in that campus). RLS on, no policy,
--    no privilege for anon or authenticated: read and written only through
--    the functions below.
--
-- 2. recesos_listar(p_ambito text) → jsonb
--      {"ambito", "puede_editar", "recesos": [{"id", "fecha_inicio",
--       "fecha_fin", "motivo", "segmento_id", "segmento", "campus_id",
--       "campus", "equipo_id", "equipo"}]}
--    ordered by fecha_inicio desc, fecha_fin desc, id. Readers: grupos_vida
--    → admin, pastor, the Dirección de Grupos de Vida
--    (copiloto_es_direccion_gdv), director general and director de etapa;
--    other ámbitos → admin and pastor (T3 widens them). puede_editar = the
--    caller may save or delete in that ámbito.
--    Errors: sin_autoridad (42501), ambito_invalido (22023).
--
-- 3. recesos_guardar(p_ambito, p_fecha_inicio, p_fecha_fin, p_motivo,
--      p_segmento DEFAULT NULL, p_campus DEFAULT NULL, p_equipo DEFAULT
--      NULL, p_id DEFAULT NULL) → uuid
--    Creates (p_id NULL) or replaces (p_id) a receso; returns its id. Editors
--    (S3): admin and pastor every ámbito; the Dirección de Grupos de Vida
--    grupos_vida only (when replacing, both the stored and the new ámbito).
--    Past dates are allowed. motivo is trimmed.
--    Errors, in this order: sin_autoridad (42501: no session, or not an
--    editor), ambito_invalido, receso_no_encontrado (P0002), sin_autoridad
--    (the ámbito is not the caller's), fechas_invalidas (a date missing or
--    fecha_fin < fecha_inicio), rango_demasiado_largo (fecha_fin -
--    fecha_inicio > 366 days), motivo_vacio, segmento_invalido (unknown, or
--    the ámbito is not grupos_vida), campus_invalido (unknown),
--    equipo_invalido (unknown, or the ámbito is grupos_vida); the others
--    22023. Nothing is written on error.
--
-- 4. recesos_eliminar(p_id uuid) → uuid
--    Deletes a receso; returns its id. Same editors as 3 for the receso's
--    ámbito. Errors: sin_autoridad (42501), receso_no_encontrado (P0002).
--
-- 5. gdv_semana_en_receso(p_grupo uuid, p_desde date) → boolean (internal)
--    Whether the Monday-Sunday week that contains p_desde (any day of it) is
--    a receso week for that Grupo de Vida: the grupos_vida recesos whose
--    scope matches the group (whole church, its segmento_id, its campus_id,
--    or both) cover at least 4 of the 7 days of that week (their union).
--    «Most of the week» makes «las últimas dos semanas de diciembre» work
--    however the dates are typed: 19 dic-31 dic 2026 marks the weeks of
--    21-27 dic (7 days) and 28 dic-3 ene (4 days), not 14-20 dic (2 days);
--    a one-day holiday does not remove a week. The rule reads only the
--    group's segmento_id and campus_id. EXECUTE for authenticated and
--    service_role: the view v_salud_miembros_grupo calls it, and a view
--    runs its functions with the privileges of the role reading it (the
--    service client, the definer functions that read the view, or a session
--    the view is granted to); it only says whether a group's week is in
--    receso. The attendance functions run as definer.
--
-- 6. gdv_receso_semana(p_grupo uuid, p_fecha date) → jsonb (T4, the
--    leader's notice «Estás en vacaciones: esta asistencia no cuenta»)
--      {"en_receso": boolean, "motivo": text|null, "fecha_inicio": date|null,
--       "fecha_fin": date|null}
--    en_receso = gdv_semana_en_receso(p_grupo, p_fecha) (5, the same rule).
--    When en_receso, motivo and dates of the grupos_vida receso of the
--    group's scope that covers most days of that Monday-Sunday week (ties:
--    latest fecha_inicio, then id); all three NULL otherwise. Callers:
--    whoever sees the group (public.puede_ver_grupo, the rule of the group
--    and attendance screens: its leaders and members, its directors, admin
--    and pastor). Errors: sin_autoridad (42501: no session, or the caller
--    does not see the group).
--
-- Every function runs with definer rights and search_path ''; EXECUTE for
-- authenticated (2-6) and service_role (5), never anon.
--
-- Blast radius: one new table and six new functions. No existing function,
-- table, row or policy changes (20261208480000 makes the attendance
-- functions read 5).
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.gdv_receso_semana(uuid, date);
--   DROP FUNCTION IF EXISTS public.gdv_semana_en_receso(uuid, date);
--   DROP FUNCTION IF EXISTS public.recesos_eliminar(uuid);
--   DROP FUNCTION IF EXISTS public.recesos_guardar(text, date, date, text, uuid, uuid, uuid, uuid);
--   DROP FUNCTION IF EXISTS public.recesos_listar(text);
--   DROP TABLE IF EXISTS public.recesos;
-- (20261208480000 must be rolled back first.)

-- ── 1. table ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.recesos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ambito text NOT NULL
    CONSTRAINT recesos_ambito_check CHECK (ambito IN ('grupos_vida', 'dream_team', 'ninos', 'estudiantes')),
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  motivo text NOT NULL CONSTRAINT recesos_motivo_check CHECK (btrim(motivo) <> ''),
  segmento_id uuid REFERENCES public.segmentos(id) ON DELETE CASCADE,
  campus_id uuid REFERENCES public.campus(id) ON DELETE CASCADE,
  equipo_id uuid REFERENCES public.dream_team_equipos(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recesos_fechas_check CHECK (fecha_fin >= fecha_inicio),
  CONSTRAINT recesos_rango_check CHECK (fecha_fin - fecha_inicio <= 366),
  CONSTRAINT recesos_segmento_check CHECK (segmento_id IS NULL OR ambito = 'grupos_vida'),
  CONSTRAINT recesos_equipo_check CHECK (equipo_id IS NULL OR ambito <> 'grupos_vida')
);

COMMENT ON TABLE public.recesos IS
  'Recesos (recesos-y-temporadas T1, S1-S3): date ranges without activity of an ámbito (grupos_vida, dream_team, '
  'ninos, estudiantes) that do not count in its statistics, for the whole church or a segmento (grupos_vida), '
  'campus or Dream Team equipo (every non-NULL scope column must match). Written only by recesos_guardar and '
  'recesos_eliminar, read through recesos_listar, gdv_semana_en_receso and gdv_receso_semana.';

ALTER TABLE public.recesos ENABLE ROW LEVEL SECURITY;
-- Default privileges hand anon and authenticated everything; start from none.
REVOKE ALL ON public.recesos FROM PUBLIC, anon, authenticated;

-- ── 2. read ──────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.recesos_listar(p_ambito text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_edita boolean;
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_ambito IS NULL OR p_ambito NOT IN ('grupos_vida', 'dream_team', 'ninos', 'estudiantes') THEN
    RAISE EXCEPTION 'ambito_invalido' USING ERRCODE = '22023',
      HINT = 'El ámbito es grupos_vida, dream_team, ninos o estudiantes.';
  END IF;
  v_edita := public.es_admin_o_pastor(auth.uid())
             OR (p_ambito = 'grupos_vida' AND public.copiloto_es_direccion_gdv());
  IF NOT v_edita
     AND NOT (p_ambito = 'grupos_vida'
              AND coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])
                  && ARRAY['director-general', 'director-etapa']) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'ambito', p_ambito,
    'puede_editar', v_edita,
    'recesos', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', r.id, 'fecha_inicio', r.fecha_inicio, 'fecha_fin', r.fecha_fin, 'motivo', r.motivo,
               'segmento_id', r.segmento_id, 'segmento', s.nombre,
               'campus_id', r.campus_id, 'campus', c.nombre,
               'equipo_id', r.equipo_id, 'equipo', e.label)
             ORDER BY r.fecha_inicio DESC, r.fecha_fin DESC, r.id)
        FROM public.recesos r
        LEFT JOIN public.segmentos s ON s.id = r.segmento_id
        LEFT JOIN public.campus c ON c.id = r.campus_id
        LEFT JOIN public.dream_team_equipos e ON e.id = r.equipo_id
       WHERE r.ambito = p_ambito), '[]'::jsonb));
END;
$function$;

COMMENT ON FUNCTION public.recesos_listar(text) IS
  'Recesos T1 (S1-S3): the recesos of an ámbito, newest first, with their scope names and whether the caller may '
  'edit them. grupos_vida: admin, pastor, Dirección de Grupos de Vida, director general, director de etapa; other '
  'ámbitos: admin and pastor. Errors: sin_autoridad, ambito_invalido.';

REVOKE ALL ON FUNCTION public.recesos_listar(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recesos_listar(text) TO authenticated;

-- ── 3. save ──────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.recesos_guardar(
  p_ambito text,
  p_fecha_inicio date,
  p_fecha_fin date,
  p_motivo text,
  p_segmento uuid DEFAULT NULL,
  p_campus uuid DEFAULT NULL,
  p_equipo uuid DEFAULT NULL,
  p_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_admin boolean := public.es_admin_o_pastor(auth.uid());
  v_dgdv boolean := public.copiloto_es_direccion_gdv();
  v_ambito_actual text;
  v_id uuid;
BEGIN
  IF v_yo IS NULL OR NOT (v_admin OR v_dgdv) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo admin, pastor o la Dirección de Grupos de Vida configuran recesos.';
  END IF;
  IF p_ambito IS NULL OR p_ambito NOT IN ('grupos_vida', 'dream_team', 'ninos', 'estudiantes') THEN
    RAISE EXCEPTION 'ambito_invalido' USING ERRCODE = '22023',
      HINT = 'El ámbito es grupos_vida, dream_team, ninos o estudiantes.';
  END IF;
  IF p_id IS NOT NULL THEN
    SELECT r.ambito INTO v_ambito_actual FROM public.recesos r WHERE r.id = p_id FOR UPDATE;
    IF v_ambito_actual IS NULL THEN
      RAISE EXCEPTION 'receso_no_encontrado' USING ERRCODE = 'P0002';
    END IF;
  END IF;
  -- The Dirección de Grupos de Vida configures the Grupos de Vida only.
  IF NOT v_admin AND (p_ambito <> 'grupos_vida' OR coalesce(v_ambito_actual, 'grupos_vida') <> 'grupos_vida') THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'La Dirección de Grupos de Vida configura solo los recesos de Grupos de Vida.';
  END IF;
  IF p_fecha_inicio IS NULL OR p_fecha_fin IS NULL OR p_fecha_fin < p_fecha_inicio THEN
    RAISE EXCEPTION 'fechas_invalidas' USING ERRCODE = '22023',
      HINT = 'Indica la fecha de inicio y la de fin; la de fin no puede ser anterior.';
  END IF;
  IF p_fecha_fin - p_fecha_inicio > 366 THEN
    RAISE EXCEPTION 'rango_demasiado_largo' USING ERRCODE = '22023',
      HINT = 'Un receso dura como máximo un año (366 días); revisa las fechas.';
  END IF;
  IF p_motivo IS NULL OR btrim(p_motivo) = '' THEN
    RAISE EXCEPTION 'motivo_vacio' USING ERRCODE = '22023',
      HINT = 'Indica el motivo del receso.';
  END IF;
  IF p_segmento IS NOT NULL
     AND (p_ambito <> 'grupos_vida' OR NOT EXISTS (SELECT 1 FROM public.segmentos s WHERE s.id = p_segmento)) THEN
    RAISE EXCEPTION 'segmento_invalido' USING ERRCODE = '22023',
      HINT = 'El segmento no existe o el receso no es de Grupos de Vida.';
  END IF;
  IF p_campus IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.campus c WHERE c.id = p_campus) THEN
    RAISE EXCEPTION 'campus_invalido' USING ERRCODE = '22023',
      HINT = 'El campus no existe.';
  END IF;
  IF p_equipo IS NOT NULL
     AND (p_ambito = 'grupos_vida' OR NOT EXISTS (SELECT 1 FROM public.dream_team_equipos e WHERE e.id = p_equipo)) THEN
    RAISE EXCEPTION 'equipo_invalido' USING ERRCODE = '22023',
      HINT = 'El área no existe o el receso es de Grupos de Vida (usa el segmento).';
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.recesos (ambito, fecha_inicio, fecha_fin, motivo, segmento_id, campus_id, equipo_id, created_by) -- noqa: insert-into
    VALUES (p_ambito, p_fecha_inicio, p_fecha_fin, btrim(p_motivo), p_segmento, p_campus, p_equipo, v_yo)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.recesos r
       SET ambito = p_ambito, fecha_inicio = p_fecha_inicio, fecha_fin = p_fecha_fin, motivo = btrim(p_motivo),
           segmento_id = p_segmento, campus_id = p_campus, equipo_id = p_equipo, updated_at = now()
     WHERE r.id = p_id
    RETURNING r.id INTO v_id;
  END IF;

  RETURN v_id;
END;
$function$;

COMMENT ON FUNCTION public.recesos_guardar(text, date, date, text, uuid, uuid, uuid, uuid) IS
  'Recesos T1 (S1-S3): creates (p_id NULL) or replaces a receso of an ámbito for the whole church or a segmento '
  '(grupos_vida), campus or Dream Team equipo; past dates allowed; returns its id. Admin and pastor every ámbito, '
  'the Dirección de Grupos de Vida grupos_vida only. Errors: sin_autoridad, ambito_invalido, receso_no_encontrado, '
  'fechas_invalidas, rango_demasiado_largo (more than 366 days), motivo_vacio, segmento_invalido, campus_invalido, '
  'equipo_invalido.';

REVOKE ALL ON FUNCTION public.recesos_guardar(text, date, date, text, uuid, uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recesos_guardar(text, date, date, text, uuid, uuid, uuid, uuid) TO authenticated;

-- ── 4. delete ────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.recesos_eliminar(p_id uuid)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_admin boolean := public.es_admin_o_pastor(auth.uid());
  v_dgdv boolean := public.copiloto_es_direccion_gdv();
  v_ambito text;
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT (v_admin OR v_dgdv) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo admin, pastor o la Dirección de Grupos de Vida configuran recesos.';
  END IF;
  SELECT r.ambito INTO v_ambito FROM public.recesos r WHERE r.id = p_id FOR UPDATE;
  IF v_ambito IS NULL THEN
    RAISE EXCEPTION 'receso_no_encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF NOT v_admin AND v_ambito <> 'grupos_vida' THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'La Dirección de Grupos de Vida configura solo los recesos de Grupos de Vida.';
  END IF;

  DELETE FROM public.recesos r WHERE r.id = p_id;
  RETURN p_id;
END;
$function$;

COMMENT ON FUNCTION public.recesos_eliminar(uuid) IS
  'Recesos T1 (S3): deletes a receso; returns its id. Admin and pastor every ámbito, the Dirección de Grupos de '
  'Vida grupos_vida only. Errors: sin_autoridad, receso_no_encontrado.';

REVOKE ALL ON FUNCTION public.recesos_eliminar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recesos_eliminar(uuid) TO authenticated;

-- ── 5. Grupos de Vida week in receso (internal) ─────────────────────

CREATE OR REPLACE FUNCTION public.gdv_semana_en_receso(p_grupo uuid, p_desde date)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  -- The Monday-Sunday week of p_desde is a receso week when the grupos_vida recesos of the group's scope cover
  -- at least 4 of its 7 days. Reads only the group's segmento_id and campus_id.
  SELECT (
    SELECT count(DISTINCT d.dia) >= 4
      FROM (SELECT p_desde - (extract(isodow FROM p_desde)::int - 1) AS lunes) w
      JOIN public.grupos g ON g.id = p_grupo
      JOIN public.recesos r
        ON r.ambito = 'grupos_vida'
       AND (r.segmento_id IS NULL OR r.segmento_id = g.segmento_id)
       AND (r.campus_id IS NULL OR r.campus_id = g.campus_id)
       AND r.fecha_inicio <= w.lunes + 6
       AND r.fecha_fin >= w.lunes
      CROSS JOIN LATERAL generate_series(greatest(r.fecha_inicio, w.lunes), least(r.fecha_fin, w.lunes + 6),
                                         interval '1 day') AS d(dia));
$function$;

COMMENT ON FUNCTION public.gdv_semana_en_receso(uuid, date) IS
  'Recesos T1 (S1, S2): whether the Monday-Sunday week of p_desde is a receso week for that Grupo de Vida: the '
  'grupos_vida recesos of its scope (whole church, its segmento, its campus) cover at least 4 of the 7 days. Its '
  'attendance that week is kept but does not count, nor does a missing report. Called by the view '
  'v_salud_miembros_grupo, so every role that reads the view runs it (authenticated, service_role).';

REVOKE ALL ON FUNCTION public.gdv_semana_en_receso(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_semana_en_receso(uuid, date) TO authenticated, service_role;

-- ── 6. the week of a group, for whoever sees it (T4) ──────────────────

CREATE OR REPLACE FUNCTION public.gdv_receso_semana(p_grupo uuid, p_fecha date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_lunes date := p_fecha - (extract(isodow FROM p_fecha)::int - 1);
  v_en_receso boolean;
  v_motivo text;
  v_inicio date;
  v_fin date;
BEGIN
  IF v_yo IS NULL OR NOT coalesce(public.puede_ver_grupo(v_yo, p_grupo), false) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo quien ve el grupo consulta si su semana es de receso.';
  END IF;

  v_en_receso := coalesce(public.gdv_semana_en_receso(p_grupo, p_fecha), false);
  IF v_en_receso THEN
    -- The receso of the group's scope covering most days of the week; ties: the latest.
    SELECT r.motivo, r.fecha_inicio, r.fecha_fin INTO v_motivo, v_inicio, v_fin
      FROM public.grupos g
      JOIN public.recesos r
        ON r.ambito = 'grupos_vida'
       AND (r.segmento_id IS NULL OR r.segmento_id = g.segmento_id)
       AND (r.campus_id IS NULL OR r.campus_id = g.campus_id)
       AND r.fecha_inicio <= v_lunes + 6
       AND r.fecha_fin >= v_lunes
     WHERE g.id = p_grupo
     ORDER BY least(r.fecha_fin, v_lunes + 6) - greatest(r.fecha_inicio, v_lunes) DESC, r.fecha_inicio DESC, r.id
     LIMIT 1;
  END IF;

  RETURN jsonb_build_object('en_receso', v_en_receso, 'motivo', v_motivo,
                            'fecha_inicio', v_inicio, 'fecha_fin', v_fin);
END;
$function$;

COMMENT ON FUNCTION public.gdv_receso_semana(uuid, date) IS
  'Recesos T4 (S1, S2): whether the Monday-Sunday week of p_fecha is a receso week for that Grupo de Vida (the '
  'rule of gdv_semana_en_receso) and, if so, motivo and dates of the receso covering most of it (ties: the latest '
  'fecha_inicio). For whoever sees the group (puede_ver_grupo). Errors: sin_autoridad.';

REVOKE ALL ON FUNCTION public.gdv_receso_semana(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdv_receso_semana(uuid, date) TO authenticated;
