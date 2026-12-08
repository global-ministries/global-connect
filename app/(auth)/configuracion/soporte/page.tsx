import { grantSupportCapability, revokeSupportCapability } from '@/lib/actions/support-capabilities.actions'
import { SUPPORT_CAPABILITIES, SUPPORT_CAPABILITY_LABELS } from '@/lib/support/capabilities'
import { exigirAcceso } from '@/lib/navegacion/acceso'

import { BotonSistema, CamposSistema, InputSistema, PaginaSistema, SeccionesSistema, SelectSistema, TarjetaSistema, TextoSistema, TituloSistema } from '@/components/ui/sistema-diseno'

const CAPABILITY_OPTIONS = SUPPORT_CAPABILITIES.map((capability) => ({
  valor: capability,
  etiqueta: SUPPORT_CAPABILITY_LABELS[capability],
}))

export default async function SupportCapabilitiesPage() {
  // Admin, pastor or director general with support.manage (the registry rule of
  // /configuracion/soporte; lib/navegacion/registro.ts). The grant and revoke
  // actions check again on their own.
  await exigirAcceso('/configuracion/soporte')

  async function grantAction(formData: FormData) {
    'use server'
    await grantSupportCapability(String(formData.get('usuarioId') ?? ''), String(formData.get('capability') ?? ''))
  }

  async function revokeAction(formData: FormData) {
    'use server'
    await revokeSupportCapability(String(formData.get('usuarioId') ?? ''), String(formData.get('capability') ?? ''))
  }

  return (
    <PaginaSistema titulo="Configuracion de soporte" descripcion="Administra capacidades de soporte con cambios auditados y limitados al conjunto permitido.">
      {/* Each form keeps its fields in a CamposSistema row, so wide screens
          show user and capability side by side and phones stack them. */}
      <SeccionesSistema>
        <TarjetaSistema className="space-y-4">
          <TituloSistema nivel={2}>Capacidades permitidas</TituloSistema>
          <TextoSistema variante="sutil">Solo se pueden administrar support.view, support.reply y support.manage para usuarios staff o admin.</TextoSistema>
          <form action={grantAction} className="space-y-3">
            <CamposSistema>
              <InputSistema label="Usuario destino" name="usuarioId" required placeholder="UUID del usuario" />
              <SelectSistema label="Capacidad" name="capability" opciones={CAPABILITY_OPTIONS} defaultValue="support.view" />
            </CamposSistema>
            <BotonSistema type="submit">Otorgar capacidad</BotonSistema>
          </form>
          <form action={revokeAction} className="space-y-3">
            <CamposSistema>
              <InputSistema label="Usuario destino" name="usuarioId" required placeholder="UUID del usuario" />
              <SelectSistema label="Capacidad" name="capability" opciones={CAPABILITY_OPTIONS} defaultValue="support.view" />
            </CamposSistema>
            <BotonSistema type="submit" variante="outline">Revocar capacidad</BotonSistema>
          </form>
        </TarjetaSistema>
      </SeccionesSistema>
    </PaginaSistema>
  )
}
