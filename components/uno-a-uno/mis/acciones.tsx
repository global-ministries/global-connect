'use client'

/**
 * The actions of «Mis 1 a 1» for whoever leads (odd/tasks/uno-a-uno.md,
 * T13d-2): schedule, register (scheduled or not), reschedule and cancel. One
 * provider owns which panel is open, so the desktop header buttons, the rows
 * of the screen, the person panel and the phone FAB open the same panels. A
 * panel is remounted on each open, so its fields always start fresh.
 */

import { createContext, useCallback, useContext, useState, type ReactElement, type ReactNode } from 'react'
import { CalendarPlus, NotebookPen } from 'lucide-react'

import { BotonSistema } from '@/components/ui/sistema-diseno'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import type { UnoAUno } from '@/lib/uno-a-uno/vista'

import { AgendarUnoAUno } from '../agendar-uno-a-uno'
import { CancelarUnoAUno } from '../cancelar-uno-a-uno'
import { RegistrarUnoAUno } from '../registrar-uno-a-uno'
import { ReprogramarUnoAUno } from '../reprogramar-uno-a-uno'
import type { OpcionPersona } from './modelo'

export type AccionUnoAUno =
  | { readonly tipo: 'agendar'; readonly personaId?: string | null }
  | { readonly tipo: 'registrar-sin-agenda'; readonly personaId?: string | null }
  | { readonly tipo: 'registrar'; readonly unoAUno: UnoAUno }
  | { readonly tipo: 'reprogramar'; readonly unoAUno: UnoAUno }
  | { readonly tipo: 'cancelar'; readonly unoAUno: UnoAUno }

const ContextoAcciones = createContext<((accion: AccionUnoAUno) => void) | null>(null)

/** Opens one of the panels; throws outside ProveedorAcciones. */
export function useAbrirAccion(): (accion: AccionUnoAUno) => void {
  const abrir = useContext(ContextoAcciones)
  if (!abrir) throw new Error('useAbrirAccion needs ProveedorAcciones')
  return abrir
}

interface Props {
  readonly yoId: string | null
  readonly lista: readonly UnoAUno[]
  readonly acuerdos: readonly Acuerdo[]
  readonly opciones: readonly OpcionPersona[]
  readonly children: ReactNode
}

export function ProveedorAcciones({ yoId, lista, acuerdos, opciones, children }: Props): ReactElement {
  const [estado, setEstado] = useState<{ accion: AccionUnoAUno | null; abierto: boolean; vez: number }>({
    accion: null,
    abierto: false,
    vez: 0,
  })
  const abrir = useCallback((accion: AccionUnoAUno) => {
    setEstado((actual) => ({ accion, abierto: true, vez: actual.vez + 1 }))
  }, [])
  const cambiarAbierto = (abierto: boolean) => setEstado((actual) => ({ ...actual, abierto }))
  const { accion, abierto, vez } = estado

  return (
    <ContextoAcciones.Provider value={abrir}>
      {children}
      {accion?.tipo === 'agendar' ? (
        <AgendarUnoAUno
          key={vez}
          abierto={abierto}
          onAbiertoChange={cambiarAbierto}
          opciones={opciones}
          lista={lista}
          personaId={accion.personaId}
        />
      ) : null}
      {accion?.tipo === 'registrar-sin-agenda' ? (
        <RegistrarUnoAUno
          key={vez}
          abierto={abierto}
          onAbiertoChange={cambiarAbierto}
          yoId={yoId}
          acuerdos={acuerdos}
          opciones={opciones}
          lista={lista}
          personaId={accion.personaId}
        />
      ) : null}
      {accion?.tipo === 'registrar' ? (
        <RegistrarUnoAUno
          key={vez}
          abierto={abierto}
          onAbiertoChange={cambiarAbierto}
          yoId={yoId}
          acuerdos={acuerdos}
          unoAUno={accion.unoAUno}
        />
      ) : null}
      {accion?.tipo === 'reprogramar' ? (
        <ReprogramarUnoAUno key={vez} abierto={abierto} onAbiertoChange={cambiarAbierto} unoAUno={accion.unoAUno} />
      ) : null}
      {accion?.tipo === 'cancelar' ? (
        <CancelarUnoAUno key={vez} abierto={abierto} onAbiertoChange={cambiarAbierto} unoAUno={accion.unoAUno} />
      ) : null}
    </ContextoAcciones.Provider>
  )
}

/** The desktop header actions: «Registrar sin agenda» and the one primary «Agendar 1 a 1». */
export function BotonesCabecera(): ReactElement {
  const abrir = useAbrirAccion()
  return (
    <>
      <BotonSistema
        type="button"
        variante="outline"
        tamaño="sm"
        icono={NotebookPen}
        onClick={() => abrir({ tipo: 'registrar-sin-agenda' })}
      >
        Registrar sin agenda
      </BotonSistema>
      <BotonSistema type="button" variante="primario" tamaño="sm" icono={CalendarPlus} onClick={() => abrir({ tipo: 'agendar' })}>
        Agendar 1 a 1
      </BotonSistema>
    </>
  )
}
