-- T5 (odd/tasks/copiloto.md, S4, S6; L16 «Cobertura propia de Niños», L19
-- «no debería contar el mismo voluntario en dos filas») — migration
-- 20261208440000_ninos_cobertura.sql: ninos_cobertura_minimos,
-- ninos_cobertura_minimo_fijar, ninos_cobertura_area_turnos,
-- ninos_cobertura_resumen and ninos_cobertura_minimos_leer.
--
-- Covers:
--   a. Audience of ninos_cobertura_resumen: admin and pastor 'iglesia' (same
--      payload); the Experiencia director and the Niños director 'dream_team'
--      (same data); the Waumba coordinator 'ninos'; a sub-área coordinator,
--      the DPS director (subtree without Niños), a plain member and a call
--      without session sin_autoridad (42501).
--   b. Coverage of the next Sunday (fecha), puestos at one level, the área
--      per turno (S6): without a director minimum the área's minimum is the
--      sum of its salón minimums; the director's value wins (0 included);
--      esperados = distinct people (a person with two servicios in the área
--      once; a person called by two áreas once: in the área with puestos that
--      turno, else the first by label, the same for every caller); salón
--      rows are detail (each person in one salón that day, the day row first,
--      a salón of the área they count in) and never enter the totals (totals equal the área filas' sums, and stay
--      when a salón minimum changes under a director minimum); a weekday
--      turno and a turno the área does not serve are not listed; each
--      audience narrowed to its áreas.
--   c. Writes: the Niños director, the área coordinator, the Experiencia
--      director and the admin set área minimums (returned value, upsert, 0
--      kept), read back as the owner; sin_autoridad for a sub-área
--      coordinator on the área, another área's coordinator, the DPS director,
--      a member, no session and a NULL equipo; minimo_invalido (-1, 101,
--      NULL); turno_invalido (unknown, inactive, not served by the área);
--      equipo_invalido (DPS, the Dirección de Niños); equipo_no_es_area (a
--      sub-área, also by its own coordinator); rejected writes leave the
--      table unchanged; authenticated cannot read or write the table.
--   d. Dream Team untouched: dream_team_cobertura_resumen and
--      dream_team_areas_resumen return identical payloads before and after the
--      Niños minimums are written (admin, Experiencia, Niños and DPS
--      directors), and they are not trivial (the DPS turno below its minimum).
--   e. Counts only: exact key sets; no person's name or id in any payload.
--   f. Catalog: definer, volatility, empty search_path, one signature each,
--      EXECUTE for authenticated only (none for the internal
--      ninos_cobertura_area_turnos); anon gets 42501; RLS on the table with
--      no policy and no privilege for authenticated.
--   g. The editor's read, ninos_cobertura_minimos_leer: exact payload for the
--      Niños director (before and after the minimums), the Waumba coordinator
--      and the admin (the pastor and the Experiencia director read the same as
--      the admin and the Niños director); saved 0 (a number) vs none (null);
--      a turno not on the next Sunday (T4) listed; minimo_efectivo is the
--      minimum ninos_cobertura_resumen uses; sin_autoridad for a sub-área
--      coordinator, the DPS director, a member and no session; exact key sets;
--      no person's name or id.
--
-- Run against STAGING, after applying the migration, inside a transaction that
-- is discarded. The last statement raises 'SUITE_RESULT: ALL OK' (or the
-- failing cases), which also rolls everything back. Calls run under SET LOCAL
-- ROLE authenticated with request.jwt.claim.sub set to the fixture auth id;
-- the fixture is written as the connection role (the minimums through the
-- RPC). Before the migration every case of the new objects fails (42883 /
-- 42P01), RED; d stays green (it pins the existing behavior).
--
-- Dates: D = the next Sunday of ninos_hoy() (today when it is Sunday).
--
-- People (usuario n = auth n for 1-8, «ZZ NcP»): 1 ADMIN · 2 PASTOR · 3 EXP
--   (direct on Experiencia) · 4 NIN (direct on Niños) · 5 COORD-W (coordinate
--   on Waumba) · 6 COORD-ANF (coordinate on Anfitriones) · 7 DPS (direct on
--   DPS) · 8 MIEMBRO. Volunteers 20-29 (no account), main campus C1.
-- Tree: Experiencia → Niños → Waumba (salones W1 min 2, W2 min 0) →
--   Anfitriones, Líderes; Niños → UpStreet (salón U1 min 1) → Líderes de
--   grupo; Experiencia → DPS → Producción. Otra → Otra Niños (salón O1 min 1).
-- Turnos (C1): T1 «9:00», T2 «11:30», T3 «17:00» on Sundays, T4 «Miércoles»
--   19:00 on Wednesdays, T5 «Inactivo» Sundays 08:00 inactive. Waumba lists
--   T1, T2, T4 (its subtree serves those only); DPS lists T1 with the Dream
--   Team minimum 2.
-- Servicios (all activo, weekly; servicio n of person n, 128/129 of 28/29):
--   V20 Líderes T1 salón W1 · V21 Líderes T1 salón W1, moved to W2 on D · V22
--   Anfitriones T1 · V23 Anfitriones T2 · V24 Anfitriones without turno · V25
--   Líderes de grupo T2 salón U1 · V26 Otra Niños T1 salón O1 · V27 Waumba T2
--   · V28 Anfitriones T1 and (128) Líderes T1 salón W1 · V29 Anfitriones T1
--   salón W1 and (129) Líderes de grupo T1 salón U1 (Waumba and UpStreet).
-- Minimums written (c1): Waumba T1 3 (NIN), Waumba T2 1 (COORD-W), Waumba T4
--   4 (NIN), UpStreet T3 2 (EXP), Otra Niños T1 1 (ADMIN), UpStreet T2 5 then
--   0 (NIN); last (b10) UpStreet T1 0 (NIN).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_nc_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_nc_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;
CREATE TEMP TABLE t_nc_base (fase text, n int, fn text, v jsonb, PRIMARY KEY (fase, n, fn)) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_nc_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('c0440000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'ca' THEN 'a003' WHEN 'eq' THEN 'a004'
                       WHEN 'ro' THEN 'a005' WHEN 'se' THEN 'a006' WHEN 'tu' THEN 'a007' WHEN 'sa' THEN 'a008'
                       WHEN 'xx' THEN 'a0ff' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v::date FROM t_nc_ctx WHERE k = p_k;
$$;

-- What p_sql returns to person p_n (NULL = no session) as authenticated;
-- {"error": SQLSTATE, "msg": SQLERRM} on error. p_sql must not call pg_temp.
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

-- ninos_cobertura_minimo_fijar(equipo, turno, minimo) by person p_n:
-- the returned minimum, or 'SQLSTATE message'.
CREATE OR REPLACE FUNCTION pg_temp.fijar(p_n int, p_equipo uuid, p_turno uuid, p_minimo int)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v jsonb := pg_temp.llamar(p_n, format('SELECT to_jsonb(public.ninos_cobertura_minimo_fijar(%L::uuid, %L::uuid, %s))',
                                        p_equipo, p_turno, coalesce(p_minimo::text, 'NULL')));
BEGIN
  RETURN CASE WHEN jsonb_typeof(v) = 'object' AND v ? 'error' THEN (v ->> 'error') || ' ' || (v ->> 'msg')
              ELSE v::text END;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.resumen(p_n int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.llamar(p_n, 'SELECT public.ninos_cobertura_resumen()');
$$;

CREATE OR REPLACE FUNCTION pg_temp.leer(p_n int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.llamar(p_n, 'SELECT public.ninos_cobertura_minimos_leer()');
$$;

-- The fixture number n of a uuid built by pg_temp.id(p_kind, n); '?' for any other.
CREATE OR REPLACE FUNCTION pg_temp.n(p_kind text, p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN left(p::text, 24) = left(pg_temp.id(p_kind, 0)::text, 24)
              THEN ('x' || right(p::text, 8))::bit(32)::int::text ELSE '?' END;
$$;

-- The fixture áreas of a ninos_cobertura_minimos_leer payload in payload order:
-- 'área(eq n,ca n):T n/turno/dia/hh:mm/minimo_guardado/suma_salones/minimo_efectivo …'
-- («ZZ Nc » cut, NULL minimo_guardado = '-'), ' ; '-joined; 'none' without any.
CREATE OR REPLACE FUNCTION pg_temp.leer_txt(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN (p ->> 'error') || ' ' || (p ->> 'msg') ELSE coalesce((
    SELECT string_agg(replace(a ->> 'area', 'ZZ Nc ', '') || '(eq' || pg_temp.n('eq', (a ->> 'area_id')::uuid)
                      || ',ca' || pg_temp.n('ca', (a ->> 'campus_id')::uuid) || '):'
                      || coalesce((SELECT string_agg(concat_ws('/', 'T' || pg_temp.n('tu', (t ->> 'turno_id')::uuid),
                                                         replace(t ->> 'turno', 'ZZ Nc ', ''), t ->> 'dia',
                                                         left(t ->> 'hora', 5), coalesce(t ->> 'minimo_guardado', '-'),
                                                         t ->> 'suma_salones', t ->> 'minimo_efectivo'), ' ' ORDER BY o2)
                                     FROM jsonb_array_elements(a -> 'turnos') WITH ORDINALITY AS y(t, o2)), 'none'),
                      ' ; ' ORDER BY o)
      FROM jsonb_array_elements(p -> 'areas') WITH ORDINALITY AS x(a, o)
     WHERE a ->> 'area' LIKE 'ZZ Nc %'), 'none') END;
$$;

-- 'alcance|puestos|puestos_cubiertos|porcentaje_cobertura|turnos_sin_cubrir' (NULL = '-').
CREATE OR REPLACE FUNCTION pg_temp.tot(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN (p ->> 'error') || ' ' || (p ->> 'msg')
              ELSE concat_ws('|', p ->> 'alcance', p ->> 'puestos', p ->> 'puestos_cubiertos',
                             coalesce(p ->> 'porcentaje_cobertura', '-'), p ->> 'turnos_sin_cubrir') END;
$$;

-- The fixture filas in payload order: 'hh:mm|area|tipo|salón or área|minimo|esperados|faltan'
-- («ZZ Nc » cut), comma-joined; 'none' without any.
CREATE OR REPLACE FUNCTION pg_temp.filas(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN (p ->> 'error') || ' ' || (p ->> 'msg') ELSE coalesce((
    SELECT string_agg(concat_ws('|', left(f ->> 'hora', 5), replace(f ->> 'area', 'ZZ Nc ', ''), f ->> 'tipo',
                                replace(coalesce(f ->> 'salon', f ->> 'area'), 'ZZ Nc ', ''),
                                f ->> 'minimo', f ->> 'esperados', f ->> 'faltan'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'filas') WITH ORDINALITY AS x(f, o)
     WHERE f ->> 'area' LIKE 'ZZ Nc %'), 'none') END;
$$;

-- The keys of a jsonb object, sorted and comma-joined.
CREATE OR REPLACE FUNCTION pg_temp.claves(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(p) k)
              ELSE coalesce(p::text, 'NULL') END;
$$;

-- The distinct key sets of the objects of a jsonb array, '|'-joined.
CREATE OR REPLACE FUNCTION pg_temp.claves_filas(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT string_agg(DISTINCT pg_temp.claves(x), '|') FROM jsonb_array_elements(p) x;
$$;

-- The fixture rows of ninos_cobertura_minimos, 'equipo n|turno n|minimo' sorted.
-- plpgsql: the body is not resolved until called, so the RED run (table
-- missing) still reaches the final DO block. VOLATILE: a STABLE function
-- reads with the snapshot of the statement that calls it, which would miss
-- rows written earlier in that same statement. Called as the owner (outside
-- pg_temp.llamar): no API role can read the table.
CREATE OR REPLACE FUNCTION pg_temp.minimos() RETURNS text LANGUAGE plpgsql VOLATILE AS $$
BEGIN
  RETURN (SELECT coalesce(string_agg(e.n || '|' || t.n || '|' || m.minimo, ',' ORDER BY e.n, t.n), 'none')
            FROM public.ninos_cobertura_minimos m
            JOIN generate_series(1, 20) AS e(n) ON m.equipo_id = pg_temp.id('eq', e.n)
            JOIN generate_series(1, 9) AS t(n) ON m.turno_id = pg_temp.id('tu', t.n));
END;
$$;

-- Snapshot of the Dream Team payloads of persons 1, 3, 4 and 7 under p_fase.
CREATE OR REPLACE FUNCTION pg_temp.foto_dream_team(p_fase text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_nc_base (fase, n, fn, v)
  SELECT p_fase, x.n, f.fn, pg_temp.llamar(x.n, 'SELECT public.' || f.fn || '()')
    FROM unnest(ARRAY[1, 3, 4, 7]) AS x(n)
    CROSS JOIN unnest(ARRAY['dream_team_cobertura_resumen', 'dream_team_areas_resumen']) AS f(fn);
$$;

-- ── fixture 1: people ────────────────────────────────────────────────

INSERT INTO t_nc_ctx (k, v) VALUES
  ('d', (SELECT min(x)::date FROM generate_series(public.ninos_hoy(), public.ninos_hoy() + 6, interval '1 day') AS x
          WHERE extract(dow FROM x) = 0)::text);

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-nc-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 8) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n <= 8 THEN pg_temp.id('au', n) END, 'ZZ NcP', 'U' || n,
       CASE WHEN n <= 8 THEN 'zz-nc-' || n || '@example.test' END,
       'No especificado'::public.enum_estado_civil, 'Otro'::public.enum_genero
  FROM (SELECT generate_series(1, 8) UNION ALL SELECT generate_series(20, 29)) AS s(n);

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', x.n), rs.id
  FROM (VALUES (1, 'admin'), (2, 'pastor')) AS x(n, rol)
  JOIN public.roles_sistema rs ON rs.nombre_interno = x.rol;

-- dream_team_servicio_turnos_validar needs the volunteer's main campus, the
-- campus of the turnos; the roster keeps people whose main campus is C1.
INSERT INTO public.campus (id, nombre, codigo) VALUES (pg_temp.id('ca', 1), 'ZZ Nc Campus 1', 'ZZNC1');
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM generate_series(20, 29) AS n;

-- ── fixture 2: tree, salones, turnos ─────────────────────────────────

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Nc Experiencia'), (2, 1, 'ninos', 'ZZ Nc Niños'),
               (3, 2, 'ninos', 'ZZ Nc Waumba'), (4, 3, 'ninos', 'ZZ Nc Anfitriones'), (5, 3, 'ninos', 'ZZ Nc Líderes'),
               (6, 2, 'ninos', 'ZZ Nc UpStreet'), (7, 6, 'ninos', 'ZZ Nc Líderes de grupo'),
               (8, 1, 'dps', 'ZZ Nc DPS'), (9, 8, 'dps', 'ZZ Nc Producción'),
               (11, 0, 'experiencia', 'ZZ Nc Otra'), (12, 11, 'ninos', 'ZZ Nc Otra Niños'))
       AS v(n, p, experiencia, label);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo)
SELECT pg_temp.id('ro', n), pg_temp.id('eq', n), 'ZZ Nc Voluntario', 'voluntario', true
  FROM unnest(ARRAY[3, 4, 5, 7, 12]) AS n;

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden, min_voluntarios)
SELECT pg_temp.id('sa', v.n), pg_temp.id('ca', 1), pg_temp.id('eq', v.e), v.area, v.nombre, 20, NULL, NULL, v.n, v.minimo
  FROM (VALUES (1, 3, 'waumba', 'ZZ Nc W1', 2), (2, 3, 'waumba', 'ZZ Nc W2', 0),
               (3, 6, 'upstreet', 'ZZ Nc U1', 1), (4, 12, 'upstreet', 'ZZ Nc O1', 1)) AS v(n, e, area, nombre, minimo);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', v.n), pg_temp.id('ca', 1), v.nombre, v.dia::smallint, v.hora::time, 940 + v.n, v.activo, 'semanal'
  FROM (VALUES (1, 'ZZ Nc 9:00', 0, '09:00', true), (2, 'ZZ Nc 11:30', 0, '11:30', true),
               (3, 'ZZ Nc 17:00', 0, '17:00', true), (4, 'ZZ Nc Miércoles', 3, '19:00', true),
               (5, 'ZZ Nc Inactivo', 0, '08:00', false)) AS v(n, nombre, dia, hora, activo);

-- Listings first (they prune assignments): Waumba serves T1, T2, T4; DPS T1
-- with its Dream Team minimum.
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id, min_servidores)
SELECT pg_temp.id('eq', v.e), pg_temp.id('tu', v.t), v.m
  FROM (VALUES (3, 1, 0), (3, 2, 0), (3, 4, 0), (8, 1, 2)) AS v(e, t, m);

-- ── fixture 3: volunteers ────────────────────────────────────────────

-- (servicio, persona, equipo).
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', v.s), pg_temp.id('us', v.n), pg_temp.id('eq', v.e), pg_temp.id('ro', v.e),
       'activo'::public.dream_team_estado, timestamptz '2020-01-01 12:00+00',
       'admin_asignacion'::public.dream_team_transicion_motivo
  FROM (VALUES (20, 20, 5), (21, 21, 5), (22, 22, 4), (23, 23, 4), (24, 24, 4), (25, 25, 7), (26, 26, 12),
               (27, 27, 3), (28, 28, 4), (128, 28, 5), (29, 29, 4), (129, 29, 7)) AS v(s, n, e);

INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', v.s), pg_temp.id('tu', v.t), 'semanal', NULL
  FROM (VALUES (20, 1), (21, 1), (22, 1), (23, 2), (25, 2), (26, 1), (27, 2), (28, 1), (128, 1), (29, 1), (129, 1))
       AS v(s, t);

INSERT INTO public.ninos_voluntario_salon (servicio_id, salon_id)
SELECT pg_temp.id('se', v.s), pg_temp.id('sa', v.sa)
  FROM (VALUES (20, 1), (21, 1), (25, 3), (26, 4), (128, 1), (29, 1), (129, 3)) AS v(s, sa);
INSERT INTO public.ninos_voluntario_salon_dia (servicio_id, turno_id, fecha, salon_id)
VALUES (pg_temp.id('se', 21), pg_temp.id('tu', 1), pg_temp.d('d'), pg_temp.id('sa', 2));

-- Only the grants the fixture needs.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 29) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', x.n), x.cap, 'dream_team', 'equipo', pg_temp.id('eq', x.e)::text
  FROM (VALUES (3, 'dream_team.direct', 1), (4, 'dream_team.direct', 2), (5, 'dream_team.coordinate', 3),
               (6, 'dream_team.coordinate', 4), (7, 'dream_team.direct', 8)) AS x(n, cap, e);

-- ── before any Niños minimum ─────────────────────────────────────────

SELECT pg_temp.foto_dream_team('antes');
INSERT INTO t_nc_base (fase, n, fn, v) VALUES ('antes', 4, 'ninos_cobertura_resumen', pg_temp.resumen(4));
INSERT INTO t_nc_base (fase, n, fn, v) VALUES ('antes', 4, 'ninos_cobertura_minimos_leer', pg_temp.leer(4));

-- ── c. writes ────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: director, área coordinator, Experiencia and admin set área minimums; upsert; 0 kept',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 3),
       pg_temp.fijar(5, pg_temp.id('eq', 3), pg_temp.id('tu', 2), 1),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 4), 4),
       pg_temp.fijar(3, pg_temp.id('eq', 6), pg_temp.id('tu', 3), 2),
       pg_temp.fijar(1, pg_temp.id('eq', 12), pg_temp.id('tu', 1), 1),
       pg_temp.fijar(4, pg_temp.id('eq', 6), pg_temp.id('tu', 2), 5),
       pg_temp.fijar(4, pg_temp.id('eq', 6), pg_temp.id('tu', 2), 0))$q$,
  '3,1,4,2,1,5,0');
-- Read back in its own statement (a fresh snapshot that sees c1's writes), as
-- the owner.
SELECT pg_temp.assert_eq('c1b: … the table holds exactly those minimums (UpStreet T2 kept at 0)',
  $q$SELECT pg_temp.minimos()$q$,
  '3|1|3,3|2|1,3|4|4,6|2|0,6|3|2,12|1|1');

SELECT pg_temp.assert_eq('c2: sin_autoridad: sub-área coordinator on the área, DPS, member, no session, NULL equipo, another área''s coordinator',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(6, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 9),
       pg_temp.fijar(7, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 9),
       pg_temp.fijar(8, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 9),
       pg_temp.fijar(NULL, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 9),
       pg_temp.fijar(4, NULL, pg_temp.id('tu', 1), 9),
       pg_temp.fijar(5, pg_temp.id('eq', 6), pg_temp.id('tu', 1), 9))$q$,
  (SELECT string_agg('42501 sin_autoridad', ',') FROM generate_series(1, 6)));
SELECT pg_temp.assert_eq('c3: minimo_invalido: -1, 101, NULL',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), -1),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), 101),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 1), NULL))$q$,
  '22023 minimo_invalido,22023 minimo_invalido,22023 minimo_invalido');
SELECT pg_temp.assert_eq('c4: turno_invalido: unknown, inactive, not served by Waumba',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('xx', 1), 9),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 5), 9),
       pg_temp.fijar(4, pg_temp.id('eq', 3), pg_temp.id('tu', 3), 9))$q$,
  '22023 turno_invalido,22023 turno_invalido,22023 turno_invalido');
SELECT pg_temp.assert_eq('c5: equipo_invalido: DPS and the Dirección de Niños (no salón) for the admin',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(1, pg_temp.id('eq', 8), pg_temp.id('tu', 1), 9),
       pg_temp.fijar(1, pg_temp.id('eq', 2), pg_temp.id('tu', 1), 9))$q$,
  '22023 equipo_invalido,22023 equipo_invalido');
SELECT pg_temp.assert_eq('c6: equipo_no_es_area: a sub-área minimum is rejected, also for its own coordinator',
  $q$SELECT concat_ws(',',
       pg_temp.fijar(6, pg_temp.id('eq', 4), pg_temp.id('tu', 1), 9),
       pg_temp.fijar(4, pg_temp.id('eq', 7), pg_temp.id('tu', 2), 9),
       pg_temp.fijar(4, pg_temp.id('eq', 5), pg_temp.id('tu', 1), 9))$q$,
  '22023 equipo_no_es_area,22023 equipo_no_es_area,22023 equipo_no_es_area');
SELECT pg_temp.assert_eq('c7: rejected writes left the table as c1 wrote it',
  $q$SELECT pg_temp.minimos()$q$, '3|1|3,3|2|1,3|4|4,6|2|0,6|3|2,12|1|1');
SELECT pg_temp.assert_eq('c8: authenticated cannot read or write the table directly',
  $q$SELECT concat_ws(',',
       pg_temp.llamar(4, 'SELECT to_jsonb(count(*)) FROM public.ninos_cobertura_minimos') ->> 'error',
       pg_temp.llamar(4, format('WITH i AS (INSERT INTO public.ninos_cobertura_minimos (equipo_id, turno_id, minimo) '
                                || 'VALUES (%L, %L, 9) RETURNING 1) SELECT to_jsonb(count(*)) FROM i',
                                pg_temp.id('eq', 3), pg_temp.id('tu', 2))) ->> 'error')$q$,
  '42501,42501');

-- ── after the Niños minimums ─────────────────────────────────────────

SELECT pg_temp.foto_dream_team('despues');

-- ── a. audience ──────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('a1: alcance: admin, pastor iglesia; EXP, NIN dream_team; the Waumba coordinator ninos',
  $q$SELECT string_agg(coalesce(pg_temp.resumen(n) ->> 'alcance', 'error'), ',' ORDER BY n)
       FROM generate_series(1, 5) AS n$q$,
  'iglesia,iglesia,dream_team,dream_team,ninos');
SELECT pg_temp.assert_eq('a2: sin_autoridad for a sub-área coordinator, the DPS director, a member and no session',
  $q$SELECT concat_ws(',', pg_temp.tot(pg_temp.resumen(6)), pg_temp.tot(pg_temp.resumen(7)),
                      pg_temp.tot(pg_temp.resumen(8)), pg_temp.tot(pg_temp.resumen(NULL)))$q$,
  (SELECT string_agg('42501 sin_autoridad', ',') FROM generate_series(1, 4)));
SELECT pg_temp.assert_eq('a3: the pastor reads what the admin reads; EXP the data NIN reads',
  $q$SELECT (NOT pg_temp.resumen(1) ? 'error' AND pg_temp.resumen(2) = pg_temp.resumen(1))::text || '|'
            || (NOT pg_temp.resumen(4) ? 'error'
                AND (pg_temp.resumen(3) - 'alcance') = (pg_temp.resumen(4) - 'alcance'))::text$q$,
  'true|true');

-- ── b. coverage of the next Sunday ───────────────────────────────────

SELECT pg_temp.assert_eq('b1: fecha is the next Sunday for every audience',
  $q$SELECT string_agg(DISTINCT (pg_temp.resumen(n) ->> 'fecha'), ',') FROM unnest(ARRAY[1, 4, 5]) AS n$q$,
  (SELECT pg_temp.d('d')::text));
SELECT pg_temp.assert_eq('b2: before any director minimum, each área''s minimum is the sum of its salón minimums',
  $q$SELECT pg_temp.filas(a) || ' / ' || pg_temp.tot(a)
       FROM (SELECT v AS a FROM t_nc_base WHERE fase = 'antes' AND n = 4 AND fn = 'ninos_cobertura_resumen') x$q$,
  '09:00|UpStreet|area|UpStreet|1|1|0,09:00|UpStreet|salon|U1|1|1|0,'
  || '09:00|Waumba|area|Waumba|2|4|0,09:00|Waumba|salon|W1|2|2|0,'
  || '11:30|UpStreet|area|UpStreet|1|1|0,11:30|UpStreet|salon|U1|1|1|0,'
  || '11:30|Waumba|area|Waumba|2|2|0,11:30|Waumba|salon|W1|2|0|2,'
  || '17:00|UpStreet|area|UpStreet|1|0|1,17:00|UpStreet|salon|U1|1|0|1'
  || ' / dream_team|7|6|86|1');
SELECT pg_temp.assert_eq('b3: the director''s value wins (UpStreet T2 at 0 drops the área and its detail)',
  $q$SELECT pg_temp.filas(j) || ' / ' || pg_temp.tot(j) FROM (SELECT pg_temp.resumen(4) AS j) x$q$,
  '09:00|UpStreet|area|UpStreet|1|1|0,09:00|UpStreet|salon|U1|1|1|0,'
  || '09:00|Waumba|area|Waumba|3|4|0,09:00|Waumba|salon|W1|2|2|0,'
  || '11:30|Waumba|area|Waumba|1|2|0,11:30|Waumba|salon|W1|2|0|2,'
  || '17:00|UpStreet|area|UpStreet|2|0|2,17:00|UpStreet|salon|U1|1|0|1'
  || ' / dream_team|7|5|71|1');
SELECT pg_temp.assert_eq('b4: área total = distinct people: 7 servicios, 5 people at T1; V28 once in Waumba, V29 once in UpStreet',
  format($q$SELECT (SELECT count(*) FROM public.ninos_voluntarios_del_turno(%1$L, %2$L) r
                     WHERE r.esperado AND r.area_id IN (%3$L, %4$L)) || '|'
            || (SELECT count(DISTINCT sv.persona_id) FROM public.ninos_voluntarios_del_turno(%1$L, %2$L) r
                  JOIN public.dream_team_servicios sv ON sv.id = r.servicio_id
                 WHERE r.esperado AND r.area_id IN (%3$L, %4$L)) || '|'
            || (SELECT string_agg(replace(f ->> 'area', 'ZZ Nc ', '') || ':' || (f ->> 'esperados'), ',' ORDER BY f ->> 'area')
                  FROM jsonb_array_elements(pg_temp.resumen(4) -> 'filas') f
                 WHERE f ->> 'tipo' = 'area' AND f ->> 'turno_id' = %1$L)$q$,
         pg_temp.id('tu', 1), pg_temp.d('d'), pg_temp.id('eq', 3), pg_temp.id('eq', 6)),
  '7|5|UpStreet:1,Waumba:4');
SELECT pg_temp.assert_eq('b5: salón detail counts each person once, under the área they count in: V28 (two servicios) in W1; V29 (W1 and U1, counted in UpStreet) in U1',
  $q$SELECT string_agg(replace(f ->> 'salon', 'ZZ Nc ', '') || ':' || (f ->> 'esperados'), ',' ORDER BY f ->> 'salon')
       FROM jsonb_array_elements(pg_temp.resumen(4) -> 'filas') f
      WHERE f ->> 'tipo' = 'salon' AND left(f ->> 'hora', 5) = '09:00'$q$,
  'U1:1,W1:2');
SELECT pg_temp.assert_eq('b6: totals are the área filas'' sums; salón filas never enter them',
  $q$SELECT concat_ws('|',
       (SELECT sum((f ->> 'minimo')::int) FROM jsonb_array_elements(j -> 'filas') f WHERE f ->> 'tipo' = 'area'),
       j ->> 'puestos',
       (SELECT sum(least((f ->> 'esperados')::int, (f ->> 'minimo')::int)) FROM jsonb_array_elements(j -> 'filas') f
         WHERE f ->> 'tipo' = 'area'),
       j ->> 'puestos_cubiertos',
       (SELECT count(*) FROM jsonb_array_elements(j -> 'filas') f
         WHERE f ->> 'tipo' = 'area' AND (f ->> 'faltan')::int > 0),
       j ->> 'turnos_sin_cubrir',
       (SELECT sum((f ->> 'minimo')::int) FROM jsonb_array_elements(j -> 'filas') f))
       FROM (SELECT pg_temp.resumen(4) AS j) x$q$,
  '7|7|5|5|1|1|13');
SELECT pg_temp.assert_eq('b7: the Waumba coordinator: Waumba only',
  $q$SELECT pg_temp.filas(j) || ' / ' || pg_temp.tot(j) FROM (SELECT pg_temp.resumen(5) AS j) x$q$,
  '09:00|Waumba|area|Waumba|3|4|0,09:00|Waumba|salon|W1|2|2|0,'
  || '11:30|Waumba|area|Waumba|1|2|0,11:30|Waumba|salon|W1|2|0|2 / ninos|4|4|100|0');
SELECT pg_temp.assert_eq('b8: the admin also gets the Niños área of another dirección',
  $q$SELECT pg_temp.filas(pg_temp.resumen(1))$q$,
  '09:00|Otra Niños|area|Otra Niños|1|1|0,09:00|Otra Niños|salon|O1|1|1|0,'
  || '09:00|UpStreet|area|UpStreet|1|1|0,09:00|UpStreet|salon|U1|1|1|0,'
  || '09:00|Waumba|area|Waumba|3|4|0,09:00|Waumba|salon|W1|2|2|0,'
  || '11:30|Otra Niños|area|Otra Niños|1|0|1,11:30|Otra Niños|salon|O1|1|0|1,'
  || '11:30|Waumba|area|Waumba|1|2|0,11:30|Waumba|salon|W1|2|0|2,'
  || '17:00|Otra Niños|area|Otra Niños|1|0|1,17:00|Otra Niños|salon|O1|1|0|1,'
  || '17:00|UpStreet|area|UpStreet|2|0|2,17:00|UpStreet|salon|U1|1|0|1');

-- ── g. the editor's read ─────────────────────────────────────────

SELECT pg_temp.assert_eq('g1: before any minimum the director reads no saved value and the salones'' sum as effective',
  $q$SELECT pg_temp.leer_txt(v) FROM t_nc_base WHERE fase = 'antes' AND n = 4 AND fn = 'ninos_cobertura_minimos_leer'$q$,
  'UpStreet(eq6,ca1):T1/9:00/0/09:00/-/1/1 T2/11:30/0/11:30/-/1/1 T3/17:00/0/17:00/-/1/1 T4/Miércoles/3/19:00/-/1/1'
  || ' ; Waumba(eq3,ca1):T1/9:00/0/09:00/-/2/2 T2/11:30/0/11:30/-/2/2 T4/Miércoles/3/19:00/-/2/2');
SELECT pg_temp.assert_eq('g2: the Niños director after c1: their áreas, every turno they serve (T4 on Wednesday too), 0 saved vs none',
  $q$SELECT pg_temp.leer_txt(pg_temp.leer(4))$q$,
  'UpStreet(eq6,ca1):T1/9:00/0/09:00/-/1/1 T2/11:30/0/11:30/0/1/0 T3/17:00/0/17:00/2/1/2 T4/Miércoles/3/19:00/-/1/1'
  || ' ; Waumba(eq3,ca1):T1/9:00/0/09:00/3/2/3 T2/11:30/0/11:30/1/2/1 T4/Miércoles/3/19:00/4/2/4');
SELECT pg_temp.assert_eq('g3: the Waumba coordinator: Waumba only; the Experiencia director reads what the Niños director reads',
  $q$SELECT pg_temp.leer_txt(pg_temp.leer(5)) || ' / '
            || (NOT pg_temp.leer(4) ? 'error' AND pg_temp.leer(3) = pg_temp.leer(4))::text$q$,
  'Waumba(eq3,ca1):T1/9:00/0/09:00/3/2/3 T2/11:30/0/11:30/1/2/1 T4/Miércoles/3/19:00/4/2/4 / true');
SELECT pg_temp.assert_eq('g4: the admin also gets the Niños área of another dirección; the pastor reads what the admin reads',
  $q$SELECT pg_temp.leer_txt(pg_temp.leer(1)) || ' / '
            || (NOT pg_temp.leer(1) ? 'error' AND pg_temp.leer(2) = pg_temp.leer(1))::text$q$,
  'Otra Niños(eq12,ca1):T1/9:00/0/09:00/1/1/1 T2/11:30/0/11:30/-/1/1 T3/17:00/0/17:00/-/1/1 T4/Miércoles/3/19:00/-/1/1'
  || ' ; UpStreet(eq6,ca1):T1/9:00/0/09:00/-/1/1 T2/11:30/0/11:30/0/1/0 T3/17:00/0/17:00/2/1/2 T4/Miércoles/3/19:00/-/1/1'
  || ' ; Waumba(eq3,ca1):T1/9:00/0/09:00/3/2/3 T2/11:30/0/11:30/1/2/1 T4/Miércoles/3/19:00/4/2/4 / true');
SELECT pg_temp.assert_eq('g5: saved 0 is the number 0, none is JSON null (UpStreet T2, T1)',
  format($q$SELECT string_agg(jsonb_typeof(t -> 'minimo_guardado') || ':' || coalesce(t ->> 'minimo_guardado', '-')
                              || ':' || (t ->> 'minimo_efectivo'), ',' ORDER BY t ->> 'turno_id')
            FROM jsonb_array_elements(pg_temp.leer(4) -> 'areas') a
            CROSS JOIN LATERAL jsonb_array_elements(a -> 'turnos') t
           WHERE a ->> 'area_id' = %L AND t ->> 'turno_id' IN (%L, %L)$q$,
         pg_temp.id('eq', 6), pg_temp.id('tu', 1), pg_temp.id('tu', 2)),
  'null:-:1,number:0:0');
SELECT pg_temp.assert_eq('g6: minimo_efectivo is the minimum the coverage uses (every Sunday área fila of the director, none missing)',
  $q$SELECT (r.s = l.s)::text || '|' || r.c
       FROM (SELECT string_agg(concat_ws('|', f ->> 'area_id', f ->> 'turno_id', f ->> 'minimo'), ','
                               ORDER BY f ->> 'area_id', f ->> 'turno_id') AS s, count(*) AS c
               FROM jsonb_array_elements(pg_temp.resumen(4) -> 'filas') f WHERE f ->> 'tipo' = 'area') r,
            (SELECT string_agg(concat_ws('|', a ->> 'area_id', t ->> 'turno_id', t ->> 'minimo_efectivo'), ','
                               ORDER BY a ->> 'area_id', t ->> 'turno_id') AS s
               FROM jsonb_array_elements(pg_temp.leer(4) -> 'areas') a
               CROSS JOIN LATERAL jsonb_array_elements(a -> 'turnos') t
              WHERE (t ->> 'dia')::int = 0 AND (t ->> 'minimo_efectivo')::int > 0) l$q$,
  'true|4');
SELECT pg_temp.assert_eq('g7: sin_autoridad for a sub-área coordinator, the DPS director, a member and no session',
  $q$SELECT concat_ws(',', pg_temp.leer_txt(pg_temp.leer(6)), pg_temp.leer_txt(pg_temp.leer(7)),
                      pg_temp.leer_txt(pg_temp.leer(8)), pg_temp.leer_txt(pg_temp.leer(NULL)))$q$,
  (SELECT string_agg('42501 sin_autoridad', ',') FROM generate_series(1, 4)));
SELECT pg_temp.assert_eq('g8: exact key sets',
  $q$SELECT pg_temp.claves(j) || ' ; ' || pg_temp.claves_filas(j -> 'areas') || ' ; '
            || (SELECT pg_temp.claves_filas(jsonb_agg(t))
                  FROM jsonb_array_elements(j -> 'areas') a CROSS JOIN LATERAL jsonb_array_elements(a -> 'turnos') t)
       FROM (SELECT pg_temp.leer(1) AS j) x$q$,
  'areas ; area,area_id,campus_id,turnos ; dia,hora,minimo_efectivo,minimo_guardado,suma_salones,turno,turno_id');
SELECT pg_temp.assert_eq('g9: no person''s name or id in any payload',
  $q$WITH p AS (SELECT string_agg(pg_temp.leer(n)::text, ' ') AS t FROM generate_series(1, 5) AS n)
     SELECT (p.t LIKE '%"error"%' OR p.t LIKE '%ZZ NcP%' OR p.t LIKE '%"nombre"%' OR p.t LIKE '%"apellido"%'
             OR EXISTS (SELECT 1 FROM generate_series(1, 129) AS n
                         WHERE p.t LIKE '%' || pg_temp.id('us', n) || '%' OR p.t LIKE '%' || pg_temp.id('se', n) || '%'))::text
       FROM p$q$,
  'false');

-- ── d. Dream Team untouched ──────────────────────────────────────────

SELECT pg_temp.assert_eq('d1: Dream Team coverage and áreas payloads identical before and after the Niños minimums',
  $q$SELECT coalesce(string_agg(a.n || ':' || a.fn, ',' ORDER BY a.n, a.fn), 'identical')
       FROM t_nc_base a
       JOIN t_nc_base b ON b.fase = 'despues' AND b.n = a.n AND b.fn = a.fn
      WHERE a.fase = 'antes' AND a.fn LIKE 'dream_team_%' AND a.v IS DISTINCT FROM b.v$q$,
  'identical');
SELECT pg_temp.assert_eq('d2: … eight payloads, no error, and not trivial (DPS T1 below its Dream Team minimum)',
  $q$SELECT count(*) || '|' || count(*) FILTER (WHERE v ? 'error') || '|'
            || bool_or(n = 7 AND fn = 'dream_team_cobertura_resumen'
                       AND v::text LIKE '%ZZ Nc DPS%' AND v::text NOT LIKE '%ZZ Nc Waumba%')
       FROM t_nc_base WHERE fase = 'antes' AND fn LIKE 'dream_team_%'$q$,
  '8|0|true');

-- ── e. counts only ───────────────────────────────────────────────────

SELECT pg_temp.assert_eq('e1: exact key sets',
  $q$SELECT pg_temp.claves(j) || ' ; ' || pg_temp.claves_filas(j -> 'filas')
       FROM (SELECT pg_temp.resumen(4) AS j) x$q$,
  'alcance,en_receso,fecha,filas,porcentaje_cobertura,puestos,puestos_cubiertos,turnos_sin_cubrir ; '
  || 'area,area_id,esperados,faltan,hora,minimo,salon,salon_id,tipo,turno,turno_id');
SELECT pg_temp.assert_eq('e2: no person''s name or id in any payload',
  $q$WITH p AS (SELECT string_agg(pg_temp.resumen(n)::text, ' ') AS t FROM generate_series(1, 5) AS n)
     SELECT (p.t LIKE '%"error"%' OR p.t LIKE '%ZZ NcP%' OR p.t LIKE '%"nombre"%' OR p.t LIKE '%"apellido"%'
             OR EXISTS (SELECT 1 FROM generate_series(1, 129) AS n
                         WHERE p.t LIKE '%' || pg_temp.id('us', n) || '%' OR p.t LIKE '%' || pg_temp.id('se', n) || '%'))::text
       FROM p$q$,
  'false');

-- ── f. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('f1: definer, volatility, empty search_path, authenticated only, one signature each',
  $q$SELECT string_agg(concat_ws('|', p.proname, pg_get_function_identity_arguments(p.oid), p.prosecdef,
                                 p.provolatile::text, array_to_string(p.proconfig, ','),
                                 has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                                 has_function_privilege('anon', p.oid, 'EXECUTE'),
                                 EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')),
                       ' ; ' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('ninos_cobertura_area_turnos', 'ninos_cobertura_minimo_fijar', 'ninos_cobertura_minimos_leer',
                          'ninos_cobertura_resumen')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'ninos_cobertura_area_turnos|p_areas uuid[]|t|s|search_path=""|f|f|f'
  || ' ; ninos_cobertura_minimo_fijar|p_equipo uuid, p_turno uuid, p_minimo integer|t|v|search_path=""|t|f|f'
  || ' ; ninos_cobertura_minimos_leer||t|s|search_path=""|t|f|f'
  || ' ; ninos_cobertura_resumen||t|s|search_path=""|t|f|f');
SELECT pg_temp.assert_eq('f2: RLS on, no policy, no privilege for anon or authenticated',
  $q$SELECT concat_ws('|', c.relrowsecurity,
                      (SELECT count(*) FROM pg_policy pol WHERE pol.polrelid = c.oid),
                      has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE'),
                      has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE'))
       FROM pg_class c WHERE c.oid = 'public.ninos_cobertura_minimos'::regclass$q$,
  't|0|f|f');

CREATE OR REPLACE FUNCTION pg_temp.como_anon(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  SET LOCAL ROLE anon;
  EXECUTE p_sql;
  RESET ROLE;
  RETURN 'executed';
EXCEPTION
  WHEN OTHERS THEN
    RESET ROLE;
    RETURN SQLSTATE;
END;
$$;
SELECT pg_temp.assert_eq('f3: anon cannot execute any of the functions',
  format($q$SELECT pg_temp.como_anon('SELECT public.ninos_cobertura_resumen()') || ','
                   || pg_temp.como_anon(%L) || ','
                   || pg_temp.como_anon('SELECT public.ninos_cobertura_minimos_leer()') || ','
                   || pg_temp.como_anon('SELECT count(*) FROM public.ninos_cobertura_area_turnos(NULL)')$q$,
         format('SELECT public.ninos_cobertura_minimo_fijar(%L::uuid, %L::uuid, 1)', pg_temp.id('eq', 3), pg_temp.id('tu', 1))),
  '42501,42501,42501,42501');
SELECT pg_temp.assert_eq('f4: authenticated cannot execute the internal ninos_cobertura_area_turnos',
  format($q$SELECT pg_temp.llamar(4, %L) ->> 'error'$q$,
         format('SELECT to_jsonb(count(*)) FROM public.ninos_cobertura_area_turnos(ARRAY[%L]::uuid[])', pg_temp.id('eq', 3))),
  '42501');

-- ── b9 (last: it changes a salón rule) ───────────────────────────────

INSERT INTO t_nc_base (fase, n, fn, v) VALUES ('b9', 4, 'ninos_cobertura_resumen', pg_temp.resumen(4));
UPDATE public.ninos_salones SET min_voluntarios = 0 WHERE id = pg_temp.id('sa', 1);
SELECT pg_temp.assert_eq('b9: dropping W1''s salón minimum under Waumba''s director minimums removes its detail, not a total',
  $q$SELECT pg_temp.tot(a) || ' ' || jsonb_array_length(a -> 'filas') || ' / '
            || pg_temp.tot(j) || ' ' || jsonb_array_length(j -> 'filas')
       FROM (SELECT v AS a FROM t_nc_base WHERE fase = 'b9') x
       CROSS JOIN (SELECT pg_temp.resumen(4) AS j) y$q$,
  'dream_team|7|5|71|1 8 / dream_team|7|5|71|1 6');

-- ── b10 (after b9: W1's minimum back to 2, UpStreet T1 set to 0) ────────────

UPDATE public.ninos_salones SET min_voluntarios = 2 WHERE id = pg_temp.id('sa', 1);
SELECT pg_temp.assert_eq('b10a: UpStreet T1 minimum set to 0',
  $q$SELECT pg_temp.fijar(4, pg_temp.id('eq', 6), pg_temp.id('tu', 1), 0)$q$, '0');
SELECT pg_temp.assert_eq('b10b: V29 (Waumba and UpStreet at T1, UpStreet without puestos) counts in Waumba and sits in W1',
  $q$SELECT pg_temp.filas(j) || ' / ' || pg_temp.tot(j) FROM (SELECT pg_temp.resumen(4) AS j) x$q$,
  '09:00|Waumba|area|Waumba|3|5|0,09:00|Waumba|salon|W1|2|3|0,'
  || '11:30|Waumba|area|Waumba|1|2|0,11:30|Waumba|salon|W1|2|0|2,'
  || '17:00|UpStreet|area|UpStreet|2|0|2,17:00|UpStreet|salon|U1|1|0|1'
  || ' / dream_team|6|4|67|1');
SELECT pg_temp.assert_eq('b10c: the Waumba coordinator sees the same Waumba count',
  $q$SELECT pg_temp.filas(j) || ' / ' || pg_temp.tot(j) FROM (SELECT pg_temp.resumen(5) AS j) x$q$,
  '09:00|Waumba|area|Waumba|3|5|0,09:00|Waumba|salon|W1|2|3|0,'
  || '11:30|Waumba|area|Waumba|1|2|0,11:30|Waumba|salon|W1|2|0|2 / ninos|4|4|100|0');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_nc_failures);
END;
$$;
