'use client'

/**
 * "1 a 1 recientes" of the supervision view (odd/tasks/uno-a-uno.md, T7 S7.2
 * and T8 S8.5): the chain's 1:1s of the last 90 days, in the database order
 * (latest first), with a name search over leaders and dirigidos and an
 * estado filter; a table from `md` up and an inset list below it. Read-only,
 * and there is no private note to show: UnoAUnoSupervisado has none.
 *
 * T13k (S13.28): each 1:1 is one compact row — who with whom, date, estado,
 * place and how many acuerdos — so a long list stays scannable. Its title is
 * a disclosure button (aria-expanded, aria-controls) stretched over the row:
 * a click or Enter / Space expands it in place with the resumen, the
 * celebración, the motivo and the acuerdos read-only (DetalleReciente), and
 * again collapses it; several rows may be open. It replaces the side panel
 * each 1:1 used to open. The list is not paged: patterns.md prescribes no
 * paging, so it shows every loaded row with «Mostrando X de N».
 */

import { useId, useMemo, useState, type ReactElement } from 'react'
import { ChevronRight, Search } from 'lucide-react'

import { BadgeSistema, InputSistema, SelectSistema, TarjetaSistema, TextoSistema } from '@/components/ui/sistema-diseno'
import { formatearFecha, formatearFechaHora, partesEnCaracas } from '@/lib/uno-a-uno/fecha'
import { FILTROS_RECIENTES_VACIOS, filtrarRecientes, type FiltrosRecientes } from '@/lib/uno-a-uno/supervision'
import { cn } from '@/lib/utils'
import {
  DIAS_SUPERVISION_RECIENTES,
  type EstadoUnoAUno,
  type UnoAUnoSupervisado,
} from '@/lib/uno-a-uno/vista'

import { cantidadDe, EstadoUnoAUnoPunto } from './supervision/acuerdos-solo-lectura'
import { DetalleReciente, tituloUnoAUno } from './supervision/detalle-reciente'
import { ANILLO } from './tabla-lideres'

const ESTADOS: Record<EstadoUnoAUno, { etiqueta: string; variante: 'info' | 'success' | 'default' }> = {
  agendado: { etiqueta: 'Agendado', variante: 'info' },
  realizado: { etiqueta: 'Realizado', variante: 'success' },
  cancelado: { etiqueta: 'Cancelado', variante: 'default' },
}

const TODOS = ''
const COLUMNAS = ['1 a 1', 'Fecha', 'Estado', 'Lugar', 'Acuerdos'] as const

// A real button stretched over its row (ListaResponsiva's pattern), so the whole row toggles.
const ESTIRADO = "after:absolute after:inset-0 after:content-['']"

/** «3 acuerdos» for a realizado, «Sin acuerdos» without any; nothing before it is realizado. */
function textoAcuerdos(u: UnoAUnoSupervisado): string | null {
  if (u.estado !== 'realizado') return null
  const cantidad = u.acuerdos?.length ?? 0
  return cantidad > 0 ? cantidadDe(cantidad, 'acuerdo', 'acuerdos') : 'Sin acuerdos'
}

/** «20 oct 2026, 15:30»: the phone row's short date. */
function fechaCorta(instante: string): string {
  return `${formatearFecha(instante)}, ${partesEnCaracas(instante).hora}`
}

function EstadoBadge({ estado }: { estado: EstadoUnoAUno }): ReactElement {
  const { etiqueta, variante } = ESTADOS[estado]
  return (
    <BadgeSistema variante={variante} tamaño="sm" className="whitespace-nowrap">
      {etiqueta}
    </BadgeSistema>
  )
}

/** One part of the phone meta line after a «·». */
function Separado({ className, children }: { className: string; children: string }): ReactElement {
  return (
    <>
      <span aria-hidden="true" className="shrink-0">
        ·
      </span>
      <span className={className}>{children}</span>
    </>
  )
}

function Flecha({ abierto }: { abierto: boolean }): ReactElement {
  return (
    <ChevronRight
      aria-hidden="true"
      className={cn(
        'size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
        abierto && 'rotate-90',
      )}
    />
  )
}

interface FilaProps {
  readonly u: UnoAUnoSupervisado
  readonly abierto: boolean
  /** The id of the expanded detail. */
  readonly idDetalle: string
  readonly onAlternar: () => void
}

/** Who with whom: the disclosure of the row. */
function BotonDesplegar({ u, abierto, idDetalle, onAlternar }: FilaProps): ReactElement {
  return (
    <button
      type="button"
      aria-expanded={abierto}
      aria-controls={idDetalle}
      title={tituloUnoAUno(u)}
      onClick={onAlternar}
      className={cn(
        'block min-w-0 max-w-full truncate rounded-sm text-left text-[15px] font-medium text-foreground md:text-sm',
        ESTIRADO,
        ANILLO,
      )}
    >
      {tituloUnoAUno(u)}
    </button>
  )
}

interface ListadoProps {
  readonly recientes: readonly UnoAUnoSupervisado[]
  readonly abiertos: ReadonlySet<string>
  readonly onAlternar: (id: string) => void
  /** Prefix of the detail ids, so the table and the list never share one. */
  readonly prefijo: string
}

function TablaRecientes({ recientes, abiertos, onAlternar, prefijo }: ListadoProps): ReactElement {
  return (
    <TarjetaSistema className="hidden overflow-x-auto p-0 md:block">
      <table aria-label="1 a 1 recientes" className="w-full">
        <thead>
          <tr className="border-b border-border text-left">
            {COLUMNAS.map((columna) => (
              <th
                key={columna}
                scope="col"
                className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                {columna}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {recientes.map((u) => {
            const abierto = abiertos.has(u.id)
            const idDetalle = `${prefijo}-tabla-${u.id}`
            const acuerdos = textoAcuerdos(u)
            return [
              <tr
                key={u.id}
                className={cn('relative cursor-pointer hover:bg-accent/50', abierto && 'border-b-0 bg-accent/30')}
              >
                <td className="w-full max-w-0 px-4 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Flecha abierto={abierto} />
                    <BotonDesplegar u={u} abierto={abierto} idDetalle={idDetalle} onAlternar={() => onAlternar(u.id)} />
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-2 text-sm text-muted-foreground">
                  {formatearFechaHora(u.fechaHora)}
                </td>
                <td className="px-4 py-2">
                  <EstadoBadge estado={u.estado} />
                </td>
                <td className="px-4 py-2 text-sm text-muted-foreground">
                  <span className="block max-w-56 truncate" title={u.lugar ?? undefined}>
                    {u.lugar ?? '—'}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-2 text-sm text-muted-foreground">{acuerdos ?? '—'}</td>
              </tr>,
              abierto ? (
                <tr key={`${u.id}-detalle`} className="bg-accent/30">
                  <td colSpan={COLUMNAS.length} className="px-4 pt-1 pb-5 pl-10">
                    <DetalleReciente unoAUno={u} id={idDetalle} />
                  </td>
                </tr>
              ) : null,
            ]
          })}
        </tbody>
      </table>
    </TarjetaSistema>
  )
}

function ListaRecientes({ recientes, abiertos, onAlternar, prefijo }: ListadoProps): ReactElement {
  return (
    <TarjetaSistema className="p-0 md:hidden">
      <ul aria-label="1 a 1 recientes en lista" className="divide-y divide-border">
        {recientes.map((u) => {
          const abierto = abiertos.has(u.id)
          const idDetalle = `${prefijo}-lista-${u.id}`
          const acuerdos = textoAcuerdos(u)
          return (
            <li key={u.id}>
              {/* mobile.md inset row: title, one truncated meta line, the status dot (label for screen readers), chevron. */}
              <div className="relative flex min-h-16 items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <BotonDesplegar u={u} abierto={abierto} idDetalle={idDetalle} onAlternar={() => onAlternar(u.id)} />
                  <p className="flex min-w-0 gap-1 overflow-hidden whitespace-nowrap text-[13px] text-muted-foreground">
                    <span className="shrink-0">{fechaCorta(u.fechaHora)}</span>
                    {acuerdos ? <Separado className="shrink-0">{acuerdos}</Separado> : null}
                    {u.lugar ? <Separado className="min-w-0 truncate">{u.lugar}</Separado> : null}
                  </p>
                </div>
                <EstadoUnoAUnoPunto estado={u.estado} ocultarEtiquetaEnMovil />
                <Flecha abierto={abierto} />
              </div>
              {abierto ? (
                <div className="px-4 pb-4">
                  <DetalleReciente unoAUno={u} id={idDetalle} />
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </TarjetaSistema>
  )
}

export function RecientesSupervision({ recientes }: { recientes: readonly UnoAUnoSupervisado[] }): ReactElement {
  const [filtros, setFiltros] = useState<FiltrosRecientes>(FILTROS_RECIENTES_VACIOS)
  const visibles = useMemo(() => filtrarRecientes(recientes, filtros), [recientes, filtros])
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(() => new Set())
  const prefijo = useId()
  const alternar = (id: string): void =>
    setAbiertos((actuales) => {
      const siguientes = new Set(actuales)
      if (siguientes.has(id)) siguientes.delete(id)
      else siguientes.add(id)
      return siguientes
    })

  if (recientes.length === 0) {
    return <TextoSistema variante="sutil">{`No hay 1 a 1 en los últimos ${DIAS_SUPERVISION_RECIENTES} días.`}</TextoSistema>
  }

  return (
    <div className="space-y-4">
      <TextoSistema variante="sutil" tamaño="sm">
        {`Los de tu cadena en los últimos ${DIAS_SUPERVISION_RECIENTES} días.`}
      </TextoSistema>
      <section aria-label="Filtros de 1 a 1 recientes" className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <InputSistema
          type="search"
          icono={Search}
          label="Buscar"
          placeholder="Nombre del líder o del dirigido"
          value={filtros.q}
          onChange={(evento) => setFiltros((actuales) => ({ ...actuales, q: evento.target.value }))}
        />
        <SelectSistema
          label="Estado"
          opciones={[
            { valor: TODOS, etiqueta: 'Todos' },
            ...Object.entries(ESTADOS).map(([valor, { etiqueta }]) => ({ valor, etiqueta })),
          ]}
          value={filtros.estado ?? TODOS}
          onValueChange={(valor) =>
            setFiltros((actuales) => ({ ...actuales, estado: valor === TODOS ? null : (valor as EstadoUnoAUno) }))
          }
        />
      </section>

      <TextoSistema variante="sutil" tamaño="sm" aria-live="polite">
        {`Mostrando ${visibles.length} de ${recientes.length}`}
      </TextoSistema>

      {visibles.length === 0 ? (
        <TextoSistema variante="sutil">Ningún 1 a 1 coincide con estos filtros.</TextoSistema>
      ) : (
        <>
          <TablaRecientes recientes={visibles} abiertos={abiertos} onAlternar={alternar} prefijo={prefijo} />
          <ListaRecientes recientes={visibles} abiertos={abiertos} onAlternar={alternar} prefijo={prefijo} />
        </>
      )}
    </div>
  )
}
