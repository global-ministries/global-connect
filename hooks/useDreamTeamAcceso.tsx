'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { contarPendientes, type ResumenPendientes } from '@/lib/platform/dream-team/pendientes'

/**
 * Dream Team access facts the client cannot derive from the session alone.
 *
 * `puedeRegistrar`: whether the user may register new people / fix fichas in
 * some equipo (dream_team_equipos_registrables, the volunteer coordinator of
 * an area). Their servicio mints no read capability, so the sidebar would not
 * link Mi equipo for them. The (auth) layout computes it once, server-side
 * (puedeRegistrarParaNavegacion), and provides it here. Outside the provider
 * it is false.
 *
 * `tieneServicio`: whether the user has an active servicio of their own
 * (dream_team_tiene_servicio, odd/tasks/mi-servicio-dream-team.md S4), the
 * credential of the «Mi servicio» menu entry; computed by the same layout read
 * (resolverCredenciales). Outside the provider it is false.
 *
 * `pasaAsistencia`: whether the user may take Dream Team attendance in some
 * área (dream_team_asistencia_marcables not empty,
 * odd/tasks/dream-team-asistencia.md T4, S2), the credential of the
 * «Asistencia» child of Dream Team; computed by the same layout read. Outside
 * the provider it is false.
 *
 * `atiendeInteresServir`: whether the user handles «Quiero servir» requests, as
 * the Dream Team director or a DPS / Estudiantes / Niños leader
 * (odd/tasks/recien-llegados.md T4, S5), the credential of the «Interesados en
 * servir» child of Dream Team; computed by the same layout read. Outside the
 * provider it is false.
 *
 * The "Pendientes" count (odd/tasks/dream-team-pendientes-director.md, T4) of
 * the menu badge: urgentes + por activar (contarPendientes,
 * odd/tasks/mi-servicio-dream-team.md S5), the number Inicio shows. Read ONCE
 * on the client, after mount, from GET /api/dream-team/pendientes, and only
 * when a menu that shows Pendientes asks for it (useUrgentesPendientes), so the
 * layout never waits for it. `null` until it arrives and on any error. The
 * Pendientes page and the Mi equipo strip hand it the summary they already
 * read (useFijarPendientesMenu).
 */
interface DreamTeamAcceso {
  readonly puedeRegistrar: boolean
  readonly tieneServicio: boolean
  readonly pasaAsistencia: boolean
  readonly atiendeInteresServir: boolean
  readonly urgentes: number | null
  readonly cargarUrgentes: () => void
  readonly fijarUrgentes: (urgentes: number | null) => void
}

const sinEfecto = (): void => undefined
const DreamTeamAccesoContext = createContext<DreamTeamAcceso>({
  puedeRegistrar: false,
  tieneServicio: false,
  pasaAsistencia: false,
  atiendeInteresServir: false,
  urgentes: null,
  cargarUrgentes: sinEfecto,
  fijarUrgentes: sinEfecto,
})

const URL_URGENTES = '/api/dream-team/pendientes'

async function leerUrgentes(): Promise<number | null> {
  try {
    const res = await fetch(URL_URGENTES, { cache: 'no-store' })
    if (!res.ok) return null
    const { pendientes } = (await res.json()) as { pendientes?: unknown }
    return typeof pendientes === 'number' && Number.isInteger(pendientes) && pendientes >= 0 ? pendientes : null
  } catch {
    return null
  }
}

export function DreamTeamAccesoProvider({
  puedeRegistrar,
  tieneServicio = false,
  pasaAsistencia = false,
  atiendeInteresServir = false,
  children,
}: {
  readonly puedeRegistrar: boolean
  readonly tieneServicio?: boolean
  readonly pasaAsistencia?: boolean
  readonly atiendeInteresServir?: boolean
  readonly children: ReactNode
}) {
  const [urgentes, setUrgentes] = useState<number | null>(null)
  const pedido = useRef(false)
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const cargarUrgentes = useCallback(() => {
    if (pedido.current) return
    pedido.current = true
    void leerUrgentes().then((valor) => {
      if (montado.current && valor !== null) setUrgentes(valor)
    })
  }, [])
  const fijarUrgentes = useCallback((valor: number | null) => {
    if (valor === null) return
    pedido.current = true
    setUrgentes(valor)
  }, [])

  const valor = useMemo(
    () => ({ puedeRegistrar, tieneServicio, pasaAsistencia, atiendeInteresServir, urgentes, cargarUrgentes, fijarUrgentes }),
    [puedeRegistrar, tieneServicio, pasaAsistencia, atiendeInteresServir, urgentes, cargarUrgentes, fijarUrgentes],
  )
  return <DreamTeamAccesoContext.Provider value={valor}>{children}</DreamTeamAccesoContext.Provider>
}

export const useDreamTeamAcceso = (): DreamTeamAcceso => useContext(DreamTeamAccesoContext)

/** The count of the badge; asks for it once when `activo` (the viewer sees Pendientes). */
export function useUrgentesPendientes(activo: boolean): number | null {
  const { urgentes, cargarUrgentes } = useDreamTeamAcceso()
  useEffect(() => {
    if (activo) cargarUrgentes()
  }, [activo, cargarUrgentes])
  return activo ? urgentes : null
}

/** Hands the badge the count of a summary a page already read (`null`: leave it as it is). */
export function useFijarPendientesMenu(resumen: ResumenPendientes | null): void {
  const { fijarUrgentes } = useDreamTeamAcceso()
  const cuenta = resumen ? contarPendientes(resumen) : null
  useEffect(() => {
    fijarUrgentes(cuenta)
  }, [cuenta, fijarUrgentes])
}
