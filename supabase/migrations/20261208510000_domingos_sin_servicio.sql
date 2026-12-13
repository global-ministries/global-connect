-- Domingos sin servicio (odd/tasks/recesos-y-temporadas.md, T3, S2: "se debe
-- poder configurar por segmento, area, etc.. porque hay domingos que no hay
-- servicio y alli no se pasa asistencia"): a day covered by a receso of the
-- Dream Team, Niños or Estudiantes ámbito (public.recesos, 20261208470000)
-- leaves that ámbito's statistics. Taking attendance is untouched
-- (dream_team_turno_activo_en, ninos_turno_ocurre_en and every registrar /
-- marcar path keep their calendar); what was recorded that day is kept and
-- simply not counted.
--
-- 1. receso_cubre(p_ambito text, p_fecha date, p_campus uuid, p_equipo uuid)
--      → boolean (STABLE, definer rights, search_path ''; internal: no EXECUTE
--      for PUBLIC, anon or authenticated — every reader is a definer function)
--    True when a receso of that ámbito covers p_fecha (fecha_inicio <= p_fecha
--    <= fecha_fin) and applies to the scope: its campus_id is NULL or
--    p_campus, its equipo_id is NULL or p_equipo or an ancestor of p_equipo
--    (up to 16 levels), and it has no segmento (segmento recesos are Grupos
--    de Vida only and never match here). Rule of L10: a receso is per DAY.
--
-- 2. recesos_equipos_ambito(p_ambito text) → uuid[] (internal: no EXECUTE
--    for PUBLIC, anon or authenticated). The equipos (active or not) that
--    belong to the ámbito: ninos → the Niños equipos (ninos_voluntarios_equipos)
--    and their ancestors (the Niños root: «todo Niños»), estudiantes → the
--    Estudiantes equipos (estudiantes_voluntarios_equipos, the ámbito Transit
--    included) and their ancestors, dream_team → the equipos outside the Niños
--    and Estudiantes ones (dream_team_asistencia_propias) and outside the
--    subtrees of experiencia 'grupos_vida' (Grupos de Vida has its own ámbito
--    and recesos); '{}' for any other ámbito.
--    recesos_equipos_dirigidos(p_ambito text) → uuid[] (internal, as above).
--    The equipos of the caller's Dream Team director subtrees
--    (copiloto_equipos_dirigidos) that belong to the ámbito
--    (recesos_equipos_ambito); '{}' for any other ámbito or nobody.
--
-- 3. recesos_listar / recesos_guardar / recesos_eliminar (same signatures,
--    keys, errors and grants as 20261208470000). Besides admin and pastor
--    (every ámbito) and the Dirección de Grupos de Vida (grupos_vida), a
--    Dream Team director now configures dream_team, ninos and estudiantes
--    recesos of the equipos of 2: listar reads such an ámbito (puede_editar
--    true) when 2 is not empty, and each item gains puede_editar (the caller
--    may save or delete that receso: the rule below); guardar and eliminar
--    need the receso's
--    equipo_id (the stored one and, when saving, the new one) in 2. A receso
--    of those ámbitos without equipo (the whole church or a whole campus)
--    stays admin and pastor only. Error order unchanged: sin_autoridad first
--    when the caller is none of admin, pastor, Dirección de GdV or a director
--    with some equipo (copiloto_equipos_dirigidos not empty). listar also
--    returns equipos [{id, label}] by label: the active equipos the caller may
--    give a receso of the ámbito (admin and pastor: recesos_equipos_ambito;
--    a director: recesos_equipos_dirigidos; [] for grupos_vida), the «Área»
--    choices of the recesos screen.
--
-- 4. Statistics that leave a day in receso (same signatures, keys and grants;
--    with no receso saved every result is the previous one, plus the new
--    en_receso keys, false):
--    Dream Team (ámbito dream_team, scope: the turno's campus and the equipo):
--      dream_team_cobertura_sin_cubrir: an occurrence whose equipo (holding
--        the minimum) is in receso that day is not below its minimum (its
--        consumers dream_team_cobertura_resumen.turnos_sin_cubrir /
--        por_subarea / urgentes_turnos and dream_team_cobertura_urgentes
--        inherit it).
--      dream_team_cobertura_resumen: faltas_ultimo_turno takes the last past
--        occurrence of each turno that is not in receso for the área; the
--        absences of a sub-área in receso that day are left out.
--    Niños (ámbito ninos, scope: the salón's campus and equipo, or the
--    volunteer's equipo and the turno's campus):
--      ninos_iglesia_serie, ninos_programas_serie: each domingo gains
--        en_receso (every active salón of the caller's scope is in receso that
--        day, and there is one); check-ins (and primera vez) of a salón in
--        receso that day are not counted (0 when the whole scope is).
--      ninos_reporte_asistencia: check-ins of a salón in receso that day leave
--        salones, dias, meses and totales (ninos, checkins, dias, promedio,
--        turnos, areas). nuevos: a child whose first check-in ever is on a
--        day in receso for its salón is not new (as ninos_programas_serie).
--        ausentes: the windows are measured in the Sundays not in receso for
--        each salón (the 2 newest up to the reference Sunday are «recent»,
--        the 4 before them «before»; without recesos the previous 14 and 35
--        days), and check-ins on days in receso do not count, so recesos do
--        not make regulars «dejaron de venir».
--      ninos_reporte_voluntarios: the services of a volunteer whose equipo is
--        in receso that day leave servicios and voluntarios; faltas_seguidas
--        skips them.
--      ninos_cobertura_resumen: the áreas in receso on the next Sunday leave
--        the puestos (and count as minimum 0 when a person called by two áreas
--        is placed); new key en_receso = every área of the scope is in receso
--        that Sunday (and there is one): then puestos 0, filas [].
--    Estudiantes (ámbito estudiantes, scope: the group's campus and
--    sub-área, or the volunteer's equipo and the turno's campus):
--      estudiantes_iglesia_serie: each domingo gains en_receso (every active
--        group of the scope is in receso that day, and there is one); the
--        meetings of a group in receso that day are not counted.
--      estudiantes_reporte_fechas: a day in receso for the group is not an
--        expected date, so reuniones_esperadas, sin_marcar and nadie_marco of
--        estudiantes_reporte_grupo / _asistencia / _detalle leave it. A
--        meeting held that day is still a meeting.
--      estudiantes_reporte_voluntarios: as ninos_reporte_voluntarios.
--
-- Every body is the latest one (20261208360000 for Dream Team coverage,
-- 20261208410000 / 20261208420000 for the series, 20261010120000,
-- 20261108110000 and 20261208440000 for Niños, 20261102140000 and
-- 20261101130000 for Estudiantes, 20261208470000 for the recesos RPCs) with
-- only the receso filters, en_receso keys and director authority added.
--
-- Blast radius: three new functions (1, 2) and the bodies of fourteen functions
-- (3 and 4). No table, policy, privilege or row changes. New keys:
-- domingos[].en_receso (ninos_iglesia_serie, ninos_programas_serie,
-- estudiantes_iglesia_serie), en_receso (ninos_cobertura_resumen),
-- recesos[].puede_editar and equipos (recesos_listar).
--
-- Rollback: re-run the bodies named above from their migrations, then
--   DROP FUNCTION IF EXISTS public.recesos_equipos_dirigidos(text);
--   DROP FUNCTION IF EXISTS public.recesos_equipos_ambito(text);
--   DROP FUNCTION IF EXISTS public.receso_cubre(text, date, uuid, uuid);

-- ── 1. helper: a day in receso for a scope ───────────────────────────

CREATE OR REPLACE FUNCTION public.receso_cubre(p_ambito text, p_fecha date, p_campus uuid, p_equipo uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.recesos r
     WHERE r.ambito = p_ambito
       AND p_fecha BETWEEN r.fecha_inicio AND r.fecha_fin
       AND r.segmento_id IS NULL
       AND (r.campus_id IS NULL OR r.campus_id = p_campus)
       AND (r.equipo_id IS NULL
            OR r.equipo_id IN (
              WITH RECURSIVE arriba AS (
                SELECT e.id, e.parent_equipo_id, 0 AS profundidad
                  FROM public.dream_team_equipos e
                 WHERE e.id = p_equipo
                UNION ALL
                SELECT p.id, p.parent_equipo_id, a.profundidad + 1
                  FROM public.dream_team_equipos p
                  JOIN arriba a ON p.id = a.parent_equipo_id
                 WHERE a.profundidad < 16
              )
              SELECT a.id FROM arriba a)));
$function$;

COMMENT ON FUNCTION public.receso_cubre(text, date, uuid, uuid) IS
  'Recesos T3 (S2): whether a receso of the ámbito covers that day for the scope: its campus NULL or p_campus, its '
  'equipo NULL or p_equipo or an ancestor; segmento recesos never match. Read by the Dream Team, Niños and '
  'Estudiantes statistics.';

REVOKE ALL ON FUNCTION public.receso_cubre(text, date, uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ── 2. the equipos of an ámbito and the caller's directed ones (internal) ──

CREATE OR REPLACE FUNCTION public.recesos_equipos_ambito(p_ambito text)
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH RECURSIVE gdv AS (
    SELECT e.id, 0 AS profundidad
      FROM public.dream_team_equipos e
     WHERE e.experiencia = 'grupos_vida'
    UNION ALL
    SELECT h.id, g.profundidad + 1
      FROM public.dream_team_equipos h
      JOIN gdv g ON h.parent_equipo_id = g.id
     WHERE g.profundidad < 16
  ),
  -- The Niños / Estudiantes equipos of the ámbito and their ancestors (a receso on the Niños root or on Transit
  -- covers the whole ministry or ámbito).
  ministerio AS (
    SELECT x.id, 0 AS profundidad
      FROM (SELECT q.equipo_id AS id FROM public.ninos_voluntarios_equipos(NULL::uuid) q WHERE p_ambito = 'ninos'
            UNION
            SELECT s.equipo_id FROM public.estudiantes_voluntarios_equipos() s WHERE p_ambito = 'estudiantes') x
    UNION ALL
    SELECT e.parent_equipo_id, m.profundidad + 1
      FROM ministerio m
      JOIN public.dream_team_equipos e ON e.id = m.id
     WHERE e.parent_equipo_id IS NOT NULL AND m.profundidad < 16
  )
  SELECT coalesce(array_agg(d.id), '{}'::uuid[])
    FROM public.dream_team_equipos AS d
   WHERE CASE p_ambito
           WHEN 'ninos' THEN d.id IN (SELECT m.id FROM ministerio m)
           WHEN 'estudiantes' THEN d.id IN (SELECT m.id FROM ministerio m)
           WHEN 'dream_team' THEN NOT EXISTS (SELECT 1 FROM public.dream_team_asistencia_propias() p
                                               WHERE p.equipo_id = d.id)
                                AND d.id NOT IN (SELECT g.id FROM gdv g)
           ELSE false
         END;
$function$;

COMMENT ON FUNCTION public.recesos_equipos_ambito(text) IS
  'Recesos T3: the equipos that belong to the ámbito (ninos: Niños equipos and their ancestors; estudiantes: '
  'Estudiantes equipos and their ancestors; dream_team: the rest but the Grupos de Vida subtrees). Internal.';

REVOKE ALL ON FUNCTION public.recesos_equipos_ambito(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.recesos_equipos_dirigidos(p_ambito text)
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT coalesce(array_agg(d.id), '{}'::uuid[])
    FROM unnest(public.copiloto_equipos_dirigidos()) AS d(id)
   WHERE d.id IN (SELECT a.id FROM unnest(public.recesos_equipos_ambito(p_ambito)) AS a(id));
$function$;

COMMENT ON FUNCTION public.recesos_equipos_dirigidos(text) IS
  'Recesos T3: the equipos of the caller''s Dream Team director subtrees that belong to the ámbito '
  '(recesos_equipos_ambito). Internal.';

REVOKE ALL ON FUNCTION public.recesos_equipos_dirigidos(text) FROM PUBLIC, anon, authenticated;

-- ── 3. recesos RPCs: directors of the área ──────────────────────────

CREATE OR REPLACE FUNCTION public.recesos_listar(p_ambito text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_edita boolean;
  v_admin boolean;
  v_dgdv boolean;
  v_dirigidos uuid[];
  v_opciones uuid[];
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_ambito IS NULL OR p_ambito NOT IN ('grupos_vida', 'dream_team', 'ninos', 'estudiantes') THEN
    RAISE EXCEPTION 'ambito_invalido' USING ERRCODE = '22023',
      HINT = 'El ámbito es grupos_vida, dream_team, ninos o estudiantes.';
  END IF;
  v_admin := coalesce(public.es_admin_o_pastor(auth.uid()), false);
  v_dgdv := p_ambito = 'grupos_vida' AND coalesce(public.copiloto_es_direccion_gdv(), false);
  v_dirigidos := CASE WHEN p_ambito <> 'grupos_vida' THEN public.recesos_equipos_dirigidos(p_ambito)
                      ELSE '{}'::uuid[] END;
  v_edita := v_admin OR v_dgdv OR cardinality(v_dirigidos) > 0;
  IF NOT v_edita
     AND NOT (p_ambito = 'grupos_vida'
              AND coalesce(public.obtener_roles_usuario(auth.uid()), ARRAY[]::text[])
                  && ARRAY['director-general', 'director-etapa']) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  -- The equipos the caller may give a receso of the ámbito (the «Área» choices); none for Grupos de Vida.
  v_opciones := CASE WHEN p_ambito = 'grupos_vida' THEN '{}'::uuid[]
                     WHEN v_admin THEN public.recesos_equipos_ambito(p_ambito)
                     ELSE v_dirigidos END;

  RETURN jsonb_build_object(
    'ambito', p_ambito,
    'puede_editar', v_edita,
    'equipos', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', e.id, 'label', e.label) ORDER BY e.label, e.id)
        FROM public.dream_team_equipos e
       WHERE e.activo AND e.id = ANY (v_opciones)), '[]'::jsonb),
    'recesos', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', r.id, 'fecha_inicio', r.fecha_inicio, 'fecha_fin', r.fecha_fin, 'motivo', r.motivo,
               'segmento_id', r.segmento_id, 'segmento', s.nombre,
               'campus_id', r.campus_id, 'campus', c.nombre,
               'equipo_id', r.equipo_id, 'equipo', e.label,
               -- The rule of recesos_guardar / recesos_eliminar for this row.
               'puede_editar', v_admin OR v_dgdv
                               OR (r.equipo_id IS NOT NULL AND r.equipo_id = ANY (v_dirigidos)))
             ORDER BY r.fecha_inicio DESC, r.fecha_fin DESC, r.id)
        FROM public.recesos r
        LEFT JOIN public.segmentos s ON s.id = r.segmento_id
        LEFT JOIN public.campus c ON c.id = r.campus_id
        LEFT JOIN public.dream_team_equipos e ON e.id = r.equipo_id
       WHERE r.ambito = p_ambito), '[]'::jsonb));
END;
$function$;

COMMENT ON FUNCTION public.recesos_listar(text) IS
  'Recesos T1/T3 (S1-S3): the recesos of an ámbito, newest first, with their scope names, whether the caller may '
  'edit the ámbito (puede_editar) and each receso (recesos[].puede_editar, the rule of recesos_guardar), and the '
  'active equipos the caller may give a receso (equipos [{id, label}]: admin and pastor every equipo of the ámbito, '
  'a director their directed ones, [] for grupos_vida). Readers: '
  'grupos_vida: admin, pastor, Dirección de Grupos de Vida, director general, director de etapa; other '
  'ámbitos: admin, pastor and the Dream Team directors of some equipo of the ámbito (recesos_equipos_dirigidos). '
  'Errors: sin_autoridad, ambito_invalido.';

REVOKE ALL ON FUNCTION public.recesos_listar(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recesos_listar(text) TO authenticated;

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
  v_equipo_actual uuid;
  v_id uuid;
BEGIN
  IF v_yo IS NULL OR NOT (v_admin OR v_dgdv OR cardinality(public.copiloto_equipos_dirigidos()) > 0) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo admin, pastor, la Dirección de Grupos de Vida o la dirección del área configuran recesos.';
  END IF;
  IF p_ambito IS NULL OR p_ambito NOT IN ('grupos_vida', 'dream_team', 'ninos', 'estudiantes') THEN
    RAISE EXCEPTION 'ambito_invalido' USING ERRCODE = '22023',
      HINT = 'El ámbito es grupos_vida, dream_team, ninos o estudiantes.';
  END IF;
  IF p_id IS NOT NULL THEN
    SELECT r.ambito, r.equipo_id INTO v_ambito_actual, v_equipo_actual
      FROM public.recesos r WHERE r.id = p_id FOR UPDATE;
    IF v_ambito_actual IS NULL THEN
      RAISE EXCEPTION 'receso_no_encontrado' USING ERRCODE = 'P0002';
    END IF;
  END IF;
  -- The Dirección de Grupos de Vida configures the Grupos de Vida; a director the equipos of their área (the
  -- stored receso and the new one); a receso of a whole ámbito or campus stays with admin and pastor.
  IF NOT v_admin
     AND NOT (CASE WHEN p_ambito = 'grupos_vida' THEN v_dgdv
                   ELSE p_equipo IS NOT NULL AND p_equipo = ANY (public.recesos_equipos_dirigidos(p_ambito)) END
              AND (p_id IS NULL
                   OR CASE WHEN v_ambito_actual = 'grupos_vida' THEN v_dgdv
                           ELSE v_equipo_actual IS NOT NULL
                                AND v_equipo_actual = ANY (public.recesos_equipos_dirigidos(v_ambito_actual)) END)) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Ese receso no es de tu ámbito o de tu área; los de toda la iglesia o un campus los configuran admin y pastor.';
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
  'Recesos T1/T3 (S1-S3): creates (p_id NULL) or replaces a receso of an ámbito for the whole church or a segmento '
  '(grupos_vida), campus or Dream Team equipo; past dates allowed; returns its id. Admin and pastor every ámbito, '
  'the Dirección de Grupos de Vida grupos_vida, a Dream Team director the dream_team / ninos / estudiantes recesos '
  'of an equipo of their área (recesos_equipos_dirigidos; stored and new). Errors: sin_autoridad, ambito_invalido, '
  'receso_no_encontrado, fechas_invalidas, rango_demasiado_largo (more than 366 days), motivo_vacio, '
  'segmento_invalido, campus_invalido, equipo_invalido.';

REVOKE ALL ON FUNCTION public.recesos_guardar(text, date, date, text, uuid, uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recesos_guardar(text, date, date, text, uuid, uuid, uuid, uuid) TO authenticated;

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
  v_equipo uuid;
BEGIN
  IF public.ninos_usuario_actual() IS NULL
     OR NOT (v_admin OR v_dgdv OR cardinality(public.copiloto_equipos_dirigidos()) > 0) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo admin, pastor, la Dirección de Grupos de Vida o la dirección del área configuran recesos.';
  END IF;
  SELECT r.ambito, r.equipo_id INTO v_ambito, v_equipo FROM public.recesos r WHERE r.id = p_id FOR UPDATE;
  IF v_ambito IS NULL THEN
    RAISE EXCEPTION 'receso_no_encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF NOT v_admin
     AND NOT (CASE WHEN v_ambito = 'grupos_vida' THEN v_dgdv
                   ELSE v_equipo IS NOT NULL AND v_equipo = ANY (public.recesos_equipos_dirigidos(v_ambito)) END) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Ese receso no es de tu ámbito o de tu área; los de toda la iglesia o un campus los configuran admin y pastor.';
  END IF;

  DELETE FROM public.recesos r WHERE r.id = p_id;
  RETURN p_id;
END;
$function$;

COMMENT ON FUNCTION public.recesos_eliminar(uuid) IS
  'Recesos T1/T3 (S3): deletes a receso; returns its id. Admin and pastor every ámbito, the Dirección de Grupos de '
  'Vida grupos_vida, a Dream Team director the dream_team / ninos / estudiantes recesos of an equipo of their área. '
  'Errors: sin_autoridad, receso_no_encontrado.';

REVOKE ALL ON FUNCTION public.recesos_eliminar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recesos_eliminar(uuid) TO authenticated;

-- ── 4a. Dream Team coverage ──────────────────────────────────────────

-- The occurrences in hoy .. hoy + 6 of the equipos' turnos below their minimum, but on a day in receso for the
-- equipo holding the minimum (20261208360000 + T3).
create or replace function public.dream_team_cobertura_sin_cubrir(p_equipos uuid[])
returns table (
  equipo_id uuid,
  turno_id uuid,
  turno text,
  hora time,
  fecha date,
  esperados integer,
  minimo integer,
  faltan integer
)
language sql
stable
security definer
set search_path to ''
as $$
  select et.equipo_id, t.id, t.nombre,
         coalesce((select f.hora from public.dream_team_turno_fechas f
                    where f.turno_id = t.id and f.fecha = d.fecha), t.hora),
         d.fecha, x.esperados, et.min_servidores, et.min_servidores - x.esperados
    from public.dream_team_equipo_turnos et
    join public.dream_team_turnos t on t.id = et.turno_id and t.activo
    cross join lateral (select public.ninos_hoy() + g as fecha from generate_series(0, 6) as g) d
    cross join lateral (select count(*)::integer as esperados
                          from public.dream_team_asistencia_esperados(et.equipo_id, t.id, d.fecha) e) x
   where et.equipo_id = any(p_equipos)
     and et.min_servidores > 0
     and public.dream_team_turno_activo_en(t.id, d.fecha)
     and not public.receso_cubre('dream_team', d.fecha, t.campus_id, et.equipo_id)
     and x.esperados < et.min_servidores
$$;

comment on function public.dream_team_cobertura_sin_cubrir(uuid[]) is
  'S6: the occurrences in hoy .. hoy + 6 of the equipos'' turnos (dream_team_equipo_turnos with a minimum) '
  'with fewer expected servers than the minimum, but on a day in receso for that equipo (T3). Shared by '
  'dream_team_cobertura_resumen and _urgentes. Internal.';

revoke all on function public.dream_team_cobertura_sin_cubrir(uuid[]) from public, anon, authenticated;

create or replace function public.dream_team_cobertura_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_hoy date := public.ninos_hoy();
  v_ahora time := (now() at time zone 'America/Caracas')::time;
  v_resultado jsonb;
begin
  if auth.uid() is null then
    return '{}'::jsonb;
  end if;

  with
  bajo as materialized (
    select c.area_id, c.area, c.equipo_id as id, c.equipo as label
      from public.dream_team_cobertura_equipos() c
  ),
  -- ── turnos below their minimum, hoy .. hoy + 6 ──
  sin_cubrir as materialized (
    select b.area_id, b.area, b.id as subarea_id, b.label as subarea, s.turno_id, s.turno, s.hora, s.fecha,
           s.esperados, s.minimo, s.faltan
      from public.dream_team_cobertura_sin_cubrir((select array_agg(x.id) from bajo x)) s
      join bajo b on b.id = s.equipo_id
  ),
  -- ── the last past occurrence of each turno of each área, not in receso for the área ──
  turnos_area as (
    select distinct b.area_id, b.area, st.turno_id
      from bajo b
      join public.dream_team_servicios sv on sv.equipo_id = b.id and sv.estado = 'activo'
      join public.dream_team_servicio_turnos st on st.servicio_id = sv.id
  ),
  ultimos as (
    select ta.area_id, ta.area, t.id as turno_id, t.nombre as turno, t.campus_id, u.fecha,
           coalesce((select f.hora from public.dream_team_turno_fechas f
                      where f.turno_id = t.id and f.fecha = u.fecha), t.hora) as hora
      from turnos_area ta
      join public.dream_team_turnos t on t.id = ta.turno_id and t.activo
      cross join lateral (
        select max(v_hoy - g) as fecha
          from generate_series(0, 14) as g
         where public.dream_team_turno_activo_en(t.id, v_hoy - g)
           and (g > 0
                or coalesce((select f.hora from public.dream_team_turno_fechas f
                              where f.turno_id = t.id and f.fecha = v_hoy), t.hora) <= v_ahora)
           and not public.receso_cubre('dream_team', v_hoy - g, t.campus_id, ta.area_id)
      ) u
     where u.fecha is not null
  ),
  -- A sub-área in receso that day leaves its absences out.
  ausentes as materialized (
    select u.area_id, u.turno_id, u.fecha, sv.persona_id, us.nombre::text as nombre, us.apellido::text as apellido,
           b.id as subarea_id, b.label as subarea
      from ultimos u
      join bajo b on b.area_id = u.area_id
      join public.dream_team_servicios sv on sv.equipo_id = b.id
      join public.dream_team_asistencias a
        on a.servicio_id = sv.id and a.turno_id = u.turno_id and a.fecha = u.fecha and a.estado = 'ausente'
      join public.usuarios us on us.id = sv.persona_id
     where not public.receso_cubre('dream_team', u.fecha, u.campus_id, b.id)
  ),
  faltas as (
    select u.area_id, u.area, u.turno_id, u.turno, u.hora, u.fecha,
           count(*)::integer as ausentes,
           jsonb_agg(jsonb_build_object('persona_id', x.persona_id, 'nombre', x.nombre, 'apellido', x.apellido,
                                        'subarea_id', x.subarea_id, 'subarea', x.subarea)
                     order by x.subarea, x.nombre, x.apellido, x.persona_id) as personas
      from ultimos u
      join ausentes x on x.area_id = u.area_id and x.turno_id = u.turno_id and x.fecha = u.fecha
     group by u.area_id, u.area, u.turno_id, u.turno, u.hora, u.fecha
  ),
  subareas as (
    select b.area_id, b.area, b.id as subarea_id, b.label as subarea,
           (select count(*) from sin_cubrir s where s.subarea_id = b.id)::integer as turnos_sin_cubrir,
           (select count(*) from ausentes x where x.subarea_id = b.id)::integer as faltas
      from bajo b
  )
  select jsonb_build_object(
           'turnos_sin_cubrir', coalesce((
              select jsonb_agg(jsonb_build_object(
                       'area_id', s.area_id, 'area', s.area, 'subarea_id', s.subarea_id, 'subarea', s.subarea,
                       'turno_id', s.turno_id, 'turno', s.turno, 'hora', s.hora, 'fecha', s.fecha,
                       'esperados', s.esperados, 'minimo', s.minimo, 'faltan', s.faltan)
                     order by s.fecha, s.hora, s.area, s.subarea, s.turno, s.subarea_id, s.turno_id)
                from sin_cubrir s), '[]'::jsonb),
           'faltas_ultimo_turno', coalesce((
              select jsonb_agg(jsonb_build_object(
                       'area_id', f.area_id, 'area', f.area, 'turno_id', f.turno_id, 'turno', f.turno,
                       'hora', f.hora, 'fecha', f.fecha, 'ausentes', f.ausentes, 'personas', f.personas)
                     order by f.fecha desc, f.hora, f.area, f.turno, f.area_id, f.turno_id)
                from faltas f), '[]'::jsonb),
           'por_subarea', coalesce((
              select jsonb_agg(jsonb_build_object(
                       'area_id', s.area_id, 'area', s.area, 'subarea_id', s.subarea_id, 'subarea', s.subarea,
                       'turnos_sin_cubrir', s.turnos_sin_cubrir, 'faltas', s.faltas)
                     order by s.turnos_sin_cubrir desc, s.faltas desc, s.subarea, s.subarea_id)
                from subareas s
               where s.turnos_sin_cubrir > 0 or s.faltas > 0), '[]'::jsonb),
           'urgentes_turnos', (select count(*) from sin_cubrir)::integer)
    into v_resultado
   where exists (select 1 from bajo);

  return coalesce(v_resultado, '{}'::jsonb);
end;
$$;

comment on function public.dream_team_cobertura_resumen() is
  'S6/S7: coverage of the caller''s Dream Team áreas (the dream_team_pendientes scope, without Niños and '
  'Estudiantes): turnos_sin_cubrir (occurrences in hoy .. hoy + 6 with fewer expected servers than the '
  'minimum: faltan), faltas_ultimo_turno (the ausentes of each turno''s last past occurrence, with names), '
  'por_subarea and urgentes_turnos. Days in receso (dream_team ámbito) are skipped (T3). ''{}'' without scope.';

revoke all on function public.dream_team_cobertura_resumen() from public, anon;
grant execute on function public.dream_team_cobertura_resumen() to authenticated;

-- ── 4b. Niños ────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_iglesia_serie(p_semanas integer DEFAULT 8)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
  v_equipos uuid[];
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSE
    v_equipos := public.copiloto_equipos_dirigidos();
    IF cardinality(v_equipos) = 0 THEN
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
    END IF;
    v_alcance := 'dream_team';
  END IF;

  RETURN (
    WITH params AS (
      SELECT public.ninos_hoy() AS hoy, greatest(1, least(coalesce(p_semanas, 8), 12)) AS n
    ), domingos AS (
      -- k = 0 is the last Sunday up to today.
      SELECT k, p.hoy - extract(dow FROM p.hoy)::int - 7 * k AS fecha
        FROM params p
        CROSS JOIN generate_series(0, p.n - 1) AS k
    ), salon_dia AS MATERIALIZED (
      -- Each salón of the scope on each Sunday, and whether it is in receso that day.
      SELECT d.fecha, s.id AS salon_id, s.activo,
             public.receso_cubre('ninos', d.fecha, s.campus_id, s.equipo_id) AS en_receso
        FROM domingos d
        CROSS JOIN public.ninos_salones s
       WHERE v_alcance = 'iglesia' OR s.equipo_id = ANY (v_equipos)
    ), conteos AS (
      SELECT c.fecha, count(DISTINCT c.nino_id)::int AS ninos, count(*)::int AS checkins
        FROM public.ninos_checkins c
        JOIN salon_dia sd ON sd.salon_id = c.salon_id AND sd.fecha = c.fecha AND NOT sd.en_receso
       GROUP BY c.fecha
    ), receso AS (
      SELECT sd.fecha, coalesce(bool_and(sd.en_receso) FILTER (WHERE sd.activo), false) AS en_receso
        FROM salon_dia sd
       GROUP BY sd.fecha
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'domingos', (SELECT jsonb_agg(jsonb_build_object(
                            'fecha', d.fecha,
                            'ninos', coalesce(x.ninos, 0),
                            'checkins', coalesce(x.checkins, 0),
                            'en_receso', coalesce(r.en_receso, false)) ORDER BY d.k)
                     FROM domingos d
                     LEFT JOIN conteos x ON x.fecha = d.fecha
                     LEFT JOIN receso r ON r.fecha = d.fecha))
  );
END;
$function$;

COMMENT ON FUNCTION public.ninos_iglesia_serie(integer) IS
  'T3 (copiloto, S1): Niños per Sunday (last p_semanas Sundays up to today, 1..12, default 8): distinct '
  'children and check-ins in the salones of the scope (admin/pastor all, a Dream Team director their '
  'subtrees), without the salones in receso that day; en_receso when every active salón of the scope is '
  '(recesos T3). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.ninos_iglesia_serie(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_iglesia_serie(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.ninos_programas_serie(p_semanas integer DEFAULT 8)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
  v_equipos uuid[];
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSE
    v_equipos := public.copiloto_equipos_dirigidos();
    IF cardinality(v_equipos) = 0 THEN
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
    END IF;
    v_alcance := 'dream_team';
  END IF;

  RETURN (
    WITH params AS (
      SELECT public.ninos_hoy() AS hoy, greatest(1, least(coalesce(p_semanas, 8), 12)) AS n
    ), domingos AS (
      SELECT k, p.hoy - extract(dow FROM p.hoy)::int - 7 * k AS fecha
        FROM params p
        CROSS JOIN generate_series(0, p.n - 1) AS k
    ), salones AS MATERIALIZED (
      SELECT s.id, s.area, s.campus_id, s.equipo_id, s.activo
        FROM public.ninos_salones s
       WHERE v_alcance = 'iglesia' OR s.equipo_id = ANY (v_equipos)
    ), salon_dia AS MATERIALIZED (
      -- Each salón of the scope on each Sunday, and whether it is in receso that day.
      SELECT d.fecha, sa.id AS salon_id, sa.activo,
             public.receso_cubre('ninos', d.fecha, sa.campus_id, sa.equipo_id) AS en_receso
        FROM domingos d
        CROSS JOIN salones sa
    ), checkins AS MATERIALIZED (
      SELECT c.fecha, c.nino_id, sa.area
        FROM public.ninos_checkins c
        JOIN salones sa ON sa.id = c.salon_id
        JOIN salon_dia sd ON sd.salon_id = c.salon_id AND sd.fecha = c.fecha AND NOT sd.en_receso
    ), primera AS (
      -- First check-in ever, any salón (ninos_reporte_asistencia's «nuevos»).
      SELECT DISTINCT ON (c.nino_id) c.nino_id, c.fecha, c.salon_id
        FROM public.ninos_checkins c
       WHERE c.nino_id IN (SELECT x.nino_id FROM checkins x)
       ORDER BY c.nino_id, c.fecha, c.entrada_at, c.id
    ), nuevos AS MATERIALIZED (
      SELECT p.fecha, sa.area, p.nino_id
        FROM primera p
        JOIN salones sa ON sa.id = p.salon_id
        JOIN salon_dia sd ON sd.salon_id = p.salon_id AND sd.fecha = p.fecha AND NOT sd.en_receso
    ), receso AS (
      SELECT sd.fecha, coalesce(bool_and(sd.en_receso) FILTER (WHERE sd.activo), false) AS en_receso
        FROM salon_dia sd
       GROUP BY sd.fecha
    ), programas AS (
      SELECT v.programa, v.orden FROM (VALUES ('waumba'::text, 1), ('upstreet', 2)) AS v(programa, orden)
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'domingos', (
        SELECT jsonb_agg(jsonb_build_object(
                 'fecha', d.fecha,
                 'en_receso', coalesce((SELECT r.en_receso FROM receso r WHERE r.fecha = d.fecha), false),
                 'primera_vez', (SELECT count(*) FROM nuevos n WHERE n.fecha = d.fecha)::int,
                 'por_programa', (
                   SELECT jsonb_agg(jsonb_build_object(
                            'programa', pr.programa,
                            'ninos', (SELECT count(DISTINCT x.nino_id) FROM checkins x
                                       WHERE x.fecha = d.fecha AND x.area = pr.programa)::int,
                            'checkins', (SELECT count(*) FROM checkins x
                                          WHERE x.fecha = d.fecha AND x.area = pr.programa)::int,
                            'primera_vez', (SELECT count(*) FROM nuevos n
                                             WHERE n.fecha = d.fecha AND n.area = pr.programa)::int)
                          ORDER BY pr.orden)
                     FROM programas pr)) ORDER BY d.k)
          FROM domingos d))
  );
END;
$function$;

COMMENT ON FUNCTION public.ninos_programas_serie(integer) IS
  'T5 (copiloto, S4): Niños per Sunday (the Sundays of ninos_iglesia_serie) and program (waumba, upstreet): '
  'distinct children, check-ins and primera vez (first check-in ever that Sunday, in a salón of the scope), '
  'for admin/pastor (every salón) or a Dream Team director (their subtrees), without the salones in receso that '
  'day; en_receso when every active salón of the scope is (recesos T3). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.ninos_programas_serie(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_programas_serie(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.ninos_reporte_asistencia(
  p_desde date,
  p_hasta date,
  p_campus_id uuid DEFAULT NULL,
  p_turno_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_salones uuid[];
  v_receso boolean;
  v_receso_aus boolean;
  v_ref date;
  v_salones_json jsonb;
  v_dias jsonb;
  v_meses jsonb;
  v_totales jsonb;
  v_nuevos jsonb;
  v_ausentes jsonb;
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta OR p_hasta - p_desde > 366 THEN
    RAISE EXCEPTION 'rango_invalido' USING ERRCODE = '22023';
  END IF;

  -- Rooms the caller may configure (active or not: history still counts).
  SELECT coalesce(array_agg(s.id), ARRAY[]::uuid[]) INTO v_salones
    FROM public.ninos_salones s
   WHERE public.ninos_puede_configurar(s.equipo_id)
     AND (p_campus_id IS NULL OR s.campus_id = p_campus_id);
  IF cardinality(v_salones) = 0 AND NOT public.ninos_puede_configurar_algun_area() THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  -- Recesos T3: a check-in on a day in receso for its salón is not counted. Without a Niños receso in the range
  -- nothing is asked per row.
  v_receso := EXISTS (SELECT 1 FROM public.recesos r
                       WHERE r.ambito = 'ninos' AND r.fecha_inicio <= p_hasta AND r.fecha_fin >= p_desde);

  -- Per room: distinct children, check-ins and the peak of children present
  -- at once (running sum of +1 at entrada_at and -1 at salida_at; exits
  -- first on ties).
  WITH c AS (
    SELECT c.* FROM public.ninos_checkins c
      JOIN public.ninos_salones s ON s.id = c.salon_id
     WHERE c.salon_id = ANY (v_salones) AND c.fecha BETWEEN p_desde AND p_hasta
       AND (p_turno_id IS NULL OR c.turno_id = p_turno_id)
       AND (NOT v_receso OR NOT public.receso_cubre('ninos', c.fecha, s.campus_id, s.equipo_id))
  ), ev AS (
    SELECT c.fecha, c.turno_id, c.salon_id, c.entrada_at AS t, 1 AS d FROM c
    UNION ALL
    SELECT c.fecha, c.turno_id, c.salon_id, c.salida_at, -1 FROM c WHERE c.salida_at IS NOT NULL
  ), corrida AS (
    SELECT ev.fecha, ev.turno_id, ev.salon_id,
           sum(ev.d) OVER (PARTITION BY ev.fecha, ev.turno_id, ev.salon_id ORDER BY ev.t, ev.d
                           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS presentes
      FROM ev
  ), pico AS (
    SELECT fecha, turno_id, salon_id, max(presentes)::int AS pico FROM corrida GROUP BY 1, 2, 3
  ), filas AS (
    SELECT c.fecha, c.turno_id, c.salon_id, count(DISTINCT c.nino_id)::int AS ninos, count(*)::int AS checkins
      FROM c GROUP BY 1, 2, 3
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'fecha', f.fecha, 'turno_id', f.turno_id, 'turno', t.nombre, 'turno_orden', t.orden,
           'salon_id', f.salon_id, 'salon', s.nombre, 'salon_orden', s.orden, 'area', s.area,
           'capacidad', s.capacidad, 'ninos', f.ninos, 'checkins', f.checkins, 'pico', coalesce(p.pico, 0))
         ORDER BY f.fecha, t.orden, s.orden, s.nombre), '[]'::jsonb)
    INTO v_salones_json
    FROM filas f
    JOIN public.ninos_salones s ON s.id = f.salon_id
    JOIN public.dream_team_turnos t ON t.id = f.turno_id
    LEFT JOIN pico p USING (fecha, turno_id, salon_id);

  -- New children: first check-in ever (any room) inside the range, and that
  -- first check-in is in a room the caller may read. Whether they came back
  -- looks at every room with no upper date bound; a later service on the
  -- same fecha is not a return. 'pendiente' only looks at the campus of the
  -- first visit: no check-in by anyone in any of its rooms since that fecha.
  WITH primera AS (
    SELECT DISTINCT ON (c.nino_id) c.nino_id, c.fecha, c.salon_id, c.turno_id, c.visita_id
      FROM public.ninos_checkins c
     WHERE c.nino_id IN (SELECT r.nino_id FROM public.ninos_checkins r
                          WHERE r.salon_id = ANY (v_salones) AND r.fecha BETWEEN p_desde AND p_hasta)
     ORDER BY c.nino_id, c.fecha, c.entrada_at
  ), nuevo AS (
    SELECT p.nino_id, p.fecha, p.salon_id, p.visita_id, h.visitas, h.ultima_fecha,
           CASE WHEN h.ultima_fecha > p.fecha THEN 'volvio'
                WHEN NOT EXISTS (SELECT 1 FROM public.ninos_checkins x
                                   JOIN public.ninos_salones xs ON xs.id = x.salon_id
                                  WHERE xs.campus_id = ps.campus_id AND x.fecha > p.fecha) THEN 'pendiente'
                ELSE 'no_volvio' END AS estado
      FROM primera p
      JOIN public.ninos_salones ps ON ps.id = p.salon_id
      CROSS JOIN LATERAL (
        SELECT count(DISTINCT x.fecha)::int AS visitas, max(x.fecha) AS ultima_fecha
          FROM public.ninos_checkins x WHERE x.nino_id = p.nino_id
      ) h
     WHERE p.salon_id = ANY (v_salones) AND p.fecha BETWEEN p_desde AND p_hasta
       AND (p_turno_id IS NULL OR p.turno_id = p_turno_id)
       -- A first visit on a day in receso for its salón is not new (as ninos_programas_serie).
       AND (NOT v_receso OR NOT public.receso_cubre('ninos', p.fecha, ps.campus_id, ps.equipo_id))
  ), familia AS (
    SELECT n.*,
           CASE WHEN bool_or(n.estado = 'volvio') OVER w THEN 'volvio'
                WHEN bool_or(n.estado = 'pendiente') OVER w THEN 'pendiente'
                ELSE 'no_volvio' END AS estado_familia
      FROM nuevo n
    WINDOW w AS (PARTITION BY n.visita_id)
  ), padres AS (
    SELECT r.usuario1_id AS nino_id, r.usuario2_id AS padre_id FROM public.relaciones_usuarios r
     WHERE r.tipo_relacion::text IN ('padre', 'madre', 'tutor')
    UNION
    SELECT r.usuario2_id, r.usuario1_id FROM public.relaciones_usuarios r
     WHERE r.tipo_relacion::text = 'hijo'
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'nino_id', p.nino_id, 'nombre', btrim(u.nombre || ' ' || coalesce(u.apellido, '')),
           'fecha', p.fecha, 'salon', s.nombre, 'visita_id', p.visita_id,
           'estado', p.estado, 'estado_familia', p.estado_familia,
           'visitas', p.visitas, 'ultima_fecha', p.ultima_fecha,
           'padres', coalesce((SELECT jsonb_agg(btrim(pu.nombre || ' ' || coalesce(pu.apellido, '')) ORDER BY pu.nombre)
                                 FROM padres pa JOIN public.usuarios pu ON pu.id = pa.padre_id
                                WHERE pa.nino_id = p.nino_id), '[]'::jsonb))
         ORDER BY p.fecha, u.apellido, u.nombre), '[]'::jsonb)
    INTO v_nuevos
    FROM familia p
    JOIN public.usuarios u ON u.id = p.nino_id
    JOIN public.ninos_salones s ON s.id = p.salon_id;

  -- Attendance per fecha ('dia'), per calendar month ('mes') and over the
  -- whole range ('rango'). Each check-in is repeated once per period it
  -- belongs to, and every `ninos` is count(DISTINCT child) of its period
  -- (and service or area): a child seen in both services, in two rooms or on
  -- several Sundays counts once. New children and families per period come
  -- from v_nuevos, so they always match that list.
  WITH c AS (
    SELECT c.nino_id, c.fecha, c.turno_id, s.area
      FROM public.ninos_checkins c
      JOIN public.ninos_salones s ON s.id = c.salon_id
     WHERE c.salon_id = ANY (v_salones) AND c.fecha BETWEEN p_desde AND p_hasta
       AND (p_turno_id IS NULL OR c.turno_id = p_turno_id)
       AND (NOT v_receso OR NOT public.receso_cubre('ninos', c.fecha, s.campus_id, s.equipo_id))
  ), p AS (
    SELECT 'dia'::text AS tipo, c.fecha AS clave, c.nino_id, c.fecha, c.turno_id, c.area FROM c
    UNION ALL
    SELECT 'mes', date_trunc('month', c.fecha::timestamp)::date, c.nino_id, c.fecha, c.turno_id, c.area FROM c
    UNION ALL
    SELECT 'rango', p_desde, c.nino_id, c.fecha, c.turno_id, c.area FROM c
  ), tot AS (
    SELECT p.tipo, p.clave, count(DISTINCT p.nino_id)::int AS ninos, count(*)::int AS checkins,
           count(DISTINCT p.fecha)::int AS dias
      FROM p GROUP BY p.tipo, p.clave
  ), por_turno AS (
    SELECT x.tipo, x.clave,
           jsonb_agg(jsonb_build_object('turno_id', x.turno_id, 'turno', t.nombre, 'turno_orden', t.orden,
                                        'ninos', x.ninos, 'checkins', x.checkins)
                     ORDER BY t.orden, t.nombre) AS turnos
      FROM (SELECT p.tipo, p.clave, p.turno_id, count(DISTINCT p.nino_id)::int AS ninos, count(*)::int AS checkins
              FROM p GROUP BY p.tipo, p.clave, p.turno_id) x
      JOIN public.dream_team_turnos t ON t.id = x.turno_id
     GROUP BY x.tipo, x.clave
  ), por_area AS (
    SELECT x.tipo, x.clave,
           jsonb_agg(jsonb_build_object('area', x.area, 'ninos', x.ninos, 'checkins', x.checkins) ORDER BY x.area) AS areas
      FROM (SELECT p.tipo, p.clave, p.area, count(DISTINCT p.nino_id)::int AS ninos, count(*)::int AS checkins
              FROM p GROUP BY p.tipo, p.clave, p.area) x
     GROUP BY x.tipo, x.clave
  ), promedio AS (
    -- Average of the distinct children per service day.
    SELECT 'mes'::text AS tipo, date_trunc('month', d.clave::timestamp)::date AS clave, round(avg(d.ninos), 1) AS promedio
      FROM tot d WHERE d.tipo = 'dia' GROUP BY 2
    UNION ALL
    SELECT 'rango', p_desde, round(avg(d.ninos), 1) FROM tot d WHERE d.tipo = 'dia'
  ), periodo AS (
    SELECT t.tipo, t.clave, t.ninos, t.checkins, t.dias, pr.promedio,
           coalesce(pt.turnos, '[]'::jsonb) AS turnos, coalesce(pa.areas, '[]'::jsonb) AS areas
      FROM tot t
      LEFT JOIN promedio pr ON pr.tipo = t.tipo AND pr.clave = t.clave
      LEFT JOIN por_turno pt ON pt.tipo = t.tipo AND pt.clave = t.clave
      LEFT JOIN por_area pa ON pa.tipo = t.tipo AND pa.clave = t.clave
  ), nv AS (
    SELECT (e ->> 'fecha')::date AS fecha, e ->> 'visita_id' AS visita_id FROM jsonb_array_elements(v_nuevos) e
  ), nv_mes AS (
    SELECT date_trunc('month', nv.fecha::timestamp)::date AS mes, count(*)::int AS nuevos,
           count(DISTINCT nv.visita_id)::int AS familias
      FROM nv GROUP BY 1
  ), mes AS (
    SELECT m::date AS mes, greatest(m::date, p_desde) AS desde,
           least((m + interval '1 month - 1 day')::date, p_hasta) AS hasta,
           m::date < p_desde OR (m + interval '1 month - 1 day')::date > p_hasta AS parcial
      FROM generate_series(date_trunc('month', p_desde::timestamp), date_trunc('month', p_hasta::timestamp),
                           interval '1 month') AS m
  )
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
              'fecha', d.clave, 'ninos', d.ninos, 'checkins', d.checkins, 'turnos', d.turnos, 'areas', d.areas)
            ORDER BY d.clave), '[]'::jsonb)
       FROM periodo d WHERE d.tipo = 'dia'),
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
              'mes', m.mes, 'desde', m.desde, 'hasta', m.hasta, 'parcial', m.parcial,
              'ninos', coalesce(r.ninos, 0), 'checkins', coalesce(r.checkins, 0), 'dias', coalesce(r.dias, 0),
              'promedio', r.promedio, 'nuevos', coalesce(n.nuevos, 0), 'familias_nuevas', coalesce(n.familias, 0),
              'turnos', coalesce(r.turnos, '[]'::jsonb), 'areas', coalesce(r.areas, '[]'::jsonb))
            ORDER BY m.mes), '[]'::jsonb)
       FROM mes m
       LEFT JOIN periodo r ON r.tipo = 'mes' AND r.clave = m.mes
       LEFT JOIN nv_mes n ON n.mes = m.mes),
    (SELECT jsonb_build_object(
              'ninos', coalesce(r.ninos, 0), 'checkins', coalesce(r.checkins, 0), 'dias', coalesce(r.dias, 0),
              'promedio', r.promedio,
              'nuevos', (SELECT count(*)::int FROM nv),
              'familias_nuevas', (SELECT count(DISTINCT nv.visita_id)::int FROM nv),
              'turnos', coalesce(r.turnos, '[]'::jsonb), 'areas', coalesce(r.areas, '[]'::jsonb))
       FROM (SELECT 1) uno
       LEFT JOIN periodo r ON r.tipo = 'rango')
    INTO v_dias, v_meses, v_totales;

  -- Stopped coming, measured on the last Sunday up to `hasta`. Recesos T3: the windows count Sundays not in
  -- receso for each salón (s3 = the 3rd newest up to v_ref, s6 = the 6th; without recesos v_ref - 14 and
  -- v_ref - 35, the previous windows) and a check-in on a day in receso does not count.
  v_ref := p_hasta - extract(dow FROM p_hasta)::int;
  v_receso_aus := EXISTS (SELECT 1 FROM public.recesos r
                           WHERE r.ambito = 'ninos' AND r.fecha_inicio <= v_ref AND r.fecha_fin >= v_ref - 364);
  WITH domingos AS (
    SELECT s.id AS salon_id, d.fecha,
           row_number() OVER (PARTITION BY s.id ORDER BY d.fecha DESC) AS n
      FROM public.ninos_salones s
      CROSS JOIN LATERAL (SELECT v_ref - 7 * g AS fecha FROM generate_series(0, 52) AS g) d
     WHERE s.id = ANY (v_salones)
       AND (NOT v_receso_aus OR NOT public.receso_cubre('ninos', d.fecha, s.campus_id, s.equipo_id))
  ), cortes AS (
    SELECT x.salon_id, max(x.fecha) FILTER (WHERE x.n = 3) AS s3, max(x.fecha) FILTER (WHERE x.n = 6) AS s6
      FROM domingos x
     WHERE x.n <= 6
     GROUP BY x.salon_id
  ), a AS (
    SELECT c.nino_id, c.fecha, c.salon_id, c.entrada_at, k.s3 FROM public.ninos_checkins c
      JOIN cortes k ON k.salon_id = c.salon_id
      JOIN public.ninos_salones s ON s.id = c.salon_id
     WHERE c.fecha BETWEEN k.s6 AND v_ref
       AND (p_turno_id IS NULL OR c.turno_id = p_turno_id)
       AND (NOT v_receso_aus OR NOT public.receso_cubre('ninos', c.fecha, s.campus_id, s.equipo_id))
  ), cuenta AS (
    SELECT a.nino_id,
           count(DISTINCT a.fecha) FILTER (WHERE a.fecha <= a.s3) AS antes,
           count(DISTINCT a.fecha) FILTER (WHERE a.fecha > a.s3) AS recientes
      FROM a GROUP BY a.nino_id
  ), ultima AS (
    SELECT DISTINCT ON (a.nino_id) a.nino_id, a.fecha, a.salon_id FROM a ORDER BY a.nino_id, a.fecha DESC, a.entrada_at DESC
  ), padres AS (
    SELECT r.usuario1_id AS nino_id, r.usuario2_id AS padre_id FROM public.relaciones_usuarios r
     WHERE r.tipo_relacion::text IN ('padre', 'madre', 'tutor')
    UNION
    SELECT r.usuario2_id, r.usuario1_id FROM public.relaciones_usuarios r
     WHERE r.tipo_relacion::text = 'hijo'
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'nino_id', k.nino_id, 'nombre', btrim(u.nombre || ' ' || coalesce(u.apellido, '')),
           'ultima_fecha', l.fecha, 'salon', s.nombre, 'veces', k.antes,
           'padres', coalesce((SELECT jsonb_agg(btrim(pu.nombre || ' ' || coalesce(pu.apellido, '')) ORDER BY pu.nombre)
                                 FROM padres pa JOIN public.usuarios pu ON pu.id = pa.padre_id
                                WHERE pa.nino_id = k.nino_id), '[]'::jsonb))
         ORDER BY l.fecha DESC, u.apellido, u.nombre), '[]'::jsonb)
    INTO v_ausentes
    FROM cuenta k
    JOIN ultima l ON l.nino_id = k.nino_id
    JOIN public.usuarios u ON u.id = k.nino_id
    JOIN public.ninos_salones s ON s.id = l.salon_id
   WHERE k.antes >= 2 AND k.recientes = 0;

  RETURN jsonb_build_object(
    'desde', p_desde, 'hasta', p_hasta, 'domingo_referencia', v_ref,
    'salones', v_salones_json, 'dias', v_dias, 'meses', v_meses, 'totales', v_totales,
    'nuevos', v_nuevos, 'ausentes', v_ausentes);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_reporte_asistencia(date, date, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_reporte_asistencia(date, date, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.ninos_reporte_voluntarios(
  p_desde date,
  p_hasta date,
  p_campus_id uuid DEFAULT NULL,
  p_turno_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_hasta date;
  v_receso boolean;
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta OR p_hasta - p_desde > 366 THEN
    RAISE EXCEPTION 'rango_invalido' USING ERRCODE = '22023';
  END IF;
  IF NOT public.ninos_puede_marcar_voluntarios_algun_area() THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  v_hasta := least(p_hasta, public.ninos_hoy());
  -- Recesos T3: a service on a day in receso for the volunteer's equipo is not counted. Without a Niños receso in
  -- the range nothing is asked per row.
  v_receso := EXISTS (SELECT 1 FROM public.recesos r
                       WHERE r.ambito = 'ninos' AND r.fecha_inicio <= v_hasta AND r.fecha_fin >= p_desde);

  -- No scheduler on this database: past dates nobody opened are frozen here.
  PERFORM public.ninos_voluntarios_congelar(t.id, d::date)
     FROM public.dream_team_turnos t
     CROSS JOIN generate_series(p_desde, v_hasta - 1, interval '1 day') AS d
    WHERE t.activo
      AND t.campus_id IN (SELECT m.campus_id FROM public.ninos_voluntarios_marcables(p_campus_id) m)
      AND (p_turno_id IS NULL OR t.id = p_turno_id)
      AND public.ninos_turno_ocurre_en(t.id, d::date)
      AND d::date >= public.ninos_voluntarios_congelado_desde()
      AND NOT EXISTS (SELECT 1 FROM public.ninos_voluntarios_rosters c
                       WHERE c.turno_id = t.id AND c.fecha = d::date);

  RETURN (
    WITH eq AS (
      SELECT m.campus_id, m.area_id, m.equipo_id
        FROM public.ninos_voluntarios_marcables(p_campus_id) m
    ), fechas AS (
      SELECT t.id AS turno_id, d::date AS fecha
        FROM public.dream_team_turnos t
        CROSS JOIN generate_series(p_desde, v_hasta, interval '1 day') AS d
       WHERE t.campus_id IN (SELECT eq.campus_id FROM eq)
         AND (p_turno_id IS NULL OR t.id = p_turno_id)
         AND public.ninos_turno_ocurre_en(t.id, d::date)
    ), roster AS (
      -- Unmarked expected volunteers only exist on active turnos.
      SELECT f.turno_id, f.fecha, r.servicio_id, r.equipo_id
        FROM fechas f
        JOIN public.dream_team_turnos t ON t.id = f.turno_id AND t.activo
        CROSS JOIN LATERAL public.ninos_voluntarios_del_turno(f.turno_id, f.fecha) r
       WHERE r.esperado AND r.equipo_id IN (SELECT eq.equipo_id FROM eq)
    ), marcas AS (
      SELECT a.turno_id, a.fecha, a.servicio_id, a.esperado, a.estado
        FROM public.dream_team_asistencias a
        JOIN fechas f ON f.turno_id = a.turno_id AND f.fecha = a.fecha
    ), unidas AS (
      SELECT coalesce(m.turno_id, r.turno_id) AS turno_id, coalesce(m.fecha, r.fecha) AS fecha,
             coalesce(m.servicio_id, r.servicio_id) AS servicio_id,
             coalesce(m.esperado, true) AS esperado, m.estado, r.equipo_id
        FROM marcas m
        FULL JOIN roster r ON r.turno_id = m.turno_id AND r.fecha = m.fecha AND r.servicio_id = m.servicio_id
    ), filas AS (
      SELECT u.turno_id, u.fecha, u.servicio_id, eq.area_id, eq.equipo_id, u.esperado, u.estado, t.orden AS turno_orden
        FROM unidas u
        JOIN public.dream_team_turnos t ON t.id = u.turno_id
        JOIN public.dream_team_servicios sv ON sv.id = u.servicio_id
        -- A frozen volunteer stays in the equipo they had that day.
        JOIN eq ON eq.campus_id = t.campus_id AND eq.equipo_id = coalesce(u.equipo_id, sv.equipo_id)
       -- A day in receso for the volunteer's equipo is not a service.
       WHERE NOT v_receso OR NOT public.receso_cubre('ninos', u.fecha, t.campus_id, eq.equipo_id)
    ), por_servicio AS (
      SELECT x.fecha, x.turno_id, x.area_id, x.equipo_id,
             count(*) FILTER (WHERE x.esperado)::int AS esperados,
             count(*) FILTER (WHERE x.estado = 'presente')::int AS presentes,
             count(*) FILTER (WHERE x.estado = 'justificado')::int AS avisos,
             count(*) FILTER (WHERE x.estado = 'ausente')::int AS faltas,
             count(*) FILTER (WHERE x.estado IS NULL)::int AS sin_marcar,
             count(*) FILTER (WHERE x.estado = 'presente' AND NOT x.esperado)::int AS extras
        FROM filas x
       GROUP BY x.fecha, x.turno_id, x.area_id, x.equipo_id
    ), esperadas AS (
      -- Expected services per volunteer, newest first; the streak is the run
      -- of Faltó from the newest one.
      SELECT x.servicio_id, x.estado,
             row_number() OVER (PARTITION BY x.servicio_id ORDER BY x.fecha DESC, x.turno_orden DESC) AS n
        FROM filas x
       WHERE x.esperado
    ), racha AS (
      SELECT e.servicio_id,
             coalesce(min(e.n) FILTER (WHERE e.estado IS DISTINCT FROM 'ausente'), max(e.n) + 1) - 1 AS seguidas
        FROM esperadas e
       GROUP BY e.servicio_id
    ), por_voluntario AS (
      SELECT x.servicio_id, x.area_id, x.equipo_id,
             count(*) FILTER (WHERE x.esperado)::int AS esperados,
             count(*) FILTER (WHERE x.estado = 'presente')::int AS presentes,
             count(*) FILTER (WHERE x.estado = 'justificado')::int AS avisos,
             count(*) FILTER (WHERE x.estado = 'ausente')::int AS faltas,
             count(*) FILTER (WHERE x.estado IS NULL)::int AS sin_marcar,
             count(*) FILTER (WHERE x.estado = 'presente' AND NOT x.esperado)::int AS extras
        FROM filas x
       GROUP BY x.servicio_id, x.area_id, x.equipo_id
    )
    SELECT jsonb_build_object(
      'desde', p_desde, 'hasta', p_hasta,
      'servicios', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'fecha', s.fecha, 'turno_id', s.turno_id, 'turno', t.nombre, 'turno_orden', t.orden,
                 'area_id', s.area_id, 'area', ea.label, 'equipo_id', s.equipo_id, 'equipo', e.label,
                 'esperados', s.esperados, 'presentes', s.presentes, 'avisos', s.avisos, 'faltas', s.faltas,
                 'sin_marcar', s.sin_marcar, 'extras', s.extras)
               ORDER BY s.fecha, t.orden, ea.label, e.label), '[]'::jsonb)
          FROM por_servicio s
          JOIN public.dream_team_turnos t ON t.id = s.turno_id
          JOIN public.dream_team_equipos ea ON ea.id = s.area_id
          JOIN public.dream_team_equipos e ON e.id = s.equipo_id),
      'voluntarios', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'servicio_id', k.servicio_id, 'nombre', btrim(u.nombre || ' ' || coalesce(u.apellido, '')),
                 'area', ea.label, 'equipo', e.label, 'rol', ro.label,
                 'esperados', k.esperados, 'presentes', k.presentes, 'avisos', k.avisos, 'faltas', k.faltas,
                 'sin_marcar', k.sin_marcar, 'extras', k.extras, 'faltas_seguidas', coalesce(r.seguidas, 0)::int)
               ORDER BY coalesce(r.seguidas, 0) DESC, k.faltas DESC, u.nombre, u.apellido), '[]'::jsonb)
          FROM por_voluntario k
          LEFT JOIN racha r ON r.servicio_id = k.servicio_id
          JOIN public.dream_team_servicios sv ON sv.id = k.servicio_id
          JOIN public.usuarios u ON u.id = sv.persona_id
          JOIN public.dream_team_roles ro ON ro.id = sv.rol_id
          JOIN public.dream_team_equipos e ON e.id = k.equipo_id
          JOIN public.dream_team_equipos ea ON ea.id = k.area_id))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_reporte_voluntarios(date, date, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_reporte_voluntarios(date, date, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.ninos_cobertura_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_hoy date := public.ninos_hoy();
  v_fecha date;
  v_alcance text;
  v_dirigidos uuid[];
  v_areas uuid[];
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
    SELECT coalesce(array_agg(DISTINCT q.area_id), '{}'::uuid[]) INTO v_areas
      FROM public.ninos_voluntarios_equipos(NULL) q;
  ELSE
    v_dirigidos := public.copiloto_equipos_dirigidos();
    SELECT coalesce(array_agg(DISTINCT q.area_id), '{}'::uuid[]) INTO v_areas
      FROM public.ninos_voluntarios_equipos(NULL) q
     WHERE q.area_id = ANY (v_dirigidos);
    IF cardinality(v_areas) > 0 THEN
      v_alcance := 'dream_team';
    ELSE
      SELECT coalesce(array_agg(x.area_id), '{}'::uuid[]) INTO v_areas
        FROM (SELECT DISTINCT q.area_id FROM public.ninos_voluntarios_equipos(NULL) q) x
       WHERE public.ninos_puede_configurar(x.area_id);
      IF cardinality(v_areas) = 0 THEN
        RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
      END IF;
      v_alcance := 'ninos';
    END IF;
  END IF;

  -- The next Sunday (today when today is Sunday).
  v_fecha := v_hoy + (7 - extract(dow FROM v_hoy)::int) % 7;

  RETURN (
    WITH
    areas AS MATERIALIZED (
      SELECT DISTINCT q.campus_id, q.area_id
        FROM public.ninos_voluntarios_equipos(NULL) q
       WHERE q.area_id = ANY (v_areas)
    ),
    -- Recesos T3: the áreas of the scope in receso that Sunday.
    en_receso AS MATERIALIZED (
      SELECT a.campus_id, a.area_id
        FROM areas a
       WHERE public.receso_cubre('ninos', v_fecha, a.campus_id, a.area_id)
    ),
    turnos AS MATERIALIZED (
      SELECT t.id, t.campus_id, t.nombre::text AS nombre, t.orden, public.ninos_turno_hora_en(t.id, v_fecha) AS hora
        FROM public.dream_team_turnos t
       WHERE t.activo
         AND t.campus_id IN (SELECT a.campus_id FROM areas a)
         AND public.ninos_turno_ocurre_en(t.id, v_fecha)
    ),
    -- Each área and turno it serves that day, with its minimum (the rule of ninos_cobertura_area_turnos); an
    -- área in receso that day has no puestos.
    area_turnos AS MATERIALIZED (
      SELECT h.campus_id, h.area_id, h.turno_id, h.minimo_efectivo AS minimo
        FROM public.ninos_cobertura_area_turnos(v_areas) h
       WHERE h.turno_id IN (SELECT t.id FROM turnos t)
         AND NOT EXISTS (SELECT 1 FROM en_receso r WHERE r.campus_id = h.campus_id AND r.area_id = h.area_id)
    ),
    -- Every servicio the roster calls that day (all áreas, whatever the scope), with its salón of the day.
    llamados AS MATERIALIZED (
      SELECT o.turno_id, sv.persona_id, r.area_id, ea.label::text AS area_label,
             CASE WHEN d.servicio_id IS NOT NULL THEN d.salon_id ELSE h.salon_id END AS salon_id
        FROM (SELECT DISTINCT x.turno_id FROM area_turnos x WHERE x.minimo > 0) o
        CROSS JOIN LATERAL public.ninos_voluntarios_del_turno(o.turno_id, v_fecha) r
        JOIN public.dream_team_servicios sv ON sv.id = r.servicio_id
        JOIN public.dream_team_equipos ea ON ea.id = r.area_id
        LEFT JOIN public.ninos_voluntario_salon h ON h.servicio_id = r.servicio_id
        LEFT JOIN public.ninos_voluntario_salon_dia d
          ON d.servicio_id = r.servicio_id AND d.turno_id = o.turno_id AND d.fecha = v_fecha
       WHERE r.esperado
    ),
    -- The minimum of every Niños área (not only the caller's) on those turnos: persona_area must choose
    -- the same área for every caller. An área in receso that day counts as minimum 0.
    minimos_todas AS MATERIALIZED (
      SELECT h.area_id, h.turno_id,
             CASE WHEN public.receso_cubre('ninos', v_fecha, h.campus_id, h.area_id) THEN 0
                  ELSE h.minimo_efectivo END AS minimo
        FROM public.ninos_cobertura_area_turnos(ARRAY(SELECT DISTINCT q.area_id
                                                         FROM public.ninos_voluntarios_equipos(NULL) q)) h
       WHERE h.turno_id IN (SELECT DISTINCT l.turno_id FROM llamados l)
    ),
    -- One área per person and turno when two áreas call them: one with puestos that turno first, then by label.
    persona_area AS (
      SELECT DISTINCT ON (l.turno_id, l.persona_id) l.turno_id, l.persona_id, l.area_id
        FROM llamados l
        LEFT JOIN minimos_todas m ON m.area_id = l.area_id AND m.turno_id = l.turno_id
       ORDER BY l.turno_id, l.persona_id, (coalesce(m.minimo, 0) > 0) DESC, l.area_label, l.area_id
    ),
    -- One salón per person and turno, among the salones of the área they count in: the first by salón order.
    persona_salon AS (
      SELECT DISTINCT ON (l.turno_id, l.persona_id) l.turno_id, l.persona_id, l.salon_id
        FROM llamados l
        JOIN persona_area pa ON pa.turno_id = l.turno_id AND pa.persona_id = l.persona_id
        JOIN public.ninos_salones s ON s.id = l.salon_id AND s.equipo_id = pa.area_id
       ORDER BY l.turno_id, l.persona_id, s.orden, s.nombre, s.id
    ),
    filas AS (
      SELECT 'area'::text AS tipo, x.area_id, NULL::uuid AS salon_id, x.turno_id, x.minimo,
             (SELECT count(*) FROM persona_area p WHERE p.turno_id = x.turno_id AND p.area_id = x.area_id)::int
               AS esperados
        FROM area_turnos x
       WHERE x.minimo > 0
      UNION ALL
      SELECT 'salon'::text, x.area_id, s.id, x.turno_id, s.min_voluntarios,
             (SELECT count(*) FROM persona_salon p WHERE p.turno_id = x.turno_id AND p.salon_id = s.id)::int
        FROM area_turnos x
        JOIN public.ninos_salones s
          ON s.equipo_id = x.area_id AND s.campus_id = x.campus_id AND s.activo AND s.min_voluntarios > 0
       WHERE x.minimo > 0
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'fecha', v_fecha,
      'en_receso', EXISTS (SELECT 1 FROM areas)
                   AND NOT EXISTS (SELECT 1 FROM areas a
                                    WHERE NOT EXISTS (SELECT 1 FROM en_receso r
                                                       WHERE r.campus_id = a.campus_id AND r.area_id = a.area_id)),
      'puestos', (coalesce(sum(f.minimo) FILTER (WHERE f.tipo = 'area'), 0))::int,
      'puestos_cubiertos', (coalesce(sum(least(f.esperados, f.minimo)) FILTER (WHERE f.tipo = 'area'), 0))::int,
      'porcentaje_cobertura', CASE WHEN sum(f.minimo) FILTER (WHERE f.tipo = 'area') > 0
                                   THEN round(100.0 * sum(least(f.esperados, f.minimo)) FILTER (WHERE f.tipo = 'area')
                                              / sum(f.minimo) FILTER (WHERE f.tipo = 'area'))::int END,
      'turnos_sin_cubrir', (count(*) FILTER (WHERE f.tipo = 'area' AND f.esperados < f.minimo))::int,
      'filas', coalesce(jsonb_agg(jsonb_build_object(
                 'tipo', f.tipo, 'area_id', f.area_id, 'area', a.label, 'salon_id', f.salon_id, 'salon', s.nombre,
                 'turno_id', f.turno_id, 'turno', t.nombre, 'hora', t.hora, 'minimo', f.minimo,
                 'esperados', f.esperados, 'faltan', greatest(f.minimo - f.esperados, 0))
               ORDER BY t.hora, t.orden, t.nombre, t.id, a.label, f.area_id, f.tipo, s.orden, s.nombre, f.salon_id),
               '[]'::jsonb))
      FROM filas f
      JOIN turnos t ON t.id = f.turno_id
      JOIN public.dream_team_equipos a ON a.id = f.area_id
      LEFT JOIN public.ninos_salones s ON s.id = f.salon_id
  );
END;
$function$;

COMMENT ON FUNCTION public.ninos_cobertura_resumen() IS
  'Cobertura de Niños (copiloto 10/11, L16, S6): the next Sunday''s puestos per Niños área and turno (the '
  'director''s minimum, else the sum of its salón minimums) against the distinct people the roster calls there '
  '(each person once per turno), with salón rows as detail never added to the totals. An área in receso that '
  'Sunday has no puestos; en_receso when every área of the scope is (recesos T3). Scope: admin/pastor every '
  'área; a Dream Team director the áreas of their subtrees; a Niños director or área coordinator the áreas they '
  'configure. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.ninos_cobertura_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_cobertura_resumen() TO authenticated;

-- ── 4c. Estudiantes ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.estudiantes_iglesia_serie(p_semanas integer DEFAULT 8)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alcance text;
  v_equipos uuid[];
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF public.es_admin_o_pastor(auth.uid()) THEN
    v_alcance := 'iglesia';
  ELSE
    v_equipos := public.copiloto_equipos_dirigidos();
    IF cardinality(v_equipos) = 0 THEN
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
    END IF;
    v_alcance := 'dream_team';
  END IF;

  RETURN (
    WITH params AS (
      SELECT public.ninos_hoy() AS hoy, greatest(1, least(coalesce(p_semanas, 8), 12)) AS n
    ), domingos AS (
      SELECT k, p.hoy - extract(dow FROM p.hoy)::int - 7 * k AS fecha
        FROM params p
        CROSS JOIN generate_series(0, p.n - 1) AS k
    ), grupo_dia AS MATERIALIZED (
      -- Each group of the scope on each Sunday, and whether it is in receso that day.
      SELECT d.fecha, g.id AS grupo_id, g.activo,
             public.receso_cubre('estudiantes', d.fecha, g.campus_id, g.subarea_id) AS en_receso
        FROM domingos d
        CROSS JOIN public.estudiantes_grupos g
       WHERE v_alcance = 'iglesia' OR g.subarea_id = ANY (v_equipos)
    ), reuniones AS (
      SELECT r.id, r.fecha, r.turno_id
        FROM public.estudiantes_reuniones r
        JOIN grupo_dia gd ON gd.grupo_id = r.grupo_id AND gd.fecha = r.fecha AND NOT gd.en_receso
    ), presentes AS (
      SELECT r.fecha, r.turno_id, a.persona_id
        FROM reuniones r
        JOIN public.estudiantes_asistencias a ON a.reunion_id = r.id AND a.estado = 'presente'
    ), turnos AS (
      SELECT x.fecha, x.turno_id, t.nombre, t.hora, t.orden,
             (SELECT count(DISTINCT p.persona_id) FROM presentes p
               WHERE p.fecha = x.fecha AND p.turno_id = x.turno_id)::int AS presentes
        FROM (SELECT DISTINCT r.fecha, r.turno_id FROM reuniones r WHERE r.turno_id IS NOT NULL) x
        JOIN public.dream_team_turnos t ON t.id = x.turno_id
    ), receso AS (
      SELECT gd.fecha, coalesce(bool_and(gd.en_receso) FILTER (WHERE gd.activo), false) AS en_receso
        FROM grupo_dia gd
       GROUP BY gd.fecha
    )
    SELECT jsonb_build_object(
      'alcance', v_alcance,
      'domingos', (SELECT jsonb_agg(jsonb_build_object(
                            'fecha', d.fecha,
                            'en_receso', coalesce((SELECT r.en_receso FROM receso r WHERE r.fecha = d.fecha), false),
                            'presentes', (SELECT count(DISTINCT p.persona_id) FROM presentes p
                                           WHERE p.fecha = d.fecha)::int,
                            'por_turno', coalesce((
                              SELECT jsonb_agg(jsonb_build_object(
                                       'turno_id', t.turno_id, 'turno', t.nombre, 'presentes', t.presentes)
                                     ORDER BY t.hora, t.orden, t.nombre, t.turno_id)
                                FROM turnos t WHERE t.fecha = d.fecha), '[]'::jsonb)) ORDER BY d.k)
                     FROM domingos d))
  );
END;
$function$;

COMMENT ON FUNCTION public.estudiantes_iglesia_serie(integer) IS
  'T3 (copiloto, S1): Estudiantes per Sunday (last p_semanas Sundays up to today, 1..12, default 8): distinct '
  'people marked presente, in total and per turno, in the groups of the scope (admin/pastor all, a Dream Team '
  'director their subtrees), without the groups in receso that day; en_receso when every active group of the '
  'scope is (recesos T3). Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.estudiantes_iglesia_serie(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estudiantes_iglesia_serie(integer) TO authenticated;

-- The dates a group was expected to meet between desde and hasta, as
-- estudiantes_grupo_sesiones lists them: Transit / Inside Out, the dates of
-- the turnos that serve the ámbito in its campus; The Living Room, its weekly
-- day. Only from the day the group was created and up to yesterday, and
-- never a day in receso for the group (recesos T3).
create or replace function public.estudiantes_reporte_fechas(p_grupo_id uuid, p_desde date, p_hasta date)
returns setof date
language sql
stable
security definer
set search_path to ''
as $$
  with g as (
    select g.id, g.campus_id, g.ambito_id, g.subarea_id, g.dia_semana, a.experiencia,
           greatest(p_desde, (g.created_at at time zone 'America/Caracas')::date) as desde,
           least(p_hasta, public.ninos_hoy() - 1) as hasta
      from public.estudiantes_grupos g
      join public.dream_team_equipos a on a.id = g.ambito_id
     where g.id = p_grupo_id
  ),
  turnos as (
    select x.id
      from g
      cross join lateral public.dream_team_turnos_del_equipo(g.ambito_id, g.campus_id) as x(id)
     where g.experiencia <> 'the_living_room'
  )
  select d::date
    from g
    cross join generate_series(g.desde, g.hasta, interval '1 day') as d
   where case when g.experiencia = 'the_living_room'
              then extract(dow from d::date)::int = g.dia_semana
              else exists (select 1 from turnos t where public.dream_team_turno_activo_en(t.id, d::date))
         end
     and not public.receso_cubre('estudiantes', d::date, g.campus_id, g.subarea_id)
   order by 1
$$;

comment on function public.estudiantes_reporte_fechas(uuid, date, date) is
  'Dates a group was expected to meet in a range (turnos serving its ámbito for Transit / Inside Out, its weekly '
  'day for The Living Room), from its creation and up to yesterday, without the days in receso for the group '
  '(recesos T3).';

revoke all on function public.estudiantes_reporte_fechas(uuid, date, date) from public, anon, authenticated;
grant execute on function public.estudiantes_reporte_fechas(uuid, date, date) to service_role;

create or replace function public.estudiantes_reporte_voluntarios(
  p_desde date,
  p_hasta date,
  p_campus_id uuid default null,
  p_turno_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path to ''
as $$
declare
  v_hasta date;
  v_receso boolean;
begin
  if public.ninos_usuario_actual() is null then
    raise exception 'sin_autoridad' using errcode = '42501';
  end if;
  if p_desde is null or p_hasta is null or p_desde > p_hasta or p_hasta - p_desde > 366 then
    raise exception 'rango_invalido' using errcode = '22023';
  end if;
  if not public.estudiantes_puede_marcar_voluntarios() then
    raise exception 'sin_autoridad' using errcode = '42501';
  end if;
  v_hasta := least(p_hasta, public.ninos_hoy());
  -- Recesos T3: a service on a day in receso for the volunteer's equipo is not counted. Without an Estudiantes
  -- receso in the range nothing is asked per row.
  v_receso := exists (select 1 from public.recesos r
                       where r.ambito = 'estudiantes' and r.fecha_inicio <= v_hasta and r.fecha_fin >= p_desde);

  -- Past dates nobody opened are frozen here too (the scheduler may be absent).
  perform public.estudiantes_voluntarios_congelar(t.id, d::date)
     from public.dream_team_turnos t
     cross join generate_series(greatest(p_desde, public.estudiantes_voluntarios_congelado_desde()), v_hasta - 1,
                                interval '1 day') as d
    where t.activo
      and (p_turno_id is null or t.id = p_turno_id)
      and t.campus_id in (select m.campus_id from public.estudiantes_voluntarios_marcables(p_campus_id) m)
      and t.id in (select p.turno_id from public.estudiantes_voluntarios_participa() p)
      and public.dream_team_turno_activo_en(t.id, d::date)
      and not exists (select 1 from public.estudiantes_voluntarios_rosters c
                       where c.turno_id = t.id and c.fecha = d::date);

  return (
    with eq as (
      select m.campus_id, m.ambito_id, m.equipo_id
        from public.estudiantes_voluntarios_marcables(p_campus_id) m
    ), fechas as (
      -- The days each turno happened: its weekday, or a planned date.
      select t.id as turno_id, d::date as fecha
        from public.dream_team_turnos t
        cross join generate_series(p_desde, v_hasta, interval '1 day') as d
       where t.campus_id in (select eq.campus_id from eq)
         and (p_turno_id is null or t.id = p_turno_id)
         and case t.tipo
               when 'semanal' then extract(dow from d)::int = t.dia_semana
               else exists (select 1 from public.dream_team_turno_fechas f
                             where f.turno_id = t.id and f.fecha = d::date)
             end
    ), roster as (
      -- Unmarked expected volunteers only exist on active turnos.
      select f.turno_id, f.fecha, r.servicio_id, r.equipo_id
        from fechas f
        join public.dream_team_turnos t on t.id = f.turno_id and t.activo
        cross join lateral public.estudiantes_voluntarios_del_turno(f.turno_id, f.fecha) r
       where r.esperado and r.equipo_id in (select eq.equipo_id from eq)
    ), marcas as (
      select a.turno_id, a.fecha, a.servicio_id, a.esperado, a.estado
        from public.dream_team_asistencias a
        join fechas f on f.turno_id = a.turno_id and f.fecha = a.fecha
    ), unidas as (
      select coalesce(m.turno_id, r.turno_id) as turno_id, coalesce(m.fecha, r.fecha) as fecha,
             coalesce(m.servicio_id, r.servicio_id) as servicio_id,
             coalesce(m.esperado, true) as esperado, m.estado, r.equipo_id
        from marcas m
        full join roster r on r.turno_id = m.turno_id and r.fecha = m.fecha and r.servicio_id = m.servicio_id
    ), filas as (
      select u.turno_id, u.fecha, u.servicio_id, eq.ambito_id, eq.equipo_id, u.esperado, u.estado, t.orden as turno_orden
        from unidas u
        join public.dream_team_turnos t on t.id = u.turno_id
        join public.dream_team_servicios sv on sv.id = u.servicio_id
        -- A frozen volunteer stays in the equipo they had that day.
        join eq on eq.campus_id = t.campus_id and eq.equipo_id = coalesce(u.equipo_id, sv.equipo_id)
       -- A day in receso for the volunteer's equipo is not a service.
       where not v_receso or not public.receso_cubre('estudiantes', u.fecha, t.campus_id, eq.equipo_id)
    ), por_servicio as (
      select x.fecha, x.turno_id, x.ambito_id, x.equipo_id,
             count(*) filter (where x.esperado)::int as esperados,
             count(*) filter (where x.estado = 'presente')::int as presentes,
             count(*) filter (where x.estado = 'justificado')::int as avisos,
             count(*) filter (where x.estado = 'ausente')::int as faltas,
             count(*) filter (where x.estado is null)::int as sin_marcar,
             count(*) filter (where x.estado = 'presente' and not x.esperado)::int as extras
        from filas x
       group by x.fecha, x.turno_id, x.ambito_id, x.equipo_id
    ), esperadas as (
      -- Expected services per volunteer, newest first; the streak is the run
      -- of Faltó from the newest one.
      select x.servicio_id, x.estado,
             row_number() over (partition by x.servicio_id order by x.fecha desc, x.turno_orden desc) as n
        from filas x
       where x.esperado
    ), racha as (
      select e.servicio_id,
             coalesce(min(e.n) filter (where e.estado is distinct from 'ausente'), max(e.n) + 1) - 1 as seguidas
        from esperadas e
       group by e.servicio_id
    ), por_voluntario as (
      select x.servicio_id, x.ambito_id, x.equipo_id,
             count(*) filter (where x.esperado)::int as esperados,
             count(*) filter (where x.estado = 'presente')::int as presentes,
             count(*) filter (where x.estado = 'justificado')::int as avisos,
             count(*) filter (where x.estado = 'ausente')::int as faltas,
             count(*) filter (where x.estado is null)::int as sin_marcar,
             count(*) filter (where x.estado = 'presente' and not x.esperado)::int as extras
        from filas x
       group by x.servicio_id, x.ambito_id, x.equipo_id
    )
    select jsonb_build_object(
      'desde', p_desde, 'hasta', p_hasta,
      'servicios', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'fecha', s.fecha, 'turno_id', s.turno_id, 'turno', t.nombre, 'turno_orden', t.orden,
                 'area_id', s.ambito_id, 'area', ea.label, 'equipo_id', s.equipo_id, 'equipo', e.label,
                 'esperados', s.esperados, 'presentes', s.presentes, 'avisos', s.avisos, 'faltas', s.faltas,
                 'sin_marcar', s.sin_marcar, 'extras', s.extras)
               order by s.fecha, t.orden, ea.label, e.label), '[]'::jsonb)
          from por_servicio s
          join public.dream_team_turnos t on t.id = s.turno_id
          join public.dream_team_equipos ea on ea.id = s.ambito_id
          join public.dream_team_equipos e on e.id = s.equipo_id),
      'voluntarios', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'servicio_id', k.servicio_id, 'nombre', btrim(u.nombre || ' ' || coalesce(u.apellido, '')),
                 'area', ea.label, 'equipo', e.label, 'rol', ro.label,
                 'esperados', k.esperados, 'presentes', k.presentes, 'avisos', k.avisos, 'faltas', k.faltas,
                 'sin_marcar', k.sin_marcar, 'extras', k.extras, 'faltas_seguidas', coalesce(r.seguidas, 0)::int)
               order by coalesce(r.seguidas, 0) desc, k.faltas desc, u.nombre, u.apellido), '[]'::jsonb)
          from por_voluntario k
          left join racha r on r.servicio_id = k.servicio_id
          join public.dream_team_servicios sv on sv.id = k.servicio_id
          join public.usuarios u on u.id = sv.persona_id
          join public.dream_team_roles ro on ro.id = sv.rol_id
          join public.dream_team_equipos e on e.id = k.equipo_id
          join public.dream_team_equipos ea on ea.id = k.ambito_id))
  );
end;
$$;

comment on function public.estudiantes_reporte_voluntarios(date, date, uuid, uuid) is
  'Estudiantes volunteer attendance per service and per volunteer in a range (at most 366 days, up to today), over '
  'the equipos the caller may mark; same shape as ninos_reporte_voluntarios (area = ámbito). A day in receso for '
  'the volunteer''s equipo is not a service (recesos T3). Errors: sin_autoridad, rango_invalido.';

revoke all on function public.estudiantes_reporte_voluntarios(date, date, uuid, uuid) from public, anon;
grant execute on function public.estudiantes_reporte_voluntarios(date, date, uuid, uuid) to authenticated, service_role;
