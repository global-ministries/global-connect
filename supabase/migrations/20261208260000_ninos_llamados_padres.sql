-- noqa: insert-into (every INSERT lives inside an RPC body; no data is written here)
-- Niños: the salón calls the parent inside the app (odd/tasks/mis-hijos-unificado.md,
-- T5, S6, S5).
--
-- Why:
--   S6 the user: "tambien se debe llamar al padre desde la app podemos hacer
--      hoy la base y que funcione y al llegar las notificaciones push esto lo
--      terminamos de pulir.." — the call lives in the app now; push comes later.
--   S5 a call reaches only the padre / tutor of that child, only during the
--      active visit, and never whoever an active custody restriction names; a
--      team member a restriction names cannot call that child either.
--   There were no calls (L2).
--
-- What (every function runs with an empty search_path, fully qualified names):
--   1. ninos_llamados: one call of the salón about one check-in: checkin_id,
--      nino_id, salon_id (where the child was when called), motivo (recoger |
--      panal | consolar | salud | otro), nota (≤200, optional), created_by /
--      created_at, atendido_at / atendido_por («Voy en camino»), cancelado_at.
--      RLS on and no privilege for anon / authenticated: only the RPCs below
--      read or write it. At most one call per check-in that is not cancelled.
--      A call is open while it is not cancelled and its check-in is today's
--      (ninos_hoy()) and has not left (salida_at IS NULL): the pickup closes
--      it with no trigger, since every read and write checks the check-in.
--      The salón of a call is the check-in's current salón (a child moved to
--      another salón takes its call along).
--   2. ninos_llamar_padre(p_checkin, p_motivo, p_nota) → uuid: whoever sees
--      the check-in's salón (ninos_puede_ver_salon, the authority of the salón
--      list ninos_lista_salon: coordinators, Líderes, Anfitriones) and is not
--      named by a custody restriction of that child calls about an open
--      check-in. Errors: sin_autoridad (42501) for no person, a check-in that
--      does not exist or whose salón the caller does not see, or custody;
--      motivo_invalido, nota_larga, visita_terminada (22023); llamado_abierto
--      (23505) when the check-in already has a call that is not cancelled.
--   3. ninos_llamados_salon(p_salon) → table (checkin_id, nino_id,
--      llamado_id, motivo, nota, llamado_at, atendido_at): one row per check-in
--      of today in that salón that has not left, minus the children a custody
--      restriction naming the caller covers (as ninos_lista_salon), with its
--      open call or NULLs. The check-in id is what (2) takes; nothing about
--      the parents. sin_autoridad (42501) for whoever does not see the salón.
--   4. ninos_llamado_cancelar(p_llamado): whoever sees the call's salón (and is
--      not restricted for the child) closes it. sin_autoridad (42501) when the
--      call does not exist or the caller may not; llamado_cerrado (22023)
--      when it is already cancelled or its visit ended.
--   5. mis_llamados() → table (llamado_id, nino_id, nombre, salon, motivo,
--      nota, created_at, atendido_at): the open calls of the caller's children
--      by mis_hijos_de (20261208240000: padre / tutor, minus custody), first
--      name and salón only.
--   6. mis_llamados_atender(p_llamado): «Voy en camino» on a call of one of
--      the caller's children (5); again is harmless and keeps the first
--      answer. sin_autoridad (42501) when it is not a call of their child;
--      llamado_cerrado (22023) when it is cancelled or its visit ended.
--   (5) and (6) raise sin_autoridad (42501) without a person or for a minor
--   (ninos_es_mayor_de_edad, as mis_hijos_visita_activa). EXECUTE on (2)-(6):
--   authenticated only (not PUBLIC, not anon).
--
-- Errors: the message is a short code the UI maps and the HINT a Spanish
-- sentence the UI can show as is.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.mis_llamados_atender(uuid);
--   DROP FUNCTION IF EXISTS public.mis_llamados();
--   DROP FUNCTION IF EXISTS public.ninos_llamado_cancelar(uuid);
--   DROP FUNCTION IF EXISTS public.ninos_llamados_salon(uuid);
--   DROP FUNCTION IF EXISTS public.ninos_llamar_padre(uuid, text, text);
--   DROP TABLE IF EXISTS public.ninos_llamados;

-- ── 1. table ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.ninos_llamados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checkin_id uuid NOT NULL REFERENCES public.ninos_checkins(id) ON DELETE CASCADE,
  nino_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  salon_id uuid NOT NULL REFERENCES public.ninos_salones(id),
  motivo text NOT NULL CHECK (motivo IN ('recoger', 'panal', 'consolar', 'salud', 'otro')),
  nota text CHECK (nota IS NULL OR char_length(nota) BETWEEN 1 AND 200),
  created_by uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  atendido_at timestamptz,
  atendido_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  cancelado_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS ninos_llamados_abierto_uq
  ON public.ninos_llamados (checkin_id) WHERE cancelado_at IS NULL;

ALTER TABLE public.ninos_llamados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ninos_llamados FROM PUBLIC, anon, authenticated;

-- ── 2. the salón calls ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_llamar_padre(p_checkin uuid, p_motivo text, p_nota text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
  v_checkin public.ninos_checkins%ROWTYPE;
  v_id uuid;
BEGIN
  SELECT c.* INTO v_checkin FROM public.ninos_checkins c WHERE c.id = p_checkin;
  IF v_yo IS NULL OR NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.ninos_salones s
     WHERE s.id = v_checkin.salon_id AND public.ninos_puede_ver_salon(s.equipo_id)
  ) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo el equipo de este salón puede llamar al padre.';
  END IF;
  IF public.ninos_custodia_restringe(v_checkin.nino_id, v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
  END IF;
  IF p_motivo IS NULL OR p_motivo NOT IN ('recoger', 'panal', 'consolar', 'salud', 'otro') THEN
    RAISE EXCEPTION 'motivo_invalido' USING ERRCODE = '22023',
      HINT = 'Elige el motivo del llamado.';
  END IF;
  IF char_length(v_nota) > 200 THEN
    RAISE EXCEPTION 'nota_larga' USING ERRCODE = '22023',
      HINT = 'La nota es muy larga (máximo 200 caracteres).';
  END IF;
  IF v_checkin.fecha IS DISTINCT FROM public.ninos_hoy() OR v_checkin.salida_at IS NOT NULL THEN
    RAISE EXCEPTION 'visita_terminada' USING ERRCODE = '22023',
      HINT = 'Este niño ya no está en el salón: solo se llama durante su visita de hoy.';
  END IF;

  BEGIN
    INSERT INTO public.ninos_llamados (checkin_id, nino_id, salon_id, motivo, nota, created_by)
    VALUES (v_checkin.id, v_checkin.nino_id, v_checkin.salon_id, p_motivo, v_nota, v_yo)
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'llamado_abierto' USING ERRCODE = '23505',
      HINT = 'Ya llamaste al padre de este niño. Cierra ese llamado para llamar de nuevo.';
  END;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_llamar_padre(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_llamar_padre(uuid, text, text) TO authenticated;

-- ── 3. the salón's view of its calls ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_llamados_salon(p_salon uuid)
RETURNS TABLE (checkin_id uuid, nino_id uuid, llamado_id uuid, motivo text, nota text,
               llamado_at timestamptz, atendido_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL OR NOT EXISTS (SELECT 1 FROM public.ninos_salones s
                                  WHERE s.id = p_salon AND public.ninos_puede_ver_salon(s.equipo_id)) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No tienes permiso para ver este salón.';
  END IF;

  RETURN QUERY
  SELECT c.id, c.nino_id, l.id, l.motivo, l.nota, l.created_at, l.atendido_at
    FROM public.ninos_checkins c
    LEFT JOIN public.ninos_llamados l ON l.checkin_id = c.id AND l.cancelado_at IS NULL
   WHERE c.salon_id = p_salon
     AND c.fecha = public.ninos_hoy()
     AND c.salida_at IS NULL
     AND NOT public.ninos_custodia_restringe(c.nino_id, v_yo)
   ORDER BY c.entrada_at, c.id;
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_llamados_salon(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_llamados_salon(uuid) TO authenticated;

-- ── 4. the salón closes a call ───────────────────────────────────────

CREATE OR REPLACE FUNCTION public.ninos_llamado_cancelar(p_llamado uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_llamado public.ninos_llamados%ROWTYPE;
  v_checkin public.ninos_checkins%ROWTYPE;
BEGIN
  SELECT l.* INTO v_llamado FROM public.ninos_llamados l WHERE l.id = p_llamado FOR UPDATE;
  IF FOUND THEN
    SELECT c.* INTO v_checkin FROM public.ninos_checkins c WHERE c.id = v_llamado.checkin_id;
  END IF;
  IF v_yo IS NULL OR v_llamado.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.ninos_salones s
     WHERE s.id = v_checkin.salon_id AND public.ninos_puede_ver_salon(s.equipo_id)
  ) OR public.ninos_custodia_restringe(v_llamado.nino_id, v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Solo el equipo de este salón puede cerrar el llamado.';
  END IF;
  IF v_llamado.cancelado_at IS NOT NULL OR v_checkin.fecha IS DISTINCT FROM public.ninos_hoy()
     OR v_checkin.salida_at IS NOT NULL THEN
    RAISE EXCEPTION 'llamado_cerrado' USING ERRCODE = '22023',
      HINT = 'Este llamado ya se cerró.';
  END IF;

  UPDATE public.ninos_llamados l SET cancelado_at = now() WHERE l.id = v_llamado.id;
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_llamado_cancelar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_llamado_cancelar(uuid) TO authenticated;

-- ── 5. the parent's calls (S5) ───────────────────────────────────────

CREATE OR REPLACE FUNCTION public.mis_llamados()
RETURNS TABLE (llamado_id uuid, nino_id uuid, nombre text, salon text, motivo text, nota text,
               created_at timestamptz, atendido_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
#variable_conflict use_column
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT l.id, c.nino_id, u.nombre::text, s.nombre::text, l.motivo, l.nota, l.created_at, l.atendido_at
    FROM public.ninos_llamados l
    JOIN public.ninos_checkins c ON c.id = l.checkin_id
    JOIN public.usuarios u ON u.id = c.nino_id
    JOIN public.ninos_salones s ON s.id = c.salon_id
   WHERE c.nino_id IN (SELECT public.mis_hijos_de(v_yo))
     AND c.fecha = public.ninos_hoy()
     AND c.salida_at IS NULL
     AND l.cancelado_at IS NULL
   ORDER BY l.created_at, l.id;
END;
$$;
REVOKE ALL ON FUNCTION public.mis_llamados() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_llamados() TO authenticated;

-- ── 6. «Voy en camino» ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.mis_llamados_atender(p_llamado uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_llamado public.ninos_llamados%ROWTYPE;
  v_checkin public.ninos_checkins%ROWTYPE;
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  SELECT l.* INTO v_llamado FROM public.ninos_llamados l
   WHERE l.id = p_llamado AND l.nino_id IN (SELECT public.mis_hijos_de(v_yo))
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'Este llamado no es de uno de tus hijos.';
  END IF;
  SELECT c.* INTO v_checkin FROM public.ninos_checkins c WHERE c.id = v_llamado.checkin_id;
  IF v_llamado.cancelado_at IS NOT NULL OR v_checkin.fecha IS DISTINCT FROM public.ninos_hoy()
     OR v_checkin.salida_at IS NOT NULL THEN
    RAISE EXCEPTION 'llamado_cerrado' USING ERRCODE = '22023',
      HINT = 'Este llamado ya se cerró.';
  END IF;

  UPDATE public.ninos_llamados l
     SET atendido_at = coalesce(l.atendido_at, now()), atendido_por = coalesce(l.atendido_por, v_yo)
   WHERE l.id = v_llamado.id;
END;
$$;
REVOKE ALL ON FUNCTION public.mis_llamados_atender(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_llamados_atender(uuid) TO authenticated;
