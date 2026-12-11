'use client'

/**
 * «Quiero servir» (odd/tasks/recien-llegados.md T3, S5): every área the
 * person can pick (interes_servir_areas), grouped by ministry, and an
 * optional comment; after sending, «Te contactaremos pronto». An open request
 * shows its state instead. When the database answers that Próximo Paso is
 * missing, it links there. Sending refreshes the home so the tile shows the
 * state.
 */
import { useId, useState, type FormEvent, type ReactElement } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { BotonSistema, TextareaSistema } from '@/components/ui/sistema-diseno'
import { registrarInteresServir } from '@/lib/actions/interes.actions'
import { agruparAreas, MAX_COMENTARIO, type AreaServir, type EstadoServir, type SolicitudServirMia } from '@/lib/platform/interes/servir'
import { rutaProximoPaso } from '@/lib/platform/talleres/proximo-paso-registro'

export interface FormularioServirProps {
  readonly mia: SolicitudServirMia | null
  readonly areas: readonly AreaServir[]
}

/** The state of an open request in the person's words (the tile reads it too). */
export function estadoSolicitudMia(estado: EstadoServir): string {
  return estado === 'contactado' ? 'Ya te contactamos' : 'Te contactaremos pronto'
}

function Confirmacion({ estado, areas }: { readonly estado: EstadoServir; readonly areas: readonly string[] }): ReactElement {
  return (
    <div role="status" className="grid gap-1 rounded-2xl bg-brand-tint p-4 text-brand-text">
      <p className="text-[17px] font-semibold">{estado === 'contactado' ? 'Ya te contactamos.' : '¡Gracias por querer servir! Te contactaremos pronto.'}</p>
      {areas.length > 0 && <p className="text-[15px] text-foreground">Elegiste: {areas.join(', ')}.</p>}
    </div>
  )
}

export function FormularioServir({ mia, areas }: FormularioServirProps): ReactElement {
  const id = useId()
  const router = useRouter()
  const [enviada, setEnviada] = useState<{ estado: EstadoServir; areas: string[] } | null>(
    mia ? { estado: mia.estado, areas: mia.areas.map((a) => a.nombre) } : null,
  )
  const [elegidas, setElegidas] = useState<readonly string[]>([])
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState<{ mensaje: string; proximoPaso: boolean } | null>(null)
  const [enviando, setEnviando] = useState(false)

  if (enviada) return <Confirmacion estado={enviada.estado} areas={enviada.areas} />

  if (areas.length === 0) {
    return <p className="text-[15px] text-muted-foreground">Por ahora no hay áreas disponibles. Vuelve a intentarlo más tarde.</p>
  }

  const alternar = (areaId: string) => setElegidas((actual) => (actual.includes(areaId) ? actual.filter((x) => x !== areaId) : [...actual, areaId]))

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    if (elegidas.length === 0) {
      setError({ mensaje: 'Elige al menos un área.', proximoPaso: false })
      return
    }
    setError(null)
    setEnviando(true)
    const r = await registrarInteresServir({ areas: elegidas, comentario: comentario.trim() || null })
    setEnviando(false)
    if (!r.ok) {
      setError({ mensaje: r.message, proximoPaso: r.codigo === 'falta_proximo_paso' })
      return
    }
    setEnviada({ estado: r.data.estado, areas: areas.filter((a) => elegidas.includes(a.id)).map((a) => a.nombre) })
    router.refresh()
  }

  return (
    <form id={id} onSubmit={enviar} noValidate className="grid gap-5">
      {agruparAreas(areas).map((grupo) => (
        <fieldset key={grupo.destino} className="grid gap-1">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{grupo.nombre}</legend>
          {grupo.areas.map((area) => (
            <label key={area.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl py-1.5 touch-manipulation">
              <input
                type="checkbox"
                checked={elegidas.includes(area.id)}
                onChange={() => alternar(area.id)}
                className="focus-ring size-5 shrink-0 accent-[var(--brand-strong)]"
              />
              <span className="min-w-0 text-[15px] text-foreground">{area.nombre}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <TextareaSistema label="Comentario (opcional)" filas={3} maxLength={MAX_COMENTARIO} value={comentario} onChange={(e) => setComentario(e.target.value)} />
      {error && (
        <div className="grid justify-items-start gap-2">
          <AvisoFormulario tono="error" className="w-full">
            {error.mensaje}
          </AvisoFormulario>
          {error.proximoPaso && (
            <BotonSistema asChild variante="outline">
              <Link href={rutaProximoPaso()}>Inscribirme en Próximo Paso</Link>
            </BotonSistema>
          )}
        </div>
      )}
      <BotonSistema type="submit" tamaño="lg" cargando={enviando} className="w-full sm:w-auto sm:justify-self-start">
        Enviar
      </BotonSistema>
    </form>
  )
}
