-- noqa: insert-into (every INSERT lives inside an RPC body; no data is written here)
-- Estudiantes: a parent registers their teen and the director de Estudiantes
-- of the ámbito approves it (odd/tasks/mis-hijos-unificado.md, T3, S3, L5).
--
-- Why:
--   S3 a teen registered by their parent stays pending until the director de
--      Estudiantes of the right scope approves it (not the group leader). Only
--      the team could register teens (estudiantes_visitante_crear) and there
--      was no pending state.
--   L5 the teen may already be in Estudiantes (registered by the team, not
--      linked to this parent): the director sees the possible match (name and
--      birth date) and links that student or creates a new one; the parent
--      never learns whether there was a match.
--
-- What (definer functions, empty search path, fully qualified names, the
-- caller resolved by ninos_usuario_actual()):
--   1. estudiantes_solicitudes_registro: one request per teen — the teen's
--      data of the visitor form (nombre, apellido, genero, fecha_nacimiento,
--      anio, telefono, cedula), the requesting parent (solicitante_id) with
--      their tipo_relacion (padre | tutor, S2), the campus and the ámbito of
--      the school year (the scale row (campus, anio, ámbito) must exist),
--      estado pendiente | aprobada | rechazada, motivo, decidido_por /
--      decidido_at and the resulting persona_id. At most one pending request
--      per parent, name key (dream_team_clave_nombre) and birth date. RLS on,
--      no policy, no client privilege: RPCs only.
--   2. estudiantes_registro_padre_autoridad(ámbito, campus) — internal: the
--      caller has level 3 (estudiantes_nivel_en_campus) on EVERY small-group
--      sub-área of the ámbito in the campus (the active ones and those of its
--      active groups there), as estudiantes_promocion_autoridad does for a
--      whole campus. A director de grupo with level 3 on Grupos de Chicas only
--      does not decide while the ámbito also has Grupos de Chicos; the ámbito
--      director, the Dirección de Estudiantes, the pastor of the campus and
--      the system admin do. A leader (level 1) and an entrenador (level 2)
--      never do; nobody does outside the campuses they see.
--   3. estudiantes_registro_padre_coincidencias(solicitud) — internal: people
--      already in Estudiantes of the request's campus (a ficha of that campus
--      or an active membership in a group of it), other than the parent, with
--      the same name key and birth date.
--   4. estudiantes_registro_padre_solicitar(p_datos jsonb, p_campus uuid
--      default null) → {id, estado: 'pendiente'}. The caller is an adult
--      (ninos_es_mayor_de_edad). p_datos: nombre, apellido, genero (Masculino
--      | Femenino), fecha_nacimiento, anio (a year of the campus scale),
--      telefono, cedula, tipo (padre | tutor, default padre). The teen is 11 to
--      17 years old on ninos_hoy(): no age range exists for Estudiantes, the
--      scale runs from 1er to 6to año of bachillerato, and 18 is the adult line
--      of ninos_es_mayor_de_edad. The campus: p_campus, which must be one of
--      the parent's usuario_campus; without it, the parent's only campus.
--      Nothing about existing people is checked or answered here (L5): the
--      answer is the same whether the teen exists or not, and a taken cédula
--      shows only to the director at approval.
--   5. estudiantes_registro_padre_pendientes(p_campus uuid default null) →
--      jsonb array of the pending requests the caller may decide (2), oldest
--      first, each with the teen's data, the parent (id, nombre, apellido,
--      telefono), the campus and ámbito, the active groups of that campus and
--      ámbito ({id, nombre, subarea}) and the possible matches (3) as {id,
--      nombre, apellido, fecha_nacimiento, grupo (their active group in the
--      campus or null), tiene_padre_o_tutor, restringido (the parent matches
--      an active custody restriction of that student, ninos_custodia_restringe:
--      the director can only reject, H1)}.
--   6. estudiantes_registro_padre_decidir(p_solicitud, p_aprobar, p_grupo
--      default null, p_motivo default null, p_existente default null) →
--      {id, estado, persona_id, creado, miembro_id}. Same authority (2).
--        rechazar: motivo required (up to 500); nothing else is written.
--        aprobar vinculando (p_existente, one of the matches (3)): only the
--          padre / tutor link (usuario1 = teen, usuario2 = parent, the
--          request's tipo); nothing when the pair is already linked as padre /
--          tutor (canonical or inverse 'hijo'); principal only when the teen
--          has no other principal representative link (as
--          estudiantes_representante_agregar). Refused when the parent matches
--          an active custody restriction of that teen.
--        aprobar creando: refused when the parent matches an active custody
--          restriction of any match (3) — a new student would be a duplicate
--          of the restricted one linked to them (H1). Otherwise as
--          estudiantes_visitante_crear does for a visitor —
--          the person (no account, estado_civil 'No especificado') with their
--          usuario_campus, the principal link to the parent and the ficha
--          (estudiantes_ficha_asegurar, the request's year); with p_grupo (an
--          active group of the request's campus and ámbito) also a visitante
--          membership from today (estudiantes_incorporar).
--      A decided request cannot be decided again.
--   EXECUTE on 4-6: authenticated only (not PUBLIC, not anon); 2 and 3:
--   service_role only.
--
-- Errors:
--   solicitar: sin_autoridad (42501) without a person or for a minor;
--     datos_invalidos (22023) for a payload that is not an object or a bad date
--     / year; nombre_y_apellido_requeridos, genero_requerido,
--     fecha_nacimiento_requerida, edad_fuera_de_rango, texto_muy_largo,
--     tipo_relacion_invalida, campus_requerido (several campuses, none given),
--     campus_invalido (not one of the parent's), anio_invalido (22023);
--     solicitud_duplicada (23505).
--   pendientes: sin_autoridad (42501) without a person, or when the caller
--     decides in no campus / ámbito (of p_campus when given).
--   decidir, in order: sin_autoridad (no person); datos_invalidos (p_aprobar
--     NULL); solicitud_no_encontrada; sin_autoridad (2); solicitud_decidida;
--     texto_muy_largo; rechazar: datos_invalidos (with p_grupo or p_existente),
--     motivo_requerido; aprobar: datos_invalidos (p_grupo with p_existente),
--     coincidencia_invalida, vinculo_restringido (42501; linking or creating),
--     relacion_existente (23505, the pair has another relation), grupo_invalido,
--     cedula_existente (23505), persona_en_otro_grupo (23505).
--
-- Blast radius: one new table and five new functions; no existing table,
-- function, policy or row changes.
--
-- Rollback (only while the table holds no real data):
--   DROP FUNCTION IF EXISTS public.estudiantes_registro_padre_decidir(uuid, boolean, uuid, text, uuid);
--   DROP FUNCTION IF EXISTS public.estudiantes_registro_padre_pendientes(uuid);
--   DROP FUNCTION IF EXISTS public.estudiantes_registro_padre_solicitar(jsonb, uuid);
--   DROP FUNCTION IF EXISTS public.estudiantes_registro_padre_coincidencias(uuid);
--   DROP FUNCTION IF EXISTS public.estudiantes_registro_padre_autoridad(uuid, uuid);
--   DROP TABLE IF EXISTS public.estudiantes_solicitudes_registro;

-- ── 1. the requests ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.estudiantes_solicitudes_registro (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitante_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  tipo_relacion text NOT NULL CHECK (tipo_relacion IN ('padre', 'tutor')),
  campus_id uuid NOT NULL REFERENCES public.campus(id),
  -- The Transit / Inside Out node of the school year.
  ambito_id uuid NOT NULL REFERENCES public.dream_team_equipos(id),
  nombre text NOT NULL CHECK (char_length(nombre) BETWEEN 1 AND 80),
  apellido text NOT NULL CHECK (char_length(apellido) BETWEEN 1 AND 80),
  genero text NOT NULL CHECK (genero IN ('Masculino', 'Femenino')),
  fecha_nacimiento date NOT NULL,
  anio smallint NOT NULL,
  telefono text CHECK (telefono IS NULL OR char_length(telefono) <= 80),
  cedula text CHECK (cedula IS NULL OR char_length(cedula) <= 80),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  motivo text CHECK (motivo IS NULL OR char_length(motivo) <= 500),
  decidido_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  decidido_at timestamptz,
  -- The teen created or linked on approval.
  persona_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (campus_id, anio, ambito_id) REFERENCES public.estudiantes_escala (campus_id, numero, ambito_id),
  CHECK ((estado = 'pendiente') = (decidido_at IS NULL))
);

COMMENT ON TABLE public.estudiantes_solicitudes_registro IS
  'A parent''s request to register their teen in Estudiantes (S3): pending until the director de Estudiantes of the '
  'ámbito approves (creating or linking the teen) or rejects it. RPCs only.';

-- One pending request per parent and teen (a double submit included).
CREATE UNIQUE INDEX IF NOT EXISTS estudiantes_solicitudes_registro_pendiente_uq
  ON public.estudiantes_solicitudes_registro (solicitante_id, public.dream_team_clave_nombre(nombre, apellido), fecha_nacimiento)
  WHERE estado = 'pendiente';

ALTER TABLE public.estudiantes_solicitudes_registro ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.estudiantes_solicitudes_registro FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estudiantes_solicitudes_registro TO service_role;

-- ── 2. who decides ───────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.estudiantes_registro_padre_autoridad(p_ambito_id uuid, p_campus_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  WITH subareas AS (
    SELECT s.id
      FROM public.dream_team_equipos s
     WHERE s.parent_equipo_id = p_ambito_id
       AND s.activo
       AND public.estudiantes_es_subarea_grupos(s.label)
    UNION
    SELECT g.subarea_id
      FROM public.estudiantes_grupos g
     WHERE g.campus_id = p_campus_id AND g.ambito_id = p_ambito_id AND g.activo
  )
  SELECT p_ambito_id IS NOT NULL AND p_campus_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM subareas)
     AND NOT EXISTS (SELECT 1 FROM subareas s WHERE public.estudiantes_nivel_en_campus(s.id, p_campus_id) < 3);
$$;

COMMENT ON FUNCTION public.estudiantes_registro_padre_autoridad(uuid, uuid) IS
  'Whether the caller decides parents'' registration requests of an ámbito in a campus (S3): level 3 on every '
  'small-group sub-área of the ámbito there.';

REVOKE ALL ON FUNCTION public.estudiantes_registro_padre_autoridad(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.estudiantes_registro_padre_autoridad(uuid, uuid) TO service_role;

-- ── 3. possible matches ──────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.estudiantes_registro_padre_coincidencias(p_solicitud_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT u.id
    FROM public.estudiantes_solicitudes_registro s
    JOIN public.usuarios u
      ON u.id IN (SELECT f.persona_id FROM public.estudiantes_fichas f WHERE f.campus_id = s.campus_id
                  UNION
                  SELECT m.persona_id
                    FROM public.estudiantes_grupo_miembros m
                    JOIN public.estudiantes_grupos g ON g.id = m.grupo_id
                   WHERE m.activo AND g.campus_id = s.campus_id)
   WHERE s.id = p_solicitud_id
     AND u.id <> s.solicitante_id
     AND u.fecha_nacimiento::date = s.fecha_nacimiento
     AND public.dream_team_clave_nombre(u.nombre, u.apellido) = public.dream_team_clave_nombre(s.nombre, s.apellido);
$$;

COMMENT ON FUNCTION public.estudiantes_registro_padre_coincidencias(uuid) IS
  'People already in Estudiantes of a request''s campus (ficha or active membership) with the same name key and '
  'birth date, other than the parent (L5).';

REVOKE ALL ON FUNCTION public.estudiantes_registro_padre_coincidencias(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.estudiantes_registro_padre_coincidencias(uuid) TO service_role;

-- ── 4. the parent asks ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.estudiantes_registro_padre_solicitar(p_datos jsonb, p_campus uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_nombre text;
  v_apellido text;
  v_genero text;
  v_telefono text;
  v_cedula text;
  v_tipo text;
  v_nac date;
  v_anio integer;
  v_campus uuid;
  v_campus_n integer;
  v_ambito uuid;
  v_hoy date := public.ninos_hoy();
  v_id uuid;
BEGIN
  IF v_yo IS NULL OR NOT public.ninos_es_mayor_de_edad(v_yo) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_datos IS NULL OR jsonb_typeof(p_datos) <> 'object' THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END IF;

  -- The teen: the fields of estudiantes_visitante_crear.
  v_nombre := public.ninos_texto(p_datos, 'nombre');
  v_apellido := public.ninos_texto(p_datos, 'apellido');
  IF v_nombre IS NULL OR v_apellido IS NULL THEN
    RAISE EXCEPTION 'nombre_y_apellido_requeridos' USING ERRCODE = '22023';
  END IF;
  v_genero := public.ninos_texto(p_datos, 'genero');
  IF v_genero IS NULL OR v_genero NOT IN ('Masculino', 'Femenino') THEN
    RAISE EXCEPTION 'genero_requerido' USING ERRCODE = '22023';
  END IF;
  v_telefono := public.ninos_texto(p_datos, 'telefono');
  v_cedula := public.ninos_texto(p_datos, 'cedula');
  IF greatest(length(v_nombre), length(v_apellido), length(coalesce(v_telefono, '')),
              length(coalesce(v_cedula, ''))) > 80 THEN
    RAISE EXCEPTION 'texto_muy_largo' USING ERRCODE = '22023';
  END IF;
  v_tipo := coalesce(public.ninos_texto(p_datos, 'tipo'), 'padre');
  IF v_tipo NOT IN ('padre', 'tutor') THEN
    RAISE EXCEPTION 'tipo_relacion_invalida' USING ERRCODE = '22023';
  END IF;
  BEGIN
    v_nac := public.ninos_texto(p_datos, 'fecha_nacimiento')::date;
    v_anio := public.ninos_texto(p_datos, 'anio')::integer;
  EXCEPTION
    WHEN invalid_text_representation OR datetime_field_overflow OR invalid_datetime_format
         OR numeric_value_out_of_range THEN
      RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END;
  IF v_nac IS NULL THEN
    RAISE EXCEPTION 'fecha_nacimiento_requerida' USING ERRCODE = '22023';
  END IF;
  -- 11 to 17 years old: from 1er año of bachillerato to the adult line (18).
  IF v_nac > (v_hoy - interval '11 years')::date OR v_nac <= (v_hoy - interval '18 years')::date THEN
    RAISE EXCEPTION 'edad_fuera_de_rango' USING ERRCODE = '22023';
  END IF;

  -- The campus: one of the parent's.
  IF p_campus IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.usuario_campus uc WHERE uc.usuario_id = v_yo AND uc.campus_id = p_campus) THEN
      RAISE EXCEPTION 'campus_invalido' USING ERRCODE = '22023';
    END IF;
    v_campus := p_campus;
  ELSE
    SELECT (array_agg(uc.campus_id))[1], count(*) INTO v_campus, v_campus_n
      FROM public.usuario_campus uc WHERE uc.usuario_id = v_yo;
    IF v_campus_n = 0 THEN
      RAISE EXCEPTION 'campus_invalido' USING ERRCODE = '22023';
    ELSIF v_campus_n > 1 THEN
      RAISE EXCEPTION 'campus_requerido' USING ERRCODE = '22023';
    END IF;
  END IF;

  -- The school year sets the ámbito (Transit / Inside Out).
  SELECT e.ambito_id INTO v_ambito
    FROM public.estudiantes_escala e
   WHERE e.campus_id = v_campus AND e.numero = v_anio;
  IF v_ambito IS NULL THEN
    RAISE EXCEPTION 'anio_invalido' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.estudiantes_solicitudes_registro s
              WHERE s.solicitante_id = v_yo AND s.estado = 'pendiente' AND s.fecha_nacimiento = v_nac
                AND public.dream_team_clave_nombre(s.nombre, s.apellido)
                    = public.dream_team_clave_nombre(v_nombre, v_apellido)) THEN
    RAISE EXCEPTION 'solicitud_duplicada' USING ERRCODE = '23505';
  END IF;

  BEGIN
    INSERT INTO public.estudiantes_solicitudes_registro
      (solicitante_id, tipo_relacion, campus_id, ambito_id, nombre, apellido, genero, fecha_nacimiento, anio,
       telefono, cedula)
    VALUES (v_yo, v_tipo, v_campus, v_ambito, v_nombre, v_apellido, v_genero, v_nac, v_anio, v_telefono, v_cedula)
    RETURNING id INTO v_id;
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'solicitud_duplicada' USING ERRCODE = '23505';
  END;

  -- The same answer whether the teen already exists or not (L5).
  RETURN jsonb_build_object('id', v_id, 'estado', 'pendiente');
END;
$$;

COMMENT ON FUNCTION public.estudiantes_registro_padre_solicitar(jsonb, uuid) IS
  'An adult asks to register their teen in Estudiantes (S3): stays pending for the director de Estudiantes of the '
  'ámbito. p_datos: nombre, apellido, genero (Masculino | Femenino), fecha_nacimiento (11 to 17 years old), anio (of '
  'the campus scale), telefono, cedula, tipo (padre | tutor, default padre). p_campus: one of the caller''s campuses; '
  'default their only one. Returns {id, estado}, the same whether the teen exists or not (L5). Errors: see the '
  'migration header.';

REVOKE ALL ON FUNCTION public.estudiantes_registro_padre_solicitar(jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estudiantes_registro_padre_solicitar(jsonb, uuid) TO authenticated;

-- ── 5. the director's inbox ──────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.estudiantes_registro_padre_pendientes(p_campus uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
BEGIN
  IF v_yo IS NULL OR NOT EXISTS (
    SELECT 1
      FROM (SELECT DISTINCT e.campus_id, e.ambito_id
              FROM public.estudiantes_escala e
              JOIN public.campus c ON c.id = e.campus_id AND c.activo
             WHERE p_campus IS NULL OR e.campus_id = p_campus) x
     WHERE public.estudiantes_registro_padre_autoridad(x.ambito_id, x.campus_id)
  ) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', s.id,
             'nombre', s.nombre,
             'apellido', s.apellido,
             'genero', s.genero,
             'fecha_nacimiento', s.fecha_nacimiento,
             'anio', s.anio,
             'anio_etiqueta', e.etiqueta,
             'telefono', s.telefono,
             'cedula', s.cedula,
             'tipo_relacion', s.tipo_relacion,
             'created_at', s.created_at,
             'campus_id', s.campus_id,
             'campus', c.nombre,
             'ambito_id', s.ambito_id,
             'ambito', a.label,
             'solicitante', jsonb_build_object('id', p.id, 'nombre', p.nombre, 'apellido', p.apellido,
                                               'telefono', p.telefono),
             'grupos', (
               SELECT coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nombre', g.nombre, 'subarea', sa.label)
                                         ORDER BY g.nombre, g.id), '[]'::jsonb)
                 FROM public.estudiantes_grupos g
                 JOIN public.dream_team_equipos sa ON sa.id = g.subarea_id
                WHERE g.campus_id = s.campus_id AND g.ambito_id = s.ambito_id AND g.activo),
             'coincidencias', (
               SELECT coalesce(jsonb_agg(jsonb_build_object(
                        'id', u.id, 'nombre', u.nombre, 'apellido', u.apellido,
                        'fecha_nacimiento', u.fecha_nacimiento::date,
                        'grupo', (SELECT g.nombre
                                    FROM public.estudiantes_grupo_miembros m
                                    JOIN public.estudiantes_grupos g ON g.id = m.grupo_id
                                   WHERE m.persona_id = u.id AND m.activo AND g.campus_id = s.campus_id
                                   ORDER BY g.nombre LIMIT 1),
                        'tiene_padre_o_tutor', EXISTS (
                          SELECT 1 FROM public.relaciones_usuarios r
                           WHERE (r.usuario1_id = u.id AND r.tipo_relacion IN ('padre', 'tutor'))
                              OR (r.usuario2_id = u.id AND r.tipo_relacion = 'hijo')),
                        -- H1: the parent is restricted from this student; decidir refuses linking and creating.
                        'restringido', public.ninos_custodia_restringe(u.id, s.solicitante_id))
                        ORDER BY u.apellido, u.nombre, u.id), '[]'::jsonb)
                 FROM public.usuarios u
                WHERE u.id IN (SELECT public.estudiantes_registro_padre_coincidencias(s.id))))
             ORDER BY s.created_at, s.id), '[]'::jsonb)
      FROM public.estudiantes_solicitudes_registro s
      JOIN public.campus c ON c.id = s.campus_id
      JOIN public.dream_team_equipos a ON a.id = s.ambito_id
      JOIN public.estudiantes_escala e ON e.campus_id = s.campus_id AND e.numero = s.anio
      JOIN public.usuarios p ON p.id = s.solicitante_id
     WHERE s.estado = 'pendiente'
       AND (p_campus IS NULL OR s.campus_id = p_campus)
       AND public.estudiantes_registro_padre_autoridad(s.ambito_id, s.campus_id));
END;
$$;

COMMENT ON FUNCTION public.estudiantes_registro_padre_pendientes(uuid) IS
  'Pending teen registration requests the caller decides (S3: level 3 on every small-group sub-área of the ámbito in '
  'the campus), oldest first, with the parent, the groups of the campus and ámbito and the possible existing matches '
  '(L5; restringido when the parent matches a custody restriction of one, H1). p_campus narrows to one campus. '
  'sin_autoridad when the caller decides nowhere.';

REVOKE ALL ON FUNCTION public.estudiantes_registro_padre_pendientes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estudiantes_registro_padre_pendientes(uuid) TO authenticated;

-- ── 6. the director decides ──────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.estudiantes_registro_padre_decidir(
  p_solicitud uuid,
  p_aprobar boolean,
  p_grupo uuid DEFAULT NULL,
  p_motivo text DEFAULT NULL,
  p_existente uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yo uuid := public.ninos_usuario_actual();
  v_s public.estudiantes_solicitudes_registro%ROWTYPE;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_persona uuid;
  v_miembro uuid;
  v_creado boolean := false;
  v_principal boolean;
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF p_aprobar IS NULL THEN
    RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_s FROM public.estudiantes_solicitudes_registro s WHERE s.id = p_solicitud FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'solicitud_no_encontrada' USING ERRCODE = '22023';
  END IF;
  IF NOT public.estudiantes_registro_padre_autoridad(v_s.ambito_id, v_s.campus_id) THEN
    RAISE EXCEPTION 'sin_autoridad' USING ERRCODE = '42501';
  END IF;
  IF v_s.estado <> 'pendiente' THEN
    RAISE EXCEPTION 'solicitud_decidida' USING ERRCODE = '22023';
  END IF;
  IF length(v_motivo) > 500 THEN
    RAISE EXCEPTION 'texto_muy_largo' USING ERRCODE = '22023';
  END IF;

  IF NOT p_aprobar THEN
    IF p_grupo IS NOT NULL OR p_existente IS NOT NULL THEN
      RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
    END IF;
    IF v_motivo IS NULL THEN
      RAISE EXCEPTION 'motivo_requerido' USING ERRCODE = '22023';
    END IF;
    UPDATE public.estudiantes_solicitudes_registro
       SET estado = 'rechazada', motivo = v_motivo, decidido_por = v_yo, decidido_at = now()
     WHERE id = v_s.id;
    RETURN jsonb_build_object('id', v_s.id, 'estado', 'rechazada', 'persona_id', NULL, 'creado', false,
                              'miembro_id', NULL);
  END IF;

  IF p_existente IS NOT NULL THEN
    -- Link the student who is already in Estudiantes (L5).
    IF p_grupo IS NOT NULL THEN
      RAISE EXCEPTION 'datos_invalidos' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.estudiantes_registro_padre_coincidencias(v_s.id) c(id) WHERE c.id = p_existente) THEN
      RAISE EXCEPTION 'coincidencia_invalida' USING ERRCODE = '22023';
    END IF;
    IF public.ninos_custodia_restringe(p_existente, v_s.solicitante_id) THEN
      RAISE EXCEPTION 'vinculo_restringido' USING ERRCODE = '42501';
    END IF;
    -- One change at a time per student (as estudiantes_representante_agregar).
    PERFORM 1 FROM public.usuarios u WHERE u.id = p_existente FOR NO KEY UPDATE;
    IF EXISTS (
      SELECT 1 FROM public.relaciones_usuarios r
       WHERE ((r.usuario1_id = p_existente AND r.usuario2_id = v_s.solicitante_id)
              OR (r.usuario1_id = v_s.solicitante_id AND r.usuario2_id = p_existente))
         AND NOT ((r.usuario1_id = p_existente AND r.tipo_relacion IN ('padre', 'tutor'))
                  OR (r.usuario1_id = v_s.solicitante_id AND r.tipo_relacion = 'hijo'))
    ) THEN
      RAISE EXCEPTION 'relacion_existente' USING ERRCODE = '23505';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.relaciones_usuarios r
       WHERE (r.usuario1_id = p_existente AND r.usuario2_id = v_s.solicitante_id)
          OR (r.usuario1_id = v_s.solicitante_id AND r.usuario2_id = p_existente)
    ) THEN
      v_principal := NOT EXISTS (
        SELECT 1 FROM public.relaciones_usuarios r
         WHERE r.es_principal
           AND ((r.usuario1_id = p_existente
                 AND r.tipo_relacion IN ('padre', 'tutor', 'abuelo', 'tio', 'hermano', 'otro_familiar'))
                OR (r.usuario2_id = p_existente AND r.tipo_relacion = 'hijo')));
      INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion, es_principal)
      VALUES (p_existente, v_s.solicitante_id, v_s.tipo_relacion::public.enum_tipo_relacion, v_principal);
    END IF;
    v_persona := p_existente;
  ELSE
    -- H1: a parent restricted from a listed match gets no new student either (it would be a duplicate of that
    -- student linked to them).
    IF EXISTS (SELECT 1 FROM public.estudiantes_registro_padre_coincidencias(v_s.id) c(id)
                WHERE public.ninos_custodia_restringe(c.id, v_s.solicitante_id)) THEN
      RAISE EXCEPTION 'vinculo_restringido' USING ERRCODE = '42501';
    END IF;
    -- Create the teen as estudiantes_visitante_crear does for a visitor.
    IF p_grupo IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.estudiantes_grupos g
       WHERE g.id = p_grupo AND g.activo AND g.campus_id = v_s.campus_id AND g.ambito_id = v_s.ambito_id
    ) THEN
      RAISE EXCEPTION 'grupo_invalido' USING ERRCODE = '22023';
    END IF;
    IF v_s.cedula IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.usuarios u
       WHERE u.cedula = public.normalizar_cedula_ve(v_s.cedula)
          OR public.normalizar_cedula_ve(u.cedula) = public.normalizar_cedula_ve(v_s.cedula)
    ) THEN
      RAISE EXCEPTION 'cedula_existente' USING ERRCODE = '23505';
    END IF;
    BEGIN
      INSERT INTO public.usuarios (nombre, apellido, genero, estado_civil, fecha_nacimiento, telefono, cedula)
      VALUES (v_s.nombre, v_s.apellido, v_s.genero::public.enum_genero, 'No especificado', v_s.fecha_nacimiento,
              v_s.telefono, v_s.cedula)
      RETURNING id INTO v_persona;
    EXCEPTION
      WHEN unique_violation THEN
        RAISE EXCEPTION 'cedula_existente' USING ERRCODE = '23505';
    END;
    INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
    VALUES (v_persona, v_s.campus_id, true);
    INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion, es_principal)
    VALUES (v_persona, v_s.solicitante_id, v_s.tipo_relacion::public.enum_tipo_relacion, true);
    PERFORM public.estudiantes_ficha_asegurar(v_persona, v_s.campus_id, v_s.anio, v_yo);
    IF p_grupo IS NOT NULL THEN
      v_miembro := public.estudiantes_incorporar(p_grupo, v_persona, 'visitante', public.ninos_hoy(), v_yo);
    END IF;
    v_creado := true;
  END IF;

  UPDATE public.estudiantes_solicitudes_registro
     SET estado = 'aprobada', motivo = v_motivo, decidido_por = v_yo, decidido_at = now(), persona_id = v_persona
   WHERE id = v_s.id;

  RETURN jsonb_build_object('id', v_s.id, 'estado', 'aprobada', 'persona_id', v_persona, 'creado', v_creado,
                            'miembro_id', v_miembro);
END;
$$;

COMMENT ON FUNCTION public.estudiantes_registro_padre_decidir(uuid, boolean, uuid, text, uuid) IS
  'The director de Estudiantes decides a parent''s teen registration request (S3, L5): reject with a motivo; approve '
  'linking p_existente (one of the request''s matches: only the padre / tutor link, idempotent); or approve creating '
  'the teen as estudiantes_visitante_crear (person, campus, link to the parent, ficha; with p_grupo also a visitante '
  'membership). Both refused (vinculo_restringido) when the parent matches a custody restriction of a match (H1). '
  'Returns {id, estado, persona_id, creado, miembro_id}. A decided request cannot be decided again. '
  'Errors: see the migration header.';

REVOKE ALL ON FUNCTION public.estudiantes_registro_padre_decidir(uuid, boolean, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estudiantes_registro_padre_decidir(uuid, boolean, uuid, text, uuid) TO authenticated;
