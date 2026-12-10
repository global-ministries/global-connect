-- T2 (odd/tasks/dream-team-asistencia.md, S3, S4, S5) — attendance of the
-- servers of any Dream Team área over the shared dream_team_asistencias
-- (20261010130000), without touching the Niños (ninos_voluntarios_*) and
-- Estudiantes (estudiantes_voluntarios_*) functions or their rows.
--
-- WHAT
--   For authenticated (owner's rights, empty search_path):
--     dream_team_asistencia_planilla(p_equipo, p_turno, p_fecha) -> jsonb
--       {equipo_id, equipo, turno_id, turno, fecha, hoy, editable, servidores}
--       servidores: one entry per expected servicio plus every servicio of the
--       área already marked on that turno and date (extras), each with
--       servicio_id, persona_id, nombre, apellido, subarea_id / subarea (the
--       servicio's equipo and its label), esperado, estado (the stored mark:
--       presente | justificado | ausente | null), justificado_por_dps,
--       marcado_por, marcado_at and estado_efectivo, computed on read and
--       never written: the mark; else 'justificado' when DPS has an
--       'aviso_no_viene' of the person for a plan of that date (S5); else
--       'ausente' once the window closed (p_fecha < hoy - 14, S3); else null.
--       editable = p_fecha between hoy - 14 and hoy (hoy = ninos_hoy(),
--       Caracas). Any date the turno happens on may be read (also future).
--     dream_team_asistencia_marcar(p_equipo, p_turno, p_fecha, p_servicio,
--       p_estado) -> jsonb {servicio_id, turno_id, fecha, estado, esperado,
--       marcado_por, marcado_at, cambiado}
--       Upserts the one row of (servicio, turno, fecha) with marcado_por =
--       the caller. p_servicio must be expected that day, or an active
--       servicio of the área (an extra, S4: esperado false). Re-marking the
--       same estado changes nothing (the first marker and time stay), as
--       ninos_voluntarios_marcar. Window: the same day up to 14 days after
--       (p_fecha between ninos_hoy() - 14 and ninos_hoy(), the Niños rule).
--     dream_team_asistencia_marcables() -> table (equipo_id, equipo,
--       turno_id, turno, hora, campus_id, campus, fecha)
--       What the caller may take attendance for today and the last 14 days:
--       the top-most active equipos where dream_team_puede_pasar_asistencia
--       holds (an equipo whose active parent also qualifies is covered by
--       the parent's planilla), each turno the área takes part in, each date
--       of the window the turno happens on. Newest date first.
--   Internal (no EXECUTE for PUBLIC, anon or authenticated):
--     dream_team_asistencia_propias()  the equipos whose attendance has its
--       own screens: ninos_voluntarios_equipos(NULL) (the active subtree of
--       every Niños área with an active room) and estudiantes_voluntarios_
--       equipos() (the active subtree of every Transit / Inside Out / The
--       Living Room ámbito).
--     dream_team_asistencia_equipos(p_equipo)  the active subtree of p_equipo
--       (itself included) minus the propias.
--     dream_team_asistencia_esperados(p_equipo, p_turno, p_fecha)  S4: the
--       active servicios of those equipos that started on or before p_fecha
--       and are due that date: weekly turno -> assigned to it
--       (dream_team_servicio_turnos) and dream_team_turno_sirve_en
--       (frecuencia / fecha_ancla: quincenas); dated turno -> chosen for that
--       planned date (dream_team_turno_fecha_servidores). A person with a
--       dream_team_fechas_bloqueadas range covering p_fecha is not expected.
--     dream_team_asistencia_validar(p_equipo, p_turno, p_fecha) -> the
--       caller's usuarios.id; the checks shared by planilla and marcar.
--
-- Authority: dream_team_puede_pasar_asistencia(p_equipo, caller) (T1): the
-- área's director or coordinator (or of an ancestor; dream_team.direct,
-- .director.coordinate, .coordinate, .org.manage) or someone designated on
-- it or an ancestor.
--
-- A turno belongs to an área (turno_invalido otherwise) when it is active and
-- some active servicio of dream_team_asistencia_equipos(p_equipo) is assigned
-- to it: the rule of estudiantes_voluntarios_participa. A node that lists no
-- turno serves every weekly turno of every campus, so dream_team_turnos_del_
-- equipo alone would offer all of them.
--
-- Niños and Estudiantes: they have their own screens and roster rules
-- (frozen rosters, rooms, ámbitos), so their equipos are refused here
-- (area_con_asistencia_propia when p_equipo is one of them) and left out of
-- an ancestor's planilla, marking and marcables. A servicio belongs to one
-- equipo, so the rows this file writes (servicios outside the propias) and
-- the rows those flows write never share a key.
--
-- Errors: 42501 'sin_autoridad' (no session, unknown área, or the helper says
-- no); 22023 'equipo_invalido' (inactive área), 'area_con_asistencia_propia',
-- 'turno_invalido', 'fecha_invalida' (NULL or a day the turno does not happen
-- on; marcar also refuses a date outside the window), 'estado_invalido'
-- (marcar: NULL or not presente / justificado / ausente) and
-- 'servicio_invalido' (marcar: neither expected nor an active servicio of the
-- área).
--
-- Known limits: the expected list is live (no frozen roster as Niños V7 /
-- Estudiantes have): changing an assignment changes who was expected on past
-- dates of the window. A mark cannot be cleared (only changed).
--
-- Blast radius: six new functions; no table, policy, privilege of a table or
-- existing function changes. dream_team_asistencias gains rows only through
-- dream_team_asistencia_marcar.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.dream_team_asistencia_marcables(),
--     public.dream_team_asistencia_marcar(uuid, uuid, date, uuid, text),
--     public.dream_team_asistencia_planilla(uuid, uuid, date),
--     public.dream_team_asistencia_validar(uuid, uuid, date),
--     public.dream_team_asistencia_esperados(uuid, uuid, date),
--     public.dream_team_asistencia_equipos(uuid),
--     public.dream_team_asistencia_propias();
--   then delete the marks it wrote if they must go too:
--   delete from public.dream_team_asistencias a
--    where a.servicio_id in (select s.id from public.dream_team_servicios s
--                             where s.equipo_id not in (<the propias>));

-- ── 1. internal helpers ──────────────────────────────────────────────

create or replace function public.dream_team_asistencia_propias()
returns table (equipo_id uuid)
language sql
stable
security definer
set search_path to ''
as $$
  select n.equipo_id from public.ninos_voluntarios_equipos(null::uuid) n
  union
  select s.equipo_id from public.estudiantes_voluntarios_equipos() s
$$;

comment on function public.dream_team_asistencia_propias() is
  'Equipos whose attendance has its own screens (Niños áreas with rooms, Estudiantes ámbitos, with their '
  'subtrees). Internal.';

revoke all on function public.dream_team_asistencia_propias() from public, anon, authenticated;

create or replace function public.dream_team_asistencia_equipos(p_equipo uuid)
returns table (equipo_id uuid)
language sql
stable
security definer
set search_path to ''
as $$
  with recursive arbol as (
    select e.id, 0 as profundidad
      from public.dream_team_equipos e
     where e.id = p_equipo and e.activo
    union all
    select h.id, a.profundidad + 1
      from public.dream_team_equipos h
      join arbol a on h.parent_equipo_id = a.id
     where h.activo and a.profundidad < 16
  )
  select distinct a.id
    from arbol a
   where a.id not in (select p.equipo_id from public.dream_team_asistencia_propias() p)
$$;

comment on function public.dream_team_asistencia_equipos(uuid) is
  'The active subtree of the área (itself included) without the Niños and Estudiantes equipos. Internal.';

revoke all on function public.dream_team_asistencia_equipos(uuid) from public, anon, authenticated;

create or replace function public.dream_team_asistencia_esperados(p_equipo uuid, p_turno uuid, p_fecha date)
returns table (servicio_id uuid)
language sql
stable
security definer
set search_path to ''
as $$
  select sv.id
    from public.dream_team_asistencia_equipos(p_equipo) q
    join public.dream_team_servicios sv on sv.equipo_id = q.equipo_id and sv.estado = 'activo'
    join public.dream_team_turnos t on t.id = p_turno
   where (sv.fecha_inicio at time zone 'America/Caracas')::date <= p_fecha
     and case t.tipo
           when 'fechas' then exists (
             select 1
               from public.dream_team_turno_fecha_servidores fs
               join public.dream_team_turno_fechas f on f.id = fs.turno_fecha_id
              where f.turno_id = t.id and f.fecha = p_fecha and fs.servicio_id = sv.id)
           else exists (
             select 1
               from public.dream_team_servicio_turnos st
              where st.servicio_id = sv.id and st.turno_id = t.id
                and public.dream_team_turno_sirve_en(st.frecuencia, st.fecha_ancla, p_fecha))
         end
     and not exists (select 1
                       from public.dream_team_fechas_bloqueadas b
                      where b.persona_id = sv.persona_id and p_fecha between b.desde and b.hasta)
$$;

comment on function public.dream_team_asistencia_esperados(uuid, uuid, date) is
  'S4: the servicios of the área expected on the turno and date (assigned, due per frecuencia or chosen for '
  'the planned date, started, not on a blocked date). Internal.';

revoke all on function public.dream_team_asistencia_esperados(uuid, uuid, date) from public, anon, authenticated;

create or replace function public.dream_team_asistencia_validar(p_equipo uuid, p_turno uuid, p_fecha date)
returns uuid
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
  if not exists (select 1 from public.dream_team_equipos e where e.id = p_equipo and e.activo) then
    raise exception 'equipo_invalido' using errcode = '22023',
      hint = 'El área no está activa.';
  end if;
  if not exists (select 1 from public.dream_team_asistencia_equipos(p_equipo) q where q.equipo_id = p_equipo) then
    raise exception 'area_con_asistencia_propia' using errcode = '22023',
      hint = 'Niños y Estudiantes pasan asistencia de sus servidores en sus propias pantallas.';
  end if;
  if not exists (select 1 from public.dream_team_turnos t where t.id = p_turno and t.activo)
     or not exists (select 1
                      from public.dream_team_asistencia_equipos(p_equipo) q
                      join public.dream_team_servicios sv on sv.equipo_id = q.equipo_id and sv.estado = 'activo'
                      join public.dream_team_servicio_turnos st on st.servicio_id = sv.id and st.turno_id = p_turno) then
    raise exception 'turno_invalido' using errcode = '22023',
      hint = 'Ese turno no es del área.';
  end if;
  if not public.dream_team_turno_activo_en(p_turno, p_fecha) then
    raise exception 'fecha_invalida' using errcode = '22023',
      hint = 'El turno no se da ese día.';
  end if;
  return v_actor;
end;
$$;

comment on function public.dream_team_asistencia_validar(uuid, uuid, date) is
  'Checks shared by dream_team_asistencia_planilla and _marcar; returns the caller''s usuarios.id. Errors: '
  'sin_autoridad, equipo_invalido, area_con_asistencia_propia, turno_invalido, fecha_invalida. Internal.';

revoke all on function public.dream_team_asistencia_validar(uuid, uuid, date) from public, anon, authenticated;

-- ── 2. roster ────────────────────────────────────────────────────────

create or replace function public.dream_team_asistencia_planilla(p_equipo uuid, p_turno uuid, p_fecha date)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_hoy date := public.ninos_hoy();
  v_servidores jsonb;
begin
  perform public.dream_team_asistencia_validar(p_equipo, p_turno, p_fecha);

  with eq as (
    select q.equipo_id from public.dream_team_asistencia_equipos(p_equipo) q
  ), esperados as (
    select e.servicio_id from public.dream_team_asistencia_esperados(p_equipo, p_turno, p_fecha) e
  ), marcas as (
    select a.servicio_id, a.estado, a.marcado_por, a.marcado_at
      from public.dream_team_asistencias a
      join public.dream_team_servicios sv on sv.id = a.servicio_id
     where a.turno_id = p_turno and a.fecha = p_fecha
       and sv.equipo_id in (select eq.equipo_id from eq)
  ), filas as (
    select e.servicio_id from esperados e
    union
    select m.servicio_id from marcas m
  ), detalle as (
    select f.servicio_id, sv.persona_id, u.nombre::text as nombre, u.apellido::text as apellido,
           sv.equipo_id as subarea_id, se.label as subarea,
           exists (select 1 from esperados e where e.servicio_id = f.servicio_id) as esperado,
           m.estado, m.marcado_por, m.marcado_at,
           exists (select 1
                     from public.dps_asistencias d
                     join public.dps_planes p on p.id = d.plan_id
                    where d.persona_id = sv.persona_id and d.estado = 'aviso_no_viene'
                      and p.fecha = p_fecha) as por_dps
      from filas f
      join public.dream_team_servicios sv on sv.id = f.servicio_id
      join public.usuarios u on u.id = sv.persona_id
      join public.dream_team_equipos se on se.id = sv.equipo_id
      left join marcas m on m.servicio_id = f.servicio_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'servicio_id', d.servicio_id, 'persona_id', d.persona_id, 'nombre', d.nombre, 'apellido', d.apellido,
           'subarea_id', d.subarea_id, 'subarea', d.subarea, 'esperado', d.esperado, 'estado', d.estado,
           'justificado_por_dps', d.por_dps, 'marcado_por', d.marcado_por, 'marcado_at', d.marcado_at,
           'estado_efectivo', coalesce(d.estado,
                                       case when d.por_dps then 'justificado'
                                            when p_fecha < v_hoy - 14 then 'ausente' end))
         order by d.subarea, d.nombre, d.apellido, d.servicio_id), '[]'::jsonb)
    into v_servidores
    from detalle d;

  return jsonb_build_object(
    'equipo_id', p_equipo,
    'equipo', (select e.label from public.dream_team_equipos e where e.id = p_equipo),
    'turno_id', p_turno,
    'turno', (select t.nombre from public.dream_team_turnos t where t.id = p_turno),
    'fecha', p_fecha,
    'hoy', v_hoy,
    'editable', p_fecha between v_hoy - 14 and v_hoy,
    'servidores', v_servidores);
end;
$$;

comment on function public.dream_team_asistencia_planilla(uuid, uuid, date) is
  'S3-S5: the servers expected on the área''s turno and date plus the extras already marked, with their mark, '
  'DPS notice and estado_efectivo (unmarked after the 14-day window = ausente); editable = inside the window. '
  'Who may take attendance there (dream_team_puede_pasar_asistencia). Errors: sin_autoridad, equipo_invalido, '
  'area_con_asistencia_propia, turno_invalido, fecha_invalida.';

revoke all on function public.dream_team_asistencia_planilla(uuid, uuid, date) from public, anon;
grant execute on function public.dream_team_asistencia_planilla(uuid, uuid, date) to authenticated;

-- ── 3. marking ───────────────────────────────────────────────────────

create or replace function public.dream_team_asistencia_marcar(
  p_equipo uuid,
  p_turno uuid,
  p_fecha date,
  p_servicio uuid,
  p_estado text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path to ''
as $$
declare
  v_actor uuid := public.dream_team_asistencia_validar(p_equipo, p_turno, p_fecha);
  v_hoy date := public.ninos_hoy();
  v_esperado boolean;
  v_cambiados integer;
  v_fila jsonb;
begin
  if p_fecha > v_hoy or p_fecha < v_hoy - 14 then
    raise exception 'fecha_invalida' using errcode = '22023',
      hint = 'La asistencia se pasa el mismo día y hasta 14 días después.';
  end if;
  if p_estado is null or p_estado not in ('presente', 'justificado', 'ausente') then
    raise exception 'estado_invalido' using errcode = '22023',
      hint = 'Estados: presente, justificado o ausente.';
  end if;

  v_esperado := exists (select 1 from public.dream_team_asistencia_esperados(p_equipo, p_turno, p_fecha) e
                         where e.servicio_id = p_servicio);
  if not v_esperado and not exists (
    select 1
      from public.dream_team_servicios sv
     where sv.id = p_servicio and sv.estado = 'activo'
       and sv.equipo_id in (select q.equipo_id from public.dream_team_asistencia_equipos(p_equipo) q)
  ) then
    raise exception 'servicio_invalido' using errcode = '22023',
      hint = 'Solo los servidores activos del área.';
  end if;

  -- Re-marking the same estado is a no-op: the first marker and time stay.
  insert into public.dream_team_asistencias as a (servicio_id, turno_id, fecha, estado, esperado, marcado_por) -- noqa: insert-into
  values (p_servicio, p_turno, p_fecha, p_estado, v_esperado, v_actor)
  on conflict (servicio_id, turno_id, fecha) do update
     set estado = excluded.estado, esperado = excluded.esperado,
         marcado_por = excluded.marcado_por, marcado_at = now()
   where a.estado is distinct from excluded.estado or a.esperado is distinct from excluded.esperado;
  get diagnostics v_cambiados = row_count;

  select jsonb_build_object('servicio_id', a.servicio_id, 'turno_id', a.turno_id, 'fecha', a.fecha,
                            'estado', a.estado, 'esperado', a.esperado, 'marcado_por', a.marcado_por,
                            'marcado_at', a.marcado_at, 'cambiado', v_cambiados > 0)
    into v_fila
    from public.dream_team_asistencias a
   where a.servicio_id = p_servicio and a.turno_id = p_turno and a.fecha = p_fecha;

  return v_fila;
end;
$$;

comment on function public.dream_team_asistencia_marcar(uuid, uuid, date, uuid, text) is
  'S3/S4: marks one server of the área (expected, or an active server as an extra) presente, justificado or '
  'ausente on the turno and date, the same day up to 14 days after. Who may take attendance there. Errors: '
  'sin_autoridad, equipo_invalido, area_con_asistencia_propia, turno_invalido, fecha_invalida, '
  'estado_invalido, servicio_invalido.';

revoke all on function public.dream_team_asistencia_marcar(uuid, uuid, date, uuid, text) from public, anon;
grant execute on function public.dream_team_asistencia_marcar(uuid, uuid, date, uuid, text) to authenticated;

-- ── 4. picker ────────────────────────────────────────────────────────

create or replace function public.dream_team_asistencia_marcables()
returns table (
  equipo_id uuid,
  equipo text,
  turno_id uuid,
  turno text,
  hora time,
  campus_id uuid,
  campus text,
  fecha date
)
language sql
stable
security definer
set search_path to ''
as $$
  with yo as (
    select public.ninos_usuario_actual() as id
  ), propias as (
    select p.equipo_id from public.dream_team_asistencia_propias() p
  ), raices as (
    select e.id, e.label
      from public.dream_team_equipos e
      cross join yo
     where yo.id is not null
       and e.activo
       and e.id not in (select p.equipo_id from propias p)
       and public.dream_team_puede_pasar_asistencia(e.id, yo.id)
       and not exists (select 1
                         from public.dream_team_equipos pa
                        where pa.id = e.parent_equipo_id and pa.activo
                          and public.dream_team_puede_pasar_asistencia(pa.id, yo.id))
  ), turnos as (
    select distinct r.id as equipo_id, st.turno_id
      from raices r
      cross join lateral public.dream_team_asistencia_equipos(r.id) q
      join public.dream_team_servicios sv on sv.equipo_id = q.equipo_id and sv.estado = 'activo'
      join public.dream_team_servicio_turnos st on st.servicio_id = sv.id
  ), fechas as (
    select public.ninos_hoy() - g as fecha from generate_series(0, 14) as g
  )
  select r.id, r.label, t.id, t.nombre, t.hora, t.campus_id, c.nombre::text, f.fecha
    from turnos x
    join raices r on r.id = x.equipo_id
    join public.dream_team_turnos t on t.id = x.turno_id and t.activo
    join public.campus c on c.id = t.campus_id
    cross join fechas f
   where public.dream_team_turno_activo_en(t.id, f.fecha)
   order by f.fecha desc, r.label, c.nombre, t.orden, t.hora
$$;

comment on function public.dream_team_asistencia_marcables() is
  'The (área, turno, fecha) the caller may take attendance for today and the last 14 days: the top-most áreas '
  'where dream_team_puede_pasar_asistencia holds (not Niños / Estudiantes), their turnos and the dates they '
  'happen on. Newest first.';

revoke all on function public.dream_team_asistencia_marcables() from public, anon;
grant execute on function public.dream_team_asistencia_marcables() to authenticated;
