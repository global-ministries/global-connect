-- «Supervisión» of the 1:1 only inside one's own área (feature
-- "uno-a-uno-por-area", task T1, S1-S3). Urgent security fix.
--
-- What:
--   uno_a_uno_contexto_area(text)          new, internal: the área of a context
--   uno_a_uno_supervisados_por_area(uuid)  new, internal: the chain with its área
--   uno_a_uno_supervisados_de              that chain without the área
--   uno_a_uno_supervision_cargos           the chain and the filas per área
--   uno_a_uno_supervision_lideres          a 1:1 counts only inside the área
--   uno_a_uno_supervision_lider            idem, for the panel
--   uno_a_uno_supervision                  idem, for the list of 1:1s
--   uno_a_uno_acceso                       supervisa only inside one área
--
-- Why: odd/tasks/uno-a-uno-por-area.md. A Dream Team director (director de
-- Estudiantes) read Grupos de Vida leaders and their 1:1s because servers of
-- his team are also GdV leaders or directores de etapa: the chain
-- (uno_a_uno_supervisados_de) followed every who-leads-whom link whatever
-- its context, and everything below a leader of the chain was shown.
--
-- The rule (S2, S3):
--   - A context belongs to an área: 'GDV:', 'Director de etapa:' and
--     'Director general:' to Grupos de Vida (gdv), 'Dream Team:' to Dream Team
--     (dream_team). 'Pastor' to none: the chain never follows it, as before.
--   - The chain starts from the áreas the person leads directly and each link
--     must be of the same área as the one before it.
--   - For a caller who is not admin nor pastor, a leader of the chain is
--     listed with the contexts of the áreas they are in the chain for, and a
--     1:1 of that leader is shown and counted only when a dirigido of it is
--     linked to the leader today by a context of that área, or when no
--     dirigido of it is linked to the leader today at all (the person left:
--     the history stays, S13.15). A 1:1 whose dirigidos are linked to that
--     leader today only through another área is never shown. 'Pastor' links
--     count as none, as before (por_linea_pastor still decides those).
--   - Admin and pastor see everything, unchanged.
--
-- Each function is its latest body (named above each one) with only what the
-- rule needs; signatures, columns, errors, order and grants are the same.
--
-- Data safety: functions only, read-only (stable); no table, column or row
-- changes.
--
-- Rollback: re-run uno_a_uno_supervisados_de, uno_a_uno_acceso and
-- uno_a_uno_supervision from 20261201110000_uno_a_uno_configuracion.sql and
-- uno_a_uno_supervision_cargos, uno_a_uno_supervision_lideres and
-- uno_a_uno_supervision_lider from
-- 20261204100000_uno_a_uno_supervision_cargos.sql (create or replace, with
-- their grants), then:
--   DROP FUNCTION IF EXISTS public.uno_a_uno_supervisados_por_area(uuid);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_contexto_area(text);

-- ─── The área of a context (internal) ───────────────────────────────

create or replace function public.uno_a_uno_contexto_area(p_contexto text)
returns text
language sql
immutable
as $$
  select case
           when p_contexto like 'GDV:%'
             or p_contexto like 'Director de etapa:%'
             or p_contexto like 'Director general:%' then 'gdv'
           when p_contexto like 'Dream Team:%' then 'dream_team'
         end;
$$;

comment on function public.uno_a_uno_contexto_area(text) is
  'The área of a who-leads-whom context: gdv (GDV, Director de etapa, Director general), dream_team (Dream Team) or null (Pastor). Internal.';

revoke all on function public.uno_a_uno_contexto_area(text) from public, anon, authenticated;
grant execute on function public.uno_a_uno_contexto_area(text) to service_role;

-- ─── The chain per área (internal) ──────────────────────────────────
-- Latest body of uno_a_uno_supervisados_de
-- (20261201110000_uno_a_uno_configuracion.sql) with the área of each link:
-- seeded from the áreas p_usuario leads directly, each step only through a
-- link of the same área.

create or replace function public.uno_a_uno_supervisados_por_area(p_usuario uuid)
returns table (usuario_id uuid, area text)
language sql
stable security definer
set search_path to 'public'
as $$
  with recursive rel as materialized (
    select r.lider_id, r.dirigido_id, public.uno_a_uno_contexto_area(r.contexto) as area
    from public.uno_a_uno_relaciones() r
    where r.contexto <> 'Pastor'
  ),
  unidad as (
    select x.id
    from (values (p_usuario), (public.talleres_conyuge_unico(p_usuario))) as x(id)
    where x.id is not null
  ),
  cadena (usuario_id, area) as (
    select r.dirigido_id, r.area from rel r where r.lider_id = p_usuario
    union
    select r.dirigido_id, r.area from cadena c join rel r on r.lider_id = c.usuario_id and r.area = c.area
  )
  select c.usuario_id, c.area from cadena c where c.usuario_id not in (select id from unidad);
$$;

comment on function public.uno_a_uno_supervisados_por_area(uuid) is
  'Everyone below a usuario (with their spouse) in who-leads-whom, at any depth, each with the área (gdv, dream_team) of the chain they are in: from the áreas the usuario leads directly, each link of the same área, never through a pastor''s line. Internal.';

revoke all on function public.uno_a_uno_supervisados_por_area(uuid) from public, anon, authenticated;
grant execute on function public.uno_a_uno_supervisados_por_area(uuid) to service_role;

-- ─── The chain without the área ─────────────────────────────────────
-- Same signature; now the chain per área (no supervision function calls it
-- any more; kept so the chain has one owner).

create or replace function public.uno_a_uno_supervisados_de(p_usuario uuid)
returns table (usuario_id uuid)
language sql
stable security definer
set search_path to 'public'
as $$
  select distinct s.usuario_id from public.uno_a_uno_supervisados_por_area(p_usuario) s;
$$;

comment on function public.uno_a_uno_supervisados_de(uuid) is
  'Everyone below a usuario (with their spouse) in who-leads-whom, at any depth, each link of the same área as the one before it, not through a pastor''s line. Internal.';

revoke all on function public.uno_a_uno_supervisados_de(uuid) from public, anon, authenticated;
grant execute on function public.uno_a_uno_supervisados_de(uuid) to service_role;

-- ─── The filas of a caller, per área (internal) ─────────────────────
-- Latest body (20261204100000_uno_a_uno_supervision_cargos.sql) with the
-- área: the chain is uno_a_uno_supervisados_por_area, a leader is supervised
-- and a context is theirs (propios, en_cadena) only for an área they are in
-- the chain for.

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
    select r.lider_id, r.dirigido_id, r.contexto, public.uno_a_uno_contexto_area(r.contexto) as area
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
  -- The chain per área (S2): a leader is the caller's only for the áreas they
  -- are in the chain for.
  cadena as materialized (
    select s.usuario_id, s.area from public.uno_a_uno_supervisados_por_area(p_caller) s
    where not p_todo
  ),
  -- The leaders the caller supervises: never the caller nor the caller's spouse.
  quienes as materialized (
    select distinct r.lider_id
    from rel r
    where r.lider_id <> p_caller
      and r.lider_id is distinct from (select c.conyuge from conyuges c where c.persona = p_caller)
      and (p_todo or (r.lider_id, r.area) in (select k.usuario_id, k.area from cadena k))
  ),
  propios as materialized (
    select distinct r.lider_id, r.contexto
    from rel r
    where r.lider_id in (select q.lider_id from quienes q)
      and (p_todo or (r.lider_id, r.area) in (select k.usuario_id, k.area from cadena k))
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
         (p_todo or (r.lider_id, r.area) in (select k.usuario_id, k.area from cadena k)),
         array_to_string(a.ids, '+'),
         a.ids,
         rg.rango
  from rel r
  left join asignados a on a.lider_id = r.lider_id and a.contexto = r.contexto
  left join rangos rg on rg.ids = a.ids;
$$;

comment on function public.uno_a_uno_supervision_cargos(uuid, boolean) is
  'Who leads whom as p_caller may read it in Supervisión (p_todo = admin or pastor: with the pastor line), each row with whether the leader is in p_caller''s chain for the área of that context and, for a leader p_caller supervises in that área, the fila (one cargo: a person or a couple and the contexts that are theirs), its people and its rango. Internal: uno_a_uno_supervision_lideres and uno_a_uno_supervision_lider call it.';

revoke all on function public.uno_a_uno_supervision_cargos(uuid, boolean) from public, anon, authenticated;
grant execute on function public.uno_a_uno_supervision_cargos(uuid, boolean) to service_role;

-- ─── supervision per fila, per área ─────────────────────────────────
-- Latest body (20261204100000_uno_a_uno_supervision_cargos.sql) with the S3
-- rule on the 1:1s a caller who is not admin nor pastor may count.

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
  -- Every link the caller may read (S3 needs the ones outside the filas too).
  with todo as materialized (
    select x.lider_id, x.dirigido_id, x.contexto, x.fila_id, x.fila_ids, x.fila_rango
    from public.uno_a_uno_supervision_cargos(v_caller, v_todo) x
  ),
  c as materialized (
    select x.lider_id, x.dirigido_id, x.contexto, x.fila_id as fila, x.fila_ids as ids, x.fila_rango as nivel
    from todo x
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
    where (v_todo or not o.por_linea_pastor)
      -- S3: for a caller who is not admin nor pastor, a dirigido led by this
      -- leader today through an área of the caller's chain, or none led by
      -- them today at all (the history stays).
      and (v_todo
           or exists (select 1 from public.uno_a_uno_personas pd
                        join c on c.lider_id = pl.usuario_id and c.dirigido_id = pd.usuario_id
                       where pd.uno_a_uno_id = o.id and pd.lado = 'dirigido')
           or not exists (select 1 from public.uno_a_uno_personas pd
                            join todo t on t.lider_id = pl.usuario_id and t.dirigido_id = pd.usuario_id
                           where pd.uno_a_uno_id = o.id and pd.lado = 'dirigido'))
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

-- ─── the panel of one fila, per área ────────────────────────────────
-- Latest body (20261204100000_uno_a_uno_supervision_cargos.sql) with the S3
-- rule on the 1:1s a caller who is not admin nor pastor may count.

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
      -- S3, as in uno_a_uno_supervision_lideres.
      and (v_todo
           or exists (select 1 from public.uno_a_uno_personas pd
                        join c on c.lider_id = pl.usuario_id and c.dirigido_id = pd.usuario_id
                       where pd.uno_a_uno_id = o.id and pd.lado = 'dirigido' and c.fila is not null)
           or not exists (select 1 from public.uno_a_uno_personas pd
                            join c on c.lider_id = pl.usuario_id and c.dirigido_id = pd.usuario_id
                           where pd.uno_a_uno_id = o.id and pd.lado = 'dirigido'))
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
                   where pe.uno_a_uno_id = o.id and pe.lado = 'lider' and pe.usuario_id in (select u.id from unidad u)
                     -- S3, as in candidatas.
                     and (v_todo
                          or exists (select 1 from public.uno_a_uno_personas pd
                                       join c on c.lider_id = pe.usuario_id and c.dirigido_id = pd.usuario_id
                                      where pd.uno_a_uno_id = o.id and pd.lado = 'dirigido' and c.fila is not null)
                          or not exists (select 1 from public.uno_a_uno_personas pd
                                           join c on c.lider_id = pe.usuario_id and c.dirigido_id = pd.usuario_id
                                          where pd.uno_a_uno_id = o.id and pd.lado = 'dirigido')))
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

-- ─── the 1:1s of the chain, per área ────────────────────────────────
-- Latest body (20261201110000_uno_a_uno_configuracion.sql) with the chain
-- per área and the S3 rule for a caller who is not admin nor pastor.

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
    select s.usuario_id, s.area
    from yo
    cross join lateral public.uno_a_uno_supervisados_por_area(yo.id) s
    where yo.id is not null
      and not yo.todo
  ),
  -- Who the leaders of the chain lead today, with the área (S3).
  ligados as materialized (
    select r.lider_id, r.dirigido_id, public.uno_a_uno_contexto_area(r.contexto) as area
    from public.uno_a_uno_relaciones() r
    where r.contexto <> 'Pastor'
      and r.lider_id in (select c.usuario_id from cadena c)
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
                    where p.uno_a_uno_id = o.id and p.lado = 'lider'
                      -- S3: a dirigido this leader leads today in that área, or none
                      -- led by them today at all (the history stays).
                      and (exists (select 1 from public.uno_a_uno_personas d
                                     join ligados l on l.lider_id = p.usuario_id and l.dirigido_id = d.usuario_id
                                    where d.uno_a_uno_id = o.id and d.lado = 'dirigido' and l.area = c.area)
                           or not exists (select 1 from public.uno_a_uno_personas d
                                            join ligados l on l.lider_id = p.usuario_id and l.dirigido_id = d.usuario_id
                                           where d.uno_a_uno_id = o.id and d.lado = 'dirigido'))))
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

-- ─── supervisa only inside one área ─────────────────────────────────
-- Latest body (20261201110000_uno_a_uno_configuracion.sql): a dirigido counts
-- when they lead someone through the same área the caller leads them in.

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
                                 cross join lateral unnest(d.contextos) as dc(contexto)
                                 -- S2: they lead someone in the área the caller leads them in.
                                 join (select distinct r.lider_id, public.uno_a_uno_contexto_area(r.contexto) as area
                                         from public.uno_a_uno_relaciones() r
                                        where r.contexto <> 'Pastor') l
                                   on l.lider_id = d.usuario_id
                                  and l.area = public.uno_a_uno_contexto_area(dc.contexto)
                                 where yo.id is not null)),
    'participa', exists (select 1 from public.uno_a_uno_personas p join yo on p.usuario_id = yo.id)
  );
$$;

comment on function public.uno_a_uno_acceso() is
  'Whether the caller leads someone, supervises a chain with 1:1s (or is admin/pastor) and takes part in any 1:1.';

revoke all on function public.uno_a_uno_acceso() from public, anon;
grant execute on function public.uno_a_uno_acceso() to authenticated, service_role;
