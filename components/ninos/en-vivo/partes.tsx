/**
 * Niños › En vivo — pieces of the screen (artboard
 * design/ninos-checkin-pco/04-admin-en-vivo.html): the salón card (`.sl`:
 * children / capacity, occupancy bar, «Lleno» / «Casi lleno» / «Cerrado», the
 * volunteers verdict, children on the way), an alert row and a list of
 * activity rows inside a data card.
 */
import Link from 'next/link'
import type { ReactElement, ReactNode } from 'react'

import { Num } from '@/components/ninos/eventos/partes'
import { FONDO_TONO, PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import type { resumenSalon, SalonEnVivo } from '@/lib/platform/ninos/en-vivo'
import { horaEnCaracas } from '@/lib/platform/ninos/fecha'
import { textoFaltan } from '@/lib/platform/ninos/salon-voluntarios'
import { NOMBRE_AREA } from '@/lib/platform/ninos/salones-reglas'
import { cn } from '@/lib/utils'

type Resumen = ReturnType<typeof resumenSalon>

const ETIQUETA_ESTADO = { lleno: ['danger', 'Lleno'], casi: ['warning', 'Casi lleno'], cerrado: ['muted', 'Cerrado'] } as const
const nombreArea = (area: string | null) => (area === 'waumba' || area === 'upstreet' ? NOMBRE_AREA[area] : '')

/** One salón; the open ones open the salón screen of the service. */
export function TarjetaSalon({ salon: s, resumen: r, href }: { readonly salon: SalonEnVivo; readonly resumen: Resumen; readonly href: string }): ReactElement {
  const estado = r.estado ? ETIQUETA_ESTADO[r.estado] : null
  const cabecera = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <b className="min-w-0 flex-1 truncate text-sm font-[650] text-foreground">{s.nombre}</b>
        {estado && <PuntoEstado tono={estado[0]} etiqueta={estado[1]} className="shrink-0 text-xs" />}
      </span>
      <span className="-mt-1 text-xs text-muted-foreground">{nombreArea(s.area)}</span>
    </>
  )
  if (!s.abierto) {
    return <div className="flex h-full min-w-0 flex-col gap-1.5 rounded-md border border-border bg-muted px-3 py-2.5">{cabecera}</div>
  }
  const tono: TonoEstado | null = r.estado === 'lleno' ? 'danger' : r.estado === 'casi' ? 'warning' : null
  const ancho = s.capacidad > 0 ? Math.min(100, Math.round((s.adentro / s.capacidad) * 100)) : 0
  return (
    <Link
      href={href}
      aria-label={`Abrir ${s.nombre}: ${s.adentro} de ${s.capacidad}${estado ? `, ${estado[1].toLowerCase()}` : ''}`}
      className="focus-ring flex h-full min-w-0 flex-col gap-1.5 rounded-md border border-border bg-card px-3 py-2.5 transition-colors hover:bg-accent"
    >
      {cabecera}
      <span className="flex items-baseline gap-1 text-xs text-muted-foreground">
        <span className="font-mono text-[22px] font-semibold tracking-[-0.02em] text-foreground tabular-nums">{s.adentro}</span>
        <span className="font-mono tabular-nums">/ {s.capacidad}</span>
        {s.cupoVisitantes > 0 && <span className="ml-auto">+{s.cupoVisitantes} para visitantes</span>}
      </span>
      <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
        <span className={cn('block h-full rounded-full', tono ? FONDO_TONO[tono] : 'bg-brand')} style={{ width: `${ancho}%` }} />
      </span>
      <span className="text-xs text-muted-foreground">
        {r.necesarios === null ? (
          <>
            Voluntarios <Num>{s.voluntariosLlegaron}</Num> · sin regla
          </>
        ) : (
          <>
            Voluntarios <Num>{s.voluntariosLlegaron}</Num> de <Num>{r.necesarios}</Num>
            {r.faltan > 0 && (
              <>
                {' · '}
                <span className="font-semibold text-danger-text">{textoFaltan(r.faltan)}</span>
              </>
            )}
          </>
        )}
      </span>
      {s.esperados > 0 && (
        <span className="text-xs text-muted-foreground">
          <Num>{s.esperados}</Num> en camino
        </span>
      )}
    </Link>
  )
}

/** An alert: what happened, one line of context and an optional link. */
export function FilaAlerta({ tono, titulo, detalle, accion }: { readonly tono: TonoEstado; readonly titulo: string; readonly detalle: string; readonly accion?: ReactNode }): ReactElement {
  return (
    <li className="grid min-w-0 gap-0.5 px-3 py-2">
      <PuntoEstado tono={tono} etiqueta={titulo} className="min-w-0 text-[13px] font-semibold" />
      <p className="pl-4 text-xs text-muted-foreground">{detalle}</p>
      {accion && <span className="pl-4">{accion}</span>}
    </li>
  )
}

/** Rows "text · hour" of an activity list, or one line when empty. */
export function ListaActividad({ filas, vacio }: { readonly filas: readonly { id: string; texto: ReactNode; hora: string }[]; readonly vacio: string }): ReactElement {
  if (filas.length === 0) return <p className="px-3 py-3 text-[13px] text-muted-foreground">{vacio}</p>
  return (
    <ul className="divide-y divide-border/60">
      {filas.map((f) => (
        <li key={f.id} className="flex min-w-0 items-baseline justify-between gap-2 px-3 py-1.5 text-[13px]">
          <span className="min-w-0 truncate">{f.texto}</span>
          <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{horaEnCaracas(f.hora || null)}</span>
        </li>
      ))}
    </ul>
  )
}
