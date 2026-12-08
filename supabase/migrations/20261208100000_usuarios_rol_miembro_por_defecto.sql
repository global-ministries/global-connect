-- Every person is a member.
--
-- Several creating paths (Niños, Mi familia, Estudiantes, Talleres spouse,
-- account sign-up) insert a usuarios row without any usuario_roles row, so the
-- person shows "Sin rol". The database now owns the default: at commit, a
-- person with no system role gets 'miembro'. A creating function that wrote a
-- role itself (any role) keeps it alone. People without a role today get
-- 'miembro' too.
--
-- Test: supabase/tests/usuarios-rol-miembro-por-defecto.test.sql

-- 1. New people get 'miembro' ------------------------------------------------
CREATE OR REPLACE FUNCTION public.usuarios_asignar_rol_miembro_por_defecto()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  -- The creating function may have written a role itself.
  IF EXISTS (SELECT 1 FROM public.usuario_roles ur WHERE ur.usuario_id = NEW.id) THEN
    RETURN NULL;
  END IF;

  -- The person may have been deleted later in the same transaction.
  IF NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = NEW.id) THEN
    RETURN NULL;
  END IF;

  -- noqa: insert-into (the linter points at the line before an INSERT)
  INSERT INTO public.usuario_roles (usuario_id, rol_id) -- noqa: insert-into
  SELECT NEW.id, r.id
    FROM public.roles_sistema r
   WHERE r.nombre_interno = 'miembro'
  ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.usuarios_asignar_rol_miembro_por_defecto() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.usuarios_asignar_rol_miembro_por_defecto() IS
  'Deferred trigger on usuarios: at commit, a person with no usuario_roles row gets the miembro system role.';

DROP TRIGGER IF EXISTS usuarios_rol_miembro_por_defecto ON public.usuarios;
CREATE CONSTRAINT TRIGGER usuarios_rol_miembro_por_defecto
  AFTER INSERT ON public.usuarios
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.usuarios_asignar_rol_miembro_por_defecto();

-- 2. People without a role today become members ------------------------------
-- noqa: insert-into (the linter points at the line before an INSERT)
INSERT INTO public.usuario_roles (usuario_id, rol_id) -- noqa: insert-into
SELECT u.id, r.id
  FROM public.usuarios u
  JOIN public.roles_sistema r ON r.nombre_interno = 'miembro'
 WHERE NOT EXISTS (
   SELECT 1 FROM public.usuario_roles ur WHERE ur.usuario_id = u.id
 )
ON CONFLICT ON CONSTRAINT usuario_roles_unico DO NOTHING;
