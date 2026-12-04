-- Preadolescentes load (odd/tasks/ninos-voluntarios-preadolescentes.md, S2 and
-- S3) — Dirección de Niños has the node Upstreet - Preadolescentes with the
-- roles coordinador, entrenador, lider and voluntario, and its six sub-areas,
-- each with coordinador, entrenador and voluntario
-- (migration 20261203100000_dream_team_upstreet_preadolescentes.sql).
--
-- Covers:
--   a. Dirección de Experiencia › Dirección de Niños › Upstreet - Preadolescentes
--      resolves to exactly one team, active, experiencia 'ninos'.
--   b. The node has exactly six children, all active, all with experiencia
--      'ninos', labelled Anfitriones, Atención al Voluntario, Líderes,
--      Producción, Recursos and Social Media.
--   c. Every sub-area has exactly three roles, all active: coordinador,
--      entrenador, voluntario.
--   d. The node has the active roles coordinador, entrenador, lider and
--      voluntario, and no other.
--   e. Re-running the migration body changes no row: the count and the full
--      rows of dream_team_equipos and dream_team_roles stay the same, inside
--      and outside the node's subtree.
--   f. A first run (the real node stepped out of the path) creates what a, b,
--      c and d expect — 7 equipos and 22 roles — and changes no existing
--      equipo or role.
--   g. When Dirección de Niños does not resolve, the migration body raises.
--
-- a–e read the real tree, so they fail until the migration is applied (RED)
-- and pass after it (GREEN). f and g check the body itself and pass either
-- way. The body is a verbatim copy of the migration's DO block, kept in
-- pg_temp.migration_body().
--
-- Run against STAGING inside BEGIN…ROLLBACK — nothing here is kept. The MCP
-- connection is `postgres`, so every statement runs as the table owner; no
-- case depends on RLS. The last statement is a SELECT of the failing cases
-- (0 failing cases = all ok), because the MCP tool returns only the last
-- result-producing statement.

BEGIN;

SET LOCAL search_path TO pg_temp, public;

CREATE TEMP TABLE t_pa_failures (case_name text) ON COMMIT DROP;
CREATE TEMP TABLE t_pa_snapshots (phase text, slice text, n bigint, h text) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.fail(p_case text, p_detail text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_pa_failures(case_name) VALUES (p_case || ': ' || p_detail);
$$;

-- Runs a query that returns one scalar and compares its text form.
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

-- Verbatim copy of the DO block of
-- supabase/migrations/20261203100000_dream_team_upstreet_preadolescentes.sql.
CREATE OR REPLACE FUNCTION pg_temp.migration_body()
RETURNS text LANGUAGE sql IMMUTABLE AS $body$
SELECT $mig$
do $$
declare
  v_label constant text := 'Upstreet - Preadolescentes';
  v_subareas constant text[] := array[
    'Anfitriones',
    'Líderes',
    'Producción',
    'Recursos',
    'Atención al Voluntario',
    'Social Media'
  ];
  v_matches int;
  v_ninos uuid;
  v_nodo uuid;
begin
  select count(*), (array_agg(n.id))[1]
    into v_matches, v_ninos
  from public.dream_team_equipos d
  join public.dream_team_equipos n
    on n.parent_equipo_id = d.id and n.label = 'Dirección de Niños'
  where d.parent_equipo_id is null
    and d.label = 'Dirección de Experiencia';

  if v_matches <> 1 then
    raise exception 'Dirección de Experiencia › Dirección de Niños resolves to % teams, expected exactly 1',
      v_matches;
  end if;

  -- ── The node ───────────────────────────────────────────────────────────
  insert into public.dream_team_equipos (experiencia, parent_equipo_id, label, activo)
  select 'ninos', v_ninos, v_label, true
  where not exists (
    select 1 from public.dream_team_equipos e
    where e.parent_equipo_id = v_ninos and e.label = v_label
  );

  select e.id into v_nodo
  from public.dream_team_equipos e
  where e.parent_equipo_id = v_ninos and e.label = v_label;

  insert into public.dream_team_roles (equipo_id, label, activo)
  select v_nodo, r.label, true
  from (values ('coordinador'), ('entrenador'), ('lider'), ('voluntario')) as r(label)
  where not exists (
    select 1 from public.dream_team_roles x
    where x.equipo_id = v_nodo and x.label = r.label
  );

  -- ── Sub-areas ──────────────────────────────────────────────────────────
  insert into public.dream_team_equipos (experiencia, parent_equipo_id, label, activo)
  select 'ninos', v_nodo, v.label, true
  from unnest(v_subareas) as v(label)
  where not exists (
    select 1 from public.dream_team_equipos e
    where e.parent_equipo_id = v_nodo and e.label = v.label
  );

  -- ── Roles of each sub-area ─────────────────────────────────────────────
  insert into public.dream_team_roles (equipo_id, label, activo)
  select e.id, r.label, true
  from public.dream_team_equipos e
  cross join (values ('coordinador'), ('entrenador'), ('voluntario')) as r(label)
  where e.parent_equipo_id = v_nodo
    and e.label = any (v_subareas)
    and not exists (
      select 1 from public.dream_team_roles x
      where x.equipo_id = e.id and x.label = r.label
    );
end
$$;
$mig$
$body$;

-- The node, resolved by its path.
CREATE OR REPLACE FUNCTION pg_temp.nodo_id()
RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT w.id
    FROM public.dream_team_equipos d
    JOIN public.dream_team_equipos n ON n.parent_equipo_id = d.id AND n.label = 'Dirección de Niños'
    JOIN public.dream_team_equipos w ON w.parent_equipo_id = n.id AND w.label = 'Upstreet - Preadolescentes'
   WHERE d.parent_equipo_id IS NULL
     AND d.label = 'Dirección de Experiencia';
$$;

CREATE OR REPLACE FUNCTION pg_temp.subtree(p_root uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
  WITH RECURSIVE s AS (
    SELECT e.id FROM public.dream_team_equipos e WHERE e.id = p_root
    UNION ALL
    SELECT e.id FROM public.dream_team_equipos e JOIN s ON e.parent_equipo_id = s.id
  )
  SELECT id FROM s;
$$;

-- Count and a hash of the full rows of equipos and roles, split by whether the
-- equipo lies inside the subtree of p_root (a NULL root puts every row outside).
CREATE OR REPLACE FUNCTION pg_temp.snapshot(p_root uuid)
RETURNS TABLE (slice text, n bigint, h text) LANGUAGE sql STABLE AS $$
  WITH sub AS (SELECT t.id FROM pg_temp.subtree(p_root) AS t(id))
  SELECT 'equipos ' || CASE WHEN e.id IN (SELECT id FROM sub) THEN 'inside' ELSE 'outside' END,
         count(*), md5(string_agg(e::text, '|' ORDER BY e.id))
    FROM public.dream_team_equipos e
   GROUP BY 1
  UNION ALL
  SELECT 'roles ' || CASE WHEN r.equipo_id IN (SELECT id FROM sub) THEN 'inside' ELSE 'outside' END,
         count(*), md5(string_agg(r::text, '|' ORDER BY r.id))
    FROM public.dream_team_roles r
   GROUP BY 1;
$$;

CREATE OR REPLACE FUNCTION pg_temp.take_snapshot(p_phase text, p_root uuid)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO t_pa_snapshots (phase, slice, n, h)
  SELECT p_phase, s.slice, s.n, s.h FROM pg_temp.snapshot(p_root) s;
$$;

-- Compares p_slice of the snapshot taken in p_phase (p_slice_before) with the
-- current p_slice under p_root: same count and same full rows.
CREATE OR REPLACE FUNCTION pg_temp.assert_unchanged(p_case text, p_phase text, p_root uuid,
                                                    p_slice text, p_slice_before text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  r record;
BEGIN
  SELECT coalesce(b.n, 0) AS n_before, coalesce(a.n, 0) AS n_after,
         coalesce(b.h, '') = coalesce(a.h, '') AS same_rows
    INTO r
    FROM (SELECT 1) one
    LEFT JOIN t_pa_snapshots b ON b.phase = p_phase AND b.slice = p_slice_before
    LEFT JOIN pg_temp.snapshot(p_root) a ON a.slice = p_slice;
  IF r.n_before <> r.n_after THEN
    PERFORM pg_temp.fail(p_case, p_slice || ' count went from ' || r.n_before || ' to ' || r.n_after);
  ELSIF NOT r.same_rows THEN
    PERFORM pg_temp.fail(p_case, p_slice || ' rows changed with the same count ' || r.n_after);
  END IF;
END;
$$;

-- Cases a (shape), b, c and d for the node p_nodo.
CREATE OR REPLACE FUNCTION pg_temp.assert_seeded(p_prefix text, p_nodo uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.assert_eq(p_prefix || 'a: the node is active with experiencia ninos',
    format($q$SELECT activo::text || ' ' || experiencia FROM public.dream_team_equipos WHERE id = %L$q$, p_nodo),
    'true ninos');
  PERFORM pg_temp.assert_eq(p_prefix || 'b: the node has exactly six children',
    format($q$SELECT count(*) FROM public.dream_team_equipos WHERE parent_equipo_id = %L$q$, p_nodo),
    '6');
  PERFORM pg_temp.assert_eq(p_prefix || 'b: the children are the six sub-areas, active, experiencia ninos',
    format($q$SELECT string_agg(label
                                || CASE WHEN activo THEN '' ELSE ' (inactive)' END
                                || CASE WHEN experiencia = 'ninos' THEN '' ELSE ' [' || experiencia || ']' END,
                                ',' ORDER BY label COLLATE "C")
                FROM public.dream_team_equipos WHERE parent_equipo_id = %L$q$, p_nodo),
    'Anfitriones,Atención al Voluntario,Líderes,Producción,Recursos,Social Media');
  PERFORM pg_temp.assert_eq(p_prefix || 'c: six sub-areas hold exactly coordinador, entrenador, voluntario',
    format($q$SELECT count(*)
                FROM (SELECT e.id,
                             string_agg(r.label, ',' ORDER BY r.label COLLATE "C") FILTER (WHERE r.activo) AS roles,
                             count(r.id) AS n_roles
                        FROM public.dream_team_equipos e
                        LEFT JOIN public.dream_team_roles r ON r.equipo_id = e.id
                       WHERE e.parent_equipo_id = %L
                       GROUP BY e.id) s
               WHERE s.roles = 'coordinador,entrenador,voluntario' AND s.n_roles = 3$q$, p_nodo),
    '6');
  PERFORM pg_temp.assert_eq(p_prefix || 'd: the node has coordinador, entrenador, lider, voluntario',
    format($q$SELECT string_agg(label || CASE WHEN activo THEN '' ELSE ' (inactive)' END,
                                ',' ORDER BY label COLLATE "C")
                FROM public.dream_team_roles WHERE equipo_id = %L$q$, p_nodo),
    'coordinador,entrenador,lider,voluntario');
END;
$$;

-- ── a–d. The real tree after the migration ─────────────────────────────

SELECT pg_temp.assert_eq('a: the node path resolves to exactly one team',
  $q$SELECT count(*)
       FROM public.dream_team_equipos d
       JOIN public.dream_team_equipos n ON n.parent_equipo_id = d.id AND n.label = 'Dirección de Niños'
       JOIN public.dream_team_equipos w ON w.parent_equipo_id = n.id AND w.label = 'Upstreet - Preadolescentes'
      WHERE d.parent_equipo_id IS NULL
        AND d.label = 'Dirección de Experiencia'$q$,
  '1');

SELECT pg_temp.assert_seeded('', pg_temp.nodo_id());

-- ── e. Re-running the body changes no row ──────────────────────────────

SELECT pg_temp.take_snapshot('rerun', pg_temp.nodo_id());

DO $$
BEGIN
  EXECUTE pg_temp.migration_body();
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail('e: re-running the migration body', 'raised ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

SELECT pg_temp.assert_unchanged('e: re-run is a no-op', 'rerun', pg_temp.nodo_id(), s, s)
  FROM unnest(ARRAY['equipos inside', 'equipos outside', 'roles inside', 'roles outside']) AS s;

-- ── f. A first run ─────────────────────────────────────────────────────
-- The real node (if any) steps out of the path; the body then creates a fresh
-- one. Every row that existed before stays as it was (after the rename).

UPDATE public.dream_team_equipos
   SET label = 'ZZ Preadolescentes moved aside by the test'
 WHERE id = pg_temp.nodo_id();

SELECT pg_temp.assert_eq('f: no node at the path before the first run',
  $q$SELECT count(*) FROM (SELECT pg_temp.nodo_id() AS id) w WHERE w.id IS NOT NULL$q$,
  '0');

SELECT pg_temp.take_snapshot('first run', NULL);

DO $$
BEGIN
  EXECUTE pg_temp.migration_body();
EXCEPTION
  WHEN OTHERS THEN
    PERFORM pg_temp.fail('f: first run of the migration body', 'raised ' || SQLSTATE || ' ' || SQLERRM);
END;
$$;

SELECT pg_temp.assert_seeded('f (first run) ', pg_temp.nodo_id());

SELECT pg_temp.assert_unchanged('f: first run changes no existing equipo', 'first run',
  pg_temp.nodo_id(), 'equipos outside', 'equipos outside');
SELECT pg_temp.assert_unchanged('f: first run changes no existing role', 'first run',
  pg_temp.nodo_id(), 'roles outside', 'roles outside');

SELECT pg_temp.assert_eq('f: the first run adds seven equipos',
  $q$SELECT n::text FROM pg_temp.snapshot(pg_temp.nodo_id()) WHERE slice = 'equipos inside'$q$,
  '7');

SELECT pg_temp.assert_eq('f: the first run adds 22 roles',
  $q$SELECT n::text FROM pg_temp.snapshot(pg_temp.nodo_id()) WHERE slice = 'roles inside'$q$,
  '22');

-- ── g. No Dirección de Niños at the path: the body raises ──────────────

DO $$
DECLARE
  v_error text;
BEGIN
  BEGIN
    UPDATE public.dream_team_equipos n
       SET label = 'ZZ Dirección de Niños moved aside by the test'
      FROM public.dream_team_equipos d
     WHERE n.parent_equipo_id = d.id AND n.label = 'Dirección de Niños'
       AND d.parent_equipo_id IS NULL AND d.label = 'Dirección de Experiencia';
    EXECUTE pg_temp.migration_body();
    RAISE EXCEPTION 'the migration body did not raise';
  EXCEPTION
    WHEN OTHERS THEN
      v_error := SQLERRM;
  END;
  IF v_error IS DISTINCT FROM
     'Dirección de Experiencia › Dirección de Niños resolves to 0 teams, expected exactly 1' THEN
    PERFORM pg_temp.fail('g: the body raises when Dirección de Niños does not resolve', 'got ' || coalesce(v_error, 'NULL'));
  END IF;
END;
$$;

SELECT count(*) AS failing_cases, coalesce(string_agg(case_name, E'\n'), 'all cases ok') AS detail
  FROM t_pa_failures;

ROLLBACK;
