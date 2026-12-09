-- noqa: insert-into (every INSERT lives inside an RPC body; no data is written here)
-- Niños: the person named by a custody restriction cannot read that child's
-- check-in rows, print their labels or edit their ficha
-- (odd/tasks/custodia-ninos.md, T4, S6). Follows 20261208160000.
--
-- Why (S6, from the verification of T2):
--   a. ninos_checkins has GRANT SELECT to authenticated with an RLS policy by
--      salón only (20261008140000), so a restricted person with a salón role
--      could read the child's row (código, salón, hora) through PostgREST.
--      ninos_prechecks has no table grant (20261012160000), nothing to do.
--   b. ninos_impresion_encolar and ninos_impresion_reimprimir (20261109100000)
--      printed the child's labels for the restricted operator.
--   c. ninos_mis_hijos_guardar (20261010141000) let the restricted linked
--      parent edit the child's ficha and authorized pickups.
--
-- What (same helper ninos_custodia_restringe; everyone who does not match keeps
-- exactly the previous behavior, S4):
--   1. ninos_custodia_me_restringe(niño) → boolean: the caller
--      (ninos_usuario_actual, from auth.uid) matches an active restriction of
--      the child. Definer, so the policy can call it (the helper is
--      internal); EXECUTE for authenticated only.
--   2. Policy ninos_checkins_select: the salón condition of 20261008140000
--      AND NOT ninos_custodia_me_restringe(nino_id).
--   3. ninos_impresion_encolar, 4. ninos_impresion_reimprimir: body of
--      20261109100000 plus one check: 42501 sin_autoridad with the HINT of
--      20261208160000 when a child of the call is restricted for the caller;
--      nothing is queued.
--   5. ninos_mis_hijos_guardar: body of 20261010141000 plus the same check
--      after «is my child»; nothing is written.
--   Signatures, grants and the empty search_path are unchanged.
--
-- Rollback: ALTER POLICY ninos_checkins_select ON public.ninos_checkins USING
-- (EXISTS (SELECT 1 FROM public.ninos_salones s WHERE s.id = salon_id AND
-- public.ninos_puede_ver_salon(s.equipo_id))); re-run ninos_impresion_encolar
-- and ninos_impresion_reimprimir from 20261109100000 and ninos_mis_hijos_guardar
-- from 20261010141000 (with their REVOKE/GRANT); then
-- DROP FUNCTION IF EXISTS public.ninos_custodia_me_restringe(uuid);

-- ── 1. the caller matches an active restriction of the child ─────────

CREATE OR REPLACE FUNCTION public.ninos_custodia_me_restringe(p_nino_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT public.ninos_custodia_restringe(p_nino_id, public.ninos_usuario_actual());
$$;
REVOKE ALL ON FUNCTION public.ninos_custodia_me_restringe(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_custodia_me_restringe(uuid) TO authenticated;

-- ── 2. direct reads of check-ins leave the child out ─────────────────

ALTER POLICY ninos_checkins_select ON public.ninos_checkins
  USING (EXISTS (SELECT 1 FROM public.ninos_salones s
                 WHERE s.id = salon_id AND public.ninos_puede_ver_salon(s.equipo_id))
         AND NOT public.ninos_custodia_me_restringe(nino_id));

-- ── 3. enqueue labels ────────────────────────────────────────────────

-- Body of 20261109100000 with one check added.

CREATE OR REPLACE FUNCTION public.ninos_impresion_encolar(
  p_estacion_id uuid, p_turno_id uuid, p_fecha date, p_nino_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_ids uuid[];
BEGIN
  PERFORM public.ninos_impresion_estacion_operable(p_estacion_id);
  IF p_nino_ids IS NULL OR cardinality(p_nino_ids) = 0 OR cardinality(p_nino_ids) > 20
     OR p_turno_id IS NULL OR p_fecha IS NULL THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_nino_ids) AS n(id)
              WHERE public.ninos_custodia_restringe(n.id, public.ninos_usuario_actual())) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
  END IF;

  SELECT array_agg(c.id) INTO v_ids
    FROM public.ninos_checkins c
   WHERE c.nino_id = ANY (p_nino_ids) AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL;
  IF v_ids IS NULL OR cardinality(v_ids) <> (SELECT count(DISTINCT n) FROM unnest(p_nino_ids) AS n) THEN
    RAISE EXCEPTION 'checkin_no_encontrado' USING ERRCODE = '22023';
  END IF;

  RETURN public.ninos_impresion_insertar(p_estacion_id, v_ids, true, true);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_impresion_encolar(uuid, uuid, date, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_impresion_encolar(uuid, uuid, date, uuid[]) TO authenticated;

-- ── 4. reprint ───────────────────────────────────────────────────────

-- Body of 20261109100000 with one check added.

CREATE OR REPLACE FUNCTION public.ninos_impresion_reimprimir(
  p_estacion_id uuid, p_turno_id uuid, p_fecha date, p_codigo text, p_tipo text, p_nino_id uuid,
  p_motivo text, p_nota text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_campus uuid := public.ninos_impresion_estacion_operable(p_estacion_id);
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
  v_ids uuid[];
BEGIN
  IF p_tipo IS NULL OR p_tipo NOT IN ('todas', 'representante', 'nino') OR (p_tipo = 'nino') <> (p_nino_id IS NOT NULL)
     OR p_codigo IS NULL OR p_codigo !~ '^[0-9]{3,4}$' OR p_turno_id IS NULL OR p_fecha IS NULL
     OR p_motivo IS NULL OR p_motivo NOT IN ('se_trabo', 'se_perdio', 'otro')
     OR (p_motivo = 'otro' AND v_nota IS NULL) OR coalesce(char_length(v_nota), 0) > 200 THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END IF;

  SELECT array_agg(c.id) INTO v_ids
    FROM public.ninos_checkins c
   WHERE c.codigo = p_codigo AND c.turno_id = p_turno_id AND c.fecha = p_fecha AND c.salida_at IS NULL
     AND c.campus_id = v_campus
     AND (p_nino_id IS NULL OR c.nino_id = p_nino_id);
  IF v_ids IS NULL THEN
    RAISE EXCEPTION 'checkin_no_encontrado' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.ninos_checkins c
              WHERE c.id = ANY (v_ids) AND public.ninos_custodia_restringe(c.nino_id, public.ninos_usuario_actual())) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
  END IF;

  RETURN public.ninos_impresion_insertar(p_estacion_id, v_ids, p_tipo IN ('todas', 'nino'), p_tipo IN ('todas', 'representante'),
                                         p_motivo, v_nota);
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_impresion_reimprimir(uuid, uuid, date, text, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_impresion_reimprimir(uuid, uuid, date, text, text, uuid, text, text) TO authenticated;

-- ── 5. the parent's save ─────────────────────────────────────────────

-- Body of 20261010141000 with one check added.

CREATE OR REPLACE FUNCTION public.ninos_mis_hijos_guardar(p_nino_id uuid, p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_permitidos CONSTANT text[] := ARRAY['grado', 'alergias', 'necesidades_especiales', 'habitos', 'notas',
    'puede_comer', 'cambio_panal', 'autoriza_imagen', 'escolarizado', 'autorizados',
    'nombre', 'apellido', 'fecha_nacimiento', 'genero'];
  v_identidad  CONSTANT text[] := ARRAY['nombre', 'apellido', 'fecha_nacimiento', 'genero'];
  v_si_no      CONSTANT text[] := ARRAY['puede_comer', 'cambio_panal', 'autoriza_imagen', 'escolarizado'];
  v_nac    date;
  v_campos text[];
BEGIN
  IF public.ninos_usuario_actual() IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  -- The same answer whether the child does not exist or is not mine.
  IF NOT public.ninos_es_mi_hijo(p_nino_id) THEN
    RAISE EXCEPTION 'nino_no_encontrado' USING ERRCODE = '22023';
  END IF;
  IF public.ninos_custodia_restringe(p_nino_id, public.ninos_usuario_actual()) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501',
      HINT = 'No puedes operar a este niño. Pide ayuda a coordinación.';
  END IF;
  IF p IS NULL OR jsonb_typeof(p) <> 'object' OR octet_length(p::text) > 32768 THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p) k WHERE k <> ALL (v_permitidos)) THEN
    RAISE EXCEPTION 'campo_no_permitido' USING ERRCODE = '42501';
  END IF;
  -- A child with an own account keeps their own name, birth date and gender.
  IF p ?| v_identidad AND EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = p_nino_id AND u.auth_id IS NOT NULL) THEN
    RAISE EXCEPTION 'campo_no_permitido' USING ERRCODE = '42501', DETAIL = 'identidad';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_si_no) k WHERE p ? k AND jsonb_typeof(p -> k) NOT IN ('boolean', 'null'))
     OR (p ? 'autorizados' AND jsonb_typeof(p -> 'autorizados') <> 'array') THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END IF;
  IF p ? 'autorizados' AND jsonb_array_length(p -> 'autorizados') > 6 THEN
    RAISE EXCEPTION 'limite_autorizados' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_permitidos) k WHERE k <> 'autorizados' AND length(p ->> k) > 500)
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p -> 'autorizados', '[]'::jsonb)) a(x)
                 WHERE jsonb_typeof(a.x) = 'object'
                   AND greatest(length(a.x ->> 'nombre'), length(a.x ->> 'telefono'), length(a.x ->> 'relacion')) > 500) THEN
    RAISE EXCEPTION 'texto_muy_largo' USING ERRCODE = '22023';
  END IF;
  IF p ? 'fecha_nacimiento' THEN
    BEGIN
      v_nac := (p ->> 'fecha_nacimiento')::date;
    EXCEPTION WHEN invalid_text_representation OR datetime_field_overflow OR invalid_datetime_format THEN
      RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
    END;
    IF v_nac > public.ninos_hoy() OR v_nac < public.ninos_hoy() - interval '18 years' THEN
      RAISE EXCEPTION 'edad_fuera_de_rango' USING ERRCODE = '22023';
    END IF;
  END IF;

  -- A linked child without a ficha is mine only while under 13: check the
  -- birth date this save leaves before creating the ficha.
  IF NOT EXISTS (SELECT 1 FROM public.ninos_fichas f WHERE f.usuario_id = p_nino_id) THEN
    IF NOT public.ninos_en_rango_edad(coalesce(v_nac, (SELECT u.fecha_nacimiento FROM public.usuarios u
                                                        WHERE u.id = p_nino_id))) THEN
      RAISE EXCEPTION 'edad_fuera_de_rango' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.ninos_fichas (usuario_id) VALUES (p_nino_id) ON CONFLICT (usuario_id) DO NOTHING;
  END IF;

  v_campos := public.ninos_aplicar_ficha(p_nino_id, p, 'padre');

  IF NOT public.ninos_es_mi_hijo(p_nino_id) THEN
    RAISE EXCEPTION 'edad_fuera_de_rango' USING ERRCODE = '22023';
  END IF;
  RETURN jsonb_build_object('campos', to_jsonb(v_campos));
END;
$$;
REVOKE ALL ON FUNCTION public.ninos_mis_hijos_guardar(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ninos_mis_hijos_guardar(uuid, jsonb) TO authenticated;
