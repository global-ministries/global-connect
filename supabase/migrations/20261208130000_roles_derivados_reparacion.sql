-- noqa: insert-into (the rows written here are the S6 repair, inside roles_derivados_reparar)
-- Roles derivados: data repair (odd/tasks/roles-derivados.md, T2, S6).
--
-- Why: before 20261208120000_roles_derivados_sincronizacion.sql the system
-- role 'lider' was given by hand, so it drifted from Grupos de Vida.
--
-- What, in one transaction, every row written or removed copied first into
-- public.usuario_roles_respaldo_20261208:
--   (a) 'lider' is added to every person who qualifies under S3 (Líder,
--       COALESCE(estado, 'activo') = 'activo', fecha_salida IS NULL, in a group
--       with activo true and eliminado false) and lacks it. Set-based, no
--       names.
--   (b) For the people whose usuario ids are listed below (decided by the
--       user: "Quitar líder, dejar miembro"), 'miembro' is ensured and then
--       'lider' is deleted. Nobody else is touched. The migration RAISES (and
--       nothing is applied) when the list is empty, or when an id does not
--       hold 'lider' today, or qualifies under S3 today, so it can never
--       remove a real leader or run twice.
--   Row counts are reported with RAISE NOTICE.
--
-- public.roles_derivados_reparar(uuid[]) does the work and runs as its caller
-- (this migration, or postgres in the test); nobody else may execute it.
--
-- Blast radius: usuario_roles rows of 'lider' (added for (a), deleted for (b))
-- and 'miembro' (added for (b) when missing). One new table with RLS enabled
-- and no policy (no client role reads it) and one new function.
--
-- Rollback (by hand, from the backup):
--   delete from public.usuario_roles ur
--    using public.usuario_roles_respaldo_20261208 b
--    where b.accion = 'insertada' and ur.id = b.usuario_rol_id;
--   insert into public.usuario_roles (id, usuario_id, rol_id)
--   select b.usuario_rol_id, b.usuario_id, b.rol_id
--     from public.usuario_roles_respaldo_20261208 b where b.accion = 'borrada'
--   on conflict do nothing;
--
-- Test: supabase/tests/roles-derivados-reparacion.test.sql

-- 1. Backup table -------------------------------------------------------------
CREATE TABLE public.usuario_roles_respaldo_20261208 (
  accion         text        NOT NULL CHECK (accion IN ('insertada', 'borrada')),
  motivo         text        NOT NULL,
  usuario_rol_id uuid        NOT NULL,
  usuario_id     uuid        NOT NULL,
  rol_id         uuid        NOT NULL,
  rol            text        NOT NULL,
  registrado_en  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.usuario_roles_respaldo_20261208 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.usuario_roles_respaldo_20261208 FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.usuario_roles_respaldo_20261208 IS
  'Backup of every usuario_roles row inserted or deleted by 20261208130000_roles_derivados_reparacion.sql (S6).';

-- 2. The repair ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.roles_derivados_reparar(p_quitar_lider uuid[])
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $$
DECLARE
  v_rechazados text;
  v_n integer;
BEGIN
  IF p_quitar_lider IS NULL OR cardinality(p_quitar_lider) = 0 THEN
    RAISE EXCEPTION 'roles_derivados_reparar: la lista de ids para quitar lider está vacía (IDS: completar antes de aplicar)';
  END IF;

  -- Every listed id must hold 'lider' today and must not qualify under S3.
  SELECT string_agg(coalesce(x.id::text, 'NULL'), ', ')
    INTO v_rechazados
    FROM unnest(p_quitar_lider) AS x(id)
   WHERE x.id IS NULL
      OR NOT EXISTS (
        SELECT 1
          FROM public.usuario_roles ur
          JOIN public.roles_sistema rs ON rs.id = ur.rol_id
         WHERE ur.usuario_id = x.id AND rs.nombre_interno = 'lider'
      )
      OR EXISTS (
        SELECT 1
          FROM public.grupo_miembros gm
          JOIN public.grupos g ON g.id = gm.grupo_id
         WHERE gm.usuario_id = x.id
           AND gm.rol = 'Líder'
           AND COALESCE(gm.estado, 'activo') = 'activo'
           AND gm.fecha_salida IS NULL
           AND g.activo IS TRUE
           AND g.eliminado IS FALSE
      );
  IF v_rechazados IS NOT NULL THEN
    RAISE EXCEPTION 'roles_derivados_reparar: estos ids no tienen lider o son Líder activo de un grupo activo: %', v_rechazados;
  END IF;

  -- (a) 'lider' for everyone who qualifies under S3 and lacks it.
  WITH nuevas AS (
    INSERT INTO public.usuario_roles (usuario_id, rol_id)
    SELECT DISTINCT gm.usuario_id, rs.id
      FROM public.grupo_miembros gm
      JOIN public.grupos g ON g.id = gm.grupo_id
      JOIN public.roles_sistema rs ON rs.nombre_interno = 'lider'
     WHERE gm.rol = 'Líder'
       AND COALESCE(gm.estado, 'activo') = 'activo'
       AND gm.fecha_salida IS NULL
       AND g.activo IS TRUE
       AND g.eliminado IS FALSE
    ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING
    RETURNING id, usuario_id, rol_id
  )
  INSERT INTO public.usuario_roles_respaldo_20261208 (accion, motivo, usuario_rol_id, usuario_id, rol_id, rol)
  SELECT 'insertada', 'S6a: Líder activo sin rol lider', n.id, n.usuario_id, n.rol_id, 'lider'
    FROM nuevas n;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'roles_derivados_reparar: (a) lider añadido a % persona(s)', v_n;

  -- (b) 'miembro' for the listed people who lack it ...
  WITH nuevas AS (
    INSERT INTO public.usuario_roles (usuario_id, rol_id)
    SELECT DISTINCT x.id, rs.id
      FROM unnest(p_quitar_lider) AS x(id)
      JOIN public.roles_sistema rs ON rs.nombre_interno = 'miembro'
    ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING
    RETURNING id, usuario_id, rol_id
  )
  INSERT INTO public.usuario_roles_respaldo_20261208 (accion, motivo, usuario_rol_id, usuario_id, rol_id, rol)
  SELECT 'insertada', 'S6b: quitar lider, dejar miembro', n.id, n.usuario_id, n.rol_id, 'miembro'
    FROM nuevas n;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'roles_derivados_reparar: (b) miembro añadido a % persona(s)', v_n;

  -- ... then their 'lider' goes.
  WITH borradas AS (
    DELETE FROM public.usuario_roles ur
     USING public.roles_sistema rs
     WHERE rs.id = ur.rol_id
       AND rs.nombre_interno = 'lider'
       AND ur.usuario_id = ANY (p_quitar_lider)
    RETURNING ur.id, ur.usuario_id, ur.rol_id
  )
  INSERT INTO public.usuario_roles_respaldo_20261208 (accion, motivo, usuario_rol_id, usuario_id, rol_id, rol)
  SELECT 'borrada', 'S6b: quitar lider, dejar miembro', b.id, b.usuario_id, b.rol_id, 'lider'
    FROM borradas b;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'roles_derivados_reparar: (b) lider quitado a % persona(s)', v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.roles_derivados_reparar(uuid[]) FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.roles_derivados_reparar(uuid[]) IS
  'One-off S6 repair of 20261208130000_roles_derivados_reparacion.sql: adds lider to active Líderes, and for the listed ids ensures miembro and removes lider. Backs every row up in usuario_roles_respaldo_20261208.';

-- 3. Run it -------------------------------------------------------------------
DO $reparacion$
DECLARE
  -- IDS: completados el 2026-12-08 (leídos de producción, iguales en staging)
  -- usuarios.id of the six people of S6 (b), read from the database right
  -- before applying; never names. Empty, the migration raises.
  -- Carolina Toro, Digmar Alvarado, Edgar Bolivar, Eugenio Zayas,
  -- Francisco Castañeda, Julibell de Durán (decision of 2026-12-08).
  c_quitar_lider constant uuid[] := ARRAY[
    'ecb0a82a-40ba-488a-bb79-9bc480e36adf',
    '9e25e859-077a-4699-a9d0-fa571f94dd1c',
    '24414e6f-c392-486f-9ada-a662d54d7ba9',
    'ac9fb8fc-bf45-4a1c-a3d6-2bf683cfe5e9',
    '69a01b18-fa74-4de8-bdfc-43c76343c2e5',
    '7695455f-ddff-4d05-aedf-13ca0fca27d7'
  ]::uuid[];
  -- IDS: fin
BEGIN
  -- A database built from scratch (local reset, CI, preview branch) has none of
  -- these people: there is nothing to repair there, so the migration skips
  -- instead of failing. Where any of them exists, the function's guards apply.
  IF NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = ANY (c_quitar_lider)) THEN
    RAISE NOTICE 'roles_derivados_reparar: ninguna persona de la lista existe en esta base; reparación omitida';
    RETURN;
  END IF;
  PERFORM public.roles_derivados_reparar(c_quitar_lider);
END;
$reparacion$;
