-- grupo_miembros writes stay inside the writer's groups (odd/tasks/roles-derivados.md,
-- T5, S8; review finding R1-001).
--
-- What:
--   1. The three write policies of public.grupo_miembros keep their names and
--      commands and now apply to authenticated with
--        public.es_director_de_grupo(public.get_my_internal_id(), grupo_id)
--        OR public.es_admin_o_pastor(auth.uid())
--      (INSERT in WITH CHECK, DELETE in USING, UPDATE in USING and WITH CHECK,
--      so a row cannot be moved into a group outside the writer's scope).
--      The SELECT policy "Los usuarios pueden ver los miembros de los grupos
--      permitidos" is not touched.
--   2. agregar_miembro_a_grupo, actualizar_rol_miembro,
--      eliminar_miembro_de_grupo, asignar_lider_matrimonio and crear_grupo are
--      no longer executable by authenticated, anon or PUBLIC.
--
-- Why: in production the three policies (from the baseline, not in this
-- folder) were
--   USING / WITH CHECK (es_director_de_grupo(get_my_internal_id(), grupo_id)
--                       OR tiene_rol_de_liderazgo(auth.uid()))
-- and tiene_rol_de_liderazgo is true for lider, director-etapa,
-- director-general, pastor and admin without looking at the group. So any
-- person with the lider role could add, change or remove members of any group
-- through the REST API, and, with the lider sync of 20261208120000 (S3), make
-- anybody Líder and so give them the lider role. es_director_de_grupo is true
-- only for a director_etapa or director_general of the group's segment;
-- es_admin_o_pastor keeps admin and pastor. Both answer only about the
-- session person. UPDATE and DELETE also need the unchanged SELECT policy
-- (puede_ver_grupo), so a director de etapa updates or deletes only rows of
-- the groups linked to them in director_etapa_grupos.
--
-- Callers (rg "from('grupo_miembros')" / "from(\"grupo_miembros\")" in app,
-- lib, components and hooks, 2026-12-08). Every write uses the service-role
-- client (createSupabaseAdminClient), which bypasses RLS:
--   app/api/import/grupos/route.ts:151           insert (admin)
--   lib/actions/group.actions.ts:211             insert of the first Líder (adminDb)
--   lib/actions/solicitudes-grupo.actions.ts:920 delete of the Líder (adminDb)
--   lib/actions/solicitudes-grupo.actions.ts:928 insert of the new Líder (adminDb)
-- Every other use only reads. The planner, solicitudes and
-- crear_grupo_con_director RPCs run as their owner (definer) and keep working.
--
-- The five functions have no caller in app, lib, components, hooks or scripts
-- (rg of each name: only lib/supabase/database.types.ts, a comment in
-- lib/actions/groupMember.actions.ts:33 and the planner action name
-- 'crear_grupo' in lib/platform/grupos-vida/planner/tipos.ts:189). In the
-- database, crear_grupo is called only by crear_grupo_con_director, SECURITY
-- DEFINER owned by postgres, so that call keeps its privilege. service_role
-- keeps its EXECUTE.
--
-- Blast radius: three policies on grupo_miembros and the EXECUTE of five
-- functions. No data changes. supabase/tests/definer-identidad-escrituras.test.sql
-- (catalog part e) pinned authenticated EXECUTE on crear_grupo and
-- asignar_lider_matrimonio and now reports that change.
--
-- Rollback (as recorded on staging before applying, 2026-12-08; the three
-- policies applied to {public}):
--   DROP POLICY IF EXISTS "Solo directores pueden gestionar miembros en grupos (INSERT)" ON public.grupo_miembros;
--   CREATE POLICY "Solo directores pueden gestionar miembros en grupos (INSERT)" ON public.grupo_miembros
--     FOR INSERT TO public WITH CHECK (es_director_de_grupo(get_my_internal_id(), grupo_id) OR tiene_rol_de_liderazgo(auth.uid()));
--   (the same, TO public, for UPDATE and DELETE with USING and no WITH CHECK)
--   GRANT EXECUTE ON FUNCTION public.agregar_miembro_a_grupo(uuid, uuid, uuid, public.enum_rol_grupo),
--     public.actualizar_rol_miembro(uuid, uuid, uuid, public.enum_rol_grupo),
--     public.eliminar_miembro_de_grupo(uuid, uuid, uuid),
--     public.asignar_lider_matrimonio(uuid, uuid, uuid, boolean),
--     public.crear_grupo(uuid, text, uuid, uuid, uuid) TO authenticated;
--
-- Test: supabase/tests/grupo-miembros-escritura-acotada.test.sql

-- 1. Write policies ---------------------------------------------------------
DROP POLICY IF EXISTS "Solo directores pueden gestionar miembros en grupos (INSERT)" ON public.grupo_miembros;
CREATE POLICY "Solo directores pueden gestionar miembros en grupos (INSERT)" ON public.grupo_miembros
  FOR INSERT TO authenticated
  WITH CHECK (public.es_director_de_grupo(public.get_my_internal_id(), grupo_id) OR public.es_admin_o_pastor(auth.uid()));

DROP POLICY IF EXISTS "Solo directores pueden gestionar miembros en grupos (UPDATE)" ON public.grupo_miembros;
CREATE POLICY "Solo directores pueden gestionar miembros en grupos (UPDATE)" ON public.grupo_miembros
  FOR UPDATE TO authenticated
  USING (public.es_director_de_grupo(public.get_my_internal_id(), grupo_id) OR public.es_admin_o_pastor(auth.uid()))
  WITH CHECK (public.es_director_de_grupo(public.get_my_internal_id(), grupo_id) OR public.es_admin_o_pastor(auth.uid()));

DROP POLICY IF EXISTS "Solo directores pueden gestionar miembros en grupos (DELETE)" ON public.grupo_miembros;
CREATE POLICY "Solo directores pueden gestionar miembros en grupos (DELETE)" ON public.grupo_miembros
  FOR DELETE TO authenticated
  USING (public.es_director_de_grupo(public.get_my_internal_id(), grupo_id) OR public.es_admin_o_pastor(auth.uid()));

COMMENT ON POLICY "Solo directores pueden gestionar miembros en grupos (INSERT)" ON public.grupo_miembros IS
  'S8 (odd/tasks/roles-derivados.md): only a director of the group''s segment (es_director_de_grupo) or an admin/pastor adds members. A lider no longer writes any group, so it cannot make somebody Líder and give them the lider role. App writes use the service-role client.';
COMMENT ON POLICY "Solo directores pueden gestionar miembros en grupos (UPDATE)" ON public.grupo_miembros IS
  'S8 (odd/tasks/roles-derivados.md): only a director of the group''s segment (es_director_de_grupo) or an admin/pastor changes members; WITH CHECK keeps the row inside a group the writer directs. A lider cannot promote anybody to Líder. App writes use the service-role client.';
COMMENT ON POLICY "Solo directores pueden gestionar miembros en grupos (DELETE)" ON public.grupo_miembros IS
  'S8 (odd/tasks/roles-derivados.md): only a director of the group''s segment (es_director_de_grupo) or an admin/pastor removes members. App writes use the service-role client.';

-- 2. Unused RPCs that write grupo_miembros ----------------------------------
REVOKE EXECUTE ON FUNCTION public.agregar_miembro_a_grupo(uuid, uuid, uuid, public.enum_rol_grupo) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.actualizar_rol_miembro(uuid, uuid, uuid, public.enum_rol_grupo) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.eliminar_miembro_de_grupo(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.asignar_lider_matrimonio(uuid, uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.crear_grupo(uuid, text, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
