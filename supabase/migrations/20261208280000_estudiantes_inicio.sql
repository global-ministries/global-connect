-- Estudiantes on the home screen, per role (odd/tasks/ninos-estudiantes-rol.md,
-- T2, S5).
--
-- Why:
--   S5 the student sees "Tu grupo" (name, day, hour, place, adult leaders)
--      through a new own-only RPC. estudiantes_mis_grupos does not answer a
--      plain member: it lists only groups with estudiantes_nivel_grupo >= 1
--      (leader or higher), and for those it returns every leader's persona_id
--      and the member / visitor counts, more than a student may see.
--   S5 the leader, the entrenador / director de grupo and the coordinator see
--      on the home screen only counts and group names, never student names
--      ("nombres en el inicio solo si el usuario lo pide"); the names stay
--      in /estudiantes.
--
-- What (definer functions, empty search_path, fully qualified names):
--   1. estudiantes_grupo_horario(p_grupo_id) → jsonb, internal (no API role
--      runs it): [{nombre, dia_semana, hora}], the rule of
--      mis_hijos_estudiante (20261208240000): a group with its own day (The
--      Living Room) gives [{nombre: NULL, dia_semana, hora}]; otherwise the
--      weekly Dream Team turnos of its ámbito in its campus
--      (dream_team_turnos_del_equipo), by day, hour and name.
--   2. estudiantes_mi_grupo() → jsonb, only the caller's own memberships:
--        {grupos: [{id, nombre, subarea, zona, horario, lideres: [{nombre, apellido}]}]}
--      grupos = the caller's active memberships (miembro or visitante) in
--      active groups, by name. lideres = the current periods (hasta IS NULL)
--      of active servicios, names only. No other member, no phone, no count.
--      Errors: sin_autoridad (42501) without a person.
--   3. estudiantes_inicio_resumen() → jsonb, one key per role the caller
--      holds; '{}' without a person or without a role:
--        lidera (leads an active group: a current period of an active
--          servicio of the group's sub-área, as estudiantes_acceso):
--          [{grupo_id, nombre, horario, miembros, visitantes,
--            visitantes_por_confirmar}] per group they lead, by name.
--          miembros / visitantes: active memberships by estado.
--          visitantes_por_confirmar: active visitors with 3+ visits up to
--          today (sugerir_confirmar of estudiantes_grupo_lista, the visitors
--          estudiantes_confirmar_miembro is offered for).
--        subarea (sub-área level >= 2 somewhere, as estudiantes_acceso's
--          reportes):
--          {en_vivo: [{ambito_id, ambito, campus_id, campus, turno_id, turno,
--                      hora, fecha, grupos, presentes, ausentes, visitantes,
--                      sin_marcar}]
--             one per live view of today (estudiantes_vivo_opciones(1)), the
--             sums of estudiantes_en_vivo's per-group counts;
--           voluntarios: [{turno_id, turno, campus_id, hora, fecha, esperados,
--                          presentes}]
--             one per turno of today the caller may mark (the turnos of
--             estudiantes_voluntarios_turnos happening today), counted over
--             estudiantes_voluntarios_del_turno restricted to the equipos of
--             estudiantes_voluntarios_marcables, as
--             estudiantes_voluntarios_planilla shows them (never freezes);
--             [] for whoever may not open that planilla;
--           totales: [{subarea_id, subarea, ambito, campus_id, campus, grupos,
--                      miembros, visitantes}]
--             per sub-área and campus with level >= 2: active groups and
--             their active memberships by estado.}
--        coordinacion (level 3 somewhere, as estudiantes_acceso's gestiona):
--          {grupos_sin_lider: active groups with level 3 and no current
--             period of an active servicio,
--           promocion_pendiente: campuses where the caller may promote
--             (estudiantes_promocion_autoridad, the gate of
--             estudiantes_promocion_vista) and no promotion was applied in the
--             last 180 days (its bloqueado is false).}
--      Only counts, group / sub-área / ámbito / turno / campus names and ids:
--      no student name, no persona id.
--   EXECUTE on (2) and (3): authenticated only (not PUBLIC, not anon).
--
-- How: authority reuses estudiantes_nivel_en_campus, estudiantes_nivel_grupo
-- and the CTEs of estudiantes_acceso, estudiantes_vivo_opciones,
-- estudiantes_en_vivo, estudiantes_voluntarios_marcables and
-- estudiantes_promocion_autoridad; nothing is widened. A campus whose scale
-- is invalid counts as no pending promotion (the preview refuses it too).
--
-- Blast radius: three new read-only functions; no table, existing function,
-- policy or row changes.
--
-- Rollback:
--   drop function if exists public.estudiantes_inicio_resumen();
--   drop function if exists public.estudiantes_mi_grupo();
--   drop function if exists public.estudiantes_grupo_horario(uuid);

-- ── 1. the schedule of a group (internal) ────────────────────────────

create or replace function public.estudiantes_grupo_horario(p_grupo_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select case
    when g.dia_semana is not null then
      jsonb_build_array(jsonb_build_object('nombre', null, 'dia_semana', g.dia_semana, 'hora', g.hora))
    else (
      select coalesce(jsonb_agg(jsonb_build_object('nombre', t.nombre, 'dia_semana', t.dia_semana, 'hora', t.hora)
                                order by t.dia_semana, t.hora, t.nombre), '[]'::jsonb)
        from public.dream_team_turnos t
       where t.id in (select public.dream_team_turnos_del_equipo(g.ambito_id, g.campus_id))
         and t.tipo = 'semanal')
  end
    from public.estudiantes_grupos g
   where g.id = p_grupo_id
$$;

comment on function public.estudiantes_grupo_horario(uuid) is
  'Schedule of a group as [{nombre, dia_semana, hora}]: its own day and hour (The Living Room, nombre NULL) or the '
  'weekly turnos of its ámbito in its campus (rule of mis_hijos_estudiante). Internal.';

revoke all on function public.estudiantes_grupo_horario(uuid) from public, anon, authenticated;

-- ── 2. "Tu grupo" (S5, own only) ─────────────────────────────────────

create or replace function public.estudiantes_mi_grupo()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_yo uuid := public.ninos_usuario_actual();
begin
  if v_yo is null then
    raise exception 'sin_autoridad' using errcode = '42501';
  end if;

  return jsonb_build_object('grupos', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', g.id,
             'nombre', g.nombre,
             'subarea', s.label,
             'zona', g.zona,
             'horario', public.estudiantes_grupo_horario(g.id),
             'lideres', (
               select coalesce(jsonb_agg(jsonb_build_object('nombre', u.nombre, 'apellido', u.apellido)
                                         order by u.apellido, u.nombre, u.id), '[]'::jsonb)
                 from public.estudiantes_grupo_lideres gl
                 join public.dream_team_servicios sv on sv.id = gl.servicio_id
                 join public.usuarios u on u.id = sv.persona_id
                where gl.grupo_id = g.id and gl.hasta is null and sv.estado = 'activo'))
           order by g.nombre, g.id), '[]'::jsonb)
      from public.estudiantes_grupo_miembros m
      join public.estudiantes_grupos g on g.id = m.grupo_id
      join public.dream_team_equipos s on s.id = g.subarea_id
     where m.persona_id = v_yo and m.activo and g.activo));
end;
$$;

comment on function public.estudiantes_mi_grupo() is
  'The caller''s own active Estudiantes groups (S5 "Tu grupo"): {grupos: [{id, nombre, subarea, zona, horario, '
  'lideres: [{nombre, apellido}]}]}. No other member, phone or count. Errors: sin_autoridad.';

revoke all on function public.estudiantes_mi_grupo() from public, anon;
grant execute on function public.estudiantes_mi_grupo() to authenticated;

-- ── 3. the home summary per role (S5, counts only) ───────────────────

create or replace function public.estudiantes_inicio_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_yo uuid := public.ninos_usuario_actual();
  v_hoy date := public.ninos_hoy();
  v_res jsonb := '{}'::jsonb;
  v_lidera jsonb;
  v_nivel smallint;
  v_totales jsonb;
  v_en_vivo jsonb;
  v_voluntarios jsonb;
  v_sin_lider integer;
  v_promocion integer := 0;
  v_campus uuid;
begin
  if v_yo is null then
    return v_res;
  end if;

  -- Leader: the groups they lead (estudiantes_acceso's lider rule).
  select jsonb_agg(jsonb_build_object(
           'grupo_id', g.id,
           'nombre', g.nombre,
           'horario', public.estudiantes_grupo_horario(g.id),
           'miembros', k.miembros,
           'visitantes', k.visitantes,
           'visitantes_por_confirmar', k.por_confirmar)
         order by g.nombre, g.id)
    into v_lidera
    from public.estudiantes_grupos g
    cross join lateral (
      select count(*) filter (where m.estado = 'miembro')::integer as miembros,
             count(*) filter (where m.estado = 'visitante')::integer as visitantes,
             count(*) filter (where m.estado = 'visitante'
                                and public.estudiantes_visitas(g.id, m.persona_id, v_hoy) >= 3)::integer as por_confirmar
        from public.estudiantes_grupo_miembros m
       where m.grupo_id = g.id and m.activo
    ) k
   where g.activo
     and exists (select 1
                   from public.estudiantes_grupo_lideres gl
                   join public.dream_team_servicios sv on sv.id = gl.servicio_id
                  where gl.grupo_id = g.id and gl.hasta is null and sv.estado = 'activo'
                    and sv.equipo_id = g.subarea_id and sv.persona_id = v_yo)
     and public.estudiantes_nivel_grupo(g.id) >= 1;
  if v_lidera is not null then
    v_res := v_res || jsonb_build_object('lidera', v_lidera);
  end if;

  -- Sub-área levels in the campuses the caller sees (estudiantes_acceso).
  with mis_campus as (
    select c.id, c.nombre
      from public.campus c
     where c.activo and public.estudiantes_campus_visible(c.id)
  ),
  subareas as (
    select s.id, s.label, a.label as ambito, m.id as campus_id, m.nombre as campus,
           public.estudiantes_nivel_en_campus(s.id, m.id) as nivel
      from public.dream_team_equipos s
      join public.dream_team_equipos a on a.id = s.parent_equipo_id
      cross join mis_campus m
     where s.activo and a.activo
       and a.experiencia in ('estudiantes', 'the_living_room')
       and public.estudiantes_es_subarea_grupos(s.label)
  )
  select max(sa.nivel),
         coalesce(jsonb_agg(jsonb_build_object(
                    'subarea_id', sa.id, 'subarea', sa.label, 'ambito', sa.ambito,
                    'campus_id', sa.campus_id, 'campus', sa.campus,
                    'grupos', k.grupos, 'miembros', k.miembros, 'visitantes', k.visitantes)
                  order by sa.campus, sa.ambito, sa.label, sa.id) filter (where sa.nivel >= 2), '[]'::jsonb)
    into v_nivel, v_totales
    from subareas sa
    cross join lateral (
      select count(distinct g.id)::integer as grupos,
             count(m.id) filter (where m.estado = 'miembro')::integer as miembros,
             count(m.id) filter (where m.estado = 'visitante')::integer as visitantes
        from public.estudiantes_grupos g
        left join public.estudiantes_grupo_miembros m on m.grupo_id = g.id and m.activo
       where g.subarea_id = sa.id and g.campus_id = sa.campus_id and g.activo
    ) k;

  if coalesce(v_nivel, 0) >= 2 then
    -- Today's live views, summed from estudiantes_en_vivo.
    select coalesce(jsonb_agg(jsonb_build_object(
             'ambito_id', o.ambito_id, 'ambito', o.ambito, 'campus_id', o.campus_id, 'campus', o.campus,
             'turno_id', o.turno_id, 'turno', o.turno, 'hora', o.hora, 'fecha', o.fecha,
             'grupos', k.grupos, 'presentes', k.presentes, 'ausentes', k.ausentes,
             'visitantes', k.visitantes, 'sin_marcar', k.sin_marcar)
           order by o.ambito, o.campus, o.hora, o.turno_id), '[]'::jsonb)
      into v_en_vivo
      from public.estudiantes_vivo_opciones(1) o
      cross join lateral (select public.estudiantes_en_vivo(o.ambito_id, o.fecha, o.turno_id) -> 'grupos' as x) v
      cross join lateral (
        select count(*)::integer as grupos,
               coalesce(sum((e ->> 'presentes')::integer), 0)::integer as presentes,
               coalesce(sum((e ->> 'ausentes')::integer), 0)::integer as ausentes,
               coalesce(sum((e ->> 'visitantes')::integer), 0)::integer as visitantes,
               coalesce(sum((e ->> 'sin_marcar')::integer), 0)::integer as sin_marcar
          from jsonb_array_elements(v.x) e
      ) k
     where o.fecha = v_hoy;

    -- Today's volunteers of the equipos the caller may mark (planilla scope).
    with marcables as (
      select m.campus_id, m.ambito_id, m.equipo_id from public.estudiantes_voluntarios_marcables(null) m
    ),
    participa as (
      select p.ambito_id, p.turno_id from public.estudiantes_voluntarios_participa() p
    ),
    turnos as (
      select distinct x.turno_id
        from marcables m
        cross join lateral public.dream_team_turnos_del_equipo(m.equipo_id, m.campus_id) as x(turno_id)
       where exists (select 1 from participa p where p.ambito_id = m.ambito_id and p.turno_id = x.turno_id)
         and public.dream_team_turno_activo_en(x.turno_id, v_hoy)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'turno_id', t.id, 'turno', t.nombre, 'campus_id', t.campus_id,
             'hora', coalesce((select f.hora from public.dream_team_turno_fechas f
                                where f.turno_id = t.id and f.fecha = v_hoy), t.hora),
             'fecha', v_hoy, 'esperados', k.esperados, 'presentes', k.presentes)
           order by t.campus_id, t.orden, t.hora, t.id), '[]'::jsonb)
      into v_voluntarios
      from turnos tu
      join public.dream_team_turnos t on t.id = tu.turno_id
      cross join lateral (
        select count(*) filter (where r.esperado)::integer as esperados,
               count(*) filter (where a.estado = 'presente')::integer as presentes
          from public.estudiantes_voluntarios_del_turno(t.id, v_hoy) r
          left join public.dream_team_asistencias a
            on a.servicio_id = r.servicio_id and a.turno_id = t.id and a.fecha = v_hoy
         where r.equipo_id in (select m.equipo_id from marcables m where m.campus_id = t.campus_id)
      ) k;

    v_res := v_res || jsonb_build_object('subarea', jsonb_build_object(
      'en_vivo', v_en_vivo, 'voluntarios', v_voluntarios, 'totales', v_totales));
  end if;

  if coalesce(v_nivel, 0) >= 3 then
    select count(*)::integer into v_sin_lider
      from public.estudiantes_grupos g
     where g.activo
       and public.estudiantes_nivel_en_campus(g.subarea_id, g.campus_id) >= 3
       and not exists (select 1
                         from public.estudiantes_grupo_lideres gl
                         join public.dream_team_servicios sv on sv.id = gl.servicio_id
                        where gl.grupo_id = g.id and gl.hasta is null and sv.estado = 'activo');

    for v_campus in
      select c.id
        from public.campus c
       where c.activo and public.estudiantes_campus_visible(c.id)
         and exists (select 1 from public.estudiantes_escala e where e.campus_id = c.id)
    loop
      begin
        if public.estudiantes_promocion_autoridad(v_campus)
           and not exists (select 1 from public.estudiantes_promociones p
                            where p.campus_id = v_campus and p.aplicada_at > now() - interval '180 days') then
          v_promocion := v_promocion + 1;
        end if;
      exception
        -- escala_invalida: estudiantes_promocion_vista refuses this campus too.
        when sqlstate '22023' then
          null;
      end;
    end loop;

    v_res := v_res || jsonb_build_object('coordinacion', jsonb_build_object(
      'grupos_sin_lider', v_sin_lider, 'promocion_pendiente', v_promocion));
  end if;

  return v_res;
end;
$$;

comment on function public.estudiantes_inicio_resumen() is
  'Home summary of Estudiantes per role (S5), counts and group names only: lidera (groups the caller leads: '
  'horario, miembros, visitantes, visitantes_por_confirmar), subarea (level >= 2: today''s en_vivo sums, today''s '
  'voluntarios of the equipos they may mark, totales per sub-área) and coordinacion (level 3: grupos_sin_lider, '
  'promocion_pendiente). ''{}'' without a person or a role.';

revoke all on function public.estudiantes_inicio_resumen() from public, anon;
grant execute on function public.estudiantes_inicio_resumen() to authenticated;
