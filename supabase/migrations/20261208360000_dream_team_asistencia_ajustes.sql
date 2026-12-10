-- Adjustments before the PR of odd/tasks/dream-team-asistencia.md (L8 a, b, d):
-- a light access fact for the menu, the extras' candidates from the database
-- and the uncovered-turnos count for the polled Pendientes counter.
--
-- WHAT
--   For authenticated (owner's rights, empty search_path, STABLE):
--   1. dream_team_asistencia_puede_pasar_alguna() -> boolean (L8 a)
--      Whether the caller (ninos_usuario_actual()) may take attendance in some
--      área: some active equipo outside the Niños / Estudiantes ones
--      (dream_team_asistencia_propias) where dream_team_puede_pasar_asistencia
--      (T1) holds, i.e. the equipo or an ancestor carries one of the caller's
--      active dream_team.direct, .director.coordinate, .coordinate or
--      .org.manage grants (a NULL scope reaches every equipo) or a
--      designation (dream_team_asistencia_designados) of the caller. As the
--      helper, the ancestors count active or not: a grant or designation on
--      an inactive área reaches its active sub-áreas, which marcables lists
--      as their own roots and candidatos / marcar accept. False without
--      session.
--      It equals exists (select 1 from dream_team_asistencia_marcables())
--      except for the turnos and dates: marcables also needs an active
--      servicio of the área assigned to an active turno that happens today or
--      in the last 14 days. An área whose servers have no turno (or none that
--      happened in the window) answers true here and the attendance page shows
--      an empty picker. It walks down from the caller's grants and
--      designations instead of evaluating the helper per equipo, and reads
--      the propias only when the caller has some of them.
--   2. dream_team_asistencia_candidatos(p_equipo) -> table (servicio_id,
--      persona_id, nombre, apellido, subarea_id, subarea) (L8 b)
--      The active servicios of dream_team_asistencia_equipos(p_equipo) (the
--      active subtree of the área without the Niños / Estudiantes equipos):
--      exactly the servicios dream_team_asistencia_marcar accepts as an extra,
--      with the person's name and the servicio's equipo (sub-área). By
--      nombre, apellido. For whoever passes dream_team_puede_pasar_asistencia
--      (p_equipo): a designee without capabilities, whom RLS on
--      dream_team_servicios shows nothing, gets them too. A Niños /
--      Estudiantes or inactive área returns no row (marcar refuses it).
--      Errors: 42501 'sin_autoridad' (no session, NULL or unknown área, or
--      the helper says no).
--   3. dream_team_cobertura_urgentes() -> integer (L8 d)
--      The urgentes_turnos of dream_team_cobertura_resumen() (S6: the
--      occurrences in hoy .. hoy + 6 of the área's turnos below their
--      minimum) without the rest of the coverage (the absences of the last
--      turno). 0 without session or scope.
--   Internal (no EXECUTE for PUBLIC, anon or authenticated), shared by the
--   two coverage functions so their count cannot diverge:
--     dream_team_cobertura_equipos() -> table (area_id, area, equipo_id,
--       equipo): the caller's coverage scope (20261208350000, unchanged: the
--       dream_team_pendientes_filas scope minus the propias), each equipo
--       under its área (the top-most equipo of the scope).
--     dream_team_cobertura_sin_cubrir(p_equipos uuid[]) -> table (equipo_id,
--       turno_id, turno, hora, fecha, esperados, minimo, faltan): the
--       occurrences below the minimum of those equipos' turnos (20261208350000,
--       unchanged).
--   dream_team_cobertura_resumen() is replaced to read both helpers instead
--   of its own copies of the same CTEs; its output does not change.
--
-- Blast radius: five new functions and the body of
-- dream_team_cobertura_resumen (same signature, privileges and output). No
-- table, policy or privilege of a table changes.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.dream_team_cobertura_urgentes(),
--     public.dream_team_asistencia_candidatos(uuid),
--     public.dream_team_asistencia_puede_pasar_alguna();
--   re-run the body of dream_team_cobertura_resumen() from
--   20261208350000_dream_team_cobertura.sql, then
--   DROP FUNCTION IF EXISTS public.dream_team_cobertura_sin_cubrir(uuid[]),
--     public.dream_team_cobertura_equipos();

-- ── 1. light access fact (L8 a) ──────────────────────────────────────

create or replace function public.dream_team_asistencia_puede_pasar_alguna()
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_yo uuid := public.ninos_usuario_actual();
  v_alguna boolean;
  v_todo boolean;
begin
  if v_yo is null then
    return false;
  end if;

  -- The grants dream_team_puede_pasar_asistencia reads; a NULL scope reaches every equipo.
  select count(*) > 0, coalesce(bool_or(g.scope_id is null), false)
    into v_alguna, v_todo
    from public.dream_team_capability_grants g
   where g.persona_id = v_yo
     and g.revoked_at is null
     and g.capability_key in ('dream_team.direct', 'dream_team.director.coordinate',
                              'dream_team.coordinate', 'dream_team.org.manage');

  -- Neither a grant nor a designation: no, without reading the propias.
  if not v_alguna
     and not exists (select 1 from public.dream_team_asistencia_designados d where d.usuario_id = v_yo) then
    return false;
  end if;

  return exists (
    with recursive
    semillas as (
      select e.id
        from public.dream_team_capability_grants g
        join public.dream_team_equipos e on e.id::text = g.scope_id
       where g.persona_id = v_yo
         and g.revoked_at is null
         and g.capability_key in ('dream_team.direct', 'dream_team.director.coordinate',
                                  'dream_team.coordinate', 'dream_team.org.manage')
      union
      select d.equipo_id from public.dream_team_asistencia_designados d where d.usuario_id = v_yo
    ),
    -- An equipo qualifies when it or an ancestor (up to 16 levels, active or not: the helper's walk) is a seed;
    -- only the equipo itself must be active.
    arbol as (
      select s.id, 1 as profundidad from semillas s
      union all
      select h.id, a.profundidad + 1
        from public.dream_team_equipos h
        join arbol a on h.parent_equipo_id = a.id
       where a.profundidad < 16
    )
    select 1
      from public.dream_team_equipos e
     where e.activo
       and (v_todo or e.id in (select a.id from arbol a))
       and e.id not in (select p.equipo_id from public.dream_team_asistencia_propias() p)
  );
end;
$$;

comment on function public.dream_team_asistencia_puede_pasar_alguna() is
  'Whether the caller may take attendance in some active área outside Niños / Estudiantes '
  '(dream_team_puede_pasar_asistencia somewhere): exists(dream_team_asistencia_marcables()) without the '
  'turnos and dates, so an área with no turno in the window answers true. For the menu.';

revoke all on function public.dream_team_asistencia_puede_pasar_alguna() from public, anon;
grant execute on function public.dream_team_asistencia_puede_pasar_alguna() to authenticated;

-- ── 2. extras' candidates (L8 b) ─────────────────────────────────────

create or replace function public.dream_team_asistencia_candidatos(p_equipo uuid)
returns table (
  servicio_id uuid,
  persona_id uuid,
  nombre text,
  apellido text,
  subarea_id uuid,
  subarea text
)
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_actor uuid := public.ninos_usuario_actual();
begin
  if v_actor is null or p_equipo is null
     or not public.dream_team_puede_pasar_asistencia(p_equipo, v_actor) then
    raise exception 'sin_autoridad' using errcode = '42501',
      hint = 'Solo la dirección, la coordinación del área o quien ellas designen pasa asistencia.';
  end if;

  return query
    select sv.id, sv.persona_id, u.nombre::text, u.apellido::text, sv.equipo_id, e.label
      from public.dream_team_asistencia_equipos(p_equipo) q
      join public.dream_team_servicios sv on sv.equipo_id = q.equipo_id and sv.estado = 'activo'
      join public.usuarios u on u.id = sv.persona_id
      join public.dream_team_equipos e on e.id = sv.equipo_id
     order by u.nombre, u.apellido, sv.id;
end;
$$;

comment on function public.dream_team_asistencia_candidatos(uuid) is
  'The active servicios of the área''s active subtree without Niños / Estudiantes (who may be marked as an '
  'extra), with the person''s name and the sub-área. Who may take attendance there. Errors: sin_autoridad.';

revoke all on function public.dream_team_asistencia_candidatos(uuid) from public, anon;
grant execute on function public.dream_team_asistencia_candidatos(uuid) to authenticated;

-- ── 3. coverage helpers (internal) ───────────────────────────────────

-- The caller's coverage scope, each equipo under its área (20261208350000).
create or replace function public.dream_team_cobertura_equipos()
returns table (area_id uuid, area text, equipo_id uuid, equipo text)
language sql
stable
security definer
set search_path to ''
as $$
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
     where auth.uid() is not null
       and e.activo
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
  )
  select b.area_id, b.area, b.id, b.label from bajo b
$$;

comment on function public.dream_team_cobertura_equipos() is
  'The caller''s Dream Team coverage scope (the dream_team_pendientes scope without Niños / Estudiantes), each '
  'equipo under its área. Shared by dream_team_cobertura_resumen and _urgentes. Internal.';

revoke all on function public.dream_team_cobertura_equipos() from public, anon, authenticated;

-- The occurrences in hoy .. hoy + 6 of the equipos' turnos below their minimum (20261208350000).
create or replace function public.dream_team_cobertura_sin_cubrir(p_equipos uuid[])
returns table (
  equipo_id uuid,
  turno_id uuid,
  turno text,
  hora time,
  fecha date,
  esperados integer,
  minimo integer,
  faltan integer
)
language sql
stable
security definer
set search_path to ''
as $$
  select et.equipo_id, t.id, t.nombre,
         coalesce((select f.hora from public.dream_team_turno_fechas f
                    where f.turno_id = t.id and f.fecha = d.fecha), t.hora),
         d.fecha, x.esperados, et.min_servidores, et.min_servidores - x.esperados
    from public.dream_team_equipo_turnos et
    join public.dream_team_turnos t on t.id = et.turno_id and t.activo
    cross join lateral (select public.ninos_hoy() + g as fecha from generate_series(0, 6) as g) d
    cross join lateral (select count(*)::integer as esperados
                          from public.dream_team_asistencia_esperados(et.equipo_id, t.id, d.fecha) e) x
   where et.equipo_id = any(p_equipos)
     and et.min_servidores > 0
     and public.dream_team_turno_activo_en(t.id, d.fecha)
     and x.esperados < et.min_servidores
$$;

comment on function public.dream_team_cobertura_sin_cubrir(uuid[]) is
  'S6: the occurrences in hoy .. hoy + 6 of the equipos'' turnos (dream_team_equipo_turnos with a minimum) '
  'with fewer expected servers than the minimum. Shared by dream_team_cobertura_resumen and _urgentes. Internal.';

revoke all on function public.dream_team_cobertura_sin_cubrir(uuid[]) from public, anon, authenticated;

-- ── 4. the coverage summary, on the helpers (same output) ────────────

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

  with
  bajo as materialized (
    select c.area_id, c.area, c.equipo_id as id, c.equipo as label
      from public.dream_team_cobertura_equipos() c
  ),
  -- ── turnos below their minimum, hoy .. hoy + 6 ──
  sin_cubrir as materialized (
    select b.area_id, b.area, b.id as subarea_id, b.label as subarea, s.turno_id, s.turno, s.hora, s.fecha,
           s.esperados, s.minimo, s.faltan
      from public.dream_team_cobertura_sin_cubrir((select array_agg(x.id) from bajo x)) s
      join bajo b on b.id = s.equipo_id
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
   where exists (select 1 from bajo);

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

-- ── 5. the counter's count (L8 d) ────────────────────────────────────

create or replace function public.dream_team_cobertura_urgentes()
returns integer
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if auth.uid() is null then
    return 0;
  end if;

  return (select count(*)::integer
            from public.dream_team_cobertura_sin_cubrir(
                   (select array_agg(c.equipo_id) from public.dream_team_cobertura_equipos() c)) s);
end;
$$;

comment on function public.dream_team_cobertura_urgentes() is
  'S6: the urgentes_turnos of dream_team_cobertura_resumen() (the caller''s uncovered turno occurrences in '
  'hoy .. hoy + 6) without the rest of the coverage, for the Pendientes counter. 0 without session or scope.';

revoke all on function public.dream_team_cobertura_urgentes() from public, anon;
grant execute on function public.dream_team_cobertura_urgentes() to authenticated;
