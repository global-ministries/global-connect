-- Closing the gaps of «Mis 1 a 1» (feature "uno-a-uno", task T13d-5,
-- phase 1).
--
-- What:
--   mis_acuerdos            adds reabierto_en and reabierto_por at the end
--   mis_dirigidos           adds conyuge_lider at the end: the caller's own
--                           spouse when that spouse also leads this dirigido
--                           (who joins the leader side by default, S10.2)
--   mis_lideres()           new: who leads the caller today, one row per
--                           leader, with the leader's spouse when that spouse
--                           also leads the caller
--   uno_a_uno_reprogramar   takes p_lugar (default null): null keeps the
--                           place, '' clears it, any other text replaces it
--
-- Why: odd/tasks/uno-a-uno.md, T13 (S13.2, S13.5, S13.7, S13.18, S13.19,
-- S13.23) and the approved designs 16–19, 06 and 14b
-- (design/uno-a-uno-acuerdos). The screens needed data the database did not
-- give:
--   - «reabierto · quién · cuándo» on an acuerdo, for both sides like
--     «editado» (S13.2: «queda quién y cuándo»). uno_a_uno_acuerdo_estado
--     already stores reabierto_en / reabierto_por (20261201100000).
--   - «De tu lado» in the couple choice (S13.18): the screen must know whether
--     the caller's spouse would join, and their name. The spouse is not a row
--     of mis_dirigidos (unlike conyuge_id, whose name is in its own row), so
--     the column carries {id, nombre, apellido}, the person shape the other
--     uno_a_uno functions use.
--   - a member sees every current leader, also those with no 1:1 yet («Aún no
--     has tenido 1 a 1 con …», S13.5, S13.23).
--   - reprogramar with a new place (design 19).
--
-- mis_lideres and the who-leads-whom rule: X is in mis_lideres() of Y exactly
-- when Y is in uno_a_uno_dirigidos_de(X), with the same contextos. Calling
-- uno_a_uno_dirigidos_de once per usuario costs ~46 ms each on staging (1194
-- usuarios), so mis_lideres reads uno_a_uno_relaciones() once (~24 ms, the
-- same rule for every usuario in one pass, kept equal to dirigidos_de by case
-- R of uno-a-uno-supervision.test.sql and uno-a-uno-configuracion.test.sql)
-- and keeps the rows whose dirigido is the caller. uno_a_uno_relaciones has no
-- The Living Room source (R3-005, it never had one); mis_lideres adds that
-- source inverted for the caller alone (the groups where the caller is an
-- active miembro), the same joins dirigidos_de uses, so the equality holds.
-- uno_a_uno_relaciones itself does not change: adding the source there would
-- change every supervision chain.
--
-- Data safety: functions only; no table, column or row changes. Each function
-- starts from its latest body with only the change named above. The ones
-- whose result or arguments change are dropped and recreated in this
-- transaction (no overload is left); the new columns come last and the new
-- argument has a default, so every existing call (named or positional) gives
-- the same as before.
--
-- Rollback (in this order, then re-run mis_acuerdos from
-- 20261201100000_uno_a_uno_acuerdos.sql, mis_dirigidos from
-- 20261024160000_uno_a_uno_regla_pareja.sql and uno_a_uno_reprogramar from
-- 20261015120000_uno_a_uno_modelo.sql, with their grants):
--   DROP FUNCTION IF EXISTS public.mis_lideres();
--   DROP FUNCTION IF EXISTS public.uno_a_uno_reprogramar(uuid, timestamptz, text);
--   DROP FUNCTION IF EXISTS public.mis_dirigidos();
--   DROP FUNCTION IF EXISTS public.mis_acuerdos();

-- ─── mis_acuerdos, now with who reopened it ─────────────────────────
-- Latest body (20261201100000_uno_a_uno_acuerdos.sql) with reabierto_en and
-- reabierto_por at the end: the last time the leader side returned it to
-- pendiente, read by both sides like editado. reabierto_por is one of the
-- lideres of that 1:1.

drop function if exists public.mis_acuerdos();

create or replace function public.mis_acuerdos()
returns table (
  id uuid,
  uno_a_uno_id uuid,
  fecha_hora timestamptz,
  mi_lado text,
  lideres jsonb,
  dirigidos jsonb,
  orden integer,
  texto text,
  responsables jsonb,
  fecha_limite date,
  estado text,
  vencido boolean,
  editado_en timestamptz,
  cumplido_en timestamptz,
  descartado_en timestamptz,
  motivo_descarte text,
  editado_por uuid,
  reabierto_en timestamptz,
  reabierto_por uuid
)
language sql
stable security definer
set search_path to 'public'
as $$
  select a.id,
         o.id,
         o.fecha_hora,
         yo.lado,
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
         a.orden,
         a.texto,
         (select coalesce(jsonb_agg(jsonb_build_object('id', us.id, 'nombre', us.nombre, 'apellido', us.apellido)
                                    order by us.nombre, us.apellido), '[]'::jsonb)
            from public.usuarios us
           where us.id = any (a.responsables)),
         a.fecha_limite,
         a.estado,
         (a.estado = 'pendiente' and a.fecha_limite is not null
          and a.fecha_limite < (now() at time zone 'America/Caracas')::date),
         a.editado_en,
         a.cumplido_en,
         a.descartado_en,
         a.motivo_descarte,
         a.editado_por,
         a.reabierto_en,
         a.reabierto_por
  from public.uno_a_uno_personas yo
  join public.uno_a_uno o on o.id = yo.uno_a_uno_id
  join public.uno_a_uno_acuerdos a on a.uno_a_uno_id = o.id
  where yo.usuario_id = (select public.get_my_internal_id())
  order by o.fecha_hora desc, o.id, a.orden;
$$;

comment on function public.mis_acuerdos() is
  'The acuerdos of the 1:1s the caller takes part in, from either side, newest 1:1 first, with who edited and who reopened each one and when.';

revoke all on function public.mis_acuerdos() from public, anon;
grant execute on function public.mis_acuerdos() to authenticated, service_role;

-- ─── mis_dirigidos, now with the caller's spouse ────────────────────
-- Latest body (20261024160000_uno_a_uno_regla_pareja.sql) with conyuge_lider
-- at the end: {id, nombre, apellido} of the caller's spouse
-- (talleres_conyuge_unico) when that spouse also leads this dirigido
-- (uno_a_uno_dirigidos_de), the same test uno_a_uno_crear makes before adding
-- the spouse to the leader side; null otherwise. The spouse's dirigidos are
-- computed once, and only when the caller has a spouse.

drop function if exists public.mis_dirigidos();

create or replace function public.mis_dirigidos()
returns table (
  usuario_id uuid,
  nombre text,
  apellido text,
  conyuge_id uuid,
  contextos text[],
  conyuge_lider jsonb
)
language sql
stable security definer
set search_path to 'public'
as $$
  -- conyuge_id only when the spouse is led by the caller too (T10), so the
  -- screen offers a Matrimonios couple together and a Hombres member alone.
  with d as (
    select * from public.uno_a_uno_dirigidos_de((select public.get_my_internal_id()))
  ),
  mi_conyuge as (
    select c.id
    from (select public.talleres_conyuge_unico((select public.get_my_internal_id())) as id) c
    where c.id is not null
  ),
  dirigidos_conyuge as materialized (
    select dc.usuario_id
    from mi_conyuge mc
    cross join lateral public.uno_a_uno_dirigidos_de(mc.id) dc
  )
  select d.usuario_id, u.nombre, u.apellido,
         (select c.id
            from (select public.talleres_conyuge_unico(d.usuario_id) as id) c
           where c.id in (select d2.usuario_id from d d2)),
         d.contextos,
         (select jsonb_build_object('id', us.id, 'nombre', us.nombre, 'apellido', us.apellido)
            from mi_conyuge mc
            join public.usuarios us on us.id = mc.id
           where d.usuario_id in (select dc.usuario_id from dirigidos_conyuge dc))
  from d
  join public.usuarios u on u.id = d.usuario_id
  order by u.nombre, u.apellido, d.usuario_id;
$$;

comment on function public.mis_dirigidos() is
  'The people the caller leads, with their spouse when the caller leads them too, why, and the caller''s own spouse when that spouse also leads them.';

revoke all on function public.mis_dirigidos() from public, anon;
grant execute on function public.mis_dirigidos() to authenticated, service_role;

-- ─── mis_lideres ────────────────────────────────────────────────────
-- Who leads the caller today: one row per leader with every context and
-- conyuge_id = the leader's spouse when that spouse also leads the caller (so
-- a couple shows together, like conyuge_id of mis_dirigidos). The inverse of
-- uno_a_uno_dirigidos_de: uno_a_uno_relaciones() once, plus The Living Room
-- groups where the caller is an active miembro (relaciones has no such
-- source), with the rule of dirigidos_de: never the caller, never a leader
-- whose spouse is the caller. Empty without a session.

create or replace function public.mis_lideres()
returns table (
  usuario_id uuid,
  nombre text,
  apellido text,
  contextos text[],
  conyuge_id uuid
)
language sql
stable security definer
set search_path to 'public'
as $$
  with yo as (
    select public.get_my_internal_id() as id
  ),
  fuentes as (
    select r.lider_id, r.contexto
    from yo
    join public.uno_a_uno_relaciones() r on r.dirigido_id = yo.id
    where yo.id is not null
    union all
    -- The Living Room (C6c, L43), as in uno_a_uno_dirigidos_de: the current
    -- leader of an active group leads its miembros (not its visitors).
    select sv.persona_id, 'Estudiantes: ' || g.nombre
    from yo
    join public.estudiantes_grupo_miembros mb on mb.persona_id = yo.id and mb.activo and mb.estado = 'miembro'
    join public.estudiantes_grupos g on g.id = mb.grupo_id and g.activo
    join public.dream_team_equipos a on a.id = g.ambito_id and a.experiencia = 'the_living_room'
    join public.estudiantes_grupo_lideres gl on gl.grupo_id = g.id and gl.hasta is null
    join public.dream_team_servicios sv on sv.id = gl.servicio_id and sv.estado = 'activo' and g.subarea_id = sv.equipo_id
    where yo.id is not null
  ),
  l as (
    select f.lider_id, array_agg(distinct f.contexto order by f.contexto) as contextos
    from fuentes f
    cross join yo
    -- Never oneself nor one's own spouse, from the leader's side as in
    -- uno_a_uno_dirigidos_de.
    where f.lider_id <> yo.id
      and public.talleres_conyuge_unico(f.lider_id) is distinct from yo.id
    group by f.lider_id
  )
  select l.lider_id, u.nombre, u.apellido, l.contextos,
         (select c.id
            from (select public.talleres_conyuge_unico(l.lider_id) as id) c
           where c.id in (select l2.lider_id from l l2))
  from l
  join public.usuarios u on u.id = l.lider_id
  order by u.nombre, u.apellido, l.lider_id;
$$;

comment on function public.mis_lideres() is
  'Who leads the caller today (the inverse of uno_a_uno_dirigidos_de), one row per leader with every context and their spouse when that spouse also leads the caller.';

revoke all on function public.mis_lideres() from public, anon;
grant execute on function public.mis_lideres() to authenticated, service_role;

-- ─── reprogramar with a new place ───────────────────────────────────
-- Latest body (20261015120000_uno_a_uno_modelo.sql) with p_lugar: null (or
-- left out) keeps the place, a blank text clears it, any other text replaces
-- it, trimmed, as uno_a_uno_agendar stores it (no length check there either;
-- the app limits it to 200). Every check and message is the same.

drop function if exists public.uno_a_uno_reprogramar(uuid, timestamptz);

create or replace function public.uno_a_uno_reprogramar(
  p_id uuid,
  p_fecha_hora timestamptz,
  p_lugar text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := public.get_my_internal_id();
  v_estado text;
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  select u.estado into v_estado from public.uno_a_uno u where u.id = p_id for update;
  if not found then
    raise exception 'No encontramos este 1 a 1.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.uno_a_uno_personas p
                 where p.uno_a_uno_id = p_id and p.usuario_id = v_caller and p.lado = 'lider') then
    raise exception 'Solo quien lidera este 1 a 1 puede cambiarlo.' using errcode = '42501';
  end if;
  if v_estado <> 'agendado' then
    raise exception 'Este 1 a 1 ya no está agendado.' using errcode = '22023';
  end if;
  if p_fecha_hora is null or p_fecha_hora <= now() then
    raise exception 'La fecha del 1 a 1 debe ser futura.' using errcode = '22023';
  end if;

  -- A new date needs a new reminder.
  update public.uno_a_uno u
     set fecha_hora = p_fecha_hora,
         lugar = case when p_lugar is null then u.lugar else nullif(btrim(p_lugar), '') end,
         recordatorio_enviado_en = null,
         actualizado_en = now()
   where u.id = p_id;
end;
$$;

comment on function public.uno_a_uno_reprogramar(uuid, timestamptz, text) is
  'The leader side moves a scheduled 1:1 to a future date and, optionally, a new place (null keeps it, blank clears it); the reminder is sent again.';

revoke all on function public.uno_a_uno_reprogramar(uuid, timestamptz, text) from public, anon;
grant execute on function public.uno_a_uno_reprogramar(uuid, timestamptz, text) to authenticated, service_role;
