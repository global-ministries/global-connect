/**
 * Planner — the closing diagnosis (artboard 10 paso 3 and `#diagnostico`;
 * S18; T8b of odd/tasks/planner-gdv.md): how the season that closes ends.
 * Six numbers (groups, people, leaders, aprendices, couples who lead
 * together, people ready to lead, highlighted), the groups suggested for the
 * new season (current + one per two ready, a guide) and where the groups
 * meet and the people live, and, as a warning that never blocks, who is in
 * a group whose segment is not for their gender with a link to the list to
 * fix it (T5 of odd/tasks/recesos-y-temporadas.md; S5, S7). The same
 * component in the assistant and in the
 * planner's "Diagnóstico de cierre" page. The numbers come from
 * lib/platform/grupos-vida/planner/diagnostico.ts. Server-safe.
 *
 * Planning style (S25): the six numbers are cells of one flat `rounded-md`
 * surface split by 1px lines (mono values, the highlighted one on the brand
 * tint); the two blocks below are surfaces with a 14px / 650 head row and
 * 13px rows.
 */
import type { ReactElement } from 'react'
import Link from 'next/link'

import { PuntoEstado } from '@/components/ui/punto-estado'
import { contar } from '@/lib/platform/grupos-vida/planner'
import type { DiagnosticoCierre, Reparto } from '@/lib/platform/grupos-vida/planner/diagnostico'
import type { FueraDeGenero } from '@/lib/platform/grupos-vida/planner/genero'
import { cn } from '@/lib/utils'

import { CLASE_SUPERFICIE, CLASE_TITULO_SECCION } from './estilo-planner'
import { formatearCantidad } from './modelo'

/** Head row of a block: 14px / 650 over a border. */
const CLASE_CABEZA_BLOQUE = 'flex min-h-11 items-center border-b border-border px-4 py-2 text-sm font-[650] text-foreground'

function Metrica({ titulo, valor, nota, destacada = false }: { readonly titulo: string; readonly valor: number; readonly nota?: string; readonly destacada?: boolean }): ReactElement {
  return (
    <div className={cn('grid min-w-0 content-start gap-0.5 px-4 py-3', destacada ? 'bg-brand-tint' : 'bg-card')}>
      <dt className="text-[13px] text-muted-foreground">{titulo}</dt>
      <dd className="font-mono text-2xl font-semibold leading-tight tracking-[-0.02em] tabular-nums text-foreground">{formatearCantidad(valor)}</dd>
      {nota && <dd className="text-xs text-muted-foreground">{nota}</dd>}
    </div>
  )
}

function ListaReparto({ titulo, filas, unidad }: { readonly titulo: string; readonly filas: readonly Reparto[]; readonly unidad: readonly [string, string] }): ReactElement {
  const total = filas.reduce((suma, f) => suma + f.cantidad, 0)
  return (
    <section aria-label={titulo} className="space-y-2.5">
      <h4 className={CLASE_TITULO_SECCION}>{titulo}</h4>
      {filas.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Sin datos.</p>
      ) : (
        <ul className="grid gap-2.5">
          {filas.map((f) => (
            <li key={f.nombre} className="grid gap-1 text-[13px]">
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <span className="min-w-0 break-words text-foreground">{f.nombre}</span>
                <span className="whitespace-nowrap text-muted-foreground">
                  <span className="font-mono tabular-nums">{formatearCantidad(f.cantidad)}</span> {f.cantidad === 1 ? unidad[0] : unidad[1]}
                </span>
              </div>
              <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted">
                <i className="block h-full rounded-full bg-chart-2" style={{ width: `${total ? Math.round((f.cantidad / total) * 100) : 0}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The list of people placed in a group whose segment is not for their gender (/grupos-vida/reportes/genero). */
export const RUTA_LISTA_GENERO = '/grupos-vida/reportes/genero'

/**
 * The people of the diagnosed season. The list it links to is of the current season, so the link shows
 * only when the diagnosed season is the current one.
 */
function FueraDeGeneroBloque({ filas, origen, origenEsActual }: { readonly filas: readonly FueraDeGenero[]; readonly origen: string; readonly origenEsActual: boolean }): ReactElement {
  return (
    <section aria-label="En un grupo que no corresponde a su género" className={CLASE_SUPERFICIE}>
      <h3 className={cn(CLASE_CABEZA_BLOQUE, 'gap-2')}>
        <PuntoEstado tono="warning" />
        {contar(filas.length, 'persona', 'personas')} en un grupo que no corresponde a su género en la temporada {origen}
      </h3>
      <ul>
        {filas.map((f) => (
          <li key={`${f.grupoId}:${f.usuarioId}`} className="grid min-h-11 gap-0.5 border-b border-border/60 px-4 py-2 text-[13px] last:border-b-0">
            <span className="min-w-0 break-words text-foreground">{f.motivo}</span>
            <span className="min-w-0 break-words text-xs text-muted-foreground">{f.grupo}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-4 py-2">
        <p className="text-xs text-muted-foreground">Es un aviso: no bloquea. Mueve a cada persona a un grupo de su segmento.</p>
        {origenEsActual && (
          <Link href={RUTA_LISTA_GENERO} className="focus-ring inline-flex min-h-11 items-center rounded-md text-[13px] font-medium text-brand-text hover:underline">
            Ver la lista para corregir
          </Link>
        )}
      </div>
    </section>
  )
}

export interface DiagnosticoCierreVistaProps {
  readonly diagnostico: DiagnosticoCierre
  /** The season that closes ("2026-I"). */
  readonly origen: string
  /** The season being planned ("2027-I"). */
  readonly destino: string
  /** The season that closes is the active one: the gender block links to its list. */
  readonly origenEsActual?: boolean
}

export function DiagnosticoCierreVista({ diagnostico: d, origen, destino, origenEsActual = false }: DiagnosticoCierreVistaProps): ReactElement {
  const extra = d.gruposSugeridos - d.grupos
  return (
    <div className="space-y-4">
      <dl aria-label={`Cómo termina ${origen}`} className={cn(CLASE_SUPERFICIE, 'grid grid-cols-2 gap-px bg-border sm:grid-cols-3')}>
        <Metrica titulo="Grupos" valor={d.grupos} />
        <Metrica titulo="Integrantes" valor={d.integrantes} nota="cada persona una vez" />
        <Metrica titulo="Líderes" valor={d.lideres} />
        <Metrica titulo="Aprendices" valor={d.aprendices} />
        <Metrica titulo="Matrimonios que lideran juntos" valor={d.parejasQueLideran} />
        <Metrica titulo="Listos para liderar un grupo" valor={d.listosParaLiderar} nota="aprendices que todavía no lideran" destacada />
      </dl>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section aria-label={`Grupos sugeridos para ${destino}`} className={CLASE_SUPERFICIE}>
          <h3 className={CLASE_CABEZA_BLOQUE}>Grupos sugeridos para {destino}</h3>
          <div className="space-y-3 px-4 py-3">
            <dl className="grid gap-2 text-[13px]">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Grupos de {origen}</dt>
                <dd className="font-mono font-medium tabular-nums">{formatearCantidad(d.grupos)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Uno nuevo por cada dos listos para liderar</dt>
                <dd className="font-mono font-medium tabular-nums">+ {formatearCantidad(extra)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
                <dt>Sugeridos</dt>
                <dd className="font-mono tabular-nums">{formatearCantidad(d.gruposSugeridos)}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">Es una guía, no un límite: puedes crear los grupos que hagan falta.</p>
          </div>
        </section>
        <section aria-label="Dónde están" className={CLASE_SUPERFICIE}>
          <h3 className={CLASE_CABEZA_BLOQUE}>Dónde están</h3>
          <div className="grid gap-5 px-4 py-3 sm:grid-cols-2">
            <ListaReparto titulo="Grupos por localidad" filas={d.porLocalidad} unidad={['grupo', 'grupos']} />
            <ListaReparto titulo="Dónde viven las personas" filas={d.dondeViven} unidad={['persona', 'personas']} />
          </div>
        </section>
      </div>
      {d.fueraDeGenero.length > 0 && <FueraDeGeneroBloque filas={d.fueraDeGenero} origen={origen} origenEsActual={origenEsActual} />}
    </div>
  )
}
