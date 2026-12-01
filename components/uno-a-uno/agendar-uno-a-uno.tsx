'use client'

/**
 * «Agendar 1 a 1» (odd/tasks/uno-a-uno.md, T4; T13d-2, design/uno-a-uno-acuerdos/
 * 10, 16, 17): a side panel of at least half the screen (a bottom sheet on
 * phones) with «Con quién» (the user's first line; «Otros de tu cadena» is
 * phase 2), «Quiénes participan» when the person is a couple the user leads
 * or the user's spouse also leads them (S13.18, «De tu lado» and «Con», «en
 * pareja» by default and each sent only when changed) and «Cuándo y
 * dónde». The parent owns the open state and remounts it on each open, so the
 * fields start empty (or with the person chosen from a row). Submits through
 * agendarUnoAUno, which revalidates /mis-uno-a-uno; a failure shows the
 * server's message and keeps every field.
 */

import { useId, useState, useTransition, type ReactElement } from 'react'
import { CalendarPlus } from 'lucide-react'

import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { BotonSistema } from '@/components/ui/sistema-diseno'
import { agendarUnoAUno } from '@/app/(auth)/mis-uno-a-uno/actions'
import { hoyEnCaracas } from '@/lib/uno-a-uno/fecha'
import type { UnoAUno } from '@/lib/uno-a-uno/vista'

import { CampoConQuien, CamposCuando, CITA_VACIA, citaCompleta, type ValoresCita } from './campos-cita'
import { opcionDePersona, type OpcionPersona } from './mis/modelo'
import { argumentosPareja, CampoPareja, EN_PAREJA } from './mis/pareja'

interface Props {
  readonly abierto: boolean
  readonly onAbiertoChange: (abierto: boolean) => void
  readonly opciones: readonly OpcionPersona[]
  readonly lista: readonly UnoAUno[]
  /** The person chosen from a row («Agendar» in «Más tiempo sin 1 a 1»). */
  readonly personaId?: string | null
}

export function AgendarUnoAUno({ abierto, onAbiertoChange, opciones, lista, personaId }: Props): ReactElement {
  const formulario = useId()
  const [pendiente, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [hoy] = useState(() => hoyEnCaracas())
  const [valores, setValores] = useState<ValoresCita>(() => ({
    ...CITA_VACIA,
    dirigidoId: opcionDePersona(opciones, personaId)?.valor ?? '',
  }))
  const [pareja, setPareja] = useState(EN_PAREJA)
  const [ladoLider, setLadoLider] = useState(EN_PAREJA)
  const opcion = opciones.find((o) => o.valor === valores.dirigidoId) ?? null
  const puedeEnviar = !pendiente && opcion !== null && citaCompleta(valores)

  function enviar(): void {
    if (!puedeEnviar || !opcion) return
    setError(null)
    startTransition(async () => {
      const resultado = await agendarUnoAUno({
        ...argumentosPareja(opcion, pareja, ladoLider),
        fecha: valores.fecha,
        hora: valores.hora,
        lugar: valores.lugar,
      })
      if (resultado.ok) onAbiertoChange(false)
      else setError(resultado.message)
    })
  }

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={onAbiertoChange}
      titulo="Agendar 1 a 1"
      descripcion="Recibirán un recordatorio el día anterior."
      ancho="xl"
      pie={
        <>
          <BotonSistema type="button" variante="outline" onClick={() => onAbiertoChange(false)} disabled={pendiente}>
            Volver
          </BotonSistema>
          <BotonSistema
            type="submit"
            form={formulario}
            variante="primario"
            icono={CalendarPlus}
            cargando={pendiente}
            disabled={!puedeEnviar}
          >
            Agendar
          </BotonSistema>
        </>
      }
    >
      <form
        id={formulario}
        className="grid gap-6"
        onSubmit={(evento) => {
          evento.preventDefault()
          enviar()
        }}
      >
        <CampoConQuien
          opciones={opciones}
          lista={lista}
          valor={valores.dirigidoId}
          onCambio={(dirigidoId) => {
            setValores({ ...valores, dirigidoId })
            setPareja(EN_PAREJA)
            setLadoLider(EN_PAREJA)
          }}
        />
        {opcion ? (
          <CampoPareja opcion={opcion} valor={pareja} onCambio={setPareja} valorLider={ladoLider} onCambioLider={setLadoLider} />
        ) : null}
        <section aria-labelledby={`${formulario}-cuando`} className="grid gap-3">
          <h3 id={`${formulario}-cuando`} className="text-sm font-semibold text-foreground">
            Cuándo y dónde
          </h3>
          <CamposCuando valores={valores} onChange={setValores} fechaMin={hoy} />
        </section>
        {error ? (
          <p role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        ) : null}
      </form>
    </DetalleResponsivo>
  )
}
