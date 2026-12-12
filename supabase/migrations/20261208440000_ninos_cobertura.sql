-- Cobertura propia de Niños (odd/tasks/copiloto.md, T5, S4, S6; L16: «mínimo
-- por área y turno fijado por el director de Niños, comparado con su
-- planilla; separado de Dream Team, sin cambiar sus números»; L19/S6: no
-- volunteer is counted twice): the coverage of the next Sunday for the
-- copilot artboards 10 and 11 («Cobertura del domingo 13 · 26 de 28
-- puestos»). Counts only.
--
-- Rule (S6): puestos are counted at ONE level, the Niños área (the equipo
-- holding the salones: Waumba Land, UpStreet…) per turno.
--   minimo of (área, turno) = the director's ninos_cobertura_minimos value for
--     that área and turno when one is stored (0 included: «no minimum»), else
--     the sum of the min_voluntarios of the área's active salones in that
--     campus (the planilla's per-salón minimum, ninos_salon_reglas_guardar).
--   esperados = distinct PEOPLE the planilla calls that day
--     (ninos_voluntarios_del_turno, esperado) in that área and turno. A person
--     with two servicios in the área counts once; a person called by two
--     áreas on the same turno counts once: in an área with puestos that turno
--     (minimo > 0) before one without (minimum 0, or a turno it does not
--     serve), then the first by label (then id). The choice is made over
--     every Niños área, whatever the caller's scope, so a person never counts
--     in two áreas for any caller. A person serving two turnos fills two
--     puestos (one per turno).
--   cubiertos = least(esperados, minimo); faltan = greatest(minimo -
--     esperados, 0).
--   Salón rows are detail only and never enter a total: each called person
--     sits in one salón that day, a salón of the área they count in (their
--     day row, else the habitual one; with two servicios, the first salón by
--     orden, nombre, id).
-- Minimums are set only on an área: a sub-área minimum has no unambiguous
-- roll-up (the área would need both its own and its sub-áreas' numbers), so
-- it is rejected (equipo_no_es_area).
--
-- Why a table of its own: dream_team_equipo_turnos.min_servidores is the
-- Dream Team minimum (it only exists for the turnos an equipo lists and
-- dream_team_cobertura_resumen / dream_team_areas_resumen read it; L16: Dream
-- Team numbers unchanged). This file reads no Dream Team minimum and changes
-- no existing function, table or policy.
--
-- What:
--   1. ninos_cobertura_minimos (equipo_id = the área, turno_id, minimo 0..100;
--      primary key (equipo_id, turno_id); rows go with their equipo or
--      turno). RLS on and no policy; no API role holds a privilege: only the
--      functions below read or write it.
--
--   2. ninos_cobertura_minimo_fijar(p_equipo, p_turno, p_minimo) -> integer
--      (the stored minimum). Upsert. Authority: ninos_puede_configurar(p_equipo)
--      (admin/pastor, or dream_team.org.manage, direct or coordinate on the
--      área or an ancestor), the rule of ninos_salon_reglas_guardar. Errors,
--      in this order:
--        42501 'sin_autoridad'     no session, or no authority on p_equipo.
--        22023 'minimo_invalido'   NULL or outside 0..100.
--        22023 'turno_invalido'    unknown or inactive turno.
--        22023 'equipo_invalido'   not a Niños equipo of the turno's campus
--                                  (ninos_voluntarios_equipos).
--        22023 'equipo_no_es_area' a Niños sub-área, not the área.
--        22023 'turno_invalido'    a turno the área does not serve
--                                  (dream_team_turnos_del_equipo).
--
--   3. ninos_cobertura_area_turnos(p_areas uuid[]) -> table (campus_id,
--      area_id, turno_id, minimo_guardado, suma_salones, minimo_efectivo).
--      Internal (no API role executes it): the minimum rule above, in one
--      place, for every active turno each listed área serves in its campus
--      (dream_team_turnos_del_equipo), any day of the week. minimo_guardado =
--      the stored row or NULL; suma_salones = sum of min_voluntarios of the
--      área's active salones in that campus (0 without any); minimo_efectivo =
--      coalesce(minimo_guardado, suma_salones). Read by 4 and 5.
--
--   4. ninos_cobertura_resumen() -> jsonb. Session-bound, as the copilot
--      RPCs (20261208410000, 20261208420000). Audience, the higher wins:
--        'iglesia'     admin or pastor (es_admin_o_pastor): every área.
--        'dream_team'  a Dream Team director whose subtree holds a Niños área
--                      (copiloto_equipos_dirigidos()): those áreas.
--        'ninos'       a Niños director or área coordinator without such a
--                      grant: the áreas with ninos_puede_configurar.
--        Anybody else (a sub-área coordinator included), or no session:
--        sin_autoridad (42501).
--      fecha = the next Sunday of ninos_hoy() (today when it is Sunday); the
--      turnos = active turnos occurring that day (ninos_turno_ocurre_en) that
--      the área serves (dream_team_turnos_del_equipo).
--      {"alcance", "fecha", "puestos", "puestos_cubiertos",
--       "porcentaje_cobertura", "turnos_sin_cubrir",
--       "filas": [{"tipo", "area_id", "area", "salon_id", "salon", "turno_id",
--                  "turno", "hora", "minimo", "esperados", "faltan"}]}
--        tipo 'area'   one per área and turno with minimo > 0 (the rule above;
--                      salon_id and salon NULL).
--        tipo 'salon'  detail under that row: each active salón of the área
--                      with min_voluntarios > 0; minimo = min_voluntarios,
--                      esperados = people counted in this área whose salón
--                      that day is this one.
--      puestos = sum of minimo of the 'area' filas; puestos_cubiertos = sum of
--      their cubiertos; porcentaje_cobertura = round(100 * cubiertos /
--      puestos), NULL without puestos; turnos_sin_cubrir = 'area' filas with
--      faltan > 0. 'salon' filas never enter them.
--      Order: hora, turno, área, the área fila before its salones (salón
--      order). The roster is read with ninos_voluntarios_del_turno (STABLE;
--      the next Sunday is never frozen). No person's name or id leaves.
--
--   5. ninos_cobertura_minimos_leer() -> jsonb. The director's editor at
--      /ninos/salones. Exactly the Niños áreas the caller can write with 2
--      (ninos_puede_configurar: admin/pastor every área), each with every
--      turno it serves (3; not only the next Sunday's):
--      {"areas": [{"area_id", "area", "campus_id",
--                  "turnos": [{"turno_id", "turno", "dia" (dia_semana 0-6),
--                              "hora", "minimo_guardado" (NULL = none saved),
--                              "suma_salones", "minimo_efectivo"}]}]}
--      Áreas by label, id, campus; turnos by dia, hora, orden, nombre, id.
--      No session, or no editable área: sin_autoridad (42501). Counts only.
--
-- Every function runs with definer rights and search_path ''; EXECUTE for
-- authenticated only (2, 4, 5) or for no API role (3).
--
-- Blast radius: one new table and four new functions. No existing function,
-- table, row or policy changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.ninos_cobertura_minimos_leer();
--   DROP FUNCTION IF EXISTS public.ninos_cobertura_resumen();
--   DROP FUNCTION IF EXISTS public.ninos_cobertura_area_turnos(uuid[]);
--   DROP FUNCTION IF EXISTS public.ninos_cobertura_minimo_fijar(uuid, uuid, integer);
--   DROP TABLE IF EXISTS public.ninos_cobertura_minimos;

-- ── 1. table ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.ninos_cobertura_minimos (
  equipo_id uuid NOT NULL REFERENCES public.dream_team_equipos(id) ON DELETE CASCADE,
  turno_id uuid NOT NULL REFERENCES public.dream_team_turnos(id) ON DELETE CASCADE,
  minimo integer NOT NULL CONSTRAINT ninos_cobertura_minimos_minimo_check CHECK (minimo BETWEEN 0 AND 100),
  PRIMARY KEY (equipo_id, turno_id)
);
-- The turno side of the cascade (ninos_horario_quitar deletes turnos).
CREATE INDEX IF NOT EXISTS ninos_cobertura_minimos_turno_idx ON public.ninos_cobertura_minimos (turno_id);

COMMENT ON TABLE public.ninos_cobertura_minimos IS
  'Minimum of Niños volunteers a Niños área (Waumba Land, UpStreet…) needs on a turno (0 = none); without a '
  'row the área''s salón minimums add up. Separate from the Dream Team minimum. Written only by '
  'ninos_cobertura_minimo_fijar, read through ninos_cobertura_area_turnos.';

ALTER TABLE public.ninos_cobertura_minimos ENABLE ROW LEVEL SECURITY;
-- Default privileges hand anon and authenticated everything; start from none.
REVOKE ALL ON public.ninos_cobertura_minimos FROM PUBLIC, anon, authenticated;

-- ── 2. write ─────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_cobertura_minimo_fijar(p_equipo uuid, p_turno uuid, p_minimo integer)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_campus uuid;
  v_minimo integer;
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.ninos_puede_configurar(p_equipo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo la dirección o la coordinación de Niños fija el mínimo por turno.';
  END IF;
  IF p_minimo IS NULL OR p_minimo NOT BETWEEN 0 AND 100 THEN
    RAISE EXCEPTION 'minimo_invalido' USING ERRCODE = '22023',
      HINT = 'El mínimo por turno va de 0 a 100.';
  END IF;
  SELECT t.campus_id INTO v_campus FROM public.dream_team_turnos t WHERE t.id = p_turno AND t.activo;
  IF v_campus IS NULL THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023',
      HINT = 'El turno no existe o no está activo.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ninos_voluntarios_equipos(v_campus) q WHERE q.equipo_id = p_equipo) THEN
    RAISE EXCEPTION 'equipo_invalido' USING ERRCODE = '22023',
      HINT = 'Ese equipo no es de Niños en el campus del turno.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ninos_voluntarios_equipos(v_campus) q WHERE q.area_id = p_equipo) THEN
    RAISE EXCEPTION 'equipo_no_es_area' USING ERRCODE = '22023',
      HINT = 'El mínimo se fija por área de Niños (Waumba Land, UpStreet), no por sub-área.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dream_team_turnos_del_equipo(p_equipo, v_campus) AS d(turno_id)
                  WHERE d.turno_id = p_turno) THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023',
      HINT = 'Ese turno no está entre los turnos del área.';
  END IF;

  INSERT INTO public.ninos_cobertura_minimos AS m (equipo_id, turno_id, minimo) -- noqa: insert-into
  VALUES (p_equipo, p_turno, p_minimo)
  ON CONFLICT (equipo_id, turno_id) DO UPDATE SET minimo = excluded.minimo
  RETURNING m.minimo INTO v_minimo;

  RETURN v_minimo;
END;
$function$;

COMMENT ON FUNCTION public.ninos_cobertura_minimo_fijar(uuid, uuid, integer) IS
  'Cobertura de Niños (copiloto, L16, S6): sets the minimum of volunteers of a Niños área on one of its turnos '
  '(0..100, 0 = none, overriding its salón minimums); returns it. Áreas only (not sub-áreas). Niños director or '
  'coordinator only (ninos_puede_configurar). Errors: sin_autoridad, minimo_invalido, turno_invalido, '
  'equipo_invalido, equipo_no_es_area.';

REVOKE ALL ON FUNCTION public.ninos_cobertura_minimo_fijar(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_cobertura_minimo_fijar(uuid, uuid, integer) TO authenticated;

-- ── 3. the minimum rule ──────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_cobertura_area_turnos(p_areas uuid[])
RETURNS TABLE (campus_id uuid, area_id uuid, turno_id uuid, minimo_guardado integer, suma_salones integer,
               minimo_efectivo integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT x.campus_id, x.area_id, x.turno_id, x.minimo_guardado, x.suma_salones,
         coalesce(x.minimo_guardado, x.suma_salones)
    FROM (
      SELECT a.campus_id, a.area_id, t.id AS turno_id,
             (SELECT m.minimo FROM public.ninos_cobertura_minimos m
               WHERE m.equipo_id = a.area_id AND m.turno_id = t.id) AS minimo_guardado,
             (SELECT coalesce(sum(s.min_voluntarios), 0)::int FROM public.ninos_salones s
               WHERE s.equipo_id = a.area_id AND s.campus_id = a.campus_id AND s.activo) AS suma_salones
        FROM (SELECT DISTINCT q.campus_id, q.area_id
                FROM public.ninos_voluntarios_equipos(NULL) q
               WHERE q.area_id = ANY (p_areas)) a
        JOIN public.dream_team_turnos t ON t.campus_id = a.campus_id AND t.activo
       WHERE t.id IN (SELECT d.turno_id FROM public.dream_team_turnos_del_equipo(a.area_id, a.campus_id) AS d(turno_id))
    ) x;
$function$;

COMMENT ON FUNCTION public.ninos_cobertura_area_turnos(uuid[]) IS
  'Cobertura de Niños (S6), internal: each listed Niños área with every active turno it serves and its minimum '
  '(the director''s stored value, else the sum of its active salones'' min_voluntarios). Read by '
  'ninos_cobertura_resumen and ninos_cobertura_minimos_leer; no API role executes it.';

REVOKE ALL ON FUNCTION public.ninos_cobertura_area_turnos(uuid[]) FROM PUBLIC, anon, authenticated;

-- ── 4. coverage of the next Sunday ───────────────────────────────────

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
    turnos AS MATERIALIZED (
      SELECT t.id, t.campus_id, t.nombre::text AS nombre, t.orden, public.ninos_turno_hora_en(t.id, v_fecha) AS hora
        FROM public.dream_team_turnos t
       WHERE t.activo
         AND t.campus_id IN (SELECT a.campus_id FROM areas a)
         AND public.ninos_turno_ocurre_en(t.id, v_fecha)
    ),
    -- Each área and turno it serves that day, with its minimum (the rule of ninos_cobertura_area_turnos).
    area_turnos AS MATERIALIZED (
      SELECT h.campus_id, h.area_id, h.turno_id, h.minimo_efectivo AS minimo
        FROM public.ninos_cobertura_area_turnos(v_areas) h
       WHERE h.turno_id IN (SELECT t.id FROM turnos t)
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
    -- the same área for every caller.
    minimos_todas AS MATERIALIZED (
      SELECT h.area_id, h.turno_id, h.minimo_efectivo AS minimo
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
  '(each person once per turno), with salón rows as detail never added to the totals. Scope: admin/pastor every '
  'área; a Dream Team director the áreas of their subtrees; a Niños director or área coordinator the áreas they '
  'configure. Counts only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.ninos_cobertura_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_cobertura_resumen() TO authenticated;

-- ── 5. the director's editor ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_cobertura_minimos_leer()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_areas uuid[];
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  -- The áreas ninos_cobertura_minimo_fijar accepts from this caller.
  SELECT coalesce(array_agg(x.area_id), '{}'::uuid[]) INTO v_areas
    FROM (SELECT DISTINCT q.area_id FROM public.ninos_voluntarios_equipos(NULL) q) x
   WHERE public.ninos_puede_configurar(x.area_id);
  IF cardinality(v_areas) = 0 THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo la dirección o la coordinación de Niños fija el mínimo por turno.';
  END IF;

  RETURN (
    WITH
    areas AS (
      SELECT DISTINCT q.campus_id, q.area_id
        FROM public.ninos_voluntarios_equipos(NULL) q
       WHERE q.area_id = ANY (v_areas)
    ),
    minimos AS MATERIALIZED (
      SELECT h.* FROM public.ninos_cobertura_area_turnos(v_areas) h
    )
    SELECT jsonb_build_object('areas', coalesce(jsonb_agg(jsonb_build_object(
             'area_id', a.area_id, 'area', e.label, 'campus_id', a.campus_id,
             'turnos', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                                 'turno_id', t.id, 'turno', t.nombre, 'dia', t.dia_semana, 'hora', t.hora,
                                 'minimo_guardado', m.minimo_guardado, 'suma_salones', m.suma_salones,
                                 'minimo_efectivo', m.minimo_efectivo)
                               ORDER BY t.dia_semana, t.hora, t.orden, t.nombre, t.id), '[]'::jsonb)
                          FROM minimos m
                          JOIN public.dream_team_turnos t ON t.id = m.turno_id
                         WHERE m.area_id = a.area_id AND m.campus_id = a.campus_id))
           ORDER BY e.label, a.area_id, a.campus_id), '[]'::jsonb))
      FROM areas a
      JOIN public.dream_team_equipos e ON e.id = a.area_id
  );
END;
$function$;

COMMENT ON FUNCTION public.ninos_cobertura_minimos_leer() IS
  'Cobertura de Niños (editor of /ninos/salones, L16, S6): the Niños áreas the caller can set minimums on '
  '(ninos_puede_configurar; admin/pastor every área), each with every turno it serves: the saved minimum (NULL '
  'when none), the sum of its salón minimums and the effective minimum ninos_cobertura_resumen uses. Counts '
  'only; others sin_autoridad.';

REVOKE ALL ON FUNCTION public.ninos_cobertura_minimos_leer() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_cobertura_minimos_leer() TO authenticated;
