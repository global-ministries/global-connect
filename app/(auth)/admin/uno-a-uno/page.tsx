/**
 * 1 a 1 — /admin/uno-a-uno (RSC), odd/tasks/uno-a-uno.md T13d-4.
 *
 * «Configuración de 1 a 1»: how often a 1 a 1 is expected, for everybody and
 * per dirección (S13.16, S13.23), and the pastor's direct line (S13.17,
 * S13.20). Admin only — the same rule the RPCs enforce
 * (20261201110000_uno_a_uno_configuracion.sql: uno_a_uno_config_guardar,
 * uno_a_uno_pastores and the line functions refuse anyone else with 42501).
 * The page asks exigirAcceso (the registry rule of its route, admin) before
 * any configuration is read.
 *
 * ?pastor=<id> chooses whose line is shown (the first pastor otherwise);
 * the client components reload the route after each change.
 *
 * Linked from the Administración section of the navigation («Configuración
 * de 1 a 1», admin only).
 */
import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { PaginaSistema } from '@/components/ui/sistema-diseno'
import { FrecuenciaUnoAUno } from '@/components/uno-a-uno/configuracion/frecuencia-uno-a-uno'
import { LineaPastor } from '@/components/uno-a-uno/configuracion/linea-pastor'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import {
  parsearConfiguracion,
  parsearLineaPastor,
  parsearPastores,
  type PersonaLineaPastor,
} from '@/lib/uno-a-uno/configuracion'

export const metadata = { title: 'Configuración de 1 a 1' }

interface ConfiguracionUnoAUnoPageProps {
  readonly searchParams?: Promise<{ readonly pastor?: string | readonly string[] }>
}

export default async function ConfiguracionUnoAUnoPage({ searchParams }: ConfiguracionUnoAUnoPageProps) {
  await exigirAcceso('/admin/uno-a-uno')
  const supabase = await createSupabaseServerClient()

  const [config, pastoresLeidos] = await Promise.all([
    supabase.rpc('uno_a_uno_config_leer'),
    supabase.rpc('uno_a_uno_pastores'),
  ])
  const configuracion = config.error ? null : parsearConfiguracion(config.data)
  const pastores = pastoresLeidos.error ? null : parsearPastores(pastoresLeidos.data)

  const pedido = (await searchParams)?.pastor
  const pastorId = pastores?.find((p) => p.id === pedido)?.id ?? pastores?.[0]?.id ?? null
  let linea: PersonaLineaPastor[] = []
  let errorLinea = false
  if (pastorId) {
    const leida = await supabase.rpc('uno_a_uno_linea_pastor_leer', { p_pastor: pastorId })
    errorLinea = Boolean(leida.error)
    linea = leida.error ? [] : parsearLineaPastor(leida.data)
  }

  return (
    <PaginaSistema
      titulo="Configuración de 1 a 1"
      descripcion="Cada cuánto se espera un 1 a 1 y quiénes forman la línea directa del pastor."
    >
      <AvisoFormulario tono="info">
        <b className="font-semibold">Solo un administrador puede cambiar esto.</b> Pastores, directores y líderes ven el
        resultado en Mis 1 a 1 y en Supervisión, pero no pueden editarlo.
      </AvisoFormulario>
      {configuracion ? (
        <FrecuenciaUnoAUno configuracion={configuracion} />
      ) : (
        <AvisoFormulario tono="error">No pudimos cargar la configuración. Recarga la página para intentarlo de nuevo.</AvisoFormulario>
      )}
      {pastores ? (
        <LineaPastor pastores={pastores} pastorId={pastorId} linea={linea} errorLinea={errorLinea} />
      ) : (
        <AvisoFormulario tono="error">No pudimos cargar los pastores. Recarga la página para intentarlo de nuevo.</AvisoFormulario>
      )}
    </PaginaSistema>
  )
}
