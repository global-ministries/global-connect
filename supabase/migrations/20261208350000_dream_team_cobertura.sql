-- T3 (odd/tasks/dream-team-asistencia.md, S6, S7) — coverage summary of
-- the Dream Team áreas a director or coordinator follows: turnos below their
-- minimum in the next 7 days, who missed the last turno, both per sub-área,
-- and the urgent count for the Pendientes counter.
--
-- WHAT
--   For authenticated (owner's rights, empty search_path, STABLE):
--     dream_team_cobertura_resumen() -> jsonb
--       '{}' without session or without scope. Otherwise:
--       {turnos_sin_cubrir, faltas_ultimo_turno, por_subarea, urgentes_turnos}
--       turnos_sin_cubrir: one entry per área's turno (a dream_team_equipo_
--         turnos row with min_servidores > 0, active turno) and each date of
--         hoy .. hoy + 6 it happens on (dream_team_turno_activo_en) whose
--         expected servers (T2's dream_team_asistencia_esperados: assigned,
--         due per frecuencia / fecha_ancla or chosen for the planned date,
--         started, not on a blocked date) are fewer than the minimum:
--         {area_id, area, subarea_id, subarea, turno_id, turno, hora, fecha,
--          esperados, minimo, faltan}; faltan = minimo - esperados > 0.
--         subarea = the equipo holding the minimum, area = its top-most
--         equipo in the caller's scope (they are the same node when the
--         minimum is on the área itself). hora = the planned date's hora when
--         set, else the turno's. Order: fecha, hora, area, subarea, turno.
--       faltas_ultimo_turno: for each área (top-most equipo of the scope) and
--         each turno its active servers are assigned to (the T2 rule), the
--         most recent past occurrence within the 14-day window (hoy - 14 ..
--         hoy; today only once its hora passed, Caracas time) with at least
--         one server whose estado_efectivo (T2) is ausente:
--         {area_id, area, turno_id, turno, hora, fecha, ausentes,
--          personas: [{persona_id, nombre, apellido, subarea_id, subarea}]}.
--         T2 semantics: the mark first; unmarked after the window would read
--         ausente, but the last occurrence is always inside the window, where
--         unmarked is not counted yet; a DPS notice reads justificado and a
--         mark wins over it. So only 'ausente' marks of the área's servicios
--         (expected or extras) count. Older occurrences are not reported.
--         Order: fecha desc, hora, area, turno; personas by subarea, nombre,
--         apellido.
--       por_subarea: per equipo of the scope with something to report:
--         {area_id, area, subarea_id, subarea, turnos_sin_cubrir, faltas}
--         turnos_sin_cubrir = its entries above; faltas = absences of servers
--         of that equipo in faltas_ultimo_turno. Order: turnos_sin_cubrir
--         desc, faltas desc, subarea.
--       urgentes_turnos = the number of turnos_sin_cubrir entries (S6: they
--         add to the Pendientes counter as urgent).
--
-- Scope: the one of dream_team_pendientes_filas (20261106110000), copied:
-- the active equipos in the subtrees of the caller's active
-- dream_team.org.manage, director.coordinate, direct, coordinate or
-- metrics.read grants (scope_id NULL = every equipo), plus
-- dream_team_equipos_registrables(). Minus the Niños and Estudiantes equipos
-- (T2's dream_team_asistencia_propias): they have their own coverage screens.
-- An área = an equipo of that set whose parent is not in it. Names only leave
-- for servers of equipos inside the set (counts of expected servers are those
-- of dream_team_asistencia_esperados for the equipo holding the minimum).
--
-- Blast radius: one new read-only function. No table, policy or existing
-- function changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.dream_team_cobertura_resumen();

create or replace function public.dream_team_cobertura_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_hoy date := public.ninos_hoy();
  v_ahora time := (now() at time zone 'America/Caracas')::time;
  v_resultado jsonb;
begin
  if auth.uid() is null then
    return '{}'::jsonb;
  end if;

  with recursive
  actor as (
    select u.id from public.usuarios u where u.auth_id = auth.uid()
  ),
  grants as materialized (
    select g.scope_id
      from public.dream_team_capability_grants g
     where g.persona_id = (select a.id from actor a)
       and g.revoked_at is null
       and g.capability_key in ('dream_team.org.manage', 'dream_team.director.coordinate', 'dream_team.direct',
                                'dream_team.coordinate', 'dream_team.metrics.read')
  ),
  -- Every equipo and whether a grant reaches it (dream_team_pendientes_filas).
  arbol as (
    select e.id,
           exists (select 1 from grants g where g.scope_id is null or g.scope_id = e.id::text) as alcanza,
           0 as profundidad
      from public.dream_team_equipos e
     where e.parent_equipo_id is null
    union all
    select h.id,
           a.alcanza or exists (select 1 from grants g where g.scope_id = h.id::text),
           a.profundidad + 1
      from public.dream_team_equipos h
      join arbol a on h.parent_equipo_id = a.id
     where a.profundidad < 16
  ),
  alcance as materialized (
    select e.id, e.label, e.parent_equipo_id
      from arbol a
      join public.dream_team_equipos e on e.id = a.id
     where e.activo
       and (a.alcanza or e.id in (select r.equipo_id from public.dream_team_equipos_registrables() r))
       and e.id not in (select p.equipo_id from public.dream_team_asistencia_propias() p)
  ),
  -- Each equipo of the scope under its área (the top-most equipo of the scope).
  bajo as (
    select a.id as area_id, a.label as area, a.id, a.label, 0 as profundidad
      from alcance a
     where a.parent_equipo_id is null
        or a.parent_equipo_id not in (select x.id from alcance x)
    union all
    select b.area_id, b.area, a.id, a.label, b.profundidad + 1
      from alcance a
      join bajo b on a.parent_equipo_id = b.id
     where b.profundidad < 16
  ),
  -- ── turnos below their minimum, hoy .. hoy + 6 ──
  sin_cubrir as materialized (
    select b.area_id, b.area, b.id as subarea_id, b.label as subarea, t.id as turno_id, t.nombre as turno,
           coalesce((select f.hora from public.dream_team_turno_fechas f
                      where f.turno_id = t.id and f.fecha = d.fecha), t.hora) as hora,
           d.fecha, x.esperados, et.min_servidores as minimo, et.min_servidores - x.esperados as faltan
      from bajo b
      join public.dream_team_equipo_turnos et on et.equipo_id = b.id and et.min_servidores > 0
      join public.dream_team_turnos t on t.id = et.turno_id and t.activo
      cross join lateral (select v_hoy + g as fecha from generate_series(0, 6) as g) d
      cross join lateral (select count(*)::integer as esperados
                            from public.dream_team_asistencia_esperados(b.id, t.id, d.fecha) e) x
     where public.dream_team_turno_activo_en(t.id, d.fecha)
       and x.esperados < et.min_servidores
  ),
  -- ── the last past occurrence of each turno of each área ──
  turnos_area as (
    select distinct b.area_id, b.area, st.turno_id
      from bajo b
      join public.dream_team_servicios sv on sv.equipo_id = b.id and sv.estado = 'activo'
      join public.dream_team_servicio_turnos st on st.servicio_id = sv.id
  ),
  ultimos as (
    select ta.area_id, ta.area, t.id as turno_id, t.nombre as turno, u.fecha,
           coalesce((select f.hora from public.dream_team_turno_fechas f
                      where f.turno_id = t.id and f.fecha = u.fecha), t.hora) as hora
      from turnos_area ta
      join public.dream_team_turnos t on t.id = ta.turno_id and t.activo
      cross join lateral (
        select max(v_hoy - g) as fecha
          from generate_series(0, 14) as g
         where public.dream_team_turno_activo_en(t.id, v_hoy - g)
           and (g > 0
                or coalesce((select f.hora from public.dream_team_turno_fechas f
                              where f.turno_id = t.id and f.fecha = v_hoy), t.hora) <= v_ahora)
      ) u
     where u.fecha is not null
  ),
  ausentes as materialized (
    select u.area_id, u.turno_id, u.fecha, sv.persona_id, us.nombre::text as nombre, us.apellido::text as apellido,
           b.id as subarea_id, b.label as subarea
      from ultimos u
      join bajo b on b.area_id = u.area_id
      join public.dream_team_servicios sv on sv.equipo_id = b.id
      join public.dream_team_asistencias a
        on a.servicio_id = sv.id and a.turno_id = u.turno_id and a.fecha = u.fecha and a.estado = 'ausente'
      join public.usuarios us on us.id = sv.persona_id
  ),
  faltas as (
    select u.area_id, u.area, u.turno_id, u.turno, u.hora, u.fecha,
           count(*)::integer as ausentes,
           jsonb_agg(jsonb_build_object('persona_id', x.persona_id, 'nombre', x.nombre, 'apellido', x.apellido,
                                        'subarea_id', x.subarea_id, 'subarea', x.subarea)
                     order by x.subarea, x.nombre, x.apellido, x.persona_id) as personas
      from ultimos u
      join ausentes x on x.area_id = u.area_id and x.turno_id = u.turno_id and x.fecha = u.fecha
     group by u.area_id, u.area, u.turno_id, u.turno, u.hora, u.fecha
  ),
  subareas as (
    select b.area_id, b.area, b.id as subarea_id, b.label as subarea,
           (select count(*) from sin_cubrir s where s.subarea_id = b.id)::integer as turnos_sin_cubrir,
           (select count(*) from ausentes x where x.subarea_id = b.id)::integer as faltas
      from bajo b
  )
  select jsonb_build_object(
           'turnos_sin_cubrir', coalesce((
              select jsonb_agg(jsonb_build_object(
                       'area_id', s.area_id, 'area', s.area, 'subarea_id', s.subarea_id, 'subarea', s.subarea,
                       'turno_id', s.turno_id, 'turno', s.turno, 'hora', s.hora, 'fecha', s.fecha,
                       'esperados', s.esperados, 'minimo', s.minimo, 'faltan', s.faltan)
                     order by s.fecha, s.hora, s.area, s.subarea, s.turno, s.subarea_id, s.turno_id)
                from sin_cubrir s), '[]'::jsonb),
           'faltas_ultimo_turno', coalesce((
              select jsonb_agg(jsonb_build_object(
                       'area_id', f.area_id, 'area', f.area, 'turno_id', f.turno_id, 'turno', f.turno,
                       'hora', f.hora, 'fecha', f.fecha, 'ausentes', f.ausentes, 'personas', f.personas)
                     order by f.fecha desc, f.hora, f.area, f.turno, f.area_id, f.turno_id)
                from faltas f), '[]'::jsonb),
           'por_subarea', coalesce((
              select jsonb_agg(jsonb_build_object(
                       'area_id', s.area_id, 'area', s.area, 'subarea_id', s.subarea_id, 'subarea', s.subarea,
                       'turnos_sin_cubrir', s.turnos_sin_cubrir, 'faltas', s.faltas)
                     order by s.turnos_sin_cubrir desc, s.faltas desc, s.subarea, s.subarea_id)
                from subareas s
               where s.turnos_sin_cubrir > 0 or s.faltas > 0), '[]'::jsonb),
           'urgentes_turnos', (select count(*) from sin_cubrir)::integer)
    into v_resultado
   where exists (select 1 from alcance);

  return coalesce(v_resultado, '{}'::jsonb);
end;
$$;

comment on function public.dream_team_cobertura_resumen() is
  'S6/S7: coverage of the caller''s Dream Team áreas (the dream_team_pendientes scope, without Niños and '
  'Estudiantes): turnos_sin_cubrir (occurrences in hoy .. hoy + 6 with fewer expected servers than the '
  'minimum: faltan), faltas_ultimo_turno (the ausentes of each turno''s last past occurrence, with names), '
  'por_subarea and urgentes_turnos. ''{}'' without scope.';

revoke all on function public.dream_team_cobertura_resumen() from public, anon;
grant execute on function public.dream_team_cobertura_resumen() to authenticated;
