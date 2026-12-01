/**
 * «Mis 1 a 1» for someone who only takes part (odd/tasks/uno-a-uno.md, S13.7
 * profile 1; design/uno-a-uno-acuerdos/06, 04, 14b): no tabs of their own and
 * no indicators. Próximos and Historial side by side, then their acuerdos
 * separated by each leader (read-only; only the leader side marks them) with
 * how long since the last 1:1 with that leader. Every leader of today
 * (mis_lideres, T13d-5) shows, also one with no 1:1 yet; before any acuerdo
 * they are listed under «Quienes te lideran» (14b). Never a resumen, a
 * celebración, a private note or the motivo of a cancelled one, even if a
 * row carried them. Server-safe.
 */

import type { ReactElement } from 'react'
import { CalendarDays, Eye, ListChecks, MapPin } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { TarjetaSistema } from '@/components/ui/sistema-diseno'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { agruparUnoAUno, nombresDe, type LiderActual, type UnoAUno } from '@/lib/uno-a-uno/vista'

import { ListaUnoAUno } from '../lista-uno-a-uno'
import { CLASE_PARES, ListaLideres, TarjetaLider } from './lideres'
import { fechaDe, fechaLarga, horaDe, lideresDelUsuario, nombreCompleto, otroLado } from './modelo'
import { BloqueFecha, EncabezadoSeccion } from './partes'

interface Props {
  readonly yoId: string | null
  readonly lista: readonly UnoAUno[]
  readonly acuerdos: readonly Acuerdo[]
  /** Who leads the user today (mis_lideres). */
  readonly misLideres?: readonly LiderActual[]
}

function Proximo({ u }: { readonly u: UnoAUno }): ReactElement {
  const fecha = fechaDe(u.fechaHora)
  // The other side, never the user.
  const otros = otroLado(u)
  return (
    <li className="flex min-w-0 gap-3 py-3">
      <BloqueFecha fecha={fecha} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <AvatarIniciales nombres={otros.map(nombreCompleto)} className="size-8 text-xs" />
          <p className="truncate text-sm font-semibold text-foreground">{nombresDe(otros)}</p>
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CalendarDays aria-hidden className="size-3.5" />
            {`${fechaLarga(fecha)}, ${horaDe(u.fechaHora)}`}
          </span>
          {u.lugar ? (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">{u.lugar}</span>
            </span>
          ) : null}
        </p>
      </div>
    </li>
  )
}

const CLASE_TARJETA = 'grid content-start gap-2 p-4 md:p-5'
/**
 * A section of the Próximos | Historial row: heading, then the card filling the rest, so the two cards
 * of the row share their top and bottom edges in every state (T13e; the row stretches both sections).
 */
const CLASE_SECCION_PAR = 'grid grid-rows-[auto_1fr] gap-3'

export function PantallaMiembro({ yoId, lista, acuerdos, misLideres = [] }: Props): ReactElement {
  const { proximos, realizados, cancelados } = agruparUnoAUno(lista)
  const lideres = lideresDelUsuario(lista, acuerdos, misLideres)
  const conHistorial = realizados.length + cancelados.length > 0
  const conAcuerdos = lideres.some((l) => l.acuerdos.length > 0)

  return (
    <div className="grid gap-6">
      <div className={CLASE_PARES}>
        <section aria-labelledby="mis-proximos" className={CLASE_SECCION_PAR}>
          <EncabezadoSeccion id="mis-proximos" titulo="Próximos" />
          <TarjetaSistema className={`${CLASE_TARJETA} h-full`}>
            {proximos.length ? (
              <ul aria-label="Próximos 1 a 1" className="divide-y divide-border/60">
                {proximos.map((u) => (
                  <Proximo key={u.id} u={u} />
                ))}
              </ul>
            ) : (
              <EstadoVacioSistema
                icono={CalendarDays}
                titulo="Nadie te ha agendado un 1 a 1 todavía"
                subtitulo="Lo agenda quien te lidera. Cuando lo haga, aparece aquí con fecha, hora y lugar, y te llega un recordatorio el día anterior."
                className="py-8"
              />
            )}
          </TarjetaSistema>
        </section>

        {conHistorial ? (
          <section aria-labelledby="mis-historial" className={CLASE_SECCION_PAR}>
            <EncabezadoSeccion id="mis-historial" titulo="Historial" />
            <TarjetaSistema className={`${CLASE_TARJETA} h-full`}>
              <ListaUnoAUno lista={lista} etiqueta="Historial" soloLectura visibles={5} />
            </TarjetaSistema>
          </section>
        ) : !conAcuerdos ? (
          <section aria-labelledby="mis-acuerdos-vacio" className={CLASE_SECCION_PAR}>
            <EncabezadoSeccion id="mis-acuerdos-vacio" titulo="Tus acuerdos" />
            <TarjetaSistema className={`${CLASE_TARJETA} h-full`}>
              <EstadoVacioSistema
                icono={ListChecks}
                titulo="Sin acuerdos todavía"
                subtitulo="Lo que acuerden en cada 1 a 1 aparece aquí, separado por cada líder. Los marca como cumplidos quien lidera el 1 a 1."
                className="py-8"
              />
            </TarjetaSistema>
          </section>
        ) : null}
      </div>

      {conAcuerdos ? (
        <section aria-labelledby="mis-acuerdos" className="grid gap-3">
          <EncabezadoSeccion id="mis-acuerdos" titulo="Tus acuerdos" pista="Los marca quien lidera el 1 a 1" />
          <div className={CLASE_PARES}>
            {lideres.map((lider) => (
              <TarjetaLider key={lider.clave} lider={lider} yoId={yoId} />
            ))}
          </div>
        </section>
      ) : lideres.length > 0 ? (
        <section aria-labelledby="mis-lideres" className="grid gap-3">
          <EncabezadoSeccion id="mis-lideres" titulo="Quienes te lideran" />
          <ListaLideres lideres={lideres} />
        </section>
      ) : null}

      <p className="flex items-start gap-2 px-1 text-xs text-muted-foreground md:px-0">
        <Eye aria-hidden className="mt-px size-3.5 shrink-0" />
        Tus acuerdos los ven tú, quien lidera ese 1 a 1 y su cadena de supervisión. El resumen y las notas de tus líderes no se
        muestran aquí.
      </p>
    </div>
  )
}
