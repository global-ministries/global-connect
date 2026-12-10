/**
 * The director de etapa's blocks of the home (odd/tasks/director-etapa.md T2,
 * S1, S5), counts and group names only, never a person's name:
 * - «Salud de sus grupos»: the totals of gdv_etapa_salud (groups, low
 *   attendance, without report) linking to Salud de los Grupos, and only the
 *   flagged groups (low attendance first, then the longest without report),
 *   each to its salud page;
 * - «1 a 1 atrasados»: how many leaders of their chain are behind, to the
 *   supervision of Mis 1 a 1;
 * - «Nuevos de la semana»: the members who joined their groups in the last 7
 *   days (no visitors: Grupos de Vida are closed groups, L4).
 *
 * Server-safe: no hooks, no handlers.
 */
import type { ReactElement } from 'react'
import Link from 'next/link'
import { AlertTriangle, CalendarClock, ChevronRight, ClipboardList } from 'lucide-react'

import { UMBRAL_RIESGO } from '@/lib/inicio/cargar-a-cargo'
import type { GrupoSaludEtapa, SaludEtapa } from '@/lib/platform/grupos-vida/etapa-salud'

import { ListaFilas, type FilaInicio } from './lista-filas'
import { MetricasInicio } from './metricas-inicio'
import { CLASE_LINEA_FILA, CLASE_LISTA_INSET, Cuenta, EncabezadoSeccion, EnlaceSeccion, IconoTile } from './partes-inicio'
import { RUTA_SUPERVISION_UNO_A_UNO, RUTA_TABLERO_GRUPOS, rutaSaludGrupo } from './textos-inicio'

const MAX_FILAS = 5

/** Low attendance first (lowest first, without a percentage last), then without report (longest first). */
function gruposMarcados(grupos: readonly GrupoSaludEtapa[]): FilaInicio[] {
  const bajos = grupos.filter((g) => g.bajaAsistencia).sort((a, b) => (a.porcentaje ?? Infinity) - (b.porcentaje ?? Infinity))
  const sinReporte = grupos.filter((g) => !g.bajaAsistencia && g.semanasSinReporte > 0).sort((a, b) => b.semanasSinReporte - a.semanasSinReporte)
  return [...bajos, ...sinReporte].slice(0, MAX_FILAS).map((g): FilaInicio => {
    const titulo = g.nombre ?? 'Grupo sin nombre'
    if (g.bajaAsistencia) {
      return { clave: g.grupoId, titulo, icono: AlertTriangle, tono: 'danger', estado: { etiqueta: 'Baja asistencia', tono: 'danger' }, porcentaje: g.porcentaje, href: rutaSaludGrupo(g.grupoId) }
    }
    const semanas = g.semanasSinReporte
    return {
      clave: g.grupoId,
      titulo,
      icono: ClipboardList,
      tono: 'warning',
      estado: { etiqueta: semanas === 1 ? 'Sin reporte' : `${semanas} semanas sin reporte`, tono: 'warning' },
      href: rutaSaludGrupo(g.grupoId),
    }
  })
}

export function SeccionSaludGrupos({ salud, className }: { readonly salud: SaludEtapa; readonly className?: string }): ReactElement {
  const id = 'inicio-salud-grupos'
  const { grupos, conBajaAsistencia, sinReporte } = salud.totales
  const filas = gruposMarcados(salud.grupos)
  return (
    <section aria-labelledby={id} className={className}>
      <EncabezadoSeccion id={id} titulo="Salud de sus grupos">
        <EnlaceSeccion href={RUTA_TABLERO_GRUPOS}>Ver salud</EnlaceSeccion>
      </EncabezadoSeccion>
      <MetricasInicio
        etiqueta="Métricas de la salud de sus grupos"
        metricas={[
          { id: 'grupos', etiqueta: 'Grupos', valor: grupos, tono: 'muted' },
          {
            id: 'baja-asistencia',
            etiqueta: 'Baja asistencia',
            valor: conBajaAsistencia,
            total: grupos,
            tono: conBajaAsistencia > 0 ? 'danger' : 'success',
            pista: `Bajo ${UMBRAL_RIESGO}% la semana pasada`,
          },
          { id: 'sin-reporte', etiqueta: 'Sin reporte', valor: sinReporte, total: grupos, tono: sinReporte > 0 ? 'danger' : 'success', pista: 'La semana pasada' },
        ]}
      />
      {filas.length > 0 && (
        <div className="mt-3.5">
          <ListaFilas id={`${id}-atencion`} titulo="Grupos que necesitan atención" filas={filas} />
        </div>
      )}
    </section>
  )
}

export function SeccionUnoAUnoAtrasados({ cantidad, className }: { readonly cantidad: number; readonly className?: string }): ReactElement {
  const id = 'inicio-uno-a-uno-atrasados'
  const lideres = `${cantidad} ${cantidad === 1 ? 'líder' : 'líderes'}`
  return (
    <section aria-labelledby={id} className={className}>
      <EncabezadoSeccion id={id} titulo="1 a 1 atrasados">
        <Cuenta valor={cantidad} etiqueta={`, ${lideres}`} />
      </EncabezadoSeccion>
      <ul aria-labelledby={id} className={CLASE_LISTA_INSET}>
        <li className={CLASE_LINEA_FILA}>
          <Link
            href={RUTA_SUPERVISION_UNO_A_UNO}
            className="focus-ring flex min-h-16 min-w-0 items-center gap-3 px-3.5 py-2.5 touch-manipulation transition-colors active:bg-accent md:hover:bg-accent/60"
          >
            <IconoTile icono={CalendarClock} tono="warning" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold text-foreground">{`${lideres} con el 1 a 1 atrasado`}</span>
              <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">De los líderes que supervisas</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      </ul>
    </section>
  )
}

export function SeccionNuevosSemana({ cantidad, className }: { readonly cantidad: number; readonly className?: string }): ReactElement {
  const id = 'inicio-nuevos-semana'
  return (
    <section aria-labelledby={id} className={className}>
      <EncabezadoSeccion id={id} titulo="Nuevos de la semana" />
      <MetricasInicio
        etiqueta="Nuevos de la semana"
        className="lg:grid-cols-2"
        metricas={[{ id: 'nuevos', etiqueta: 'Nuevos', valor: cantidad, tono: 'info', pista: 'Últimos 7 días, en tus grupos' }]}
      />
    </section>
  )
}
