'use client'

/**
 * The "Supervisión" view of /mis-uno-a-uno (odd/tasks/uno-a-uno.md, T7/T8),
 * with two sub-views (S8.5):
 *
 *   - Líderes (S7.4, S8.1–S8.4): every leader of the user's chain with how
 *     many people they lead, realizados in the last 30 days, agendados and
 *     the last 1:1 — counters, filters and a sortable table;
 *   - 1 a 1 recientes (S7.2, S8.5): the chain's 1:1s of the last 90 days.
 *
 * T13d-3: a leader's panel reads that leader's recent 1:1s, so both lists
 * reach "Líderes".
 *
 * T13k (S13.27): the page tabs «Mis 1 a 1 · Supervisión» (route links, built
 * by the server page and handed in as `pestanas`) and the selector «Líderes ·
 * 1 a 1 recientes» (`ControlSegmentado`, the system's view switch) share one
 * toolbar row that wraps below md.
 *
 * Both datasets come already parsed from the server page, so switching
 * sub-views, filtering and sorting happen in the browser (S8.6). Read-only.
 */

import { useState, type ReactElement, type ReactNode } from 'react'

import { ControlSegmentado } from '@/components/ui/control-segmentado'
import type { LiderSupervisado, UnoAUnoSupervisado } from '@/lib/uno-a-uno/vista'

import { LideresSupervision } from './lideres-supervision'
import { RecientesSupervision } from './recientes-supervision'

type VistaSupervision = 'lideres' | 'recientes'

const VISTAS = [
  { valor: 'lideres', etiqueta: 'Líderes' },
  { valor: 'recientes', etiqueta: '1 a 1 recientes' },
] as const

interface Props {
  readonly lideres: readonly LiderSupervisado[]
  readonly recientes: readonly UnoAUnoSupervisado[]
  /** The page tabs (PestanasUnoAUno), first in the toolbar row. */
  readonly pestanas?: ReactNode
}

export function SupervisionUnoAUno({ lideres, recientes, pestanas }: Props): ReactElement {
  const [vista, setVista] = useState<VistaSupervision>('lideres')
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        {pestanas}
        <ControlSegmentado etiqueta="Supervisión" opciones={VISTAS} valor={vista} onCambio={setVista} />
      </div>
      {vista === 'lideres' ? (
        <LideresSupervision lideres={lideres} recientes={recientes} />
      ) : (
        <RecientesSupervision recientes={recientes} />
      )}
    </div>
  )
}
