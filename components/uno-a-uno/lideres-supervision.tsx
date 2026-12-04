'use client'

/**
 * "Líderes" of the supervision view (odd/tasks/uno-a-uno.md, T8): the
 * counters that filter by estado (S8.1), the filters (S8.2; T9 S9.1 for
 * Dirección → Área → Equipo o grupo), "Mostrando X de
 * N" with "Limpiar filtros", and the table or the phone list (S8.3, S8.4).
 * Filters and sorting live in local state over the leaders the page loaded
 * (S8.6); the rules are in lib/uno-a-uno/supervision.ts. T13d-3: the
 * counters are the attention metrics, «atrasado» comes from the server with
 * the chain's days, «Con acuerdos vencidos» is a card («Con vencidos» on
 * phones, S13.25) and an estado, and a row opens the leader's panel (supervision/panel-lider.tsx).
 */

import { useMemo, useState, type ReactElement } from 'react'

import { MetricasAtencion, type MetricaAtencion } from '@/components/ui/metricas-atencion'
import { BotonSistema, TextoSistema } from '@/components/ui/sistema-diseno'
import type { LiderSupervisado, UnoAUnoSupervisado } from '@/lib/uno-a-uno/vista'

import { FiltrosLideresSupervision } from './filtros-lideres'
import { cantidadDe } from './supervision/acuerdos-solo-lectura'
import {
  FILTROS_SUPERVISION_VACIOS,
  etiquetaAtrasados,
  filtrarSupervision,
  hayFiltrosSupervision,
  opcionesSupervision,
  ordenarSupervision,
  resumenSupervision,
  siguienteOrdenSupervision,
  type ColumnaSupervision,
  type EstadoSupervision,
  type FiltrosSupervision,
  type OrdenSupervision,
} from './supervision/lideres-supervision'
import { PanelLider } from './supervision/panel-lider'
import { ListaLideres, TablaLideres } from './tabla-lideres'

const TODOS = 'todos'

interface ContadoresProps {
  readonly lideres: readonly LiderSupervisado[]
  readonly atrasados: string
  readonly estado: EstadoSupervision | null
  readonly onEstado: (estado: EstadoSupervision | null) => void
}

function ContadoresLideres({ lideres, atrasados, estado, onEstado }: ContadoresProps): ReactElement {
  const r = resumenSupervision(lideres)
  const porcentajeAlDia = r.total > 0 ? Math.round((r.alDia / r.total) * 100) : 0
  // Every card has the same parts (number, bar, hint) so the four lay out alike, as in Dream Team (T13e).
  const metricas: readonly MetricaAtencion[] = [
    {
      id: TODOS,
      etiqueta: 'Líderes',
      valor: r.total,
      total: r.total,
      pista: 'Toda tu cadena',
      tono: 'info',
      activa: estado === null,
    },
    {
      id: 'sin_uno_a_uno',
      etiqueta: atrasados,
      valor: r.sinUnoAUno,
      total: r.total,
      pista: `${r.alDia} de ${r.total} al día`,
      tono: 'warning',
      activa: estado === 'sin_uno_a_uno',
    },
    {
      id: 'al_dia',
      etiqueta: 'Al día',
      valor: r.alDia,
      total: r.total,
      pista: `${porcentajeAlDia}% de tu cadena`,
      tono: 'success',
      activa: estado === 'al_dia',
    },
    {
      id: 'con_acuerdos_vencidos',
      // Leaders, like the other cards; the full name from md, the short one on a phone card (it was cut
      // at 390px, S13.25). The hint says the acuerdos.
      etiqueta: 'Con acuerdos vencidos',
      etiquetaCorta: 'Con vencidos',
      valor: r.conAcuerdosVencidos,
      total: r.total,
      pista: cantidadDe(r.acuerdosVencidos, 'acuerdo vencido', 'acuerdos vencidos'),
      tono: 'danger',
      activa: estado === 'con_acuerdos_vencidos',
    },
  ]

  return (
    <MetricasAtencion
      etiqueta="Resumen de líderes"
      metricas={metricas}
      // «Líderes» removes the estado; a second tap on an active estado too.
      onAlternar={(id) => onEstado(id === TODOS || id === estado ? null : (id as EstadoSupervision))}
    />
  )
}

interface Props {
  readonly lideres: readonly LiderSupervisado[]
  /** The recent 1:1s of the chain, for the leader's panel. */
  readonly recientes: readonly UnoAUnoSupervisado[]
}

export function LideresSupervision({ lideres, recientes }: Props): ReactElement {
  const [filtros, setFiltros] = useState<FiltrosSupervision>(FILTROS_SUPERVISION_VACIOS)
  const [orden, setOrden] = useState<OrdenSupervision>(null)
  // The leader stays mounted while the panel closes.
  const [elegido, setElegido] = useState<LiderSupervisado | null>(null)
  const [abierto, setAbierto] = useState(false)

  const opciones = useMemo(() => opcionesSupervision(lideres, filtros), [lideres, filtros])
  const visibles = useMemo(
    () => ordenarSupervision(filtrarSupervision(lideres, filtros), orden),
    [lideres, filtros, orden],
  )
  const atrasados = useMemo(() => etiquetaAtrasados(lideres), [lideres])

  if (lideres.length === 0) {
    return <TextoSistema variante="sutil">No hay líderes en tu cadena de supervisión.</TextoSistema>
  }

  const cambiar = (parche: Partial<FiltrosSupervision>): void => setFiltros((actuales) => ({ ...actuales, ...parche }))
  const ordenar = (columna: ColumnaSupervision): void => setOrden((actual) => siguienteOrdenSupervision(actual, columna))
  const abrir = (lider: LiderSupervisado): void => {
    setElegido(lider)
    setAbierto(true)
  }

  return (
    <div className="space-y-4">
      <ContadoresLideres
        lideres={lideres}
        atrasados={atrasados}
        estado={filtros.estado}
        onEstado={(estado) => cambiar({ estado })}
      />
      <FiltrosLideresSupervision
        filtros={filtros}
        opciones={opciones}
        visibles={visibles.length}
        atrasados={atrasados}
        onCambio={cambiar}
      />

      <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-2">
        <TextoSistema variante="sutil" tamaño="sm" aria-live="polite">
          {`Mostrando ${visibles.length} de ${lideres.length}`}
        </TextoSistema>
        {hayFiltrosSupervision(filtros) ? (
          <BotonSistema type="button" variante="ghost" tamaño="sm" onClick={() => setFiltros(FILTROS_SUPERVISION_VACIOS)}>
            Limpiar filtros
          </BotonSistema>
        ) : null}
      </div>

      {visibles.length === 0 ? (
        <TextoSistema variante="sutil">Ningún líder coincide con estos filtros.</TextoSistema>
      ) : (
        <>
          <TablaLideres lideres={visibles} orden={orden} onOrdenar={ordenar} onAbrir={abrir} />
          <ListaLideres lideres={visibles} onAbrir={abrir} />
        </>
      )}

      {elegido ? (
        <PanelLider lider={elegido} recientes={recientes} abierto={abierto} onAbiertoChange={setAbierto} />
      ) : null}
    </div>
  )
}
