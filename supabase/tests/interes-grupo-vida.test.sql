-- T1 (odd/tasks/recien-llegados.md, S1-S4) — interés en Grupo de Vida, the
-- Corto Plazo definition, the listado and the funnel metric
-- (20261208370000_interes_grupo_vida.sql).
--
-- Covers:
--   a. Shape: the seven functions are SECURITY DEFINER with an empty
--      search_path; the RPCs and taller_es_corto_plazo run for authenticated
--      only (not anon, not PUBLIC); interes_grupo_vida_embudo is internal. Both
--      tables have RLS on and no privilege for anon / authenticated. The seed:
--      every «Dirección de Conexión › Grupos de Corto Plazo» node is
--      configured; no Próximo Paso taller is Corto Plazo.
--   b. taller_es_corto_plazo: true for a taller on a configured node and on a
--      descendant; false for another tree, NULL and an unknown id.
--   c. registrar / mio (S1): sin_ficha, dia_invalido, texto_muy_largo,
--      menor_de_edad and ya_en_grupo_de_vida refuse and write nothing; an adult
--      registers (zona trimmed, campus_id = their only campus); registering
--      again returns the same id and overwrites día and zona; mio is NULL for
--      somebody without an open interest.
--   d. listado (S3): director general and pastor see the people of their
--      campus with contact, preferences, estado and funnel; admin sees
--      everybody; p_campus narrows; director de etapa, a plain member and the
--      newcomer are refused (sin_autoridad).
--   e. marcar (S3): dirección marks ubicado / descartado inside its scope;
--      outside it interes_no_encontrado; estado_invalido; director de etapa and
--      member refused; mio is NULL after the open row is marked.
--   f. metrica (S4): totals and weeks (newest first), 12 weeks from each
--      registration: an approved Corto Plazo enrollment inside the window
--      counts, one 84 days later or before the interest does not, a pending /
--      retirado one does not, a non-Corto-Plazo taller does not; a companero
--      counts; a GdV join counts and overlaps; marked interests still count.
--      The director de etapa gets the counts of the campus of their groups,
--      with no names or person ids; member and newcomer refused.
--   g. anon cannot execute any RPC; authenticated cannot read the tables nor
--      run the internal funnel rule.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back.
--
-- Identities (usuario n = auth n, nombre «ZZ Ig», apellido «Pn»):
--   1 ADMIN · 2 DG (director-general, C1) · 3 PASTOR (C2) · 4 DE (director de
--   etapa of G1, in C1) · 5 MIEMBRO (C1) · 9 auth only (no usuarios row) ·
--   10 NUEVO (C1) · 11 MENOR (C1, 15 years old) · 12 in G1 (C1, current
--   temporada) · 13 C1, interest at T0 = now - 140 days, approved Corto Plazo
--   enrollment at T0 + 35 days · 14 C1, interest at T0, approved Corto Plazo
--   enrollments at T0 - 1 day and T0 + 84 days · 16 C1, interest at now - 14
--   days, approved non-Corto-Plazo, pending and retirado Corto Plazo · 15 C2,
--   interest at now - 70 days, companero of an approved Corto Plazo enrollment
--   (+14 days) and joined G2 (+21 days) · 17 no campus, interest at now - 7 days.
-- Dream Team: R1 (root) → CP (configured as Corto Plazo) → TCP; R2 (root).
-- Talleres: TA1 on TCP, TA2 on CP, TA3 on R2.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ig_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_ig_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ig_failures(case_name) VALUES (p_case || ': ' || p_detail);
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

CREATE OR REPLACE FUNCTION pg_temp.assert_raises(p_case text, p_sql text, p_sqlstate text, p_message text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ', got none');
EXCEPTION
  WHEN OTHERS THEN
    IF SQLSTATE <> p_sqlstate OR (p_message IS NOT NULL AND SQLERRM <> p_message) THEN
      PERFORM pg_temp.fail(p_case, 'expected error ' || p_sqlstate || ' ' || coalesce(p_message, '')
        || ', got ' || SQLSTATE || ' ' || SQLERRM);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.id(p_kind text, p_n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT format('b7160000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'b701' WHEN 'us' THEN 'b702' WHEN 'ca' THEN 'b703' WHEN 'eq' THEN 'b704'
                       WHEN 'ta' THEN 'b705' WHEN 'oc' THEN 'b706' WHEN 'ed' THEN 'b707' WHEN 'co' THEN 'b708'
                       WHEN 'ti' THEN 'b709' WHEN 'te' THEN 'b70a' WHEN 'sg' THEN 'b70b' WHEN 'gr' THEN 'b70c'
                       WHEN 'sl' THEN 'b70d' WHEN 'in' THEN 'b70e' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_persona(p_n int) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', pg_temp.id('au', p_n)::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.as_anon() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', '', true),
         set_config('request.jwt.claim.role', 'anon', true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_ig_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.put(p_k text, p_v text) RETURNS text LANGUAGE sql AS $$
  INSERT INTO t_ig_ctx (k, v) VALUES (p_k, p_v) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v RETURNING v;
$$;

CREATE OR REPLACE FUNCTION pg_temp.hoy() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (now() AT TIME ZONE 'America/Caracas')::date;
$$;

-- The week of a registration, as the metric computes it.
CREATE OR REPLACE FUNCTION pg_temp.semana(p timestamptz) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT date_trunc('week', p AT TIME ZONE
           coalesce(nullif(current_setting('app.zona_horaria', true), ''), 'America/Caracas'))::date::text;
$$;

-- listado of the fixture people, in the returned order: 'Pn:estado:<cp><gv>' (t/f).
CREATE OR REPLACE FUNCTION pg_temp.lst(p_campus uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(l.apellido || ':' || l.estado || ':'
                             || CASE WHEN l.inicio_corto_plazo THEN 't' ELSE 'f' END
                             || CASE WHEN l.entro_grupo_vida THEN 't' ELSE 'f' END, ',' ORDER BY l.ordinality), '-')
    FROM public.interes_grupo_vida_listado(p_campus) WITH ORDINALITY AS l
   WHERE l.nombre = 'ZZ Ig';
$$;

-- metrica: 'interesados/iniciaron/entraron/sin|wN:i/c/g/s,…' (weeks in the returned order) or '…|-'.
CREATE OR REPLACE FUNCTION pg_temp.met(p_campus uuid) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws('/', m -> 'totales' ->> 'interesados', m -> 'totales' ->> 'iniciaron_corto_plazo',
                        m -> 'totales' ->> 'entraron_grupo_vida', m -> 'totales' ->> 'sin_accion')
         || '|' || coalesce((SELECT string_agg(
                       coalesce((SELECT c.k FROM t_ig_ctx c WHERE c.k LIKE 'w%' AND c.v = w.x ->> 'semana'), w.x ->> 'semana')
                       || ':' || concat_ws('/', w.x ->> 'interesados', w.x ->> 'iniciaron_corto_plazo',
                                                w.x ->> 'entraron_grupo_vida', w.x ->> 'sin_accion'),
                       ',' ORDER BY w.ord)
                       FROM jsonb_array_elements(m -> 'por_semana') WITH ORDINALITY AS w(x, ord)), '-')
    FROM (SELECT public.interes_grupo_vida_metrica(p_campus) AS m) q;
$$;

-- ── fixtures (as postgres) ───────────────────────────────────────────

INSERT INTO t_ig_ctx (k, v) VALUES
  ('t0', (now() - interval '140 days')::text),
  ('w0', pg_temp.semana(now())),
  ('w2', pg_temp.semana(now() - interval '14 days')),
  ('w10', pg_temp.semana(now() - interval '70 days')),
  ('w20', pg_temp.semana(now() - interval '140 days'));

INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ Ig Campus 1', 'ZZIG1'),
  (pg_temp.id('ca', 2), 'ZZ Ig Campus 2', 'ZZIG2');

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'ig-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14, 15, 16, 17]) AS n;
INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, telefono, estado_civil, genero, fecha_nacimiento)
SELECT pg_temp.id('us', n), pg_temp.id('au', n), 'ZZ Ig', 'P' || n, 'ig-' || n || '@example.test', '55500' || lpad(n::text, 2, '0'),
       'Soltero'::public.enum_estado_civil, 'Otro'::public.enum_genero,
       CASE WHEN n = 11 THEN (pg_temp.hoy() - interval '15 years')::date END
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 10, 11, 12, 13, 14, 15, 16, 17]) AS n;
INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'director-general'), (3, 'pastor')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol
ON CONFLICT DO NOTHING;
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', CASE WHEN n IN (3, 15) THEN 2 ELSE 1 END), true
  FROM unnest(ARRAY[2, 3, 4, 5, 10, 11, 12, 13, 14, 15, 16]) AS n;

-- Grupos de Vida: G1 (C1, the director de etapa's) and G2 (C2), current temporada.
INSERT INTO public.segmentos (id, nombre) VALUES (pg_temp.id('sg', 1), 'ZZ Ig Segmento');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Ig Temporada', pg_temp.hoy() - 200, pg_temp.hoy() + 100, true, 'activa');
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, campus_id, activo, estado_aprobacion, eliminado) VALUES
  (pg_temp.id('gr', 1), 'ZZ Ig G1', pg_temp.id('te', 1), pg_temp.id('sg', 1), pg_temp.id('ca', 1), true, 'aprobado', false),
  (pg_temp.id('gr', 2), 'ZZ Ig G2', pg_temp.id('te', 1), pg_temp.id('sg', 1), pg_temp.id('ca', 2), true, 'aprobado', false);
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('us', 12), 'Miembro'::public.enum_rol_grupo, 'activo', now() - interval '30 days', NULL),
  (pg_temp.id('gr', 2), pg_temp.id('us', 15), 'Miembro'::public.enum_rol_grupo, 'activo', now() - interval '49 days', NULL);
INSERT INTO public.segmento_lideres (id, usuario_id, segmento_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('us', 4), pg_temp.id('sg', 1), 'director_etapa'::public.enum_tipo_lider);
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES (pg_temp.id('sl', 1), pg_temp.id('gr', 1));

-- Dream Team tree and Corto Plazo configuration.
INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', n), 'talleres_crecimiento', CASE WHEN p > 0 THEN pg_temp.id('eq', p) END, label, true
  FROM (VALUES (1, 0, 'ZZ Ig R1'), (2, 1, 'ZZ Ig CP'), (3, 2, 'ZZ Ig TCP'), (4, 0, 'ZZ Ig R2')) AS v(n, p, label);
INSERT INTO public.embudo_direcciones_corto_plazo (equipo_id) VALUES (pg_temp.id('eq', 2));

-- Talleres (as the talleres suites build them): TA1 on TCP, TA2 on CP, TA3 on R2.
INSERT INTO public.talleres (id, slug, nombre, dream_team_equipo_id, tipo, vinculo, regimen, cadencia_dias, cierre_inscripcion_offset_dias)
SELECT pg_temp.id('ta', n), 'zz-ig-taller-' || n, 'ZZ Ig Taller ' || n, pg_temp.id('eq', e), 'pareja', NULL, 'cadencia', 7, 0
  FROM (VALUES (1, 3), (2, 2), (3, 4)) AS v(n, e);
INSERT INTO public.operating_core_events (id, kind, estado, title, start_date, visibility_scope, metadata)
SELECT pg_temp.id('oc', n), 'workshop', 'active', 'ZZ Ig Evento ' || n, DATE '2026-01-01', 'talleres_crecimiento', '{}'::jsonb
  FROM generate_series(1, 3) AS n;
INSERT INTO public.taller_ediciones (
  id, operating_core_event_id, taller_id, tipo, link_type, modalidad_inscripcion, estado,
  nombre_snapshot, sesiones_snapshot, duracion_estimada_minutos_snapshot, modalidad_inscripcion_snapshot,
  fecha_inicio, cierre_inscripcion, fecha_fin, firmantes
)
SELECT pg_temp.id('ed', n), pg_temp.id('oc', n), pg_temp.id('ta', n), 'pareja', NULL, 'permanente_custom', 'en_curso',
       'ZZ Ig Edicion ' || n, 5, 60, 'permanente_custom', DATE '2026-01-01', DATE '2026-01-01', DATE '2027-06-30', '[]'::jsonb
  FROM generate_series(1, 3) AS n;
INSERT INTO public.talleres_crecimiento_cohortes (id, taller_id, dream_team_equipo_id, edicion, started_at)
SELECT pg_temp.id('co', n), pg_temp.id('ed', n), pg_temp.id('eq', e), 'ZZ Ig Cohorte ' || n, timestamptz '2026-01-01 12:00+00'
  FROM (VALUES (1, 3), (2, 2), (3, 4)) AS v(n, e);
INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, companero_id, link_type, estado, created_at)
SELECT pg_temp.id('ti', n), pg_temp.id('ed', e), pg_temp.id('co', e), pg_temp.id('us', p),
       CASE WHEN c > 0 THEN pg_temp.id('us', c) END, CASE WHEN c > 0 THEN 'matrimonio' END, estado, ts
  FROM (VALUES (1, 2, 13, 0, 'aprobado', pg_temp.ctx('t0')::timestamptz + interval '35 days'),
               (2, 2, 14, 0, 'aprobado', pg_temp.ctx('t0')::timestamptz - interval '1 day'),
               (3, 1, 14, 0, 'aprobado', pg_temp.ctx('t0')::timestamptz + interval '84 days'),
               (4, 3, 16, 0, 'aprobado', now() - interval '10 days'),
               (5, 1, 16, 0, 'pendiente', now() - interval '10 days'),
               (6, 2, 16, 0, 'retirado', now() - interval '10 days'),
               (7, 1, 5, 15, 'aprobado', now() - interval '56 days')) AS v(n, e, p, c, estado, ts);

-- Interests registered earlier (the RPC stamps now(); these need past dates).
INSERT INTO public.interes_grupo_vida (id, usuario_id, created_at, campus_id) VALUES
  (pg_temp.id('in', 13), pg_temp.id('us', 13), pg_temp.ctx('t0')::timestamptz, pg_temp.id('ca', 1)),
  (pg_temp.id('in', 14), pg_temp.id('us', 14), pg_temp.ctx('t0')::timestamptz, pg_temp.id('ca', 1)),
  (pg_temp.id('in', 15), pg_temp.id('us', 15), now() - interval '70 days', pg_temp.id('ca', 2)),
  (pg_temp.id('in', 16), pg_temp.id('us', 16), now() - interval '14 days', pg_temp.id('ca', 1)),
  (pg_temp.id('in', 17), pg_temp.id('us', 17), now() - interval '7 days', NULL);

GRANT INSERT, SELECT, UPDATE ON t_ig_failures, t_ig_ctx TO authenticated, anon;
GRANT EXECUTE ON FUNCTION pg_temp.fail(text, text), pg_temp.assert_eq(text, text, text),
  pg_temp.assert_raises(text, text, text, text), pg_temp.id(text, int), pg_temp.as_persona(int), pg_temp.as_anon(),
  pg_temp.ctx(text), pg_temp.put(text, text), pg_temp.hoy(), pg_temp.semana(timestamptz), pg_temp.lst(uuid),
  pg_temp.met(uuid)
  TO authenticated, anon;

-- ── a. shape and seed ────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a: every function is SECURITY DEFINER with an empty search_path; grants as designed',
  $q$SELECT coalesce(string_agg(f, ',' ORDER BY f COLLATE "C"), '-')
       FROM unnest(ARRAY['public.taller_es_corto_plazo(uuid)', 'public.interes_grupo_vida_embudo(uuid, timestamptz)',
                         'public.interes_grupo_vida_registrar(text, text)', 'public.interes_grupo_vida_mio()',
                         'public.interes_grupo_vida_listado(uuid)', 'public.interes_grupo_vida_marcar(uuid, text)',
                         'public.interes_grupo_vida_metrica(uuid)']) f
      WHERE NOT (has_function_privilege('authenticated', f, 'EXECUTE') = (f <> 'public.interes_grupo_vida_embudo(uuid, timestamptz)')
                 AND NOT has_function_privilege('anon', f, 'EXECUTE')
                 AND NOT coalesce((SELECT bool_or(a.grantee = 0) FROM pg_proc p, aclexplode(p.proacl) a
                                    WHERE p.oid = f::regprocedure), false)
                 AND (SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = f::regprocedure))$q$,
  '-');
SELECT pg_temp.assert_eq('a: one signature each',
  $q$SELECT coalesce(string_agg(x.proname::text, ',' ORDER BY x.proname::text COLLATE "C"), '-')
       FROM (SELECT p.proname FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('taller_es_corto_plazo', 'interes_grupo_vida_embudo', 'interes_grupo_vida_registrar',
                                  'interes_grupo_vida_mio', 'interes_grupo_vida_listado', 'interes_grupo_vida_marcar',
                                  'interes_grupo_vida_metrica')
              GROUP BY p.proname HAVING count(*) <> 1) x$q$,
  '-');
SELECT pg_temp.assert_eq('a: both tables have RLS on and no privilege for anon / authenticated',
  $q$SELECT string_agg(c.relname::text || ':' || c.relrowsecurity::text || ':'
                       || (has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
                           OR has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE'))::text,
                       ',' ORDER BY c.relname::text COLLATE "C")
       FROM pg_class c
      WHERE c.oid IN ('public.interes_grupo_vida'::regclass, 'public.embudo_direcciones_corto_plazo'::regclass)$q$,
  'embudo_direcciones_corto_plazo:true:false,interes_grupo_vida:true:false');
SELECT pg_temp.assert_eq('a: every «Dirección de Conexión › Grupos de Corto Plazo» node is configured',
  $q$SELECT count(*)::text
       FROM public.dream_team_equipos gcp
       JOIN public.dream_team_equipos con
         ON con.id = gcp.parent_equipo_id AND con.parent_equipo_id IS NULL AND con.label = 'Dirección de Conexión'
      WHERE gcp.label = 'Grupos de Corto Plazo'
        AND NOT EXISTS (SELECT 1 FROM public.embudo_direcciones_corto_plazo d WHERE d.equipo_id = gcp.id)$q$,
  '0');
SELECT pg_temp.assert_eq('a: no Próximo Paso taller is Corto Plazo',
  $q$SELECT coalesce(bool_or(public.taller_es_corto_plazo(t.id)), false)::text
       FROM public.talleres t JOIN public.dream_team_equipos e ON e.id = t.dream_team_equipo_id
      WHERE e.label = 'Próximo Paso'$q$,
  'false');

SET LOCAL ROLE authenticated;

-- ── b. Corto Plazo helper (S2) ───────────────────────────────────────

SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('b: taller_es_corto_plazo: descendant and node true; other tree, NULL and unknown false',
  $q$SELECT concat_ws(',', public.taller_es_corto_plazo(pg_temp.id('ta', 1))::text,
                          public.taller_es_corto_plazo(pg_temp.id('ta', 2))::text,
                          public.taller_es_corto_plazo(pg_temp.id('ta', 3))::text,
                          public.taller_es_corto_plazo(NULL)::text,
                          public.taller_es_corto_plazo(pg_temp.id('ta', 99))::text)$q$,
  'true,true,false,false,false');

-- ── c. registrar / mio (S1) ──────────────────────────────────────────

SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_raises('c: a session without usuarios row is refused',
  $q$SELECT public.interes_grupo_vida_registrar(NULL, NULL)$q$, '42501', 'sin_ficha');
SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_raises('c: an unknown day is refused (names are exact)',
  $q$SELECT public.interes_grupo_vida_registrar('lunes', NULL)$q$, '22023', 'dia_invalido');
SELECT pg_temp.assert_raises('c: a zone over 80 characters is refused',
  $q$SELECT public.interes_grupo_vida_registrar(NULL, repeat('x', 81))$q$, '22023', 'texto_muy_largo');
SELECT pg_temp.as_persona(11);
SELECT pg_temp.assert_raises('c: a minor is refused',
  $q$SELECT public.interes_grupo_vida_registrar('Martes', 'Norte')$q$, '42501', 'menor_de_edad');
SELECT pg_temp.as_persona(12);
SELECT pg_temp.assert_raises('c: a member of a running Grupo de Vida is refused',
  $q$SELECT public.interes_grupo_vida_registrar('Martes', 'Norte')$q$, '23505', 'ya_en_grupo_de_vida');
RESET ROLE;
SELECT pg_temp.assert_eq('c: the refusals wrote nothing',
  $q$SELECT count(*)::text FROM public.interes_grupo_vida
      WHERE usuario_id IN (pg_temp.id('us', 10), pg_temp.id('us', 11), pg_temp.id('us', 12))$q$, '0');
SET LOCAL ROLE authenticated;

SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_eq('c: an adult registers',
  $q$SELECT (pg_temp.put('id10', public.interes_grupo_vida_registrar('Martes', '  Norte  ')::text) IS NOT NULL)::text$q$, 'true');
SELECT pg_temp.assert_eq('c: mio returns the open interest (zona trimmed)',
  $q$SELECT concat_ws('/', coalesce(m ->> 'dia_preferido', '-'), coalesce(m ->> 'zona', '-'), m ->> 'estado',
                          ((m ->> 'id') = pg_temp.ctx('id10'))::text, (m ? 'created_at')::text)
       FROM (SELECT public.interes_grupo_vida_mio() AS m) x$q$,
  'Martes/Norte/abierto/true/true');
SELECT pg_temp.assert_eq('c: registering again returns the same id',
  $q$SELECT (public.interes_grupo_vida_registrar(NULL, 'Sur')::text = pg_temp.ctx('id10'))::text$q$, 'true');
SELECT pg_temp.assert_eq('c: … and overwrites día and zona',
  $q$SELECT concat_ws('/', coalesce(m ->> 'dia_preferido', '-'), coalesce(m ->> 'zona', '-'), m ->> 'estado')
       FROM (SELECT public.interes_grupo_vida_mio() AS m) x$q$,
  '-/Sur/abierto');
SELECT pg_temp.assert_eq('c: a blank zona registers again on the same id',
  $q$SELECT (public.interes_grupo_vida_registrar('Domingo', '   ')::text = pg_temp.ctx('id10'))::text$q$, 'true');
SELECT pg_temp.assert_eq('c: … and is stored as NULL',
  $q$SELECT concat_ws('/', coalesce(m ->> 'dia_preferido', '-'), coalesce(m ->> 'zona', '-'))
       FROM (SELECT public.interes_grupo_vida_mio() AS m) x$q$,
  'Domingo/-');
SELECT pg_temp.assert_eq('c: … then set again',
  $q$SELECT (public.interes_grupo_vida_registrar(NULL, 'Sur')::text = pg_temp.ctx('id10'))::text$q$, 'true');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_eq('c: mio is NULL without an open interest',
  $q$SELECT coalesce(public.interes_grupo_vida_mio()::text, 'NULL')$q$, 'NULL');
RESET ROLE;
SELECT pg_temp.assert_eq('c: one open row for the newcomer, campus = their only campus',
  $q$SELECT string_agg(i.estado || '/' || (i.campus_id = pg_temp.id('ca', 1))::text || '/' || coalesce(i.zona, '-')
                       || '/' || (i.id::text = pg_temp.ctx('id10'))::text, ',')
       FROM public.interes_grupo_vida i WHERE i.usuario_id = pg_temp.id('us', 10)$q$,
  'abierto/true/Sur/true');
SET LOCAL ROLE authenticated;

-- ── d. listado (S3) ──────────────────────────────────────────────────

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('d: the director general lists the people of their campus, newest first, with the funnel',
  'SELECT pg_temp.lst(NULL)', 'P10:abierto:ff,P16:abierto:ff,P13:abierto:tf,P14:abierto:ff');
SELECT pg_temp.assert_eq('d: … with contact and preferences',
  $q$SELECT string_agg(l.apellido || '=' || coalesce(l.telefono, '-') || '/' || coalesce(l.email, '-') || '/'
                       || coalesce(l.dia_preferido, '-') || '/' || coalesce(l.zona, '-'), ',' ORDER BY l.apellido COLLATE "C")
       FROM public.interes_grupo_vida_listado(NULL) l
      WHERE l.usuario_id IN (pg_temp.id('us', 10), pg_temp.id('us', 13))$q$,
  'P10=5550010/ig-10@example.test/-/Sur,P13=5550013/ig-13@example.test/-/-');
SELECT pg_temp.assert_eq('d: … and nobody of another campus', 'SELECT pg_temp.lst(pg_temp.id(''ca'', 2))', '-');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('d: the pastor lists their campus', 'SELECT pg_temp.lst(NULL)', 'P15:abierto:tt');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('d: the admin lists everybody',
  'SELECT pg_temp.lst(NULL)', 'P10:abierto:ff,P17:abierto:ff,P16:abierto:ff,P15:abierto:tt,P13:abierto:tf,P14:abierto:ff');
SELECT pg_temp.assert_eq('d: … and p_campus narrows',
  'SELECT pg_temp.lst(pg_temp.id(''ca'', 1))', 'P10:abierto:ff,P16:abierto:ff,P13:abierto:tf,P14:abierto:ff');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('d: the director de etapa cannot list',
  'SELECT pg_temp.lst(NULL)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('d: a plain member cannot list', 'SELECT pg_temp.lst(NULL)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_raises('d: the newcomer cannot list', 'SELECT pg_temp.lst(NULL)', '42501', 'sin_autoridad');

-- ── e. marcar (S3) ───────────────────────────────────────────────────

SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_raises('e: the director de etapa cannot mark',
  $q$SELECT public.interes_grupo_vida_marcar(pg_temp.id('in', 14), 'descartado')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('e: a plain member cannot mark',
  $q$SELECT public.interes_grupo_vida_marcar(pg_temp.id('in', 14), 'descartado')$q$, '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_raises('e: an invalid estado is refused',
  $q$SELECT public.interes_grupo_vida_marcar(pg_temp.id('in', 13), 'abierto')$q$, '22023', 'estado_invalido');
SELECT pg_temp.assert_raises('e: an interest outside the scope is not found',
  $q$SELECT public.interes_grupo_vida_marcar(pg_temp.id('in', 15), 'ubicado')$q$, 'P0002', 'interes_no_encontrado');
SELECT pg_temp.assert_raises('e: an unknown id is not found',
  $q$SELECT public.interes_grupo_vida_marcar(pg_temp.id('in', 99), 'ubicado')$q$, 'P0002', 'interes_no_encontrado');
RESET ROLE;
SELECT pg_temp.assert_eq('e: the refusals changed nothing',
  $q$SELECT string_agg(estado, ',' ORDER BY id) FROM public.interes_grupo_vida
      WHERE id IN (pg_temp.id('in', 13), pg_temp.id('in', 14), pg_temp.id('in', 15))$q$,
  'abierto,abierto,abierto');
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('e: the director general marks descartado',
  $q$SELECT 'ok' FROM (SELECT public.interes_grupo_vida_marcar(pg_temp.id('in', 14), 'descartado')) x$q$, 'ok');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('e: the pastor marks ubicado',
  $q$SELECT 'ok' FROM (SELECT public.interes_grupo_vida_marcar(pg_temp.id('in', 15), 'ubicado')) x$q$, 'ok');
SELECT pg_temp.as_persona(15);
SELECT pg_temp.assert_eq('e: mio is NULL once the open row is marked',
  $q$SELECT coalesce(public.interes_grupo_vida_mio()::text, 'NULL')$q$, 'NULL');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('e: the listado shows every estado',
  'SELECT pg_temp.lst(NULL)', 'P10:abierto:ff,P17:abierto:ff,P16:abierto:ff,P15:ubicado:tt,P13:abierto:tf,P14:descartado:ff');

-- ── f. metrica (S4) ──────────────────────────────────────────────────

SELECT pg_temp.as_persona(2);
SELECT pg_temp.assert_eq('f: the director general gets totals and weeks of their campus (marked ones count)',
  'SELECT pg_temp.met(NULL)', '4/1/0/3|w0:1/0/0/1,w2:1/0/0/1,w20:2/1/0/1');
SELECT pg_temp.assert_eq('f: … nothing of another campus', 'SELECT pg_temp.met(pg_temp.id(''ca'', 2))', '0/0/0/0|-');
SELECT pg_temp.as_persona(3);
SELECT pg_temp.assert_eq('f: the pastor: a companero in Corto Plazo and a GdV join, both counted',
  'SELECT pg_temp.met(NULL)', '1/1/1/0|w10:1/1/1/0');
SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_eq('f: the admin by campus (C1)',
  'SELECT pg_temp.met(pg_temp.id(''ca'', 1))', '4/1/0/3|w0:1/0/0/1,w2:1/0/0/1,w20:2/1/0/1');
SELECT pg_temp.assert_eq('f: the admin by campus (C2)', 'SELECT pg_temp.met(pg_temp.id(''ca'', 2))', '1/1/1/0|w10:1/1/1/0');
SELECT pg_temp.as_persona(4);
SELECT pg_temp.assert_eq('f: the director de etapa gets the counts of the campus of their groups',
  'SELECT pg_temp.met(NULL)', '4/1/0/3|w0:1/0/0/1,w2:1/0/0/1,w20:2/1/0/1');
SELECT pg_temp.assert_eq('f: … nothing outside it', 'SELECT pg_temp.met(pg_temp.id(''ca'', 2))', '0/0/0/0|-');
SELECT pg_temp.assert_eq('f: … counts only: no names, no person ids',
  $q$SELECT (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(m) k) || '|'
            || (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(m -> 'por_semana' -> 0) k) || '|'
            || (m::text LIKE '%ZZ Ig%' OR m::text LIKE '%' || pg_temp.id('us', 13)::text || '%'
                OR m::text LIKE '%' || pg_temp.id('in', 13)::text || '%')::text
       FROM (SELECT public.interes_grupo_vida_metrica(NULL) AS m) x$q$,
  'por_semana,totales|entraron_grupo_vida,iniciaron_corto_plazo,interesados,semana,sin_accion|false');
SELECT pg_temp.as_persona(5);
SELECT pg_temp.assert_raises('f: a plain member gets no metric', 'SELECT pg_temp.met(NULL)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(10);
SELECT pg_temp.assert_raises('f: the newcomer gets no metric', 'SELECT pg_temp.met(NULL)', '42501', 'sin_autoridad');
SELECT pg_temp.as_persona(9);
SELECT pg_temp.assert_raises('f: a session without usuarios row gets no metric', 'SELECT pg_temp.met(NULL)', '42501', 'sin_autoridad');

-- ── g. anon and direct access ────────────────────────────────────────

SELECT pg_temp.as_persona(1);
SELECT pg_temp.assert_raises('g: authenticated cannot read interes_grupo_vida',
  'SELECT count(*) FROM public.interes_grupo_vida', '42501');
SELECT pg_temp.assert_raises('g: authenticated cannot read embudo_direcciones_corto_plazo',
  'SELECT count(*) FROM public.embudo_direcciones_corto_plazo', '42501');
SELECT pg_temp.assert_raises('g: authenticated cannot run the internal funnel rule',
  $q$SELECT * FROM public.interes_grupo_vida_embudo(pg_temp.id('us', 13), now())$q$, '42501');

RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.as_anon();
SELECT pg_temp.assert_raises('g: anon cannot register', $q$SELECT public.interes_grupo_vida_registrar(NULL, NULL)$q$, '42501');
SELECT pg_temp.assert_raises('g: anon cannot read mio', 'SELECT public.interes_grupo_vida_mio()', '42501');
SELECT pg_temp.assert_raises('g: anon cannot list', 'SELECT count(*) FROM public.interes_grupo_vida_listado(NULL)', '42501');
SELECT pg_temp.assert_raises('g: anon cannot mark',
  $q$SELECT public.interes_grupo_vida_marcar(pg_temp.id('in', 13), 'ubicado')$q$, '42501');
SELECT pg_temp.assert_raises('g: anon gets no metric', 'SELECT public.interes_grupo_vida_metrica(NULL)', '42501');
SELECT pg_temp.assert_raises('g: anon cannot run taller_es_corto_plazo',
  $q$SELECT public.taller_es_corto_plazo(pg_temp.id('ta', 1))$q$, '42501');

RESET ROLE;
SELECT pg_temp.assert_eq('g: anon changed nothing',
  $q$SELECT estado FROM public.interes_grupo_vida WHERE id = pg_temp.id('in', 13)$q$, 'abierto');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_ig_failures);
END;
$$;
