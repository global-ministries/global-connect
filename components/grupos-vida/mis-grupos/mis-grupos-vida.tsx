import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { BadgeSistema, SeccionesSistema, TarjetaSistema, TextoSistema } from '@/components/ui/sistema-diseno'
import type { MiGrupoVida } from '@/lib/navegacion/grupos-vida'

import type { GrupoAnterior } from './cargar-grupos-anteriores'

/**
 * /grupos-vida for whoever does not lead or direct (odd/tasks/guardian-unico.md,
 * S8): their current group, which opens its page, and apart the groups they
 * were in before, their history. Read only: no management actions. The rows
 * follow the hairline list of components/dream-team/pendientes/grupo-pendientes.tsx.
 * Each past group says what became of it (odd/tasks/gdv-lider-miembro.md T3,
 * S4): still running and who leads it today (names only), no longer meeting,
 * or gone; without an answer about it the row stays as it was.
 */

const FORMATO_FECHA = new Intl.DateTimeFormat('es-VE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** YYYY-MM-DD → "10 sept 2026" (the date as stored, no time zone shift). */
const formatear = (fecha: string) => FORMATO_FECHA.format(new Date(`${fecha}T00:00:00Z`))

/** The period of a group: their own dates when they left, else the temporada's, else since when. */
function periodo(grupo: MiGrupoVida): string | null {
  if (grupo.actual) return grupo.desde ? `Desde ${formatear(grupo.desde)}` : null
  if (grupo.hasta) return grupo.desde ? `${formatear(grupo.desde)} – ${formatear(grupo.hasta)}` : `Hasta ${formatear(grupo.hasta)}`
  if (grupo.temporadaInicio && grupo.temporadaFin) return `${formatear(grupo.temporadaInicio)} – ${formatear(grupo.temporadaFin)}`
  return grupo.desde ? `Desde ${formatear(grupo.desde)}` : null
}

/** "Ana Pérez", "Ana Pérez y Luis Torres", "Ana, Luis y Rosa". */
const enLista = (nombres: readonly string[]) =>
  nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : (nombres[0] ?? '')

function QueFue({ destino }: { destino: GrupoAnterior }) {
  if (destino.eliminado) return <p className="truncate text-[13px] text-muted-foreground">Ya no existe</p>
  if (!destino.sigueActivo) return <p className="truncate text-[13px] text-muted-foreground">Ya no se reúne</p>
  return (
    <>
      <p className="truncate text-[13px] font-medium text-success-text">Sigue activo</p>
      {destino.lideres.length > 0 && (
        <p className="truncate text-[13px] text-muted-foreground">
          {`${destino.lideres.length > 1 ? 'Lo lideran' : 'Lo lidera'} ${enLista(destino.lideres)}`}
        </p>
      )}
    </>
  )
}

function Contenido({ grupo, destino }: { grupo: MiGrupoVida; destino?: GrupoAnterior }) {
  const fechas = periodo(grupo)
  return (
    <>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-foreground">{grupo.nombre}</p>
        {grupo.temporada && <p className="truncate text-[13px] text-muted-foreground">{grupo.temporada}</p>}
        {fechas && <p className="truncate font-mono text-xs tabular-nums text-muted-foreground">{fechas}</p>}
        {destino && <QueFue destino={destino} />}
      </div>
      {grupo.rol !== 'Miembro' && (
        <BadgeSistema tamaño="sm" className="shrink-0">
          {grupo.rol}
        </BadgeSistema>
      )}
    </>
  )
}

function Seccion({ id, titulo, cantidad, children }: { id: string; titulo: string; cantidad?: number; children: ReactNode }) {
  return (
    <TarjetaSistema role="region" aria-labelledby={id} className="min-w-0 space-y-3 p-4">
      <h2 id={id} className="flex min-w-0 items-center gap-2 text-base font-semibold text-foreground">
        <span className="truncate">{titulo}</span>
        {cantidad !== undefined && <span className="font-mono text-sm font-medium tabular-nums text-muted-foreground">{cantidad}</span>}
      </h2>
      {children}
    </TarjetaSistema>
  )
}

export function MisGruposVida({ grupos, anteriores: destinos = [] }: { grupos: readonly MiGrupoVida[]; anteriores?: readonly GrupoAnterior[] }) {
  const actuales = grupos.filter((grupo) => grupo.actual)
  const anteriores = grupos.filter((grupo) => !grupo.actual)
  const destinoDe = new Map(destinos.map((destino) => [destino.grupoId, destino]))

  return (
    <SeccionesSistema>
      <Seccion id="mis-grupos-actuales" titulo={actuales.length > 1 ? 'Tus grupos' : 'Tu grupo'}>
        {actuales.length === 0 ? (
          <TextoSistema variante="sutil" tamaño="sm">
            Hoy no estás en ningún grupo.
          </TextoSistema>
        ) : (
          <ul className="divide-y divide-border/60">
            {actuales.map((grupo) => (
              <li key={grupo.id}>
                <Link
                  href={`/grupos-vida/${grupo.id}`}
                  className="focus-ring -mx-2 flex min-h-16 min-w-0 items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-muted"
                >
                  <Contenido grupo={grupo} />
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Seccion>
      {anteriores.length > 0 && (
        <Seccion id="mis-grupos-anteriores" titulo="Grupos anteriores" cantidad={anteriores.length}>
          <ul className="divide-y divide-border/60">
            {anteriores.map((grupo, indice) => (
              <li key={`${grupo.id}-${grupo.desde ?? ""}-${indice}`} className="flex min-h-16 min-w-0 items-center gap-3 py-2.5">
                <Contenido grupo={grupo} destino={destinoDe.get(grupo.id)} />
              </li>
            ))}
          </ul>
        </Seccion>
      )}
    </SeccionesSistema>
  )
}
