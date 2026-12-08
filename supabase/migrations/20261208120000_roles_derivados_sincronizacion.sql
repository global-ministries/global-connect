-- noqa: insert-into (every INSERT lives inside a function body; no data is written here)
-- Roles derivados (odd/tasks/roles-derivados.md, T1, S1-S5): the system roles
-- 'lider' and 'director-etapa' follow the Grupos de Vida assignments that
-- already exist, so they stop drifting apart.
--
-- What:
--   1. 'lider' (S3) is ADDED when a person is grupo_miembros.rol = 'Líder' with
--      COALESCE(estado, 'activo') = 'activo' and fecha_salida IS NULL, in a
--      group with activo true and eliminado false. Fires on grupo_miembros
--      (insert, or update of rol, estado, fecha_salida, grupo_id, usuario_id:
--      CSV import, planner and solicitudes RPCs included) and on grupos
--      (update of activo, eliminado: reactivating or restoring a group gives
--      'lider' to its active Líderes). A Colíder never gets it (S1).
--   2. 'director-etapa' (S4) is ADDED when a segmento_lideres row with
--      tipo_lider = 'director_etapa' is inserted or updated (tipo_lider,
--      usuario_id). 'director-general' is not derived (stays manual).
--   3. Nothing is ever removed by the sync (S2): leaving a group, a Líder row
--      becoming inactive or a group being deactivated keeps the role; an admin
--      reviews it. Every insert is idempotent (ON CONFLICT ON CONSTRAINT
--      usuario_roles_unico DO NOTHING).
--   4. cambiar_rol_usuarios (20261208110000_cambiar_rol_atomico.sql) is
--      redefined with the same signature, guards and errors; only what it
--      deletes changes (S5). Among the managed roles of the listed people it
--      no longer deletes:
--        - 'miembro', ever;
--        - 'lider' while the person qualifies under S3 (the rule of 1);
--        - 'director-etapa' while the person has a segmento_lideres row with
--          tipo_lider = 'director_etapa' (the rule of 2).
--      Because those rows can stay, the new role is inserted only for the
--      people that do not hold it yet; a repeated id in p_usuario_ids still
--      fails on usuario_roles_unico (23505) and rolls the whole call back,
--      except when the person already kept the requested role (then the call
--      succeeds with the same final state).
--
-- Who: the three trigger functions run as their owner (definer; they write
-- usuario_roles whatever the role of the writer of grupo_miembros, grupos or
-- segmento_lideres) and nobody may execute them directly.
--
-- Blast radius: three new triggers and their functions; cambiar_rol_usuarios
-- keeps more rows than before. Writes usuario_roles only, only adding
-- 'lider' / 'director-etapa' rows. Existing data is repaired separately by
-- 20261208130000_roles_derivados_reparacion.sql (S6).
--
-- Rollback:
--   drop trigger if exists grupo_miembros_rol_lider on public.grupo_miembros;
--   drop trigger if exists grupos_rol_lider on public.grupos;
--   drop trigger if exists segmento_lideres_rol_director_etapa on public.segmento_lideres;
--   drop function if exists public.grupo_miembros_asignar_rol_lider();
--   drop function if exists public.grupos_asignar_rol_lider();
--   drop function if exists public.segmento_lideres_asignar_rol_director_etapa();
--   then run the create of cambiar_rol_usuarios in 20261208110000_cambiar_rol_atomico.sql again.
--
-- Test: supabase/tests/roles-derivados-sincronizacion.test.sql

-- 1. 'lider' from grupo_miembros ---------------------------------------------
CREATE OR REPLACE FUNCTION public.grupo_miembros_asignar_rol_lider()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.rol = 'Líder'
     AND COALESCE(NEW.estado, 'activo') = 'activo'
     AND NEW.fecha_salida IS NULL
     AND EXISTS (
       SELECT 1 FROM public.grupos g
        WHERE g.id = NEW.grupo_id AND g.activo IS TRUE AND g.eliminado IS FALSE
     )
  THEN
    INSERT INTO public.usuario_roles (usuario_id, rol_id)
    SELECT NEW.usuario_id, r.id
      FROM public.roles_sistema r
     WHERE r.nombre_interno = 'lider'
    ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING;
  END IF;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.grupo_miembros_asignar_rol_lider() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.grupo_miembros_asignar_rol_lider() IS
  'Trigger on grupo_miembros: an active Líder (estado activo, no fecha_salida) of an active, not deleted group gets the lider system role. Only adds.';

DROP TRIGGER IF EXISTS grupo_miembros_rol_lider ON public.grupo_miembros;
CREATE TRIGGER grupo_miembros_rol_lider
  AFTER INSERT OR UPDATE OF rol, estado, fecha_salida, grupo_id, usuario_id ON public.grupo_miembros
  FOR EACH ROW
  EXECUTE FUNCTION public.grupo_miembros_asignar_rol_lider();

-- 2. 'lider' when a group is reactivated or restored ------------------------
CREATE OR REPLACE FUNCTION public.grupos_asignar_rol_lider()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.activo IS TRUE AND NEW.eliminado IS FALSE THEN
    INSERT INTO public.usuario_roles (usuario_id, rol_id)
    SELECT DISTINCT gm.usuario_id, r.id
      FROM public.grupo_miembros gm
      JOIN public.roles_sistema r ON r.nombre_interno = 'lider'
     WHERE gm.grupo_id = NEW.id
       AND gm.rol = 'Líder'
       AND COALESCE(gm.estado, 'activo') = 'activo'
       AND gm.fecha_salida IS NULL
    ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING;
  END IF;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.grupos_asignar_rol_lider() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.grupos_asignar_rol_lider() IS
  'Trigger on grupos: when a group is active and not deleted after an update of activo/eliminado, its active Líderes get the lider system role. Only adds.';

DROP TRIGGER IF EXISTS grupos_rol_lider ON public.grupos;
CREATE TRIGGER grupos_rol_lider
  AFTER UPDATE OF activo, eliminado ON public.grupos
  FOR EACH ROW
  EXECUTE FUNCTION public.grupos_asignar_rol_lider();

-- 3. 'director-etapa' from segmento_lideres ---------------------------------
CREATE OR REPLACE FUNCTION public.segmento_lideres_asignar_rol_director_etapa()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.tipo_lider = 'director_etapa' THEN
    INSERT INTO public.usuario_roles (usuario_id, rol_id)
    SELECT NEW.usuario_id, r.id
      FROM public.roles_sistema r
     WHERE r.nombre_interno = 'director-etapa'
    ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING;
  END IF;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.segmento_lideres_asignar_rol_director_etapa() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.segmento_lideres_asignar_rol_director_etapa() IS
  'Trigger on segmento_lideres: a director_etapa row gives its person the director-etapa system role. Only adds.';

DROP TRIGGER IF EXISTS segmento_lideres_rol_director_etapa ON public.segmento_lideres;
CREATE TRIGGER segmento_lideres_rol_director_etapa
  AFTER INSERT OR UPDATE OF tipo_lider, usuario_id ON public.segmento_lideres
  FOR EACH ROW
  EXECUTE FUNCTION public.segmento_lideres_asignar_rol_director_etapa();

-- 4. cambiar_rol_usuarios keeps the derived roles (S5) ----------------------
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

  -- The managed roles go, except miembro (always) and the roles the person
  -- still holds through Grupos de Vida (S3, S4).
  delete from public.usuario_roles ur
   using public.roles_sistema rs
   where rs.id = ur.rol_id
     and ur.usuario_id = any (p_usuario_ids)
     and rs.nombre_interno = any (v_manejados)
     and rs.nombre_interno <> 'miembro'
     and not (
       rs.nombre_interno = 'lider'
       and exists (
         select 1
           from public.grupo_miembros gm
           join public.grupos g on g.id = gm.grupo_id
          where gm.usuario_id = ur.usuario_id
            and gm.rol = 'Líder'
            and coalesce(gm.estado, 'activo') = 'activo'
            and gm.fecha_salida is null
            and g.activo is true
            and g.eliminado is false
       )
     )
     and not (
       rs.nombre_interno = 'director-etapa'
       and exists (
         select 1
           from public.segmento_lideres sl
          where sl.usuario_id = ur.usuario_id
            and sl.tipo_lider = 'director_etapa'
       )
     );

  -- One row per element of p_usuario_ids unless the person kept it above; a
  -- repeated id still fails on usuario_roles_unico unless the role was kept.
  insert into public.usuario_roles (usuario_id, rol_id)
  select x.usuario_id, v_rol
    from unnest(p_usuario_ids) as x(usuario_id)
   where not exists (
     select 1 from public.usuario_roles ur where ur.usuario_id = x.usuario_id and ur.rol_id = v_rol
   );
end;
$$;

revoke all on function public.cambiar_rol_usuarios(uuid, uuid[], text) from public, anon;
grant execute on function public.cambiar_rol_usuarios(uuid, uuid[], text) to authenticated;
