/**
 * The dashboard data the home still reads (app/(auth)/dashboard/tablero.tsx;
 * odd/tasks/home-por-rol.md T4): obtener_datos_dashboard for the whole
 * church (the campus selector is gone, odd/tasks/copiloto.md L4: a stale
 * campus cookie never narrows it), the people totals of the copiloto for
 * admin and pastor (odd/tasks/copiloto.md T4) from its widgets, and the
 * «Contextos visibles» behind the platform flag. Ported from
 * tablero-anterior.test.tsx: the contexts keep working; the host-home queues
 * are «Para responder» items now (cargar-hechos).
 */
import React from 'react'
import { render, screen } from '@testing-library/react'

import type { PlatformSession } from '@/lib/platform/session/types'

const obtenerDatosDashboard = jest.fn()
const mockCampusCookie: { value: string | undefined } = { value: undefined }

jest.mock('@/lib/dashboard/obtenerDatosDashboard', () => ({ obtenerDatosDashboard: (...args: unknown[]) => obtenerDatosDashboard(...args) }))
jest.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'gc_campus_activo' && mockCampusCookie.value !== undefined ? { name, value: mockCampusCookie.value } : undefined),
  }),
}))

import { cargarTablero, personasDelTablero } from '@/app/(auth)/dashboard/tablero'

const originalEnabled = process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED
const originalKillSwitch = process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) delete process.env[key]
  else process.env[key] = value
}

const WIDGETS_ADMIN = {
  kpis_globales: {
    total_miembros: { valor: 2340 },
    nuevos_miembros_mes: { valor: 64 },
    grupos_activos: { valor: 128 },
    asistencia_semanal: { valor: 77.6 },
  },
  tendencia_asistencia: [70, 71, 72, 73, 74, 76, 73, 77, 80, 78].map((p, i) => ({ semana_inicio: `2026-09-${10 + i}`, porcentaje: p })),
  grupos_en_riesgo: [{ id: 'g-1', nombre: 'Jóvenes · Patarata', porcentaje_asistencia: 38 }],
}

describe('cargarTablero', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockCampusCookie.value = undefined
  })

  afterEach(() => {
    jest.restoreAllMocks()
    restoreEnv('NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED', originalEnabled)
    restoreEnv('NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH', originalKillSwitch)
  })

  it('ignora una cookie de campus guardada: admin y pastor leen toda la iglesia (L4)', async () => {
    mockCampusCookie.value = '3f6c2a1e-8b7d-4c2e-9a1b-5d4e3f2a1b0c'
    obtenerDatosDashboard.mockResolvedValue({ rol: 'admin', widgets: WIDGETS_ADMIN, platformSession: null, campusId: null })

    const tablero = await cargarTablero()

    expect(obtenerDatosDashboard).toHaveBeenCalledTimes(1)
    expect(obtenerDatosDashboard).toHaveBeenCalledWith()
    expect(personasDelTablero(tablero)).toEqual({ personas: 2340, nuevos: 64 })
  })

  it('si el tablero falla devuelve null y lo registra', async () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    obtenerDatosDashboard.mockRejectedValue(new Error('rpc caída'))

    await expect(cargarTablero()).resolves.toBeNull()
    expect(consola).toHaveBeenCalled()
  })

  it('muestra los contextos visibles detrás de la bandera de plataforma', async () => {
    process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED = 'true'
    delete process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_KILL_SWITCH
    const platformSession: PlatformSession = {
      personaId: 'persona-1',
      subjectAuthId: 'auth-1',
      globalRoles: [],
      contexts: [{ experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', label: 'Grupos de Vida — Adultos' }],
      capabilities: [{ key: 'grupos_vida.stage.read', experience: 'grupos_vida', scopeType: 'etapa', scopeId: 'adultos', source: 'gdv' }],
    }
    obtenerDatosDashboard.mockResolvedValue({ rol: 'lider', widgets: {}, platformSession })

    const tablero = await cargarTablero()
    render(<>{tablero?.contextos}</>)

    expect(screen.getByRole('heading', { name: 'Contextos visibles' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir Grupos de Vida — Adultos' })).toHaveAttribute('href', '/grupos-vida')
  })

  it('sin la bandera no hay contextos', async () => {
    delete process.env.NEXT_PUBLIC_PLATFORM_NAVIGATION_ENABLED
    obtenerDatosDashboard.mockResolvedValue({ rol: 'lider', widgets: {}, platformSession: null })

    await expect(cargarTablero()).resolves.toMatchObject({ contextos: null })
  })
})

// odd/tasks/copiloto.md T4: the copiloto reads only the people totals from the tablero; Grupos de Vida and Dream Team
// come from their own RPCs (servidores activos from dream_team_iglesia_resumen, no more client-side paging).
describe('personasDelTablero', () => {
  it('admin o pastor: personas y nuevos del mes de kpis_globales', () => {
    expect(personasDelTablero({ rol: 'pastor', widgets: WIDGETS_ADMIN })).toEqual({ personas: 2340, nuevos: 64 })
  })

  it('un kpi que falta queda sin dato', () => {
    expect(personasDelTablero({ rol: 'admin', widgets: { kpis_globales: { total_miembros: { valor: '12' } } } })).toEqual({ personas: 12, nuevos: null })
  })

  it('el director general y un tablero que no cargó no reciben los totales de la iglesia', () => {
    expect(personasDelTablero({ rol: 'director-general', widgets: WIDGETS_ADMIN })).toBeNull()
    expect(personasDelTablero(null)).toBeNull()
  })
})
