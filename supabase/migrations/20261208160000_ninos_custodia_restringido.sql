-- noqa: insert-into (every INSERT lives inside an RPC body; no data is written here)
-- Niños: the person named by a custody restriction does not see or operate
-- that child from their team rights or as a parent (odd/tasks/custodia-ninos.md,
-- T2, S2-S4).
--
-- Why (S1, confirmed in T1): a restriction (20261108170000) only refused the
-- pickup NAME at ninos_checkout and in ninos_retiro_opciones. The restricted
-- person themselves, when they are also an anfitrión, a líder, a coordinator
-- or a linked parent, could check the child in, release them to another name,
-- pre-check them, see them in the salón, the desk and «En vivo», read the
-- restriction, and get the check-in / pickup emails.
--
-- Match (S3): a restriction stores only persona_nombre (no usuario id), so a
-- person matches when ninos_custodia_clave of their «nombre apellido» (the
-- form ninos_personas_retiro uses for parents) equals the key of an active
-- restriction of that child. No restriction row is read differently or
-- rewritten.
--
-- What (every function runs with an empty search_path):
--   1. ninos_custodia_restringe(niño, persona) → boolean (internal): the
--      person matches an active restriction of the child. False for NULLs.
--   Then, with the caller (ninos_usuario_actual) as the person, each function
--   below is the body of its newest migration plus one check; everyone who
--   does not match keeps exactly the previous behavior (S4):
--   2. ninos_custodia_puede (20261108170000): false for the restricted person,
--      so ninos_custodia_lista / ninos_custodia_guardar refuse them (sin_autoridad).
--   3. ninos_custodia_de (20261108170000): the child's restrictions are left out.
--   4. ninos_checkin (20261108150000), 5. ninos_checkout and
--      6. ninos_retiro_opciones (20261108170000), 12b. ninos_mover_salon
--      (20261108160000), 13. ninos_checkin_desde_salon (20261108140000):
--      42501 sin_autoridad with a Spanish HINT that does not mention custody;
--      nothing is written (checkout and options refuse the whole call when a
--      released child is restricted for the caller).
--   7. ninos_buscar_codigo (20261008144000), 8. ninos_retiros_recientes
--      (20261108120000, the list; the adentro / salieron counts stay),
--      9. ninos_buscar_familias (20261013100000: no match through the child,
--      the child left out of «hijos»), 10. ninos_prechecks_pendientes
--      (20261026120000), 11. ninos_lista_salon (20261008144000) and
--      12. ninos_salon_estado (20261108160000: esperados, retirados,
--      movimientos, destinos_por_nino): the child's rows are left out.
--   14. ninos_en_vivo (20261203160000): the child is left out of llegadas,
--      retiros, forzados, movimientos and custodia; the counts per salón and
--      the totales stay (no name in them).
--   15. ninos_precheck_avisar (20261012160000): the child is nino_no_encontrado
--      (as a child that is not theirs); 16. ninos_precheck_cancelar leaves
--      that child's pre-check alone; 17. ninos_mis_prechecks leaves the child
--      out (no «ingresado» state of the day).
--   18. ninos_correos_visita (20261008150000): a linked parent who matches a
--      restriction of the child gets no check-in / pickup email of that child.
--   ninos_mis_hijos is unchanged: it carries no live state (S2, the ficha is
--   decided in the report).
--
-- Errors: the message is a short code the UI maps and the HINT a Spanish
-- sentence the UI can show as is.
--
-- Rollback: re-run each function from the migration named above (with its
-- REVOKE/GRANT; ninos_lista_salon from 20261008144000 with CREATE OR REPLACE),
-- then DROP FUNCTION IF EXISTS public.ninos_custodia_restringe(uuid, uuid);

-- ── 1. the person matches an active restriction of the child ────────

CREATE OR REPLACE FUNCTION public.ninos_custodia_restringe(p_nino_id uuid, p_persona_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT p_nino_id IS NOT NULL AND p_persona_id IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.ninos_custodia_restricciones r
      JOIN public.usuarios u ON u.id = p_persona_id
     WHERE r.nino_id = p_nino_id AND r.activa
       AND public.ninos_custodia_clave(r.persona_nombre)
           = public.ninos_custodia_clave(u.nombre::text || ' ' || coalesce(u.apellido::text, '')));
$$;
REVOKE ALL ON FUNCTION public.ninos_custodia_restringe(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ── 2. coordination authority: not over a child one is restricted from ──

-- Body of 20261108170000 with one condition added.

CREATE OR REPLACE FUNCTION public.ninos_custodia_puede(p_nino_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT p_nino_id IS NOT NULL AND auth.uid() IS NOT NULL AND public.ninos_usuario_actual() IS NOT NULL AND (
    public.es_admin_o_pastor(auth.uid())
    OR public.ninos_en_alcance(p_nino_id, coalesce(
         (SELECT array_agg(DISTINCT s.campus_id) FROM public.ninos_salones s
           WHERE s.activo AND public.ninos_puede_configurar(s.equipo_id)), '{}'::uuid[]))
  ) AND NOT public.ninos_custodia_restringe(p_nino_id, public.ninos_usuario_actual());
$$;
REVOKE ALL ON FUNCTION public.ninos_custodia_puede(uuid) FROM PUBLIC, anon, authenticated;

-- ── 3. the alerts leave out a child one is restricted from ──────────

-- Body of 20261108170000 with one condition added.

CREATE OR REPLACE FUNCTION public.ninos_custodia_de(p_nino_ids uuid[])
RETURNS TABLE (nino_id uuid, persona_nombre text, relacion text, respaldo text, notas text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
DECLARE
  v_campus uuid[];
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT (
    public.es_admin_o_pastor(auth.uid())
    OR public.ninos_puede_operar_algun_area()
    OR EXISTS (SELECT 1 FROM (SELECT DISTINCT s.equipo_id FROM public.ninos_salones s WHERE s.activo) a
                WHERE public.ninos_puede_ver_salon(a.equipo_id))
  ) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo quien opera Niños puede ver las restricciones de custodia.';
  END IF;
  v_campus := public.ninos_campus_operables();

  RETURN QUERY
  SELECT r.nino_id, r.persona_nombre, r.relacion, r.respaldo, r.notas
    FROM public.ninos_custodia_restricciones r
   WHERE r.activa AND r.nino_id = ANY (p_nino_ids)
     AND NOT public.ninos_custodia_restringe(r.nino_id, public.ninos_usuario_actual())
     AND (public.ninos_en_alcance(r.nino_id, v_campus)
          OR EXISTS (SELECT 1 FROM public.ninos_checkins c JOIN public.ninos_salones s ON s.id = c.salon_id
                      WHERE c.nino_id = r.nino_id AND c.fecha = public.ninos_hoy()
                        AND public.ninos_puede_ver_salon(s.equipo_id)))
   ORDER BY r.nino_id, r.created_at, r.id;
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_custodia_de(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_custodia_de(uuid[]) TO authenticated;

-- ── 4. desk check-in ─────────────────────────────────────────────────

-- Body of 20261108150000 with one check added in the loop.

CREATE OR REPLACE FUNCTION public.ninos_checkin(
  p_nino_ids uuid[], p_turno_id uuid, p_fecha date, p_salon_ids uuid[], p_forzados uuid[] DEFAULT NULL
)
RETURNS TABLE (nino_id uuid, salon_id uuid, codigo text, ocupacion integer, capacidad integer,
               sobre_capacidad boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
DECLARE
  v_campus uuid;
  v_actor uuid := public.ninos_usuario_actual();
  v_visita uuid := gen_random_uuid();
  v_codigo text;
  v_intentos integer := 0;
  i integer;
  v_salon public.ninos_salones%ROWTYPE;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_nino_ids IS NULL OR p_salon_ids IS NULL OR cardinality(p_nino_ids) = 0
     OR cardinality(p_nino_ids) <> cardinality(p_salon_ids) THEN
    RAISE EXCEPTION 'p_nino_ids and p_salon_ids must be non-empty and aligned' USING ERRCODE = '22023';
  END IF;
  IF p_fecha IS NULL THEN
    RAISE EXCEPTION 'p_fecha is required' USING ERRCODE = '22023';
  END IF;
  -- T2d: a forced child must be one of this check-in.
  IF p_forzados IS NOT NULL AND EXISTS (SELECT 1 FROM unnest(p_forzados) f(id)
                                         WHERE f.id IS NULL OR NOT f.id = ANY (p_nino_ids)) THEN
    RAISE EXCEPTION 'forzado_fuera_del_ingreso' USING ERRCODE = '22023',
      HINT = 'Solo puedes forzar el cupo de un niño que estás registrando.';
  END IF;

  SELECT t.campus_id INTO v_campus FROM public.dream_team_turnos t
   WHERE t.id = p_turno_id AND t.activo
     AND (t.tipo = 'semanal'
          -- A dated turno only on a planned date, with an active horario of an active event.
          OR (public.ninos_turno_ocurre_en(t.id, p_fecha)
              AND EXISTS (SELECT 1 FROM public.ninos_evento_horarios h
                            JOIN public.ninos_eventos e ON e.id = h.evento_id
                           WHERE h.turno_id = t.id AND h.activo AND e.activo)));
  IF v_campus IS NULL THEN
    RAISE EXCEPTION 'unknown or inactive turno' USING ERRCODE = '22023';
  END IF;

  FOR i IN 1 .. cardinality(p_nino_ids) LOOP
    SELECT * INTO v_salon FROM public.ninos_salones s WHERE s.id = p_salon_ids[i];
    IF NOT FOUND OR NOT v_salon.activo OR v_salon.campus_id <> v_campus THEN
      RAISE EXCEPTION 'room % is not an active room of the turno campus', p_salon_ids[i] USING ERRCODE = '22023';
    END IF;
    IF NOT public.ninos_puede_operar(v_salon.equipo_id) THEN
      RAISE EXCEPTION 'not allowed to check in to room %', v_salon.nombre USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.ninos_fichas f WHERE f.usuario_id = p_nino_ids[i]) THEN
      RAISE EXCEPTION 'child % has no ficha', p_nino_ids[i] USING ERRCODE = '22023';
    END IF;
    IF public.ninos_custodia_restringe(p_nino_ids[i], v_actor) THEN
      RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
        HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
    END IF;
  END LOOP;

  -- Serialize code issuance for this campus + fecha + turno.
  PERFORM pg_advisory_xact_lock(hashtextextended('ninos_checkin:' || v_campus || ':' || p_fecha || ':' || p_turno_id, 0));

  LOOP
    v_codigo := lpad((floor(random() * 9000) + 1000)::int::text, 4, '0');
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.ninos_checkins c
      WHERE c.campus_id = v_campus AND c.fecha = p_fecha AND c.turno_id = p_turno_id
        AND c.codigo = v_codigo AND c.salida_at IS NULL);
    v_intentos := v_intentos + 1;
    IF v_intentos > 200 THEN
      RAISE EXCEPTION 'no free code for this turno' USING ERRCODE = '53000';
    END IF;
  END LOOP;

  BEGIN
    INSERT INTO public.ninos_checkins (nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_por, -- noqa: insert-into
                                       forzado_por)
    SELECT n.nino, n.salon, p_turno_id, v_campus, p_fecha, v_visita, v_codigo, v_actor,
           CASE WHEN n.nino = ANY (coalesce(p_forzados, '{}')) THEN v_actor END
    FROM unnest(p_nino_ids, p_salon_ids) AS n(nino, salon);
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'a child is already checked in for this turno' USING ERRCODE = '23505';
  END;

  RETURN QUERY
  SELECT n.nino, n.salon, v_codigo,
         (SELECT count(*)::int FROM public.ninos_checkins c
           WHERE c.salon_id = n.salon AND c.fecha = p_fecha AND c.turno_id = p_turno_id AND c.salida_at IS NULL),
         s.capacidad,
         (SELECT count(*) FROM public.ninos_checkins c
           WHERE c.salon_id = n.salon AND c.fecha = p_fecha AND c.turno_id = p_turno_id AND c.salida_at IS NULL) > s.capacidad
  FROM unnest(p_nino_ids, p_salon_ids) AS n(nino, salon)
  JOIN public.ninos_salones s ON s.id = n.salon;
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_checkin(uuid[], uuid, date, uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_checkin(uuid[], uuid, date, uuid[], uuid[]) TO authenticated;

-- ── 5. check-out ─────────────────────────────────────────────────────

-- Body of 20261108170000 with one check added after the room check.

CREATE OR REPLACE FUNCTION public.ninos_checkout(
  p_codigo text, p_turno_id uuid, p_fecha date, p_retirado_por text, p_motivo_otra text DEFAULT NULL,
  p_nino_ids uuid[] DEFAULT NULL
)
RETURNS TABLE (nino_id uuid, salon_id uuid, salida_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
DECLARE
  v_actor  uuid := public.ninos_usuario_actual();
  v_motivo text := nullif(btrim(coalesce(p_motivo_otra, '')), '');
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_retirado_por IS NULL OR btrim(p_retirado_por) = '' THEN
    RAISE EXCEPTION 'p_retirado_por is required' USING ERRCODE = '22023';
  END IF;
  IF char_length(btrim(p_retirado_por)) > 200 OR char_length(v_motivo) > 300 THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END IF;
  IF p_nino_ids IS NOT NULL AND cardinality(p_nino_ids) = 0 THEN
    RAISE EXCEPTION 'sin_ninos' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.ninos_checkins c JOIN public.ninos_salones s ON s.id = c.salon_id
    WHERE c.codigo = p_codigo AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
      AND (p_nino_ids IS NULL OR c.nino_id = ANY (p_nino_ids))
      AND NOT public.ninos_puede_operar(s.equipo_id)
  ) THEN
    RAISE EXCEPTION 'not allowed to check out this code' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.ninos_checkins c
    WHERE c.codigo = p_codigo AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
      AND (p_nino_ids IS NULL OR c.nino_id = ANY (p_nino_ids))
      AND public.ninos_custodia_restringe(c.nino_id, v_actor)
  ) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
  END IF;

  -- Every marked child is still inside with this code (rows locked, so a
  -- second door waits and then finds the child already out).
  IF p_nino_ids IS NOT NULL AND (
    SELECT count(*) FROM (
      SELECT c.id FROM public.ninos_checkins c
       WHERE c.codigo = p_codigo AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
         AND c.nino_id = ANY (p_nino_ids)
         FOR UPDATE
    ) l
  ) <> (SELECT count(DISTINCT x) FROM unnest(p_nino_ids) x) OR array_position(p_nino_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'nino_no_esta_adentro' USING ERRCODE = '22023';
  END IF;

  -- T2e (S9.2): a person with an active custody restriction for any child
  -- released never takes them, not even as «otra persona» with a reason.
  IF EXISTS (
    SELECT 1 FROM public.ninos_checkins c
      JOIN public.ninos_custodia_restricciones r ON r.nino_id = c.nino_id AND r.activa
    WHERE c.codigo = p_codigo AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
      AND (p_nino_ids IS NULL OR c.nino_id = ANY (p_nino_ids))
      AND public.ninos_custodia_clave(r.persona_nombre) = public.ninos_custodia_clave(p_retirado_por)
  ) THEN
    RAISE EXCEPTION 'custodia_restringida' USING ERRCODE = '42501',
      HINT = 'Esta persona tiene una restricción de custodia: no puede retirar a este niño. Llama a coordinación.';
  END IF;

  -- Without a reason, the person must be on the list of every child released.
  IF v_motivo IS NULL AND EXISTS (
    SELECT 1 FROM public.ninos_checkins c
    WHERE c.codigo = p_codigo AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
      AND (p_nino_ids IS NULL OR c.nino_id = ANY (p_nino_ids))
      AND NOT EXISTS (SELECT 1 FROM public.ninos_personas_retiro(c.nino_id) p
                       WHERE public.ninos_clave_persona(p.nombre) = public.ninos_clave_persona(p_retirado_por))
  ) THEN
    RAISE EXCEPTION 'retiro_no_autorizado' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  UPDATE public.ninos_checkins c
     SET salida_at = now(), salida_por = v_actor, retirado_por_nombre = btrim(p_retirado_por),
         retiro_otra_persona = (v_motivo IS NOT NULL), retiro_motivo = v_motivo
   WHERE c.codigo = p_codigo AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
     AND (p_nino_ids IS NULL OR c.nino_id = ANY (p_nino_ids))
  RETURNING c.nino_id, c.salon_id, c.salida_at;
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_checkout(text, uuid, date, text, text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_checkout(text, uuid, date, text, text, uuid[]) TO authenticated;

-- ── 6. the pick list at the door ─────────────────────────────────────

-- Body of 20261108170000 with one check added after the room check.

CREATE OR REPLACE FUNCTION public.ninos_retiro_opciones(
  p_codigo text, p_turno_id uuid, p_fecha date, p_nino_ids uuid[] DEFAULT NULL
)
RETURNS TABLE (nombre text, telefono text, relacion text, tipo text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.ninos_puede_operar_algun_area() THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_nino_ids IS NOT NULL AND cardinality(p_nino_ids) = 0 THEN
    RAISE EXCEPTION 'sin_ninos' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.ninos_checkins c JOIN public.ninos_salones s ON s.id = c.salon_id
    WHERE c.codigo = btrim(p_codigo) AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
      AND (p_nino_ids IS NULL OR c.nino_id = ANY (p_nino_ids))
      AND NOT public.ninos_puede_operar(s.equipo_id)
  ) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.ninos_checkins c
    WHERE c.codigo = btrim(p_codigo) AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
      AND (p_nino_ids IS NULL OR c.nino_id = ANY (p_nino_ids))
      AND public.ninos_custodia_restringe(c.nino_id, public.ninos_usuario_actual())
  ) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
  END IF;
  IF p_nino_ids IS NOT NULL AND (
    (SELECT count(DISTINCT c.nino_id) FROM public.ninos_checkins c
      WHERE c.codigo = btrim(p_codigo) AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
        AND c.nino_id = ANY (p_nino_ids))
    <> (SELECT count(DISTINCT x) FROM unnest(p_nino_ids) x) OR array_position(p_nino_ids, NULL) IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'nino_no_esta_adentro' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  WITH adentro AS (
    SELECT c.nino_id FROM public.ninos_checkins c
     WHERE c.codigo = btrim(p_codigo) AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
       AND (p_nino_ids IS NULL OR c.nino_id = ANY (p_nino_ids))
  ), personas AS (
    SELECT a.nino_id, p.*, public.ninos_clave_persona(p.nombre) AS clave
      FROM adentro a CROSS JOIN LATERAL public.ninos_personas_retiro(a.nino_id) p
  )
  SELECT min(p.nombre), min(p.telefono), min(p.relacion),
         -- A parent of one child who is listed as authorized for another stays a parent.
         CASE WHEN bool_or(p.tipo = 'representante') THEN 'representante' ELSE 'autorizado' END
    FROM personas p
   WHERE p.clave <> ''
     -- T2e (S9.2): nobody with an active custody restriction for a marked child.
     AND NOT EXISTS (SELECT 1 FROM adentro a2
                       JOIN public.ninos_custodia_restricciones r ON r.nino_id = a2.nino_id AND r.activa
                      WHERE public.ninos_custodia_clave(r.persona_nombre) = public.ninos_custodia_clave(p.nombre))
   GROUP BY p.clave
  HAVING count(DISTINCT p.nino_id) = (SELECT count(DISTINCT a.nino_id) FROM adentro a)
   ORDER BY bool_or(p.tipo = 'representante') DESC, min(p.nombre);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_retiro_opciones(text, uuid, date, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_retiro_opciones(text, uuid, date, uuid[]) TO authenticated;

-- ── 7. check-out lookup by code ──────────────────────────────────────

-- Body of 20261008144000 with one condition added.

CREATE OR REPLACE FUNCTION public.ninos_buscar_codigo(p_codigo text, p_turno_id uuid, p_fecha date)
RETURNS TABLE (checkin_id uuid, nino_id uuid, nombre text, apellido text, salon_id uuid, salon text,
               entrada_at timestamptz, salida_at timestamptz, retirado_por_nombre text, autorizados jsonb)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.ninos_puede_operar_algun_area() THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT c.id, c.nino_id, u.nombre, u.apellido, s.id, s.nombre, c.entrada_at, c.salida_at, c.retirado_por_nombre,
         coalesce((SELECT jsonb_agg(jsonb_build_object('nombre', a.nombre, 'telefono', a.telefono,
                                                       'relacion', a.relacion) ORDER BY a.created_at)
                     FROM public.ninos_autorizados_retiro a
                    WHERE a.nino_id = c.nino_id AND a.activo), '[]'::jsonb)
  FROM public.ninos_checkins c
  JOIN public.ninos_salones s ON s.id = c.salon_id
  JOIN public.usuarios u ON u.id = c.nino_id
  WHERE c.codigo = btrim(p_codigo) AND c.turno_id = p_turno_id AND c.fecha = p_fecha
    AND public.ninos_puede_operar(s.equipo_id)
    AND NOT public.ninos_custodia_restringe(c.nino_id, public.ninos_usuario_actual())
  ORDER BY c.salida_at IS NOT NULL, c.entrada_at DESC, u.apellido, u.nombre;
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_buscar_codigo(text, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_buscar_codigo(text, uuid, date) TO authenticated;

-- ── 8. «Últimos retiros» ─────────────────────────────────────────────

-- Body of 20261108120000 with one condition added to the list (not the counts).

CREATE OR REPLACE FUNCTION public.ninos_retiros_recientes(p_turno_id uuid, p_fecha date, p_limite integer DEFAULT 8)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_limite integer := greatest(1, least(coalesce(p_limite, 8), 50));
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.ninos_puede_operar_algun_area() THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH visitas AS (
      SELECT c.nino_id, c.salida_at, c.retirado_por_nombre, c.retiro_otra_persona, s.nombre AS salon
        FROM public.ninos_checkins c
        JOIN public.ninos_salones s ON s.id = c.salon_id
       WHERE c.turno_id = p_turno_id AND c.fecha = p_fecha
         AND public.ninos_puede_operar(s.equipo_id)
    ), ultimos AS (
      SELECT v.*, u.nombre, u.apellido
        FROM visitas v JOIN public.usuarios u ON u.id = v.nino_id
       WHERE v.salida_at IS NOT NULL
         AND NOT public.ninos_custodia_restringe(v.nino_id, public.ninos_usuario_actual())
       ORDER BY v.salida_at DESC, u.apellido, u.nombre
       LIMIT v_limite
    )
    SELECT jsonb_build_object(
      'adentro', (SELECT count(*) FROM visitas v WHERE v.salida_at IS NULL),
      'salieron', (SELECT count(*) FROM visitas v WHERE v.salida_at IS NOT NULL),
      'retiros', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'nino_id', l.nino_id, 'nombre', l.nombre, 'apellido', l.apellido, 'salon', l.salon,
                 'salida_at', l.salida_at, 'retirado_por_nombre', l.retirado_por_nombre,
                 'otra_persona', l.retiro_otra_persona)
               ORDER BY l.salida_at DESC, l.apellido, l.nombre)
          FROM ultimos l), '[]'::jsonb))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_retiros_recientes(uuid, date, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_retiros_recientes(uuid, date, integer) TO authenticated;

-- ── 9. desk family search ────────────────────────────────────────────

-- Body of 20261013100000 with the child left out of the match and of «hijos».

CREATE OR REPLACE FUNCTION public.ninos_buscar_familias(p_q text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_q      text := btrim(coalesce(p_q, ''));
  v_digits text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
  v_tel    text;
  v_ced    text;
  v_like   text;
  v_campus uuid[];
  v_yo     uuid := public.ninos_usuario_actual();
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.ninos_puede_operar_algun_area() THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF length(v_q) < 2 THEN
    RETURN '[]'::jsonb;
  END IF;
  v_campus := public.ninos_campus_operables();
  v_tel := CASE WHEN length(v_digits) >= 7 THEN public.normalizar_telefono_ve(v_q) END;
  v_ced := CASE WHEN length(v_digits) >= 5 THEN public.normalizar_cedula_ve(v_q) END;
  v_like := '%' || lower(translate(v_q, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) || '%';

  RETURN (
    WITH padres_de_hijos AS (
      SELECT r.usuario2_id AS padre, r.usuario1_id AS hijo FROM public.relaciones_usuarios r
       WHERE r.tipo_relacion IN ('padre', 'tutor')
      UNION
      SELECT r.usuario1_id, r.usuario2_id FROM public.relaciones_usuarios r
       WHERE r.tipo_relacion = 'hijo'
    ), coincidencias AS (
      SELECT DISTINCT ph.padre
      FROM padres_de_hijos ph
      JOIN public.usuarios pa ON pa.id = ph.padre
      JOIN public.usuarios hi ON hi.id = ph.hijo
      LEFT JOIN public.ninos_fichas f ON f.usuario_id = hi.id
      WHERE (f.usuario_id IS NOT NULL OR public.ninos_en_rango_edad(hi.fecha_nacimiento::date))
        AND ((v_tel IS NOT NULL AND regexp_replace(pa.telefono, '\D', '', 'g') = regexp_replace(v_tel, '\D', '', 'g'))
         OR (v_ced IS NOT NULL AND pa.cedula = v_ced)
         OR (v_ced IS NOT NULL AND hi.cedula = v_ced)
         OR lower(translate(pa.nombre || ' ' || pa.apellido, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) LIKE v_like
         OR lower(translate(hi.nombre || ' ' || hi.apellido, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) LIKE v_like)
        -- Only families of the caller's campuses (the parent or a child).
        AND public.ninos_en_alcance(ph.padre, v_campus)
        AND NOT public.ninos_custodia_restringe(ph.hijo, v_yo)
      LIMIT 20
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', u.id, 'nombre', u.nombre, 'apellido', u.apellido, 'telefono', u.telefono,
             'cedula', u.cedula,
             'hijos', (SELECT coalesce(jsonb_agg(e.h ORDER BY e.o), '[]'::jsonb)
                         FROM jsonb_array_elements(public.ninos_familia_hijos(u.id)) WITH ORDINALITY e(h, o)
                        WHERE NOT public.ninos_custodia_restringe((e.h ->> 'id')::uuid, v_yo)),
             'padres', public.ninos_familia_padres(u.id), 'sin_hijos', false)
             ORDER BY u.apellido, u.nombre), '[]'::jsonb)
    FROM coincidencias c JOIN public.usuarios u ON u.id = c.padre
  ) || (
    -- An adult with no Niños children: EXACT cédula or phone only, so the
    -- search never becomes a people directory. Contact data is masked and
    -- nothing else (email, address, birth date) is returned.
    WITH adultos AS (
      SELECT u.id, u.nombre, u.apellido,
             CASE WHEN u.telefono IS NOT NULL THEN '•••' || right(regexp_replace(u.telefono, '\D', '', 'g'), 4) END AS tel,
             CASE WHEN u.cedula IS NOT NULL THEN '•••' || right(regexp_replace(u.cedula, '\D', '', 'g'), 4) END AS ced
        FROM public.usuarios u
       WHERE ((v_ced IS NOT NULL AND u.cedula = v_ced)
          OR (v_tel IS NOT NULL AND regexp_replace(u.telefono, '\D', '', 'g') = regexp_replace(v_tel, '\D', '', 'g')))
         -- Not a Niños child themselves.
         AND NOT EXISTS (SELECT 1 FROM public.ninos_fichas f WHERE f.usuario_id = u.id)
         AND NOT public.ninos_en_rango_edad(u.fecha_nacimiento::date)
         AND public.ninos_familia_hijos(u.id) = '[]'::jsonb
         AND public.ninos_en_alcance(u.id, v_campus)
       LIMIT 5
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', a.id, 'nombre', a.nombre, 'apellido', a.apellido, 'telefono', a.tel, 'cedula', a.ced,
             'hijos', '[]'::jsonb,
             'padres', jsonb_build_array(jsonb_build_object('id', a.id, 'nombre', a.nombre,
                                                            'apellido', a.apellido, 'telefono', a.tel)),
             'sin_hijos', true)
             ORDER BY a.apellido, a.nombre), '[]'::jsonb)
    FROM adultos a
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_buscar_familias(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_buscar_familias(text) TO authenticated;

-- ── 10. the desk's «Llegando» ────────────────────────────────────────

-- Body of 20261026120000 with one condition added to the pre-checks.

CREATE OR REPLACE FUNCTION public.ninos_prechecks_pendientes(p_turno_id uuid, p_fecha date)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  WITH turno AS (
    SELECT t.id, t.campus_id FROM public.dream_team_turnos t
     WHERE t.id = p_turno_id AND p_fecha = public.ninos_hoy()
       AND public.ninos_precheck_en_ventana(t.id)
       AND EXISTS (SELECT 1 FROM public.ninos_salones s
                    WHERE s.campus_id = t.campus_id AND s.activo AND public.ninos_puede_operar(s.equipo_id))
  ), pendientes AS (
    SELECT p.solicitado_por, p.nino_id, p.created_at
      FROM public.ninos_prechecks p JOIN turno ON turno.id = p.turno_id
     WHERE p.fecha = p_fecha AND p.estado = 'pendiente'
       AND NOT EXISTS (SELECT 1 FROM public.ninos_checkins c
                        WHERE c.nino_id = p.nino_id AND c.turno_id = p.turno_id AND c.fecha = p.fecha)
       AND NOT public.ninos_custodia_restringe(p.nino_id, public.ninos_usuario_actual())
  ), familias AS (
    SELECT min(pe.created_at) AS avisado_at,
           jsonb_build_object(
             'padre', jsonb_build_object('id', u.id, 'nombre', u.nombre, 'apellido', u.apellido),
             'avisado_at', min(pe.created_at),
             'hijos', (SELECT coalesce(jsonb_agg(e.h), '[]'::jsonb)
                         FROM jsonb_array_elements(public.ninos_familia_hijos(u.id)) e(h)
                        WHERE (e.h ->> 'id')::uuid = ANY (array_agg(pe.nino_id)))) AS familia
      FROM pendientes pe
      JOIN public.usuarios u ON u.id = pe.solicitado_por
     GROUP BY u.id, u.nombre, u.apellido
  ), preregistros AS (
    -- Families without a ficha yet: the review at the table registers them.
    SELECT a.created_at AS avisado_at,
           jsonb_build_object(
             'tipo', 'preregistro',
             'preregistro_id', r.id,
             'padre', jsonb_build_object('nombre', coalesce(r.payload -> 'padre' ->> 'nombre', ''),
                                         'apellido', coalesce(r.payload -> 'padre' ->> 'apellido', '')),
             'avisado_at', a.created_at,
             'hijos', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                                 'nombre', coalesce(h ->> 'nombre', ''), 'apellido', coalesce(h ->> 'apellido', ''),
                                 'alergias', h ->> 'alergias', 'necesidades_especiales', h ->> 'necesidades_especiales')
                               ORDER BY o), '[]'::jsonb)
                         FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.payload -> 'hijos') = 'array'
                                                        THEN r.payload -> 'hijos' ELSE '[]'::jsonb END)
                              WITH ORDINALITY e(h, o)
                        WHERE jsonb_typeof(h) = 'object')) AS familia
      FROM public.ninos_preregistro_avisos a
      JOIN turno ON turno.id = a.turno_id
      JOIN public.ninos_preregistros r ON r.id = a.preregistro_id AND r.campus_id = turno.campus_id
     WHERE a.fecha = p_fecha AND r.estado = 'pendiente'
  )
  SELECT coalesce(jsonb_agg(x.familia ORDER BY x.avisado_at), '[]'::jsonb)
    FROM (SELECT * FROM familias UNION ALL SELECT * FROM preregistros) x;
$$;
REVOKE ALL ON FUNCTION public.ninos_prechecks_pendientes(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_prechecks_pendientes(uuid, date) TO authenticated;

-- ── 11. the salón list ───────────────────────────────────────────────

-- Body of 20261008144000 with one condition added (same OUT columns).
CREATE OR REPLACE FUNCTION public.ninos_lista_salon(p_salon_id uuid, p_fecha date, p_turno_id uuid)
RETURNS TABLE (nino_id uuid, nombre text, apellido text, fecha_nacimiento date, grado integer, codigo text,
               entrada_at timestamptz, alergias text, necesidades_especiales text, habitos text,
               puede_comer boolean, cambio_panal boolean, autoriza_imagen boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.ninos_salones s
                 WHERE s.id = p_salon_id AND public.ninos_puede_ver_salon(s.equipo_id)) THEN
    RAISE EXCEPTION 'not allowed to read this room' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT c.nino_id, u.nombre, u.apellido, u.fecha_nacimiento::date, f.grado, c.codigo, c.entrada_at,
         f.alergias, f.necesidades_especiales, f.habitos, f.puede_comer, f.cambio_panal, f.autoriza_imagen
  FROM public.ninos_checkins c
  JOIN public.usuarios u ON u.id = c.nino_id
  LEFT JOIN public.ninos_fichas f ON f.usuario_id = c.nino_id
  WHERE c.salon_id = p_salon_id AND c.fecha = p_fecha AND c.turno_id = p_turno_id AND c.salida_at IS NULL
    AND NOT public.ninos_custodia_restringe(c.nino_id, public.ninos_usuario_actual())
  ORDER BY u.apellido, u.nombre;
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_lista_salon(uuid, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_lista_salon(uuid, date, uuid) TO authenticated;

-- ── 12. the salón's lists ────────────────────────────────────────────

-- Body of 20261108160000 with one condition added to each list.

CREATE OR REPLACE FUNCTION public.ninos_salon_estado(p_salon_id uuid, p_turno_id uuid, p_fecha date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_salon public.ninos_salones%ROWTYPE;
  v_operar boolean;
  v_llegar boolean;
  v_abierto boolean;
  v_esperados jsonb;
  v_retirados jsonb;
  v_movimientos jsonb;
  v_destinos jsonb := '[]'::jsonb;
  v_destinos_por_nino jsonb := '{}'::jsonb;
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  SELECT s.* INTO v_salon FROM public.ninos_salones s WHERE s.id = p_salon_id;
  IF NOT FOUND OR NOT public.ninos_puede_ver_salon(v_salon.equipo_id) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No tienes permiso para ver este salón.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dream_team_turnos t
                  WHERE t.id = p_turno_id AND t.campus_id = v_salon.campus_id) THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023',
      HINT = 'El horario no es de este campus.';
  END IF;
  IF p_fecha IS NULL THEN
    RAISE EXCEPTION 'fecha_invalida' USING ERRCODE = '22023',
      HINT = 'Indica la fecha del servicio.';
  END IF;

  v_operar := public.ninos_puede_operar(v_salon.equipo_id);
  -- L32: whoever sees the salón may check in from it.
  v_llegar := true;
  -- Pre-checks are for today inside the window, as the desk's «Llegando».
  v_abierto := p_fecha = public.ninos_hoy() AND public.ninos_precheck_en_ventana(p_turno_id);

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'nino_id', p.nino_id, 'nombre', u.nombre, 'apellido', u.apellido,
           'fecha_nacimiento', u.fecha_nacimiento::date, 'grado', f.grado,
           'avisado_at', p.updated_at,
           'avisado_por', jsonb_build_object('nombre', pa.nombre, 'apellido', pa.apellido),
           'alergias', f.alergias, 'necesidades_especiales', f.necesidades_especiales, 'habitos', f.habitos,
           'puede_comer', f.puede_comer, 'cambio_panal', f.cambio_panal, 'autoriza_imagen', f.autoriza_imagen)
           ORDER BY u.apellido, u.nombre, p.nino_id), '[]'::jsonb)
    INTO v_esperados
    FROM public.ninos_prechecks p
    JOIN public.usuarios u ON u.id = p.nino_id
    JOIN public.ninos_fichas f ON f.usuario_id = p.nino_id
    JOIN public.usuarios pa ON pa.id = p.solicitado_por
   WHERE v_abierto
     AND p.turno_id = p_turno_id AND p.fecha = p_fecha AND p.estado = 'pendiente'
     AND NOT EXISTS (SELECT 1 FROM public.ninos_checkins c
                      WHERE c.nino_id = p.nino_id AND c.turno_id = p.turno_id AND c.fecha = p.fecha)
     AND public.ninos_salon_esperado(p.nino_id, v_salon.campus_id, p_fecha) = p_salon_id
     AND NOT public.ninos_custodia_restringe(p.nino_id, v_yo);

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'checkin_id', c.id, 'nino_id', c.nino_id, 'nombre', u.nombre, 'apellido', u.apellido,
           'fecha_nacimiento', u.fecha_nacimiento::date, 'grado', f.grado, 'codigo', c.codigo,
           'entrada_at', c.entrada_at, 'salida_at', c.salida_at, 'retirado_por_nombre', c.retirado_por_nombre)
           ORDER BY c.salida_at DESC, u.apellido, u.nombre), '[]'::jsonb)
    INTO v_retirados
    FROM public.ninos_checkins c
    JOIN public.usuarios u ON u.id = c.nino_id
    LEFT JOIN public.ninos_fichas f ON f.usuario_id = c.nino_id
   WHERE c.salon_id = p_salon_id AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NOT NULL
     AND NOT public.ninos_custodia_restringe(c.nino_id, v_yo);

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'nino_id', c.nino_id, 'nombre', u.nombre, 'apellido', u.apellido,
           'desde_id', m.salon_origen_id, 'desde', so.nombre, 'hacia_id', m.salon_destino_id, 'hacia', sd.nombre,
           'movido_at', m.movido_at, 'motivo', m.motivo)
           ORDER BY m.movido_at, m.id), '[]'::jsonb)
    INTO v_movimientos
    FROM public.ninos_checkin_movimientos m
    JOIN public.ninos_checkins c ON c.id = m.checkin_id
    JOIN public.usuarios u ON u.id = c.nino_id
    JOIN public.ninos_salones so ON so.id = m.salon_origen_id
    JOIN public.ninos_salones sd ON sd.id = m.salon_destino_id
   WHERE c.turno_id = p_turno_id AND c.fecha = p_fecha
     AND p_salon_id IN (m.salon_origen_id, m.salon_destino_id)
     AND NOT public.ninos_custodia_restringe(c.nino_id, v_yo);

  IF v_operar THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', s.id, 'nombre', s.nombre, 'capacidad', s.capacidad, 'abierto', s.abierto,
             'edad_min_meses', s.edad_min_meses, 'edad_max_meses', s.edad_max_meses,
             'grado_min', s.grado_min, 'grado_max', s.grado_max,
             'ocupados', (SELECT count(*) FROM public.ninos_checkins c
                           WHERE c.salon_id = s.id AND c.turno_id = p_turno_id AND c.fecha = p_fecha
                             AND c.salida_at IS NULL))
             ORDER BY s.orden, s.nombre), '[]'::jsonb)
      INTO v_destinos
      FROM public.ninos_salones s
     WHERE s.campus_id = v_salon.campus_id AND s.activo AND s.id <> p_salon_id
       AND public.ninos_puede_operar(s.equipo_id);

    -- S9.5: per child inside, the destinos that correspond to their age or grade.
    SELECT coalesce(jsonb_object_agg(c.nino_id, (
             SELECT coalesce(jsonb_agg(s.id ORDER BY s.orden, s.nombre), '[]'::jsonb)
               FROM public.ninos_salones s
              WHERE s.campus_id = v_salon.campus_id AND s.activo AND s.id <> p_salon_id
                AND public.ninos_puede_operar(s.equipo_id)
                AND public.ninos_salon_corresponde(c.nino_id, s.id, p_fecha))), '{}'::jsonb)
      INTO v_destinos_por_nino
      FROM public.ninos_checkins c
     WHERE c.salon_id = p_salon_id AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
       AND NOT public.ninos_custodia_restringe(c.nino_id, v_yo);
  END IF;

  RETURN jsonb_build_object(
    'salon_id', v_salon.id, 'puede_operar', v_operar, 'puede_llegar', v_llegar,
    'esperados', v_esperados, 'retirados', v_retirados, 'movimientos', v_movimientos, 'destinos', v_destinos,
    'destinos_por_nino', v_destinos_por_nino);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_salon_estado(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_salon_estado(uuid, uuid, date) TO authenticated;

-- ── 12b. move to another salón ───────────────────────────────────────

-- Body of 20261108160000 with one check added after the first authority check.

CREATE OR REPLACE FUNCTION public.ninos_mover_salon(
  p_nino_id uuid,
  p_turno_id uuid,
  p_fecha date,
  p_salon_destino_id uuid,
  p_motivo text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_actor uuid := public.ninos_usuario_actual();
  v_checkin public.ninos_checkins%ROWTYPE;
  v_origen public.ninos_salones%ROWTYPE;
  v_destino public.ninos_salones%ROWTYPE;
  v_motivo text := nullif(btrim(p_motivo), '');
  v_ocupacion integer;
BEGIN
  IF v_actor IS NULL OR NOT public.ninos_puede_operar_algun_area() THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No tienes permiso para mover niños de este salón.';
  END IF;
  IF public.ninos_custodia_restringe(p_nino_id, v_actor) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
  END IF;
  IF char_length(v_motivo) > 300 THEN
    RAISE EXCEPTION 'motivo_largo' USING ERRCODE = '22023',
      HINT = 'El motivo es muy largo (máximo 300 caracteres).';
  END IF;

  SELECT c.* INTO v_checkin FROM public.ninos_checkins c
   WHERE c.nino_id = p_nino_id AND c.turno_id = p_turno_id AND c.fecha = p_fecha
   FOR UPDATE;
  IF NOT FOUND OR v_checkin.salida_at IS NOT NULL THEN
    RAISE EXCEPTION 'nino_no_adentro' USING ERRCODE = '22023',
      HINT = 'El niño no está adentro en este servicio: ya salió o no ingresó.';
  END IF;
  SELECT s.* INTO v_origen FROM public.ninos_salones s WHERE s.id = v_checkin.salon_id;
  IF NOT public.ninos_puede_operar(v_origen.equipo_id) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No tienes permiso para mover niños de este salón.';
  END IF;

  SELECT s.* INTO v_destino FROM public.ninos_salones s WHERE s.id = p_salon_destino_id AND s.activo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'salon_invalido' USING ERRCODE = '22023',
      HINT = 'El salón de destino no existe o está desactivado.';
  END IF;
  IF v_destino.campus_id <> v_checkin.campus_id THEN
    RAISE EXCEPTION 'salon_otro_campus' USING ERRCODE = '22023',
      HINT = 'El salón de destino es de otro campus.';
  END IF;
  IF v_destino.id = v_origen.id THEN
    RAISE EXCEPTION 'mismo_salon' USING ERRCODE = '22023',
      HINT = 'El niño ya está en ese salón.';
  END IF;
  IF NOT public.ninos_puede_operar(v_destino.equipo_id) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No tienes permiso para pasar niños a ese salón.';
  END IF;
  IF NOT public.ninos_salon_corresponde(v_checkin.nino_id, v_destino.id, p_fecha) THEN
    RAISE EXCEPTION 'salon_no_corresponde' USING ERRCODE = '22023',
      HINT = 'Ese salón no corresponde a la edad o el grado del niño.';
  END IF;

  UPDATE public.ninos_checkins c SET salon_id = v_destino.id WHERE c.id = v_checkin.id;
  INSERT INTO public.ninos_checkin_movimientos (checkin_id, salon_origen_id, salon_destino_id, movido_por, motivo)
  VALUES (v_checkin.id, v_origen.id, v_destino.id, v_actor, v_motivo);

  SELECT count(*)::int INTO v_ocupacion FROM public.ninos_checkins c
   WHERE c.salon_id = v_destino.id AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL;

  RETURN jsonb_build_object(
    'checkin_id', v_checkin.id, 'nino_id', v_checkin.nino_id, 'codigo', v_checkin.codigo,
    'salon_origen_id', v_origen.id, 'salon_destino_id', v_destino.id, 'salon_destino', v_destino.nombre,
    'ocupacion', v_ocupacion, 'capacidad', v_destino.capacidad);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_mover_salon(uuid, uuid, date, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_mover_salon(uuid, uuid, date, uuid, text) TO authenticated;

-- ── 13. «Llegó» from the salón ───────────────────────────────────────

-- Body of 20261108140000 with one check added after the authority check.

CREATE OR REPLACE FUNCTION public.ninos_checkin_desde_salon(
  p_nino_id uuid,
  p_salon_id uuid,
  p_turno_id uuid,
  p_fecha date
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_actor uuid := public.ninos_usuario_actual();
  v_salon public.ninos_salones%ROWTYPE;
  v_visita uuid := gen_random_uuid();
  v_codigo text;
  v_intentos integer := 0;
  v_id uuid;
BEGIN
  SELECT s.* INTO v_salon FROM public.ninos_salones s WHERE s.id = p_salon_id;
  IF v_actor IS NULL OR NOT FOUND
     OR NOT public.ninos_puede_ver_salon(v_salon.equipo_id) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo la coordinación, los líderes y los anfitriones de este salón pueden registrar aquí su llegada.';
  END IF;
  IF public.ninos_custodia_restringe(p_nino_id, v_actor) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
  END IF;
  IF NOT v_salon.activo THEN
    RAISE EXCEPTION 'salon_invalido' USING ERRCODE = '22023',
      HINT = 'El salón está desactivado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dream_team_turnos t
                  WHERE t.id = p_turno_id AND t.activo AND t.campus_id = v_salon.campus_id) THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023',
      HINT = 'El horario no es de este campus o está inactivo.';
  END IF;
  IF p_fecha IS DISTINCT FROM public.ninos_hoy() OR NOT public.ninos_precheck_en_ventana(p_turno_id) THEN
    RAISE EXCEPTION 'fuera_de_horario' USING ERRCODE = '22023',
      HINT = 'El check-in de este horario no está abierto ahora.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.ninos_checkins c
              WHERE c.nino_id = p_nino_id AND c.turno_id = p_turno_id AND c.fecha = p_fecha) THEN
    RAISE EXCEPTION 'ya_ingresado' USING ERRCODE = '23505',
      HINT = 'El niño ya ingresó en este servicio.';
  END IF;
  PERFORM 1 FROM public.ninos_prechecks p
   WHERE p.nino_id = p_nino_id AND p.turno_id = p_turno_id AND p.fecha = p_fecha AND p.estado = 'pendiente'
   FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.ninos_fichas f WHERE f.usuario_id = p_nino_id) THEN
    RAISE EXCEPTION 'sin_precheck' USING ERRCODE = '22023',
      HINT = 'Este niño no avisó que venía a este servicio. Regístralo en la mesa.';
  END IF;
  IF public.ninos_salon_esperado(p_nino_id, v_salon.campus_id, p_fecha) IS DISTINCT FROM p_salon_id THEN
    RAISE EXCEPTION 'otro_salon' USING ERRCODE = '22023',
      HINT = 'Este niño está esperado en otro salón.';
  END IF;

  -- The code as ninos_checkin issues it: same lock, so desk and salón never share an open code.
  PERFORM pg_advisory_xact_lock(hashtextextended('ninos_checkin:' || v_salon.campus_id || ':' || p_fecha || ':' || p_turno_id, 0));
  LOOP
    v_codigo := lpad((floor(random() * 9000) + 1000)::int::text, 4, '0');
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.ninos_checkins c
      WHERE c.campus_id = v_salon.campus_id AND c.fecha = p_fecha AND c.turno_id = p_turno_id
        AND c.codigo = v_codigo AND c.salida_at IS NULL);
    v_intentos := v_intentos + 1;
    IF v_intentos > 200 THEN
      RAISE EXCEPTION 'sin_codigo' USING ERRCODE = '53000',
        HINT = 'No quedan códigos libres en este horario. Avisa a la mesa.';
    END IF;
  END LOOP;

  BEGIN
    INSERT INTO public.ninos_checkins (nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_por,
                                       entrada_desde_salon)
    VALUES (p_nino_id, p_salon_id, p_turno_id, v_salon.campus_id, p_fecha, v_visita, v_codigo, v_actor, true)
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'ya_ingresado' USING ERRCODE = '23505',
      HINT = 'El niño ya ingresó en este servicio.';
  END;

  RETURN jsonb_build_object(
    'checkin_id', v_id, 'nino_id', p_nino_id, 'salon_id', p_salon_id, 'codigo', v_codigo, 'visita_id', v_visita);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_checkin_desde_salon(uuid, uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_checkin_desde_salon(uuid, uuid, uuid, date) TO authenticated;

-- ── 14. «En vivo» ────────────────────────────────────────────────────

-- Body of 20261203160000: visitas marks the children hidden from the caller
-- (oculto); the named lists leave them out, the counts keep them.

CREATE OR REPLACE FUNCTION public.ninos_en_vivo(p_campus_id uuid, p_turno_id uuid, p_fecha date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_ventana boolean;
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF public.ninos_usuario_actual() IS NULL OR NOT public.ninos_puede_configurar_algun_area_campus(p_campus_id) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo coordinación o dirección de Niños de este campus ve el check-in en vivo.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dream_team_turnos t WHERE t.id = p_turno_id AND t.campus_id = p_campus_id) THEN
    RAISE EXCEPTION 'turno_invalido' USING ERRCODE = '22023',
      HINT = 'El horario no es de este campus.';
  END IF;
  IF p_fecha IS NULL THEN
    RAISE EXCEPTION 'fecha_invalida' USING ERRCODE = '22023',
      HINT = 'Indica la fecha del servicio.';
  END IF;

  -- Pre-checks count only today inside the window, as the salón's «Esperados».
  v_ventana := p_fecha = public.ninos_hoy() AND public.ninos_precheck_en_ventana(p_turno_id);

  RETURN (
    WITH visitas AS (
      SELECT c.id, c.nino_id, c.salon_id, c.entrada_at, c.salida_at, c.forzado_por, s.nombre AS salon,
             u.nombre, u.apellido, public.ninos_custodia_restringe(c.nino_id, v_yo) AS oculto
        FROM public.ninos_checkins c
        JOIN public.ninos_salones s ON s.id = c.salon_id
        JOIN public.usuarios u ON u.id = c.nino_id
       WHERE c.campus_id = p_campus_id AND c.turno_id = p_turno_id AND c.fecha = p_fecha
    ), esperados AS (
      SELECT public.ninos_salon_esperado(p.nino_id, p_campus_id, p_fecha) AS salon_id
        FROM public.ninos_prechecks p
       WHERE v_ventana AND p.turno_id = p_turno_id AND p.fecha = p_fecha AND p.estado = 'pendiente'
         AND NOT EXISTS (SELECT 1 FROM public.ninos_checkins c
                          WHERE c.nino_id = p.nino_id AND c.turno_id = p.turno_id AND c.fecha = p.fecha)
    ), voluntarios AS (
      SELECT CASE WHEN d.servicio_id IS NOT NULL THEN d.salon_id ELSE h.salon_id END AS salon_id
        FROM public.ninos_voluntarios_del_turno(p_turno_id, p_fecha) r
        LEFT JOIN public.ninos_voluntario_salon h ON h.servicio_id = r.servicio_id
        LEFT JOIN public.ninos_voluntario_salon_dia d
          ON d.servicio_id = r.servicio_id AND d.turno_id = p_turno_id AND d.fecha = p_fecha
        JOIN public.dream_team_asistencias a
          ON a.servicio_id = r.servicio_id AND a.turno_id = p_turno_id AND a.fecha = p_fecha AND a.estado = 'presente'
    )
    SELECT jsonb_build_object(
      'salones', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'id', s.id, 'nombre', s.nombre, 'area', s.area, 'capacidad', s.capacidad,
                 'cupo_visitantes', s.cupo_visitantes, 'abierto', s.abierto,
                 'ninos_por_voluntario', s.ninos_por_voluntario, 'min_voluntarios', s.min_voluntarios,
                 'adentro', (SELECT count(*) FROM visitas v WHERE v.salon_id = s.id AND v.salida_at IS NULL),
                 'esperados', (SELECT count(*) FROM esperados e WHERE e.salon_id = s.id),
                 'voluntarios_llegaron', (SELECT count(*) FROM voluntarios o WHERE o.salon_id = s.id))
               ORDER BY s.orden, s.nombre)
          FROM public.ninos_salones s
         WHERE s.campus_id = p_campus_id AND s.activo), '[]'::jsonb),
      'totales', jsonb_build_object(
        'adentro', (SELECT count(*) FROM visitas v WHERE v.salida_at IS NULL),
        'salieron', (SELECT count(*) FROM visitas v WHERE v.salida_at IS NOT NULL),
        'esperados', (SELECT count(*) FROM esperados)),
      'llegadas', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', l.nino_id, 'nombre', l.nombre, 'apellido', l.apellido,
                                            'salon', l.salon, 'hora', l.entrada_at) ORDER BY l.entrada_at DESC, l.id)
          FROM (SELECT * FROM visitas v WHERE NOT v.oculto ORDER BY v.entrada_at DESC, v.id LIMIT 8) l), '[]'::jsonb),
      'retiros', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', l.nino_id, 'nombre', l.nombre, 'apellido', l.apellido,
                                            'salon', l.salon, 'hora', l.salida_at) ORDER BY l.salida_at DESC, l.id)
          FROM (SELECT * FROM visitas v WHERE v.salida_at IS NOT NULL AND NOT v.oculto ORDER BY v.salida_at DESC, v.id LIMIT 8) l), '[]'::jsonb),
      'forzados', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', v.nino_id, 'nombre', v.nombre, 'apellido', v.apellido,
                                            'salon', v.salon, 'hora', v.entrada_at,
                                            'forzado_por', btrim(concat_ws(' ', f.nombre, f.apellido)))
                         ORDER BY v.entrada_at DESC, v.id)
          FROM visitas v JOIN public.usuarios f ON f.id = v.forzado_por
         WHERE NOT v.oculto), '[]'::jsonb),
      'movimientos', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', v.nino_id, 'nombre', v.nombre, 'apellido', v.apellido,
                                            'desde', so.nombre, 'hacia', sd.nombre, 'hora', m.movido_at)
                         ORDER BY m.movido_at DESC, m.id)
          FROM public.ninos_checkin_movimientos m
          JOIN visitas v ON v.id = m.checkin_id
          JOIN public.ninos_salones so ON so.id = m.salon_origen_id
          JOIN public.ninos_salones sd ON sd.id = m.salon_destino_id
         WHERE NOT v.oculto), '[]'::jsonb),
      'custodia', coalesce((
        SELECT jsonb_agg(jsonb_build_object('nino_id', v.nino_id, 'nombre', v.nombre, 'apellido', v.apellido,
                                            'salon', v.salon) ORDER BY v.apellido, v.nombre, v.nino_id)
          FROM visitas v
         WHERE v.salida_at IS NULL AND NOT v.oculto
           AND EXISTS (SELECT 1 FROM public.ninos_custodia_restricciones r WHERE r.nino_id = v.nino_id AND r.activa)),
        '[]'::jsonb))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_en_vivo(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_en_vivo(uuid, uuid, date) TO authenticated;

-- ── 15. «Voy en camino» ──────────────────────────────────────────────

-- Body of 20261012160000: a child one is restricted from is not theirs here.

CREATE OR REPLACE FUNCTION public.ninos_precheck_avisar(p_turno_id uuid, p_nino_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo     uuid := public.ninos_usuario_actual();
  v_hoy    date := public.ninos_hoy();
  v_ninos  uuid[];
  v_nino   uuid;
  v_estado text;
  v_nuevos integer := 0;
BEGIN
  -- An account whose birth date says under 18 has no Mis hijos (G8).
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  SELECT array_agg(DISTINCT x) INTO v_ninos FROM unnest(p_nino_ids) AS t(x) WHERE x IS NOT NULL;
  IF p_turno_id IS NULL OR v_ninos IS NULL THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END IF;
  IF cardinality(v_ninos) > 10 THEN
    RAISE EXCEPTION 'limite_hijos' USING ERRCODE = '22023';
  END IF;
  FOREACH v_nino IN ARRAY v_ninos LOOP
    IF NOT public.ninos_es_mi_hijo(v_nino) OR public.ninos_custodia_restringe(v_nino, v_yo) THEN
      RAISE EXCEPTION 'nino_no_encontrado' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.ninos_fichas f WHERE f.usuario_id = v_nino) THEN
      RAISE EXCEPTION 'sin_ficha' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF NOT public.ninos_precheck_en_ventana(p_turno_id)
     OR NOT EXISTS (SELECT 1 FROM public.dream_team_turnos t JOIN public.ninos_salones s ON s.campus_id = t.campus_id
                     WHERE t.id = p_turno_id AND s.activo) THEN
    RAISE EXCEPTION 'fuera_de_horario' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.ninos_checkins c
              WHERE c.nino_id = ANY (v_ninos) AND c.turno_id = p_turno_id AND c.fecha = v_hoy) THEN
    RAISE EXCEPTION 'ya_ingresado' USING ERRCODE = '22023';
  END IF;

  -- One notice per parent at a time, so the daily cap cannot be raced.
  PERFORM pg_advisory_xact_lock(hashtextextended('ninos_precheck_avisar:' || v_yo::text, 0));

  FOREACH v_nino IN ARRAY v_ninos LOOP
    SELECT p.estado INTO v_estado FROM public.ninos_prechecks p
     WHERE p.nino_id = v_nino AND p.turno_id = p_turno_id AND p.fecha = v_hoy FOR UPDATE;
    IF v_estado = 'ingresado' THEN
      RAISE EXCEPTION 'ya_ingresado' USING ERRCODE = '22023';
    ELSIF v_estado = 'pendiente' THEN
      CONTINUE;  -- already on its way: idempotent
    ELSIF v_estado IS NOT NULL THEN
      UPDATE public.ninos_prechecks
         SET estado = 'pendiente', solicitado_por = v_yo, avisos = avisos + 1, updated_at = now()
       WHERE nino_id = v_nino AND turno_id = p_turno_id AND fecha = v_hoy;
    ELSE
      INSERT INTO public.ninos_prechecks (nino_id, turno_id, fecha, solicitado_por)
      VALUES (v_nino, p_turno_id, v_hoy, v_yo);
    END IF;
    v_nuevos := v_nuevos + 1;
  END LOOP;

  IF (SELECT coalesce(sum(p.avisos), 0) FROM public.ninos_prechecks p
       WHERE p.solicitado_por = v_yo AND p.fecha = v_hoy) > 30 THEN
    RAISE EXCEPTION 'limite_diario' USING ERRCODE = '22023';
  END IF;

  RETURN jsonb_build_object('turno_id', p_turno_id, 'fecha', v_hoy, 'avisados', to_jsonb(v_ninos),
                            'nuevos', v_nuevos);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_precheck_avisar(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_precheck_avisar(uuid, uuid[]) TO authenticated;

-- ── 16. cancel ───────────────────────────────────────────────────────

-- Body of 20261012160000 with one condition added.

CREATE OR REPLACE FUNCTION public.ninos_precheck_cancelar(p_turno_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_n  integer;
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  UPDATE public.ninos_prechecks p
     SET estado = 'cancelado', updated_at = now()
   WHERE p.turno_id = p_turno_id AND p.fecha = public.ninos_hoy() AND p.estado = 'pendiente'
     AND public.ninos_es_mi_hijo(p.nino_id)
     AND NOT public.ninos_custodia_restringe(p.nino_id, v_yo);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('cancelados', v_n);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_precheck_cancelar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_precheck_cancelar(uuid) TO authenticated;

-- ── 17. the parent's pre-checks ─────────────────────────────────────

-- Body of 20261012160000 with the child left out of the parent's children.

CREATE OR REPLACE FUNCTION public.ninos_mis_prechecks()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo     uuid := public.ninos_usuario_actual();
  v_hijos  uuid[];
  v_campus uuid[];
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RETURN jsonb_build_object('servicios', '[]'::jsonb, 'avisos', '[]'::jsonb);
  END IF;
  SELECT coalesce(array_agg((e.h ->> 'id')::uuid), '{}') INTO v_hijos
    FROM jsonb_array_elements(public.ninos_familia_hijos(v_yo)) e(h)
   WHERE NOT public.ninos_custodia_restringe((e.h ->> 'id')::uuid, v_yo);
  SELECT coalesce(array_agg(DISTINCT uc.campus_id), '{}') INTO v_campus
    FROM public.usuario_campus uc
   WHERE (uc.usuario_id = v_yo OR uc.usuario_id = ANY (v_hijos))
     AND EXISTS (SELECT 1 FROM public.ninos_salones s WHERE s.campus_id = uc.campus_id AND s.activo);

  RETURN jsonb_build_object(
    'servicios', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('turno_id', t.id, 'nombre', t.nombre, 'hora', t.hora,
                                                   'campus_id', t.campus_id, 'campus', c.nombre)
                                ORDER BY c.nombre, t.orden, t.hora), '[]'::jsonb)
        FROM public.dream_team_turnos t
        JOIN public.campus c ON c.id = t.campus_id
       WHERE public.ninos_precheck_en_ventana(t.id)
         AND EXISTS (SELECT 1 FROM public.ninos_salones s WHERE s.campus_id = t.campus_id AND s.activo)
         AND (cardinality(v_campus) = 0 OR t.campus_id = ANY (v_campus))),
    'avisos', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
                        'nino_id', p.nino_id, 'turno_id', p.turno_id,
                        'estado', CASE WHEN p.estado = 'pendiente' AND NOT public.ninos_precheck_en_ventana(p.turno_id)
                                       THEN 'expirado' ELSE p.estado END)
                      ORDER BY p.created_at), '[]'::jsonb)
        FROM public.ninos_prechecks p
       WHERE p.fecha = public.ninos_hoy() AND p.nino_id = ANY (v_hijos) AND p.estado IN ('pendiente', 'ingresado')));
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_mis_prechecks() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_mis_prechecks() TO authenticated;

-- ── 18. parent emails of a visit ────────────────────────────────────

-- Body of 20261008150000 with one condition added per parent.

CREATE OR REPLACE FUNCTION public.ninos_correos_visita(p_nino_ids uuid[], p_turno_id uuid, p_fecha date, p_evento text)
RETURNS TABLE (visita_id uuid, padre_id uuid, email text, padre_nombre text, nino_nombre text,
               nino_genero text, salon text, codigo text, entrada_at timestamptz, salida_at timestamptz,
               retirado_por_nombre text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT c.visita_id, p.id, lower(btrim(p.email)), p.nombre::text, n.nombre::text, n.genero::text, s.nombre::text,
         c.codigo, c.entrada_at, c.salida_at, c.retirado_por_nombre
    FROM public.ninos_checkins c
    JOIN public.ninos_salones s ON s.id = c.salon_id
    JOIN public.usuarios n ON n.id = c.nino_id
    -- Parent links in both stored forms: child → parent ('padre'/'madre'/'tutor')
    -- and parent → child ('hijo'), as profile links may store the reverse.
    JOIN (SELECT r.usuario1_id AS nino_id, r.usuario2_id AS padre_id FROM public.relaciones_usuarios r
           WHERE r.tipo_relacion::text IN ('padre', 'madre', 'tutor')
          UNION
          SELECT r.usuario2_id, r.usuario1_id FROM public.relaciones_usuarios r
           WHERE r.tipo_relacion::text = 'hijo') r ON r.nino_id = c.nino_id
    JOIN public.usuarios p ON p.id = r.padre_id
   WHERE public.ninos_usuario_actual() IS NOT NULL
     AND c.nino_id = ANY (p_nino_ids) AND c.turno_id = p_turno_id AND c.fecha = p_fecha
     AND ((p_evento = 'ingreso' AND c.entrada_por = public.ninos_usuario_actual())
       OR (p_evento = 'retiro' AND c.salida_at IS NOT NULL AND c.salida_por = public.ninos_usuario_actual()))
     AND nullif(btrim(coalesce(p.email, '')), '') IS NOT NULL
     AND NOT public.ninos_custodia_restringe(c.nino_id, p.id)
   ORDER BY c.visita_id, p.id, n.nombre;
$$;
REVOKE ALL ON FUNCTION public.ninos_correos_visita(uuid[], uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_correos_visita(uuid[], uuid, date, text) TO authenticated;
