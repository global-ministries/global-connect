-- S6 (odd/tasks/copiloto.md, L19: "no deberia contar el mismo voluntario en
-- dos filas.. revisa todo para que podamos tener datos fiables") — each
-- person counts once per number: migration
-- 20261208450000_copiloto_conteos_distintos.sql (uno_a_uno_iglesia_resumen,
-- talleres_iglesia_resumen, gdv_iglesia_salud) and the in-place change of
-- 20261208430000_copiloto_direcciones_2.sql (uno_a_uno_segmentos_resumen,
-- talleres_por_taller_resumen).
--
-- Covers:
--   u. 1 a 1: A has two filas (the couple fila «A+B» of G1 and their own of
--      G2 and G4); B has their own of G3. The DG's uno_a_uno_iglesia_resumen
--      counts A once (atrasado in a fila → atrasado), B once (the couple fila
--      is A's, its usuario_id; B counts through their own fila, al día), as
--      do the admin's numbers (delta over the staging baseline); the source
--      rows still hold A twice.
--   s. 1 a 1 per segmento (admin): A once in Seg 1 (two filas there) and once
--      in Seg 2 (own fila): A shows in each segmento row; totales count A
--      once (delta over the baseline).
--   t. Talleres: P is aprobado in active grupos of two talleres, R pendiente in
--      two ediciones, S aprobado sin grupo in two, P has two certificados this
--      month: each counts once in talleres_iglesia_resumen (admin delta), while
--      talleres_por_taller_resumen lists P under each taller. A couple
--      inscripción (C1 principal, C2 companero; one row) counts two persons;
--      C2, then also principal of an inscripción of their own, counts once.
--   g. Grupos de Vida: M is present in G1 and G2 the same week: presentes
--      counts M once, for the admin (p_segmento Seg 1) and the director
--      general; porcentaje is the average of each group's % (S8,
--      20261208460000: G1 100, G2 50, G3 no report 0). Two weeks (p_semanas 2)
--      for the admin and the Dirección de Grupos de Vida (direccion_gdv): the
--      marks of a no_hubo_reunion event (N in G1) count neither in presentes
--      nor in porcentaje (G1, only «no hubo reunión» that week, is out).
--   i. Interest in Grupos de Vida: I registered, was marked ubicado and
--      registered again (two rows): interes_grupo_vida_metrica counts I once
--      in totales and once in each week of registration.
--
-- Run against STAGING, after applying both migrations, inside a transaction
-- that is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- state is written as the connection role. Before 20261208450000 (and the
-- 430000 change) u1, u2, s1, s2, t1, t3, t4, g1, g2 and i1 fail with the row
-- counts (RED); u3 (the per-fila source) and t2 (per taller, P in each) pin
-- the per-row breakdowns, which do not change.
--
-- Staging must hold the Grupos de Vida root (g2 reports it missing).
--
-- Dates: H = talleres_hoy() (H - 7 is in the last complete week).
--
-- People (usuario n, «ZZ Cd3P», apellido 'U' || n; account for 1-3):
--   1 ADMIN · 2 DG (director-general, Seg 1 and Seg 2) · 3 DGDV
--   (dream_team.direct on the staging Grupos de Vida root) · 10 A · 11 B (A's
--   spouse; A sorts first) · 12 DE1 (director de etapa of Seg 1: G1, G2, G3)
--   · 13 DE2 (of Seg 2: G4) · 20 M (member of G1 and G2) · 21 N (G1) · 22 X
--   (G2) · 23 BM (G3) · 24 Y (G4) · 41 P · 42 Q · 43 R · 44 S · 45 C1 · 46 C2.
-- Grupos de Vida: G1 (Seg 1) led by A and B · G2 (Seg 1) by A · G3 (Seg 1)
--   by B · G4 (Seg 2) by A. Last complete week (H - 7): G1 M, N presente; G2
--   M presente, X ausente. The week before (H - 14): G1 no_hubo_reunion with
--   N marked presente; G2 X presente. 1 a 1: B → BM realizado an hour ago
--   (B's own fila); nobody else has one.
-- Talleres: X1 root → X2 (TA), X3 (TB); ediciones EA, EB en curso; grupos
--   TGA, TGB activo. P aprobado in TGA and TGB; Q aprobado in TGA; R
--   pendiente in EA and EB; S aprobado sin grupo in EA and EB; certificados
--   this month for P's two inscripciones. Added after t2: C1 and C2 aprobado
--   in TGA as a couple (one inscripción, C2 companero); then C2 aprobado in
--   TGB as principal.
-- Interest: 25 I (campus CZ, fixture only) has an ubicado interest 14 days
--   old and an abierto one of today; no group, no taller.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_cd3_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_cd3_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;
CREATE TEMP TABLE t_cd3_base (k text PRIMARY KEY, v jsonb) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_cd3_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0b40000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'eq' THEN 'a004' WHEN 'sg' THEN 'a007'
                       WHEN 'te' THEN 'a008' WHEN 'gr' THEN 'a009' WHEN 'sl' THEN 'a00a' WHEN 'ev' THEN 'a00b'
                       WHEN 'ta' THEN 'a011' WHEN 'oc' THEN 'a012' WHEN 'ed' THEN 'a013' WHEN 'co' THEN 'a014'
                       WHEN 'tg' THEN 'a015' WHEN 'in' THEN 'a016' WHEN 'ce' THEN 'a017' WHEN 'uo' THEN 'a019' WHEN 'ca' THEN 'a003' WHEN 'ig' THEN 'a01b' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v::date FROM t_cd3_ctx WHERE k = p_k;
$$;

-- What p_sql returns to person p_n as authenticated; {"error": SQLSTATE,
-- "msg": SQLERRM} on error. p_sql must not call pg_temp.
CREATE OR REPLACE FUNCTION pg_temp.llamar(p_n int, p_sql text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_res jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true),
          set_config('request.jwt.claim.sub', CASE WHEN p_n IS NULL THEN '' ELSE pg_temp.id('au', p_n)::text END, true),
          set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  EXECUTE p_sql INTO v_res;
  RESET ROLE;
  RETURN v_res;
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN jsonb_build_object('error', SQLSTATE, 'msg', SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.base(p_k text) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT v FROM t_cd3_base WHERE k = p_k;
$$;

-- a minus b for the given numeric keys of two objects, '|'-joined.
CREATE OR REPLACE FUNCTION pg_temp.delta(a jsonb, b jsonb, p_claves text[]) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN a ? 'error' THEN a::text WHEN b ? 'error' THEN b::text ELSE (
    SELECT string_agg(((a ->> k)::int - (b ->> k)::int)::text, '|' ORDER BY o)
      FROM unnest(p_claves) WITH ORDINALITY AS u(k, o)) END;
$$;

-- 1 a 1: the fixture segments in payload order, 'segmento:lideres:al_dia:atrasados'
-- («ZZ Cd3 » cut), 'none' without any.
CREATE OR REPLACE FUNCTION pg_temp.segs(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE coalesce((
    SELECT string_agg(replace(s ->> 'segmento', 'ZZ Cd3 ', '') || ':' || (s ->> 'lideres') || ':' || (s ->> 'al_dia')
                      || ':' || (s ->> 'atrasados'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'segmentos') WITH ORDINALITY AS x(s, o)
     WHERE s ->> 'segmento' LIKE 'ZZ Cd3 %'), 'none') END;
$$;

-- Talleres: the fixture talleres in payload order, 'taller:grupos:participantes'
-- («ZZ Cd3 » cut), 'none' without any.
CREATE OR REPLACE FUNCTION pg_temp.talls(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE coalesce((
    SELECT string_agg(replace(t ->> 'taller', 'ZZ Cd3 ', '') || ':' || (t ->> 'grupos') || ':' || (t ->> 'participantes'),
                      ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'talleres') WITH ORDINALITY AS x(t, o)
     WHERE t ->> 'taller' LIKE 'ZZ Cd3 %'), 'none') END;
$$;

-- gdv: 'porcentaje:presentes:grupos_con_reporte' per week, most recent first.
CREATE OR REPLACE FUNCTION pg_temp.gdv_sem(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(coalesce(w ->> 'porcentaje', '-') || ':' || (w ->> 'presentes') || ':' || (w ->> 'grupos_con_reporte'),
                      ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'por_semana') WITH ORDINALITY AS x(w, o)) END;
$$;

-- ── fixture 1: people and roles (as the connection role) ─────────────

INSERT INTO t_cd3_ctx (k, v) VALUES
  ('h', public.talleres_hoy()::text),
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1));

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-cd3-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 3) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, cedula, telefono, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 3 THEN pg_temp.id('au', n) END, 'ZZ Cd3P', 'U' || n,
       CASE WHEN n <= 3 THEN 'zz-cd3-' || n || '@example.test' END,
       '98764' || lpad(n::text, 3, '0'), '0414780' || lpad(n::text, 4, '0'), DATE '1990-05-17',
       'Casado'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM (SELECT generate_series(1, 3) UNION ALL SELECT generate_series(10, 13)
        UNION ALL SELECT generate_series(20, 25) UNION ALL SELECT generate_series(41, 46)) AS s(n);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'director-general')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

-- Only what the fixture grants.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 46) n);
-- DGDV directs the Grupos de Vida root. A missing staging root must never
-- become a global (NULL scope) grant; g2 reports it.
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', 3), 'dream_team.direct', 'dream_team', 'equipo', v FROM t_cd3_ctx
 WHERE k = 'gdv_raiz' AND v IS NOT NULL;

-- ── baseline: the admin's numbers before the rest of the fixture ─────

INSERT INTO t_cd3_base (k, v) VALUES
  ('uno', pg_temp.llamar(1, 'SELECT public.uno_a_uno_iglesia_resumen()')),
  ('seg', pg_temp.llamar(1, 'SELECT public.uno_a_uno_segmentos_resumen()')),
  ('tal', pg_temp.llamar(1, 'SELECT public.talleres_iglesia_resumen()'));

-- ── fixture 2: Grupos de Vida, the couple and 1 a 1 ──────────────────

INSERT INTO public.relaciones_usuarios (usuario1_id, usuario2_id, tipo_relacion)
VALUES (pg_temp.id('us', 10), pg_temp.id('us', 11), 'conyuge');

INSERT INTO public.segmentos (id, nombre) VALUES
  (pg_temp.id('sg', 1), 'ZZ Cd3 Seg 1'), (pg_temp.id('sg', 2), 'ZZ Cd3 Seg 2');
INSERT INTO public.temporadas (id, nombre, fecha_inicio, fecha_fin, activa, estado) VALUES
  (pg_temp.id('te', 1), 'ZZ Cd3 Temporada', DATE '2000-01-01', DATE '2099-12-31', true, 'activa');
-- Created long ago: they run every week of the window (S8 leaves a group out of the weeks before it existed).
INSERT INTO public.grupos (id, nombre, temporada_id, segmento_id, activo, estado_aprobacion, eliminado, fecha_creacion)
SELECT pg_temp.id('gr', x.n), 'ZZ Cd3 G' || x.n, pg_temp.id('te', 1), pg_temp.id('sg', x.sg), true, 'aprobado', false,
       TIMESTAMPTZ '2000-01-01 00:00:00+00'
  FROM (VALUES (1, 1), (2, 1), (3, 1), (4, 2)) AS x(n, sg);
INSERT INTO public.segmento_lideres (id, segmento_id, usuario_id, tipo_lider) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('sg', 1), pg_temp.id('us', 12), 'director_etapa'),
  (pg_temp.id('sl', 2), pg_temp.id('sg', 2), pg_temp.id('us', 13), 'director_etapa');
INSERT INTO public.director_etapa_grupos (director_etapa_id, grupo_id) VALUES
  (pg_temp.id('sl', 1), pg_temp.id('gr', 1)), (pg_temp.id('sl', 1), pg_temp.id('gr', 2)),
  (pg_temp.id('sl', 1), pg_temp.id('gr', 3)), (pg_temp.id('sl', 2), pg_temp.id('gr', 4));
INSERT INTO public.director_general_segmentos (usuario_id, segmento_id, alcance) VALUES
  (pg_temp.id('us', 2), pg_temp.id('sg', 1), 'segmento'),
  (pg_temp.id('us', 2), pg_temp.id('sg', 2), 'segmento');
INSERT INTO public.grupo_miembros (grupo_id, usuario_id, rol, estado, fecha_asignacion, fecha_salida)
SELECT pg_temp.id('gr', m.g), pg_temp.id('us', m.u), m.rol::public.enum_rol_grupo, 'activo', pg_temp.d('h') - 100, NULL
  FROM (VALUES (1, 10, 'Líder'), (1, 11, 'Líder'), (1, 20, 'Miembro'), (1, 21, 'Miembro'),
               (2, 10, 'Líder'), (2, 20, 'Miembro'), (2, 22, 'Miembro'),
               (3, 11, 'Líder'), (3, 23, 'Miembro'),
               (4, 10, 'Líder'), (4, 24, 'Miembro')) AS m(g, u, rol);
-- (evento, grupo, days before H, no_hubo_reunion).
INSERT INTO public.eventos_grupo (id, grupo_id, fecha, no_hubo_reunion, conteo_visitantes)
SELECT pg_temp.id('ev', x.ev), pg_temp.id('gr', x.g), pg_temp.d('h') - x.dias, x.no_hubo, 0
  FROM (VALUES (1, 1, 7, false), (2, 2, 7, false), (3, 1, 14, true), (4, 2, 14, false)) AS x(ev, g, dias, no_hubo);
INSERT INTO public.asistencia (evento_grupo_id, usuario_id, presente, tipo_presencia)
SELECT pg_temp.id('ev', a.ev), pg_temp.id('us', a.u), a.p, CASE WHEN a.p THEN 'presente' ELSE 'ausente' END
  FROM (VALUES (1, 20, true), (1, 21, true), (2, 20, true), (2, 22, false), (3, 21, true), (4, 22, true))
       AS a(ev, u, p);

INSERT INTO public.uno_a_uno (id, estado, fecha_hora, realizado_en)
VALUES (pg_temp.id('uo', 1), 'realizado', now() - interval '1 hour', now() - interval '1 hour');
INSERT INTO public.uno_a_uno_personas (uno_a_uno_id, usuario_id, lado) VALUES
  (pg_temp.id('uo', 1), pg_temp.id('us', 11), 'lider'),
  (pg_temp.id('uo', 1), pg_temp.id('us', 23), 'dirigido');

-- ── fixture 3: Talleres ──────────────────────────────────────────────

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Cd3 Raíz'), (2, 1, 'talleres_crecimiento', 'ZZ Cd3 Talleres A'),
               (3, 1, 'talleres_crecimiento', 'ZZ Cd3 Talleres B')) AS v(n, p, experiencia, label);
INSERT INTO public.talleres (id, slug, nombre, dream_team_equipo_id, tipo, vinculo, regimen, cadencia_dias, cierre_inscripcion_offset_dias)
SELECT pg_temp.id('ta', x.n), 'zz-cd3-' || x.n, 'ZZ Cd3 Taller ' || x.letra, pg_temp.id('eq', x.equipo), 'individual', NULL,
       'cadencia', 7, -3
  FROM (VALUES (1, 'A', 2), (2, 'B', 3)) AS x(n, letra, equipo);
INSERT INTO public.operating_core_events (id, kind, estado, title, start_date, visibility_scope, metadata)
SELECT pg_temp.id('oc', n), 'workshop', 'active', 'ZZ Cd3 Evento ' || n, pg_temp.d('h'), 'talleres_crecimiento', '{}'::jsonb
  FROM generate_series(1, 2) AS n;
-- Edición n of taller n, en curso.
INSERT INTO public.taller_ediciones (
  id, operating_core_event_id, taller_id, tipo, link_type, modalidad_inscripcion, estado,
  nombre_snapshot, sesiones_snapshot, duracion_estimada_minutos_snapshot, modalidad_inscripcion_snapshot,
  fecha_inicio, cierre_inscripcion, fecha_fin
)
SELECT pg_temp.id('ed', n), pg_temp.id('oc', n), pg_temp.id('ta', n), 'individual', NULL, 'permanente_custom', 'abierto',
       'ZZ Cd3 E' || n, 6, 90, 'permanente_custom', pg_temp.d('h') - 20, pg_temp.d('h') - 22, pg_temp.d('h') + 30
  FROM generate_series(1, 2) AS n;
INSERT INTO public.talleres_crecimiento_cohortes (id, taller_id, dream_team_equipo_id, edicion, started_at)
SELECT pg_temp.id('co', n), pg_temp.id('ed', n), pg_temp.id('eq', n + 1), 'ZZ Cd3 Cohorte ' || n,
       (pg_temp.d('h') - 20)::timestamptz
  FROM generate_series(1, 2) AS n;
INSERT INTO public.taller_grupos (id, cohorte_id, nombre, capacidad, estado)
SELECT pg_temp.id('tg', n), pg_temp.id('co', n), 'ZZ Cd3 TG' || n, 20, 'activo' FROM generate_series(1, 2) AS n;
-- (inscripción, person, edición, estado, grupo).
INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, estado, grupo_id)
SELECT pg_temp.id('in', x.n), pg_temp.id('ed', x.ed), pg_temp.id('co', x.ed), pg_temp.id('us', x.u), x.estado,
       CASE WHEN x.g IS NULL THEN NULL ELSE pg_temp.id('tg', x.g) END
  FROM (VALUES (1, 41, 1, 'aprobado', 1), (2, 41, 2, 'aprobado', 2), (3, 42, 1, 'aprobado', 1),
               (4, 43, 1, 'pendiente', NULL), (5, 43, 2, 'pendiente', NULL),
               (6, 44, 1, 'aprobado', NULL), (7, 44, 2, 'aprobado', NULL)) AS x(n, u, ed, estado, g);
-- P's two certificados this month (their avisos trigger is not under test: replica for this insert).
SET LOCAL session_replication_role = replica;
INSERT INTO public.taller_certificados (id, inscripcion_id, codigo_verificacion, taller_id, persona_id,
                                        nombre_taller_snapshot, nombre_participante_snapshot, fecha_completitud)
SELECT pg_temp.id('ce', x.i), pg_temp.id('in', x.i), 'ZZCD30000000000' || x.i, pg_temp.id('ed', x.ed), pg_temp.id('us', 41),
       'ZZ Cd3 Taller', 'ZZ Cd3P U41', now()
  FROM (VALUES (1, 1), (2, 2)) AS x(i, ed);
SET LOCAL session_replication_role = origin;

-- ── fixture 4: interest in Grupos de Vida ────────────────────────────

-- I registered, was marked ubicado, and registered again (a second row: only
-- one abierto row per person is unique). Campus CZ holds I only.
INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Cd3 Campus', 'ZZCD31');
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
VALUES (pg_temp.id('us', 25), pg_temp.id('ca', 1), true);
INSERT INTO public.interes_grupo_vida (id, usuario_id, created_at, estado, campus_id) VALUES
  (pg_temp.id('ig', 1), pg_temp.id('us', 25), now() - interval '14 days', 'ubicado', pg_temp.id('ca', 1)),
  (pg_temp.id('ig', 2), pg_temp.id('us', 25), now(), 'abierto', pg_temp.id('ca', 1));

-- ── u. 1 a 1 ─────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('u1: the DG counts DE1, DE2, A once (two filas, atrasado) and B once (own fila, al día)',
  $q$SELECT pg_temp.llamar(2, 'SELECT public.uno_a_uno_iglesia_resumen()')::text$q$,
  jsonb_build_object('alcance', 'cadena', 'lideres', 4, 'al_dia', 1, 'atrasados', 3)::text);
SELECT pg_temp.assert_eq('u2: the fixture adds DG, DE1, DE2, A and B once each to the admin''s numbers',
  $q$SELECT pg_temp.delta(pg_temp.llamar(1, 'SELECT public.uno_a_uno_iglesia_resumen()'), pg_temp.base('uno'),
                          ARRAY['lideres', 'al_dia', 'atrasados'])$q$,
  '5|1|4');
SELECT pg_temp.assert_eq('u3: the rows still hold A twice (couple fila and own fila) and B once, five filas for the DG',
  format($q$SELECT pg_temp.llamar(2, %L)::text$q$,
         format($s$SELECT jsonb_build_object('filas', count(*), 'a', count(*) FILTER (WHERE l.usuario_id = %L::uuid),
                                             'b', count(*) FILTER (WHERE l.usuario_id = %L::uuid),
                                             'pareja', count(*) FILTER (WHERE jsonb_array_length(l.pareja) = 2))
                      FROM public.uno_a_uno_supervision_lideres() l$s$,
                pg_temp.id('us', 10), pg_temp.id('us', 11))),
  jsonb_build_object('filas', 5, 'a', 2, 'b', 1, 'pareja', 1)::text);

-- ── s. 1 a 1 per segmento ────────────────────────────────────────────

SELECT pg_temp.assert_eq('s1: the admin: A once in Seg 1 (two filas there) and once in Seg 2; B once in Seg 1',
  $q$SELECT pg_temp.segs(pg_temp.llamar(1, 'SELECT public.uno_a_uno_segmentos_resumen()'))$q$,
  'Seg 1:4:1:3,Seg 2:3:0:3');
SELECT pg_temp.assert_eq('s2: … totales count DG, DE1, DE2, A and B once each (not per segmento row)',
  $q$SELECT pg_temp.delta(pg_temp.llamar(1, 'SELECT public.uno_a_uno_segmentos_resumen()') -> 'totales',
                          pg_temp.base('seg') -> 'totales', ARRAY['lideres', 'al_dia', 'atrasados'])$q$,
  '5|1|4');

-- ── t. Talleres ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('t1: inscritos activos P and Q, por aprobar R, sin grupo S, certificados P: once each',
  $q$SELECT pg_temp.delta(pg_temp.llamar(1, 'SELECT public.talleres_iglesia_resumen()'), pg_temp.base('tal'),
                          ARRAY['ediciones_abiertas', 'inscritos_activos', 'inscripciones_por_aprobar',
                                'aprobados_sin_grupo', 'certificados_del_mes'])$q$,
  '0|2|1|1|1');
SELECT pg_temp.assert_eq('t2: per taller P counts under each taller (A: P, Q; B: P)',
  $q$SELECT pg_temp.talls(pg_temp.llamar(1, 'SELECT public.talleres_por_taller_resumen()'))$q$,
  'Taller A:1:2,Taller B:1:1');

-- A couple inscripción: C1 principal and C2 companero, one row, aprobado in TGA.
INSERT INTO t_cd3_base (k, v) VALUES ('tal2', pg_temp.llamar(1, 'SELECT public.talleres_iglesia_resumen()'));
INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, companero_id, link_type,
                                         estado, grupo_id)
VALUES (pg_temp.id('in', 8), pg_temp.id('ed', 1), pg_temp.id('co', 1), pg_temp.id('us', 45), pg_temp.id('us', 46),
        'matrimonio', 'aprobado', pg_temp.id('tg', 1));
SELECT pg_temp.assert_eq('t3: one couple inscripción counts two persons: inscritos activos +2; Taller A P, Q, C1, C2',
  $q$SELECT pg_temp.delta(pg_temp.llamar(1, 'SELECT public.talleres_iglesia_resumen()'), pg_temp.base('tal2'),
                          ARRAY['ediciones_abiertas', 'inscritos_activos', 'inscripciones_por_aprobar',
                                'aprobados_sin_grupo', 'certificados_del_mes'])
            || ' / ' || pg_temp.talls(pg_temp.llamar(1, 'SELECT public.talleres_por_taller_resumen()'))$q$,
  '0|2|0|0|0 / Taller A:1:4,Taller B:1:1');
-- C2, companero above, is also principal of their own inscripción, aprobado in TGB.
INSERT INTO public.taller_inscripciones (id, taller_id, cohorte_id, persona_principal_id, estado, grupo_id)
VALUES (pg_temp.id('in', 9), pg_temp.id('ed', 2), pg_temp.id('co', 2), pg_temp.id('us', 46), 'aprobado',
        pg_temp.id('tg', 2));
SELECT pg_temp.assert_eq('t4: C2, companero in one inscripción and principal in another, counts once; Taller B P, C2',
  $q$SELECT pg_temp.delta(pg_temp.llamar(1, 'SELECT public.talleres_iglesia_resumen()'), pg_temp.base('tal2'),
                          ARRAY['ediciones_abiertas', 'inscritos_activos', 'inscripciones_por_aprobar',
                                'aprobados_sin_grupo', 'certificados_del_mes'])
            || ' / ' || pg_temp.talls(pg_temp.llamar(1, 'SELECT public.talleres_por_taller_resumen()'))$q$,
  '0|2|0|0|0 / Taller A:1:4,Taller B:1:2');

-- ── g. Grupos de Vida ────────────────────────────────────────────────

SELECT pg_temp.assert_eq('g1: M present in G1 and G2 the same week counts once (2 people); porcentaje per group (S8): G1 100, G2 50, G3 0 → 50, the DG also G4 0 → 38',
  format($q$SELECT pg_temp.gdv_sem(pg_temp.llamar(1, %L)) || ' / ' || pg_temp.gdv_sem(pg_temp.llamar(2, 'SELECT public.gdv_iglesia_salud(1)'))$q$,
         format('SELECT public.gdv_iglesia_salud(1, %L::uuid)', pg_temp.id('sg', 1))),
  '50:2:2 / 38:2:2');
SELECT pg_temp.assert_eq('g2: two weeks for the admin and the Dirección de GdV (Seg 1): the no_hubo_reunion marks (N in G1) never count; the week before G1 out, G2 100, G3 0 → 50',
  format($q$SELECT pg_temp.gdv_sem(pg_temp.llamar(1, %1$L)) || ' / ' || (pg_temp.llamar(3, %1$L) ->> 'alcance') || '|'
                   || pg_temp.gdv_sem(pg_temp.llamar(3, %1$L))$q$,
         format('SELECT public.gdv_iglesia_salud(2, %L::uuid)', pg_temp.id('sg', 1))),
  '50:2:2,50:1:2 / direccion_gdv|50:2:2,50:1:2');

-- ── i. interest in Grupos de Vida ────────────────────────────────────

SELECT pg_temp.assert_eq('i1: I, registered twice (ubicado, then again), is one interesado in totales and one in each week',
  format($q$SELECT concat_ws('/', m -> 'totales' ->> 'interesados', m -> 'totales' ->> 'iniciaron_corto_plazo',
                             m -> 'totales' ->> 'entraron_grupo_vida', m -> 'totales' ->> 'sin_accion')
                   || '|' || (SELECT string_agg(w ->> 'interesados', ',' ORDER BY o)
                                FROM jsonb_array_elements(m -> 'por_semana') WITH ORDINALITY AS x(w, o))
              FROM (SELECT pg_temp.llamar(1, %L) AS m) q$q$,
         format('SELECT public.interes_grupo_vida_metrica(%L::uuid)', pg_temp.id('ca', 1))),
  '1/0/0/1|1,1');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_cd3_failures);
END;
$$;
