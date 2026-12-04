-- The leader panel of «Supervisión» (feature "uno-a-uno", task T13j).
--
-- What:
--   uno_a_uno_supervision_lider(p_lider, p_dias)  new: for ONE leader row the
--                                                  caller supervises, who
--                                                  leads it, the people of
--                                                  its first line with their
--                                                  last realizado 1:1 with it
--                                                  and their acuerdos
--                                                  pendientes / vencidos, and
--                                                  the acuerdos cumplidos of
--                                                  the period against those
--                                                  that were due in it
--
-- Why: odd/tasks/uno-a-uno.md, T13 (S13.26, S13.3, S13.7, S13.24) and the
-- approved design 08 (design/uno-a-uno-acuerdos/08-supervision-escritorio):
-- «A quién acompaña · n», «lo lidera X» and «Acuerdos cumplidos» need data no
-- function returned.
--
-- Who may read it: exactly the rows of uno_a_uno_supervision_lideres. Admin
-- and pastor read every leader; anyone else only a leader in their chain
-- (uno_a_uno_supervisados_de, which never follows a 'Pastor' row). Never the
-- caller nor the caller's spouse, and only someone who leads somebody (for a
-- caller who is not admin nor pastor, through a row that is not 'Pastor').
-- A couple who lead the same thing is one row there, so it is one unit here:
-- p_lider's spouse joins when the spouse is also a row the caller may read
-- and both lead through a same context; either spouse gives the same result.
-- Anything else (a peer, a member, a stranger, an unknown id, null, no
-- session) returns no row, never an error that would confirm someone exists.
--
-- What it gives, never more:
--   lideres     who leads the unit ({id, nombre, apellido}), among those the
--               caller may know: admin and pastor, everybody who leads it;
--               anyone else, the caller and the people of the caller's chain
--               who lead it, never through a 'Pastor' row. A leader outside
--               the caller's chain (a GDV leader of another branch) is not
--               named.
--   personas    the unit's first line exactly as its row counts it in
--               uno_a_uno_supervision_lideres (dirigidos): the people
--               uno_a_uno_relaciones gives for the unit's people, with the
--               same 'Pastor' rule (for a caller who is not admin nor pastor
--               the 'Pastor' contexts are dropped and a person reached only
--               through them is left out). So the list and «Su primera línea»
--               agree and the panel names nobody Supervisión never showed:
--               the miembros of The Living Room, which uno_a_uno_dirigidos_de
--               has and uno_a_uno_relaciones does not (R3-005), are not
--               listed. A couple who are both in it is one entry
--               ({personas, contextos, ultimo_realizado, acuerdos_pendientes,
--               acuerdos_vencidos}). ultimo_realizado is the last
--               realizado 1:1 with the unit on the leader side and someone of
--               the entry on the dirigido side; the acuerdos are those of the
--               same 1:1s (pendientes include the vencidos; vencido =
--               pendiente with a fecha_limite before today in Caracas, as in
--               uno_a_uno_supervision_lideres). Oldest last 1:1 first, «never»
--               before every date.
--   acuerdos_vencian    the acuerdos of the unit's 1:1s (any dirigido) whose
--                       fecha_limite fell in the last p_dias days, today not
--                       included ([today - p_dias, today)), descartados left
--                       out
--   acuerdos_cumplidos  how many of those are cumplido
-- For a caller who is not admin nor pastor every 1:1 born through the pastor
-- line (por_linea_pastor, S13.24) is left out of every date and count, as in
-- uno_a_uno_supervision_lideres. Never a resumen, nota privada, celebración,
-- motivo nor acuerdo text: the panel shows only the texts the tab already
-- reads through uno_a_uno_supervision.
--
-- Data safety: one new function, read-only (stable); no table, column, row or
-- existing function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.uno_a_uno_supervision_lider(uuid, integer);

create or replace function public.uno_a_uno_supervision_lider(p_lider uuid, p_dias integer default 30)
returns table (
  lideres jsonb,
  personas jsonb,
  acuerdos_cumplidos integer,
  acuerdos_vencian integer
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
  v_pareja uuid;
  v_hoy date := (now() at time zone 'America/Caracas')::date;
begin
  if p_dias is null or p_dias < 1 or p_dias > 366 then
    raise exception 'El período debe estar entre 1 y 366 días.' using errcode = '22023';
  end if;
  if v_caller is null or p_lider is null then
    return;
  end if;
  v_todo := public.es_admin_o_pastor(auth.uid());
  v_conyuge := public.talleres_conyuge_unico(v_caller);
  v_pareja := public.talleres_conyuge_unico(p_lider);

  return query
  with rel as materialized (
    select r.lider_id, r.dirigido_id, r.contexto from public.uno_a_uno_relaciones() r
    where v_todo or r.contexto <> 'Pastor'
  ),
  cadena as materialized (
    select s.usuario_id from public.uno_a_uno_supervisados_de(v_caller) s
    where not v_todo
  ),
  -- p_lider and their spouse when each is a row of uno_a_uno_supervision_lideres for the caller.
  filas as (
    select distinct r.lider_id as id
    from rel r
    where r.lider_id in (p_lider, v_pareja)
      and r.lider_id <> v_caller
      and r.lider_id is distinct from v_conyuge
      and (v_todo or r.lider_id in (select c.usuario_id from cadena c))
  ),
  -- The row: p_lider, with the spouse when both lead through a same context (T11).
  unidad as materialized (
    select f.id from filas f where f.id = p_lider
    union
    select f.id
    from filas f
    where f.id = v_pareja
      and exists (select 1 from filas f2 where f2.id = p_lider)
      and exists (select 1 from rel a join rel b on b.contexto = a.contexto
                   where a.lider_id = p_lider and b.lider_id = v_pareja)
  ),
  -- The 1:1s the row leads that the caller may count.
  suyos as materialized (
    select o.id, o.estado, o.fecha_hora
    from public.uno_a_uno o
    where exists (select 1 from public.uno_a_uno_personas pe
                   where pe.uno_a_uno_id = o.id and pe.lado = 'lider' and pe.usuario_id in (select u.id from unidad u))
      and (v_todo or not o.por_linea_pastor)
  ),
  -- The people the row counts as «Su primera línea» (rel already applies the 'Pastor' rule).
  linea as (
    select r.dirigido_id as usuario_id, array_agg(distinct r.contexto order by r.contexto) as contextos
    from rel r
    where r.lider_id in (select u.id from unidad u)
    group by r.dirigido_id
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
           (select array_agg(distinct c.contexto order by c.contexto)
              from grupos g2
              cross join lateral unnest(g2.contextos) as c(contexto)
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
  quien_lidera as (
    select distinct r.lider_id
    from rel r
    where r.dirigido_id in (select u.id from unidad u)
      and r.lider_id not in (select u.id from unidad u)
      and (v_todo or r.lider_id = v_caller or r.lider_id in (select c.usuario_id from cadena c))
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
         pr.vencian::integer
  from periodo pr
  where exists (select 1 from unidad);
end;
$$;

comment on function public.uno_a_uno_supervision_lider(uuid, integer) is
  'The panel of one leader row of the caller''s supervision (the rows of uno_a_uno_supervision_lideres; nothing otherwise): who leads it among those the caller may know, its first line with each one''s last realizado 1:1 and acuerdos pendientes and vencidos, and the acuerdos cumplidos of the last p_dias days against those due in them. No text written in a 1:1.';

revoke all on function public.uno_a_uno_supervision_lider(uuid, integer) from public, anon;
grant execute on function public.uno_a_uno_supervision_lider(uuid, integer) to authenticated, service_role;
