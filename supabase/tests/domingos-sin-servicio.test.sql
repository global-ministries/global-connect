-- Recesos T3 (odd/tasks/recesos-y-temporadas.md, S2: "hay domingos que no hay
-- servicio y alli no se pasa asistencia") — migration
-- 20261208510000_domingos_sin_servicio.sql: a day covered by a receso of the
-- Dream Team, Niños or Estudiantes ámbito leaves that ámbito's statistics;
-- the directors of an área configure its recesos.
--
-- Covers (fixed numbers):
--   b. Before any receso every replaced function gives the numbers it gave
--      before the migration (the b-cases also pass without it) and every new
--      en_receso is false (k0).
--   h. receso_cubre: ancestor equipo yes, descendant no, other ámbito no,
--      other day no, campus scope.
--   t. Dream Team coverage (DTA): an uncovered occurrence leaves
--      turnos_sin_cubrir, urgentes_turnos and dream_team_cobertura_urgentes
--      when its equipo or an ancestor is in receso, not when only a
--      sub-área, another campus or another ámbito is; faltas_ultimo_turno
--      takes the last occurrence not in receso for the área; a sub-área in
--      receso that day leaves its absences out.
--   n. Niños (Waumba in receso on D1, the Niños root on D2, campus 2 on D3):
--      ninos_iglesia_serie and ninos_programas_serie (counts, primera vez,
--      en_receso), ninos_reporte_asistencia (salones, dias, totales; a first
--      visit on a receso day is not new; ausentes measured in Sundays not in
--      receso: two receso Sundays do not make the regular K25 «dejó de
--      venir»), ninos_reporte_voluntarios (services, faltas seguidas skip the
--      receso), multi-day recesos crossing the report's desde and hasta,
--      ninos_cobertura_resumen (next Sunday: one área in receso, then all:
--      en_receso, puestos 0).
--   e. Estudiantes (Grupos de Chicas in receso on D1, Transit on D2,
--      Grupos de Chicos in campus 2 on D3): estudiantes_iglesia_serie,
--      estudiantes_reporte_fechas (and its consumers
--      estudiantes_reporte_asistencia and _detalle: esperadas / sin_marcar),
--      estudiantes_reporte_voluntarios; a multi-day Transit receso crossing
--      desde.
--   i. Identity: with the recesos deleted every payload equals the one before.
--   p. Permissions: admin every receso; the director of área A saves,
--      replaces and deletes dream_team recesos of A and its sub-área only
--      (not B, not the whole church or campus, not another ámbito, not
--      Grupos de Vida), same errors, table unchanged on refusal; the Niños
--      director saves «todo Niños» (the Niños root) and the director above
--      Transit «todo Transit» through the RPC; recesos_listar items carry
--      puede_editar (the guardar rule per row); the director
--      of the Grupos de Vida root gets 42501 on dream_team (save and list:
--      Grupos de Vida is its own ámbito) and still lists grupos_vida; the
--      Niños director saves ninos recesos of a Niños área, not estudiantes;
--      listar per role; a plain member 42501. listar equipos (the «Semanas
--      sin servicio» Área choices): a director their directed active equipos
--      of the ámbito by label, the admin every equipo of the ámbito, [] for
--      grupos_vida; an inactive equipo is left out.
--   k. Keys: domingos gain en_receso; ninos_cobertura_resumen gains en_receso.
--   c. Catalog: receso_cubre, recesos_equipos_ambito and recesos_equipos_dirigidos definer, STABLE,
--      search_path '', for no API role (only definer functions read them); every
--      replaced function keeps its grants and volatility.
--
-- Run against STAGING, after applying 20261208470000 and 20261208510000,
-- inside a transaction that is discarded. The last statement raises
-- 'SUITE_RESULT: ALL OK' (or the failing cases), which also rolls everything
-- back. Existing recesos of the dream_team, ninos and estudiantes ámbitos are
-- deleted first (inside the transaction). Calls run under SET LOCAL ROLE
-- authenticated with request.jwt.claim.sub set to the fixture auth id; state
-- is written as the connection role, recesos are written in their own
-- statements before the reads. Without 20261208510000 the b-cases pass and
-- every receso, permission, key and catalog case fails (RED).
--
-- Dates: hoy = ninos_hoy(); Dk = the Sunday k weeks before D0, the last
-- Sunday up to hoy; P = the next Sunday (hoy when Sunday); f2 = hoy + 2,
-- h5 = hoy - 5, h12 = hoy - 12. Staging must hold the Grupos de Vida root (a0).
--
-- People (usuario n, «ZZ Ds»; account for 1, 2, 3, 6, 7, 8): 1 ADMIN ·
-- 2 DTA (dream_team.direct on A) · 3 DR (direct on R) · 4 V4, 5 V5 (servers
-- of A1, weekly TS) · 6 DGDV (direct on the Grupos de Vida root) · 7 MIEMBRO ·
-- 8 DN (direct on the Niños root N0) · 21-25 children K21-K25 · 31 V31
-- (Waumba), 32 V32 (UpStreet) Niños volunteers weekly TN · 35 V35 (Grupos de
-- Chicas), 36 V36 (Grupos de Chicos) Estudiantes volunteers weekly TN ·
-- 41 E41, 42 E42 students.
-- Tree: 1 R Experiencia › 2 A › 3 A1; R › 4 B; R › 5 N0 Niños › 6 Waumba
-- (salón S1), 7 UpStreet (salón S2); R › 8 Transit › 9 Grupos de Chicas
-- (GE1), 10 Grupos de Chicos (GE2). Campus C1 (everything), C2 (recesos only).
-- Turnos (C1): TS weekly on f2's weekday 07:00 (A lists it, minimum 3); TN
-- Sunday 09:00 (Waumba, UpStreet and Transit list it). Niños minimums on TN:
-- Waumba 2, UpStreet 1.
-- Marks: TS h5 V4 ausente, h12 V5 ausente. TN (D3, D2, D1, D0): V31 and V35
-- ausente, ausente, presente, ausente; V32 and V36 presente, ausente,
-- ausente, ausente.
-- Check-ins (child, salón, Sunday): K24 S1 D3; K21 S1 D2, K23 S2 D2; K21 S1
-- D1, K22 S1 D1, K23 S2 D1; K25 S1 D9, D8, D7, D6.
-- Estudiantes meetings (TN, presente): GE1 D3, D2, D1 (E41); GE2 D3, D1 (E42).

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_ds_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_ds_ctx (k text PRIMARY KEY, v text) ON COMMIT DROP;
CREATE TEMP TABLE t_ds_base (k text PRIMARY KEY, v jsonb) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_ds_failures(case_name) VALUES (p_case || ': ' || p_detail);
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
  SELECT format('d5500000-0000-4000-%s-%s',
           CASE p_kind WHEN 'au' THEN 'a001' WHEN 'us' THEN 'a002' WHEN 'ca' THEN 'a003' WHEN 'eq' THEN 'a004'
                       WHEN 'ro' THEN 'a005' WHEN 'se' THEN 'a006' WHEN 'tu' THEN 'a007' WHEN 'sa' THEN 'a008'
                       WHEN 'gr' THEN 'a009' WHEN 'rn' THEN 'a00a' END,
           lpad(to_hex(p_n), 12, '0'))::uuid;
$$;

CREATE OR REPLACE FUNCTION pg_temp.ctx(p_k text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT v FROM t_ds_ctx WHERE k = p_k;
$$;

CREATE OR REPLACE FUNCTION pg_temp.d(p_k text) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT v::date FROM t_ds_ctx WHERE k = p_k;
$$;

-- Dk: the Sunday k weeks before D0.
CREATE OR REPLACE FUNCTION pg_temp.dom(p_k int) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT pg_temp.d('d0') - 7 * p_k;
$$;

-- 'D<k>' for D0..D11, the date otherwise.
CREATE OR REPLACE FUNCTION pg_temp.k(p_dia date) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT 'D' || n FROM generate_series(0, 11) n WHERE pg_temp.dom(n) = p_dia), p_dia::text);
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

-- A receso from p_inicio to p_fin written as the connection role (motivo «ZZ Ds …»).
CREATE OR REPLACE FUNCTION pg_temp.receso_rango(p_motivo text, p_ambito text, p_inicio date, p_fin date, p_equipo int,
                                                p_campus int DEFAULT NULL)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.recesos (ambito, fecha_inicio, fecha_fin, motivo, campus_id, equipo_id)
  VALUES (p_ambito, p_inicio, p_fin, 'ZZ Ds ' || p_motivo,
          CASE WHEN p_campus IS NOT NULL THEN pg_temp.id('ca', p_campus) END,
          CASE WHEN p_equipo IS NOT NULL THEN pg_temp.id('eq', p_equipo) END);
$$;

-- A one-day receso.
CREATE OR REPLACE FUNCTION pg_temp.receso(p_motivo text, p_ambito text, p_fecha date, p_equipo int, p_campus int DEFAULT NULL)
RETURNS void LANGUAGE sql AS $$
  SELECT pg_temp.receso_rango(p_motivo, p_ambito, p_fecha, p_fecha, p_equipo, p_campus);
$$;

-- ── Dream Team readers (as DTA) ──────────────────────────────────────

-- 'area/subarea/turno/days ahead/esperados/minimo/faltan,…|urgentes_turnos|dream_team_cobertura_urgentes()'.
CREATE OR REPLACE FUNCTION pg_temp.dt_sin() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := pg_temp.llamar(2, 'SELECT public.dream_team_cobertura_resumen()');
  u jsonb := pg_temp.llamar(2, 'SELECT to_jsonb(public.dream_team_cobertura_urgentes())');
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  IF jsonb_typeof(u) = 'object' THEN RETURN u::text; END IF;
  RETURN coalesce((SELECT string_agg(replace(x ->> 'area', 'ZZ Ds ', '') || '/' || replace(x ->> 'subarea', 'ZZ Ds ', '')
                                     || '/' || replace(x ->> 'turno', 'ZZ Ds ', '') || '/'
                                     || ((x ->> 'fecha')::date - pg_temp.d('hoy'))::text || '/' || (x ->> 'esperados')
                                     || '/' || (x ->> 'minimo') || '/' || (x ->> 'faltan'), ',' ORDER BY o)
                     FROM jsonb_array_elements(p -> 'turnos_sin_cubrir') WITH ORDINALITY AS t(x, o)), '')
    || '|' || coalesce(p ->> 'urgentes_turnos', '-') || '|' || (u #>> '{}');
END;
$$;

-- 'area/turno/days back/ausentes/apellido@subarea;…,…'; '' when empty.
CREATE OR REPLACE FUNCTION pg_temp.dt_faltas() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := pg_temp.llamar(2, 'SELECT public.dream_team_cobertura_resumen()');
BEGIN
  IF p ? 'error' THEN RETURN p::text; END IF;
  RETURN coalesce((SELECT string_agg(replace(x ->> 'area', 'ZZ Ds ', '') || '/' || replace(x ->> 'turno', 'ZZ Ds ', '')
                                     || '/' || (pg_temp.d('hoy') - (x ->> 'fecha')::date)::text || '/' || (x ->> 'ausentes')
                                     || '/' || (SELECT string_agg((q ->> 'apellido') || '@' || replace(q ->> 'subarea', 'ZZ Ds ', ''),
                                                                  ';' ORDER BY qo)
                                                  FROM jsonb_array_elements(x -> 'personas') WITH ORDINALITY AS y(q, qo)),
                                     ',' ORDER BY o)
                     FROM jsonb_array_elements(p -> 'faltas_ultimo_turno') WITH ORDINALITY AS t(x, o)), '');
END;
$$;

-- ── payloads (the callers of each case) ──────────────────────────────

CREATE OR REPLACE FUNCTION pg_temp.carga(p_que text) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN CASE p_que
    WHEN 'dt' THEN pg_temp.llamar(2, 'SELECT public.dream_team_cobertura_resumen()')
    WHEN 'n_serie' THEN pg_temp.llamar(3, 'SELECT public.ninos_iglesia_serie(4)')
    WHEN 'n_prog' THEN pg_temp.llamar(3, 'SELECT public.ninos_programas_serie(4)')
    WHEN 'n_asis' THEN pg_temp.llamar(1, format('SELECT public.ninos_reporte_asistencia(%L::date, %L::date, %L::uuid)',
                                                pg_temp.dom(3), pg_temp.dom(0), pg_temp.id('ca', 1)))
    -- Reference Sunday D4: K25's regular visits D9-D6.
    WHEN 'n_aus' THEN pg_temp.llamar(1, format('SELECT public.ninos_reporte_asistencia(%L::date, %L::date, %L::uuid)',
                                               pg_temp.dom(11), pg_temp.dom(4), pg_temp.id('ca', 1)))
    WHEN 'n_vol' THEN pg_temp.llamar(1, format('SELECT public.ninos_reporte_voluntarios(%L::date, %L::date, %L::uuid, %L::uuid)',
                                               pg_temp.dom(3), pg_temp.dom(0), pg_temp.id('ca', 1), pg_temp.id('tu', 2)))
    WHEN 'n_cob' THEN pg_temp.llamar(3, 'SELECT public.ninos_cobertura_resumen()')
    WHEN 'e_serie' THEN pg_temp.llamar(3, 'SELECT public.estudiantes_iglesia_serie(4)')
    WHEN 'e_rep' THEN pg_temp.llamar(1, format('SELECT public.estudiantes_reporte_asistencia(%L::uuid, %L::uuid, %L::date, %L::date)',
                                               pg_temp.id('eq', 8), pg_temp.id('ca', 1), pg_temp.dom(3), pg_temp.dom(1)))
    WHEN 'e_det' THEN pg_temp.llamar(1, format('SELECT public.estudiantes_reporte_detalle(%L::date, %L::date, %L::uuid)',
                                               pg_temp.dom(3), pg_temp.dom(1), pg_temp.id('gr', 2)))
    WHEN 'e_vol' THEN pg_temp.llamar(1, format('SELECT public.estudiantes_reporte_voluntarios(%L::date, %L::date, %L::uuid, %L::uuid)',
                                               pg_temp.dom(3), pg_temp.dom(0), pg_temp.id('ca', 1), pg_temp.id('tu', 2)))
    WHEN 'e_fechas' THEN (SELECT to_jsonb(coalesce(array_agg(x.f ORDER BY x.f), '{}'::date[]))
                            FROM public.estudiantes_reporte_fechas(pg_temp.id('gr', 1), pg_temp.dom(3), pg_temp.dom(1)) AS x(f))
  END;
END;
$$;

-- A payload stored before the recesos.
CREATE OR REPLACE FUNCTION pg_temp.base_v(p_k text) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT v FROM t_ds_base WHERE k = p_k;
$$;

-- Sunday series: 'ninos:checkins' (Niños) or 'presentes' (Estudiantes) per Sunday, D0 first.
CREATE OR REPLACE FUNCTION pg_temp.serie(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(CASE WHEN w ? 'ninos' THEN (w ->> 'ninos') || ':' || (w ->> 'checkins') ELSE w ->> 'presentes' END,
                      ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'domingos') WITH ORDINALITY AS x(w, o)) END;
$$;

-- en_receso per Sunday ('t' / 'f' / 'none' when the key is missing), D0 first.
CREATE OR REPLACE FUNCTION pg_temp.rec(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg(coalesce(left(w ->> 'en_receso', 1), 'none'), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'domingos') WITH ORDINALITY AS x(w, o)) END;
$$;

-- ninos_programas_serie: 'primera_vez|waumba ninos/checkins/primera_vez|upstreet …' per Sunday, D0 first.
CREATE OR REPLACE FUNCTION pg_temp.prog(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE (
    SELECT string_agg((w ->> 'primera_vez') || '|'
                      || (SELECT string_agg((g ->> 'ninos') || '/' || (g ->> 'checkins') || '/' || (g ->> 'primera_vez'), '|'
                                            ORDER BY q)
                            FROM jsonb_array_elements(w -> 'por_programa') WITH ORDINALITY AS y(g, q)), ',' ORDER BY o)
      FROM jsonb_array_elements(p -> 'domingos') WITH ORDINALITY AS x(w, o)) END;
$$;

-- ninos_reporte_asistencia: 'totales ninos/checkins/dias/nuevos ; dias Dk:ninos:checkins,… ; salón rows'.
CREATE OR REPLACE FUNCTION pg_temp.asis(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE
    concat_ws('/', p -> 'totales' ->> 'ninos', p -> 'totales' ->> 'checkins', p -> 'totales' ->> 'dias',
              p -> 'totales' ->> 'nuevos')
    || ' ; ' || coalesce((SELECT string_agg(pg_temp.k((d ->> 'fecha')::date) || ':' || (d ->> 'ninos') || ':' || (d ->> 'checkins'),
                                            ',' ORDER BY o)
                            FROM jsonb_array_elements(p -> 'dias') WITH ORDINALITY AS x(d, o)), '')
    || ' ; ' || jsonb_array_length(p -> 'salones') END;
$$;

-- ninos_reporte_asistencia ausentes: 'K<n>:veces,…' by name; '' when none.
CREATE OR REPLACE FUNCTION pg_temp.aus(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE
    coalesce((SELECT string_agg(split_part(x ->> 'nombre', ' ', 3) || ':' || (x ->> 'veces'), ',' ORDER BY x ->> 'nombre')
                FROM jsonb_array_elements(p -> 'ausentes') x WHERE x ->> 'nombre' LIKE 'ZZ Ds K%'), '') END;
$$;

-- Volunteer reports: 'V<n>:esperados/presentes/avisos/faltas/sin_marcar/extras/faltas_seguidas,… ; service rows'.
CREATE OR REPLACE FUNCTION pg_temp.vol(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE
    coalesce((SELECT string_agg(split_part(v ->> 'nombre', ' ', 3) || ':'
                                || concat_ws('/', v ->> 'esperados', v ->> 'presentes', v ->> 'avisos', v ->> 'faltas',
                                             v ->> 'sin_marcar', v ->> 'extras', v ->> 'faltas_seguidas'),
                                ',' ORDER BY v ->> 'nombre')
                FROM jsonb_array_elements(p -> 'voluntarios') v
               WHERE v ->> 'nombre' LIKE 'ZZ Ds V%'), '')
    || ' ; ' || jsonb_array_length(p -> 'servicios') END;
$$;

-- ninos_cobertura_resumen: 'puestos|cubiertos|porcentaje|turnos_sin_cubrir|área:minimo:esperados,…' (área rows).
CREATE OR REPLACE FUNCTION pg_temp.cob(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE
    concat_ws('|', p ->> 'puestos', p ->> 'puestos_cubiertos', coalesce(p ->> 'porcentaje_cobertura', '-'),
              p ->> 'turnos_sin_cubrir')
    || '|' || coalesce((SELECT string_agg(replace(f ->> 'area', 'ZZ Ds ', '') || ':' || (f ->> 'minimo') || ':' || (f ->> 'esperados'),
                                          ',' ORDER BY f ->> 'area')
                          FROM jsonb_array_elements(p -> 'filas') f WHERE f ->> 'tipo' = 'area'), '') END;
$$;

-- estudiantes_reporte_asistencia: 'G:reuniones:reuniones_esperadas:sin_marcar,…' by name.
CREATE OR REPLACE FUNCTION pg_temp.rep(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE
    coalesce((SELECT string_agg(replace(g ->> 'nombre', 'ZZ Ds ', '') || ':' || (g ->> 'reuniones') || ':'
                                || (g ->> 'reuniones_esperadas') || ':' || (g ->> 'sin_marcar'), ',' ORDER BY g ->> 'nombre')
                FROM jsonb_array_elements(p -> 'grupos') g), '') END;
$$;

-- estudiantes_reporte_detalle of a group: 'meeting rows/sin_marcar rows'.
CREATE OR REPLACE FUNCTION pg_temp.det(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p ? 'error' THEN p::text ELSE
    (SELECT count(*) FILTER (WHERE NOT (r ->> 'sin_marcar')::boolean) || '/'
            || count(*) FILTER (WHERE (r ->> 'sin_marcar')::boolean)
       FROM jsonb_array_elements(p -> 'reuniones') r) END;
$$;

-- estudiantes_reporte_fechas of group GE<g> from D3 to D1 (as the connection role): 'Dk,…'.
-- VOLATILE and called in its own statement.
CREATE OR REPLACE FUNCTION pg_temp.fechas(p_g int) RETURNS text LANGUAGE sql VOLATILE AS $$
  SELECT coalesce(string_agg(pg_temp.k(f), ',' ORDER BY f), '')
    FROM public.estudiantes_reporte_fechas(pg_temp.id('gr', p_g), pg_temp.dom(3), pg_temp.dom(1)) AS x(f);
$$;

-- ── permission helpers ───────────────────────────────────────────────

-- recesos_guardar as person p_n on 2031-03-02 (or the given dates), motivo «ZZ Ds P <m>»: 'ok' or 'SQLSTATE msg'.
CREATE OR REPLACE FUNCTION pg_temp.guardar(p_n int, p_ambito text, p_equipo uuid, p_motivo text,
                                           p_campus uuid DEFAULT NULL, p_id uuid DEFAULT NULL,
                                           p_inicio date DEFAULT DATE '2031-03-02', p_fin date DEFAULT DATE '2031-03-02')
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v jsonb := pg_temp.llamar(p_n, format(
    'SELECT to_jsonb(public.recesos_guardar(%L, %L::date, %L::date, %L, NULL::uuid, %L::uuid, %L::uuid, %L::uuid))',
    p_ambito, p_inicio, p_fin, 'ZZ Ds P ' || p_motivo, p_campus, p_equipo, p_id));
BEGIN
  RETURN CASE WHEN jsonb_typeof(v) = 'object' THEN (v ->> 'error') || ' ' || (v ->> 'msg') ELSE 'ok' END;
END;
$$;

-- recesos_eliminar as person p_n of the receso «ZZ Ds P <m>»: 'ok' or 'SQLSTATE msg'.
CREATE OR REPLACE FUNCTION pg_temp.eliminar(p_n int, p_motivo text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_id uuid := (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Ds P ' || p_motivo);
  v jsonb := pg_temp.llamar(p_n, format('SELECT to_jsonb(public.recesos_eliminar(%L::uuid))', v_id));
BEGIN
  RETURN CASE WHEN jsonb_typeof(v) = 'object' THEN (v ->> 'error') || ' ' || (v ->> 'msg')
              WHEN v #>> '{}' = v_id::text THEN 'ok' ELSE 'other id ' || v::text END;
END;
$$;

-- recesos_listar as person p_n: 'puede_editar:fixture items «ZZ Ds P …» by motivo as motivo=t|f (the item''s
-- puede_editar; '?' when missing)' or 'SQLSTATE msg'.
CREATE OR REPLACE FUNCTION pg_temp.lista(p_n int, p_ambito text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v jsonb := pg_temp.llamar(p_n, format('SELECT public.recesos_listar(%L)', p_ambito));
BEGIN
  IF v ? 'error' THEN RETURN (v ->> 'error') || ' ' || (v ->> 'msg'); END IF;
  RETURN (v ->> 'puede_editar') || ':' || coalesce((
    SELECT string_agg(replace(x ->> 'motivo', 'ZZ Ds P ', '') || '=' || coalesce(left(x ->> 'puede_editar', 1), '?'), ','
                      ORDER BY x ->> 'motivo')
      FROM jsonb_array_elements(v -> 'recesos') x WHERE x ->> 'motivo' LIKE 'ZZ Ds P %'), '');
END;
$$;

-- recesos_listar equipos as person p_n: the fixture equipos in payload order, without «ZZ Ds », or 'SQLSTATE msg'.
CREATE OR REPLACE FUNCTION pg_temp.opciones(p_n int, p_ambito text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v jsonb := pg_temp.llamar(p_n, format('SELECT public.recesos_listar(%L)', p_ambito));
BEGIN
  IF v ? 'error' THEN RETURN (v ->> 'error') || ' ' || (v ->> 'msg'); END IF;
  RETURN coalesce((
    SELECT string_agg(replace(x ->> 'label', 'ZZ Ds ', ''), ',' ORDER BY o)
      FROM jsonb_array_elements(v -> 'equipos') WITH ORDINALITY AS a(x, o)
     WHERE (x ->> 'id')::uuid IN (SELECT pg_temp.id('eq', n) FROM generate_series(1, 10) n)), '')
    || '/' || jsonb_typeof(v -> 'equipos');
END;
$$;

-- The permission recesos as 'motivo|ambito|equipo|campus' by motivo. VOLATILE, in its own statement.
CREATE OR REPLACE FUNCTION pg_temp.estado() RETURNS text LANGUAGE sql VOLATILE AS $$
  SELECT coalesce(string_agg(concat_ws('|', replace(r.motivo, 'ZZ Ds P ', ''), r.ambito,
                                       coalesce(replace(e.label, 'ZZ Ds ', ''), '-'),
                                       coalesce(replace(c.nombre, 'ZZ Ds ', ''), '-')),
                             ' ; ' ORDER BY r.motivo COLLATE "C"), 'none')
    FROM public.recesos r
    LEFT JOIN public.dream_team_equipos e ON e.id = r.equipo_id
    LEFT JOIN public.campus c ON c.id = r.campus_id
   WHERE r.motivo LIKE 'ZZ Ds P %';
$$;

-- ── fixture (as the connection role) ─────────────────────────────────

-- Recesos of these ámbitos on staging would move the numbers: gone for this transaction.
DELETE FROM public.recesos WHERE ambito IN ('dream_team', 'ninos', 'estudiantes');

INSERT INTO t_ds_ctx (k, v) VALUES
  ('hoy', public.ninos_hoy()::text),
  ('d0', (public.ninos_hoy() - extract(dow FROM public.ninos_hoy())::int)::text),
  ('prox', (public.ninos_hoy() + (7 - extract(dow FROM public.ninos_hoy())::int) % 7)::text),
  ('gdv_raiz', (SELECT e.id::text FROM public.dream_team_equipos e
                 WHERE e.parent_equipo_id IS NULL AND e.experiencia = 'grupos_vida' AND e.activo
                 ORDER BY e.created_at, e.id LIMIT 1));

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT pg_temp.id('au', n), 'authenticated', 'authenticated', 'zz-ds-' || n || '@example.test', now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  FROM unnest(ARRAY[1, 2, 3, 6, 7, 8]) AS n;

INSERT INTO public.usuarios (id, auth_id, nombre, apellido, email, fecha_nacimiento, estado_civil, genero)
SELECT pg_temp.id('us', n), CASE WHEN n IN (1, 2, 3, 6, 7, 8) THEN pg_temp.id('au', n) END, 'ZZ Ds',
       CASE WHEN n IN (1, 2, 3, 6, 7, 8) THEN 'U' WHEN n BETWEEN 21 AND 25 THEN 'K' WHEN n >= 41 THEN 'E' ELSE 'V' END || n,
       CASE WHEN n IN (1, 2, 3, 6, 7, 8) THEN 'zz-ds-' || n || '@example.test' END,
       CASE WHEN n BETWEEN 21 AND 25 THEN DATE '2019-05-01' ELSE DATE '1990-05-17' END,
       'Soltero'::public.enum_estado_civil, 'Femenino'::public.enum_genero
  FROM unnest(ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 21, 22, 23, 24, 25, 31, 32, 35, 36, 41, 42]) AS n;

INSERT INTO public.usuario_roles (usuario_id, rol_id)
SELECT pg_temp.id('us', 1), rs.id FROM public.roles_sistema rs WHERE rs.nombre_interno = 'admin';

INSERT INTO public.campus (id, nombre, codigo) VALUES
  (pg_temp.id('ca', 1), 'ZZ Ds Campus 1', 'ZZDS1'),
  (pg_temp.id('ca', 2), 'ZZ Ds Campus 2', 'ZZDS2');
-- The turnos of a servicio must be of the person's main campus.
INSERT INTO public.usuario_campus (usuario_id, campus_id, es_campus_principal)
SELECT pg_temp.id('us', n), pg_temp.id('ca', 1), true FROM unnest(ARRAY[4, 5, 31, 32, 35, 36]) AS n;

INSERT INTO public.dream_team_equipos (id, experiencia, parent_equipo_id, label, activo)
SELECT pg_temp.id('eq', v.n), v.experiencia, CASE WHEN v.p > 0 THEN pg_temp.id('eq', v.p) END, v.label, true
  FROM (VALUES (1, 0, 'experiencia', 'ZZ Ds Experiencia'), (2, 1, 'experiencia', 'ZZ Ds A'),
               (3, 2, 'experiencia', 'ZZ Ds A1'), (4, 1, 'experiencia', 'ZZ Ds B'),
               (5, 1, 'ninos', 'ZZ Ds Niños'), (6, 5, 'ninos', 'ZZ Ds Waumba'), (7, 5, 'ninos', 'ZZ Ds UpStreet'),
               (8, 1, 'estudiantes', 'ZZ Ds Transit'), (9, 8, 'estudiantes', 'Grupos de Chicas'),
               (10, 8, 'estudiantes', 'Grupos de Chicos')) AS v(n, p, experiencia, label);

INSERT INTO public.dream_team_roles (id, equipo_id, label, nivel, activo)
SELECT pg_temp.id('ro', v.n), pg_temp.id('eq', v.e), 'voluntario', 'voluntario', true
  FROM (VALUES (1, 3), (2, 6), (3, 7), (4, 9), (5, 10)) AS v(n, e);

INSERT INTO public.ninos_salones (id, campus_id, equipo_id, area, nombre, capacidad, grado_min, grado_max, orden) VALUES
  (pg_temp.id('sa', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 6), 'waumba', 'ZZ Ds S1', 20, 1, 1, -100),
  (pg_temp.id('sa', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 7), 'upstreet', 'ZZ Ds S2', 20, 1, 1, -99);

INSERT INTO public.dream_team_turnos (id, campus_id, nombre, dia_semana, hora, orden, activo, tipo)
SELECT pg_temp.id('tu', v.n), pg_temp.id('ca', 1), v.nombre, v.dia, v.hora::time, 900 + v.n, true, 'semanal'
  FROM (VALUES (1, 'ZZ Ds Semanal', extract(dow FROM pg_temp.d('hoy') + 2)::smallint, '07:00'),
               (2, 'ZZ Ds Domingo', 0::smallint, '09:00')) AS v(n, nombre, dia, hora);

-- Listings first (they prune assignments): A needs 3 on TS; Waumba, UpStreet and Transit serve TN.
INSERT INTO public.dream_team_equipo_turnos (equipo_id, turno_id, min_servidores)
SELECT pg_temp.id('eq', v.e), pg_temp.id('tu', v.t), v.m
  FROM (VALUES (2, 1, 3), (6, 2, 0), (7, 2, 0), (8, 2, 0)) AS v(e, t, m);

-- Servicio n belongs to person n: (n, equipo, rol).
INSERT INTO public.dream_team_servicios (id, persona_id, equipo_id, rol_id, estado, fecha_inicio, motivo_actual)
SELECT pg_temp.id('se', v.n), pg_temp.id('us', v.n), pg_temp.id('eq', v.e), pg_temp.id('ro', v.r),
       'activo'::public.dream_team_estado, timestamptz '2020-01-01 12:00+00',
       'admin_asignacion'::public.dream_team_transicion_motivo
  FROM (VALUES (4, 3, 1), (5, 3, 1), (31, 6, 2), (32, 7, 3), (35, 9, 4), (36, 10, 5)) AS v(n, e, r);
INSERT INTO public.dream_team_servicio_turnos (servicio_id, turno_id, frecuencia, fecha_ancla)
SELECT pg_temp.id('se', v.s), pg_temp.id('tu', v.t), 'semanal', NULL
  FROM (VALUES (4, 1), (5, 1), (31, 2), (32, 2), (35, 2), (36, 2)) AS v(s, t);

-- Marks: Dream Team on TS (days before hoy); Niños and Estudiantes on TN (Sunday k).
INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado, marcado_por)
SELECT pg_temp.id('se', v.s), pg_temp.id('tu', 1), pg_temp.d('hoy') - v.dias, 'ausente', true, pg_temp.id('us', 1)
  FROM (VALUES (4, 5), (5, 12)) AS v(s, dias);
INSERT INTO public.dream_team_asistencias (servicio_id, turno_id, fecha, estado, esperado, marcado_por)
SELECT pg_temp.id('se', v.s), pg_temp.id('tu', 2), pg_temp.dom(v.k), v.estado, true, pg_temp.id('us', 1)
  FROM (VALUES (31, 3, 'ausente'), (31, 2, 'ausente'), (31, 1, 'presente'), (31, 0, 'ausente'),
               (32, 3, 'presente'), (32, 2, 'ausente'), (32, 1, 'ausente'), (32, 0, 'ausente'),
               (35, 3, 'ausente'), (35, 2, 'ausente'), (35, 1, 'presente'), (35, 0, 'ausente'),
               (36, 3, 'presente'), (36, 2, 'ausente'), (36, 1, 'ausente'), (36, 0, 'ausente')) AS v(s, k, estado);

-- Only the grants the fixture needs. A missing Grupos de Vida root must never become a global (NULL scope)
-- grant: a0 reports it.
DELETE FROM public.dream_team_capability_grants
 WHERE persona_id IN (SELECT pg_temp.id('us', n) FROM generate_series(1, 42) n);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', v.n), 'dream_team.direct', 'dream_team', 'equipo', pg_temp.id('eq', v.e)::text
  FROM (VALUES (2, 2), (3, 1), (8, 5)) AS v(n, e);
INSERT INTO public.dream_team_capability_grants (persona_id, capability_key, experience, scope_type, scope_id)
SELECT pg_temp.id('us', 6), 'dream_team.direct', 'dream_team', 'equipo', v FROM t_ds_ctx
 WHERE k = 'gdv_raiz' AND v IS NOT NULL;

-- Niños: check-ins (child, salón, Sunday k) and the minimums on TN.
INSERT INTO public.ninos_fichas (usuario_id, grado) SELECT pg_temp.id('us', n), 1 FROM generate_series(21, 25) AS n;
INSERT INTO public.ninos_checkins (nino_id, salon_id, turno_id, campus_id, fecha, visita_id, codigo, entrada_at, salida_at)
SELECT pg_temp.id('us', x.n), pg_temp.id('sa', x.s), pg_temp.id('tu', 2), pg_temp.id('ca', 1), pg_temp.dom(x.k),
       gen_random_uuid(), '1234', pg_temp.dom(x.k) + TIME '10:00', pg_temp.dom(x.k) + TIME '11:00'
  FROM (VALUES (24, 1, 3), (21, 1, 2), (23, 2, 2), (21, 1, 1), (22, 1, 1), (23, 2, 1),
               -- K25, a regular of Waumba D9-D6 (before every other window of the suite).
               (25, 1, 9), (25, 1, 8), (25, 1, 7), (25, 1, 6)) AS x(n, s, k);
INSERT INTO public.ninos_cobertura_minimos (equipo_id, turno_id, minimo) VALUES
  (pg_temp.id('eq', 6), pg_temp.id('tu', 2), 2),
  (pg_temp.id('eq', 7), pg_temp.id('tu', 2), 1);

-- Estudiantes: scale, groups (created long ago), meetings on TN (group, Sunday k) and their marks.
INSERT INTO public.estudiantes_escala (campus_id, numero, etiqueta, ambito_id) VALUES
  (pg_temp.id('ca', 1), 1, '1er año', pg_temp.id('eq', 8)),
  (pg_temp.id('ca', 1), 2, '2do año', pg_temp.id('eq', 8));
INSERT INTO public.estudiantes_grupos (id, campus_id, subarea_id, nombre, anio, created_at) VALUES
  (pg_temp.id('gr', 1), pg_temp.id('ca', 1), pg_temp.id('eq', 9), 'ZZ Ds GE1', 1, timestamptz '2020-01-01 12:00-04'),
  (pg_temp.id('gr', 2), pg_temp.id('ca', 1), pg_temp.id('eq', 10), 'ZZ Ds GE2', 2, timestamptz '2020-01-01 12:00-04');
INSERT INTO public.estudiantes_reuniones (id, grupo_id, fecha, turno_id)
SELECT pg_temp.id('rn', x.r), pg_temp.id('gr', x.g), pg_temp.dom(x.k), pg_temp.id('tu', 2)
  FROM (VALUES (1, 1, 3), (2, 1, 2), (3, 1, 1), (4, 2, 3), (5, 2, 1)) AS x(r, g, k);
INSERT INTO public.estudiantes_asistencias (reunion_id, persona_id, estado, era_visitante)
SELECT pg_temp.id('rn', x.r), pg_temp.id('us', x.n), 'presente', false
  FROM (VALUES (1, 41), (2, 41), (3, 41), (4, 42), (5, 42)) AS x(r, n);

SELECT pg_temp.assert_eq('a0: staging holds the Grupos de Vida root; no receso of dream_team, ninos or estudiantes is left',
  $q$SELECT (pg_temp.ctx('gdv_raiz') IS NOT NULL)::text || ' '
            || (SELECT count(*) FROM public.recesos r WHERE r.ambito IN ('dream_team', 'ninos', 'estudiantes'))::text$q$,
  'true 0');

-- ── b. before any receso: the numbers of the previous functions ──────

SELECT pg_temp.assert_eq('b1: Dream Team (DTA): A needs 3 on TS in two days, 2 expected; urgentes 1 in both reads',
  $q$SELECT pg_temp.dt_sin()$q$, 'A/A/Semanal/2/2/3/1|1|1');
SELECT pg_temp.assert_eq('b2: Dream Team (DTA): the last TS (h5): V4 ausente',
  $q$SELECT pg_temp.dt_faltas()$q$, 'A/Semanal/5/1/V4@A1');
SELECT pg_temp.assert_eq('b3: ninos_iglesia_serie (DR, 4 Sundays): D1 K21 K22 K23, D2 K21 K23, D3 K24',
  $q$SELECT pg_temp.serie(pg_temp.carga('n_serie'))$q$, '0:0,3:3,2:2,1:1');
SELECT pg_temp.assert_eq('b4: ninos_programas_serie (DR): primera vez K22 (D1 Waumba), K21 and K23 (D2), K24 (D3)',
  $q$SELECT pg_temp.prog(pg_temp.carga('n_prog'))$q$,
  '0|0/0/0|0/0/0,1|2/2/1|1/1/0,2|1/1/1|1/1/1,1|1/1/1|0/0/0');
SELECT pg_temp.assert_eq('b5: ninos_reporte_asistencia (admin, D3-D0, C1): 4 children, 6 check-ins, 3 days, 4 new; 5 salón rows',
  $q$SELECT pg_temp.asis(pg_temp.carga('n_asis'))$q$, '4/6/3/4 ; D3:1:1,D2:2:2,D1:3:3 ; 5');
SELECT pg_temp.assert_eq('b6: ninos_reporte_voluntarios (admin, TN): V31 one streak of 1, V32 three; 8 service rows',
  $q$SELECT pg_temp.vol(pg_temp.carga('n_vol'))$q$, 'V31:4/1/0/3/0/0/1,V32:4/1/0/3/0/0/3 ; 8');
SELECT pg_temp.assert_eq('b7: ninos_cobertura_resumen (DR, next Sunday): 3 puestos, 2 covered (67 %), Waumba short',
  $q$SELECT pg_temp.cob(pg_temp.carga('n_cob'))$q$, '3|2|67|1|UpStreet:1:1,Waumba:2:1');
SELECT pg_temp.assert_eq('b8: estudiantes_iglesia_serie (DR): D1 E41 E42, D2 E41, D3 E41 E42',
  $q$SELECT pg_temp.serie(pg_temp.carga('e_serie'))$q$, '0,2,1,2');
SELECT pg_temp.assert_eq('b9: estudiantes_reporte_fechas GE1 and GE2 (D3-D1): every Sunday',
  $q$SELECT pg_temp.fechas(1) || ' / ' || pg_temp.fechas(2)$q$, 'D3,D2,D1 / D3,D2,D1');
SELECT pg_temp.assert_eq('b10: estudiantes_reporte_asistencia (admin, Transit, D3-D1): GE1 3 of 3, GE2 2 of 3 (D2 unmarked)',
  $q$SELECT pg_temp.rep(pg_temp.carga('e_rep'))$q$, 'GE1:3:3:0,GE2:2:3:1');
SELECT pg_temp.assert_eq('b11: estudiantes_reporte_detalle GE2: 2 meetings, 1 unmarked date',
  $q$SELECT pg_temp.det(pg_temp.carga('e_det'))$q$, '2/1');
SELECT pg_temp.assert_eq('b12: estudiantes_reporte_voluntarios (admin, TN): V35 streak 1, V36 3; 8 service rows',
  $q$SELECT pg_temp.vol(pg_temp.carga('e_vol'))$q$, 'V35:4/1/0/3/0/0/1,V36:4/1/0/3/0/0/3 ; 8');
SELECT pg_temp.assert_eq('b13: ninos_reporte_asistencia ausentes (reference D4): K25 came D9-D6 (4 times), not D5 nor D4: «dejó de venir»',
  $q$SELECT pg_temp.aus(pg_temp.carga('n_aus'))$q$, 'K25:4');

INSERT INTO t_ds_base (k, v)
SELECT q, pg_temp.carga(q)
  FROM unnest(ARRAY['dt', 'n_serie', 'n_prog', 'n_asis', 'n_aus', 'n_vol', 'n_cob', 'e_serie', 'e_rep', 'e_det', 'e_vol',
                    'e_fechas']) AS q;

SELECT pg_temp.assert_eq('k0: without recesos every en_receso is false (Niños, programs, Estudiantes, coverage)',
  $q$SELECT concat_ws(' / ', pg_temp.rec(pg_temp.base_v('n_serie')), pg_temp.rec(pg_temp.base_v('n_prog')),
                      pg_temp.rec(pg_temp.base_v('e_serie')), coalesce(pg_temp.base_v('n_cob') ->> 'en_receso', 'none'))$q$,
  'f,f,f,f / f,f,f,f / f,f,f,f / false');

-- ── h. receso_cubre (as the connection role) ─────────────────────────

SELECT pg_temp.receso('H A', 'dream_team', DATE '2031-04-06', 2);
SELECT pg_temp.receso('H C2', 'dream_team', DATE '2031-04-13', NULL, 2);
SELECT pg_temp.assert_eq('h1: a receso on A covers A1 (its sub-área) and A, not R (its parent), not another ámbito nor the next day',
  $q$SELECT concat_ws(' ',
       public.receso_cubre('dream_team', DATE '2031-04-06', pg_temp.id('ca', 1), pg_temp.id('eq', 3)),
       public.receso_cubre('dream_team', DATE '2031-04-06', pg_temp.id('ca', 1), pg_temp.id('eq', 2)),
       public.receso_cubre('dream_team', DATE '2031-04-06', pg_temp.id('ca', 1), pg_temp.id('eq', 1)),
       public.receso_cubre('ninos', DATE '2031-04-06', pg_temp.id('ca', 1), pg_temp.id('eq', 3)),
       public.receso_cubre('dream_team', DATE '2031-04-07', pg_temp.id('ca', 1), pg_temp.id('eq', 3)))$q$,
  -- concat_ws prints booleans with their output function: t / f.
  't t f f f');
SELECT pg_temp.assert_eq('h2: a campus 2 receso without equipo covers every equipo of campus 2, nothing of campus 1',
  $q$SELECT concat_ws(' ',
       public.receso_cubre('dream_team', DATE '2031-04-13', pg_temp.id('ca', 2), pg_temp.id('eq', 3)),
       public.receso_cubre('dream_team', DATE '2031-04-13', pg_temp.id('ca', 1), pg_temp.id('eq', 3)))$q$,
  't f');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

-- ── t. Dream Team coverage ───────────────────────────────────────────

SELECT pg_temp.receso('T A1 f2', 'dream_team', pg_temp.d('hoy') + 2, 3);
SELECT pg_temp.receso('T C2 f2', 'dream_team', pg_temp.d('hoy') + 2, NULL, 2);
SELECT pg_temp.receso('T Ninos f2', 'ninos', pg_temp.d('hoy') + 2, NULL);
SELECT pg_temp.assert_eq('t1: the minimum is on A: a receso of its sub-área A1, of campus 2 or of Niños that day does not cover it',
  $q$SELECT pg_temp.dt_sin()$q$, 'A/A/Semanal/2/2/3/1|1|1');
SELECT pg_temp.receso('T R f2', 'dream_team', pg_temp.d('hoy') + 2, 1);
SELECT pg_temp.assert_eq('t2: a receso of R (A''s parent) that day: no uncovered turno, urgentes 0 in both reads',
  $q$SELECT pg_temp.dt_sin()$q$, '|0|0');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

SELECT pg_temp.receso('T A h5', 'dream_team', pg_temp.d('hoy') - 5, 2);
SELECT pg_temp.assert_eq('t3: A in receso on h5: the last TS not in receso is h12 (V5 ausente)',
  $q$SELECT pg_temp.dt_faltas()$q$, 'A/Semanal/12/1/V5@A1');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

SELECT pg_temp.receso('T A1 h5', 'dream_team', pg_temp.d('hoy') - 5, 3);
SELECT pg_temp.assert_eq('t4: only A1 in receso on h5: the área''s last TS stays h5 and A1''s absence there leaves',
  $q$SELECT pg_temp.dt_faltas()$q$, '');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

-- ── n. Niños ─────────────────────────────────────────────────────────

SELECT pg_temp.receso('N Waumba D1', 'ninos', pg_temp.dom(1), 6);
SELECT pg_temp.receso('N Ninos D2', 'ninos', pg_temp.dom(2), 5);
SELECT pg_temp.receso('N C2 D3', 'ninos', pg_temp.dom(3), NULL, 2);

SELECT pg_temp.assert_eq('n1: ninos_iglesia_serie: D1 only UpStreet (K23), D2 nothing (the Niños root), D3 untouched (campus 2)',
  $q$SELECT pg_temp.serie(pg_temp.carga('n_serie')) || ' / ' || pg_temp.rec(pg_temp.carga('n_serie'))$q$,
  '0:0,1:1,0:0,1:1 / f,f,t,f');
SELECT pg_temp.assert_eq('n2: ninos_programas_serie: D1 Waumba out (K22''s first visit too), D2 out (K21 and K23 new there: not counted)',
  $q$SELECT pg_temp.prog(pg_temp.carga('n_prog')) || ' / ' || pg_temp.rec(pg_temp.carga('n_prog'))$q$,
  '0|0/0/0|0/0/0,0|0/0/0|1/1/0,0|0/0/0|0/0/0,1|1/1/1|0/0/0 / f,f,t,f');
SELECT pg_temp.assert_eq('n3: ninos_reporte_asistencia: K24 (D3) and K23 (D1, UpStreet) left: 2 children, 2 days; only K24''s first visit (D3) is new, the others were on receso days',
  $q$SELECT pg_temp.asis(pg_temp.carga('n_asis'))$q$, '2/2/2/1 ; D3:1:1,D1:1:1 ; 2');
SELECT pg_temp.assert_eq('n4: ninos_reporte_voluntarios: V31 (Waumba) loses D1 and D2, its streak skips them (2); V32 (UpStreet) loses D2 only (2)',
  $q$SELECT pg_temp.vol(pg_temp.carga('n_vol'))$q$, 'V31:2/0/0/2/0/0/2,V32:3/1/0/2/0/0/2 ; 5');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

-- Multi-day recesos crossing the report's bounds (D3-D0): Waumba D4-D2, UpStreet D0 to ten days later.
SELECT pg_temp.receso_rango('N Waumba D4-D2', 'ninos', pg_temp.dom(4), pg_temp.dom(2), 6);
SELECT pg_temp.receso_rango('N UpStreet D0+', 'ninos', pg_temp.dom(0), pg_temp.dom(0) + 10, 7);
SELECT pg_temp.assert_eq('n7: ninos_reporte_voluntarios with ranges crossing desde and hasta: V31 keeps D1, D0 (streak 1); V32 keeps D3-D1 (streak 2)',
  $q$SELECT pg_temp.vol(pg_temp.carga('n_vol'))$q$, 'V31:2/1/0/1/0/0/1,V32:3/1/0/2/0/0/2 ; 5');
SELECT pg_temp.assert_eq('n8: ninos_reporte_asistencia with the same ranges: K23 (UpStreet D2, D1) and K21, K22 (Waumba D1) left; new: K22 (D1) and K23 (D2)',
  $q$SELECT pg_temp.asis(pg_temp.carga('n_asis'))$q$, '3/4/2/2 ; D2:1:1,D1:3:3 ; 3');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

-- Two receso Sundays (the Niños root D5-D4, eight days) before the reference Sunday D4.
SELECT pg_temp.receso_rango('N Ninos D5-D4', 'ninos', pg_temp.dom(5), pg_temp.dom(4), 5);
SELECT pg_temp.assert_eq('n9: ausentes measured in Sundays not in receso: K25''s last two (D7, D6) are recent, so K25 is no longer listed',
  $q$SELECT pg_temp.aus(pg_temp.carga('n_aus'))$q$, '');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

SELECT pg_temp.receso('N Waumba P', 'ninos', pg_temp.d('prox'), 6);
SELECT pg_temp.assert_eq('n5: ninos_cobertura_resumen with Waumba in receso next Sunday: only UpStreet''s puesto, covered; not en_receso',
  $q$SELECT pg_temp.cob(p) || ' / ' || (p ->> 'en_receso') FROM (SELECT pg_temp.carga('n_cob') AS p) x$q$,
  '1|1|100|0|UpStreet:1:1 / false');
SELECT pg_temp.receso('N Ninos P', 'ninos', pg_temp.d('prox'), 5);
SELECT pg_temp.assert_eq('n6: … with the Niños root in receso too: en_receso, no puestos, no filas',
  $q$SELECT pg_temp.cob(p) || ' / ' || (p ->> 'en_receso') || ' / ' || jsonb_array_length(p -> 'filas')
       FROM (SELECT pg_temp.carga('n_cob') AS p) x$q$,
  '0|0|-|0| / true / 0');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

-- ── e. Estudiantes ───────────────────────────────────────────────────

SELECT pg_temp.receso('E Chicas D1', 'estudiantes', pg_temp.dom(1), 9);
SELECT pg_temp.receso('E Transit D2', 'estudiantes', pg_temp.dom(2), 8);
SELECT pg_temp.receso('E Chicos C2 D3', 'estudiantes', pg_temp.dom(3), 10, 2);

SELECT pg_temp.assert_eq('e1: estudiantes_iglesia_serie: D1 only GE2 (E42), D2 nothing (Transit), D3 untouched (campus 2)',
  $q$SELECT pg_temp.serie(pg_temp.carga('e_serie')) || ' / ' || pg_temp.rec(pg_temp.carga('e_serie'))$q$,
  '0,1,0,2 / f,f,t,f');
SELECT pg_temp.assert_eq('e2: estudiantes_reporte_fechas: GE1 (Chicas) loses D1 and D2, GE2 (Chicos) D2 only',
  $q$SELECT pg_temp.fechas(1) || ' / ' || pg_temp.fechas(2)$q$, 'D3 / D3,D1');
SELECT pg_temp.assert_eq('e3: estudiantes_reporte_asistencia: expected dates without the recesos (GE1 1, GE2 2), nothing unmarked; meetings held stay',
  $q$SELECT pg_temp.rep(pg_temp.carga('e_rep'))$q$, 'GE1:3:1:0,GE2:2:2:0');
SELECT pg_temp.assert_eq('e4: estudiantes_reporte_detalle GE2: the unmarked D2 is gone',
  $q$SELECT pg_temp.det(pg_temp.carga('e_det'))$q$, '2/0');
SELECT pg_temp.assert_eq('e5: estudiantes_reporte_voluntarios: V35 (Chicas) loses D1 and D2 (streak 2); V36 (Chicos) D2 only (streak 2)',
  $q$SELECT pg_temp.vol(pg_temp.carga('e_vol'))$q$, 'V35:2/0/0/2/0/0/2,V36:3/1/0/2/0/0/2 ; 5');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

-- A multi-day receso of Transit crossing desde (D4-D2) in a D3-D1 report.
SELECT pg_temp.receso_rango('E Transit D4-D2', 'estudiantes', pg_temp.dom(4), pg_temp.dom(2), 8);
SELECT pg_temp.assert_eq('e6: estudiantes_reporte_fechas and _asistencia with Transit in receso D4-D2: only D1 expected',
  $q$SELECT pg_temp.fechas(1) || ' / ' || pg_temp.fechas(2) || ' / ' || pg_temp.rep(pg_temp.carga('e_rep'))$q$,
  'D1 / D1 / GE1:3:1:0,GE2:2:1:0');
DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';

-- ── p. permissions (dates in 2031: no statistic moves) ───────────────

SELECT pg_temp.assert_eq('p1: the admin saves a whole-church Dream Team receso and one for B',
  $q$SELECT pg_temp.guardar(1, 'dream_team', NULL, 'Iglesia') || ' ' || pg_temp.guardar(1, 'dream_team', pg_temp.id('eq', 4), 'B')$q$,
  'ok ok');
INSERT INTO t_ds_ctx (k, v) VALUES ('antes', pg_temp.estado());

SELECT pg_temp.assert_eq('p2: DTA (director of A) may not save for B, the whole church, a whole campus, Niños or Grupos de Vida: 42501',
  $q$SELECT concat_ws(' ; ',
       pg_temp.guardar(2, 'dream_team', pg_temp.id('eq', 4), 'X'),
       pg_temp.guardar(2, 'dream_team', NULL, 'X'),
       pg_temp.guardar(2, 'dream_team', NULL, 'X', pg_temp.id('ca', 1)),
       pg_temp.guardar(2, 'ninos', pg_temp.id('eq', 6), 'X'),
       pg_temp.guardar(2, 'grupos_vida', NULL, 'X'))$q$,
  '42501 sin_autoridad ; 42501 sin_autoridad ; 42501 sin_autoridad ; 42501 sin_autoridad ; 42501 sin_autoridad');
SELECT pg_temp.assert_eq('p2b: … unchanged', $q$SELECT (pg_temp.estado() = pg_temp.ctx('antes'))::text$q$, 'true');
SELECT pg_temp.assert_eq('p3: DTA keeps the errors of the validation: ambito_invalido, fechas_invalidas; unchanged',
  $q$SELECT pg_temp.guardar(2, 'otro', pg_temp.id('eq', 2), 'X') || ' ; '
            || pg_temp.guardar(2, 'dream_team', pg_temp.id('eq', 2), 'X', p_inicio => DATE '2031-03-02', p_fin => DATE '2031-03-01')$q$,
  '22023 ambito_invalido ; 22023 fechas_invalidas');
SELECT pg_temp.assert_eq('p3b: … unchanged', $q$SELECT (pg_temp.estado() = pg_temp.ctx('antes'))::text$q$, 'true');
SELECT pg_temp.assert_eq('p4: DTA saves Dream Team recesos for A and its sub-área A1',
  $q$SELECT pg_temp.guardar(2, 'dream_team', pg_temp.id('eq', 2), 'A') || ' ' || pg_temp.guardar(2, 'dream_team', pg_temp.id('eq', 3), 'A1')$q$,
  'ok ok');
SELECT pg_temp.assert_eq('p4b: … stored with their equipos',
  $q$SELECT pg_temp.estado()$q$,
  'A|dream_team|A|- ; A1|dream_team|A1|- ; B|dream_team|B|- ; Iglesia|dream_team|-|-');
UPDATE t_ds_ctx SET v = pg_temp.estado() WHERE k = 'antes';
SELECT pg_temp.assert_eq('p5: DTA may not move its A1 receso to B, nor replace the whole-church one (even onto A): 42501',
  $q$SELECT pg_temp.guardar(2, 'dream_team', pg_temp.id('eq', 4), 'A1',
                            p_id => (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Ds P A1')) || ' ; '
            || pg_temp.guardar(2, 'dream_team', pg_temp.id('eq', 2), 'Iglesia',
                               p_id => (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Ds P Iglesia'))$q$,
  '42501 sin_autoridad ; 42501 sin_autoridad');
SELECT pg_temp.assert_eq('p5b: … unchanged', $q$SELECT (pg_temp.estado() = pg_temp.ctx('antes'))::text$q$, 'true');
SELECT pg_temp.assert_eq('p6: DTA replaces its A1 receso within its área (new motivo)',
  $q$SELECT pg_temp.guardar(2, 'dream_team', pg_temp.id('eq', 3), 'A1 bis',
                            p_id => (SELECT r.id FROM public.recesos r WHERE r.motivo = 'ZZ Ds P A1'))$q$,
  'ok');
SELECT pg_temp.assert_eq('p7: DTA may not delete the B or the whole-church receso (42501); deletes its A one',
  $q$SELECT concat_ws(' ; ', pg_temp.eliminar(2, 'B'), pg_temp.eliminar(2, 'Iglesia'), pg_temp.eliminar(2, 'A'))$q$,
  '42501 sin_autoridad ; 42501 sin_autoridad ; ok');
SELECT pg_temp.assert_eq('p7b: … only the A receso is gone, the A1 one carries its new motivo',
  $q$SELECT pg_temp.estado()$q$,
  'A1 bis|dream_team|A1|- ; B|dream_team|B|- ; Iglesia|dream_team|-|-');
UPDATE t_ds_ctx SET v = pg_temp.estado() WHERE k = 'antes';
SELECT pg_temp.assert_eq('p8: the director of the Grupos de Vida root: dream_team on that root 42501 (Grupos de Vida is its own ámbito)',
  $q$SELECT pg_temp.guardar(6, 'dream_team', pg_temp.ctx('gdv_raiz')::uuid, 'X')$q$,
  '42501 sin_autoridad');
SELECT pg_temp.assert_eq('p9: the Niños director: ninos recesos of Waumba and of the Niños root («todo Niños») ok; estudiantes on Waumba and ninos without equipo 42501',
  $q$SELECT concat_ws(' ; ', pg_temp.guardar(8, 'ninos', pg_temp.id('eq', 6), 'Waumba'),
                      pg_temp.guardar(8, 'ninos', pg_temp.id('eq', 5), 'Ninos todo'),
                      pg_temp.guardar(8, 'estudiantes', pg_temp.id('eq', 6), 'X'),
                      pg_temp.guardar(8, 'ninos', NULL, 'X'))$q$,
  'ok ; ok ; 42501 sin_autoridad ; 42501 sin_autoridad');
SELECT pg_temp.assert_eq('p9b: DR (director of the root above Transit) saves the «todo Transit» estudiantes receso',
  $q$SELECT pg_temp.guardar(3, 'estudiantes', pg_temp.id('eq', 8), 'Transit todo')$q$, 'ok');
SELECT pg_temp.assert_eq('p10: a plain member may not save nor delete: 42501; unchanged but the Niños one',
  $q$SELECT pg_temp.guardar(7, 'dream_team', pg_temp.id('eq', 2), 'X') || ' ; ' || pg_temp.eliminar(7, 'A1 bis')$q$,
  '42501 sin_autoridad ; 42501 sin_autoridad');
SELECT pg_temp.assert_eq('p10b: … unchanged but the Niños and Transit ones',
  $q$SELECT pg_temp.estado()$q$,
  'A1 bis|dream_team|A1|- ; B|dream_team|B|- ; Iglesia|dream_team|-|- ; Ninos todo|ninos|Niños|-'
  || ' ; Transit todo|estudiantes|Transit|- ; Waumba|ninos|Waumba|-');
SELECT pg_temp.assert_eq('p11: listar: DTA reads dream_team (every receso, the whole-church one too) and may edit only its A1 one; ninos 42501',
  $q$SELECT pg_temp.lista(2, 'dream_team') || ' ; ' || pg_temp.lista(2, 'ninos')$q$,
  'true:A1 bis=t,B=f,Iglesia=f ; 42501 sin_autoridad');
SELECT pg_temp.assert_eq('p12: listar: the Niños director edits both ninos recesos; DR edits «todo Transit»; the admin every dream_team one',
  $q$SELECT concat_ws(' ; ', pg_temp.lista(8, 'ninos'), pg_temp.lista(3, 'estudiantes'), pg_temp.lista(1, 'dream_team'))$q$,
  'true:Ninos todo=t,Waumba=t ; true:Transit todo=t ; true:A1 bis=t,B=t,Iglesia=t');
SELECT pg_temp.assert_eq('p13: listar: the director of the Grupos de Vida root gets 42501 on dream_team and still edits grupos_vida; a member 42501',
  $q$SELECT concat_ws(' ; ', pg_temp.lista(6, 'dream_team'), split_part(pg_temp.lista(6, 'grupos_vida'), ':', 1),
                      pg_temp.lista(7, 'dream_team'))$q$,
  '42501 sin_autoridad ; true ; 42501 sin_autoridad');
SELECT pg_temp.assert_eq('p14: the admin deletes the whole-church receso',
  $q$SELECT pg_temp.eliminar(1, 'Iglesia')$q$, 'ok');
SELECT pg_temp.assert_eq('p15: listar equipos: DTA its área and sub-área; the Niños director the Niños root and áreas; DR the Estudiantes ones under R; the admin every Niños equipo and ancestor; grupos_vida none',
  $q$SELECT concat_ws(' ; ', pg_temp.opciones(2, 'dream_team'), pg_temp.opciones(8, 'ninos'), pg_temp.opciones(3, 'estudiantes'),
                      pg_temp.opciones(1, 'ninos'), pg_temp.opciones(6, 'grupos_vida'), pg_temp.opciones(1, 'grupos_vida'))$q$,
  'A,A1/array ; Niños,UpStreet,Waumba/array ; Grupos de Chicas,Grupos de Chicos,Experiencia,Transit/array'
  || ' ; Experiencia,Niños,UpStreet,Waumba/array ; /array ; /array');
UPDATE public.dream_team_equipos SET activo = false WHERE id = pg_temp.id('eq', 3);
SELECT pg_temp.assert_eq('p16: an inactive equipo (A1) is not a choice',
  $q$SELECT pg_temp.opciones(2, 'dream_team')$q$, 'A/array');
UPDATE public.dream_team_equipos SET activo = true WHERE id = pg_temp.id('eq', 3);

-- ── i. identity: without recesos every payload is the one before ─────

DELETE FROM public.recesos WHERE motivo LIKE 'ZZ Ds %';
SELECT pg_temp.assert_eq('i1: with the recesos deleted every replaced read returns exactly what it returned before',
  $q$SELECT coalesce(string_agg(b.k, ',' ORDER BY b.k), 'igual')
       FROM t_ds_base b
      WHERE pg_temp.carga(b.k) IS DISTINCT FROM b.v$q$,
  'igual');

-- ── k. keys ──────────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('k1: domingos keys of ninos_iglesia_serie, ninos_programas_serie and estudiantes_iglesia_serie; ninos_cobertura_resumen keys',
  $q$SELECT concat_ws(' ; ',
       (SELECT string_agg(DISTINCT x.keys, '|') FROM (SELECT (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(w) k) AS keys
                                                         FROM jsonb_array_elements(pg_temp.base_v('n_serie') -> 'domingos') w) x),
       (SELECT string_agg(DISTINCT x.keys, '|') FROM (SELECT (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(w) k) AS keys
                                                         FROM jsonb_array_elements(pg_temp.base_v('n_prog') -> 'domingos') w) x),
       (SELECT string_agg(DISTINCT x.keys, '|') FROM (SELECT (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(w) k) AS keys
                                                         FROM jsonb_array_elements(pg_temp.base_v('e_serie') -> 'domingos') w) x),
       (SELECT string_agg(k, ',' ORDER BY k COLLATE "C") FROM jsonb_object_keys(pg_temp.base_v('n_cob')) k))$q$,
  'checkins,en_receso,fecha,ninos ; en_receso,fecha,por_programa,primera_vez ; en_receso,fecha,por_turno,presentes'
  || ' ; alcance,en_receso,fecha,filas,porcentaje_cobertura,puestos,puestos_cubiertos,turnos_sin_cubrir');

-- ── c. catalog ───────────────────────────────────────────────────────

SELECT pg_temp.assert_eq('c1: definer, empty search_path, volatility and EXECUTE (authenticated, anon, PUBLIC) of the new and replaced functions',
  $q$SELECT string_agg(concat_ws('|', p.proname, p.prosecdef, p.provolatile::text, array_to_string(p.proconfig, ','),
                                 has_function_privilege('authenticated', p.oid, 'EXECUTE'),
                                 has_function_privilege('anon', p.oid, 'EXECUTE'),
                                 EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')),
                       ' ; ' ORDER BY p.proname COLLATE "C")
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('receso_cubre', 'recesos_equipos_ambito', 'recesos_equipos_dirigidos', 'recesos_listar',
                          'recesos_guardar', 'recesos_eliminar',
                          'dream_team_cobertura_sin_cubrir', 'dream_team_cobertura_resumen', 'ninos_iglesia_serie',
                          'ninos_programas_serie', 'ninos_reporte_asistencia', 'ninos_reporte_voluntarios',
                          'ninos_cobertura_resumen', 'estudiantes_iglesia_serie', 'estudiantes_reporte_fechas',
                          'estudiantes_reporte_voluntarios')$q$,
  -- concat_ws prints booleans with their output function: t / f.
  'dream_team_cobertura_resumen|t|s|search_path=""|t|f|f'
  || ' ; dream_team_cobertura_sin_cubrir|t|s|search_path=""|f|f|f'
  || ' ; estudiantes_iglesia_serie|t|s|search_path=""|t|f|f'
  || ' ; estudiantes_reporte_fechas|t|s|search_path=""|f|f|f'
  || ' ; estudiantes_reporte_voluntarios|t|v|search_path=""|t|f|f'
  || ' ; ninos_cobertura_resumen|t|s|search_path=""|t|f|f'
  || ' ; ninos_iglesia_serie|t|s|search_path=""|t|f|f'
  || ' ; ninos_programas_serie|t|s|search_path=""|t|f|f'
  || ' ; ninos_reporte_asistencia|t|s|search_path=""|t|f|f'
  || ' ; ninos_reporte_voluntarios|t|v|search_path=""|t|f|f'
  || ' ; receso_cubre|t|s|search_path=""|f|f|f'
  || ' ; recesos_eliminar|t|v|search_path=""|t|f|f'
  || ' ; recesos_equipos_ambito|t|s|search_path=""|f|f|f'
  || ' ; recesos_equipos_dirigidos|t|s|search_path=""|f|f|f'
  || ' ; recesos_guardar|t|v|search_path=""|t|f|f'
  || ' ; recesos_listar|t|s|search_path=""|t|f|f');
SELECT pg_temp.assert_eq('c2: service_role keeps estudiantes_reporte_fechas and estudiantes_reporte_voluntarios',
  $q$SELECT has_function_privilege('service_role', 'public.estudiantes_reporte_fechas(uuid, date, date)', 'EXECUTE')::text || ' '
            || has_function_privilege('service_role', 'public.estudiantes_reporte_voluntarios(date, date, uuid, uuid)', 'EXECUTE')::text$q$,
  'true true');

DO $$
BEGIN
  RAISE EXCEPTION 'SUITE_RESULT: %', (SELECT coalesce(string_agg(case_name, ' || ' ORDER BY case_name COLLATE "C"), 'ALL OK') FROM t_ds_failures);
END;
$$;
