-- noqa: insert-into
-- Dream Team: Upstreet - Preadolescentes, its six sub-areas and their roles
-- (odd/tasks/ninos-voluntarios-preadolescentes.md, S2 and S3).
--
-- What:
--   Dirección de Experiencia › Dirección de Niños › Upstreet - Preadolescentes
--     ├ Anfitriones · Líderes · Producción · Recursos
--     └ Atención al Voluntario · Social Media
--   The new node is a sibling of Upstreet and Waumba Land, with experiencia
--   'ninos' and the roles coordinador, entrenador, lider and voluntario (the
--   same four Upstreet has). Each sub-area is an active team with experiencia
--   'ninos' and the roles coordinador, entrenador and voluntario.
--
-- Why: the Preadolescentes (5th and 6th grade) volunteers are their own team,
-- with their own trainer and coordinators. The user chose a node next to
-- Upstreet with the same six sub-areas as UpStreet
-- (20261007100000_dream_team_upstreet_subareas.sql). The check-in room
-- "Preadolescentes" stays in the upstreet area: rooms are where children
-- are, Dream Team is who serves.
--
-- How: the same pattern as the UpStreet seed.
--   - Dirección de Niños is resolved by its full path from the root, never by
--     uuid. If the path does not resolve to exactly one team, the migration
--     raises and writes nothing.
--   - Idempotent: every insert is guarded by WHERE NOT EXISTS on the keys of
--     dream_team_equipos_parent_label_uniq and dream_team_roles_equipo_label_uniq.
--   - Additive only: nothing is updated or deleted.
--
-- Blast radius: Dirección de Niños gains one child with six children of its
-- own. Upstreet, Waumba Land and every other node are untouched. No servicio,
-- grant or requisito is created.
--
-- Rollback, only while no servicio points at the new rows:
--   delete from public.dream_team_roles where equipo_id in (<new node and its children>);
--   delete from public.dream_team_equipos where parent_equipo_id = '<new node id>';
--   delete from public.dream_team_equipos where id = '<new node id>';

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
