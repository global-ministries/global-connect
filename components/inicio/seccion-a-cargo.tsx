/**
 * «A tu cargo» (design/home-por-rol section 4; odd/tasks/home-por-rol.md T4,
 * S5–S7): one section per cargo, in the order decidirSecciones returns them.
 * Each one: a card with the name, one line of counts and its actions, the
 * metrics, then its lists (phone: inset lists one under the other; from lg
 * side by side). A cargo whose data did not load is not shown.
 *
 * - Líder: «Grupo que lidero», «Pasar asistencia», Miembros · Asistencia ·
 *   Ausentes · Nuevos and «Atención» (absent 3+ weeks). Birthdays have their
 *   own section (seccion-cumpleanos).
 * - Directora de etapa / director general: their etapa or segmento only,
 *   Grupos · Asistencia · En riesgo · Sin reporte, and the groups that need
 *   attention or the etapas of the segmento (S7: never the campus). With
 *   «Salud de sus grupos» on the home (odd/tasks/director-etapa.md S1), the
 *   etapa keeps Grupos · Asistencia and its actions: the health is told once.
 * - Director de área: Activos · Postulados · En orientación · Sin turno and
 *   «Próximo Paso de tus voluntarios» (S5). Urgent first
 *   (odd/tasks/dream-team-asistencia.md S7), above the card: «Turnos sin
 *   cubrir» of the next 7 days («Primer servicio Domingo 13 dic · faltan 2»)
 *   grouped by sub-área, and «Faltaron en el último turno» (count and names by
 *   sub-área), each row to Pendientes; nothing when there is neither.
 * - Estudiantes (odd/tasks/ninos-estudiantes-rol.md S5), counts only, never a
 *   student's name: the leader's group (schedule, Miembros · Visitantes · Por
 *   confirmar, «Pasar asistencia»); the entrenador / director's sub-área (En
 *   vivo counts or the totals, the volunteers of today's turnos, the totals
 *   per sub-área, Reportes) and, for the coordinador, groups without a leader
 *   and the pending promotion.
 * - Talleres (odd/tasks/talleres-rol.md S2), counts only: each taller grupo
 *   the person leads, with its taller and edición, the próxima clase, the
 *   participants and «Ver grupo».
 *
 * Server-safe; only the Próximo Paso list is a client component.
 */
import type { ReactElement, ReactNode } from 'react'
import Link from 'next/link'
import { AlertTriangle, ClipboardList, UserMinus, Users } from 'lucide-react'

import type { TonoEstado } from '@/components/ui/punto-estado'
import { BotonSistema, TarjetaSistema } from '@/components/ui/sistema-diseno'
import {
  semanaAnterior,
  UMBRAL_RIESGO,
  type DatosArea,
  type DatosCargo,
  type DatosEstudiantes,
  type DatosEtapa,
  type DatosGrupoLider,
  type DatosSegmento,
  type DatosTaller,
  type GrupoAlcance,
  type ResumenGrupos,
} from '@/lib/inicio/cargar-a-cargo'
import { rutaGrupoTaller } from '@/lib/inicio/decidir-secciones'
import { ordenarPorSubarea, type PersonaFalta } from '@/lib/platform/dream-team/cobertura'
import { cn } from '@/lib/utils'

import { ListaFilas, type FilaInicio } from './lista-filas'
import { ListaProximoPaso } from './lista-proximo-paso'
import { MetricasInicio, type MetricaInicio } from './metricas-inicio'
import { EncabezadoSeccion, EnlaceSeccion, Numero } from './partes-inicio'
import {
  coberturaTurno,
  fechaCorta,
  hora12,
  horarioSemanal,
  ID_PROXIMO_PASO_VOLUNTARIOS,
  listaNombres,
  RUTA_ESTUDIANTES,
  RUTA_ESTUDIANTES_GRUPOS,
  RUTA_ESTUDIANTES_PROMOCION,
  RUTA_ESTUDIANTES_REPORTES,
  RUTA_ESTUDIANTES_VIVO,
  RUTA_ESTUDIANTES_VOLUNTARIOS,
  RUTA_MI_EQUIPO,
  RUTA_MIS_GRUPOS_TALLERES,
  RUTA_PENDIENTES_DREAM_TEAM,
  RUTA_REPORTE_SEMANAL,
  RUTA_TABLERO_GRUPOS,
  rutaAsistenciaGrupo,
  rutaGrupo,
  rutaListaEstudiantes,
  rutaSaludGrupo,
  tituloTurnoSinCubrir,
} from './textos-inicio'

const MAX_FILAS = 5
const MAX_NOMBRES = 3

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** «Ana, Luis y Rosa» or «Ana, Luis, Rosa y 2 más». */
function algunosNombres(nombres: string[]): string {
  if (nombres.length <= MAX_NOMBRES) return listaNombres(nombres)
  return `${nombres.slice(0, MAX_NOMBRES).join(', ')} y ${nombres.length - MAX_NOMBRES} más`
}

const tonoAsistencia = (pct: number | null): TonoEstado => (pct === null ? 'muted' : pct < UMBRAL_RIESGO ? 'danger' : pct < 70 ? 'warning' : 'success')

/** The counts line under the card's name, numbers in mono. */
function Conteos({ partes }: { readonly partes: [number, string, string][] }): ReactElement {
  return (
    <p className="mt-0.5 text-sm text-muted-foreground">
      {partes.map(([n, uno, varios], i) => (
        <span key={uno}>
          {i > 0 && ' · '}
          <Numero>{n}</Numero> {n === 1 ? uno : varios}
        </span>
      ))}
    </p>
  )
}

type Accion = { texto: string; href: string }

/** A cargo block: heading (and its link), the urgent lists, the card with name, counts line and actions, the metrics, then the lists. */
export function Bloque({
  id,
  titulo,
  enlace,
  nombre,
  linea,
  acciones = [],
  metricas,
  urgentes = [],
  listas,
  className,
}: {
  readonly id: string
  readonly titulo: string
  readonly enlace?: Accion
  readonly nombre: string
  readonly linea: ReactNode
  readonly acciones?: Accion[]
  readonly metricas: MetricaInicio[]
  /** Lists that go above the card (S7 of odd/tasks/dream-team-asistencia.md: urgentes arriba). */
  readonly urgentes?: ReactNode[]
  readonly listas: ReactNode[]
  readonly className?: string
}): ReactElement {
  const conUrgentes = urgentes.filter(Boolean)
  const conListas = listas.filter(Boolean)
  return (
    <section aria-labelledby={id} className={className}>
      <EncabezadoSeccion id={id} titulo={titulo}>
        {enlace && <EnlaceSeccion href={enlace.href}>{enlace.texto}</EnlaceSeccion>}
      </EncabezadoSeccion>
      {conUrgentes.length > 0 && <div className={cn('mb-3.5 grid gap-3.5', conUrgentes.length > 1 && 'lg:grid-cols-2')}>{conUrgentes}</div>}
      <div className="grid gap-2.5 md:gap-3">
        <TarjetaSistema className="p-4 md:p-5">
          <h3 className="text-[17px] font-semibold leading-tight tracking-[-0.01em] text-foreground">{nombre}</h3>
          {linea}
          {acciones.length > 0 && (
            <div className={cn('mt-3.5 grid gap-2.5 sm:flex', acciones.length > 1 && 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)]')}>
              {acciones.map((a, i) => (
                <BotonSistema key={a.href} asChild variante={i === 0 ? 'primario' : 'outline'}>
                  <Link href={a.href}>{a.texto}</Link>
                </BotonSistema>
              ))}
            </div>
          )}
        </TarjetaSistema>
        {metricas.length > 0 && <MetricasInicio metricas={metricas} etiqueta={`Métricas de ${nombre}`} />}
      </div>
      {conListas.length > 0 && <div className={cn('mt-3.5 grid gap-3.5', conListas.length > 1 && 'lg:grid-cols-2')}>{conListas}</div>}
    </section>
  )
}

function BloqueGrupoLider({ d, className }: { readonly d: DatosGrupoLider; readonly className?: string }): ReactElement {
  const nombre = d.nombre ?? 'Tu grupo'
  const r = d.proximaReunion
  const atencion: FilaInicio[] =
    d.ausentes && d.ausentes.length > 0
      ? [{ clave: 'ausentes', titulo: `${plural(d.ausentes.length, 'falta', 'faltan')} hace 3 semanas o más`, detalle: algunosNombres(d.ausentes), icono: AlertTriangle, tono: 'danger', href: rutaSaludGrupo(d.grupoId) }]
      : []
  const miembros = d.miembros ?? undefined
  return (
    <Bloque
      id={`inicio-cargo-grupo-${d.grupoId}`}
      titulo="Grupo que lidero"
      enlace={{ texto: 'Ver grupo', href: rutaGrupo(d.grupoId) }}
      nombre={nombre}
      linea={
        r && (
          <p className="mt-0.5 text-sm text-muted-foreground">
            Próxima reunión: {fechaCorta(r.fecha)}
            {r.hora && (
              <>
                {' · '}
                <Numero>{hora12(r.hora)}</Numero>
              </>
            )}
            {d.lugar && ` · ${d.lugar}`}
          </p>
        )
      }
      acciones={[{ texto: 'Pasar asistencia', href: rutaAsistenciaGrupo(d.grupoId) }]}
      metricas={[
        { id: 'miembros', etiqueta: 'Miembros', valor: d.miembros, tono: 'muted' },
        {
          id: 'asistencia',
          etiqueta: 'Asistencia',
          valor: d.ultimaReunion?.asistencia ?? null,
          sufijo: '%',
          total: 100,
          tono: tonoAsistencia(d.ultimaReunion?.asistencia ?? null),
          pista: d.ultimaReunion ? fechaCorta(d.ultimaReunion.fecha) : undefined,
        },
        { id: 'ausentes', etiqueta: 'Ausentes', valor: d.ausentes?.length ?? null, total: miembros, tono: d.ausentes?.length ? 'danger' : 'success', pista: '3 semanas o más' },
        { id: 'nuevos', etiqueta: 'Nuevos', valor: d.nuevos, total: miembros, tono: 'info', pista: 'Últimos 30 días' },
      ]}
      listas={[atencion.length > 0 && <ListaFilas key="atencion" id={`inicio-cargo-grupo-${d.grupoId}-atencion`} titulo="Atención" filas={atencion} />]}
      className={className}
    />
  )
}

function metricasAlcance(r: ResumenGrupos, semana: string): MetricaInicio[] {
  const reportaron = r.grupos.length - r.sinReporte
  return [
    { id: 'grupos', etiqueta: 'Grupos', valor: r.grupos.length, total: r.grupos.length, tono: 'success', pista: `${reportaron} ${reportaron === 1 ? 'reportó' : 'reportaron'}` },
    { id: 'asistencia', etiqueta: 'Asistencia', valor: r.asistencia, sufijo: '%', total: 100, tono: tonoAsistencia(r.asistencia), pista: semana },
    { id: 'en-riesgo', etiqueta: 'En riesgo', valor: r.enRiesgo, total: r.grupos.length, tono: r.enRiesgo > 0 ? 'danger' : 'success', pista: `Bajo ${UMBRAL_RIESGO}% la semana pasada` },
    { id: 'sin-reporte', etiqueta: 'Sin reporte', valor: r.sinReporte, total: r.grupos.length, tono: r.sinReporte > 0 ? 'danger' : 'success', pista: 'La semana pasada' },
  ]
}

/** En riesgo first (lowest attendance first), then those without report. */
function gruposConAtencion(grupos: GrupoAlcance[]): FilaInicio[] {
  const enRiesgo = grupos.filter((g) => g.asistencia !== null && g.asistencia < UMBRAL_RIESGO).sort((a, b) => (a.asistencia as number) - (b.asistencia as number))
  const sinReporte = grupos.filter((g) => !g.reporto)
  return [...enRiesgo, ...sinReporte].slice(0, MAX_FILAS).map((g) => {
    const riesgo = g.reporto
    return {
      clave: g.grupoId,
      titulo: g.nombre ?? 'Grupo sin nombre',
      detalle: g.lideres.length > 0 ? `${g.lideres.length === 1 ? 'Líder' : 'Líderes'}: ${listaNombres(g.lideres)}` : 'Sin líder asignado',
      icono: riesgo ? AlertTriangle : ClipboardList,
      tono: riesgo ? 'danger' : 'warning',
      estado: riesgo ? { etiqueta: 'En riesgo', tono: 'danger' } : { etiqueta: 'Sin reporte', tono: 'warning' },
      porcentaje: g.asistencia,
      href: rutaGrupo(g.grupoId),
    }
  })
}

function BloqueEtapa({
  d,
  semana,
  conSalud,
  className,
}: {
  readonly d: DatosEtapa
  readonly semana: string
  /** «Salud de sus grupos» is shown: it owns en riesgo, sin reporte and the groups that need attention. */
  readonly conSalud: boolean
  readonly className?: string
}): ReactElement {
  const nombre = d.nombre ?? 'Tu etapa'
  const filas = conSalud ? [] : gruposConAtencion(d.grupos)
  const metricas = metricasAlcance(d, semana)
  return (
    <Bloque
      id={`inicio-cargo-etapa-${d.directorEtapaId}`}
      titulo={d.nombre ? `Mi etapa · ${d.nombre}` : 'Mi etapa'}
      enlace={{ texto: 'Ver etapa', href: '/grupos-vida' }}
      nombre={nombre}
      linea={<Conteos partes={[[d.grupos.length, 'grupo', 'grupos'], ...(d.personas !== null ? [[d.personas, 'persona', 'personas'] as [number, string, string]] : [])]} />}
      acciones={[
        { texto: 'Abrir tablero de la etapa', href: RUTA_TABLERO_GRUPOS },
        { texto: 'Reportes', href: RUTA_REPORTE_SEMANAL },
      ]}
      metricas={
        conSalud
          ? metricas.flatMap((m) => (m.id === 'grupos' ? [{ ...m, pista: undefined }] : m.id === 'asistencia' ? [m] : []))
          : metricas
      }
      listas={[
        filas.length > 0 && (
          <ListaFilas key="atencion" id={`inicio-cargo-etapa-${d.directorEtapaId}-atencion`} titulo="Grupos que necesitan atención" filas={filas} enlace={{ texto: 'Ver todos', href: '/grupos-vida' }} />
        ),
      ]}
      className={className}
    />
  )
}

function estadoEtapa(e: ResumenGrupos): { etiqueta: string; tono: TonoEstado } {
  if (e.enRiesgo > 0) return { etiqueta: `${e.enRiesgo} en riesgo`, tono: 'danger' }
  if (e.sinReporte > 0) return { etiqueta: `${e.sinReporte} sin reporte`, tono: 'warning' }
  return { etiqueta: 'Al día', tono: 'success' }
}

function BloqueSegmento({ d, semana, className }: { readonly d: DatosSegmento; readonly semana: string; readonly className?: string }): ReactElement {
  const nombre = d.nombre ?? 'Tu segmento'
  const etapas: FilaInicio[] = d.etapas.map((e) => ({
    clave: e.directorEtapaId,
    titulo: e.directores.length > 0 ? listaNombres(e.directores) : 'Etapa sin director',
    detalle: plural(e.grupos.length, 'grupo', 'grupos'),
    icono: Users,
    estado: estadoEtapa(e),
    porcentaje: e.asistencia,
  }))
  return (
    <Bloque
      id={`inicio-cargo-segmento-${d.segmentoId}`}
      titulo={d.nombre ? `Mi segmento · ${d.nombre}` : 'Mi segmento'}
      enlace={{ texto: 'Ver segmento', href: '/grupos-vida' }}
      nombre={nombre}
      linea={
        <Conteos
          partes={[
            [d.etapas.length, 'etapa', 'etapas'],
            [d.grupos.length, 'grupo', 'grupos'],
            ...(d.personas !== null ? [[d.personas, 'persona', 'personas'] as [number, string, string]] : []),
          ]}
        />
      }
      acciones={[
        { texto: 'Abrir tablero del segmento', href: RUTA_TABLERO_GRUPOS },
        { texto: 'Reportes', href: RUTA_REPORTE_SEMANAL },
      ]}
      metricas={metricasAlcance(d, semana)}
      listas={[etapas.length > 0 && <ListaFilas key="etapas" id={`inicio-cargo-segmento-${d.segmentoId}-etapas`} titulo="Etapas" filas={etapas} />]}
      className={className}
    />
  )
}

/** «Ana Pérez» or, across sub-áreas, «Luces: Ana Pérez · Sonido: Luis Gil y Rosa Díaz». */
function nombresPorSubarea(personas: readonly PersonaFalta[]): string {
  const porSubarea = new Map<string, { subarea: string; nombres: string[] }>()
  for (const p of personas) {
    const grupo = porSubarea.get(p.subareaId) ?? { subarea: p.subarea, nombres: [] }
    grupo.nombres.push(p.nombre)
    porSubarea.set(p.subareaId, grupo)
  }
  const grupos = [...porSubarea.values()]
  return grupos.length === 1 ? listaNombres(grupos[0].nombres) : grupos.map((g) => `${g.subarea}: ${listaNombres(g.nombres)}`).join(' · ')
}

function BloqueArea({ d, primera, className }: { readonly d: DatosArea; readonly primera: boolean; readonly className?: string }): ReactElement {
  const nombre = d.nombre ?? 'Tu área'
  const pendientes = { texto: 'Ver pendientes', href: RUTA_PENDIENTES_DREAM_TEAM }
  const turnos: FilaInicio[] = ordenarPorSubarea(d.turnosSinCubrir)
    .slice(0, MAX_FILAS)
    .map((t) => ({
      clave: `${t.subareaId}-${t.turnoId}-${t.fecha}`,
      titulo: tituloTurnoSinCubrir(t),
      detalle: `${t.subarea || nombre} · ${coberturaTurno(t)}`,
      icono: AlertTriangle,
      tono: 'danger',
      href: RUTA_PENDIENTES_DREAM_TEAM,
    }))
  const faltas: FilaInicio[] = d.faltas.slice(0, MAX_FILAS).map((f) => ({
    clave: `${f.areaId}-${f.turnoId}-${f.fecha}`,
    titulo: `${f.turno} ${fechaCorta(f.fecha)}`,
    detalle: nombresPorSubarea(f.personas),
    icono: UserMinus,
    tono: 'danger',
    estado: { etiqueta: `${f.ausentes} ${f.ausentes === 1 ? 'faltó' : 'faltaron'}`, tono: 'danger' },
    href: RUTA_PENDIENTES_DREAM_TEAM,
  }))
  const metricas: MetricaInicio[] = [
    { id: 'activos', etiqueta: 'Activos', valor: d.activos, tono: 'success' },
    { id: 'postulados', etiqueta: 'Postulados', valor: d.postulados, tono: d.postulados > 0 ? 'warning' : 'muted', pista: 'Por orientar' },
    { id: 'orientacion', etiqueta: 'En orientación', valor: d.enOrientacion, tono: 'info' },
    ...(d.sinTurno !== null ? [{ id: 'sin-turno', etiqueta: 'Sin turno', valor: d.sinTurno, tono: d.sinTurno > 0 ? 'danger' : 'success', pista: 'Activos sin turno' } as MetricaInicio] : []),
  ]
  return (
    <Bloque
      id={`inicio-cargo-area-${d.equipoId}`}
      titulo={`Mi equipo · ${nombre}`}
      enlace={{ texto: 'Mi equipo', href: RUTA_MI_EQUIPO }}
      nombre={nombre}
      linea={<Conteos partes={[[d.activos, 'servidor activo', 'servidores activos']]} />}
      metricas={metricas}
      urgentes={[
        turnos.length > 0 && <ListaFilas key="turnos" id={`inicio-cargo-area-${d.equipoId}-turnos`} titulo="Turnos sin cubrir" filas={turnos} enlace={pendientes} />,
        faltas.length > 0 && (
          <ListaFilas key="faltas" id={`inicio-cargo-area-${d.equipoId}-faltas`} titulo="Faltaron en el último turno" filas={faltas} enlace={pendientes} />
        ),
      ]}
      listas={[
        d.sinProximoPaso.length > 0 && (
          <ListaProximoPaso
            key="proximo-paso"
            id={`inicio-cargo-area-${d.equipoId}-proximo-paso`}
            ancla={primera ? ID_PROXIMO_PASO_VOLUNTARIOS : undefined}
            voluntarios={d.sinProximoPaso}
          />
        ),
      ]}
      className={className}
    />
  )
}

function BloqueGrupoEstudiantes({ d, className }: { readonly d: Extract<DatosEstudiantes, { tipo: 'grupo-estudiantes' }>; readonly className?: string }): ReactElement {
  const g = d.grupo
  const nombre = g.nombre ?? 'Tu grupo'
  const horario = horarioSemanal(g.horario)
  return (
    <Bloque
      id={`inicio-cargo-estudiantes-${g.grupoId}`}
      titulo="Grupo de estudiantes que lidero"
      enlace={{ texto: 'Mis grupos', href: RUTA_ESTUDIANTES }}
      nombre={nombre}
      linea={horario && <p className="mt-0.5 text-sm text-muted-foreground">{horario}</p>}
      acciones={[{ texto: 'Pasar asistencia', href: rutaListaEstudiantes(g.grupoId) }]}
      metricas={[
        { id: 'miembros', etiqueta: 'Miembros', valor: g.miembros, tono: 'muted' },
        { id: 'visitantes', etiqueta: 'Visitantes', valor: g.visitantes, tono: 'info' },
        { id: 'por-confirmar', etiqueta: 'Por confirmar', valor: g.visitantesPorConfirmar, tono: g.visitantesPorConfirmar > 0 ? 'warning' : 'success', pista: '3 visitas o más' },
      ]}
      listas={[]}
      className={className}
    />
  )
}

const suma = <T,>(filas: readonly T[], valor: (f: T) => number): number => filas.reduce((total, f) => total + valor(f), 0)

function BloqueSubareaEstudiantes({ d, className }: { readonly d: Extract<DatosEstudiantes, { tipo: 'estudiantes-subarea' }>; readonly className?: string }): ReactElement {
  const { enVivo, voluntarios, totales } = d.subarea
  const nombres = [...new Set(totales.flatMap((t) => (t.subarea ? [t.subarea] : [])))]
  const nombre = nombres.length > 0 ? listaNombres(nombres) : 'Tu sub-área'
  const metricas: MetricaInicio[] =
    enVivo.length > 0
      ? [
          { id: 'presentes', etiqueta: 'Presentes', valor: suma(enVivo, (v) => v.presentes), tono: 'success', pista: 'En vivo hoy' },
          { id: 'ausentes', etiqueta: 'Ausentes', valor: suma(enVivo, (v) => v.ausentes), tono: 'danger', pista: 'En vivo hoy' },
          { id: 'visitantes', etiqueta: 'Visitantes', valor: suma(enVivo, (v) => v.visitantes), tono: 'info', pista: 'En vivo hoy' },
          { id: 'sin-marcar', etiqueta: 'Sin marcar', valor: suma(enVivo, (v) => v.sinMarcar), tono: 'warning', pista: 'En vivo hoy' },
        ]
      : [
          { id: 'grupos', etiqueta: 'Grupos', valor: suma(totales, (t) => t.grupos), tono: 'muted' },
          { id: 'miembros', etiqueta: 'Miembros', valor: suma(totales, (t) => t.miembros), tono: 'success' },
          { id: 'visitantes', etiqueta: 'Visitantes', valor: suma(totales, (t) => t.visitantes), tono: 'info' },
        ]
  const filasVoluntarios: FilaInicio[] = voluntarios.map((v) => ({
    clave: `${v.campusId ?? ''}-${v.turnoId}-${v.fecha ?? ''}`,
    titulo: [v.turno ?? 'Turno', v.hora && hora12(v.hora)].filter(Boolean).join(' · '),
    detalle: `${v.presentes} de ${v.esperados} presentes`,
    icono: Users,
    estado: v.presentes < v.esperados ? { etiqueta: `${plural(v.esperados - v.presentes, 'falta', 'faltan')}`, tono: 'warning' } : { etiqueta: 'Completos', tono: 'success' },
    href: RUTA_ESTUDIANTES_VOLUNTARIOS,
  }))
  const filasTotales: FilaInicio[] = totales.map((t) => ({
    clave: `${t.subareaId}-${t.campusId ?? ''}`,
    titulo: [t.subarea ?? 'Sub-área', t.campus].filter(Boolean).join(' · '),
    detalle: [plural(t.grupos, 'grupo', 'grupos'), plural(t.miembros, 'miembro', 'miembros'), plural(t.visitantes, 'visitante', 'visitantes')].join(' · '),
    icono: Users,
  }))
  const c = d.coordinacion
  const filasCoordinacion: FilaInicio[] = c
    ? [
        ...(c.gruposSinLider > 0
          ? [{ clave: 'sin-lider', titulo: plural(c.gruposSinLider, 'grupo sin líder', 'grupos sin líder'), detalle: 'Asigna un líder en Grupos', icono: AlertTriangle, tono: 'danger', href: RUTA_ESTUDIANTES_GRUPOS } as FilaInicio]
          : []),
        ...(c.promocionPendiente > 0
          ? [{ clave: 'promocion', titulo: 'Promoción pendiente', detalle: `${plural(c.promocionPendiente, 'campus', 'campus')} sin promover en 180 días`, icono: ClipboardList, tono: 'warning', href: RUTA_ESTUDIANTES_PROMOCION } as FilaInicio]
          : []),
      ]
    : []
  return (
    <Bloque
      id="inicio-cargo-estudiantes-subarea"
      titulo={`Estudiantes · ${nombre}`}
      nombre={nombre}
      linea={<Conteos partes={[[suma(totales, (t) => t.grupos), 'grupo', 'grupos'], [suma(totales, (t) => t.miembros), 'miembro', 'miembros']]} />}
      acciones={[...(enVivo.length > 0 ? [{ texto: 'En vivo', href: RUTA_ESTUDIANTES_VIVO }] : []), { texto: 'Reportes', href: RUTA_ESTUDIANTES_REPORTES }]}
      metricas={metricas}
      listas={[
        filasCoordinacion.length > 0 && <ListaFilas key="coordinacion" id="inicio-cargo-estudiantes-coordinacion" titulo="Coordinación" filas={filasCoordinacion} />,
        filasVoluntarios.length > 0 && <ListaFilas key="voluntarios" id="inicio-cargo-estudiantes-voluntarios" titulo="Voluntarios de hoy" filas={filasVoluntarios} />,
        filasTotales.length > 0 && <ListaFilas key="totales" id="inicio-cargo-estudiantes-totales" titulo="Totales por sub-área" filas={filasTotales} />,
      ]}
      className={className}
    />
  )
}

function BloqueGrupoTaller({ d, className }: { readonly d: DatosTaller; readonly className?: string }): ReactElement {
  const g = d.grupo
  const href = rutaGrupoTaller(g)
  const contexto = [g.taller, g.edicion].filter(Boolean).join(' · ')
  return (
    <Bloque
      id={`inicio-cargo-taller-${g.grupoId}`}
      titulo="Grupo de taller que lidero"
      enlace={{ texto: 'Mis grupos', href: RUTA_MIS_GRUPOS_TALLERES }}
      nombre={g.grupo ?? 'Tu grupo'}
      linea={
        <>
          {contexto && <p className="mt-0.5 text-sm text-muted-foreground">{contexto}</p>}
          <p className="mt-0.5 text-sm text-muted-foreground">
            {g.proximaClase && `Próxima clase: ${fechaCorta(g.proximaClase)} · `}
            <Numero>{g.participantes}</Numero> {g.participantes === 1 ? 'participante' : 'participantes'}
          </p>
        </>
      }
      acciones={href ? [{ texto: 'Ver grupo', href }] : []}
      metricas={[]}
      listas={[]}
      className={className}
    />
  )
}

/** «Semana del 2 nov»: the week the etapa and segmento numbers read. */
function etiquetaSemana(hoy: string): string {
  return `Semana del ${fechaCorta(semanaAnterior(hoy).desde).split(' ').slice(1).join(' ')}`
}

export function SeccionesACargo({
  datos,
  hoy,
  conSalud = false,
  className,
}: {
  readonly datos: readonly (DatosCargo | null)[]
  readonly hoy: string
  /** The director de etapa's «Salud de sus grupos» is on the home (odd/tasks/director-etapa.md S1). */
  readonly conSalud?: boolean
  readonly className?: string
}): ReactElement {
  const semana = etiquetaSemana(hoy)
  const primeraArea = datos.find((d) => d?.tipo === 'area-dream-team' && d.sinProximoPaso.length > 0)
  return (
    <>
      {datos.map((d) => {
        if (!d) return null
        switch (d.tipo) {
          case 'grupo-lider':
            return <BloqueGrupoLider key={`grupo-${d.grupoId}`} d={d} className={className} />
          case 'etapa':
            return <BloqueEtapa key={`etapa-${d.directorEtapaId}`} d={d} semana={semana} conSalud={conSalud} className={className} />
          case 'segmento':
            return <BloqueSegmento key={`segmento-${d.segmentoId}`} d={d} semana={semana} className={className} />
          case 'area-dream-team':
            return <BloqueArea key={`area-${d.equipoId}`} d={d} primera={d === primeraArea} className={className} />
          case 'grupo-estudiantes':
            return <BloqueGrupoEstudiantes key={`estudiantes-${d.grupo.grupoId}`} d={d} className={className} />
          case 'estudiantes-subarea':
            return <BloqueSubareaEstudiantes key="estudiantes-subarea" d={d} className={className} />
          case 'grupo-taller':
            return <BloqueGrupoTaller key={`taller-${d.grupo.grupoId}`} d={d} className={className} />
        }
      })}
    </>
  )
}
