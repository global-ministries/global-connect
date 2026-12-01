-- Expected frequency of the 1:1 and the pastor's direct line (feature
-- "uno-a-uno", task T13b, phase 1).
--
-- What:
--   uno_a_uno_config                  new table, one row: dias_esperados (7 to
--                                     365) for everybody; no row = 30
--   uno_a_uno_config_direccion        new table: dias_esperados per dirección
--                                     (root equipo of Dream Team), replacing
--                                     the general value there
--   uno_a_uno_linea_pastor            new table: the admin's adjustments to a
--                                     pastor's direct line (incluido true =
--                                     added, false = removed)
--   uno_a_uno.por_linea_pastor        new column: the 1:1 was born only
--                                     through the pastor line (S13.24)
--   uno_a_uno_crear                   sets por_linea_pastor when it creates
--                                     the 1:1; nothing changes it afterwards
--   uno_a_uno_dias_esperados_en(...)  internal: the expected days of a set of
--                                     direcciones (the smallest; a dirección
--                                     without its own value uses the general)
--   uno_a_uno_dias_esperados_de(...)  internal: the expected days of a person,
--                                     from the direcciones they lead in
--                                     (uno_a_uno_ubicaciones)
--   mis_dias_esperados()              the same for the caller
--   uno_a_uno_config_leer()           the general value and every active
--                                     dirección with its own value or null
--   uno_a_uno_config_guardar(...)     admin only: saves the general value and
--                                     replaces the values of the active
--                                     direcciones
--   uno_a_uno_lineas_pastor(...)      internal: every pastor's direct line
--                                     (or one pastor's with p_pastor),
--                                     default rule plus the admin's
--                                     adjustments, removed people included
--   uno_a_uno_dirigidos_de            adds the source 'Pastor', paid only by
--                                     holders of the pastor role
--   uno_a_uno_relaciones              adds the same source
--   uno_a_uno_pastores()              admin only: who holds the pastor role
--   uno_a_uno_linea_pastor_leer(...)  admin only: one pastor's line with its
--                                     origin, removed people included
--   uno_a_uno_linea_pastor_ajustar()  admin only: adds or removes one person,
--                                     null returns them to the default rule
--   uno_a_uno_supervisados_de         the chain does not follow 'Pastor' rows
--   uno_a_uno_acceso                  supervisa does not count 'Pastor' rows
--   uno_a_uno_supervision             leaves out, for a caller who is not
--                                     admin nor pastor, a 1:1 with
--                                     por_linea_pastor
--   uno_a_uno_supervision_lideres     adds dias_esperados and atrasado at the
--                                     end; 'Pastor' rows only for admin and
--                                     pastor; rango 0 / rol 'Pastor' for a
--                                     row that leads through the pastor line;
--                                     its counts leave out the same 1:1s as
--                                     uno_a_uno_supervision
--
-- Why: odd/tasks/uno-a-uno.md, T13 (S13.16, S13.17, S13.20, S13.24). The admin
-- sets how often a 1:1 is expected, for everybody and per dirección; "Sin 1 a 1 en N
-- días" uses it. The pastor leads, by default, the directors (nivel director,
-- active servicio) of each active root equipo of Dream Team and the directores
-- generales of Grupos de Vida (director_general_segmentos, the rule T3 uses),
-- and the admin adjusts that line per pastor.
--
-- Campus: the pastor role (usuario_roles) carries no campus of its own. The
-- campus scope the pastor already has elsewhere is "the people who share one of
-- my usuario_campus rows" (20261031100000_campus_pastor_global.sql), so the
-- default line keeps only people who share a campus with the pastor. People the
-- admin adds are not filtered (the admin is global).
--
-- Who leads whom: nothing changes for anybody but the holders of the pastor
-- role, who now lead their line with the context 'Pastor', so they can schedule
-- a 1:1 with them (uno_a_uno_crear checks uno_a_uno_dirigidos_de). Never
-- oneself nor one's own spouse; the couple rule of T10 is the same.
--
-- Who supervises whom does not change (decision B, 2026-12-01): the pastor
-- line gives the pastor people to schedule with, never a wider chain to
-- whoever leads the pastor. The supervision chain (uno_a_uno_supervisados_de),
-- supervisa in uno_a_uno_acceso and what a non-admin, non-pastor caller reads
-- in uno_a_uno_supervision_lideres ignore the 'Pastor' rows. uno_a_uno_supervision
-- walks the chain only through uno_a_uno_supervisados_de, so it follows. The
-- pastor's own 1:1s stay visible to whoever has the pastor in their chain, as
-- before, except the ones born only through the pastor line (S13.24): when
-- uno_a_uno_crear stores a 1:1 whose every context between its two sides is
-- 'Pastor', it sets por_linea_pastor, and nothing changes it afterwards, even
-- when the line or the roles change later. Those 1:1s are left out of
-- uno_a_uno_supervision and of the counts of uno_a_uno_supervision_lideres for
-- a caller who is not admin nor pastor; their participants read them as any
-- other (mis_uno_a_uno, mis_acuerdos). Admin and pastor already saw every 1:1;
-- for them a pastor with a line is a leader row with rango 0 and rol 'Pastor',
-- before the directores generales.
--
-- Data safety: three new tables, empty. One new column of uno_a_uno, false for
-- every 1:1 that already exists. uno_a_uno_crear, uno_a_uno_dirigidos_de and
-- uno_a_uno_relaciones keep their signature, columns and privileges.
-- uno_a_uno_config_guardar never deletes the value of a dirección that is not
-- active (it cannot be listed nor sent).
-- uno_a_uno_supervision_lideres keeps its argument and every column in order;
-- the two new columns come last (DROP + CREATE in this transaction, no
-- overload left).
--
-- Rollback (in this order, then re-run uno_a_uno_dirigidos_de from
-- 20261102120000_uno_a_uno_dirigidos_tlr.sql, uno_a_uno_relaciones from
-- 20261024160000_uno_a_uno_regla_pareja.sql, uno_a_uno_supervisados_de and
-- uno_a_uno_acceso from 20261024120000_uno_a_uno_supervision.sql and
-- uno_a_uno_crear, uno_a_uno_supervision and uno_a_uno_supervision_lideres
-- from 20261201100000_uno_a_uno_acuerdos.sql, with their grants; after
-- those, the column por_linea_pastor of public.uno_a_uno can be dropped):
--   DROP FUNCTION IF EXISTS public.uno_a_uno_supervision_lideres(integer);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_linea_pastor_ajustar(uuid, uuid, boolean);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_linea_pastor_leer(uuid);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_pastores();
--   DROP FUNCTION IF EXISTS public.uno_a_uno_config_guardar(integer, jsonb);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_config_leer();
--   DROP FUNCTION IF EXISTS public.mis_dias_esperados();
--   DROP FUNCTION IF EXISTS public.uno_a_uno_dias_esperados_de(uuid);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_dias_esperados_en(text[]);
--   (re-run uno_a_uno_dirigidos_de and uno_a_uno_relaciones as said above)
--   DROP FUNCTION IF EXISTS public.uno_a_uno_lineas_pastor(uuid);
--   DROP TABLE IF EXISTS public.uno_a_uno_linea_pastor;
--   DROP TABLE IF EXISTS public.uno_a_uno_config_direccion;
--   DROP TABLE IF EXISTS public.uno_a_uno_config;

-- ─── Tables ─────────────────────────────────────────────────────────

create table public.uno_a_uno_config (
  -- Always true: the table holds one row at most.
  id boolean primary key default true
    constraint uno_a_uno_config_una_fila check (id),
  dias_esperados integer not null default 30
    constraint uno_a_uno_config_dias_check check (dias_esperados between 7 and 365)
);

comment on table public.uno_a_uno_config is
  'How often a 1:1 is expected, for everybody (one row; no row = 30 days). Read and written only through the uno_a_uno_config_* functions.';

create table public.uno_a_uno_config_direccion (
  -- A dirección is a root equipo of Dream Team.
  direccion_id uuid primary key references public.dream_team_equipos(id) on delete cascade,
  dias_esperados integer not null
    constraint uno_a_uno_config_direccion_dias_check check (dias_esperados between 7 and 365)
);

comment on table public.uno_a_uno_config_direccion is
  'How often a 1:1 is expected in one dirección, replacing the general value there. Read and written only through the uno_a_uno_config_* functions.';

create table public.uno_a_uno_linea_pastor (
  pastor_id uuid not null references public.usuarios(id) on delete cascade,
  persona_id uuid not null references public.usuarios(id) on delete cascade,
  -- true = the admin added this person, false = the admin removed them from
  -- the default line.
  incluido boolean not null,
  primary key (pastor_id, persona_id),
  constraint uno_a_uno_linea_pastor_no_mismo check (persona_id <> pastor_id)
);

comment on table public.uno_a_uno_linea_pastor is
  'The admin''s adjustments to a pastor''s direct line over the default rule. Read and written only through the uno_a_uno_linea_pastor_* functions.';

-- S13.24: set once by uno_a_uno_crear, never changed afterwards.
alter table public.uno_a_uno
  add column por_linea_pastor boolean not null default false;

comment on column public.uno_a_uno.por_linea_pastor is
  'True when the 1:1 was born only through the pastor line: every context between its leader side and its dirigido side was ''Pastor'' when it was created. Set by uno_a_uno_crear; nothing changes it afterwards.';

alter table public.uno_a_uno_config enable row level security;
alter table public.uno_a_uno_config_direccion enable row level security;
alter table public.uno_a_uno_linea_pastor enable row level security;

revoke all on table public.uno_a_uno_config from public, anon, authenticated;
revoke all on table public.uno_a_uno_config_direccion from public, anon, authenticated;
revoke all on table public.uno_a_uno_linea_pastor from public, anon, authenticated;
grant select, insert, update, delete on table public.uno_a_uno_config to service_role;
grant select, insert, update, delete on table public.uno_a_uno_config_direccion to service_role;
grant select, insert, update, delete on table public.uno_a_uno_linea_pastor to service_role;

-- ─── Expected days ──────────────────────────────────────────────────
-- The one place that turns direcciones into days: each dirección counts with
-- its own value or, without one, the general value; the smallest wins; no
-- dirección = the general value.

create or replace function public.uno_a_uno_dias_esperados_en(p_direcciones text[])
returns integer
language sql
stable security definer
set search_path to 'public'
as $$
  with general as (
    select coalesce((select c.dias_esperados from public.uno_a_uno_config c), 30) as dias
  )
  select coalesce(min(coalesce(cd.dias_esperados, g.dias)), g.dias)
  from general g
  left join unnest(coalesce(p_direcciones, '{}'::text[])) as d(id) on true
  left join public.uno_a_uno_config_direccion cd on cd.direccion_id::text = d.id
  group by g.dias;
$$;

comment on function public.uno_a_uno_dias_esperados_en(text[]) is
  'Expected days of a 1:1 for a set of direcciones (ids as text): the smallest, a dirección without its own value counting as the general value. Internal.';

revoke all on function public.uno_a_uno_dias_esperados_en(text[]) from public, anon, authenticated;
grant execute on function public.uno_a_uno_dias_esperados_en(text[]) to service_role;

create or replace function public.uno_a_uno_dias_esperados_de(p_usuario uuid)
returns integer
language sql
stable security definer
set search_path to 'public'
as $$
  select public.uno_a_uno_dias_esperados_en(
           array(select distinct ub.direccion_id
                   from public.uno_a_uno_ubicaciones() ub
                  where ub.lider_id = p_usuario));
$$;

comment on function public.uno_a_uno_dias_esperados_de(uuid) is
  'Expected days of a 1:1 for one person, from the direcciones where they lead (uno_a_uno_ubicaciones). Internal.';

revoke all on function public.uno_a_uno_dias_esperados_de(uuid) from public, anon, authenticated;
grant execute on function public.uno_a_uno_dias_esperados_de(uuid) to service_role;

create or replace function public.mis_dias_esperados()
returns integer
language sql
stable security definer
set search_path to 'public'
as $$
  select case when public.get_my_internal_id() is not null
              then public.uno_a_uno_dias_esperados_de(public.get_my_internal_id())
         end;
$$;

comment on function public.mis_dias_esperados() is
  'Expected days of a 1:1 for the caller; null without a session.';

revoke all on function public.mis_dias_esperados() from public, anon;
grant execute on function public.mis_dias_esperados() to authenticated, service_role;

-- ─── Configuration read and save ────────────────────────────────────

create or replace function public.uno_a_uno_config_leer()
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $$
  select case when public.get_my_internal_id() is not null then
    jsonb_build_object(
      'dias', public.uno_a_uno_dias_esperados_en('{}'::text[]),
      'direcciones', coalesce((
        select jsonb_agg(jsonb_build_object('direccion_id', e.id, 'direccion', e.label, 'dias', cd.dias_esperados)
                         order by e.label, e.id)
        from public.dream_team_equipos e
        left join public.uno_a_uno_config_direccion cd on cd.direccion_id = e.id
        where e.parent_equipo_id is null
          and e.activo), '[]'::jsonb))
  end;
$$;

comment on function public.uno_a_uno_config_leer() is
  'The expected days for everybody and every active dirección with its own value (null = uses the general one); null without a session.';

revoke all on function public.uno_a_uno_config_leer() from public, anon;
grant execute on function public.uno_a_uno_config_leer() to authenticated, service_role;

-- p_direcciones = [{"direccion_id": uuid, "dias": 7..365 | null}] replaces
-- the values of the active direcciones: an active dirección with dias null or
-- absent from the list goes back to the general value. The value of a
-- dirección that is not active is kept (the admin can neither list nor send
-- it). Everything is checked before anything is written.
create or replace function public.uno_a_uno_config_guardar(p_dias integer, p_direcciones jsonb default '[]'::jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := public.get_my_internal_id();
  v_item jsonb;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_dias integer[] := '{}';
  v_valor integer;
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;
  if not exists (select 1
                   from public.usuario_roles ur
                   join public.roles_sistema rs on rs.id = ur.rol_id
                  where ur.usuario_id = v_caller
                    and rs.nombre_interno = 'admin') then
    raise exception 'Solo un administrador puede cambiar esta configuración.' using errcode = '42501';
  end if;
  if p_dias is null or p_dias < 7 or p_dias > 365 then
    raise exception 'Los días esperados deben estar entre 7 y 365.' using errcode = '22023';
  end if;
  if p_direcciones is null or jsonb_typeof(p_direcciones) <> 'array' then
    raise exception 'Las direcciones deben ser una lista.' using errcode = '22023';
  end if;

  for v_item in select e.value from jsonb_array_elements(p_direcciones) e loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'direccion_id') is distinct from 'string' then
      raise exception 'Esa dirección no existe.' using errcode = '22023';
    end if;
    begin
      v_id := (v_item ->> 'direccion_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'Esa dirección no existe.' using errcode = '22023';
    end;
    if not exists (select 1 from public.dream_team_equipos e
                    where e.id = v_id and e.parent_equipo_id is null and e.activo) then
      raise exception 'Esa dirección no existe.' using errcode = '22023';
    end if;
    if v_id = any (v_ids) then
      raise exception 'Cada dirección puede aparecer una sola vez.' using errcode = '22023';
    end if;

    if coalesce(jsonb_typeof(v_item -> 'dias'), 'null') = 'null' then
      v_valor := null;
    elsif jsonb_typeof(v_item -> 'dias') <> 'number' or (v_item ->> 'dias') !~ '^\d{1,3}$' then
      raise exception 'Los días esperados deben estar entre 7 y 365.' using errcode = '22023';
    else
      v_valor := (v_item ->> 'dias')::integer;
      if v_valor < 7 or v_valor > 365 then
        raise exception 'Los días esperados deben estar entre 7 y 365.' using errcode = '22023';
      end if;
    end if;

    v_ids := v_ids || v_id;
    v_dias := v_dias || v_valor;
  end loop;

  insert into public.uno_a_uno_config (id, dias_esperados) -- noqa: insert-into
  values (true, p_dias)
  on conflict (id) do update set dias_esperados = excluded.dias_esperados;

  delete from public.uno_a_uno_config_direccion cd
   using public.dream_team_equipos e
   where e.id = cd.direccion_id
     and e.parent_equipo_id is null
     and e.activo;

  insert into public.uno_a_uno_config_direccion (direccion_id, dias_esperados)
  select x.id, x.dias
  from unnest(v_ids, v_dias) as x(id, dias)
  where x.dias is not null;
end;
$$;

comment on function public.uno_a_uno_config_guardar(integer, jsonb) is
  'Admin only: saves the expected days for everybody (7-365) and replaces the values of the active direcciones.';

revoke all on function public.uno_a_uno_config_guardar(integer, jsonb) from public, anon;
grant execute on function public.uno_a_uno_config_guardar(integer, jsonb) to authenticated, service_role;

-- ─── The pastor's direct line ───────────────────────────────────────
-- One row per pastor and person: the default rule (origen 'defecto', with
-- what makes them part of it) merged with the admin's adjustments (origen
-- 'agregado' for people outside the default rule). incluido false = removed by
-- the admin. Only holders of the pastor role have a line; never the pastor nor
-- their spouse. p_pastor null = every pastor (uno_a_uno_relaciones, one pass);
-- p_pastor = one person = only that pastor's line, so uno_a_uno_dirigidos_de
-- does not compute every pastor's line on each call.

create or replace function public.uno_a_uno_lineas_pastor(p_pastor uuid default null)
returns table (pastor_id uuid, persona_id uuid, contexto text, origen text, incluido boolean)
language sql
stable security definer
set search_path to 'public'
as $$
  with pastores as (
    select distinct ur.usuario_id as id
    from public.usuario_roles ur
    join public.roles_sistema rs on rs.id = ur.rol_id
    where rs.nombre_interno = 'pastor'
      and (p_pastor is null or ur.usuario_id = p_pastor)
  ),
  fuentes as (
    -- The directors of each dirección of Dream Team (active root equipo).
    select sv.persona_id, 'Director: ' || e.label as contexto
    from public.dream_team_servicios sv
    join public.dream_team_equipos e on e.id = sv.equipo_id
    join public.dream_team_roles r on r.id = sv.rol_id
    where sv.estado = 'activo'
      and e.activo
      and e.parent_equipo_id is null
      and r.nivel = 'director'
    union all
    -- The directores generales of Grupos de Vida.
    select dgs.usuario_id, 'Director general: ' || s.nombre
    from public.director_general_segmentos dgs
    join public.segmentos s on s.id = dgs.segmento_id
  ),
  defecto as (
    -- Only people who share a campus with the pastor.
    select p.id as pastor_id, f.persona_id, string_agg(distinct f.contexto, ', ' order by f.contexto) as contexto
    from pastores p
    join fuentes f
      on exists (select 1
                   from public.usuario_campus mi
                   join public.usuario_campus su on su.campus_id = mi.campus_id
                  where mi.usuario_id = p.id
                    and su.usuario_id = f.persona_id)
    group by p.id, f.persona_id
  ),
  ajustes as (
    select l.pastor_id, l.persona_id, l.incluido
    from public.uno_a_uno_linea_pastor l
    where l.pastor_id in (select p.id from pastores p)
  ),
  todas as (
    select coalesce(d.pastor_id, a.pastor_id) as pastor_id,
           coalesce(d.persona_id, a.persona_id) as persona_id,
           d.contexto,
           case when d.persona_id is null then 'agregado' else 'defecto' end as origen,
           coalesce(a.incluido, true) as incluido
    from defecto d
    full join ajustes a on a.pastor_id = d.pastor_id and a.persona_id = d.persona_id
    where d.persona_id is not null or a.incluido
  )
  select t.pastor_id, t.persona_id, t.contexto, t.origen, t.incluido
  from todas t
  -- Never the pastor nor their spouse.
  where t.persona_id <> t.pastor_id
    and t.persona_id is distinct from public.talleres_conyuge_unico(t.pastor_id);
$$;

comment on function public.uno_a_uno_lineas_pastor(uuid) is
  'Every pastor''s direct line (only p_pastor''s when given): the default rule (directors of each dirección of Dream Team and directores generales of Grupos de Vida who share a campus with the pastor) and the admin''s adjustments, removed people included. Internal.';

revoke all on function public.uno_a_uno_lineas_pastor(uuid) from public, anon, authenticated;
grant execute on function public.uno_a_uno_lineas_pastor(uuid) to service_role;

-- ─── dirigidos_de with the pastor's line ────────────────────────────
-- Latest body (20261102120000_uno_a_uno_dirigidos_tlr.sql) with two more CTEs,
-- es_pastor and pastor, and the pastor branch in todos. Everything else is the
-- same.

create or replace function public.uno_a_uno_dirigidos_de(p_usuario uuid)
returns table (usuario_id uuid, contextos text[])
language sql
stable security definer
set search_path to 'public'
as $$
  -- Everyone leads by their own role only (T10): a spouse leads nobody for
  -- being married to a leader. A Matrimonios couple still leads together
  -- because both are loaded as Líder.
  with unidad as (
    select p_usuario as id
    where p_usuario is not null
  ),
  grupos_vigentes as (
    select g.id, g.nombre
    from public.grupos g
    join public.temporadas t on t.id = g.temporada_id
    where g.activo
      and not g.eliminado
      and g.estado_aprobacion = 'aprobado'
      and t.activa
  ),
  miembros_vigentes as (
    select gm.grupo_id, gm.usuario_id, gm.rol
    from public.grupo_miembros gm
    where gm.fecha_salida is null
      and coalesce(gm.estado, 'activo') = 'activo'
  ),
  gdv as (
    select m.usuario_id, 'GDV: ' || g.nombre as contexto
    from miembros_vigentes l
    join unidad u on u.id = l.usuario_id
    join grupos_vigentes g on g.id = l.grupo_id
    join miembros_vigentes m on m.grupo_id = l.grupo_id
    where l.rol = 'Líder'
      and m.rol in ('Colíder', 'Miembro')
  ),
  director_etapa as (
    select m.usuario_id, 'Director de etapa: ' || s.nombre as contexto
    from public.segmento_lideres sl
    join unidad u on u.id = sl.usuario_id
    join public.segmentos s on s.id = sl.segmento_id
    join public.director_etapa_grupos deg on deg.director_etapa_id = sl.id
    join grupos_vigentes g on g.id = deg.grupo_id
    join miembros_vigentes m on m.grupo_id = g.id
    where sl.tipo_lider = 'director_etapa'
      and m.rol = 'Líder'
  ),
  director_general as (
    select sl.usuario_id, 'Director general: ' || s.nombre as contexto
    from public.director_general_segmentos dgs
    join unidad u on u.id = dgs.usuario_id
    join public.segmentos s on s.id = dgs.segmento_id
    join public.segmento_lideres sl
      on sl.segmento_id = dgs.segmento_id
     and sl.tipo_lider = 'director_etapa'
    where dgs.alcance = 'segmento'
       or (dgs.alcance = 'directores'
           and exists (select 1
                       from public.dg_directores_etapa dde
                       where dde.dg_usuario_id = dgs.usuario_id
                         and dde.segmento_lider_id = sl.id))
  ),
  -- Active servicios in active equipos with the rank of their nivel.
  dt_niveles as (
    select sv.persona_id, sv.equipo_id, e.parent_equipo_id, e.label as equipo_label,
           case r.nivel
             when 'director' then 4
             when 'coordinador' then 3
             when 'lider' then 2
             else 1
           end as rango
    from public.dream_team_servicios sv
    join public.dream_team_equipos e on e.id = sv.equipo_id
    join public.dream_team_roles r on r.id = sv.rol_id
    where sv.estado = 'activo'
      and e.activo
  ),
  dt_servicios as (
    select n.*, max(n.rango) over (partition by n.equipo_id) as rango_max
    from dt_niveles n
  ),
  -- The head of an equipo: its servicios with the highest rank.
  dt_cabezas as (
    select s.persona_id, s.equipo_id, s.parent_equipo_id, s.equipo_label, s.rango
    from dt_servicios s
    where s.rango = s.rango_max
  ),
  dt_mismo_equipo as (
    select o.persona_id as usuario_id, 'Dream Team: ' || l.equipo_label as contexto
    from dt_servicios l
    join unidad u on u.id = l.persona_id
    join dt_servicios o on o.equipo_id = l.equipo_id and o.rango < l.rango
    where l.rango >= 2
  ),
  dt_sub_equipos as (
    select hc.persona_id as usuario_id, 'Dream Team: ' || hc.equipo_label as contexto
    from dt_cabezas hp
    join unidad u on u.id = hp.persona_id
    join dt_cabezas hc on hc.parent_equipo_id = hp.equipo_id
    where hp.rango >= 2
  ),
  -- The Living Room (C6c, L43): the current leader of an active group sees its
  -- miembros (not its visitors). Transit / Inside Out stay out (minors).
  estudiantes_tlr as (
    select mb.persona_id as usuario_id, 'Estudiantes: ' || g.nombre as contexto
    from public.estudiantes_grupo_lideres gl
    join public.dream_team_servicios sv on sv.id = gl.servicio_id and sv.estado = 'activo'
    join unidad u on u.id = sv.persona_id
    join public.estudiantes_grupos g on g.id = gl.grupo_id and g.activo and g.subarea_id = sv.equipo_id
    join public.dream_team_equipos a on a.id = g.ambito_id and a.experiencia = 'the_living_room'
    join public.estudiantes_grupo_miembros mb on mb.grupo_id = g.id and mb.activo and mb.estado = 'miembro'
    where gl.hasta is null
  ),
  -- The pastor's direct line (T13b, S13.20): default rule and admin
  -- adjustments. uno_a_uno_lineas_pastor cannot be inlined, so it runs (and is
  -- planned) in full on every call that reaches it: es_pastor has no row for
  -- anybody without the pastor role, so for them the lateral call never runs,
  -- and for a pastor it computes his own line only.
  es_pastor as (
    select u.id
    from unidad u
    where exists (select 1
                    from public.usuario_roles ur
                    join public.roles_sistema rs on rs.id = ur.rol_id
                   where ur.usuario_id = u.id
                     and rs.nombre_interno = 'pastor')
  ),
  pastor as (
    select l.persona_id as usuario_id, 'Pastor' as contexto
    from es_pastor ep
    cross join lateral public.uno_a_uno_lineas_pastor(ep.id) l
    where l.incluido
  ),
  todos as (
    select usuario_id, contexto from gdv
    union all
    select usuario_id, contexto from director_etapa
    union all
    select usuario_id, contexto from director_general
    union all
    select usuario_id, contexto from dt_mismo_equipo
    union all
    select usuario_id, contexto from dt_sub_equipos
    union all
    select usuario_id, contexto from estudiantes_tlr
    union all
    select usuario_id, contexto from pastor
  )
  select t.usuario_id, array_agg(distinct t.contexto order by t.contexto)
  from todos t
  -- Never oneself nor one's own spouse.
  where t.usuario_id <> p_usuario
    and t.usuario_id is distinct from public.talleres_conyuge_unico(p_usuario)
  group by t.usuario_id;
$$;

comment on function public.uno_a_uno_dirigidos_de(uuid) is
  'Who a usuario leads by their own role, one row per person with every context. Internal: the 1:1 functions call it.';

revoke all on function public.uno_a_uno_dirigidos_de(uuid) from public, anon, authenticated;
grant execute on function public.uno_a_uno_dirigidos_de(uuid) to service_role;

-- ─── relaciones with the pastor's line ──────────────────────────────
-- Latest body (20261024160000_uno_a_uno_regla_pareja.sql) with one more CTE,
-- pastor, and its branch in individuales. Everything else is the same.

create or replace function public.uno_a_uno_relaciones()
returns table (lider_id uuid, dirigido_id uuid, contexto text)
language sql
stable security definer
set search_path to 'public'
as $$
  with conyuges as (
    select x.persona, case when count(distinct x.otro) = 1 then (array_agg(x.otro))[1] end as conyuge
    from (select r.usuario1_id as persona, r.usuario2_id as otro
            from public.relaciones_usuarios r
           where r.tipo_relacion = 'conyuge'
          union all
          select r.usuario2_id, r.usuario1_id
            from public.relaciones_usuarios r
           where r.tipo_relacion = 'conyuge') x
    group by x.persona
  ),
  grupos_vigentes as (
    select g.id, g.nombre
    from public.grupos g
    join public.temporadas t on t.id = g.temporada_id
    where g.activo
      and not g.eliminado
      and g.estado_aprobacion = 'aprobado'
      and t.activa
  ),
  miembros_vigentes as (
    select gm.grupo_id, gm.usuario_id, gm.rol
    from public.grupo_miembros gm
    where gm.fecha_salida is null
      and coalesce(gm.estado, 'activo') = 'activo'
  ),
  gdv as (
    select l.usuario_id as lider_id, m.usuario_id as dirigido_id, 'GDV: ' || g.nombre as contexto
    from miembros_vigentes l
    join grupos_vigentes g on g.id = l.grupo_id
    join miembros_vigentes m on m.grupo_id = l.grupo_id
    where l.rol = 'Líder'
      and m.rol in ('Colíder', 'Miembro')
  ),
  director_etapa as (
    select sl.usuario_id, m.usuario_id, 'Director de etapa: ' || s.nombre
    from public.segmento_lideres sl
    join public.segmentos s on s.id = sl.segmento_id
    join public.director_etapa_grupos deg on deg.director_etapa_id = sl.id
    join grupos_vigentes g on g.id = deg.grupo_id
    join miembros_vigentes m on m.grupo_id = g.id
    where sl.tipo_lider = 'director_etapa'
      and m.rol = 'Líder'
  ),
  director_general as (
    select dgs.usuario_id, sl.usuario_id, 'Director general: ' || s.nombre
    from public.director_general_segmentos dgs
    join public.segmentos s on s.id = dgs.segmento_id
    join public.segmento_lideres sl
      on sl.segmento_id = dgs.segmento_id
     and sl.tipo_lider = 'director_etapa'
    where dgs.alcance = 'segmento'
       or (dgs.alcance = 'directores'
           and exists (select 1
                       from public.dg_directores_etapa dde
                       where dde.dg_usuario_id = dgs.usuario_id
                         and dde.segmento_lider_id = sl.id))
  ),
  dt_niveles as (
    select sv.persona_id, sv.equipo_id, e.parent_equipo_id, e.label as equipo_label,
           case r.nivel
             when 'director' then 4
             when 'coordinador' then 3
             when 'lider' then 2
             else 1
           end as rango
    from public.dream_team_servicios sv
    join public.dream_team_equipos e on e.id = sv.equipo_id
    join public.dream_team_roles r on r.id = sv.rol_id
    where sv.estado = 'activo'
      and e.activo
  ),
  dt_servicios as (
    select n.*, max(n.rango) over (partition by n.equipo_id) as rango_max
    from dt_niveles n
  ),
  dt_cabezas as (
    select s.persona_id, s.equipo_id, s.parent_equipo_id, s.equipo_label, s.rango
    from dt_servicios s
    where s.rango = s.rango_max
  ),
  dt_mismo_equipo as (
    select l.persona_id, o.persona_id, 'Dream Team: ' || l.equipo_label
    from dt_servicios l
    join dt_servicios o on o.equipo_id = l.equipo_id and o.rango < l.rango
    where l.rango >= 2
  ),
  dt_sub_equipos as (
    select hp.persona_id, hc.persona_id, 'Dream Team: ' || hc.equipo_label
    from dt_cabezas hp
    join dt_cabezas hc on hc.parent_equipo_id = hp.equipo_id
    where hp.rango >= 2
  ),
  -- The pastor's direct line (T13b, S13.20), as in uno_a_uno_dirigidos_de.
  pastor as (
    select l.pastor_id, l.persona_id, 'Pastor'
    from public.uno_a_uno_lineas_pastor() l
    where l.incluido
  ),
  individuales as (
    select * from gdv
    union all
    select * from director_etapa
    union all
    select * from director_general
    union all
    select * from dt_mismo_equipo
    union all
    select * from dt_sub_equipos
    union all
    select * from pastor
  ),
  -- Everyone leads by their own role only (T10), as in uno_a_uno_dirigidos_de.
  por_unidad as (
    select distinct i.lider_id, i.dirigido_id, i.contexto from individuales i
  )
  select p.lider_id, p.dirigido_id, p.contexto
  from por_unidad p
  left join conyuges c on c.persona = p.lider_id
  where p.dirigido_id <> p.lider_id
    and p.dirigido_id is distinct from c.conyuge;
$$;

comment on function public.uno_a_uno_relaciones() is
  'The rule of uno_a_uno_dirigidos_de for every usuario in one pass. Internal: the supervision functions call it.';

revoke all on function public.uno_a_uno_relaciones() from public, anon, authenticated;
grant execute on function public.uno_a_uno_relaciones() to service_role;

-- ─── The chain does not follow the pastor's line ────────────────────
-- Latest body (20261024120000_uno_a_uno_supervision.sql) with one filter: the
-- 'Pastor' rows are not links of the chain. Whoever leads a pastor keeps the
-- pastor (and what the pastor leads by other roles) in their chain, never the
-- pastor's line.

create or replace function public.uno_a_uno_supervisados_de(p_usuario uuid)
returns table (usuario_id uuid)
language sql
stable security definer
set search_path to 'public'
as $$
  with recursive rel as materialized (
    select r.lider_id, r.dirigido_id from public.uno_a_uno_relaciones() r
    where r.contexto <> 'Pastor'
  ),
  unidad as (
    select x.id
    from (values (p_usuario), (public.talleres_conyuge_unico(p_usuario))) as x(id)
    where x.id is not null
  ),
  cadena (usuario_id) as (
    select r.dirigido_id from rel r where r.lider_id = p_usuario
    union
    select r.dirigido_id from cadena c join rel r on r.lider_id = c.usuario_id
  )
  select c.usuario_id from cadena c where c.usuario_id not in (select id from unidad);
$$;

comment on function public.uno_a_uno_supervisados_de(uuid) is
  'Everyone below a usuario (with their spouse) in who-leads-whom, at any depth, not through a pastor''s line. Internal.';

revoke all on function public.uno_a_uno_supervisados_de(uuid) from public, anon, authenticated;
grant execute on function public.uno_a_uno_supervisados_de(uuid) to service_role;

-- Latest body (20261024120000_uno_a_uno_supervision.sql) with one filter:
-- supervisa does not count someone who leads only through a pastor's line.

create or replace function public.uno_a_uno_acceso()
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $$
  with yo as (select public.get_my_internal_id() as id)
  select jsonb_build_object(
    'lidera', exists (select 1 from yo cross join lateral public.uno_a_uno_dirigidos_de(yo.id) d
                       where yo.id is not null),
    'supervisa', (select yo.id is not null from yo)
                 and (public.es_admin_o_pastor(auth.uid())
                      -- One pass of the rule beats one call per dirigido (22 ms
                      -- against 66 ms for 34 dirigidos on staging); the (auth)
                      -- layout calls this on every page.
                      or exists (select 1
                                 from yo
                                 cross join lateral public.uno_a_uno_dirigidos_de(yo.id) d
                                 join (select distinct r.lider_id from public.uno_a_uno_relaciones() r
                                        where r.contexto <> 'Pastor') l
                                   on l.lider_id = d.usuario_id
                                 where yo.id is not null)),
    'participa', exists (select 1 from public.uno_a_uno_personas p join yo on p.usuario_id = yo.id)
  );
$$;

comment on function public.uno_a_uno_acceso() is
  'Whether the caller leads someone, supervises a chain with 1:1s (or is admin/pastor) and takes part in any 1:1.';

revoke all on function public.uno_a_uno_acceso() from public, anon;
grant execute on function public.uno_a_uno_acceso() to authenticated, service_role;

-- ─── Admin: pastors and their line ──────────────────────────────────

create or replace function public.uno_a_uno_pastores()
returns table (usuario_id uuid, nombre text, apellido text)
language plpgsql
stable security definer
set search_path to 'public'
as $$
#variable_conflict use_column
declare
  v_caller uuid := public.get_my_internal_id();
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;
  if not exists (select 1
                   from public.usuario_roles ur
                   join public.roles_sistema rs on rs.id = ur.rol_id
                  where ur.usuario_id = v_caller
                    and rs.nombre_interno = 'admin') then
    raise exception 'Solo un administrador puede ver esta configuración.' using errcode = '42501';
  end if;

  return query
  select distinct us.id, us.nombre, us.apellido
  from public.usuario_roles ur
  join public.roles_sistema rs on rs.id = ur.rol_id
  join public.usuarios us on us.id = ur.usuario_id
  where rs.nombre_interno = 'pastor'
  order by us.nombre, us.apellido, us.id;
end;
$$;

comment on function public.uno_a_uno_pastores() is
  'Admin only: the people who hold the pastor role.';

revoke all on function public.uno_a_uno_pastores() from public, anon;
grant execute on function public.uno_a_uno_pastores() to authenticated, service_role;

create or replace function public.uno_a_uno_linea_pastor_leer(p_pastor uuid)
returns table (persona_id uuid, nombre text, apellido text, contexto text, origen text, incluido boolean)
language plpgsql
stable security definer
set search_path to 'public'
as $$
#variable_conflict use_column
declare
  v_caller uuid := public.get_my_internal_id();
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;
  if not exists (select 1
                   from public.usuario_roles ur
                   join public.roles_sistema rs on rs.id = ur.rol_id
                  where ur.usuario_id = v_caller
                    and rs.nombre_interno = 'admin') then
    raise exception 'Solo un administrador puede ver esta configuración.' using errcode = '42501';
  end if;
  if p_pastor is null
     or not exists (select 1
                      from public.usuario_roles ur
                      join public.roles_sistema rs on rs.id = ur.rol_id
                     where ur.usuario_id = p_pastor
                       and rs.nombre_interno = 'pastor') then
    raise exception 'Esta persona no tiene el rol de pastor.' using errcode = '22023';
  end if;

  return query
  select l.persona_id, us.nombre, us.apellido, l.contexto, l.origen, l.incluido
  from public.uno_a_uno_lineas_pastor() l
  join public.usuarios us on us.id = l.persona_id
  where l.pastor_id = p_pastor
  order by us.nombre, us.apellido, us.id;
end;
$$;

comment on function public.uno_a_uno_linea_pastor_leer(uuid) is
  'Admin only: one pastor''s direct line, with origen defecto | agregado and the people removed (incluido false).';

revoke all on function public.uno_a_uno_linea_pastor_leer(uuid) from public, anon;
grant execute on function public.uno_a_uno_linea_pastor_leer(uuid) to authenticated, service_role;

-- p_incluido true adds the person, false removes them, null returns them to
-- the default rule. An adjustment equal to the default rule is not kept, so
-- the table only holds real differences.
create or replace function public.uno_a_uno_linea_pastor_ajustar(p_pastor uuid, p_persona uuid, p_incluido boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := public.get_my_internal_id();
  v_defecto boolean;
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;
  if not exists (select 1
                   from public.usuario_roles ur
                   join public.roles_sistema rs on rs.id = ur.rol_id
                  where ur.usuario_id = v_caller
                    and rs.nombre_interno = 'admin') then
    raise exception 'Solo un administrador puede cambiar esta configuración.' using errcode = '42501';
  end if;
  if p_pastor is null
     or not exists (select 1
                      from public.usuario_roles ur
                      join public.roles_sistema rs on rs.id = ur.rol_id
                     where ur.usuario_id = p_pastor
                       and rs.nombre_interno = 'pastor') then
    raise exception 'Esta persona no tiene el rol de pastor.' using errcode = '22023';
  end if;
  if p_persona is null or not exists (select 1 from public.usuarios us where us.id = p_persona) then
    raise exception 'No encontramos a esta persona.' using errcode = 'P0002';
  end if;
  if p_incluido
     and (p_persona = p_pastor or p_persona is not distinct from public.talleres_conyuge_unico(p_pastor)) then
    raise exception 'El pastor y su cónyuge no pueden estar en su propia línea directa.' using errcode = '22023';
  end if;

  select exists (select 1 from public.uno_a_uno_lineas_pastor() l
                  where l.pastor_id = p_pastor
                    and l.persona_id = p_persona
                    and l.origen = 'defecto')
    into v_defecto;

  if p_incluido is null or p_incluido = v_defecto then
    delete from public.uno_a_uno_linea_pastor l
     where l.pastor_id = p_pastor
       and l.persona_id = p_persona;
  else
    insert into public.uno_a_uno_linea_pastor (pastor_id, persona_id, incluido)
    values (p_pastor, p_persona, p_incluido)
    on conflict (pastor_id, persona_id) do update set incluido = excluded.incluido;
  end if;
end;
$$;

comment on function public.uno_a_uno_linea_pastor_ajustar(uuid, uuid, boolean) is
  'Admin only: adds (true) or removes (false) one person from a pastor''s direct line; null returns them to the default rule.';

revoke all on function public.uno_a_uno_linea_pastor_ajustar(uuid, uuid, boolean) from public, anon;
grant execute on function public.uno_a_uno_linea_pastor_ajustar(uuid, uuid, boolean) to authenticated, service_role;

-- ─── The origin of a 1:1 ─────────────────────────────────────────────
-- Latest body (20261201100000_uno_a_uno_acuerdos.sql) with one addition at
-- the end (S13.24): once the people of the 1:1 are stored, por_linea_pastor is
-- set when every context that relates its leader side to its dirigido side at
-- this moment (uno_a_uno_dirigidos_de) is 'Pastor'. Nothing changes it
-- afterwards: reprogramar, registrar and cancelar do not touch it. Signature,
-- checks and privileges are the same.

create or replace function public.uno_a_uno_crear(
  p_lider uuid,
  p_dirigido uuid,
  p_estado text,
  p_fecha_hora timestamptz,
  p_lugar text,
  p_resumen text,
  p_nota_privada text,
  p_celebracion text default null,
  p_con_conyuge_lider boolean default true,
  p_con_conyuge_dirigido boolean default true
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_id uuid;
  v_lider_conyuge uuid;
  v_dirigido_conyuge uuid;
  v_por_linea_pastor boolean;
begin
  if p_dirigido is null
     or not exists (select 1 from public.uno_a_uno_dirigidos_de(p_lider) d where d.usuario_id = p_dirigido) then
    raise exception 'No lideras a esta persona.' using errcode = '42501';
  end if;

  insert into public.uno_a_uno (estado, fecha_hora, lugar, resumen, nota_privada, celebracion, creado_por, realizado_en) -- noqa: insert-into
  values (p_estado, p_fecha_hora, nullif(btrim(p_lugar), ''), p_resumen, nullif(btrim(p_nota_privada), ''),
          nullif(btrim(p_celebracion), ''), p_lider,
          case when p_estado = 'realizado' then now() end)
  returning id into v_id;

  -- A spouse joins only when they share the relationship (T10): the leader's
  -- spouse when they also lead this dirigido, the dirigido's spouse when the
  -- leader also leads them. A Matrimonios couple goes together; in a Hombres
  -- or Mujeres group nobody's spouse is added.
  v_lider_conyuge := public.talleres_conyuge_unico(p_lider);
  if v_lider_conyuge is not null
     and not exists (select 1 from public.uno_a_uno_dirigidos_de(v_lider_conyuge) d where d.usuario_id = p_dirigido) then
    v_lider_conyuge := null;
  end if;
  v_dirigido_conyuge := public.talleres_conyuge_unico(p_dirigido);
  if v_dirigido_conyuge is not null
     and not exists (select 1 from public.uno_a_uno_dirigidos_de(p_lider) d where d.usuario_id = v_dirigido_conyuge) then
    v_dirigido_conyuge := null;
  end if;
  -- The caller chose a 1:1 without that spouse (S13.18).
  if p_con_conyuge_lider is false then
    v_lider_conyuge := null;
  end if;
  if p_con_conyuge_dirigido is false then
    v_dirigido_conyuge := null;
  end if;

  insert into public.uno_a_uno_personas (uno_a_uno_id, usuario_id, lado)
  select v_id, x.usuario_id, x.lado
  from (values (p_lider, 'lider'),
               (v_lider_conyuge, 'lider'),
               (p_dirigido, 'dirigido'),
               (v_dirigido_conyuge, 'dirigido')) as x(usuario_id, lado)
  where x.usuario_id is not null
    and (x.lado = 'lider' or x.usuario_id not in (p_lider, coalesce(v_lider_conyuge, p_lider)))
  on conflict (uno_a_uno_id, usuario_id) do nothing;

  -- S13.24: born only through the pastor line when every context between a
  -- leader-side person and a dirigido-side person of this 1:1 is 'Pastor'.
  select coalesce(bool_and(c.contexto = 'Pastor'), false)
    into v_por_linea_pastor
    from public.uno_a_uno_personas pl
    cross join lateral public.uno_a_uno_dirigidos_de(pl.usuario_id) d
    join public.uno_a_uno_personas pd
      on pd.uno_a_uno_id = pl.uno_a_uno_id and pd.lado = 'dirigido' and pd.usuario_id = d.usuario_id
    cross join lateral unnest(d.contextos) as c(contexto)
   where pl.uno_a_uno_id = v_id
     and pl.lado = 'lider';
  if v_por_linea_pastor then
    update public.uno_a_uno o
       set por_linea_pastor = true
     where o.id = v_id;
  end if;

  return v_id;
end;
$$;

revoke all on function public.uno_a_uno_crear(uuid, uuid, text, timestamptz, text, text, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.uno_a_uno_crear(uuid, uuid, text, timestamptz, text, text, text, text, boolean, boolean) to service_role;

-- ─── supervision without the 1:1s born through the pastor line ────
-- Latest body (20261201100000_uno_a_uno_acuerdos.sql) with one exclusion:
-- for a caller who is not admin nor pastor, a 1:1 with por_linea_pastor is
-- left out (T13b, decision B, S13.24). Everything else is the same.

create or replace function public.uno_a_uno_supervision(
  p_desde timestamptz default null,
  p_hasta timestamptz default null
)
returns table (
  id uuid,
  estado text,
  fecha_hora timestamptz,
  lugar text,
  lideres jsonb,
  dirigidos jsonb,
  resumen text,
  celebracion text,
  motivo_cancelacion text,
  realizado_en timestamptz,
  cancelado_en timestamptz,
  acuerdos jsonb
)
language sql
stable security definer
set search_path to 'public'
as $$
  with yo as (
    select public.get_my_internal_id() as id, public.es_admin_o_pastor(auth.uid()) as todo
  ),
  cadena as materialized (
    select s.usuario_id
    from yo
    cross join lateral public.uno_a_uno_supervisados_de(yo.id) s
    where yo.id is not null
      and not yo.todo
  )
  select o.id,
         o.estado,
         o.fecha_hora,
         o.lugar,
         (select coalesce(jsonb_agg(jsonb_build_object('id', us.id, 'nombre', us.nombre, 'apellido', us.apellido)
                                    order by us.nombre, us.apellido), '[]'::jsonb)
            from public.uno_a_uno_personas p
            join public.usuarios us on us.id = p.usuario_id
           where p.uno_a_uno_id = o.id and p.lado = 'lider'),
         (select coalesce(jsonb_agg(jsonb_build_object('id', us.id, 'nombre', us.nombre, 'apellido', us.apellido)
                                    order by us.nombre, us.apellido), '[]'::jsonb)
            from public.uno_a_uno_personas p
            join public.usuarios us on us.id = p.usuario_id
           where p.uno_a_uno_id = o.id and p.lado = 'dirigido'),
         case when o.estado = 'realizado' then o.resumen end,
         o.celebracion,
         o.motivo_cancelacion,
         o.realizado_en,
         o.cancelado_en,
         (select coalesce(jsonb_agg(jsonb_build_object(
                    'texto', a.texto,
                    'responsables', (select coalesce(jsonb_agg(jsonb_build_object('id', us.id, 'nombre', us.nombre,
                                                                                  'apellido', us.apellido)
                                                               order by us.nombre, us.apellido), '[]'::jsonb)
                                       from public.usuarios us
                                      where us.id = any (a.responsables)),
                    'fecha_limite', a.fecha_limite,
                    'estado', a.estado,
                    'vencido', (a.estado = 'pendiente' and a.fecha_limite is not null
                                and a.fecha_limite < (now() at time zone 'America/Caracas')::date))
                  order by a.orden), '[]'::jsonb)
            from public.uno_a_uno_acuerdos a
           where a.uno_a_uno_id = o.id)
  from public.uno_a_uno o
  cross join yo
  where yo.id is not null
    and (yo.todo
         or exists (select 1
                    from public.uno_a_uno_personas p
                    join cadena c on c.usuario_id = p.usuario_id
                    where p.uno_a_uno_id = o.id and p.lado = 'lider'))
    and not exists (select 1 from public.uno_a_uno_personas p
                    where p.uno_a_uno_id = o.id and p.usuario_id = yo.id)
    and (yo.todo or not o.por_linea_pastor)
    and (p_desde is null or o.fecha_hora >= p_desde)
    and (p_hasta is null or o.fecha_hora < p_hasta)
  order by o.fecha_hora desc, o.id;
$$;

comment on function public.uno_a_uno_supervision(timestamptz, timestamptz) is
  'The 1:1s of the caller''s chain (admin and pastor: all) with their acuerdos, without nota_privada, without the caller''s own and, for a caller who is not admin nor pastor, without those born only through the pastor line (por_linea_pastor).';

revoke all on function public.uno_a_uno_supervision(timestamptz, timestamptz) from public, anon;
grant execute on function public.uno_a_uno_supervision(timestamptz, timestamptz) to authenticated, service_role;

-- ─── supervision per leader, now with the expected frequency ────────
-- Latest body (20261201100000_uno_a_uno_acuerdos.sql), unchanged except for
-- dias_esperados (the smallest of the row's direcciones, or the general value)
-- and atrasado (no realizado in the last dias_esperados days; never = true)
-- at the end; the 'Pastor' rows, which only admin and pastor read (anyone
-- else reads the rows, contextos and dirigidos as before this file); for them
-- the counts also leave out the 1:1s with por_linea_pastor, the same ones
-- uno_a_uno_supervision leaves out; and rango 0 / rol 'Pastor' for a row that
-- leads through the pastor line.

drop function if exists public.uno_a_uno_supervision_lideres(integer);

create or replace function public.uno_a_uno_supervision_lideres(p_dias integer default 30)
returns table (
  usuario_id uuid,
  nombre text,
  apellido text,
  contextos text[],
  dirigidos integer,
  realizados integer,
  agendados integer,
  ultimo_realizado timestamptz,
  ubicaciones jsonb,
  pareja jsonb,
  rango integer,
  rol text,
  acuerdos_pendientes integer,
  acuerdos_vencidos integer,
  dias_esperados integer,
  atrasado boolean
)
language plpgsql
stable security definer
set search_path to 'public'
as $$
#variable_conflict use_column
declare
  v_caller uuid := public.get_my_internal_id();
  v_todo boolean;
  v_conyuge uuid;
  v_hoy date := (now() at time zone 'America/Caracas')::date;
begin
  if p_dias is null or p_dias < 1 or p_dias > 366 then
    raise exception 'El período debe estar entre 1 y 366 días.' using errcode = '22023';
  end if;
  if v_caller is null then
    return;
  end if;
  v_todo := public.es_admin_o_pastor(auth.uid());
  v_conyuge := public.talleres_conyuge_unico(v_caller);

  return query
  with rel as materialized (
    select r.lider_id, r.dirigido_id, r.contexto from public.uno_a_uno_relaciones() r
    where v_todo or r.contexto <> 'Pastor'
  ),
  quienes as materialized (
    select distinct r.lider_id
    from rel r
    where r.lider_id <> v_caller
      and r.lider_id is distinct from v_conyuge
      and (v_todo or r.lider_id in (select s.usuario_id from public.uno_a_uno_supervisados_de(v_caller) s))
  ),
  -- A couple is one row when both are listed and lead something in common.
  unidades as materialized (
    select q.lider_id,
           case when c.conyuge is not null
                 and c.conyuge in (select q2.lider_id from quienes q2)
                 and exists (select 1 from rel a join rel b on b.contexto = a.contexto
                              where a.lider_id = q.lider_id and b.lider_id = c.conyuge)
                then least(q.lider_id, c.conyuge)
                else q.lider_id
           end as unidad
    from quienes q
    cross join lateral (select public.talleres_conyuge_unico(q.lider_id) as conyuge) c
  ),
  personas as (
    select u.unidad,
           array_agg(u.lider_id order by us.nombre, us.apellido, u.lider_id) as ids,
           jsonb_agg(jsonb_build_object('id', us.id, 'nombre', us.nombre, 'apellido', us.apellido)
                     order by us.nombre, us.apellido, us.id) as pareja
    from unidades u
    join public.usuarios us on us.id = u.lider_id
    group by u.unidad
  ),
  ubic as materialized (
    select ub.* from public.uno_a_uno_ubicaciones() ub where ub.lider_id in (select q.lider_id from quienes q)
  )
  select p.ids[1],
         us.nombre,
         us.apellido,
         ctx.contextos,
         ctx.dirigidos::integer,
         coalesce(st.realizados, 0)::integer,
         coalesce(st.agendados, 0)::integer,
         st.ultimo,
         coalesce((select jsonb_agg(distinct jsonb_build_object('direccion_id', ub.direccion_id, 'direccion', ub.direccion,
                                                                'area_id', ub.area_id, 'area', ub.area,
                                                                'equipo_id', ub.equipo_id, 'equipo', ub.equipo))
                     from ubic ub
                    where ub.lider_id = any (p.ids)), '[]'::jsonb),
         p.pareja,
         rg.rango,
         case rg.rango when 0 then 'Pastor' when 1 then 'Director general' when 2 then 'Director' when 3 then 'Coordinador'
                       else 'Líder' end,
         coalesce(ac.pendientes, 0)::integer,
         coalesce(ac.vencidos, 0)::integer,
         de.dias,
         (st.ultimo is null or st.ultimo < now() - make_interval(days => de.dias))
  from personas p
  join public.usuarios us on us.id = p.ids[1]
  cross join lateral (
    select array_agg(distinct r.contexto order by r.contexto) as contextos, count(distinct r.dirigido_id) as dirigidos
    from rel r
    where r.lider_id = any (p.ids)
  ) ctx
  left join lateral (
    -- Each 1:1 once, even when both spouses are on its leader side.
    select count(*) filter (where o.estado = 'realizado' and o.fecha_hora >= now() - make_interval(days => p_dias)) as realizados,
           count(*) filter (where o.estado = 'agendado' and o.fecha_hora >= now()) as agendados,
           max(o.fecha_hora) filter (where o.estado = 'realizado') as ultimo
    from public.uno_a_uno o
    where exists (select 1 from public.uno_a_uno_personas pe
                   where pe.uno_a_uno_id = o.id and pe.lado = 'lider' and pe.usuario_id = any (p.ids))
      and (v_todo or not o.por_linea_pastor)
  ) st on true
  left join lateral (
    -- The acuerdos of those same 1:1s, each once.
    select count(*) filter (where a.estado = 'pendiente') as pendientes,
           count(*) filter (where a.estado = 'pendiente' and a.fecha_limite < v_hoy) as vencidos
    from public.uno_a_uno_acuerdos a
    join public.uno_a_uno o on o.id = a.uno_a_uno_id
    where exists (select 1 from public.uno_a_uno_personas pe
                   where pe.uno_a_uno_id = a.uno_a_uno_id and pe.lado = 'lider' and pe.usuario_id = any (p.ids))
      and (v_todo or not o.por_linea_pastor)
  ) ac on true
  -- The expected days of the row: the direcciones where its people lead.
  cross join lateral (
    select public.uno_a_uno_dias_esperados_en(
             array(select distinct ub.direccion_id from ubic ub where ub.lider_id = any (p.ids))) as dias
  ) de
  -- The highest role the row leads with (T12): 0 pastor (T13b, through the
  -- pastor line), 1 director general, 2 director (de etapa, or director of a
  -- Dream Team equipo), 3 coordinador, 4 líder.
  cross join lateral (
    select coalesce(min(x.r), 4) as rango
    from (
      select case when r.contexto = 'Pastor' then 0
                  when r.contexto like 'Director general:%' then 1
                  when r.contexto like 'Director de etapa:%' then 2
                  when r.contexto like 'GDV:%' then 4
             end as r
      from rel r
      where r.lider_id = any (p.ids)
      union all
      select case dr.nivel when 'director' then 2 when 'coordinador' then 3 else 4 end
      from public.dream_team_servicios sv
      join public.dream_team_equipos e on e.id = sv.equipo_id
      join public.dream_team_roles dr on dr.id = sv.rol_id
      where sv.persona_id = any (p.ids)
        and sv.estado = 'activo'
        and e.activo
        and dr.nivel in ('director', 'coordinador', 'lider')
        and exists (select 1 from rel r2 where r2.lider_id = sv.persona_id and r2.contexto like 'Dream Team:%')
    ) x
  ) rg
  order by rg.rango, st.ultimo asc nulls first, us.nombre, us.apellido, p.ids[1];
end;
$$;

comment on function public.uno_a_uno_supervision_lideres(integer) is
  'Per leader of the caller''s chain (admin and pastor: every leader), a couple who lead the same thing as one row: dirigidos, realizados in p_dias, agendados, último realizado, places, the people of the row, their highest role (rango 0 pastor to 4, rol), ordered by rango, their acuerdos pendientes and vencidos, the expected days and whether they are behind.';

revoke all on function public.uno_a_uno_supervision_lideres(integer) from public, anon;
grant execute on function public.uno_a_uno_supervision_lideres(integer) to authenticated, service_role;
