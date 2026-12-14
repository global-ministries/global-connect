-- T0 (odd/tasks/gdv-lider-miembro.md, S5, L3) — a former member of a Grupo
-- de Vida, or a member who is not Líder of a group that is over, gets only the
-- group's summary from obtener_detalle_grupo, migration
-- 20261208170000_gdv_ex_miembro_resumen.sql.
--
-- Covers:
--   a. A former Miembro (fecha_salida set) gets every key of the answer, with
--      direccion, notas_privadas, dia_reunion and hora_reunion null, and
--      miembros = the current Líderes only, with id, nombre, apellido and rol;
--      no email or phone of anybody anywhere in the answer. id, nombre,
--      segmento, temporada, activo, rol_en_grupo and puede_gestionar_miembros
--      are what the previous function returned. The previous function gave
--      that person the address and the contacts (the leak).
--   b. A Miembro whose estado is 'inactivo' gets the same summary.
--   c. Admin, pastor, the current Líder, Colíder and Miembro, the former
--      Líder (a past Líder row keeps everything, L3) and the director de etapa
--      assigned to the group (who also has a past membership row) get exactly
--      what the previous function returns (jsonb equality), which includes
--      the address and the members' email and phone.
--   f. A group that is over (L3; estado_temporal 'pasado' of
--      obtener_grupos_para_usuario, or eliminado), rows without fecha_salida:
--      the Miembro and the Colíder of a group whose temporada ended, the
--      Miembro of an inactive group and of an eliminado group get the summary;
--      the Líder of each of those groups and the admin get the previous answer.
--   d. A person with no link to the group gets NULL; the identity guard still
--      returns NULL for another person's p_auth_id.
--   e. Same signature; definer, stable, empty search_path; authenticated and
--      service_role execute, anon and PUBLIC do not; anon gets 42501.
--
-- "The previous function" is pg_temp.detalle_anterior, a copy of
-- obtener_detalle_grupo from 20261002100000_definer_identidad_lecturas_grupos.sql
-- (only the name and SECURITY DEFINER differ; it runs as the connection role,
-- so it reads the same rows).
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. The real function is called
-- under SET LOCAL ROLE authenticated with request.jwt.claim.sub set to the
-- fixture auth id. Before the migration cases a, b and f1-f4 fail (RED).
--
-- People (usuario n = auth n, fictitious "ZZ Ex"):
--   1 ADM admin            2 PA pastor
--   3 DE  director_etapa of S1, assigned to G1, past Miembro row in G1
--   4 LID Líder of G1, G2, G3 and G4
--   5 COL Colíder of G1 and G2
--   6 MIE Miembro of G1, G2, G3 and G4
--   7 EXM Miembro of G1 who left (fecha_salida)
--   8 EXL Líder of G1 who left (fecha_salida)
--   9 INA Miembro of G1 with estado 'inactivo' and no fecha_salida
--   10 NADA no link to G1
-- Groups in segment S1, all with the same host address, private notes, day
-- and hour: G1 active in a running temporada; G2 active in a temporada that
-- ended (2000-2001, finalizada); G3 inactive and G4 eliminado, both in the
-- running temporada. Only G1 has rows with fecha_salida or estado inactivo.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ex_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_ex_ctx (k text PRIMARY KEY, v jsonb) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ex_failures(case_name) VALUES (p_case || ': ' || p_detail);
$$;

CREATE OR REPLACE FUNCTION pg_temp.assert_eq(p_case text, p_sql text, p_expected text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_actual text;
BEGIN
  EXECUTE p_sql INTO v_actual;
  IF v_actual IS DISTINCT FROM p_expected THEN
    PERFORM pg_temp.fail(p_case, 'expected ' || coalesce(p_expected, 'NULL') || ', got ' || coalesce(v_actual, 'NULL'));
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail(p_case, 'expected ' || coalesce(p_expected, 'NULL') || ', got error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('e7a50000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a501' WHEN 'us' THEN 'a502' WHEN 'gr' THEN 'a503'
                       WHEN 'sg' THEN 'a504' WHEN 'te' THEN 'a505' WHEN 'sl' THEN 'a506'
                       WHEN 'di' THEN 'a507' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

-- The fixture tag of a usuario id.
CREATE OR REPLACE FUNCTION pg_temp.tag(p_id text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT u.apellido FROM public.usuarios u WHERE u.id::text = p_id), p_id);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_key text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT v FROM t_ex_ctx WHERE k = p_key;
$$;

-- Previous obtener_detalle_grupo (reference for "the same as today").
CREATE OR REPLACE FUNCTION pg_temp.detalle_anterior(p_auth_id uuid, p_grupo_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  -- auth.role() uses the legacy per-claim request.jwt.claim.role when it is
  -- set and otherwise the role inside the JSON request.jwt.claims, so both
  -- PostgREST generations are covered.
  v_request_role text := auth.role();
  internal_user_id uuid;
  is_superior boolean := false;
  result jsonb;
BEGIN
  -- The caller is the person in the session; only service_role may act for
  -- somebody else.
  IF coalesce(v_request_role, '') <> 'service_role'
     AND (auth.uid() IS NULL OR p_auth_id IS DISTINCT FROM auth.uid()) THEN
    RETURN NULL;
  END IF;

  -- Mapear auth_id al id interno del usuario
  IF p_auth_id IS NOT NULL THEN
    SELECT u.id INTO internal_user_id FROM public.usuarios u WHERE u.auth_id = p_auth_id;
    IF internal_user_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.usuario_roles ur
        JOIN public.roles_sistema rs ON ur.rol_id = rs.id
        WHERE ur.usuario_id = internal_user_id AND rs.nombre_interno IN ('admin','pastor','director-general')
      ) INTO is_superior;
    END IF;
  END IF;

  -- Validación de visibilidad
  IF NOT (is_superior OR public.puede_ver_grupo(internal_user_id, p_grupo_id) = true) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'id', g.id,
    'nombre', g.nombre,
    'segmento_id', g.segmento_id,
    'temporada_id', g.temporada_id,
    'segmento_nombre', s.nombre,
    'temporada_nombre', t.nombre,
    'dia_reunion', g.dia_reunion,
    'hora_reunion', g.hora_reunion,
    'activo', g.activo,
    'notas_privadas', g.notas_privadas,
    'direccion', CASE WHEN d.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', d.id,
      'calle', d.calle,
      'barrio', d.barrio,
      'codigo_postal', d.codigo_postal,
      'referencia', d.referencia,
      'latitud', d.latitud,
      'longitud', d.longitud,
      'parroquia', CASE WHEN pa.id IS NULL THEN NULL ELSE jsonb_build_object('id', pa.id, 'nombre', pa.nombre) END
    ) END,
    'miembros', COALESCE(miembros_data.lista, '[]'::jsonb),
    'puede_gestionar_miembros', public.puede_gestionar_miembros(p_auth_id, p_grupo_id),
    'rol_en_grupo', (
      SELECT gm.rol FROM public.grupo_miembros gm
      WHERE gm.grupo_id = g.id AND gm.usuario_id = internal_user_id
        AND gm.fecha_salida IS NULL
      LIMIT 1
    )
  )
  INTO result
  FROM public.grupos g
  LEFT JOIN public.segmentos s ON s.id = g.segmento_id
  LEFT JOIN public.temporadas t ON t.id = g.temporada_id
  LEFT JOIN public.direcciones d ON d.id = g.direccion_anfitrion_id
  LEFT JOIN public.parroquias pa ON pa.id = d.parroquia_id
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', u.id,
        'nombre', u.nombre,
        'apellido', u.apellido,
        'email', u.email,
        'telefono', u.telefono,
        'rol', gm.rol,
        'foto_perfil_url', u.foto_perfil_url
      )
      ORDER BY 
        CASE WHEN gm.rol = 'Líder' THEN 1 
             WHEN gm.rol = 'Colíder' THEN 2 
             ELSE 3 END,
        COALESCE(
          LEAST(u.id, (
            SELECT CASE 
              WHEN ru.usuario1_id = u.id THEN ru.usuario2_id 
              ELSE ru.usuario1_id 
            END
            FROM public.relaciones_usuarios ru
            WHERE ru.tipo_relacion = 'conyuge'
              AND (ru.usuario1_id = u.id OR ru.usuario2_id = u.id)
              AND EXISTS (
                SELECT 1 FROM public.grupo_miembros gm2
                WHERE gm2.grupo_id = g.id
                  AND gm2.fecha_salida IS NULL
                  AND gm2.usuario_id = CASE 
                    WHEN ru.usuario1_id = u.id THEN ru.usuario2_id 
                    ELSE ru.usuario1_id 
                  END
              )
            LIMIT 1
          )),
          u.id
        ),
        CASE WHEN u.genero = 'Masculino' THEN 1 
             WHEN u.genero = 'Femenino' THEN 2 
             ELSE 3 END,
        u.nombre, 
        u.apellido
    ) AS lista
    FROM public.grupo_miembros gm
    JOIN public.usuarios u ON u.id = gm.usuario_id
    WHERE gm.grupo_id = g.id
      AND gm.fecha_salida IS NULL
  ) miembros_data ON TRUE
  WHERE g.id = p_grupo_id;

  RETURN result;
END;
$function$;

-- With the session of person p_n, keeps under 'nuevo:<k>' what
-- public.obtener_detalle_grupo(p_auth of p_n_auth, group p_g) returns as
-- authenticated, and under 'viejo:<k>' what the previous function returns;
-- k = '<n>' for G1, 'G<g>:<n>' for another group, plus '>' || p_n_auth when
-- set. An error is a failure.
CREATE OR REPLACE FUNCTION pg_temp.capturar(p_n int, p_n_auth int DEFAULT NULL, p_g int DEFAULT 1)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_auth uuid := pg_temp.id('au', coalesce(p_n_auth, p_n));
  v_grupo uuid := pg_temp.id('gr', p_g);
  v_nuevo jsonb;
  v_viejo jsonb;
  v_sufijo text := CASE WHEN p_g = 1 THEN '' ELSE 'G' || p_g || ':' END
                   || p_n || CASE WHEN p_n_auth IS NULL THEN '' ELSE '>' || p_n_auth END;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  v_nuevo := public.obtener_detalle_grupo(v_auth, v_grupo);
  RESET ROLE;
  v_viejo := pg_temp.detalle_anterior(v_auth, v_grupo);
  INSERT INTO t_ex_ctx (k, v) VALUES ('nuevo:' || v_sufijo, v_nuevo), ('viejo:' || v_sufijo, v_viejo);
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    PERFORM pg_temp.fail('call ' || v_sufijo, 'unexpected error ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

-- Keys of an answer, sorted.
CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(p) k;
$$;

-- The members of an answer as tags, in the answer's order.
CREATE OR REPLACE FUNCTION pg_temp.miembros(p jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(pg_temp.tag(m ->> 'id'), ',' ORDER BY o), '')
    FROM jsonb_array_elements(p -> 'miembros') WITH ORDINALITY AS q(m, o);
$$;

-- Every key of every member of an answer, sorted.
CREATE OR REPLACE FUNCTION pg_temp.claves_miembros(p jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(DISTINCT k, ',' ORDER BY k), '')
    FROM jsonb_array_elements(p -> 'miembros') m, jsonb_object_keys(m) k;
$$;

-- The summary checks of one person: hidden keys, leaders only, no contact
-- anywhere, the remaining keys as before.
CREATE OR REPLACE FUNCTION pg_temp.resumen(p_case text, p_k text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_nuevo jsonb := pg_temp.ctx('nuevo:' || p_k);
  v_viejo jsonb := pg_temp.ctx('viejo:' || p_k);
BEGIN
  PERFORM pg_temp.assert_eq(p_case || '1: the same keys as the full answer',
    format('SELECT pg_temp.claves(%L::jsonb)', v_nuevo), pg_temp.claves(v_viejo));
  PERFORM pg_temp.assert_eq(p_case || '2: no address, notes, day or hour',
    format($q$SELECT concat_ws('|', jsonb_typeof(%1$L::jsonb -> 'direccion'), jsonb_typeof(%1$L::jsonb -> 'notas_privadas'),
                               jsonb_typeof(%1$L::jsonb -> 'dia_reunion'), jsonb_typeof(%1$L::jsonb -> 'hora_reunion'))$q$, v_nuevo),
    'null|null|null|null');
  PERFORM pg_temp.assert_eq(p_case || '3: of the members, only the current Líder, by name',
    format('SELECT pg_temp.miembros(%1$L::jsonb) || '' / '' || pg_temp.claves_miembros(%1$L::jsonb)', v_nuevo),
    'LID / apellido,id,nombre,rol');
  PERFORM pg_temp.assert_eq(p_case || '4: no email, phone or street anywhere in the answer',
    format($q$SELECT concat_ws('|', strpos(%1$L, 'example.test'), strpos(%1$L, '4141230'), strpos(%1$L, 'ZZ Ex Calle'), strpos(%1$L, 'ZZ Ex notas'))$q$, v_nuevo::text),
    '0|0|0|0');
  PERFORM pg_temp.assert_eq(p_case || '5: name, segmento, temporada, activo and the caller fields as before',
    format($q$SELECT %1$L::jsonb - ARRAY['direccion', 'notas_privadas', 'dia_reunion', 'hora_reunion', 'miembros']
                 = %2$L::jsonb - ARRAY['direccion', 'notas_privadas', 'dia_reunion', 'hora_reunion', 'miembros']$q$, v_nuevo, v_viejo),
    'true');
END;
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-ex-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 10) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, telefono, estado_civil, genero)
SELECT pg_temp.id('us', p.n), pg_temp.id('au', p.n), 'ZZ Ex', p.tag, 'zz-ex-' || p.n || '@example.test',
       '+58414123' || lpad(p.n::text, 4, '0'), 'Soltero', 'Femenino'
  FROM (VALUES (1, 'ADM'), (2, 'PA'), (3, 'DE'), (4, 'LID'), (5, 'COL'), (6, 'MIE'),
               (7, 'EXM'), (8, 'EXL'), (9, 'INA'), (10, 'NADA')) AS p(n, tag);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 1), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 2), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'pastor';

INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Ex Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Ex Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa'),
  (pg_temp.id('te', 2), 'ZZ Ex Temporada pasada', DATE '2000-01-01', DATE '2001-12-31', false, 'finalizada');
INSERT INTO public.direcciones (id, calle, barrio, referencia, latitud, longitud) VALUES
  (pg_temp.id('di', 1), 'ZZ Ex Calle 1', 'ZZ Ex Barrio', 'ZZ Ex portón azul', 10.4806, -66.9036);
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado,
                           direccion_anfitrion_id, notas_privadas, dia_reunion, hora_reunion) VALUES
  (pg_temp.id('gr', 1), 'ZZ Ex G1', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', false,
   pg_temp.id('di', 1), 'ZZ Ex notas privadas', 'Martes', '19:30'),
  (pg_temp.id('gr', 2), 'ZZ Ex G2', pg_temp.id('te', 2), pg_temp.id('sg', 1), true, 'aprobado', false,
   pg_temp.id('di', 1), 'ZZ Ex notas privadas', 'Martes', '19:30'),
  (pg_temp.id('gr', 3), 'ZZ Ex G3', pg_temp.id('te', 1), pg_temp.id('sg', 1), false, 'aprobado', false,
   pg_temp.id('di', 1), 'ZZ Ex notas privadas', 'Martes', '19:30'),
  (pg_temp.id('gr', 4), 'ZZ Ex G4', pg_temp.id('te', 1), pg_temp.id('sg', 1), true, 'aprobado', true,
   pg_temp.id('di', 1), 'ZZ Ex notas privadas', 'Martes', '19:30');

-- The director de etapa of S1 (the phase-1 trigger gives director-etapa),
-- assigned to G1.
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 3), pg_temp.id('sg', 1), pg_temp.id('us', 3), 'director_etapa');
INSERT INTO public.director_etapa_grupos (grupo_id, director_etapa_id) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('sl', 3));

INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_salida)
SELECT pg_temp.id('gr', 1), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, m.estado, m.salida
  FROM (VALUES (3, 'Miembro', 'activo', now() - interval '400 days'),
               (4, 'Líder', 'activo', NULL::timestamptz),
               (5, 'Colíder', 'activo', NULL),
               (6, 'Miembro', 'activo', NULL),
               (7, 'Miembro', 'activo', now() - interval '30 days'),
               (8, 'Líder', 'activo', now() - interval '30 days'),
               (9, 'Miembro', 'inactivo', NULL)) AS m(u, rol, estado, salida);

-- Groups that are over: every row current (no fecha_salida, estado activo).
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, 'activo'
  FROM (VALUES (2, 4, 'Líder'), (2, 5, 'Colíder'), (2, 6, 'Miembro'),
               (3, 4, 'Líder'), (3, 6, 'Miembro'),
               (4, 4, 'Líder'), (4, 6, 'Miembro')) AS m(g, u, rol);

SELECT pg_temp.assert_eq('fixture: G1 memberships as person:rol:estado:left',
  $q$SELECT string_agg(pg_temp.tag(gm.usuario_id::text) || ':' || gm.rol || ':' || coalesce(gm.estado, '-') || ':' || (gm.fecha_salida IS NOT NULL),
                       ' ' ORDER BY pg_temp.tag(gm.usuario_id::text) COLLATE "C")
       FROM public.grupo_miembros gm WHERE gm.grupo_id = pg_temp.id('gr', 1)$q$,
  'COL:Colíder:activo:false DE:Miembro:activo:true EXL:Líder:activo:true EXM:Miembro:activo:true '
  || 'INA:Miembro:inactivo:false LID:Líder:activo:false MIE:Miembro:activo:false');
SELECT pg_temp.assert_eq('fixture: G2-G4 as group:activo:eliminado:temporada ended',
  $q$SELECT string_agg(g.nombre || ':' || g.activo || ':' || g.eliminado || ':' || (t.fecha_fin < CURRENT_DATE), ' ' ORDER BY g.nombre)
       FROM public.grupos g JOIN public.temporadas t ON t.id = g.temporada_id
      WHERE g.id IN (pg_temp.id('gr', 2), pg_temp.id('gr', 3), pg_temp.id('gr', 4))$q$,
  'ZZ Ex G2:true:false:true ZZ Ex G3:false:false:false ZZ Ex G4:true:true:false');

-- ── calls ────────────────────────────────────────────────────────────

SELECT pg_temp.capturar(n) FROM generate_series(1, 10) AS n;
-- The leaving member's session asking with the admin's identity.
SELECT pg_temp.capturar(7, 1);
-- Groups that are over.
SELECT pg_temp.capturar(c.n, NULL, c.g)
  FROM (VALUES (2, 1), (2, 4), (2, 5), (2, 6), (3, 4), (3, 6), (4, 4), (4, 6)) AS c(g, n);

-- ── a. the former Miembro gets the summary ───────────────────────────

SELECT pg_temp.assert_eq('a0: before, the former Miembro got the address, the notes and the contacts (the leak)',
  $q$SELECT concat_ws('|', pg_temp.ctx('viejo:7') -> 'direccion' ->> 'calle', pg_temp.ctx('viejo:7') ->> 'notas_privadas',
                      (SELECT count(*) FROM jsonb_array_elements(pg_temp.ctx('viejo:7') -> 'miembros') m
                        WHERE m ->> 'email' IS NOT NULL AND m ->> 'telefono' IS NOT NULL))$q$,
  'ZZ Ex Calle 1|ZZ Ex notas privadas|4');
SELECT pg_temp.resumen('a', '7');
SELECT pg_temp.assert_eq('a6: the summary still names the group, temporada, segmento and activo',
  $q$SELECT concat_ws('|', pg_temp.ctx('nuevo:7') ->> 'nombre', pg_temp.ctx('nuevo:7') ->> 'temporada_nombre',
                      pg_temp.ctx('nuevo:7') ->> 'segmento_nombre', pg_temp.ctx('nuevo:7') ->> 'activo')$q$,
  'ZZ Ex G1|ZZ Ex Temporada|ZZ Ex Segmento|true');

-- ── b. an inactive Miembro ───────────────────────────────────────────

SELECT pg_temp.resumen('b-INA', '9');

-- ── c. everybody else: exactly the previous answer ───────────────────

SELECT pg_temp.assert_eq('c1: admin, pastor, director de etapa, Líder, Colíder and Miembro get the previous answer; the former Líder gets the summary (ex-lider-permisos)',
  $q$SELECT string_agg(t.tag || '=' || (pg_temp.ctx('nuevo:' || t.n) = pg_temp.ctx('viejo:' || t.n)), ',' ORDER BY t.n)
       FROM (VALUES (1, 'ADM'), (2, 'PA'), (3, 'DE'), (4, 'LID'), (5, 'COL'), (6, 'MIE'), (8, 'EXL')) AS t(n, tag)$q$,
  'ADM=true,PA=true,DE=true,LID=true,COL=true,MIE=true,EXL=false');
SELECT pg_temp.assert_eq('c2: that answer has the address, the notes and every current member with email and phone',
  $q$SELECT string_agg(t.tag || '=' || concat_ws(':', pg_temp.ctx('nuevo:' || t.n) -> 'direccion' ->> 'calle',
                                                pg_temp.ctx('nuevo:' || t.n) ->> 'notas_privadas',
                                                (SELECT count(*) FROM jsonb_array_elements(pg_temp.ctx('nuevo:' || t.n) -> 'miembros') m
                                                  WHERE m ->> 'email' IS NOT NULL AND m ->> 'telefono' IS NOT NULL)), ',' ORDER BY t.n)
       FROM (VALUES (1, 'ADM'), (4, 'LID'), (6, 'MIE')) AS t(n, tag)$q$,
  'ADM=ZZ Ex Calle 1:ZZ Ex notas privadas:4,LID=ZZ Ex Calle 1:ZZ Ex notas privadas:4,MIE=ZZ Ex Calle 1:ZZ Ex notas privadas:4');

-- ── f. groups that are over ──────────────────────────────────────────

SELECT pg_temp.assert_eq('f0: before, the Miembro of the ended group got the address, the notes and the contacts',
  $q$SELECT concat_ws('|', pg_temp.ctx('viejo:G2:6') -> 'direccion' ->> 'calle', pg_temp.ctx('viejo:G2:6') ->> 'notas_privadas',
                      (SELECT count(*) FROM jsonb_array_elements(pg_temp.ctx('viejo:G2:6') -> 'miembros') m
                        WHERE m ->> 'email' IS NOT NULL AND m ->> 'telefono' IS NOT NULL))$q$,
  'ZZ Ex Calle 1|ZZ Ex notas privadas|3');
SELECT pg_temp.resumen('f-ended-MIE', 'G2:6');
SELECT pg_temp.resumen('f-ended-COL', 'G2:5');
SELECT pg_temp.resumen('f-inactive-MIE', 'G3:6');
SELECT pg_temp.resumen('f-eliminado-MIE', 'G4:6');
SELECT pg_temp.assert_eq('f5: the admin keeps the previous answer with the address; the Líder of a group that is over gets the summary (ex-lider-permisos)',
  $q$SELECT string_agg(t.k || '=' || (pg_temp.ctx('nuevo:' || t.k) = pg_temp.ctx('viejo:' || t.k))
                       || ':' || coalesce(pg_temp.ctx('nuevo:' || t.k) -> 'direccion' ->> 'calle', '-'), ',' ORDER BY t.k)
       FROM (VALUES ('G2:1'), ('G2:4'), ('G3:4'), ('G4:4')) AS t(k)$q$,
  'G2:1=true:ZZ Ex Calle 1,G2:4=false:-,G3:4=false:-,G4:4=false:-');

-- ── d. no link; somebody else's identity ─────────────────────────────

SELECT pg_temp.assert_eq('d1: a person with no link to the group gets NULL',
  $q$SELECT coalesce(pg_temp.ctx('nuevo:10')::text, 'NULL')$q$, 'NULL');
SELECT pg_temp.assert_eq('d2: the former Miembro asking with the admin''s id gets NULL',
  $q$SELECT coalesce(pg_temp.ctx('nuevo:7>1')::text, 'NULL')$q$, 'NULL');

-- ── e. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: signature, definer, stable, empty search_path, grants',
  $q$SELECT concat_ws('|', pg_get_function_identity_arguments(p.oid), pg_get_function_result(p.oid), p.prosecdef, p.provolatile,
                      array_to_string(p.proconfig, ','),
                      has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                      has_function_privilege('service_role', p.oid, 'EXECUTE'),
                      has_function_privilege('anon', p.oid, 'EXECUTE'),
                      EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))
       FROM pg_proc p WHERE p.oid = 'public.obtener_detalle_grupo(uuid, uuid)'::regprocedure$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'p_auth_id uuid, p_grupo_id uuid|jsonb|t|s|search_path=""|t|t|f|f');

CREATE OR REPLACE FUNCTION pg_temp.como_anon() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_auth uuid := pg_temp.id('au', 1);
  v_grupo uuid := pg_temp.id('gr', 1);
BEGIN
  SET LOCAL ROLE anon;
  PERFORM public.obtener_detalle_grupo(v_auth, v_grupo);
  RESET ROLE;
  RETURN 'executed';
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN SQLSTATE;
END;
$$;
SELECT pg_temp.assert_eq('e2: anon cannot execute', $q$SELECT pg_temp.como_anon()$q$, '42501');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name), 'ALL OK') FROM t_ex_failures);
END;
$$;
