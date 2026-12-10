-- noqa: insert-into (the only INSERT lives inside interes_servir_registrar; no data is written here)
-- «Quiero servir»: the person's interest in serving, the Dream Team director's
-- inbox and the hand-off to DPS, Estudiantes or Niños
-- (odd/tasks/recien-llegados.md, T2, S5).
--
-- Why (S5, L3): "lleva a un formulario de interes en servir donde se le
-- muestran todas las areas que le pueden interesar, una vez lo llene se le dira
-- que sera contactado.. esta notificacion le debe llegar el director de Dream
-- Team y una vez esta persona vea la solicitud se la envia a dps, estudiantes o
-- niños para que la contacten". Nothing stored such a request.
--
-- Definitions (from the data model; every function below runs as definer
-- with an empty search_path, fully qualified names, and the caller resolved by
-- ninos_usuario_actual()):
--   · The áreas a person may pick: the ACTIVE direct children (level 2 of the
--     seeded organigrama, 20260910130000) of the three ministries the request
--     can be sent to — DPS (dps_raiz()), «Dirección de Estudiantes» and
--     «Dirección de Niños» (each an active node of that label and experiencia
--     'estudiantes' / 'ninos' under the root «Dirección de Experiencia», the
--     way dps_raiz() finds DPS). dream_team_equipos has no public-facing flag
--     and no description column, so this is the set the org exposes: no root
--     dirección, no ministry node itself, no deeper internal node (e.g.
--     «Atención al Voluntario», sub-áreas), and never the «Dream Team» node,
--     which only holds the staff that runs volunteering (seed comment). Each
--     área carries the destino of its ministry, which hints where to send it.
--   · «El director de Dream Team» (interes_servir_es_director): admin or
--     pastor (es_admin_o_pastor), or a live grant of dream_team.direct,
--     dream_team.org.manage or dream_team.director.coordinate on the «Dream
--     Team» node (label 'Dream Team', experiencia 'dream_team', under the root
--     «Dirección de Experiencia»), on its root dirección, or global
--     (scope_id NULL), through auth_has_dream_team_capability_in_tree. So: the
--     director of the Dream Team área, the director of Dirección de
--     Experiencia, and the hand-granted global director.coordinate /
--     org.manage of the person in charge of Dream Team as a whole
--     (lib/platform/dream-team/grants.ts). A director of DPS, Niños or
--     Estudiantes is not one (their grant is on a sibling node).
--   · The leaders of each destino (interes_servir_destinos), existing helpers:
--       dps         → dps_puede_planificar() (admin / pastor, dream_team.direct
--                     or org.manage on DPS or above, dps_planificadores);
--       estudiantes → level 3 somewhere: estudiantes_acceso() ->> 'gestiona'
--                     (estudiantes_nivel_en_campus >= 3 on a small-group
--                     sub-área of a campus they see);
--       ninos       → ninos_puede_configurar_algun_area() (coordinators and up
--                     of an área with an active salón).
--   · A destino leader's scope (R1-001; the user's rule: "cada persona solo ve
--     sus areas no lo de los demas"): only the requests of people who share
--     one of the leader's campuses (usuario_campus, the campus half of the
--     directory rule puede_ver_usuario, without its pastor / director-general
--     gate, which these leaders seldom hold). A requester with no campus in
--     common, or with no campus at all, is outside it. The DT director (admin
--     and pastor included) keeps every campus.
--   · Contact shown to whoever handles the request: the requester's nombre,
--     apellido, telefono and email (usuarios). The person filled the form to
--     be contacted, and only the DT director and the destino's leaders in
--     scope read it.
--
-- What:
--   1. public.interes_servir: one row per request — usuario_id, areas (uuid[]
--      of the áreas above, distinct, sorted), comentario (1..300 or NULL),
--      estado nuevo | enviado | contactado | cerrado, destino (dps |
--      estudiantes | ninos, set when sent), enviado_por / _at, contactado_por /
--      _at, cerrado_por / _at, created_at. At most one open (not cerrado)
--      request per person. RLS on, no policy, no client privilege: RPCs only.
--   2. interes_servir_areas() → setof (id, nombre, destino, destino_nombre),
--      by ministry (DPS, Estudiantes, Niños) then name.
--   3. interes_servir_registrar(p_areas uuid[], p_comentario text default
--      null) → {id, estado, areas, comentario}. The caller, an adult
--      (ninos_es_mayor_de_edad) who did Próximo Paso (hizo_proximo_paso).
--      Creates the request (estado nuevo) or, when the caller already has an
--      open one, replaces its areas and comentario and keeps its estado and
--      destino (idempotent). After cerrado a new request may be created.
--   4. interes_servir_mio() → the caller's open request {id, estado, areas:
--      [{id, nombre}], comentario, created_at}, or NULL.
--   5. interes_servir_bandeja() → {director_dream_team, destinos, solicitudes}.
--      The DT director sees every open request (nuevo to send, enviado and
--      contactado to follow); a destino's leader sees the open requests sent
--      to their destino from people in their scope (shared campus). Anyone
--      else gets an empty list. Each solicitud: {id,
--      estado, destino, comentario, created_at, enviado_at, contactado_at,
--      persona: {id, nombre, apellido, telefono, email}, areas: [{id, nombre,
--      destino}]}, oldest first.
--   6. interes_servir_enviar(p_id, p_destino) → {id, estado, destino}: DT
--      director only; nuevo → enviado with the destino.
--   7. interes_servir_contactado(p_id) / interes_servir_cerrar(p_id) → {id,
--      estado, destino}: the leaders of the request's destino whose scope
--      holds the requester, or the DT director. contactado only from enviado;
--      cerrar from any open estado (the DT director may close a nuevo one; a
--      leader only what was sent to their destino, in their scope).
--   EXECUTE on 2-7: authenticated only (not PUBLIC, not anon). The helpers
--   (anclas, nodo, es_director, destinos, marcar) run for no API role.
--
-- Errors (message, SQLSTATE):
--   every RPC but 2 and 4: sin_autoridad 42501 without a person.
--   registrar, in order: solo_adultos 42501; falta_proximo_paso 22023 (the UI
--     sends the person to Próximo Paso); areas_requeridas 22023 (NULL or
--     empty); area_invalida 22023 (an id outside 2); texto_muy_largo 22023.
--   enviar, in order: sin_autoridad 42501 (not the DT director);
--     destino_invalido 22023; solicitud_no_encontrada 22023; estado_invalido
--     22023 (not nuevo).
--   contactado / cerrar, in order: sin_autoridad 42501 (neither DT director
--     nor leader of any destino); solicitud_no_encontrada 22023;
--     sin_autoridad 42501 (not the DT director and the request is not sent to
--     one of the caller's destinos, or its requester shares no campus with
--     the caller); estado_invalido 22023 (contactado: not enviado; cerrar:
--     already cerrado).
--
-- Not done here: push / email notices (the bandeja is the inbox, T4 shows it).
--
-- Blast radius: one new table and twelve new functions; no existing table,
-- function, policy or row changes.
--
-- Rollback (only while the table holds no real data):
--   DROP FUNCTION IF EXISTS public.interes_servir_cerrar(uuid), public.interes_servir_contactado(uuid),
--     public.interes_servir_marcar(uuid, text), public.interes_servir_enviar(uuid, text),
--     public.interes_servir_bandeja(), public.interes_servir_mio(), public.interes_servir_registrar(uuid[], text),
--     public.interes_servir_areas(), public.interes_servir_destinos(), public.interes_servir_es_director(),
--     public.interes_servir_nodo_dream_team(), public.interes_servir_anclas();
--   DROP TABLE IF EXISTS public.interes_servir;

-- ── 1. the requests ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.interes_servir (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     uuid        NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  areas          uuid[]      NOT NULL CHECK (cardinality(areas) >= 1),
  comentario     text        CHECK (comentario IS NULL OR length(comentario) BETWEEN 1 AND 300),
  estado         text        NOT NULL DEFAULT 'nuevo'
                             CHECK (estado IN ('nuevo', 'enviado', 'contactado', 'cerrado')),
  destino        text        CHECK (destino IS NULL OR destino IN ('dps', 'estudiantes', 'ninos')),
  enviado_por    uuid        REFERENCES public.usuarios(id) ON DELETE SET NULL,
  enviado_at     timestamptz,
  contactado_por uuid        REFERENCES public.usuarios(id) ON DELETE SET NULL,
  contactado_at  timestamptz,
  cerrado_por    uuid        REFERENCES public.usuarios(id) ON DELETE SET NULL,
  cerrado_at     timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT interes_servir_envio CHECK ((destino IS NULL) = (enviado_at IS NULL)),
  CONSTRAINT interes_servir_estado_destino CHECK (
    CASE estado WHEN 'nuevo' THEN destino IS NULL
                WHEN 'enviado' THEN destino IS NOT NULL
                WHEN 'contactado' THEN destino IS NOT NULL AND contactado_at IS NOT NULL
                ELSE cerrado_at IS NOT NULL END)
);

COMMENT ON TABLE public.interes_servir IS
  'Requests «Quiero servir» (recien-llegados S5): the áreas a person picked; the Dream Team director sends '
  'each one to DPS, Estudiantes or Niños, whose leaders contact the person. Written only by the '
  'interes_servir_* RPCs.';

CREATE UNIQUE INDEX IF NOT EXISTS interes_servir_una_abierta
  ON public.interes_servir (usuario_id) WHERE estado <> 'cerrado';
CREATE INDEX IF NOT EXISTS interes_servir_abiertas
  ON public.interes_servir (estado, destino) WHERE estado <> 'cerrado';

ALTER TABLE public.interes_servir ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.interes_servir FROM PUBLIC, anon, authenticated;

-- ── 2. helpers (internal) ────────────────────────────────────────────

-- The ministry node of each destino. equipo_id NULL when it is missing.
CREATE OR REPLACE FUNCTION public.interes_servir_anclas()
RETURNS TABLE (destino text, nombre text, orden integer, equipo_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT 'dps'::text, 'DPS'::text, 1, public.dps_raiz()
  UNION ALL
  SELECT v.destino, v.nombre, v.orden,
         (SELECT d.id
            FROM public.dream_team_equipos d
            JOIN public.dream_team_equipos x ON x.id = d.parent_equipo_id
           WHERE d.label = v.label AND d.experiencia = v.destino AND d.activo
             AND x.label = 'Dirección de Experiencia' AND x.parent_equipo_id IS NULL
           ORDER BY d.created_at, d.id
           LIMIT 1)
    FROM (VALUES ('estudiantes'::text, 'Estudiantes'::text, 2, 'Dirección de Estudiantes'::text),
                 ('ninos', 'Niños', 3, 'Dirección de Niños')) AS v(destino, nombre, orden, label);
$function$;

REVOKE ALL ON FUNCTION public.interes_servir_anclas() FROM PUBLIC, anon, authenticated;

-- The «Dream Team» node (the staff that runs volunteering). NULL when missing.
CREATE OR REPLACE FUNCTION public.interes_servir_nodo_dream_team()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT d.id
    FROM public.dream_team_equipos d
    JOIN public.dream_team_equipos x ON x.id = d.parent_equipo_id
   WHERE d.label = 'Dream Team' AND d.experiencia = 'dream_team' AND d.activo
     AND x.label = 'Dirección de Experiencia' AND x.parent_equipo_id IS NULL
   ORDER BY d.created_at, d.id
   LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.interes_servir_nodo_dream_team() FROM PUBLIC, anon, authenticated;

-- Whether the caller is «el director de Dream Team» (see the header). Without
-- the node only global grants (scope_id NULL) and admin / pastor count.
CREATE OR REPLACE FUNCTION public.interes_servir_es_director()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT public.ninos_usuario_actual() IS NOT NULL AND (
    public.es_admin_o_pastor(auth.uid())
    OR EXISTS (SELECT 1
                 FROM (SELECT public.interes_servir_nodo_dream_team() AS id) n
                WHERE public.auth_has_dream_team_capability_in_tree('dream_team.direct', n.id)
                   OR public.auth_has_dream_team_capability_in_tree('dream_team.org.manage', n.id)
                   OR public.auth_has_dream_team_capability_in_tree('dream_team.director.coordinate', n.id))
  );
$function$;

REVOKE ALL ON FUNCTION public.interes_servir_es_director() FROM PUBLIC, anon, authenticated;

-- The destinos whose requests the caller handles as a leader (see the header).
CREATE OR REPLACE FUNCTION public.interes_servir_destinos()
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT CASE WHEN public.ninos_usuario_actual() IS NULL THEN ARRAY[]::text[]
              ELSE array_remove(ARRAY[
                     CASE WHEN public.dps_puede_planificar() THEN 'dps' END,
                     CASE WHEN coalesce((public.estudiantes_acceso() ->> 'gestiona')::boolean, false) THEN 'estudiantes' END,
                     CASE WHEN public.ninos_puede_configurar_algun_area() THEN 'ninos' END], NULL) END;
$function$;

REVOKE ALL ON FUNCTION public.interes_servir_destinos() FROM PUBLIC, anon, authenticated;

-- ── 3. the áreas a person may pick ───────────────────────────────────

CREATE OR REPLACE FUNCTION public.interes_servir_areas()
RETURNS TABLE (id uuid, nombre text, destino text, destino_nombre text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT e.id, e.label, a.destino, a.nombre
    FROM public.interes_servir_anclas() a
    JOIN public.dream_team_equipos e ON e.parent_equipo_id = a.equipo_id
   WHERE e.activo
   ORDER BY a.orden, e.label, e.id;
$function$;

COMMENT ON FUNCTION public.interes_servir_areas() IS
  'The áreas a person may pick in «Quiero servir»: the active direct children of DPS, Dirección de '
  'Estudiantes and Dirección de Niños, with the destino of their ministry.';

REVOKE ALL ON FUNCTION public.interes_servir_areas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_servir_areas() TO authenticated;

-- ── 4. the person ────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.interes_servir_registrar(p_areas uuid[], p_comentario text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_areas uuid[];
  v_comentario text := nullif(btrim(p_comentario), '');
  v_id uuid;
  v_estado text;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'solo_adultos' USING ERRCODE = '42501';
  END IF;
  IF public.hizo_proximo_paso(v_yo) IS NOT TRUE THEN
    RAISE EXCEPTION 'falta_proximo_paso' USING ERRCODE = '22023';
  END IF;
  IF coalesce(cardinality(p_areas), 0) = 0 THEN
    RAISE EXCEPTION 'areas_requeridas' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_areas) AS p(id)
              WHERE p.id IS NULL OR p.id NOT IN (SELECT a.id FROM public.interes_servir_areas() a)) THEN
    RAISE EXCEPTION 'area_invalida' USING ERRCODE = '22023';
  END IF;
  IF length(v_comentario) > 300 THEN
    RAISE EXCEPTION 'texto_muy_largo' USING ERRCODE = '22023';
  END IF;

  v_areas := ARRAY(SELECT DISTINCT p.id FROM unnest(p_areas) AS p(id) ORDER BY p.id);

  INSERT INTO public.interes_servir AS s (usuario_id, areas, comentario)
  VALUES (v_yo, v_areas, v_comentario)
  ON CONFLICT (usuario_id) WHERE estado <> 'cerrado'
  DO UPDATE SET areas = excluded.areas, comentario = excluded.comentario
  RETURNING s.id, s.estado INTO v_id, v_estado;

  RETURN jsonb_build_object('id', v_id, 'estado', v_estado, 'areas', to_jsonb(v_areas),
                            'comentario', v_comentario);
END;
$function$;

COMMENT ON FUNCTION public.interes_servir_registrar(uuid[], text) IS
  'The caller (an adult who did Próximo Paso) registers interest in serving in the given áreas '
  '(interes_servir_areas). Updates the areas and comentario of their open request when there is one.';

REVOKE ALL ON FUNCTION public.interes_servir_registrar(uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_servir_registrar(uuid[], text) TO authenticated;

CREATE OR REPLACE FUNCTION public.interes_servir_mio()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
           'id', s.id, 'estado', s.estado, 'comentario', s.comentario, 'created_at', s.created_at,
           'areas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.label) ORDER BY e.label, e.id),
                                     '[]'::jsonb)
                       FROM public.dream_team_equipos e WHERE e.id = ANY (s.areas)))
    FROM public.interes_servir s
   WHERE s.usuario_id = public.ninos_usuario_actual() AND s.estado <> 'cerrado';
$function$;

COMMENT ON FUNCTION public.interes_servir_mio() IS
  'The caller''s open «Quiero servir» request (estado, áreas, comentario) or NULL.';

REVOKE ALL ON FUNCTION public.interes_servir_mio() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_servir_mio() TO authenticated;

-- ── 5. the inbox ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.interes_servir_bandeja()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_dt boolean;
  v_destinos text[];
  v_solicitudes jsonb;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  v_dt := public.interes_servir_es_director();
  v_destinos := public.interes_servir_destinos();

  WITH anclas AS (SELECT a.destino, a.equipo_id FROM public.interes_servir_anclas() a)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'estado', s.estado, 'destino', s.destino, 'comentario', s.comentario,
           'created_at', s.created_at, 'enviado_at', s.enviado_at, 'contactado_at', s.contactado_at,
           'persona', jsonb_build_object('id', u.id, 'nombre', u.nombre, 'apellido', u.apellido,
                                         'telefono', u.telefono, 'email', u.email),
           'areas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.label, 'destino', an.destino)
                                               ORDER BY e.label, e.id), '[]'::jsonb)
                       FROM public.dream_team_equipos e
                       LEFT JOIN anclas an ON an.equipo_id = e.parent_equipo_id
                      WHERE e.id = ANY (s.areas)))
         ORDER BY s.created_at, s.id), '[]'::jsonb)
    INTO v_solicitudes
    FROM public.interes_servir s
    JOIN public.usuarios u ON u.id = s.usuario_id
   WHERE s.estado <> 'cerrado'
     AND (v_dt
          OR (s.destino = ANY (v_destinos)
              AND EXISTS (SELECT 1
                            FROM public.usuario_campus mi
                            JOIN public.usuario_campus su ON su.campus_id = mi.campus_id
                           WHERE mi.usuario_id = v_yo AND su.usuario_id = s.usuario_id)));

  RETURN jsonb_build_object('director_dream_team', v_dt, 'destinos', to_jsonb(v_destinos),
                            'solicitudes', v_solicitudes);
END;
$function$;

COMMENT ON FUNCTION public.interes_servir_bandeja() IS
  'The «Quiero servir» requests the caller handles: every open one for the Dream Team director, the open '
  'ones sent to their destino from people who share one of their campuses for a DPS / Estudiantes / Niños '
  'leader, none otherwise.';

REVOKE ALL ON FUNCTION public.interes_servir_bandeja() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_servir_bandeja() TO authenticated;

-- ── 6. the hand-off ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.interes_servir_enviar(p_id uuid, p_destino text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_estado text;
BEGIN
  IF v_yo IS NULL OR NOT public.interes_servir_es_director() THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_destino IS NULL OR p_destino NOT IN ('dps', 'estudiantes', 'ninos') THEN
    RAISE EXCEPTION 'destino_invalido' USING ERRCODE = '22023';
  END IF;
  SELECT s.estado INTO v_estado FROM public.interes_servir s WHERE s.id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'solicitud_no_encontrada' USING ERRCODE = '22023';
  END IF;
  IF v_estado <> 'nuevo' THEN
    RAISE EXCEPTION 'estado_invalido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.interes_servir s
     SET estado = 'enviado', destino = p_destino, enviado_por = v_yo, enviado_at = now()
   WHERE s.id = p_id;

  RETURN jsonb_build_object('id', p_id, 'estado', 'enviado', 'destino', p_destino);
END;
$function$;

COMMENT ON FUNCTION public.interes_servir_enviar(uuid, text) IS
  'The Dream Team director sends a nuevo «Quiero servir» request to dps, estudiantes or ninos.';

REVOKE ALL ON FUNCTION public.interes_servir_enviar(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_servir_enviar(uuid, text) TO authenticated;

-- contactado / cerrar, shared by the two RPCs below (internal).
CREATE OR REPLACE FUNCTION public.interes_servir_marcar(p_id uuid, p_estado text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_dt boolean;
  v_destinos text[];
  v_s record;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  v_dt := public.interes_servir_es_director();
  v_destinos := public.interes_servir_destinos();
  IF NOT v_dt AND cardinality(v_destinos) = 0 THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  SELECT s.estado, s.destino, s.usuario_id INTO v_s FROM public.interes_servir s WHERE s.id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'solicitud_no_encontrada' USING ERRCODE = '22023';
  END IF;
  IF NOT (v_dt
          OR (coalesce(v_s.destino = ANY (v_destinos), false)
              AND EXISTS (SELECT 1
                            FROM public.usuario_campus mi
                            JOIN public.usuario_campus su ON su.campus_id = mi.campus_id
                           WHERE mi.usuario_id = v_yo AND su.usuario_id = v_s.usuario_id))) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  IF p_estado = 'contactado' THEN
    IF v_s.estado <> 'enviado' THEN
      RAISE EXCEPTION 'estado_invalido' USING ERRCODE = '22023';
    END IF;
    UPDATE public.interes_servir s
       SET estado = 'contactado', contactado_por = v_yo, contactado_at = now()
     WHERE s.id = p_id;
  ELSIF p_estado = 'cerrado' THEN
    IF v_s.estado = 'cerrado' THEN
      RAISE EXCEPTION 'estado_invalido' USING ERRCODE = '22023';
    END IF;
    UPDATE public.interes_servir s
       SET estado = 'cerrado', cerrado_por = v_yo, cerrado_at = now()
     WHERE s.id = p_id;
  ELSE
    RAISE EXCEPTION 'estado_invalido' USING ERRCODE = '22023';
  END IF;

  RETURN jsonb_build_object('id', p_id, 'estado', p_estado, 'destino', v_s.destino);
END;
$function$;

REVOKE ALL ON FUNCTION public.interes_servir_marcar(uuid, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.interes_servir_contactado(p_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT public.interes_servir_marcar(p_id, 'contactado');
$function$;

COMMENT ON FUNCTION public.interes_servir_contactado(uuid) IS
  'A leader of the request''s destino who shares a campus with the requester (or the Dream Team director) '
  'marks a sent «Quiero servir» request as contactado.';

REVOKE ALL ON FUNCTION public.interes_servir_contactado(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_servir_contactado(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.interes_servir_cerrar(p_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT public.interes_servir_marcar(p_id, 'cerrado');
$function$;

COMMENT ON FUNCTION public.interes_servir_cerrar(uuid) IS
  'A leader of the request''s destino who shares a campus with the requester (or the Dream Team director, '
  'also for a nuevo one) closes an open «Quiero servir» request.';

REVOKE ALL ON FUNCTION public.interes_servir_cerrar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.interes_servir_cerrar(uuid) TO authenticated;
