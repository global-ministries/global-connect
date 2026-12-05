-- =============================================================================
-- 1:1 supervision: a 1:1 two spouses held together counts in each one's own
-- fila (odd/tasks/uno-a-uno.md, T13m, S13.30)
-- =============================================================================
-- Changes only the attribution of a 1:1 inside a group of filas that share a
-- person (a couple fila and the own filas of its two people), in
-- uno_a_uno_supervision_lideres and uno_a_uno_supervision_lider:
--   * both spouses took part and the couple fila leads someone of its dirigido
--     side: once, in the couple fila;
--   * otherwise the fila chosen as before (one that leads someone of its
--     dirigido side, then one whose people all took part, then the highest
--     rango, then fila_id) and, when that fila is a person's own fila, also
--     every other own fila of the group that leads someone of its dirigido
--     side: a 1:1 José and Maria Laura held together with someone each leads
--     by their own cargo counts in both own filas (before: only in the fila of
--     higher rango).
-- uno_a_uno_supervision_lideres also returns, last, acuerdos_vencidos_ids:
-- the ids of the overdue acuerdos each fila counts (ids only, empty when
-- none), so the totals of «Supervisión» count each acuerdo once even when two
-- filas count it (S13.31). The return type changes, so the function is
-- dropped first. Arguments, who may see what and grants do not change.

drop function if exists public.uno_a_uno_supervision_lideres(integer);

create function public.uno_a_uno_supervision_lideres(p_dias integer default 30)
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
  fila_id text,
  acuerdos_vencidos_ids uuid[]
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
    select r.id, r.estado, r.fecha_hora, r.fila
    from (
      select ca.id, ca.estado, ca.fecha_hora, ca.fila, ca.n, k.lleva,
             row_number() over w as rn,
             first_value(ca.n) over w as n_primera,
             bool_or(ca.n = 2 and k.lleva and k.completa) over (partition by ca.id, ca.grupo) as pareja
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
      window w as (partition by ca.id, ca.grupo
                   order by k.lleva desc, (k.lleva or k.completa) desc, ca.nivel, ca.fila)
    ) r
    where case when r.pareja then r.n = 2 and r.lleva
               else r.rn = 1 or (r.n = 1 and r.lleva and r.n_primera = 1) end
  ),
  cuentas as (
    select a.fila,
           count(*) filter (where a.estado = 'realizado' and a.fecha_hora >= now() - make_interval(days => p_dias)) as hechos,
           count(*) filter (where a.estado = 'agendado' and a.fecha_hora >= now()) as por_hacer,
           max(a.fecha_hora) filter (where a.estado = 'realizado') as ultimo
    from atribuidos a
    group by a.fila
  ),
  -- The acuerdos of those same 1:1s, each once; the ids of the overdue ones.
  acuerdos_fila as (
    select a.fila,
           count(*) filter (where ac.estado = 'pendiente') as pendientes,
           count(*) filter (where ac.estado = 'pendiente' and ac.fecha_limite < v_hoy) as vencidos,
           array_agg(ac.id order by ac.id) filter (where ac.estado = 'pendiente' and ac.fecha_limite < v_hoy) as vencidos_ids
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
         f.fila,
         coalesce(ag.vencidos_ids, '{}'::uuid[])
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
  'Per cargo of the caller''s chain (admin and pastor: every leader), one row (fila): a person, or a couple in what they lead together, with the dirigidos of its contexts, realizados in p_dias, agendados, último realizado, places, its people, its highest role (rango 0 pastor to 4, rol), ordered by rango, its acuerdos pendientes and vencidos, the expected days, whether it is behind, its fila_id and the ids of its overdue acuerdos. A 1:1 counts once among the filas that share a person, except that a 1:1 held together counts in each own fila that leads its dirigido.';

revoke all on function public.uno_a_uno_supervision_lideres(integer) from public, anon;
grant execute on function public.uno_a_uno_supervision_lideres(integer) to authenticated, service_role;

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
    select r.id, r.estado, r.fecha_hora, r.fila
    from (
      select ca.id, ca.estado, ca.fecha_hora, ca.fila, ca.n, k.lleva,
             row_number() over w as rn,
             first_value(ca.n) over w as n_primera,
             bool_or(ca.n = 2 and k.lleva and k.completa) over (partition by ca.id, ca.grupo) as pareja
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
      window w as (partition by ca.id, ca.grupo
                   order by k.lleva desc, (k.lleva or k.completa) desc, ca.nivel, ca.fila)
    ) r
    where case when r.pareja then r.n = 2 and r.lleva
               else r.rn = 1 or (r.n = 1 and r.lleva and r.n_primera = 1) end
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
