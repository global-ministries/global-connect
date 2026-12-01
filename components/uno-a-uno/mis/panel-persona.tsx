'use client'

/**
 * The acuerdos of one person the user leads (odd/tasks/uno-a-uno.md, S13.2,
 * S13.4, S13.19; design/uno-a-uno-acuerdos/18): a side panel of at least half
 * the screen (a bottom sheet on phones) with the next 1:1 and its actions (or
 * «Agendar 1 a 1»), how long since the last one, and the living list of
 * acuerdos of every 1:1 the user led with that person, where only the user
 * ticks, edits, discards and reopens. Opening another action closes the
 * panel first, so two overlays never stack.
 */

import type { ReactElement } from 'react'
import { CalendarClock, CalendarPlus, CalendarX, MapPin, NotebookPen } from 'lucide-react'

import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { BotonSistema } from '@/components/ui/sistema-diseno'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { tiempoSinUnoAUno } from '@/lib/uno-a-uno/seguimiento'
import type { PersonaUnoAUno, UnoAUno } from '@/lib/uno-a-uno/vista'

import { useAbrirAccion, type AccionUnoAUno } from './acciones'
import { ListaAcuerdos } from './acuerdos'
import {
  fechaHoraLarga,
  nombreCompleto,
  primerNombre,
  proximoCon,
  textoHaceCorto,
  type PersonaLinea,
} from './modelo'

/** The person by id: the first line first, then anyone of the user's acuerdos or 1:1s (S13.15). */
function buscarPersona(
  personaId: string,
  linea: readonly PersonaLinea[],
  lista: readonly UnoAUno[],
  acuerdos: readonly Acuerdo[],
): PersonaUnoAUno | null {
  const deLinea = linea.find((p) => p.id === personaId)
  if (deLinea) return deLinea
  for (const fila of [...acuerdos, ...lista]) {
    if (fila.miLado !== 'lider') continue
    const persona = fila.dirigidos.find((p) => p.id === personaId)
    if (persona) return persona
  }
  return null
}

interface Props {
  readonly personaId: string | null
  readonly abierto: boolean
  readonly onCambioAbierto: (abierto: boolean) => void
  readonly yoId: string | null
  readonly linea: readonly PersonaLinea[]
  readonly lista: readonly UnoAUno[]
  readonly acuerdos: readonly Acuerdo[]
}

export function PanelPersona({ personaId, abierto, onCambioAbierto, yoId, linea, lista, acuerdos }: Props): ReactElement | null {
  const abrir = useAbrirAccion()
  const persona = personaId ? buscarPersona(personaId, linea, lista, acuerdos) : null
  if (!persona) return null

  const deLinea = linea.find((p) => p.id === persona.id)
  const contextos = deLinea?.contextos ?? []
  const proximo = proximoCon(lista, persona.id)
  const [tiempo] = tiempoSinUnoAUno([persona], lista)
  const suyos = acuerdos.filter((a) => a.miLado === 'lider' && a.dirigidos.some((p) => p.id === persona.id))
  const pendientes = suyos.filter((a) => a.estado === 'pendiente').length
  const nombre = primerNombre(persona)

  function accion(siguiente: AccionUnoAUno): void {
    onCambioAbierto(false)
    abrir(siguiente)
  }

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={onCambioAbierto}
      titulo={nombreCompleto(persona)}
      descripcion={contextos.length ? contextos.join(' · ') : undefined}
      ancho="xl"
    >
      <div className="grid gap-5">
        <section aria-label="Próximo 1 a 1" className="grid gap-3 rounded-xl border border-border/60 p-3.5">
          {proximo ? (
            <>
              <div className="grid gap-0.5">
                <p className="text-sm font-semibold text-foreground">{`Próximo 1 a 1: ${fechaHoraLarga(proximo.fechaHora)}`}</p>
                {proximo.lugar ? (
                  <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin aria-hidden className="size-3.5" />
                    {proximo.lugar}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <BotonSistema type="button" variante="primario" tamaño="sm" icono={NotebookPen} onClick={() => accion({ tipo: 'registrar', unoAUno: proximo })}>
                  Registrar
                </BotonSistema>
                <BotonSistema type="button" variante="outline" tamaño="sm" icono={CalendarClock} onClick={() => accion({ tipo: 'reprogramar', unoAUno: proximo })}>
                  Reprogramar
                </BotonSistema>
                <BotonSistema type="button" variante="ghost" tamaño="sm" icono={CalendarX} onClick={() => accion({ tipo: 'cancelar', unoAUno: proximo })}>
                  Cancelar
                </BotonSistema>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{`Sin 1 a 1 agendado con ${nombre}.`}</p>
              {/* A new 1:1 only with someone the user leads today (S13.15: the old acuerdos stay theirs). */}
              {deLinea ? (
                <BotonSistema type="button" variante="primario" tamaño="sm" icono={CalendarPlus} onClick={() => accion({ tipo: 'agendar', personaId: persona.id })}>
                  Agendar 1 a 1
                </BotonSistema>
              ) : null}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {!tiempo || tiempo.dias === null
              ? 'Aún no han tenido 1 a 1 contigo.'
              : `Último 1 a 1 contigo: ${textoHaceCorto(tiempo.dias)}.`}
          </p>
        </section>

        <section aria-labelledby="panel-acuerdos" className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="panel-acuerdos" className="text-sm font-semibold text-foreground">
              Acuerdos pendientes · <span className="font-mono tabular-nums">{pendientes}</span>
            </h3>
            <p className="text-xs text-muted-foreground">Solo tú los marcas, editas o descartas</p>
          </div>
          <ListaAcuerdos
            acuerdos={suyos}
            yoId={yoId}
            editable
            etiqueta={`Acuerdos con ${nombreCompleto(persona)}`}
            vacio={`No hay acuerdos pendientes con ${nombre}.`}
          />
          <p className="text-xs text-muted-foreground">
            {`Los acuerdos los ven ${nombre}, tú y tu cadena de supervisión. Solo tú los marcas como cumplidos.`}
          </p>
        </section>
      </div>
    </DetalleResponsivo>
  )
}
