'use client'

/**
 * «Me interesa» in a Grupo de Vida (odd/tasks/recien-llegados.md T3, S1):
 * the optional day and zone, then a warm confirmation with the invitation to
 * Grupos de Corto Plazo (InvitacionCortoPlazo), never saying it comes first.
 * With an open interest it opens on the confirmation. Registering refreshes
 * the home so the tile says «Ya registraste tu interés». The database checks
 * age and a current group again (registrarInteresGrupoVida).
 */
import { useId, useState, type FormEvent, type ReactElement } from 'react'
import { useRouter } from 'next/navigation'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { BotonSistema, CamposSistema, InputSistema, SelectSistema } from '@/components/ui/sistema-diseno'
import { registrarInteresGrupoVida } from '@/lib/actions/interes.actions'
import type { TallerCortoPlazo } from '@/lib/platform/interes/corto-plazo'
import { DIAS_SEMANA, MAX_ZONA, type DiaSemana, type InteresGrupoVidaMio } from '@/lib/platform/interes/grupo-vida'

import { InvitacionCortoPlazo } from './invitacion-corto-plazo'

const CUALQUIER_DIA = ''
const OPCIONES_DIA = [{ valor: CUALQUIER_DIA, etiqueta: 'Cualquier día' }, ...DIAS_SEMANA.map((d) => ({ valor: d, etiqueta: d }))]

export interface FormularioGrupoVidaProps {
  readonly mio: InteresGrupoVidaMio | null
  readonly cortoPlazo: readonly TallerCortoPlazo[]
}

export function FormularioGrupoVida({ mio, cortoPlazo }: FormularioGrupoVidaProps): ReactElement {
  const id = useId()
  const router = useRouter()
  const [registrado, setRegistrado] = useState(mio !== null)
  const [dia, setDia] = useState(CUALQUIER_DIA)
  const [zona, setZona] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    setError(null)
    setEnviando(true)
    const r = await registrarInteresGrupoVida({ dia: dia ? (dia as DiaSemana) : null, zona: zona.trim() || null })
    setEnviando(false)
    if (!r.ok) {
      setError(r.message)
      return
    }
    setRegistrado(true)
    router.refresh()
  }

  if (registrado) {
    return (
      <div className="grid gap-6">
        <div role="status" className="grid gap-1 rounded-2xl bg-brand-tint p-4 text-brand-text">
          <p className="text-[17px] font-semibold">¡Qué alegría! Ya registraste tu interés.</p>
          <p className="text-[15px] text-foreground">Te escribiremos para ayudarte a encontrar un Grupo de Vida cerca de ti.</p>
        </div>
        <InvitacionCortoPlazo talleres={cortoPlazo} />
      </div>
    )
  }

  return (
    <form id={id} onSubmit={enviar} noValidate className="grid gap-5">
      <p className="text-[15px] text-foreground">Un Grupo de Vida es un grupo pequeño que se reúne cada semana en una casa. Cuéntanos qué te queda mejor.</p>
      <CamposSistema>
        <SelectSistema label="Día que prefieres (opcional)" value={dia} onValueChange={setDia} opciones={OPCIONES_DIA} />
        <InputSistema
          label="Zona o sector (opcional)"
          placeholder="Ej.: Cabudare, Zona Este"
          maxLength={MAX_ZONA}
          value={zona}
          onChange={(e) => setZona(e.target.value)}
        />
      </CamposSistema>
      {error && <AvisoFormulario tono="error">{error}</AvisoFormulario>}
      <BotonSistema type="submit" tamaño="lg" cargando={enviando} className="w-full sm:w-auto sm:justify-self-start">
        Me interesa
      </BotonSistema>
    </form>
  )
}
