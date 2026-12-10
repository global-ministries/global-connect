-- T1 (odd/tasks/dream-team-asistencia.md, S1, S2) — Dream Team attendance
-- configuration per área: the minimum of servers per turno and who may take
-- attendance besides the área's direction and coordination.
--
-- WHAT
--   1. dream_team_equipo_turnos.min_servidores (integer, 0..100, default 0):
--      the minimum of servers an área needs on one of ITS turnos (a row of
--      dream_team_equipo_turnos). dream_team_turnos is shared by the whole
--      campus, so the minimum cannot live there. Precedent:
--      ninos_salones.min_voluntarios. An área that lists no turno (it serves
--      every turno of the campus) has no row to hold a minimum.
--      dream_team_turno_minimo_fijar(p_equipo, p_turno, p_minimo) -> integer
--      (the stored minimum). "Lo fija el director del área": the caller holds
--      dream_team.direct (área director), dream_team.director.coordinate (the
--      person in charge of Dream Team) or dream_team.org.manage on p_equipo or
--      on an ancestor (auth_has_dream_team_capability_in_tree; a NULL scope
--      reaches everything). dream_team.coordinate alone does NOT qualify.
--      Errors: 42501 'sin_autoridad'; 22023 'minimo_invalido' (NULL or out of
--      0..100); 22023 'turno_invalido' (no dream_team_equipo_turnos row for
--      p_equipo and p_turno).
--      Clients cannot write the column: authenticated loses UPDATE on the
--      table (it held it through the schema's default privileges; with no
--      UPDATE policy it changed no row, but the grant made the column one
--      policy away from writable) and its INSERT is narrowed to
--      (equipo_id, turno_id). Every client write keeps working: the app
--      only reads, deletes and inserts (equipo_id, turno_id)
--      (lib/platform/dream-team/turnos.ts, reemplazar), and
--      ninos_horario_agregar inserts those two columns ON CONFLICT DO NOTHING.
--   2. dream_team_asistencia_designados (equipo_id, usuario_id, designado_por,
--      created_at; primary key (equipo_id, usuario_id)): the people an área
--      designates to take attendance (S2, L3). RLS on and no policy; no API
--      role has a table privilege: only the functions below read or write it.
--      Managers (dream_team_asistencia_puede_designar, internal): the caller
--      holds dream_team.direct, dream_team.director.coordinate,
--      dream_team.coordinate or dream_team.org.manage on p_equipo or an
--      ancestor.
--        dream_team_asistencia_designar(p_equipo, p_usuario) -> boolean
--          true = designated now, false = already designated. The designee
--          must have an 'activo' servicio in p_equipo or its subtree.
--          Errors: 42501 'sin_autoridad'; 22023 'equipo_invalido';
--          22023 'no_es_servidor'.
--        dream_team_asistencia_quitar_designado(p_equipo, p_usuario) -> boolean
--          true = removed, false = was not designated there.
--          Errors: 42501 'sin_autoridad'.
--        dream_team_asistencia_designados(p_equipo) -> table (usuario_id,
--          nombre, apellido, designado_por, created_at): the people designated
--          on p_equipo itself (not those inherited from an ancestor), by name.
--          Errors: 42501 'sin_autoridad'.
--   3. dream_team_puede_pasar_asistencia(p_equipo, p_usuario DEFAULT NULL)
--      -> boolean, for T2. NULL p_usuario = the caller (usuarios.auth_id =
--      auth.uid()). True when that person holds one of the four manager
--      capabilities on p_equipo or an ancestor (NULL scope = everywhere), or is
--      designated on p_equipo or on an ancestor. False for a NULL or unknown
--      equipo and for an unknown person. Internal: no API role executes it;
--      the T2 RPCs (owner's rights) call it.
--
-- Every function runs with the owner's rights and an empty search_path;
-- EXECUTE for authenticated only on the four RPCs, nobody on the helpers.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.dream_team_puede_pasar_asistencia(uuid, uuid),
--     public.dream_team_asistencia_designados(uuid),
--     public.dream_team_asistencia_quitar_designado(uuid, uuid),
--     public.dream_team_asistencia_designar(uuid, uuid),
--     public.dream_team_asistencia_puede_designar(uuid),
--     public.dream_team_turno_minimo_fijar(uuid, uuid, integer);
--   DROP TABLE IF EXISTS public.dream_team_asistencia_designados;
--   REVOKE INSERT (equipo_id, turno_id) ON public.dream_team_equipo_turnos FROM authenticated;
--   GRANT INSERT, UPDATE ON public.dream_team_equipo_turnos TO authenticated;
--   and remove the column public.dream_team_equipo_turnos.min_servidores.

-- ── 1. minimum per área and turno ────────────────────────────────────

alter table public.dream_team_equipo_turnos
  add column if not exists min_servidores integer not null default 0
    constraint dream_team_equipo_turnos_min_servidores_check check (min_servidores between 0 and 100);

comment on column public.dream_team_equipo_turnos.min_servidores is
  'Minimum of servers the área needs on this turno (0 = no minimum). Written only by dream_team_turno_minimo_fijar.';

revoke insert, update on public.dream_team_equipo_turnos from authenticated;
grant insert (equipo_id, turno_id) on public.dream_team_equipo_turnos to authenticated;

create or replace function public.dream_team_turno_minimo_fijar(p_equipo uuid, p_turno uuid, p_minimo integer)
returns integer
language plpgsql
volatile
security definer
set search_path to ''
as $$
declare
  v_minimo integer;
begin
  if auth.uid() is null or p_equipo is null
     or not (public.auth_has_dream_team_capability_in_tree('dream_team.direct', p_equipo)
             or public.auth_has_dream_team_capability_in_tree('dream_team.director.coordinate', p_equipo)
             or public.auth_has_dream_team_capability_in_tree('dream_team.org.manage', p_equipo)) then
    raise exception 'sin_autoridad' using errcode = '42501',
      hint = 'Solo la dirección del área fija el mínimo por turno.';
  end if;
  if p_minimo is null or p_minimo not between 0 and 100 then
    raise exception 'minimo_invalido' using errcode = '22023',
      hint = 'El mínimo por turno va de 0 a 100.';
  end if;

  update public.dream_team_equipo_turnos et
     set min_servidores = p_minimo
   where et.equipo_id = p_equipo and et.turno_id = p_turno
  returning et.min_servidores into v_minimo;
  if not found then
    raise exception 'turno_invalido' using errcode = '22023',
      hint = 'Ese turno no está entre los turnos del área.';
  end if;

  return v_minimo;
end;
$$;

comment on function public.dream_team_turno_minimo_fijar(uuid, uuid, integer) is
  'Sets the minimum of servers of an área on one of its turnos; returns it. Área director only '
  '(dream_team.direct, dream_team.director.coordinate or dream_team.org.manage in the tree). Errors: '
  'sin_autoridad, minimo_invalido, turno_invalido.';

revoke all on function public.dream_team_turno_minimo_fijar(uuid, uuid, integer) from public, anon;
grant execute on function public.dream_team_turno_minimo_fijar(uuid, uuid, integer) to authenticated;

-- ── 2. designated attendance takers ──────────────────────────────────

create table if not exists public.dream_team_asistencia_designados (
  equipo_id uuid not null references public.dream_team_equipos(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  designado_por uuid references public.usuarios(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (equipo_id, usuario_id)
);

comment on table public.dream_team_asistencia_designados is
  'People an área designates to take attendance (S2). Written by dream_team_asistencia_designar / '
  '_quitar_designado; read by dream_team_asistencia_designados and dream_team_puede_pasar_asistencia.';

create index if not exists dream_team_asistencia_designados_usuario_idx
  on public.dream_team_asistencia_designados (usuario_id);
create index if not exists dream_team_asistencia_designados_designado_por_idx
  on public.dream_team_asistencia_designados (designado_por);

alter table public.dream_team_asistencia_designados enable row level security;

revoke all on public.dream_team_asistencia_designados from public, anon, authenticated;
grant select, insert, update, delete on public.dream_team_asistencia_designados to service_role;

-- Whether the caller directs or coordinates p_equipo (or an ancestor).
create or replace function public.dream_team_asistencia_puede_designar(p_equipo uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select auth.uid() is not null
     and p_equipo is not null
     and (public.auth_has_dream_team_capability_in_tree('dream_team.direct', p_equipo)
          or public.auth_has_dream_team_capability_in_tree('dream_team.director.coordinate', p_equipo)
          or public.auth_has_dream_team_capability_in_tree('dream_team.coordinate', p_equipo)
          or public.auth_has_dream_team_capability_in_tree('dream_team.org.manage', p_equipo))
$$;

comment on function public.dream_team_asistencia_puede_designar(uuid) is
  'Whether the caller holds dream_team.direct, .director.coordinate, .coordinate or .org.manage on the '
  'equipo or an ancestor. Internal.';

revoke all on function public.dream_team_asistencia_puede_designar(uuid) from public, anon, authenticated;

create or replace function public.dream_team_asistencia_designar(p_equipo uuid, p_usuario uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path to ''
as $$
begin
  if not public.dream_team_asistencia_puede_designar(p_equipo) then
    raise exception 'sin_autoridad' using errcode = '42501',
      hint = 'Solo la dirección o la coordinación del área designa quién pasa asistencia.';
  end if;
  if not exists (select 1 from public.dream_team_equipos e where e.id = p_equipo) then
    raise exception 'equipo_invalido' using errcode = '22023',
      hint = 'El área no existe.';
  end if;
  if p_usuario is null or not exists (
    with recursive arbol as (
      select e.id, 1 as profundidad
        from public.dream_team_equipos e
       where e.id = p_equipo
      union all
      select h.id, a.profundidad + 1
        from public.dream_team_equipos h
        join arbol a on h.parent_equipo_id = a.id
       where a.profundidad < 16
    )
    select 1
      from public.dream_team_servicios s
     where s.persona_id = p_usuario
       and s.estado = 'activo'
       and s.equipo_id in (select a.id from arbol a)
  ) then
    raise exception 'no_es_servidor' using errcode = '22023',
      hint = 'Solo puedes designar a alguien que sirve activo en el área.';
  end if;

  insert into public.dream_team_asistencia_designados (equipo_id, usuario_id, designado_por) -- noqa: insert-into
  values (p_equipo, p_usuario, (select u.id from public.usuarios u where u.auth_id = auth.uid() limit 1))
  on conflict (equipo_id, usuario_id) do nothing;

  return found;
end;
$$;

comment on function public.dream_team_asistencia_designar(uuid, uuid) is
  'Designates an active server of the área (or its subtree) to take attendance there; true when added, '
  'false when already designated. Área director or coordinator. Errors: sin_autoridad, equipo_invalido, '
  'no_es_servidor.';

revoke all on function public.dream_team_asistencia_designar(uuid, uuid) from public, anon;
grant execute on function public.dream_team_asistencia_designar(uuid, uuid) to authenticated;

create or replace function public.dream_team_asistencia_quitar_designado(p_equipo uuid, p_usuario uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path to ''
as $$
begin
  if not public.dream_team_asistencia_puede_designar(p_equipo) then
    raise exception 'sin_autoridad' using errcode = '42501',
      hint = 'Solo la dirección o la coordinación del área designa quién pasa asistencia.';
  end if;

  delete from public.dream_team_asistencia_designados d
   where d.equipo_id = p_equipo and d.usuario_id = p_usuario;

  return found;
end;
$$;

comment on function public.dream_team_asistencia_quitar_designado(uuid, uuid) is
  'Removes a designated attendance taker of the área; true when removed. Área director or coordinator. '
  'Errors: sin_autoridad.';

revoke all on function public.dream_team_asistencia_quitar_designado(uuid, uuid) from public, anon;
grant execute on function public.dream_team_asistencia_quitar_designado(uuid, uuid) to authenticated;

create or replace function public.dream_team_asistencia_designados(p_equipo uuid)
returns table (usuario_id uuid, nombre text, apellido text, designado_por uuid, created_at timestamptz)
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if not public.dream_team_asistencia_puede_designar(p_equipo) then
    raise exception 'sin_autoridad' using errcode = '42501',
      hint = 'Solo la dirección o la coordinación del área ve quién pasa asistencia.';
  end if;

  return query
    select d.usuario_id, u.nombre::text, u.apellido::text, d.designado_por, d.created_at
      from public.dream_team_asistencia_designados d
      join public.usuarios u on u.id = d.usuario_id
     where d.equipo_id = p_equipo
     order by u.nombre, u.apellido, d.usuario_id;
end;
$$;

comment on function public.dream_team_asistencia_designados(uuid) is
  'The people designated to take attendance on the área itself, by name. Área director or coordinator. '
  'Errors: sin_autoridad.';

revoke all on function public.dream_team_asistencia_designados(uuid) from public, anon;
grant execute on function public.dream_team_asistencia_designados(uuid) to authenticated;

-- ── 3. who may take attendance (for T2) ──────────────────────────────

create or replace function public.dream_team_puede_pasar_asistencia(p_equipo uuid, p_usuario uuid default null)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  with recursive
  persona as (
    select coalesce(p_usuario,
                    (select u.id from public.usuarios u where u.auth_id = auth.uid() limit 1)) as id
  ),
  ancestros as (
    select e.id, e.parent_equipo_id, 1 as profundidad
      from public.dream_team_equipos e
     where e.id = p_equipo
    union all
    select p.id, p.parent_equipo_id, a.profundidad + 1
      from public.dream_team_equipos p
      join ancestros a on p.id = a.parent_equipo_id
     where a.profundidad < 16
  )
  select exists (select 1 from ancestros)
     and (exists (select 1
                    from public.dream_team_capability_grants g
                    join persona pe on pe.id = g.persona_id
                   where g.revoked_at is null
                     and g.capability_key in ('dream_team.direct', 'dream_team.director.coordinate',
                                              'dream_team.coordinate', 'dream_team.org.manage')
                     and (g.scope_id is null or g.scope_id in (select a.id::text from ancestros a)))
          or exists (select 1
                       from public.dream_team_asistencia_designados d
                       join persona pe on pe.id = d.usuario_id
                      where d.equipo_id in (select a.id from ancestros a)))
$$;

comment on function public.dream_team_puede_pasar_asistencia(uuid, uuid) is
  'Whether the person (NULL = the caller) may take attendance in the área: director or coordinator of it '
  'or an ancestor (dream_team.direct, .director.coordinate, .coordinate, .org.manage; NULL scope = '
  'everywhere), or designated on it or an ancestor. Internal.';

revoke all on function public.dream_team_puede_pasar_asistencia(uuid, uuid) from public, anon, authenticated;
