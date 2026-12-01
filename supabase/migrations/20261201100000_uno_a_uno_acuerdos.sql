-- Acuerdos of a 1:1 and who takes part when there are couples (feature
-- "uno-a-uno", task T13a, phase 1).
--
-- What:
--   uno_a_uno_acuerdos              new table: the numbered acuerdos of a 1:1
--                                   (texto, responsables, fecha_limite, estado
--                                   pendiente | cumplido | descartado, who and
--                                   when it was met, discarded, reopened or
--                                   edited)
--   uno_a_uno_acuerdos_crear(...)   internal: checks and stores the acuerdos
--                                   of one 1:1 (service_role only)
--   uno_a_uno_crear                 takes p_con_conyuge_lider and
--                                   p_con_conyuge_dirigido (default true)
--   uno_a_uno_agendar               takes p_con_conyuge_lider and
--                                   p_con_conyuge_dirigido (default true)
--   uno_a_uno_registrar             takes p_acuerdos (default '[]')
--   uno_a_uno_registrar_sin_agenda  takes p_acuerdos, p_con_conyuge_lider and
--                                   p_con_conyuge_dirigido
--   uno_a_uno_acuerdo_estado(...)   the leader side marks, reopens, discards
--   uno_a_uno_acuerdo_editar(...)   the leader side corrects texto,
--                                   responsables or fecha_limite
--   mis_acuerdos()                  the acuerdos of the 1:1s the caller takes
--                                   part in, from either side
--   mis_uno_a_uno                   adds acuerdos_total, acuerdos_pendientes
--   uno_a_uno_supervision           adds acuerdos (jsonb)
--   uno_a_uno_supervision_lideres   adds acuerdos_pendientes, acuerdos_vencidos
--
-- Why: odd/tasks/uno-a-uno.md, T13 (S13.1–S13.5, S13.15, S13.18, S13.19,
-- S13.21). The leader writes the acuerdos one by one when recording a 1:1; the
-- leader side, the dirigido side and the chain above the leader side read
-- them (the only thing written by the leader the dirigido side reads); only
-- the leader side of that 1:1 marks, reopens, edits or discards them. Who may
-- act or read depends on who took part in the 1:1 (uno_a_uno_personas), never
-- on who leads whom today: a leader who did not take part (a new leader, a
-- spouse who also leads that person) reads none of them. A couple joins a 1:1
-- together unless the caller leaves one spouse out.
--
-- Data safety: one new table, empty. The changed functions keep every column,
-- check, message and privilege they had; the new arguments come last with
-- defaults that give today's behavior, and the new columns come last. The
-- functions whose signature or result changes are dropped and recreated in
-- this transaction, so no overload is left behind. nota_privada never reaches
-- supervision.
--
-- Rollback (run in this order, then re-run uno_a_uno_crear from
-- 20261024160000_uno_a_uno_regla_pareja.sql, uno_a_uno_agendar from
-- 20261015120000_uno_a_uno_modelo.sql, uno_a_uno_registrar,
-- uno_a_uno_registrar_sin_agenda, mis_uno_a_uno and uno_a_uno_supervision from
-- 20261024120000_uno_a_uno_supervision.sql and uno_a_uno_supervision_lideres
-- from 20261024200000_uno_a_uno_supervision_rango.sql, with their grants):
--   DROP FUNCTION IF EXISTS public.uno_a_uno_supervision_lideres(integer);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_supervision(timestamptz, timestamptz);
--   DROP FUNCTION IF EXISTS public.mis_uno_a_uno(timestamptz, timestamptz);
--   DROP FUNCTION IF EXISTS public.mis_acuerdos();
--   DROP FUNCTION IF EXISTS public.uno_a_uno_acuerdo_editar(uuid, text, uuid[], date);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_acuerdo_estado(uuid, text, text);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_registrar(uuid, text, text, timestamptz, text, jsonb);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_registrar_sin_agenda(uuid, timestamptz, text, text, text, text, jsonb, boolean, boolean);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_agendar(uuid, timestamptz, text, boolean, boolean);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_acuerdos_crear(uuid, uuid, jsonb);
--   DROP FUNCTION IF EXISTS public.uno_a_uno_crear(uuid, uuid, text, timestamptz, text, text, text, text, boolean, boolean);
--   DROP TABLE IF EXISTS public.uno_a_uno_acuerdos;

-- ─── Table ──────────────────────────────────────────────────────────

create table public.uno_a_uno_acuerdos (
  id uuid primary key default gen_random_uuid(),
  uno_a_uno_id uuid not null references public.uno_a_uno(id) on delete cascade,
  -- 1, 2, 3… in the order the leader wrote them.
  orden integer not null
    constraint uno_a_uno_acuerdos_orden_check check (orden >= 1),
  texto text not null
    constraint uno_a_uno_acuerdos_texto_check check (char_length(texto) between 1 and 300),
  -- People of that same 1:1 (either side); empty = nobody in particular.
  responsables uuid[] not null default '{}',
  fecha_limite date,
  estado text not null default 'pendiente'
    constraint uno_a_uno_acuerdos_estado_check check (estado in ('pendiente', 'cumplido', 'descartado')),
  cumplido_en timestamptz,
  cumplido_por uuid references public.usuarios(id) on delete set null,
  descartado_en timestamptz,
  descartado_por uuid references public.usuarios(id) on delete set null,
  motivo_descarte text
    constraint uno_a_uno_acuerdos_motivo_descarte_check check (motivo_descarte is null or char_length(motivo_descarte) <= 300),
  editado_en timestamptz,
  editado_por uuid references public.usuarios(id) on delete set null,
  creado_por uuid references public.usuarios(id) on delete set null,
  creado_en timestamptz not null default now(),
  -- The last time the leader side returned it to pendiente (S13.2).
  reabierto_en timestamptz,
  reabierto_por uuid references public.usuarios(id) on delete set null,
  constraint uno_a_uno_acuerdos_orden_key unique (uno_a_uno_id, orden),
  constraint uno_a_uno_acuerdos_cumplido_check check (estado <> 'cumplido' or cumplido_en is not null),
  constraint uno_a_uno_acuerdos_descartado_check check (estado <> 'descartado' or descartado_en is not null)
);

comment on table public.uno_a_uno_acuerdos is
  'The acuerdos of a 1:1. Read and written only through the uno_a_uno_* functions and mis_acuerdos().';

alter table public.uno_a_uno_acuerdos enable row level security;

revoke all on table public.uno_a_uno_acuerdos from public, anon, authenticated;
grant select, insert, update, delete on table public.uno_a_uno_acuerdos to service_role;

-- ─── Internal insert, now choosing the spouses ──────────────────────
-- p_con_conyuge_lider / p_con_conyuge_dirigido false leave that spouse out
-- (S13.18); true keeps the T10 rule (a spouse joins only when they share the
-- relationship).

drop function if exists public.uno_a_uno_crear(uuid, uuid, text, timestamptz, text, text, text, text);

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

  return v_id;
end;
$$;

revoke all on function public.uno_a_uno_crear(uuid, uuid, text, timestamptz, text, text, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.uno_a_uno_crear(uuid, uuid, text, timestamptz, text, text, text, text, boolean, boolean) to service_role;

-- ─── Internal: the acuerdos of one 1:1 ──────────────────────────────
-- p_acuerdos = [{"texto", "responsables": [uuid], "fecha_limite": "YYYY-MM-DD" | null}],
-- at most 20. Each texto a JSON string, 1 to 300 characters once trimmed;
-- responsables must take part in that 1:1 (either side); fecha_limite absent,
-- null or a "YYYY-MM-DD" string of a real date (a past one is allowed). Called
-- after the people of the 1:1 exist; any error undoes the whole call.

create or replace function public.uno_a_uno_acuerdos_crear(p_uno_a_uno_id uuid, p_autor uuid, p_acuerdos jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_acuerdos jsonb := coalesce(p_acuerdos, '[]'::jsonb);
  v_item jsonb;
  v_orden integer;
  v_texto text;
  v_responsables uuid[];
  v_fecha date;
begin
  if jsonb_typeof(v_acuerdos) <> 'array' then
    raise exception 'Los acuerdos deben ser una lista.' using errcode = '22023';
  end if;
  if jsonb_array_length(v_acuerdos) > 20 then
    raise exception 'Puedes registrar hasta 20 acuerdos.' using errcode = '22023';
  end if;

  for v_item, v_orden in
    select e.value, e.n::integer from jsonb_array_elements(v_acuerdos) with ordinality as e(value, n)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Cada acuerdo necesita un texto.' using errcode = '22023';
    end if;

    if jsonb_typeof(v_item -> 'texto') is distinct from 'string' then
      raise exception 'Cada acuerdo necesita un texto.' using errcode = '22023';
    end if;
    v_texto := btrim(v_item ->> 'texto');
    if nullif(v_texto, '') is null then
      raise exception 'Cada acuerdo necesita un texto.' using errcode = '22023';
    end if;
    if char_length(v_texto) > 300 then
      raise exception 'Un acuerdo no puede superar 300 caracteres.' using errcode = '22023';
    end if;

    if coalesce(jsonb_typeof(v_item -> 'responsables'), 'null') = 'null' then
      v_responsables := '{}';
    elsif jsonb_typeof(v_item -> 'responsables') <> 'array' then
      raise exception 'Los responsables de un acuerdo deben ser una lista.' using errcode = '22023';
    else
      begin
        -- Each person once, in the order given.
        select coalesce(array_agg(x.id order by x.n), '{}') into v_responsables
          from (select r.value::uuid as id, min(r.n) as n
                  from jsonb_array_elements_text(v_item -> 'responsables') with ordinality as r(value, n)
                 group by r.value::uuid) x;
      exception when invalid_text_representation then
        raise exception 'El responsable de un acuerdo debe ser una persona de este 1 a 1.' using errcode = '22023';
      end;
    end if;
    if exists (select 1 from unnest(v_responsables) r(id)
                where r.id is null
                   or not exists (select 1 from public.uno_a_uno_personas p
                                   where p.uno_a_uno_id = p_uno_a_uno_id and p.usuario_id = r.id)) then
      raise exception 'El responsable de un acuerdo debe ser una persona de este 1 a 1.' using errcode = '22023';
    end if;

    if coalesce(jsonb_typeof(v_item -> 'fecha_limite'), 'null') = 'null' then
      v_fecha := null;
    elsif jsonb_typeof(v_item -> 'fecha_limite') <> 'string'
          or (v_item ->> 'fecha_limite') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'La fecha límite de un acuerdo no es válida.' using errcode = '22023';
    else
      begin
        v_fecha := (v_item ->> 'fecha_limite')::date;
      exception when invalid_datetime_format or datetime_field_overflow then
        raise exception 'La fecha límite de un acuerdo no es válida.' using errcode = '22023';
      end;
    end if;

    insert into public.uno_a_uno_acuerdos (uno_a_uno_id, orden, texto, responsables, fecha_limite, creado_por)
    values (p_uno_a_uno_id, v_orden, v_texto, v_responsables, v_fecha, p_autor);
  end loop;
end;
$$;

comment on function public.uno_a_uno_acuerdos_crear(uuid, uuid, jsonb) is
  'Checks and stores the acuerdos of one 1:1 (at most 20). Internal: uno_a_uno_registrar and uno_a_uno_registrar_sin_agenda call it.';

revoke all on function public.uno_a_uno_acuerdos_crear(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.uno_a_uno_acuerdos_crear(uuid, uuid, jsonb) to service_role;

-- ─── agendar ────────────────────────────────────────────────────────

drop function if exists public.uno_a_uno_agendar(uuid, timestamptz, text);

create or replace function public.uno_a_uno_agendar(
  p_dirigido_id uuid,
  p_fecha_hora timestamptz,
  p_lugar text default null,
  p_con_conyuge_lider boolean default true,
  p_con_conyuge_dirigido boolean default true
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := public.get_my_internal_id();
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;
  if p_fecha_hora is null or p_fecha_hora <= now() then
    raise exception 'La fecha del 1 a 1 debe ser futura.' using errcode = '22023';
  end if;

  return public.uno_a_uno_crear(v_caller, p_dirigido_id, 'agendado', p_fecha_hora, p_lugar, null, null, null,
                                p_con_conyuge_lider, p_con_conyuge_dirigido);
end;
$$;

revoke all on function public.uno_a_uno_agendar(uuid, timestamptz, text, boolean, boolean) from public, anon;
grant execute on function public.uno_a_uno_agendar(uuid, timestamptz, text, boolean, boolean) to authenticated, service_role;

-- ─── registrar sin agenda ───────────────────────────────────────────

drop function if exists public.uno_a_uno_registrar_sin_agenda(uuid, timestamptz, text, text, text, text);

create or replace function public.uno_a_uno_registrar_sin_agenda(
  p_dirigido_id uuid,
  p_fecha_hora timestamptz,
  p_resumen text,
  p_nota_privada text default null,
  p_lugar text default null,
  p_celebracion text default null,
  p_acuerdos jsonb default '[]'::jsonb,
  p_con_conyuge_lider boolean default true,
  p_con_conyuge_dirigido boolean default true
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := public.get_my_internal_id();
  v_id uuid;
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;
  if p_fecha_hora is null or p_fecha_hora > now() then
    raise exception 'La fecha de un 1 a 1 realizado no puede ser futura.' using errcode = '22023';
  end if;
  if nullif(btrim(p_resumen), '') is null then
    raise exception 'El resumen es obligatorio.' using errcode = '22023';
  end if;
  if char_length(btrim(p_celebracion)) > 500 then
    raise exception 'La celebración no puede superar 500 caracteres.' using errcode = '22023';
  end if;

  v_id := public.uno_a_uno_crear(v_caller, p_dirigido_id, 'realizado', p_fecha_hora, p_lugar,
                                 btrim(p_resumen), p_nota_privada, p_celebracion,
                                 p_con_conyuge_lider, p_con_conyuge_dirigido);
  perform public.uno_a_uno_acuerdos_crear(v_id, v_caller, p_acuerdos);
  return v_id;
end;
$$;

revoke all on function public.uno_a_uno_registrar_sin_agenda(uuid, timestamptz, text, text, text, text, jsonb, boolean, boolean) from public, anon;
grant execute on function public.uno_a_uno_registrar_sin_agenda(uuid, timestamptz, text, text, text, text, jsonb, boolean, boolean) to authenticated, service_role;

-- ─── registrar ──────────────────────────────────────────────────────

drop function if exists public.uno_a_uno_registrar(uuid, text, text, timestamptz, text);

create or replace function public.uno_a_uno_registrar(
  p_id uuid,
  p_resumen text,
  p_nota_privada text default null,
  p_fecha_hora timestamptz default null,
  p_celebracion text default null,
  p_acuerdos jsonb default '[]'::jsonb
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
  if p_fecha_hora > now() then
    raise exception 'La fecha de un 1 a 1 realizado no puede ser futura.' using errcode = '22023';
  end if;
  if nullif(btrim(p_resumen), '') is null then
    raise exception 'El resumen es obligatorio.' using errcode = '22023';
  end if;
  if char_length(btrim(p_celebracion)) > 500 then
    raise exception 'La celebración no puede superar 500 caracteres.' using errcode = '22023';
  end if;

  -- Recorded before its scheduled time: it happened by now.
  update public.uno_a_uno u
     set estado = 'realizado',
         resumen = btrim(p_resumen),
         nota_privada = nullif(btrim(p_nota_privada), ''),
         celebracion = nullif(btrim(p_celebracion), ''),
         fecha_hora = coalesce(p_fecha_hora, least(u.fecha_hora, now())),
         realizado_en = now(),
         actualizado_en = now()
   where u.id = p_id;

  perform public.uno_a_uno_acuerdos_crear(p_id, v_caller, p_acuerdos);
end;
$$;

revoke all on function public.uno_a_uno_registrar(uuid, text, text, timestamptz, text, jsonb) from public, anon;
grant execute on function public.uno_a_uno_registrar(uuid, text, text, timestamptz, text, jsonb) to authenticated, service_role;

-- ─── acuerdo: estado ────────────────────────────────────────────────
-- Only the leader side of THAT 1:1 (whoever leads the person today does not
-- matter, S13.15). pendiente ↔ cumplido, pendiente → descartado (optional
-- motivo, ≤ 300, only when discarding), descartado → pendiente. Reopening
-- clears who met or discarded it and records who reopened it and when.

create or replace function public.uno_a_uno_acuerdo_estado(p_id uuid, p_estado text, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := public.get_my_internal_id();
  v_uno_a_uno uuid;
  v_estado text;
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  select a.uno_a_uno_id, a.estado into v_uno_a_uno, v_estado
    from public.uno_a_uno_acuerdos a where a.id = p_id for update;
  if not found then
    raise exception 'No encontramos este acuerdo.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.uno_a_uno_personas p
                 where p.uno_a_uno_id = v_uno_a_uno and p.usuario_id = v_caller and p.lado = 'lider') then
    raise exception 'Solo quien lidera este 1 a 1 puede cambiar sus acuerdos.' using errcode = '42501';
  end if;
  if p_estado is null or p_estado not in ('pendiente', 'cumplido', 'descartado') then
    raise exception 'El estado de un acuerdo debe ser pendiente, cumplido o descartado.' using errcode = '22023';
  end if;
  if not ((v_estado = 'pendiente' and p_estado in ('cumplido', 'descartado'))
          or (v_estado in ('cumplido', 'descartado') and p_estado = 'pendiente')) then
    raise exception 'Un acuerdo % no puede pasar a %.', v_estado, p_estado using errcode = '22023';
  end if;
  if p_estado <> 'descartado' and nullif(btrim(p_motivo), '') is not null then
    raise exception 'Solo un acuerdo descartado lleva motivo.' using errcode = '22023';
  end if;
  if p_estado = 'descartado' and char_length(btrim(p_motivo)) > 300 then
    raise exception 'El motivo no puede superar 300 caracteres.' using errcode = '22023';
  end if;

  update public.uno_a_uno_acuerdos a
     set estado = p_estado,
         cumplido_en = case when p_estado = 'cumplido' then now() end,
         cumplido_por = case when p_estado = 'cumplido' then v_caller end,
         descartado_en = case when p_estado = 'descartado' then now() end,
         descartado_por = case when p_estado = 'descartado' then v_caller end,
         motivo_descarte = case when p_estado = 'descartado' then nullif(btrim(p_motivo), '') end,
         reabierto_en = case when p_estado = 'pendiente' then now() else a.reabierto_en end,
         reabierto_por = case when p_estado = 'pendiente' then v_caller else a.reabierto_por end
   where a.id = p_id;
end;
$$;

comment on function public.uno_a_uno_acuerdo_estado(uuid, text, text) is
  'The leader side of the 1:1 marks an acuerdo cumplido, reopens it or discards it (with an optional motivo).';

revoke all on function public.uno_a_uno_acuerdo_estado(uuid, text, text) from public, anon;
grant execute on function public.uno_a_uno_acuerdo_estado(uuid, text, text) to authenticated, service_role;

-- ─── acuerdo: editar ────────────────────────────────────────────────
-- Same checks as when it was written; the estado stays.

create or replace function public.uno_a_uno_acuerdo_editar(
  p_id uuid,
  p_texto text,
  p_responsables uuid[],
  p_fecha_limite date
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := public.get_my_internal_id();
  v_uno_a_uno uuid;
  v_responsables uuid[];
begin
  if v_caller is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  select a.uno_a_uno_id into v_uno_a_uno from public.uno_a_uno_acuerdos a where a.id = p_id for update;
  if not found then
    raise exception 'No encontramos este acuerdo.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.uno_a_uno_personas p
                 where p.uno_a_uno_id = v_uno_a_uno and p.usuario_id = v_caller and p.lado = 'lider') then
    raise exception 'Solo quien lidera este 1 a 1 puede cambiar sus acuerdos.' using errcode = '42501';
  end if;
  if nullif(btrim(p_texto), '') is null then
    raise exception 'Cada acuerdo necesita un texto.' using errcode = '22023';
  end if;
  if char_length(btrim(p_texto)) > 300 then
    raise exception 'Un acuerdo no puede superar 300 caracteres.' using errcode = '22023';
  end if;
  -- The same dates creation accepts: a real calendar day with a four-digit year.
  if p_fecha_limite is not null
     and (not isfinite(p_fecha_limite) or extract(year from p_fecha_limite) not between 1 and 9999) then
    raise exception 'La fecha límite de un acuerdo no es válida.' using errcode = '22023';
  end if;

  -- Each person once, in the order given.
  select coalesce(array_agg(x.id order by x.n), '{}') into v_responsables
    from (select r.id, min(r.n) as n
            from unnest(coalesce(p_responsables, '{}')) with ordinality as r(id, n)
           group by r.id) x;
  if exists (select 1 from unnest(v_responsables) r(id)
              where r.id is null
                 or not exists (select 1 from public.uno_a_uno_personas p
                                 where p.uno_a_uno_id = v_uno_a_uno and p.usuario_id = r.id)) then
    raise exception 'El responsable de un acuerdo debe ser una persona de este 1 a 1.' using errcode = '22023';
  end if;

  update public.uno_a_uno_acuerdos a
     set texto = btrim(p_texto),
         responsables = v_responsables,
         fecha_limite = p_fecha_limite,
         editado_en = now(),
         editado_por = v_caller
   where a.id = p_id;
end;
$$;

comment on function public.uno_a_uno_acuerdo_editar(uuid, text, uuid[], date) is
  'The leader side of the 1:1 corrects the texto, responsables or fecha_limite of an acuerdo; it is marked editado.';

revoke all on function public.uno_a_uno_acuerdo_editar(uuid, text, uuid[], date) from public, anon;
grant execute on function public.uno_a_uno_acuerdo_editar(uuid, text, uuid[], date) to authenticated, service_role;

-- ─── mis_acuerdos ───────────────────────────────────────────────────
-- The acuerdos of every 1:1 the caller takes part in, from either side (S13.3,
-- S13.4, S13.5: lideres tells them apart per leader). vencido: still pendiente
-- with a fecha_limite before today in America/Caracas. editado_por is one of
-- the lideres of that 1:1.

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
  editado_por uuid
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
         a.editado_por
  from public.uno_a_uno_personas yo
  join public.uno_a_uno o on o.id = yo.uno_a_uno_id
  join public.uno_a_uno_acuerdos a on a.uno_a_uno_id = o.id
  where yo.usuario_id = (select public.get_my_internal_id())
  order by o.fecha_hora desc, o.id, a.orden;
$$;

comment on function public.mis_acuerdos() is
  'The acuerdos of the 1:1s the caller takes part in, from either side, newest 1:1 first.';

revoke all on function public.mis_acuerdos() from public, anon;
grant execute on function public.mis_acuerdos() to authenticated, service_role;

-- ─── mis_uno_a_uno, now with acuerdo counts ─────────────────────────
-- Unchanged except for acuerdos_total and acuerdos_pendientes at the end,
-- which both sides read.

drop function if exists public.mis_uno_a_uno(timestamptz, timestamptz);

create or replace function public.mis_uno_a_uno(
  p_desde timestamptz default null,
  p_hasta timestamptz default null
)
returns table (
  id uuid,
  estado text,
  fecha_hora timestamptz,
  lugar text,
  mi_lado text,
  lideres jsonb,
  dirigidos jsonb,
  resumen text,
  nota_privada text,
  motivo_cancelacion text,
  realizado_en timestamptz,
  cancelado_en timestamptz,
  celebracion text,
  acuerdos_total integer,
  acuerdos_pendientes integer
)
language sql
stable security definer
set search_path to 'public'
as $$
  select o.id,
         o.estado,
         o.fecha_hora,
         o.lugar,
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
         case when yo.lado = 'lider' then o.resumen end,
         case when yo.lado = 'lider' then o.nota_privada end,
         case when yo.lado = 'lider' then o.motivo_cancelacion end,
         o.realizado_en,
         o.cancelado_en,
         case when yo.lado = 'lider' then o.celebracion end,
         (select count(*)::integer from public.uno_a_uno_acuerdos a where a.uno_a_uno_id = o.id),
         (select count(*)::integer from public.uno_a_uno_acuerdos a where a.uno_a_uno_id = o.id and a.estado = 'pendiente')
  from public.uno_a_uno_personas yo
  join public.uno_a_uno o on o.id = yo.uno_a_uno_id
  where yo.usuario_id = (select public.get_my_internal_id())
    and (p_desde is null or o.fecha_hora >= p_desde)
    and (p_hasta is null or o.fecha_hora < p_hasta)
  order by o.fecha_hora, o.id;
$$;

comment on function public.mis_uno_a_uno(timestamptz, timestamptz) is
  'The caller''s 1:1s from either side; what the leader wrote only for the leader side; acuerdo counts for both.';

revoke all on function public.mis_uno_a_uno(timestamptz, timestamptz) from public, anon;
grant execute on function public.mis_uno_a_uno(timestamptz, timestamptz) to authenticated, service_role;

-- ─── supervision, now with acuerdos ─────────────────────────────────
-- Unchanged except for acuerdos at the end: [{texto, responsables
-- [{id, nombre, apellido}], fecha_limite, estado, vencido}] in their orden.
-- Never nota_privada.

drop function if exists public.uno_a_uno_supervision(timestamptz, timestamptz);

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
    and (p_desde is null or o.fecha_hora >= p_desde)
    and (p_hasta is null or o.fecha_hora < p_hasta)
  order by o.fecha_hora desc, o.id;
$$;

comment on function public.uno_a_uno_supervision(timestamptz, timestamptz) is
  'The 1:1s of the caller''s chain (admin and pastor: all) with their acuerdos, without nota_privada and without the caller''s own.';

revoke all on function public.uno_a_uno_supervision(timestamptz, timestamptz) from public, anon;
grant execute on function public.uno_a_uno_supervision(timestamptz, timestamptz) to authenticated, service_role;

-- ─── supervision per leader, now with acuerdo counts ────────────────
-- Unchanged except for acuerdos_pendientes (every pendiente) and
-- acuerdos_vencidos (the pendientes past their fecha_limite) at the end, from
-- the 1:1s whose leader side holds someone of the row, each 1:1 once.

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
  acuerdos_vencidos integer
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
         case rg.rango when 1 then 'Director general' when 2 then 'Director' when 3 then 'Coordinador' else 'Líder' end,
         coalesce(ac.pendientes, 0)::integer,
         coalesce(ac.vencidos, 0)::integer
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
  ) st on true
  left join lateral (
    -- The acuerdos of those same 1:1s, each once.
    select count(*) filter (where a.estado = 'pendiente') as pendientes,
           count(*) filter (where a.estado = 'pendiente' and a.fecha_limite < v_hoy) as vencidos
    from public.uno_a_uno_acuerdos a
    where exists (select 1 from public.uno_a_uno_personas pe
                   where pe.uno_a_uno_id = a.uno_a_uno_id and pe.lado = 'lider' and pe.usuario_id = any (p.ids))
  ) ac on true
  -- The highest role the row leads with (T12): 1 director general, 2 director
  -- (de etapa, or director of a Dream Team equipo), 3 coordinador, 4 líder.
  cross join lateral (
    select coalesce(min(x.r), 4) as rango
    from (
      select case when r.contexto like 'Director general:%' then 1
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
  'Per leader of the caller''s chain (admin and pastor: every leader), a couple who lead the same thing as one row: dirigidos, realizados in p_dias, agendados, último realizado, places, the people of the row, their highest role (rango 1-4, rol), ordered by rango, and their acuerdos pendientes and vencidos.';

revoke all on function public.uno_a_uno_supervision_lideres(integer) from public, anon;
grant execute on function public.uno_a_uno_supervision_lideres(integer) to authenticated, service_role;
