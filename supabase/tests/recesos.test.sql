-- Recesos T1 (odd/tasks/recesos-y-temporadas.md, S1-S3) — migration
-- 20261208470000_recesos.sql: table public.recesos, recesos_listar,
-- recesos_guardar, recesos_eliminar, gdv_semana_en_receso and
-- gdv_receso_semana.
--
-- Covers:
--   g. recesos_guardar: admin and pastor every ámbito, the Dirección de
--      Grupos de Vida grupos_vida only (S3); past dates allowed (S1); the
--      scope columns as given (S2); motivo trimmed; created_by the caller;
--      replacing by p_id. Director general, director de etapa, a plain
--      member and anon: 42501, table unchanged.
--   v. validation: each error code and message, table unchanged; a range of
--      more than 366 days (fecha_fin - fecha_inicio) rango_demasiado_largo,
--      366 accepted.
--   l. recesos_listar: readers per ámbito (grupos_vida: admin, pastor,
--      Dirección de GdV, director general, director de etapa; others: admin
--      and pastor), puede_editar, order, scope names, exact keys; member and
--      anon 42501; unknown ámbito 22023.
--   e. recesos_eliminar: editors only, receso_no_encontrado, row gone.
--   h. gdv_semana_en_receso: the Monday-Sunday week of any of its days;
--      at least 4 of its 7 days covered (union of the recesos); whole church,
--      segmento, campus and segmento + campus scopes; other ámbitos ignored;
--      «las últimas dos semanas de diciembre» typed 19-31 dic.
--   s. gdv_receso_semana (T4, the leader's notice): the same rule; motivo
--      and dates of the receso covering most of the week (ties: latest
--      fecha_inicio), NULL when the week is not in receso; whoever sees the
--      group (puede_ver_grupo: its leader, the admin, its director de etapa);
--      a member of another group and anon 42501; exact keys.
--   c. catalog: RLS on and no table privilege for anon/authenticated;
--      definer functions with empty search_path; EXECUTE for authenticated
--      (2-6; the helper for whoever reads v_salud_miembros_grupo) and
--      service_role (helper), never anon; the table CHECK rejects a range of
--      more than 366 days written directly.
--
-- Run against STAGING, after applying the migration, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated (or anon) with request.jwt.claim.sub set to the fixture
-- auth id; state is written and read as the connection role. Before the
-- migration every case fails (no table, no functions) (RED).
--
-- Staging must hold the Grupos de Vida root (a0) and one Dream Team equipo.
--
-- People (usuario n, «ZZ RecP», account for all): 1 ADMIN · 2 PASTOR · 3 DGDV
-- (dream_team.direct on the Grupos de Vida root) · 4 DG (director-general) ·
-- 5 DE (director de etapa of Seg 1) · 6 MIEMBRO (no role) · 7 LIDER (Líder
-- of GA) · 8 MIEMBRO GD (Miembro of GD).
-- Segments Seg 1, Seg 2; campus C1. Groups: GA (Seg 1, C1), GB (Seg 1, no
-- campus), GC (Seg 2, C1), GD (Seg 2, no campus).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_rec_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_rec_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_rec_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0b60000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'sg' THEN 'a007' WHEN 'te' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'ca' THEN 'a00c' WHEN 'sl' THEN 'a00d' WHEN 'rc' THEN 'a00e' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_rec_ctx WHERE k = p_k;
$$;

-- What p_sql returns (as text) to person p_n (NULL = no account) under
-- p_rol; 'SQLSTATE message' on error. p_sql must not call pg_temp.
CREATE OR REPLACE FUNCTION pg_temp.llamar(p_n int, p_sql text, p_rol text DEFAULT 'authenticated')
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_res text;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', CASE WHEN p_n IS NULL THEN '' ELSE pg_temp.id('au', p_n)::text END, true),
          set_config('request.jwt.claim.role', p_rol, true);
  EXECUTE format('SET LOCAL ROLE %I', p_rol);
  EXECUTE p_sql INTO v_res;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN SQLSTATE || ' ' || SQLERRM;
END;
$$;

-- recesos_guardar as person p_n with the fixture names: 'ok' or the error.
CREATE OR REPLACE FUNCTION pg_temp.guardar(p_n int, p_ambito text, p_inicio date, p_fin date, p_motivo text,
                                           p_seg uuid DEFAULT NULL, p_campus uuid DEFAULT NULL,
                                           p_equipo uuid DEFAULT NULL, p_id uuid DEFAULT NULL,
                                           p_rol text DEFAULT 'authenticated')
RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN r ~ '^[0-9a-f]{8}-' THEN 'ok' ELSE r END
    FROM (SELECT pg_temp.llamar(p_n, format(
            'SELECT public.recesos_guardar(%L, %L::date, %L::date, %L, %L::uuid, %L::uuid, %L::uuid, %L::uuid)::text',
            p_ambito, p_inicio, p_fin, p_motivo, p_seg, p_campus, p_equipo, p_id), p_rol) AS r) x;
$$;

-- The fixture recesos (motivo «ZZ Rec…»), as the connection role:
-- 'motivo|ambito|inicio|fin|segmento|campus|equipo|creado por' by motivo.
-- VOLATILE (a fresh snapshot) and always called in its own statement, after
-- the one that wrote: a STABLE read in the writing statement sees its
-- snapshot, without the writes.
CREATE OR REPLACE FUNCTION pg_temp.estado() RETURNS text LANGUAGE sql VOLATILE AS $$
  SELECT coalesce(string_agg(concat_ws('|', r.motivo, r.ambito, r.fecha_inicio, r.fecha_fin,
                                       coalesce(replace(s.nombre, 'ZZ Rec ', ''), '-'),
                                       coalesce(replace(c.nombre, 'ZZ Rec ', ''), '-'),
                                       CASE WHEN r.equipo_id IS NULL THEN '-' ELSE 'eq' END,
                                       coalesce(u.apellido, '-')),
                             ' ; ' ORDER BY r.motivo COLLATE "C", r.fecha_inicio), 'none')
    FROM public.recesos r
    LEFT JOIN public.segmentos s ON s.id = r.segmento_id
    LEFT JOIN public.campus c ON c.id = r.campus_id
    LEFT JOIN public.usuarios u ON u.id = r.created_by
   WHERE r.motivo LIKE 'ZZ Rec%';
$$;

-- 'true' when the fixture recesos are those saved in t_rec_ctx 'antes'.
CREATE OR REPLACE FUNCTION pg_temp.sin_cambios() RETURNS text LANGUAGE sql VOLATILE AS $$
  SELECT (pg_temp.estado() = (SELECT v FROM t_rec_ctx WHERE k = 'antes'))::text;
$$;

-- recesos_listar payload: 'puede_editar:' then the fixture items in payload
-- order 'motivo|inicio|fin|segmento|campus|equipo'; the error otherwise.
CREATE OR REPLACE FUNCTION pg_temp.lista(p_n int, p_ambito text, p_rol text DEFAULT 'authenticated')
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_r text := pg_temp.llamar(p_n, format('SELECT public.recesos_listar(%L)::text', p_ambito), p_rol);
  v jsonb;
BEGIN
  IF v_r IS NULL OR left(v_r, 1) <> '{' THEN
    RETURN v_r;
  END IF;
  v := v_r::jsonb;
  RETURN (v ->> 'ambito') || ':' || (v ->> 'puede_editar') || ':' || coalesce((
    SELECT string_agg(concat_ws('|', x ->> 'motivo', x ->> 'fecha_inicio', x ->> 'fecha_fin',
                                coalesce(replace(x ->> 'segmento', 'ZZ Rec ', ''), '-'),
                                coalesce(replace(x ->> 'campus', 'ZZ Rec ', ''), '-'),
                                CASE WHEN x ->> 'equipo_id' IS NULL THEN '-' ELSE 'eq' END), ' ; ' ORDER BY o)
      FROM jsonb_array_elements(v -> 'recesos') WITH ORDINALITY AS a(x, o)
     WHERE x ->> 'motivo' LIKE 'ZZ Rec%'), 'none');
END;
$$;

-- gdv_semana_en_receso for the four groups on p_dia: 'GA:t GB:f …'.
CREATE OR REPLACE FUNCTION pg_temp.semana(p_dia date) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT string_agg(x.nombre || ':' || CASE WHEN public.gdv_semana_en_receso(pg_temp.id('gr', x.n), p_dia) THEN 't' ELSE 'f' END,
                    ' ' ORDER BY x.n)
    FROM (VALUES (1, 'GA'), (2, 'GB'), (3, 'GC'), (4, 'GD')) AS x(n, nombre);
$$;

-- gdv_receso_semana of group p_grupo on p_dia as person p_n:
-- 'en_receso|motivo|inicio|fin' ('-' for NULL); the error otherwise.
-- VOLATILE and called in its own statement, after the recesos are written.
CREATE OR REPLACE FUNCTION pg_temp.aviso(p_n int, p_grupo int, p_dia date, p_rol text DEFAULT 'authenticated')
RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  v_r text := pg_temp.llamar(p_n, format('SELECT public.gdv_receso_semana(%L::uuid, %L::date)::text',
                                         pg_temp.id('gr', p_grupo), p_dia), p_rol);
  v jsonb;
BEGIN
  IF v_r IS NULL OR left(v_r, 1) <> '{' THEN
    RETURN v_r;
  END IF;
  v := v_r::jsonb;
  RETURN concat_ws('|', v ->> 'en_receso', coalesce(v ->> 'motivo', '-'), coalesce(v ->> 'fecha_inicio', '-'),
                   coalesce(v ->> 'fecha_fin', '-'));
END;
$$;

-- p_sql run as the connection role: 'ok', or 'SQLSTATE constraint' on error
-- (rolled back). VOLATILE, in its own statement.
CREATE OR REPLACE FUNCTION pg_temp.error_sql(p_sql text) RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  v_c text;
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION
  WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_c = CONSTRAINT_NAME;
    RETURN SQLSTATE || ' ' || coalesce(nullif(v_c, ''), SQLERRM);
END;
$$;

-- A receso written directly (as the connection role) for the helper cases.
CREATE OR REPLACE FUNCTION pg_temp.receso(p_n int, p_ambito text, p_inicio date, p_fin date, p_seg int, p_campus int,
                                          p_equipo uuid DEFAULT NULL)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.recesos (id, ambito, fecha_inicio, fecha_fin, motivo, segmento_id, campus_id, equipo_id)
  VALUES (pg_temp.id('rc', p_n), p_ambito, p_inicio, p_fin, 'ZZ RecH ' || p_n,
          CASE WHEN p_seg IS NOT NULL THEN pg_temp.id('sg', p_seg) END,
          CASE WHEN p_campus IS NOT NULL THEN pg_temp.id('ca', p_campus) END, p_equipo);
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

INSERT INTO t_rec_ctx (k, v) VALUES
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1)),
  ('equipo', (SELECT e.id::text FROM public.dream_team_equipos e ORDER BY e.created_at, e.id LIMIT 1));

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-rec-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 8) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ RecP', 'U' || n, 'zz-rec-' || n || '@example.test',
       '98767' || lpad(n::text, 3, '0'), '0414782' || lpad(n::text, 4, '0'), DATE '1990-05-17',
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM generate_series(1, 8) AS n;

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'pastor'), (4, 'director-general')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 8) n);
-- DGDV directs the Grupos de Vida root; a missing root must never become a
-- global (NULL scope) grant: a0 reports it.
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', 3), 'dream_team.direct', 'dream_team', 'equipo', v FROM t_rec_ctx
 WHERE k = 'gdv_raiz' AND v IS NOT NULL;

INSERT INTO public.segmentos (id, nombre)
SELECT pg_temp.id('sg', n), 'ZZ Rec Seg ' || n FROM generate_series(1, 2) AS n;
INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Rec C1', 'ZZREC1');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Rec Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, campus_id, activo, estado_aprobacion, eliminado)
SELECT pg_temp.id('gr', x.n), 'ZZ Rec G' || x.n, pg_temp.id('te', 1), pg_temp.id('sg', x.sg),
       CASE WHEN x.ca THEN pg_temp.id('ca', 1) END, true, 'aprobado', false
  FROM (VALUES (1, 1, true), (2, 1, false), (3, 2, true), (4, 2, false)) AS x(n, sg, ca);
-- DE: director de etapa of Seg 1 (the roles trigger gives director-etapa).
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 5), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1));
-- LIDER leads GA; MIEMBRO GD belongs to GD only.
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_salida) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 7), 'Líder', 'activo', NULL),
  (pg_temp.id('gr', 4), pg_temp.id('us', 8), 'Miembro', 'activo', NULL);

SELECT pg_temp.assert_eq('a0: staging holds the Grupos de Vida root and a Dream Team equipo',
  $q$SELECT (pg_temp.ctx('gdv_raiz') IS NOT NULL AND pg_temp.ctx('equipo') IS NOT NULL)::text$q$, 'true');
SELECT pg_temp.assert_eq('a1: DE holds director-etapa, DG director-general',
  $q$SELECT string_agg(u.apellido || ':' || rs.nombre_interno, ' ' ORDER BY u.apellido)
       FROM public.usuario_roles ur JOIN public.roles_sistema rs ON rs.id = ur.rol_id
       JOIN public.usuarios u ON u.id = ur.usuario_id
      WHERE u.nombre = 'ZZ RecP' AND rs.nombre_interno IN ('director-etapa', 'director-general')$q$,
  'U4:director-general U5:director-etapa');

-- ── g. save ──────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('g1: admin saves a whole-church Grupos de Vida receso with past dates (S1), motivo trimmed, created_by the admin',
  $q$SELECT pg_temp.guardar(1, 'grupos_vida', DATE '2020-12-21', DATE '2021-01-03', '  ZZ Rec Navidad 2020  ')$q$,
  'ok');
SELECT pg_temp.assert_eq('g1b: … stored as given, motivo trimmed, created_by the admin',
  $q$SELECT pg_temp.estado()$q$,
  'ZZ Rec Navidad 2020|grupos_vida|2020-12-21|2021-01-03|-|-|-|U1');
SELECT pg_temp.assert_eq('g2: pastor saves a Seg 1 receso; the Dirección de GdV a C1 receso and a Seg 2 + C1 one (S2, S3)',
  $q$SELECT concat_ws(' ', pg_temp.guardar(2, 'grupos_vida', DATE '2030-01-07', DATE '2030-01-13', 'ZZ Rec Pastor Seg1', pg_temp.id('sg', 1)),
                      pg_temp.guardar(3, 'grupos_vida', DATE '2030-02-04', DATE '2030-02-10', 'ZZ Rec Dgdv C1', NULL, pg_temp.id('ca', 1)),
                      pg_temp.guardar(3, 'grupos_vida', DATE '2030-03-04', DATE '2030-03-10', 'ZZ Rec Dgdv Seg2 C1', pg_temp.id('sg', 2), pg_temp.id('ca', 1)))$q$,
  'ok ok ok');
SELECT pg_temp.assert_eq('g2b: … stored with their scopes and authors',
  $q$SELECT pg_temp.estado()$q$,
  'ZZ Rec Dgdv C1|grupos_vida|2030-02-04|2030-02-10|-|C1|-|U3 ; ZZ Rec Dgdv Seg2 C1|grupos_vida|2030-03-04|2030-03-10|Seg 2|C1|-|U3'
  || ' ; ZZ Rec Navidad 2020|grupos_vida|2020-12-21|2021-01-03|-|-|-|U1 ; ZZ Rec Pastor Seg1|grupos_vida|2030-01-07|2030-01-13|Seg 1|-|-|U2');
SELECT pg_temp.assert_eq('g3: admin saves a Dream Team receso for an equipo and a Niños one for C1',
  $q$SELECT pg_temp.guardar(1, 'dream_team', DATE '2030-04-07', DATE '2030-04-07', 'ZZ Rec DT', NULL, NULL, pg_temp.ctx('equipo')::uuid)
            || ' ' || pg_temp.guardar(1, 'ninos', DATE '2030-04-14', DATE '2030-04-14', 'ZZ Rec Ninos', NULL, pg_temp.id('ca', 1))$q$,
  'ok ok');

INSERT INTO t_rec_ctx (k, v) VALUES ('antes', pg_temp.estado());

SELECT pg_temp.assert_eq('g4: the Dirección de GdV may not save outside Grupos de Vida (S3): 42501, unchanged',
  $q$SELECT pg_temp.guardar(3, 'dream_team', DATE '2030-05-05', DATE '2030-05-05', 'ZZ Rec X')$q$,
  '42501 sin_autoridad');
SELECT pg_temp.assert_eq('g4b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('g5: director general, director de etapa and a member: 42501; anon: 42501 (no EXECUTE); unchanged',
  $q$SELECT concat_ws(' ; ', pg_temp.guardar(4, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X'),
                      pg_temp.guardar(5, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X'),
                      pg_temp.guardar(6, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X'),
                      left(pg_temp.guardar(NULL, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X',
                                           p_rol => 'anon'), 5))$q$,
  '42501 sin_autoridad ; 42501 sin_autoridad ; 42501 sin_autoridad ; 42501');
SELECT pg_temp.assert_eq('g5b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');

-- ── v. validation (admin) ────────────────────────────────────────────

SELECT pg_temp.assert_eq('v1: ámbito unknown or NULL: ambito_invalido; unchanged',
  $q$SELECT pg_temp.guardar(1, 'otro', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X') || ' ; '
            || pg_temp.guardar(1, NULL, DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X')$q$,
  '22023 ambito_invalido ; 22023 ambito_invalido');
SELECT pg_temp.assert_eq('v1b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('v2: a date missing or fin before inicio: fechas_invalidas; unchanged',
  $q$SELECT concat_ws(' ; ', pg_temp.guardar(1, 'grupos_vida', NULL, DATE '2030-05-11', 'ZZ Rec X'),
                      pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', NULL, 'ZZ Rec X'),
                      pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-11', DATE '2030-05-10', 'ZZ Rec X'))$q$,
  '22023 fechas_invalidas ; 22023 fechas_invalidas ; 22023 fechas_invalidas');
SELECT pg_temp.assert_eq('v2b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('v3: motivo blank or NULL: motivo_vacio; unchanged (one-day receso inicio = fin is valid, g3)',
  $q$SELECT pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', '   ') || ' ; '
            || pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', NULL)$q$,
  '22023 motivo_vacio ; 22023 motivo_vacio');
SELECT pg_temp.assert_eq('v3b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('v4: segmento outside Grupos de Vida or unknown: segmento_invalido; unchanged',
  $q$SELECT pg_temp.guardar(1, 'dream_team', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X', pg_temp.id('sg', 1)) || ' ; '
            || pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X', pg_temp.id('sg', 99))$q$,
  '22023 segmento_invalido ; 22023 segmento_invalido');
SELECT pg_temp.assert_eq('v4b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('v5: campus unknown: campus_invalido; equipo in Grupos de Vida or unknown: equipo_invalido; unchanged',
  $q$SELECT concat_ws(' ; ', pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X', NULL, pg_temp.id('ca', 99)),
                      pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X', NULL, NULL, pg_temp.ctx('equipo')::uuid),
                      pg_temp.guardar(1, 'dream_team', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X', NULL, NULL, pg_temp.id('gr', 99)))$q$,
  '22023 campus_invalido ; 22023 equipo_invalido ; 22023 equipo_invalido');
SELECT pg_temp.assert_eq('v5b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('v6: replacing an unknown p_id: P0002 receso_no_encontrado; unchanged',
  $q$SELECT pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', DATE '2030-05-11', 'ZZ Rec X', p_id => pg_temp.id('rc', 999))$q$,
  'P0002 receso_no_encontrado');
SELECT pg_temp.assert_eq('v6b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('v7: a member with an invalid input still gets 42501; unchanged',
  $q$SELECT pg_temp.guardar(6, 'otro', NULL, NULL, NULL)$q$,
  '42501 sin_autoridad');
SELECT pg_temp.assert_eq('v7b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('v8: a range of 367 days (fin - inicio) is too long: rango_demasiado_largo; unchanged',
  $q$SELECT pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', DATE '2031-05-07', 'ZZ Rec Anio')$q$,
  '22023 rango_demasiado_largo');
SELECT pg_temp.assert_eq('v8b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('v9: 366 days (fin - inicio) is accepted',
  $q$SELECT pg_temp.guardar(1, 'grupos_vida', DATE '2030-05-05', DATE '2031-05-06', 'ZZ Rec Anio')$q$,
  'ok');
SELECT pg_temp.assert_eq('v9b: … saved with those dates',
  $q$SELECT (pg_temp.estado() LIKE '%ZZ Rec Anio|grupos_vida|2030-05-05|2031-05-06|-|-|-|U1%')::text$q$, 'true');
DELETE FROM public.recesos WHERE motivo = 'ZZ Rec Anio';
SELECT pg_temp.assert_eq('v9c: … removed again (as the connection role)', $q$SELECT pg_temp.sin_cambios()$q$, 'true');

-- ── replace ──────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('u1: the Dirección de GdV replaces the pastor''s Seg 1 receso (dates, motivo, scope to Seg 2)',
  $q$SELECT pg_temp.guardar(3, 'grupos_vida', DATE '2030-01-14', DATE '2030-01-20', 'ZZ Rec Pastor Seg2', pg_temp.id('sg', 2), NULL, NULL,
                            (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Rec Pastor Seg1'))$q$,
  'ok');
SELECT pg_temp.assert_eq('u1b: … the same row now Seg 2, new dates and motivo, created_by still the pastor',
  $q$SELECT pg_temp.estado()$q$,
  'ZZ Rec DT|dream_team|2030-04-07|2030-04-07|-|-|eq|U1 ; ZZ Rec Dgdv C1|grupos_vida|2030-02-04|2030-02-10|-|C1|-|U3'
  || ' ; ZZ Rec Dgdv Seg2 C1|grupos_vida|2030-03-04|2030-03-10|Seg 2|C1|-|U3 ; ZZ Rec Navidad 2020|grupos_vida|2020-12-21|2021-01-03|-|-|-|U1'
  || ' ; ZZ Rec Ninos|ninos|2030-04-14|2030-04-14|-|C1|-|U1 ; ZZ Rec Pastor Seg2|grupos_vida|2030-01-14|2030-01-20|Seg 2|-|-|U2');

UPDATE t_rec_ctx SET v = pg_temp.estado() WHERE k = 'antes';

SELECT pg_temp.assert_eq('u2: the Dirección de GdV may not move a receso to another ámbito, nor replace a Dream Team one: 42501, unchanged',
  $q$SELECT pg_temp.guardar(3, 'dream_team', DATE '2030-01-14', DATE '2030-01-20', 'ZZ Rec X', NULL, NULL, NULL,
                            (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Rec Navidad 2020')) || ' ; '
            || pg_temp.guardar(3, 'grupos_vida', DATE '2030-01-14', DATE '2030-01-20', 'ZZ Rec X', NULL, NULL, NULL,
                               (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Rec DT'))$q$,
  '42501 sin_autoridad ; 42501 sin_autoridad');
SELECT pg_temp.assert_eq('u2b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');

-- ── l. list ──────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('l1: admin lists Grupos de Vida newest first with the scope names, puede_editar true',
  $q$SELECT pg_temp.lista(1, 'grupos_vida')$q$,
  'grupos_vida:true:ZZ Rec Dgdv Seg2 C1|2030-03-04|2030-03-10|Seg 2|C1|- ; ZZ Rec Dgdv C1|2030-02-04|2030-02-10|-|C1|-'
  || ' ; ZZ Rec Pastor Seg2|2030-01-14|2030-01-20|Seg 2|-|- ; ZZ Rec Navidad 2020|2020-12-21|2021-01-03|-|-|-');
SELECT pg_temp.assert_eq('l2: pastor and Dirección de GdV edit; director general and director de etapa read only (same list)',
  $q$SELECT concat_ws(' ', split_part(pg_temp.lista(2, 'grupos_vida'), ':', 2), split_part(pg_temp.lista(3, 'grupos_vida'), ':', 2),
                      split_part(pg_temp.lista(4, 'grupos_vida'), ':', 2), split_part(pg_temp.lista(5, 'grupos_vida'), ':', 2),
                      (pg_temp.lista(4, 'grupos_vida') = replace(pg_temp.lista(1, 'grupos_vida'), ':true:', ':false:'))::text,
                      (pg_temp.lista(5, 'grupos_vida') = replace(pg_temp.lista(1, 'grupos_vida'), ':true:', ':false:'))::text)$q$,
  'true true false false true true');
SELECT pg_temp.assert_eq('l3: a member and anon may not list: 42501',
  $q$SELECT pg_temp.lista(6, 'grupos_vida') || ' ; ' || left(pg_temp.lista(NULL, 'grupos_vida', 'anon'), 5)$q$,
  '42501 sin_autoridad ; 42501');
SELECT pg_temp.assert_eq('l4: other ámbitos: admin and pastor read; Dirección de GdV, director general and director de etapa 42501',
  $q$SELECT concat_ws(' ; ', pg_temp.lista(1, 'dream_team'), pg_temp.lista(2, 'ninos'), pg_temp.lista(1, 'estudiantes'),
                      pg_temp.lista(3, 'dream_team'), pg_temp.lista(4, 'dream_team'), pg_temp.lista(5, 'ninos'))$q$,
  'dream_team:true:ZZ Rec DT|2030-04-07|2030-04-07|-|-|eq ; ninos:true:ZZ Rec Ninos|2030-04-14|2030-04-14|-|C1|-'
  || ' ; estudiantes:true:none ; 42501 sin_autoridad ; 42501 sin_autoridad ; 42501 sin_autoridad');
SELECT pg_temp.assert_eq('l5: unknown or NULL ámbito: 22023 ambito_invalido',
  $q$SELECT pg_temp.lista(1, 'otro') || ' ; ' || pg_temp.lista(1, NULL)$q$,
  '22023 ambito_invalido ; 22023 ambito_invalido');
SELECT pg_temp.assert_eq('k1: exact keys of the payload and of an item',
  $q$SELECT (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(p) k) || ' ; '
            || (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(p -> 'recesos' -> 0) k)
       FROM (SELECT pg_temp.llamar(1, 'SELECT public.recesos_listar(''dream_team'')::text')::jsonb AS p) x$q$,
  'ambito,equipos,puede_editar,recesos ; campus,campus_id,equipo,equipo_id,fecha_fin,fecha_inicio,id,motivo,puede_editar,segmento,segmento_id');

-- ── e. delete ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: member, director general and director de etapa may not delete; the Dirección de GdV not a Dream Team receso; anon no EXECUTE: 42501, unchanged',
  $q$SELECT concat_ws(' ; ',
              pg_temp.llamar(6, format('SELECT public.recesos_eliminar(%L)::text', (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Rec Dgdv C1'))),
              pg_temp.llamar(4, format('SELECT public.recesos_eliminar(%L)::text', (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Rec Dgdv C1'))),
              pg_temp.llamar(5, format('SELECT public.recesos_eliminar(%L)::text', (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Rec Dgdv C1'))),
              pg_temp.llamar(3, format('SELECT public.recesos_eliminar(%L)::text', (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Rec DT'))),
              left(pg_temp.llamar(NULL, format('SELECT public.recesos_eliminar(%L)::text', (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Rec DT')), 'anon'), 5))$q$,
  '42501 sin_autoridad ; 42501 sin_autoridad ; 42501 sin_autoridad ; 42501 sin_autoridad ; 42501');
SELECT pg_temp.assert_eq('e1b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');
SELECT pg_temp.assert_eq('e2: an unknown id: P0002 receso_no_encontrado, unchanged',
  $q$SELECT pg_temp.llamar(1, format('SELECT public.recesos_eliminar(%L)::text', pg_temp.id('rc', 999)))$q$,
  'P0002 receso_no_encontrado');
SELECT pg_temp.assert_eq('e2b: … unchanged', $q$SELECT pg_temp.sin_cambios()$q$, 'true');

INSERT INTO t_rec_ctx (k, v)
SELECT x.k, r.id::text
  FROM (VALUES ('borrar_gdv', 'ZZ Rec Dgdv C1'), ('borrar_dt', 'ZZ Rec DT')) AS x(k, motivo)
  JOIN public.recesos r ON r.motivo = x.motivo;

SELECT pg_temp.assert_eq('e3: the Dirección de GdV deletes a Grupos de Vida receso and the admin a Dream Team one: their ids back',
  $q$SELECT (pg_temp.llamar(3, format('SELECT public.recesos_eliminar(%L)::text', pg_temp.ctx('borrar_gdv'))) = pg_temp.ctx('borrar_gdv'))::text
            || ' ' || (pg_temp.llamar(1, format('SELECT public.recesos_eliminar(%L)::text', pg_temp.ctx('borrar_dt'))) = pg_temp.ctx('borrar_dt'))::text$q$,
  'true true');
SELECT pg_temp.assert_eq('e3b: … both rows gone',
  $q$SELECT count(*)::text FROM public.recesos r
      WHERE r.id IN (pg_temp.ctx('borrar_gdv')::uuid, pg_temp.ctx('borrar_dt')::uuid)$q$,
  '0');

-- ── h. gdv_semana_en_receso (as the connection role) ─────────────────
-- Weeks of 2031 (Mondays): 06-02, 06-16, 06-30, 07-07, 07-14, 07-21.

DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Rec%';

SELECT pg_temp.assert_eq('h1: without recesos no week is in receso',
  $q$SELECT pg_temp.semana(DATE '2031-06-04')$q$, 'GA:f GB:f GC:f GD:f');

SELECT pg_temp.receso(1, 'grupos_vida', DATE '2031-06-05', DATE '2031-06-08', NULL, NULL);
SELECT pg_temp.assert_eq('h2: whole church, Thursday to Sunday (4 days): every group, asked by its Monday, Wednesday or Sunday; not the next week',
  $q$SELECT pg_temp.semana(DATE '2031-06-02') || ' / ' || pg_temp.semana(DATE '2031-06-04') || ' / '
            || pg_temp.semana(DATE '2031-06-08') || ' / ' || pg_temp.semana(DATE '2031-06-09')$q$,
  'GA:t GB:t GC:t GD:t / GA:t GB:t GC:t GD:t / GA:t GB:t GC:t GD:t / GA:f GB:f GC:f GD:f');

SELECT pg_temp.receso(2, 'grupos_vida', DATE '2031-06-16', DATE '2031-06-18', NULL, NULL);
SELECT pg_temp.assert_eq('h3: Monday to Wednesday (3 days) is not most of the week',
  $q$SELECT pg_temp.semana(DATE '2031-06-16')$q$, 'GA:f GB:f GC:f GD:f');
SELECT pg_temp.receso(3, 'grupos_vida', DATE '2031-06-21', DATE '2031-06-22', NULL, NULL);
SELECT pg_temp.assert_eq('h4: … with Saturday-Sunday of another receso the union is 5 days: in receso',
  $q$SELECT pg_temp.semana(DATE '2031-06-16')$q$, 'GA:t GB:t GC:t GD:t');

SELECT pg_temp.receso(4, 'grupos_vida', DATE '2031-06-30', DATE '2031-07-06', 1, NULL);
SELECT pg_temp.receso(5, 'grupos_vida', DATE '2031-07-07', DATE '2031-07-13', NULL, 1);
SELECT pg_temp.receso(6, 'grupos_vida', DATE '2031-07-14', DATE '2031-07-20', 2, 1);
SELECT pg_temp.assert_eq('h5: scopes: Seg 1 (GA, GB); campus C1 (GA, GC); Seg 2 in C1 (GC only)',
  $q$SELECT pg_temp.semana(DATE '2031-06-30') || ' / ' || pg_temp.semana(DATE '2031-07-07') || ' / '
            || pg_temp.semana(DATE '2031-07-14')$q$,
  'GA:t GB:t GC:f GD:f / GA:t GB:f GC:t GD:f / GA:f GB:f GC:t GD:f');

SELECT pg_temp.receso(7, 'dream_team', DATE '2031-07-21', DATE '2031-07-27', NULL, NULL);
SELECT pg_temp.receso(8, 'ninos', DATE '2031-07-21', DATE '2031-07-27', NULL, 1);
SELECT pg_temp.assert_eq('h6: recesos of other ámbitos do not touch the Grupos de Vida',
  $q$SELECT pg_temp.semana(DATE '2031-07-21')$q$, 'GA:f GB:f GC:f GD:f');

SELECT pg_temp.receso(9, 'grupos_vida', DATE '2037-12-19', DATE '2037-12-31', NULL, NULL);
SELECT pg_temp.assert_eq('h7: «las últimas dos semanas de diciembre» typed 19-31 dic: not 14-20 (2 days), 21-27 and 28 dic-3 ene (4 days) yes, 4 ene no',
  $q$SELECT concat_ws(' / ', split_part(pg_temp.semana(DATE '2037-12-14'), ' ', 1), split_part(pg_temp.semana(DATE '2037-12-21'), ' ', 1),
                      split_part(pg_temp.semana(DATE '2037-12-28'), ' ', 1), split_part(pg_temp.semana(DATE '2038-01-04'), ' ', 1))$q$,
  'GA:f / GA:t / GA:t / GA:f');
SELECT pg_temp.assert_eq('h8: an unknown group is never in receso',
  $q$SELECT public.gdv_semana_en_receso(pg_temp.id('gr', 99), DATE '2031-06-04')::text$q$, 'false');

-- ── s. gdv_receso_semana (T4: the leader's notice) ───────────────────

SELECT pg_temp.assert_eq('s1: the leader of GA, a day of «las últimas dos semanas de diciembre» (21-27 dic): en receso, with motivo and dates',
  $q$SELECT pg_temp.aviso(7, 1, DATE '2037-12-23')$q$, 'true|ZZ RecH 9|2037-12-19|2037-12-31');
SELECT pg_temp.assert_eq('s2: … the week 14-20 dic (2 days covered): not in receso, motivo and dates NULL',
  $q$SELECT pg_temp.aviso(7, 1, DATE '2037-12-16')$q$, 'false|-|-|-');
SELECT pg_temp.assert_eq('s3: 16-22 jun 2031 (3 + 2 days, union 5): in receso, the receso covering most of the week (Mon-Wed)',
  $q$SELECT pg_temp.aviso(7, 1, DATE '2031-06-22')$q$, 'true|ZZ RecH 2|2031-06-16|2031-06-18');
SELECT pg_temp.assert_eq('s4: a Seg 2 + C1 receso does not reach GA (Seg 1): not in receso, NULLs',
  $q$SELECT pg_temp.aviso(7, 1, DATE '2031-07-16')$q$, 'false|-|-|-');

SELECT pg_temp.receso(10, 'grupos_vida', DATE '2031-06-23', DATE '2031-06-24', NULL, NULL);
SELECT pg_temp.receso(11, 'grupos_vida', DATE '2031-06-28', DATE '2031-06-29', NULL, NULL);
SELECT pg_temp.assert_eq('s5: 23-29 jun 2031, two recesos of 2 days each (union 4): in receso, the tie goes to the latest fecha_inicio',
  $q$SELECT pg_temp.aviso(7, 1, DATE '2031-06-23')$q$, 'true|ZZ RecH 11|2031-06-28|2031-06-29');
SELECT pg_temp.assert_eq('s6: the admin and the director de etapa of GA see the same',
  $q$SELECT pg_temp.aviso(1, 1, DATE '2037-12-23') || ' ; ' || pg_temp.aviso(5, 1, DATE '2037-12-23')$q$,
  'true|ZZ RecH 9|2037-12-19|2037-12-31 ; true|ZZ RecH 9|2037-12-19|2037-12-31');
SELECT pg_temp.assert_eq('s7: a member of another group (GD) asking for GA, and anon (no EXECUTE): 42501',
  $q$SELECT pg_temp.aviso(8, 1, DATE '2037-12-23') || ' ; ' || left(pg_temp.aviso(NULL, 1, DATE '2037-12-23', 'anon'), 5)$q$,
  '42501 sin_autoridad ; 42501');
SELECT pg_temp.assert_eq('s8: exact keys',
  $q$SELECT string_agg(k, ',' ORDER BY k COLLATE "C")
       FROM jsonb_object_keys(pg_temp.llamar(7, format('SELECT public.gdv_receso_semana(%L::uuid, %L::date)::text',
                                                       pg_temp.id('gr', 1), DATE '2037-12-16'))::jsonb) k$q$,
  'en_receso,fecha_fin,fecha_inicio,motivo');

-- ── c. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: recesos: RLS on, no privilege for anon nor authenticated',
  $q$SELECT concat_ws('|', c.relrowsecurity,
                      has_table_privilege('anon', 'public.recesos', 'SELECT'), has_table_privilege('anon', 'public.recesos', 'INSERT'),
                      has_table_privilege('authenticated', 'public.recesos', 'SELECT'),
                      has_table_privilege('authenticated', 'public.recesos', 'INSERT'),
                      has_table_privilege('authenticated', 'public.recesos', 'UPDATE'),
                      has_table_privilege('authenticated', 'public.recesos', 'DELETE'))
       FROM pg_class c WHERE c.oid = 'public.recesos'::regclass$q$,
  -- concat_ws prints booleans with their output function: t / f.
  't|f|f|f|f|f|f');
SELECT pg_temp.assert_eq('c2: definer, empty search_path; EXECUTE authenticated (not anon, not PUBLIC) for the RPCs and the helper (whoever reads v_salud_miembros_grupo runs it)',
  $q$SELECT string_agg(concat_ws('|', p.proname, pg_get_function_identity_arguments(p.oid), p.prosecdef,
                                 p.provolatile::text, array_to_string(p.proconfig, ','),
                                 has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                                 has_function_privilege('anon', p.oid, 'EXECUTE'),
                                 EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')),
                       ' ; ' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('recesos_listar', 'recesos_guardar', 'recesos_eliminar', 'gdv_semana_en_receso', 'gdv_receso_semana')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'gdv_receso_semana|p_grupo uuid, p_fecha date|t|s|search_path=""|t|f|f'
  || ' ; gdv_semana_en_receso|p_grupo uuid, p_desde date|t|s|search_path=""|t|f|f'
  || ' ; recesos_eliminar|p_id uuid|t|v|search_path=""|t|f|f'
  || ' ; recesos_guardar|p_ambito text, p_fecha_inicio date, p_fecha_fin date, p_motivo text, p_segmento uuid, p_campus uuid, p_equipo uuid, p_id uuid|t|v|search_path=""|t|f|f'
  || ' ; recesos_listar|p_ambito text|t|s|search_path=""|t|f|f');
SELECT pg_temp.assert_eq('c3: service_role may run the helper (the view v_salud_miembros_grupo is read with the service client)',
  $q$SELECT has_function_privilege('service_role', 'public.gdv_semana_en_receso(uuid, date)', 'EXECUTE')::text$q$, 'true');
SELECT pg_temp.assert_eq('c4: the table rejects a range of more than 366 days written directly (CHECK recesos_rango_check)',
  $q$SELECT pg_temp.error_sql($s$INSERT INTO public.recesos (ambito, fecha_inicio, fecha_fin, motivo)
                                 VALUES ('grupos_vida', DATE '2030-05-05', DATE '2031-05-07', 'ZZ Rec Check')$s$)$q$,
  '23514 recesos_rango_check');
SELECT pg_temp.assert_eq('c4b: … nothing written',
  $q$SELECT count(*)::text FROM public.recesos r WHERE r.motivo = 'ZZ Rec Check'$q$, '0');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_rec_failures);
END;
$$;
