'use client'

/**
 * The panel of one leader of «Supervisión» (odd/tasks/uno-a-uno.md, T13d-3,
 * S13.7, S13.3; design 08-supervision-escritorio): side panel «xl» from md,
 * bottom sheet on phones. Built only from what the tab already has — the
 * leader's row and the recent 1:1s where someone of the row leads — so it
 * shows the four numbers, the overdue acuerdos (read-only, who is
 * responsible and with whom), the recent 1:1s with resumen, celebración and
 * their acuerdos read-only (T13e), and says that the private note is never
 * shown. T13j (S13.26): when it opens it reads the rest from the server
 * (leerPanelLider → uno_a_uno_supervision_lider): «lo lidera X» in the
 * header, the acuerdos cumplidos of the 30 days and «A quién acompaña · n»
 * with each person of the first line (a couple together), their last 1:1
 * and their acuerdos. Loading and error states; nothing of it for a leader
 * the server returned nothing for. «Acuerdos cumplidos» stays here and not
 * in the summary cards: the tab's data (30-day rows, 90-day 1:1s) cannot
 * give it. T13l (S13.29): it reads the panel of the row's fila, and another
 * fila of the same person is another read; «Acuerdos vencidos» and «1 a 1
 * recientes» list exactly the 1:1s the server counts in that fila.
 */

import { useEffect, useId, useState, type ReactElement, type ReactNode } from 'react'
import { Lock } from 'lucide-react'

import { leerPanelLider } from '@/app/(auth)/mis-uno-a-uno/actions'
import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { BotonSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'
import { cn } from '@/lib/utils'
import { formatearFecha } from '@/lib/uno-a-uno/fecha'
import type { PanelLiderDatos, PersonaAcompanada } from '@/lib/uno-a-uno/panel-lider'
import { filaDeLider, nombreDeLider } from '@/lib/uno-a-uno/supervision'
import {
  DIAS_SUPERVISION_LIDERES,
  DIAS_SUPERVISION_RECIENTES,
  nombresDe,
  type LiderSupervisado,
  type UnoAUnoSupervisado,
} from '@/lib/uno-a-uno/vista'

import { CelebracionUnoAUno } from '../detalles-uno-a-uno'
import { EstadoUnoAUnoPunto, ListaAcuerdosSoloLectura } from './acuerdos-solo-lectura'
import { acuerdosVencidosDe, recientesConIds, recientesDeLider } from './lideres-supervision'

export const TITULO_BLOQUE = 'text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground'

export function BloquePanel({
  titulo,
  extra,
  ocupado,
  children,
}: {
  titulo: string
  extra?: ReactNode
  /** While its content loads (aria-busy). */
  ocupado?: boolean
  children: ReactNode
}): ReactElement {
  const id = useId()
  return (
    <section aria-labelledby={id} aria-busy={ocupado || undefined} className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={id} className={TITULO_BLOQUE}>
          {titulo}
        </h3>
        {extra}
      </div>
      {children}
    </section>
  )
}

function Numeros({ lider, nombre }: { lider: LiderSupervisado; nombre: string }): ReactElement {
  const vencidos = lider.acuerdosVencidos ?? 0
  const numeros: readonly { etiqueta: string; valor: number; peligro?: boolean }[] = [
    { etiqueta: 'Su primera línea', valor: lider.dirigidos },
    { etiqueta: `Realizados (${DIAS_SUPERVISION_LIDERES} días)`, valor: lider.realizados },
    { etiqueta: 'Acuerdos pendientes', valor: lider.acuerdosPendientes ?? 0 },
    { etiqueta: 'Vencidos', valor: vencidos, peligro: vencidos > 0 },
  ]
  return (
    <ul
      aria-label={`Números de ${nombre}`}
      className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border @lg:grid-cols-4"
    >
      {numeros.map(({ etiqueta, valor, peligro }) => (
        <li key={etiqueta} className="grid content-start gap-1 bg-card p-3">
          <span className="text-xs text-muted-foreground">{etiqueta}</span>
          <span
            className={cn(
              'font-mono text-2xl font-semibold leading-none tabular-nums',
              peligro ? 'text-danger-text' : 'text-foreground',
            )}
          >
            {valor}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** `fila`: the ids of the row's people; the other leaders of a 1:1 held together are named (S13.30). */
function UnoAUnoReciente({ u, fila }: { u: UnoAUnoSupervisado; fila: readonly string[] }): ReactElement {
  const motivo = u.estado === 'cancelado' ? u.motivoCancelacion : null
  const otros = u.lideres.filter((l) => !fila.includes(l.id))
  const acuerdos = u.acuerdos ?? []
  return (
    <li className="grid gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[13px] tabular-nums text-muted-foreground">{formatearFecha(u.fechaHora)}</span>
        <EstadoUnoAUnoPunto estado={u.estado} />
      </div>
      <p className="text-sm text-foreground">
        <strong className="font-semibold">{`Con ${nombresDe(u.dirigidos)}.`}</strong>
        {u.resumen ? <span className="whitespace-pre-line">{` ${u.resumen}`}</span> : null}
      </p>
      {otros.length > 0 ? <p className="text-[13px] text-muted-foreground">{`Junto con ${nombresDe(otros)}.`}</p> : null}
      {u.celebracion ? <CelebracionUnoAUno texto={u.celebracion} /> : null}
      {motivo ? <p className="text-[13px] text-muted-foreground">{`Motivo: ${motivo}`}</p> : null}
      {acuerdos.length > 0 ? (
        <div className="grid gap-2 rounded-md border border-border/60 px-3 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">
            Acuerdos · <span className="font-mono tabular-nums">{acuerdos.length}</span>
          </p>
          <ListaAcuerdosSoloLectura acuerdos={acuerdos.map((acuerdo) => ({ acuerdo }))} />
        </div>
      ) : null}
    </li>
  )
}

const MENSAJE_ERROR = 'No pudimos cargar los datos de este líder.'

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'error'; readonly mensaje: string }
  | { readonly estado: 'listo'; readonly panel: PanelLiderDatos | null }

const CARGANDO: Carga = { estado: 'cargando' }

/**
 * The server's part of the panel, read on every open and on «Reintentar»: each
 * read has its own number, so every open starts from the loading state and an
 * answer is shown only while its own read is the current one (a late answer
 * for another leader or another open never shows).
 */
function useDatosPanel(
  liderId: string,
  filaId: string | undefined,
  abierto: boolean,
): { carga: Carga; reintentar: () => void } {
  const [lectura, setLectura] = useState(0)
  const [abiertoAntes, setAbiertoAntes] = useState(abierto)
  const [respuesta, setRespuesta] = useState<{ clave: string; carga: Carga } | null>(null)
  // A new open is a new read (state adjusted while rendering, not in an effect).
  if (abierto !== abiertoAntes) {
    setAbiertoAntes(abierto)
    if (abierto) setLectura((n) => n + 1)
  }
  const clave = `${liderId}#${filaId ?? ''}#${lectura}`

  useEffect(() => {
    if (!abierto) return
    let vigente = true
    const guardar = (carga: Carga): void => {
      if (vigente) setRespuesta({ clave, carga })
    }
    leerPanelLider(liderId, filaId).then(
      (r) => guardar(r.ok ? { estado: 'listo', panel: r.panel } : { estado: 'error', mensaje: r.message }),
      () => guardar({ estado: 'error', mensaje: MENSAJE_ERROR }),
    )
    return () => {
      vigente = false
    }
  }, [abierto, clave, liderId, filaId])

  return {
    carga: respuesta?.clave === clave ? respuesta.carga : CARGANDO,
    reintentar: () => setLectura((n) => n + 1),
  }
}

/** «lo lidera X» / «lo lideran X y Y»; «los …» for a couple row; nothing without leaders. */
function textoLoLidera(lider: LiderSupervisado, lideres: PanelLiderDatos['lideres']): string | null {
  if (lideres.length === 0) return null
  const pronombre = lider.pareja.length > 1 ? 'los' : 'lo'
  return `${pronombre} ${lideres.length === 1 ? 'lidera' : 'lideran'} ${nombresDe(lideres)}`
}

function Cifra({ valor, peligro }: { valor: number; peligro?: boolean }): ReactElement {
  return (
    <span className={cn('font-mono font-semibold tabular-nums', peligro ? 'text-danger-text' : 'text-foreground')}>
      {valor}
    </span>
  )
}

/** The acuerdos cumplidos of the 30 days against those that were due (today and descartados out). */
function Cumplidos({ panel }: { panel: PanelLiderDatos }): ReactElement {
  return (
    <section aria-label="Acuerdos cumplidos" className="grid content-start gap-1 rounded-md border border-border bg-card p-3">
      <span className="text-xs text-muted-foreground">{`Acuerdos cumplidos (${DIAS_SUPERVISION_LIDERES} días)`}</span>
      <span className="font-mono text-2xl font-semibold leading-none text-foreground tabular-nums">
        {panel.acuerdosCumplidos}
      </span>
      <span className="text-xs text-muted-foreground">
        {panel.acuerdosVencian > 0 ? (
          <>
            {'de '}
            <span className="font-mono tabular-nums">{panel.acuerdosVencian}</span>
            {' que vencían'}
          </>
        ) : (
          'Ningún acuerdo vencía en estos días'
        )}
      </span>
    </section>
  )
}

function FilaAcompanada({ p }: { p: PersonaAcompanada }): ReactElement {
  const ultimo = formatearFecha(p.ultimoRealizado)
  return (
    <li className="grid gap-1 py-2.5 first:pt-0 last:pb-0 @lg:grid-cols-[minmax(0,1fr)_minmax(0,9rem)_minmax(0,11rem)] @lg:items-center @lg:gap-4">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{nombresDe(p.personas)}</p>
        {p.contextos.length > 0 ? (
          <p className="truncate text-[13px] text-muted-foreground">{p.contextos.join(' · ')}</p>
        ) : null}
      </div>
      <p className="flex items-baseline gap-1.5 text-[13px]">
        <span className="text-muted-foreground">Último 1 a 1</span>
        {ultimo ? (
          <span className="font-mono tabular-nums text-foreground">{ultimo}</span>
        ) : (
          <span className="text-foreground">Nunca</span>
        )}
      </p>
      <p className="text-[13px] text-muted-foreground">
        {p.acuerdosPendientes === 0 ? (
          'Sin acuerdos pendientes'
        ) : (
          <>
            <Cifra valor={p.acuerdosPendientes} />
            {p.acuerdosPendientes === 1 ? ' pendiente' : ' pendientes'}
            {p.acuerdosVencidos > 0 ? (
              <>
                {' · '}
                <Cifra valor={p.acuerdosVencidos} peligro />
                {p.acuerdosVencidos === 1 ? ' vencido' : ' vencidos'}
              </>
            ) : null}
          </>
        )}
      </p>
    </li>
  )
}

function AQuienAcompana({ carga, onReintentar }: { carga: Carga; onReintentar: () => void }): ReactElement | null {
  if (carga.estado === 'cargando') {
    return (
      <BloquePanel titulo="A quién acompaña" ocupado>
        <p className="sr-only">Cargando…</p>
        <div aria-hidden="true" className="grid gap-3">
          <SkeletonSistema alto="2.25rem" />
          <SkeletonSistema alto="2.25rem" />
          <SkeletonSistema alto="2.25rem" />
        </div>
      </BloquePanel>
    )
  }
  if (carga.estado === 'error') {
    return (
      <BloquePanel titulo="A quién acompaña">
        <AvisoFormulario tono="error">{carga.mensaje}</AvisoFormulario>
        <BotonSistema type="button" variante="outline" tamaño="sm" onClick={onReintentar}>
          Reintentar
        </BotonSistema>
      </BloquePanel>
    )
  }
  if (!carga.panel) return null
  const { acompana } = carga.panel
  const personas = acompana.reduce((suma, p) => suma + p.personas.length, 0)
  return (
    <BloquePanel titulo={`A quién acompaña · ${personas}`}>
      {acompana.length > 0 ? (
        <ul aria-label="A quién acompaña" className="divide-y divide-border/60">
          {acompana.map((p) => (
            <FilaAcompanada key={p.personas.map((persona) => persona.id).join('+')} p={p} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Sin personas en su primera línea.</p>
      )}
    </BloquePanel>
  )
}

/**
 * The recent 1:1s the panel lists (T13l B2): for a row with a fila, those whose
 * ids the server counts in it; null while they load or when the read failed
 * (the blocks then show the loading state or are hidden under the one error
 * of «A quién acompaña»); none when the server answered with no row; a row
 * without fila, or a server without the ids, as before: the 1:1s where
 * someone of the row leads.
 */
function unoAUnoDelPanel(
  lider: LiderSupervisado,
  recientes: readonly UnoAUnoSupervisado[],
  carga: Carga,
): readonly UnoAUnoSupervisado[] | null {
  if (lider.filaId === undefined) return recientesDeLider(lider, recientes)
  if (carga.estado !== 'listo') return null
  if (!carga.panel) return []
  return carga.panel.unoAUnoIds ? recientesConIds(recientes, carga.panel.unoAUnoIds) : recientesDeLider(lider, recientes)
}

/** While the fila's 1:1s load. */
function Cargando(): ReactElement {
  return <p className="sr-only">Cargando…</p>
}

interface PanelLiderProps {
  readonly lider: LiderSupervisado
  readonly recientes: readonly UnoAUnoSupervisado[]
  readonly abierto: boolean
  readonly onAbiertoChange: (abierto: boolean) => void
}

export function PanelLider({ lider, recientes, abierto, onAbiertoChange }: PanelLiderProps): ReactElement {
  const nombre = nombreDeLider(lider)
  const { carga, reintentar } = useDatosPanel(lider.usuarioId, lider.filaId, abierto)
  const suyos = unoAUnoDelPanel(lider, recientes, carga)
  const vencidos = suyos ? acuerdosVencidosDe(suyos) : null
  const faltanVencidos = vencidos !== null && (lider.acuerdosVencidos ?? 0) > vencidos.length
  const cargando = suyos === null && carga.estado === 'cargando'
  // A failed read shows one error with «Reintentar» (in «A quién acompaña»), never empty blocks.
  const sinListas = suyos === null && carga.estado === 'error'
  const panel = carga.estado === 'listo' ? carga.panel : null
  const loLidera = panel ? textoLoLidera(lider, panel.lideres) : null

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={onAbiertoChange}
      titulo={nombre}
      descripcion={[lider.rol, ...lider.contextos, ...(loLidera ? [loLidera] : [])].join(' · ')}
      ancho="xl"
    >
      <div className="space-y-6">
        <Numeros lider={lider} nombre={nombre} />
        {panel ? <Cumplidos panel={panel} /> : null}

        <AQuienAcompana carga={carga} onReintentar={reintentar} />

        {sinListas ? null : (
          <>
            <BloquePanel
              titulo={vencidos ? `Acuerdos vencidos · ${vencidos.length}` : 'Acuerdos vencidos'}
              extra={<span className="text-xs text-muted-foreground">Solo lectura</span>}
              ocupado={cargando}
            >
              {cargando ? <Cargando /> : null}
              {vencidos && vencidos.length > 0 ? <ListaAcuerdosSoloLectura acuerdos={vencidos} /> : null}
              {vencidos && vencidos.length === 0 && !faltanVencidos ? (
                <p className="text-sm text-muted-foreground">Ningún acuerdo vencido.</p>
              ) : null}
              {faltanVencidos ? (
                <p className="text-[13px] text-muted-foreground">
                  {`Solo se listan los de sus 1 a 1 de los últimos ${DIAS_SUPERVISION_RECIENTES} días.`}
                </p>
              ) : null}
            </BloquePanel>

            <BloquePanel titulo="1 a 1 recientes" ocupado={cargando}>
              {cargando ? <Cargando /> : null}
              {suyos && suyos.length > 0 ? (
                <ol className="divide-y divide-border/60">
                  {suyos.map((u) => (
                    <UnoAUnoReciente key={u.id} u={u} fila={[...filaDeLider(lider).split('+'), ...lider.pareja.map((p) => p.id)]} />
                  ))}
                </ol>
              ) : null}
              {suyos && suyos.length === 0 ? (
                <p className="text-sm text-muted-foreground">{`Sin 1 a 1 en los últimos ${DIAS_SUPERVISION_RECIENTES} días.`}</p>
              ) : null}
              <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                {`La nota privada de ${nombre} nunca se muestra en Supervisión.`}
              </p>
            </BloquePanel>
          </>
        )}
      </div>
    </DetalleResponsivo>
  )
}
