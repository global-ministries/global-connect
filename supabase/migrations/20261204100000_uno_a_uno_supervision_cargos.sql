-- «Supervisión»: one row per cargo, not per person (feature "uno-a-uno",
-- task T13l).
--
-- What:
--   uno_a_uno_supervision_cargos(p_caller, p_todo)  new, internal: one pass of
--                                    uno_a_uno_relaciones with, for every
--                                    leader the caller may supervise, the row
--                                    (fila) each of their contexts belongs to
--   uno_a_uno_supervision_lideres    one row per fila instead of one per
--                                    person or couple; adds fila_id at the end
--   uno_a_uno_supervision_lider      takes p_fila (default null) and gives the
--                                    panel of that fila; without it, as before;
--                                    adds uno_a_uno_ids (the 1:1s it counts) at
--                                    the end
--
-- Why: odd/tasks/uno-a-uno.md, T13l (S13.29, with S13.24, S13.26 and S13.7).
-- José Giménez (director general, also pastor) and Maria Laura Navas (director
-- of Dirección de Experiencia, also pastor) are spouses and share the context
-- 'Pastor', so T11 merged them into one row with everything both lead (23
-- dirigidos). The user: "jose y maria laura en conjunto como pastores
-- principales su primera linea son todos los de aqui … ahora por separado
-- maria es directora de experiencia y su linea es esta … lo mismo para jose";
-- couple row: "Separados (Recomendado)".
--
-- The rows (filas). For every leader the caller may supervise, each context
-- they lead through goes to ONE fila: to the couple's fila when the spouse is
-- also a leader the caller may supervise and leads through the same context
-- (the T11 test, context by context); to the person's own fila otherwise. So
-- a couple who lead only the same things is one fila (as T11), spouses with
-- nothing in common are two filas (as T11), one person with several cargos is
-- one fila (as T12), and José and Maria Laura are three: «José y Maria Laura»
-- (Pastor), «Maria Laura» (her Dream Team contexts) and «José» (Director
-- general). Spouses are each other's only spouse (the rule of
-- talleres_conyuge_unico, read in both directions).
--
-- fila_id: the ids of the fila's people, ascending, joined by '+' ("<id>" or
-- "<id>+<id>"). A person has at most one own fila and one couple fila, so the
-- people already tell the filas apart; the id does not change when a context
-- is renamed, added or removed, nor with p_dias, nor between callers.
--
-- Per fila: contextos and dirigidos (distinct people) of its contexts only;
-- rango / rol from its contexts only (0 Pastor, 1 Director general, 2 Director
-- de etapa or the director nivel of the Dream Team servicio that gives the
-- context, 3 coordinador, 4 líder); ubicaciones: the places that give one of
-- its contexts (the Dream Team equipo of the servicio, its group for 'GDV:',
-- its segmento for 'Director de etapa:' / 'Director general:'; 'Pastor' gives
-- none); a place that gives none of the person's contexts stays in the
-- person's own fila (their only fila when they have one, as before);
-- dias_esperados: the rule of uno_a_uno_dias_esperados_en over the fila's
-- direcciones, set-based instead of one call per row.
--
-- Each 1:1 the caller may count is counted ONCE per group of filas that
-- share a person of its leader side (a person's own fila, or a couple fila
-- with the own filas of its two people): in that group, first a fila that
-- leads someone of its dirigido side; then a fila whose people all took
-- part; then the highest rango; then fila_id. Filas of different people who
-- both led it (spouses with nothing in common, two filas) each count it, as
-- before T13l. So a 1:1 José and Maria Laura held together with someone only she
-- leads counts in her own fila; a 1:1 with someone two filas of the same
-- leader lead counts in the fila of higher rango; a 1:1 with someone no fila
-- leads any more (the structure changed, S13.15, or The Living Room, R3-005)
-- counts where it counted before when the person has one fila, and in the
-- own fila of who held it otherwise. realizados, agendados, último,
-- atrasado and the acuerdos follow that fila.
--
-- Who may see which leader does not change: admin and pastor every leader;
-- anyone else the leaders of uno_a_uno_supervisados_de (never through a
-- 'Pastor' row), without the 'Pastor' contexts; never the caller nor the
-- caller's spouse; for a caller who is not admin nor pastor the 1:1s with
-- por_linea_pastor (S13.24) count nowhere. A fila only holds contexts,
-- dirigidos and 1:1s the merged row of T11 already held for that caller, and
-- a couple fila only exists when both spouses are leaders that caller may
-- supervise, so no spouse the caller cannot see is ever named. No text of a
-- 1:1 is returned.
--
-- Cost: one pass of uno_a_uno_relaciones (plus uno_a_uno_supervisados_de for
-- a caller who is not admin nor pastor, as before); uno_a_uno_supervision_lideres
-- also reads uno_a_uno_ubicaciones once and makes no call per row (it no
-- longer calls talleres_conyuge_unico per leader nor
-- uno_a_uno_dias_esperados_en per row). The panel keeps its one
-- talleres_conyuge_unico per person of the first line, as before.
--
-- Data safety: functions only, read-only (stable); no table, column or row
-- changes. uno_a_uno_supervision_lideres keeps its argument and every column
-- in order and adds fila_id last; uno_a_uno_supervision_lider keeps its two
-- arguments and its columns and adds p_fila and the column uno_a_uno_ids
-- last. Both are dropped and
-- created again in this transaction; no overload is left.
--
-- Rollback (then re-run uno_a_uno_supervision_lideres from
-- 20261201110000_uno_a_uno_configuracion.sql and uno_a_uno_supervision_lider
-- from 20261202100000_uno_a_uno_supervision_personas.sql, with their grants):
--   DROP FUNCTION IF EXISTS public.uno_a_uno_supervision_lider(uuid, integer, text);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_supervision_lideres(integer);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_supervision_cargos(uuid, boolean);

-- ─── The filas of a caller (internal) ───────────────────────────────

create or replace function public.uno_a_uno_supervision_cargos(p_caller uuid, p_todo boolean)
returns table (
  lider_id uuid,
  dirigido_id uuid,
  contexto text,
  en_cadena boolean,
  fila_id text,
  fila_ids uuid[],
  fila_rango integer
)
language sql
stable security definer
set search_path to 'public'
as $$
  -- Who leads whom as the caller may read it: the 'Pastor' rows only for
  -- admin and pastor (p_todo).
  with rel as materialized (
    select r.lider_id, r.dirigido_id, r.contexto
    from public.uno_a_uno_relaciones() r
    where p_todo or r.contexto <> 'Pastor'
  ),
  -- Each person's only spouse (talleres_conyuge_unico, in one pass).
  conyuges as materialized (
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
  cadena as materialized (
    select s.usuario_id from public.uno_a_uno_supervisados_de(p_caller) s
    where not p_todo
  ),
  -- The leaders the caller supervises: never the caller nor the caller's spouse.
  quienes as materialized (
    select distinct r.lider_id
    from rel r
    where r.lider_id <> p_caller
      and r.lider_id is distinct from (select c.conyuge from conyuges c where c.persona = p_caller)
      and (p_todo or r.lider_id in (select k.usuario_id from cadena k))
  ),
  propios as materialized (
    select distinct r.lider_id, r.contexto
    from rel r
    where r.lider_id in (select q.lider_id from quienes q)
  ),
  -- Two spouses, each the other's only spouse, both supervised by the caller.
  parejas as (
    select c.persona as lider_id, c.conyuge
    from conyuges c
    join conyuges d on d.persona = c.conyuge and d.conyuge = c.persona
    where c.persona in (select q.lider_id from quienes q)
      and c.conyuge in (select q.lider_id from quienes q)
  ),
  -- Each context of each leader goes to one fila: the couple's when the
  -- spouse leads through it too (T11), the person's own otherwise.
  asignados as materialized (
    select p.lider_id, p.contexto,
           case when o.lider_id is null then array[p.lider_id]
                else array[least(p.lider_id, o.lider_id), greatest(p.lider_id, o.lider_id)]
           end as ids
    from propios p
    left join parejas pa on pa.lider_id = p.lider_id
    left join propios o on o.lider_id = pa.conyuge and o.contexto = p.contexto
  ),
  -- The Dream Team contexts an active servicio (nivel líder or above) gives:
  -- its equipo and each sub-equipo (the T3 rule), with the rango of its
  -- nivel (T12).
  dt_cargos as (
    select sv.persona_id, 'Dream Team: ' || k.label as contexto,
           case dr.nivel when 'director' then 2 when 'coordinador' then 3 else 4 end as rango
    from public.dream_team_servicios sv
    join public.dream_team_equipos e on e.id = sv.equipo_id
    join public.dream_team_roles dr on dr.id = sv.rol_id
    cross join lateral (
      select e.label
      union all
      select h.label from public.dream_team_equipos h where h.parent_equipo_id = e.id
    ) as k(label)
    where sv.persona_id in (select q.lider_id from quienes q)
      and sv.estado = 'activo'
      and e.activo
      and dr.nivel in ('director', 'coordinador', 'lider')
  ),
  -- The highest role a fila leads with (T12), from its own contexts only.
  rangos as materialized (
    select a.ids, coalesce(min(x.rango), 4) as rango
    from asignados a
    left join lateral (
      select case when a.contexto = 'Pastor' then 0
                  when a.contexto like 'Director general:%' then 1
                  when a.contexto like 'Director de etapa:%' then 2
                  when a.contexto like 'GDV:%' then 4
             end as rango
      union all
      select d.rango from dt_cargos d where d.persona_id = a.lider_id and d.contexto = a.contexto
    ) x on true
    group by a.ids
  )
  select r.lider_id, r.dirigido_id, r.contexto,
         (p_todo or r.lider_id in (select k.usuario_id from cadena k)),
         array_to_string(a.ids, '+'),
         a.ids,
         rg.rango
  from rel r
  left join asignados a on a.lider_id = r.lider_id and a.contexto = r.contexto
  left join rangos rg on rg.ids = a.ids;
$$;

comment on function public.uno_a_uno_supervision_cargos(uuid, boolean) is
  'Who leads whom as p_caller may read it in Supervisión (p_todo = admin or pastor: with the pastor line), each row with whether the leader is in p_caller''s chain and, for a leader p_caller supervises, the fila (one cargo: a person or a couple and the contexts that are theirs), its people and its rango. Internal: uno_a_uno_supervision_lideres and uno_a_uno_supervision_lider call it.';

revoke all on function public.uno_a_uno_supervision_cargos(uuid, boolean) from public, anon, authenticated;
grant execute on function public.uno_a_uno_supervision_cargos(uuid, boolean) to service_role;

-- ─── supervision per fila ───────────────────────────────────────────
-- Latest body (20261201110000_uno_a_uno_configuracion.sql) with the fila as
-- the unit of a row; columns, argument, errors and order as before, fila_id
-- last.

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
  atrasado boolean,
  fila_id text
)
language plpgsql
stable security definer
set search_path to 'public'
as $$
#variable_conflict use_column
declare
  v_caller uuid := public.get_my_internal_id();
  v_todo boolean;
  v_hoy date := (now() at time zone 'America/Caracas')::date;
begin
  if p_dias is null or p_dias < 1 or p_dias > 366 then
    raise exception 'El período debe estar entre 1 y 366 días.' using errcode = '22023';
  end if;
  if v_caller is null then
    return;
  end if;
  v_todo := public.es_admin_o_pastor(auth.uid());

  return query
  with c as materialized (
    select x.lider_id, x.dirigido_id, x.contexto, x.fila_id as fila, x.fila_ids as ids, x.fila_rango as nivel
    from public.uno_a_uno_supervision_cargos(v_caller, v_todo) x
    where x.fila_id is not null
  ),
  filas as materialized (
    select distinct c.fila, c.ids, c.nivel from c
  ),
  -- The people of each fila, by name; the first one is usuario_id (T11).
  gente as (
    select f.fila,
           array_agg(us.id order by us.nombre, us.apellido, us.id) as orden,
           jsonb_agg(jsonb_build_object('id', us.id, 'nombre', us.nombre, 'apellido', us.apellido)
                     order by us.nombre, us.apellido, us.id) as quienes
    from filas f
    join public.usuarios us on us.id = any (f.ids)
    group by f.fila
  ),
  lidera as (
    select c.fila, array_agg(distinct c.contexto order by c.contexto) as ctx, count(distinct c.dirigido_id) as n
    from c
    group by c.fila
  ),
  asig as (
    select distinct c.lider_id, c.contexto, c.fila, cardinality(c.ids) as n from c
  ),
  -- Where the fila's people sit (T9).
  ubic as materialized (
    select ub.lider_id, ub.direccion_id, ub.direccion, ub.area_id, ub.area, ub.equipo_id, ub.equipo
    from public.uno_a_uno_ubicaciones() ub
    where ub.lider_id in (select a.lider_id from asig a)
  ),
  -- The contexts a place gives, by the id it names: a Dream Team equipo its
  -- own label and its sub-equipos' (T3), a group its name, a segmento its
  -- director de etapa and director general.
  claves as (
    select e.id::text as clave, 'Dream Team: ' || e.label as contexto
    from public.dream_team_equipos e
    union all
    select h.parent_equipo_id::text, 'Dream Team: ' || h.label
    from public.dream_team_equipos h
    where h.parent_equipo_id is not null
    union all
    select g.id::text, 'GDV: ' || g.nombre
    from public.grupos g
    union all
    select s.id::text, k.prefijo || s.nombre
    from public.segmentos s
    cross join (values ('Director de etapa: '), ('Director general: ')) as k(prefijo)
  ),
  -- Each place in the fila of the contexts it gives.
  lugar_cargo as (
    select distinct a.fila, ub.lider_id, ub.direccion_id, ub.direccion, ub.area_id, ub.area, ub.equipo_id, ub.equipo
    from ubic ub
    join claves k on k.clave = coalesce(ub.equipo_id, ub.area_id, ub.direccion_id)
    join asig a on a.lider_id = ub.lider_id and a.contexto = k.contexto
  ),
  -- A person's own fila (their only one when they have one).
  propia as (
    select a.lider_id, coalesce(min(a.fila) filter (where a.n = 1), min(a.fila)) as fila
    from asig a
    group by a.lider_id
  ),
  lugares as (
    select lc.fila, lc.direccion_id, lc.direccion, lc.area_id, lc.area, lc.equipo_id, lc.equipo
    from lugar_cargo lc
    union
    -- A place that gives none of the person's contexts stays in their own fila.
    select p.fila, ub.direccion_id, ub.direccion, ub.area_id, ub.area, ub.equipo_id, ub.equipo
    from ubic ub
    join propia p on p.lider_id = ub.lider_id
    where not exists (select 1 from lugar_cargo lc
                       where lc.lider_id = ub.lider_id
                         and lc.direccion_id is not distinct from ub.direccion_id
                         and lc.area_id is not distinct from ub.area_id
                         and lc.equipo_id is not distinct from ub.equipo_id)
  ),
  lugares_fila as (
    select l.fila,
           jsonb_agg(distinct jsonb_build_object('direccion_id', l.direccion_id, 'direccion', l.direccion,
                                                 'area_id', l.area_id, 'area', l.area,
                                                 'equipo_id', l.equipo_id, 'equipo', l.equipo)) as lugares
    from lugares l
    group by l.fila
  ),
  -- The expected days (uno_a_uno_dias_esperados_en, for every fila at once):
  -- the smallest of the fila's direcciones, one without its own value counting
  -- as the general value; the general value for a fila without direcciones.
  dias_general as (
    select coalesce((select cf.dias_esperados from public.uno_a_uno_config cf), 30) as dias
  ),
  dias_fila as (
    select d.fila, min(coalesce(cd.dias_esperados, g.dias)) as dias
    from (select distinct l.fila, l.direccion_id from lugares l) d
    cross join dias_general g
    left join public.uno_a_uno_config_direccion cd on cd.direccion_id::text = d.direccion_id
    group by d.fila
  ),
  -- grupo: the filas that share a person, a couple fila with the own filas
  -- of its two people; a 1:1 counts once per grupo.
  fila_persona as (
    select f.fila, f.nivel, p.id, cardinality(f.ids) as n,
           coalesce(max(f.fila) filter (where cardinality(f.ids) = 2) over (partition by p.id), p.id::text) as grupo
    from filas f
    cross join lateral unnest(f.ids) as p(id)
  ),
  dirigido_fila as (
    select distinct c.fila, c.dirigido_id from c
  ),
  -- Every fila that has someone of the leader side of a 1:1 the caller may count.
  candidatas as (
    select distinct o.id, o.estado, o.fecha_hora, fp.fila, fp.nivel, fp.n, fp.grupo
    from public.uno_a_uno o
    join public.uno_a_uno_personas pl on pl.uno_a_uno_id = o.id and pl.lado = 'lider'
    join fila_persona fp on fp.id = pl.usuario_id
    where v_todo or not o.por_linea_pastor
  ),
  -- Each 1:1 once per grupo, in one fila of it: one that leads someone of its
  -- dirigido side, then one whose people all took part, then the highest
  -- rango, then fila_id.
  atribuidos as (
    select distinct on (ca.id, ca.grupo) ca.id, ca.estado, ca.fecha_hora, ca.fila
    from candidatas ca
    cross join lateral (
      select exists (select 1
                       from public.uno_a_uno_personas pd
                       join dirigido_fila df on df.dirigido_id = pd.usuario_id
                      where pd.uno_a_uno_id = ca.id and pd.lado = 'dirigido' and df.fila = ca.fila) as lleva,
             (select count(*)
                from public.uno_a_uno_personas pl
                join fila_persona fp on fp.id = pl.usuario_id
               where pl.uno_a_uno_id = ca.id and pl.lado = 'lider' and fp.fila = ca.fila) = ca.n as completa
    ) k
    order by ca.id, ca.grupo, k.lleva desc, (k.lleva or k.completa) desc, ca.nivel, ca.fila
  ),
  cuentas as (
    select a.fila,
           count(*) filter (where a.estado = 'realizado' and a.fecha_hora >= now() - make_interval(days => p_dias)) as hechos,
           count(*) filter (where a.estado = 'agendado' and a.fecha_hora >= now()) as por_hacer,
           max(a.fecha_hora) filter (where a.estado = 'realizado') as ultimo
    from atribuidos a
    group by a.fila
  ),
  -- The acuerdos of those same 1:1s, each once.
  acuerdos_fila as (
    select a.fila,
           count(*) filter (where ac.estado = 'pendiente') as pendientes,
           count(*) filter (where ac.estado = 'pendiente' and ac.fecha_limite < v_hoy) as vencidos
    from atribuidos a
    join public.uno_a_uno_acuerdos ac on ac.uno_a_uno_id = a.id
    group by a.fila
  )
  select g.orden[1],
         us.nombre,
         us.apellido,
         l.ctx,
         l.n::integer,
         coalesce(cu.hechos, 0)::integer,
         coalesce(cu.por_hacer, 0)::integer,
         cu.ultimo,
         coalesce(lf.lugares, '[]'::jsonb),
         g.quienes,
         f.nivel,
         case f.nivel when 0 then 'Pastor' when 1 then 'Director general' when 2 then 'Director' when 3 then 'Coordinador'
                      else 'Líder' end,
         coalesce(ag.pendientes, 0)::integer,
         coalesce(ag.vencidos, 0)::integer,
         coalesce(df.dias, ge.dias),
         (cu.ultimo is null or cu.ultimo < now() - make_interval(days => coalesce(df.dias, ge.dias))),
         f.fila
  from filas f
  join gente g on g.fila = f.fila
  join public.usuarios us on us.id = g.orden[1]
  join lidera l on l.fila = f.fila
  cross join dias_general ge
  left join cuentas cu on cu.fila = f.fila
  left join acuerdos_fila ag on ag.fila = f.fila
  left join lugares_fila lf on lf.fila = f.fila
  left join dias_fila df on df.fila = f.fila
  order by f.nivel, cu.ultimo asc nulls first, us.nombre, us.apellido, g.orden[1], f.fila;
end;
$$;

comment on function public.uno_a_uno_supervision_lideres(integer) is
  'Per cargo of the caller''s chain (admin and pastor: every leader), one row (fila): a person, or a couple in what they lead together, with the dirigidos of its contexts, realizados in p_dias, agendados, último realizado, places, its people, its highest role (rango 0 pastor to 4, rol), ordered by rango, its acuerdos pendientes and vencidos, the expected days, whether it is behind and its fila_id. Each 1:1 counts in one fila.';

revoke all on function public.uno_a_uno_supervision_lideres(integer) from public, anon;
grant execute on function public.uno_a_uno_supervision_lideres(integer) to authenticated, service_role;

-- ─── the panel of one fila ──────────────────────────────────────────
-- Latest body (20261202100000_uno_a_uno_supervision_personas.sql) with p_fila:
-- the people, the first line, «lo lidera», the 1:1s and the acuerdos
-- cumplidos of that fila (the ones uno_a_uno_supervision_lideres counts in
-- it). p_lider must be one of its people. Without p_fila, as before: p_lider
-- with their spouse when the two lead something together (T11), everything
-- the two lead and every 1:1 they led. uno_a_uno_ids, last: the ids of those
-- 1:1s (no text), so the screen lists exactly the 1:1s of the fila.

drop function if exists public.uno_a_uno_supervision_lider(uuid, integer);

create or replace function public.uno_a_uno_supervision_lider(
  p_lider uuid,
  p_dias integer default 30,
  p_fila text default null
)
returns table (
  lideres jsonb,
  personas jsonb,
  acuerdos_cumplidos integer,
  acuerdos_vencian integer,
  uno_a_uno_ids uuid[]
)
language plpgsql
stable security definer
set search_path to 'public'
as $$
#variable_conflict use_column
declare
  v_caller uuid := public.get_my_internal_id();
  v_todo boolean;
  v_hoy date := (now() at time zone 'America/Caracas')::date;
begin
  if p_dias is null or p_dias < 1 or p_dias > 366 then
    raise exception 'El período debe estar entre 1 y 366 días.' using errcode = '22023';
  end if;
  if v_caller is null or p_lider is null then
    return;
  end if;
  v_todo := public.es_admin_o_pastor(auth.uid());

  return query
  with c as materialized (
    select x.lider_id, x.dirigido_id, x.contexto, x.en_cadena, x.fila_id as fila, x.fila_ids as ids,
           x.fila_rango as nivel
    from public.uno_a_uno_supervision_cargos(v_caller, v_todo) x
  ),
  filas as materialized (
    select distinct c.fila, c.ids, c.nivel from c where c.fila is not null
  ),
  -- The people of the panel: those of p_fila when p_lider is one of them;
  -- without p_fila, those of every fila of p_lider (p_lider and the spouse
  -- they lead something with).
  unidad as materialized (
    select distinct u.id
    from filas f
    cross join lateral unnest(f.ids) as u(id)
    where p_lider = any (f.ids)
      and (p_fila is null or f.fila = p_fila)
  ),
  -- What the panel counts as «Su primera línea» (c already applies the
  -- 'Pastor' rule): the contexts of p_fila, or every context of the people.
  aristas as (
    select c.dirigido_id, c.contexto
    from c
    where c.fila is not null
      and case when p_fila is null then c.lider_id in (select u.id from unidad u)
               else c.fila = p_fila end
  ),
  -- grupo: the filas that share a person, a couple fila with the own filas
  -- of its two people; a 1:1 counts once per grupo.
  fila_persona as (
    select f.fila, f.nivel, p.id, cardinality(f.ids) as n,
           coalesce(max(f.fila) filter (where cardinality(f.ids) = 2) over (partition by p.id), p.id::text) as grupo
    from filas f
    cross join lateral unnest(f.ids) as p(id)
  ),
  dirigido_fila as (
    select distinct c.fila, c.dirigido_id from c where c.fila is not null
  ),
  -- The fila each 1:1 counts in, as in uno_a_uno_supervision_lideres.
  candidatas as (
    select distinct o.id, o.estado, o.fecha_hora, fp.fila, fp.nivel, fp.n, fp.grupo
    from public.uno_a_uno o
    join public.uno_a_uno_personas pl on pl.uno_a_uno_id = o.id and pl.lado = 'lider'
    join fila_persona fp on fp.id = pl.usuario_id
    where p_fila is not null
      and (v_todo or not o.por_linea_pastor)
  ),
  atribuidos as (
    select distinct on (ca.id, ca.grupo) ca.id, ca.estado, ca.fecha_hora, ca.fila
    from candidatas ca
    cross join lateral (
      select exists (select 1
                       from public.uno_a_uno_personas pd
                       join dirigido_fila df on df.dirigido_id = pd.usuario_id
                      where pd.uno_a_uno_id = ca.id and pd.lado = 'dirigido' and df.fila = ca.fila) as lleva,
             (select count(*)
                from public.uno_a_uno_personas pl
                join fila_persona fp on fp.id = pl.usuario_id
               where pl.uno_a_uno_id = ca.id and pl.lado = 'lider' and fp.fila = ca.fila) = ca.n as completa
    ) k
    order by ca.id, ca.grupo, k.lleva desc, (k.lleva or k.completa) desc, ca.nivel, ca.fila
  ),
  -- The 1:1s of the panel the caller may count.
  suyos as materialized (
    select a.id, a.estado, a.fecha_hora
    from atribuidos a
    where a.fila = p_fila
    union all
    select o.id, o.estado, o.fecha_hora
    from public.uno_a_uno o
    where p_fila is null
      and exists (select 1 from public.uno_a_uno_personas pe
                   where pe.uno_a_uno_id = o.id and pe.lado = 'lider' and pe.usuario_id in (select u.id from unidad u))
      and (v_todo or not o.por_linea_pastor)
  ),
  linea as (
    select a.dirigido_id as usuario_id, array_agg(distinct a.contexto order by a.contexto) as contextos
    from aristas a
    group by a.dirigido_id
  ),
  -- A couple who are both in the first line is one entry.
  grupos as materialized (
    select l.usuario_id,
           case when cy.id is not null and cy.id in (select l2.usuario_id from linea l2)
                then least(l.usuario_id, cy.id)
                else l.usuario_id
           end as grupo,
           l.contextos
    from linea l
    cross join lateral (select public.talleres_conyuge_unico(l.usuario_id) as id) cy
  ),
  entradas as (
    select g.grupo,
           jsonb_agg(jsonb_build_object('id', us.id, 'nombre', us.nombre, 'apellido', us.apellido)
                     order by us.nombre, us.apellido, us.id) as gente,
           min(us.nombre || ' ' || coalesce(us.apellido, '')) as orden_nombre,
           (select array_agg(distinct c2.contexto order by c2.contexto)
              from grupos g2
              cross join lateral unnest(g2.contextos) as c2(contexto)
             where g2.grupo = g.grupo) as contextos
    from grupos g
    join public.usuarios us on us.id = g.usuario_id
    group by g.grupo
  ),
  por_entrada as (
    select e.grupo, e.gente, e.orden_nombre, e.contextos, st.ultimo,
           coalesce(ac.pendientes, 0)::integer as pendientes,
           coalesce(ac.vencidos, 0)::integer as vencidos
    from entradas e
    left join lateral (
      select max(x.fecha_hora) filter (where x.estado = 'realizado') as ultimo
      from suyos x
      where exists (select 1 from public.uno_a_uno_personas pd
                     join grupos g3 on g3.usuario_id = pd.usuario_id
                     where pd.uno_a_uno_id = x.id and pd.lado = 'dirigido' and g3.grupo = e.grupo)
    ) st on true
    left join lateral (
      -- Each acuerdo once.
      select count(*) filter (where a.estado = 'pendiente') as pendientes,
             count(*) filter (where a.estado = 'pendiente' and a.fecha_limite < v_hoy) as vencidos
      from public.uno_a_uno_acuerdos a
      join suyos x on x.id = a.uno_a_uno_id
      where exists (select 1 from public.uno_a_uno_personas pd
                     join grupos g3 on g3.usuario_id = pd.usuario_id
                     where pd.uno_a_uno_id = x.id and pd.lado = 'dirigido' and g3.grupo = e.grupo)
    ) ac on true
  ),
  -- Who leads the panel's people, among those the caller may know.
  quien_lidera as (
    select distinct c.lider_id
    from c
    where c.dirigido_id in (select u.id from unidad u)
      and c.lider_id not in (select u.id from unidad u)
      and (c.en_cadena or c.lider_id = v_caller)
  ),
  periodo as (
    select count(*) filter (where a.estado = 'cumplido') as cumplidos,
           count(*) as vencian
    from public.uno_a_uno_acuerdos a
    join suyos x on x.id = a.uno_a_uno_id
    where a.estado <> 'descartado'
      and a.fecha_limite >= v_hoy - p_dias
      and a.fecha_limite < v_hoy
  )
  select (select coalesce(jsonb_agg(jsonb_build_object('id', us.id, 'nombre', us.nombre, 'apellido', us.apellido)
                                    order by us.nombre, us.apellido, us.id), '[]'::jsonb)
            from quien_lidera q
            join public.usuarios us on us.id = q.lider_id),
         (select coalesce(jsonb_agg(jsonb_build_object('personas', pe.gente,
                                                       'contextos', to_jsonb(pe.contextos),
                                                       'ultimo_realizado', pe.ultimo,
                                                       'acuerdos_pendientes', pe.pendientes,
                                                       'acuerdos_vencidos', pe.vencidos)
                                    order by pe.ultimo asc nulls first, pe.orden_nombre, pe.grupo), '[]'::jsonb)
            from por_entrada pe),
         pr.cumplidos::integer,
         pr.vencian::integer,
         (select coalesce(array_agg(x.id order by x.id), '{}'::uuid[]) from suyos x)
  from periodo pr
  where exists (select 1 from unidad);
end;
$$;

comment on function public.uno_a_uno_supervision_lider(uuid, integer, text) is
  'The panel of one fila of the caller''s supervision (p_fila, a fila_id of uno_a_uno_supervision_lideres that has p_lider; without it, every fila of p_lider together; nothing otherwise): who leads it among those the caller may know, its first line with each one''s last realizado 1:1 and acuerdos pendientes and vencidos, the acuerdos cumplidos of the last p_dias days against those due in them, and the ids of the 1:1s it counts. No text written in a 1:1.';

revoke all on function public.uno_a_uno_supervision_lider(uuid, integer, text) from public, anon;
grant execute on function public.uno_a_uno_supervision_lider(uuid, integer, text) to authenticated, service_role;
