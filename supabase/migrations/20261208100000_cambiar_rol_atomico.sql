-- noqa: insert-into
-- «Cambiar rol» of the people list and the ficha, in one transaction
-- (odd/tasks/seguridad-fase-0.md, T3, S5).
--
-- Why: app/api/usuarios/cambiar-rol/route.ts deleted the managed roles of the
-- people with the service client and then inserted the new one in a second
-- request. When the insert failed (a duplicate id in the list, an unknown
-- person, a network error) the delete stayed: the people were left without a
-- role.
--
-- What: cambiar_rol_usuarios(p_auth_id, p_usuario_ids, p_rol) → void. One
-- function = one transaction: either every row changes or none does. Same
-- semantics as the route had (they are redesigned in phase 1, not here):
--   - the managed set is the six roles_sistema rows whose nombre_interno is
--     miembro, lider, pastor, director-etapa, director-general or admin;
--   - for every usuario_id in p_usuario_ids, its usuario_roles rows with a
--     managed rol are deleted (other roles stay);
--   - one usuario_roles row (usuario_id, rol of p_rol) is inserted per element
--     of p_usuario_ids, as given (a repeated id fails on usuario_roles_unico,
--     as before; now nothing is deleted either).
-- Who: only the person in the session (p_auth_id must be auth.uid(); no
-- service_role path, nothing calls it) and only when they hold the admin role
-- (the route's check: obtener_roles_usuario includes 'admin').
--
-- Errors (the route turns them into Spanish): 42501 'sin_autoridad' (no
-- session, another identity, not admin); 22023 'rol_invalido' (p_rol is not
-- one of the six), 'rol_no_encontrado' (not in roles_sistema). Constraint
-- errors (usuario_roles_unico, the usuario FK) roll the whole call back.
--
-- Blast radius: one new function, executable by authenticated only. Writes
-- usuario_roles (and whatever its triggers write) of the listed people only.
-- No existing object changes.
--
-- Rollback:
--   drop function if exists public.cambiar_rol_usuarios(uuid, uuid[], text);
-- (the route of this same change calls it, so revert the route too).

create or replace function public.cambiar_rol_usuarios(p_auth_id uuid, p_usuario_ids uuid[], p_rol text)
returns void
language plpgsql
volatile
security definer
set search_path to ''
as $$
declare
  v_actor uuid;
  v_rol uuid;
  v_manejados constant text[] := array['miembro', 'lider', 'pastor', 'director-etapa', 'director-general', 'admin'];
begin
  -- The caller is the person in the session.
  if auth.uid() is null or p_auth_id is distinct from auth.uid() then
    raise exception 'sin_autoridad' using errcode = '42501';
  end if;
  select u.id into v_actor from public.usuarios u where u.auth_id = p_auth_id;
  if v_actor is null or not exists (
    select 1
      from public.usuario_roles ur
      join public.roles_sistema rs on rs.id = ur.rol_id
     where ur.usuario_id = v_actor and rs.nombre_interno = 'admin'
  ) then
    raise exception 'sin_autoridad' using errcode = '42501';
  end if;

  if p_rol is null or not (p_rol = any (v_manejados)) then
    raise exception 'rol_invalido' using errcode = '22023';
  end if;
  select rs.id into v_rol from public.roles_sistema rs where rs.nombre_interno = p_rol;
  if v_rol is null then
    raise exception 'rol_no_encontrado' using errcode = '22023';
  end if;

  delete from public.usuario_roles ur
   where ur.usuario_id = any (p_usuario_ids)
     and ur.rol_id in (select rs.id from public.roles_sistema rs where rs.nombre_interno = any (v_manejados));

  insert into public.usuario_roles (usuario_id, rol_id)
  select x.usuario_id, v_rol from unnest(p_usuario_ids) as x(usuario_id);
end;
$$;

revoke all on function public.cambiar_rol_usuarios(uuid, uuid[], text) from public, anon;
grant execute on function public.cambiar_rol_usuarios(uuid, uuid[], text) to authenticated;
