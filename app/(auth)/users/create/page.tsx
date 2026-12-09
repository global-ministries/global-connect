
import { redirect } from "next/navigation"
import { exigirAcceso } from "@/lib/navegacion/acceso"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import UserCreateForm from "@/components/forms/UserCreateForm"

import { PaginaSistema } from '@/components/ui/sistema-diseno'

export default async function CreateUserPage() {
  // The menu's Usuarios rule (guardian-unico S7), then puede_crear_usuario as before
  await exigirAcceso('/users/create')
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect('/')
  }
  const { data: permitido } = await supabase.rpc('puede_crear_usuario' as any, {
    p_auth_id: user.id,
  })
  if (!permitido) {
    redirect('/users')
  }

  return (
    <PaginaSistema
      titulo="Agregar persona"
      regreso={{ href: '/users', texto: 'Volver a Usuarios' }}
    >
      <UserCreateForm />
    </PaginaSistema>
  )
}
