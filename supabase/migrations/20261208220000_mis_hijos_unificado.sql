-- Mis hijos unificado: the data of the home card and the «Mis hijos» entry
-- (odd/tasks/mis-hijos-unificado.md, T1, S1-S2).
--
-- Why:
--   S1 an adult with no linked children answers once whether they have
--      children; «No» is stored on usuarios and nothing about children shows
--      again. There was no column for that answer.
--   S2 «Mis hijos» appears only with linked children, Niños and Estudiantes
--      together, through padre / tutor relations only. ninos_familia_hijos
--      (20261012150000) keeps only children with a Niños ficha or in the Niños
--      age range, so teens were left out.
--
-- What (definer functions, empty search path, fully qualified names):
--   1. usuarios.respuesta_hijos ('si' | 'no'; NULL = not answered) and
--      usuarios.respuesta_hijos_at (when it was answered). No client role gets
--      a privilege on them: authenticated keeps UPDATE only on telefono,
--      foto_perfil_url, ocupacion_id and profesion_id (20261004120000), so the
--      only way to write the answer is (2).
--   2. mis_hijos_responder(p_respuesta text) → text: stores the caller's own
--      answer (ninos_usuario_actual) and returns it. Answering again replaces
--      it. Errors: sin_autoridad (42501) without a person or for a minor
--      (ninos_es_mayor_de_edad, as G8 of 20261012150000); datos_invalidos
--      (22023) for anything other than 'si' or 'no'. Nothing is written on an
--      error.
--   3. mis_hijos_resumen() → jsonb, for the caller:
--        {respuesta: 'si' | 'no' | null,
--         hijos: [{id, nombre, apellido, en_ninos, en_estudiantes}]}
--      hijos = the people linked to the caller by the relation rule of
--      ninos_familia_hijos (the child is usuario1 with the caller as padre or
--      tutor, or usuario2 with the caller's relation 'hijo'), with no age or
--      ficha filter, ordered by birth date and name; a child the caller
--      matches an active custody restriction of (ninos_custodia_restringe,
--      20261208160000) is left out. en_ninos: a Niños ficha or the Niños age
--      range; en_estudiantes: an Estudiantes ficha or an active group
--      membership. No birth date, ficha data, custody data or codes.
--      Errors: sin_autoridad (42501) without a person or for a minor.
--   ninos_mis_hijos and ninos_familia_hijos are unchanged.
--   EXECUTE on (2) and (3): authenticated only (not PUBLIC, not anon).
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.mis_hijos_resumen();
--   DROP FUNCTION IF EXISTS public.mis_hijos_responder(text);
--   and remove the columns usuarios.respuesta_hijos and usuarios.respuesta_hijos_at.

-- ── 1. the answer on usuarios ────────────────────────────────────────

ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS respuesta_hijos text
    CONSTRAINT usuarios_respuesta_hijos_check CHECK (respuesta_hijos IN ('si', 'no')),
  ADD COLUMN IF NOT EXISTS respuesta_hijos_at timestamptz;

COMMENT ON COLUMN public.usuarios.respuesta_hijos IS
  'Answer to «¿Tienes hijos?» of the home card: si | no; NULL = not answered. Written only by mis_hijos_responder.';
COMMENT ON COLUMN public.usuarios.respuesta_hijos_at IS
  'When respuesta_hijos was last answered.';

-- ── 2. the caller stores their own answer ────────────────────────────

CREATE OR REPLACE FUNCTION public.mis_hijos_responder(p_respuesta text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_respuesta IS NULL OR p_respuesta NOT IN ('si', 'no') THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023', DETAIL = 'respuesta: si | no';
  END IF;
  UPDATE public.usuarios
     SET respuesta_hijos = p_respuesta, respuesta_hijos_at = now()
   WHERE id = v_yo;
  RETURN p_respuesta;
END;
$$;
REVOKE ALL ON FUNCTION public.mis_hijos_responder(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_hijos_responder(text) TO authenticated;

-- ── 3. the caller's answer and linked children ───────────────────────

CREATE OR REPLACE FUNCTION public.mis_hijos_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'respuesta', (SELECT u.respuesta_hijos FROM public.usuarios u WHERE u.id = v_yo),
    'hijos', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', h.id, 'nombre', h.nombre, 'apellido', h.apellido,
               'en_ninos', EXISTS (SELECT 1 FROM public.ninos_fichas f WHERE f.usuario_id = h.id)
                           OR public.ninos_en_rango_edad(h.fecha_nacimiento::date),
               'en_estudiantes', EXISTS (SELECT 1 FROM public.estudiantes_fichas e WHERE e.persona_id = h.id)
                                 OR EXISTS (SELECT 1 FROM public.estudiantes_grupo_miembros m
                                             WHERE m.persona_id = h.id AND m.activo))
               ORDER BY h.fecha_nacimiento, h.nombre), '[]'::jsonb)
        FROM public.usuarios h
       WHERE h.id IN (
               SELECT r.usuario1_id FROM public.relaciones_usuarios r
                WHERE r.usuario2_id = v_yo AND r.tipo_relacion IN ('padre', 'tutor')
               UNION
               SELECT r.usuario2_id FROM public.relaciones_usuarios r
                WHERE r.usuario1_id = v_yo AND r.tipo_relacion = 'hijo')
         AND NOT public.ninos_custodia_restringe(h.id, v_yo)));
END;
$$;
REVOKE ALL ON FUNCTION public.mis_hijos_resumen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_hijos_resumen() TO authenticated;
