'use client'

/**
 * «Reprogramar» a scheduled 1:1 (odd/tasks/uno-a-uno.md, T4; T13d-2,
 * design/uno-a-uno-acuerdos/19): a side panel of at least half the screen (a
 * bottom sheet on phones) with the current date struck through, the new
 * Caracas date and time (starting from the current ones), the place (starting
 * from the current one; sent only when it changes, blank clears it, T13d-5)
 * and what happens to the reminder. The database requires a future date and
 * resets the reminder.
 */

import { useId, useState, useTransition, type ReactElement } from 'react'
import { BellRing, CalendarClock } from 'lucide-react'

import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { BotonSistema, InputSistema } from '@/components/ui/sistema-diseno'
import { reprogramarUnoAUno } from '@/app/(auth)/mis-uno-a-uno/actions'
import { LIMITES_UNO_A_UNO } from '@/lib/uno-a-uno/errores'
import { hoyEnCaracas, partesEnCaracas } from '@/lib/uno-a-uno/fecha'
import { nombresDe, type UnoAUno } from '@/lib/uno-a-uno/vista'

import { fechaHoraLarga, primerNombre, unirConY } from './mis/modelo'

interface Props {
  readonly abierto: boolean
  readonly onAbiertoChange: (abierto: boolean) => void
  readonly unoAUno: UnoAUno
}

export function ReprogramarUnoAUno({ abierto, onAbiertoChange, unoAUno }: Props): ReactElement {
  const formulario = useId()
  const [pendiente, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [hoy] = useState(() => hoyEnCaracas())
  const [fecha, setFecha] = useState(() => partesEnCaracas(unoAUno.fechaHora).fecha)
  const [hora, setHora] = useState(() => partesEnCaracas(unoAUno.fechaHora).hora)
  const [lugar, setLugar] = useState(unoAUno.lugar ?? '')
  const otros = unirConY(unoAUno.dirigidos.map(primerNombre))
  const pendientes = unoAUno.acuerdosPendientes ?? 0
  const puedeEnviar = !pendiente && fecha !== '' && hora !== ''

  function enviar(): void {
    if (!puedeEnviar) return
    setError(null)
    startTransition(async () => {
      const nuevoLugar = lugar.trim()
      const resultado = await reprogramarUnoAUno({
        id: unoAUno.id,
        fecha,
        hora,
        ...(nuevoLugar === (unoAUno.lugar ?? '').trim() ? {} : { lugar: nuevoLugar }),
      })
      if (resultado.ok) onAbiertoChange(false)
      else setError(resultado.message)
    })
  }

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={onAbiertoChange}
      titulo={`Reprogramar 1 a 1 con ${nombresDe(unoAUno.dirigidos)}`}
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
            icono={CalendarClock}
            cargando={pendiente}
            disabled={!puedeEnviar}
          >
            Reprogramar
          </BotonSistema>
        </>
      }
    >
      <form
        id={formulario}
        className="grid gap-5"
        onSubmit={(evento) => {
          evento.preventDefault()
          enviar()
        }}
      >
        <section className="grid gap-1">
          <h3 className="text-sm font-semibold text-foreground">Agendado para</h3>
          <p className="text-sm text-muted-foreground line-through">{fechaHoraLarga(unoAUno.fechaHora)}</p>
          {unoAUno.lugar ? <p className="text-xs text-muted-foreground">{unoAUno.lugar}</p> : null}
        </section>
        <section className="grid gap-3">
          <h3 className="text-sm font-semibold text-foreground">Nueva fecha</h3>
          <div className="grid gap-4 @md:grid-cols-2">
            <InputSistema label="Fecha" type="date" min={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} />
            <InputSistema label="Hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
          </div>
          <InputSistema
            label="Lugar (opcional)"
            value={lugar}
            maxLength={LIMITES_UNO_A_UNO.lugar}
            onChange={(e) => setLugar(e.target.value)}
          />
        </section>
        <div className="flex gap-3 rounded-xl border border-info/30 bg-info/5 p-3 text-sm">
          <BellRing aria-hidden className="mt-0.5 size-4 shrink-0 text-info-text" />
          <div className="grid gap-1">
            <p className="font-medium text-foreground">El recordatorio se vuelve a enviar.</p>
            <p className="text-muted-foreground">{`${otros} y tú lo reciben el día anterior a la nueva fecha.`}</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {`${otros} ve la nueva fecha en sus próximos 1 a 1.`}
          {pendientes > 0 ? ` ${pendientes === 1 ? 'El acuerdo pendiente sigue igual.' : `Los ${pendientes} acuerdos pendientes siguen igual.`}` : ''}
        </p>
        {error ? (
          <p role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        ) : null}
      </form>
    </DetalleResponsivo>
  )
}
