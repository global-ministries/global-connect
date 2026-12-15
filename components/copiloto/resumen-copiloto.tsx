/**
 * The copiloto's summary pieces (odd/tasks/copiloto.md T4; artboards 01, 02,
 * 04): «Te toca responder», «Requiere atención hoy», «En vivo», the desktop
 * metric cards and the phone rows (artboard 01: Personas, Ministerios,
 * Liderazgo y soporte as the home's inset rows, each to its page). Composed
 * from the home's parts (EncabezadoSeccion, Cuenta, IconoTile, ListaFilas,
 * MetricasInicio); counts only (S3).
 *
 * Server-safe: no hooks, no handlers.
 */
import type { ReactElement, ReactNode } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Filter,
  GraduationCap,
  HandHeart,
  HeartHandshake,
  House,
  LifeBuoy,
  MessagesSquare,
  Smile,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
  Users,
  type LucideIcon,
} from 'lucide-react'

import { ListaFilas, type FilaInicio } from '@/components/inicio/lista-filas'
import { MetricasInicio, type MetricaInicio } from '@/components/inicio/metricas-inicio'
import { CLASE_LINEA_FILA, CLASE_LISTA_INSET, Cuenta, EncabezadoSeccion, EnlaceSeccion, IconoTile } from '@/components/inicio/partes-inicio'
import { hora12, RUTA_ESTUDIANTES_REPORTES, RUTA_ESTUDIANTES_VIVO, RUTA_INTERESADOS_GRUPO_VIDA, RUTA_NINOS_EN_VIVO, RUTA_NINOS_REPORTES, RUTA_PENDIENTES_DREAM_TEAM, RUTA_REPORTE_SEMANAL, RUTA_SUPERVISION_UNO_A_UNO, RUTA_TICKETS_ABIERTOS } from '@/components/inicio/textos-inicio'
import { PuntoEstado } from '@/components/ui/punto-estado'
import type { Atencion, EnVivo, IdAtencion } from '@/lib/copiloto/atencion'
import type { DatosCopiloto } from '@/lib/copiloto/cargar'
import { diaMes, tendencia, type PersonasIglesia, type SaludGruposVida, type Tendencia } from '@/lib/copiloto/datos'
import { rutaPendientes } from '@/lib/platform/talleres/rutas'
import { cn } from '@/lib/utils'

import { hace4 } from './bloques-copiloto'
import { esSemanaReceso, METRICAS_EN_COLUMNA, miles, personasEnEsosGrupos, semanaSinReporte } from './partes-copiloto'

const ICONO_ATENCION: Record<IdAtencion, LucideIcon> = {
  'turnos-sin-cubrir': CalendarClock,
  'grupos-sin-reporte': ClipboardList,
  'grupos-en-riesgo': AlertTriangle,
  'inscripciones-taller': GraduationCap,
  'solicitudes-grupo': UserPlus,
  'lideres-atrasados': MessagesSquare,
  'casas-por-revisar': House,
  'interes-servir': HandHeart,
  'retiros-taller': UserMinus,
  'reportes-taller-por-revisar': ClipboardCheck,
  tickets: LifeBuoy,
  'servidores-sin-turno': CalendarClock,
  postulados: UserPlus,
  'marcar-proximo-paso': UserCheck,
  'servidores-sin-cuenta': UserX,
  'cambios-de-area': ArrowLeftRight,
  'aprobados-sin-grupo-taller': Users,
  'grupos-sin-casa': House,
}

const temas = (n: number) => `${n} ${n === 1 ? 'tema' : 'temas'}`

/** «Te toca responder» (L12): the service to confirm, first of the right column, right after the greeting on phone. */
export function SeccionTeToca({ cantidad, children }: { readonly cantidad: number; readonly children: ReactNode }): ReactElement {
  const id = 'copiloto-te-toca'
  return (
    <section aria-labelledby={id}>
      <EncabezadoSeccion id={id} titulo="Te toca responder">
        <Cuenta valor={cantidad} etiqueta={`, ${cantidad} ${cantidad === 1 ? 'servicio' : 'servicios'} por confirmar`} />
      </EncabezadoSeccion>
      {children}
    </section>
  )
}

/** «Requiere atención hoy»: one row per queue, most urgent first; «Todo al día» only when every source was read. */
export function SeccionAtencion({ atencion }: { readonly atencion: Atencion }): ReactElement {
  const id = 'copiloto-atencion'
  const { items, sinLeer } = atencion
  return (
    <section aria-labelledby={id}>
      <EncabezadoSeccion id={id} titulo="Requiere atención hoy">
        {items.length > 0 && <Cuenta valor={items.length} etiqueta={`, ${temas(items.length)}`} />}
      </EncabezadoSeccion>
      {items.length > 0 ? (
        <ul aria-labelledby={id} className={CLASE_LISTA_INSET}>
          {items.map((item) => (
            <li key={item.id} className={CLASE_LINEA_FILA}>
              <Link
                href={item.href}
                className="focus-ring flex min-h-16 min-w-0 items-center gap-3 px-3.5 py-2.5 touch-manipulation transition-colors active:bg-accent md:hover:bg-accent/60"
              >
                <IconoTile icono={ICONO_ATENCION[item.id]} tono={item.tono} />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-foreground">{item.titulo}</span>
                  <span className="mt-0.5 line-clamp-2 block text-[13px] text-muted-foreground">{item.detalle}</span>
                </span>
                <Cuenta valor={item.cantidad} etiqueta={`, ${item.cantidad}`} />
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : sinLeer.length === 0 ? (
        <div className={cn(CLASE_LISTA_INSET, 'px-3.5 py-4')}>
          <p className="text-base font-semibold text-foreground">Todo al día</p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">No hay nada pendiente hoy en este alcance.</p>
        </div>
      ) : null}
      {sinLeer.length > 0 && <PuntoEstado tono="warning" etiqueta={`No pudimos leer: ${sinLeer.join(', ')}`} className="mt-2 px-1" />}
    </section>
  )
}

/**
 * «En vivo» (Sunday, while a turno has someone inside): the counts of the home's Niños and Estudiantes summaries;
 * `de` keeps one ministry for a dirección (Niños 10/11, Estudiantes).
 */
export function SeccionEnVivo({ vivo, de = 'ambos' }: { readonly vivo: EnVivo; readonly de?: 'ambos' | 'ninos' | 'estudiantes' }): ReactElement {
  const id = 'copiloto-en-vivo'
  const ninos: MetricaInicio[] = [
    { id: 'adentro', etiqueta: 'Niños adentro', valor: vivo.ninosAdentro, tono: 'success' },
    { id: 'llegando', etiqueta: 'Llegando con pre-check', valor: vivo.llegando, tono: 'info' },
    { id: 'faltantes', etiqueta: 'Voluntarios faltantes', valor: vivo.voluntariosFaltantes, tono: vivo.voluntariosFaltantes > 0 ? 'warning' : 'success' },
  ]
  const estudiantes: MetricaInicio[] = [{ id: 'estudiantes', etiqueta: 'Estudiantes presentes', valor: vivo.estudiantesPresentes, tono: 'success' }]
  return (
    <section aria-labelledby={id}>
      <EncabezadoSeccion id={id} titulo={vivo.hora ? `En vivo · servicio de ${hora12(vivo.hora)}` : 'En vivo'}>
        {de === 'estudiantes' ? <EnlaceSeccion href={RUTA_ESTUDIANTES_VIVO}>Abrir Estudiantes en vivo</EnlaceSeccion> : <EnlaceSeccion href={RUTA_NINOS_EN_VIVO}>Abrir Niños en vivo</EnlaceSeccion>}
      </EncabezadoSeccion>
      <MetricasInicio etiqueta="En vivo" className={METRICAS_EN_COLUMNA} metricas={de === 'ninos' ? ninos : de === 'estudiantes' ? estudiantes : [...ninos, ...estudiantes]} />
    </section>
  )
}

const palabraTendencia = (t: Tendencia | null, frente: string): string | null =>
  t && (t.direccion === 'estable' ? `Estable ${frente}` : `${t.direccion === 'sube' ? 'Sube' : 'Baja'} ${t.diferencia} ${frente}`)

const ok = <T,>(b: { estado: 'ok'; datos: T } | { estado: 'error' } | null): T | null => (b?.estado === 'ok' ? b.datos : null)

/**
 * The Grupos de Vida metrics of the last complete week (S7, S8): grupos activos, the asistencia of every active group
 * (none when no group reported: it says so) and the people present in the groups that reported.
 */
export function metricasGruposVida(gdv: SaludGruposVida | null): { readonly grupos: MetricaInicio; readonly asistencia: MetricaInicio; readonly presentes: MetricaInicio } {
  const ultima = gdv?.porSemana.at(-1)
  const reporto = ultima !== undefined && ultima.gruposConReporte > 0
  const tGdv = palabraTendencia(tendencia(ultima?.porcentaje ?? null, gdv ? (hace4(gdv.porSemana)?.porcentaje ?? null) : null), 'frente a hace 4 semanas')
  const ninguno = ultima && !reporto ? semanaSinReporte(ultima) : undefined
  return {
    grupos: { id: 'grupos', etiqueta: 'Grupos activos', valor: gdv?.grupos ?? null, tono: 'muted' },
    asistencia: { id: 'asistencia', etiqueta: 'Asistencia de grupos activos', valor: reporto ? ultima.porcentaje : null, sufijo: '%', total: 100, tono: 'success', pista: ninguno ?? tGdv ?? undefined },
    presentes: {
      id: 'presentes',
      etiqueta: 'Personas en grupos',
      valor: ultima?.presentes ?? null,
      tono: 'info',
      pista: ninguno ?? (ultima ? `En los ${miles(ultima.gruposConReporte)} que reportaron · semana del ${diaMes(ultima.semana)}` : undefined),
    },
  }
}

/** Desktop: four numbers to get one's bearings (artboard 02 `.mets`, 04 for the director general). */
export function MetricasCopiloto({ datos, personas }: { readonly datos: DatosCopiloto; readonly personas: PersonasIglesia | null }): ReactElement {
  const gdv = metricasGruposVida(ok(datos.gruposVida))
  const asistencia = gdv.asistencia
  const unoAUno = ok(datos.unoAUno)

  if (datos.alcance === 'director-general') {
    return (
      <MetricasInicio
        etiqueta="Resumen de tu alcance"
        className={METRICAS_EN_COLUMNA}
        metricas={[
          gdv.grupos,
          asistencia,
          gdv.presentes,
          { id: 'uno-a-uno', etiqueta: '1 a 1 al día', valor: unoAUno?.alDia ?? null, total: unoAUno?.lideres, tono: 'success', pista: unoAUno ? `De ${unoAUno.lideres} líderes · solo conteos` : undefined },
        ]}
      />
    )
  }
  const dt = ok(datos.dreamTeam)
  const ninos = ok(datos.ninos)
  const tNinos = ninos && palabraTendencia(tendencia(ninos.at(-1)?.valor ?? null, hace4(ninos)?.valor ?? null), `frente al ${diaMes(hace4(ninos)?.fecha ?? '')}`)
  return (
    <MetricasInicio
      etiqueta="Resumen de la iglesia"
      className={METRICAS_EN_COLUMNA}
      metricas={[
        { id: 'personas', etiqueta: 'Personas', valor: personas?.personas ?? null, tono: 'muted', pista: personas?.nuevos != null ? `+${personas.nuevos} nuevas en 30 días` : undefined },
        asistencia,
        { id: 'servidores', etiqueta: 'Servidores activos', valor: dt?.servidoresActivos ?? null, tono: 'success', pista: dt?.porcentajeEnOrden != null ? `${dt.porcentajeEnOrden}% en orden` : undefined },
        {
          id: 'ninos',
          etiqueta: 'Niños',
          valor: ninos?.at(-1)?.valor ?? null,
          tono: 'info',
          pista: ninos?.at(-1) ? [`Domingo ${diaMes(ninos.at(-1)?.fecha ?? '')}`, tNinos].filter(Boolean).join(' · ') : undefined,
        },
      ]}
    />
  )
}

const SIN_LEER = 'No pudimos leerlo'

/** Phone (artboard 01): Personas and Ministerios as inset rows, each to its page. */
export function FilasMovil({ datos, personas }: { readonly datos: DatosCopiloto; readonly personas: PersonasIglesia | null }): ReactElement {
  const iglesia = datos.alcance === 'iglesia'
  const gdv = ok(datos.gruposVida)
  const ultima = gdv?.porSemana.at(-1)
  const reporto = ultima !== undefined && ultima.gruposConReporte > 0
  const interesados = ok(datos.interesados)
  const dt = ok(datos.dreamTeam)
  const ninos = ok(datos.ninos)
  const estudiantes = ok(datos.estudiantes)
  const talleres = ok(datos.talleres)

  const filasPersonas: FilaInicio[] = [
    ...(iglesia && personas?.personas != null
      ? [{ clave: 'personas', titulo: `${miles(personas.personas)} personas`, detalle: personas.nuevos != null ? `+${personas.nuevos} nuevas en 30 días` : undefined, icono: Users, href: '/users' }]
      : []),
    {
      clave: 'interesados',
      titulo: interesados ? `${interesados.interesados} interesados en un grupo` : 'Interesados en un grupo',
      detalle: interesados ? `En 12 semanas · ${interesados.cortoPlazo} en Corto Plazo · ${interesados.grupoVida} ya en un grupo` : SIN_LEER,
      icono: Filter,
      href: RUTA_INTERESADOS_GRUPO_VIDA,
    },
  ]
  const domingo = (serie: { fecha: string; valor: number }[] | null, nombre: string, href: string, icono: LucideIcon): FilaInicio => ({
    clave: nombre,
    titulo: serie?.at(-1) ? `${nombre} · ${serie.at(-1)?.valor}` : nombre,
    detalle: serie?.at(-1)
      ? [`El domingo ${diaMes(serie.at(-1)?.fecha ?? '')}`, palabraTendencia(tendencia(serie.at(-1)?.valor ?? null, hace4(serie)?.valor ?? null), `frente al ${diaMes(hace4(serie)?.fecha ?? '')}`)]
          .filter(Boolean)
          .join(' · ')
      : SIN_LEER,
    icono,
    href,
  })
  const filasMinisterios: FilaInicio[] = [
    {
      clave: 'gdv',
      // S7: how many groups reported leads; the % only when someone did.
      titulo: gdv && ultima ? (reporto
            ? `Grupos de Vida · ${miles(ultima.gruposConReporte)} de ${miles(ultima.gruposActivos)} reportaron`
            : `Grupos de Vida · ${esSemanaReceso(ultima) ? 'receso' : ultima.gruposActivos === 0 ? 'sin grupos activos' : 'ningún grupo reportó'}`) : 'Grupos de Vida',
      detalle: gdv ? (ultima ? [`Semana del ${diaMes(ultima.semana)}`, reporto && personasEnEsosGrupos(ultima.presentes)].filter(Boolean).join(' · ') : `${miles(gdv.grupos)} grupos`) : SIN_LEER,
      icono: Users,
      porcentaje: reporto ? (ultima.porcentaje ?? undefined) : undefined,
      estado: reporto && ultima.porcentaje != null ? { etiqueta: 'Asistencia de grupos activos', tono: 'success' } : undefined,
      href: RUTA_REPORTE_SEMANAL,
    },
    ...(iglesia
      ? [
          {
            clave: 'dt',
            titulo: dt?.porcentajeEnOrden != null ? `Dream Team · ${dt.porcentajeEnOrden}% en orden` : 'Dream Team',
            detalle: dt ? `${dt.servidoresActivos} servidores activos · ${dt.turnosSinCubrir} turnos sin cubrir` : SIN_LEER,
            icono: HeartHandshake,
            href: RUTA_PENDIENTES_DREAM_TEAM,
          },
          domingo(ninos, 'Niños', RUTA_NINOS_REPORTES, Smile),
          domingo(estudiantes, 'Estudiantes', RUTA_ESTUDIANTES_REPORTES, GraduationCap),
          {
            clave: 'talleres',
            titulo: talleres ? `Talleres · ${talleres.inscritosActivos} participantes` : 'Talleres',
            detalle: talleres ? `${talleres.edicionesAbiertas} ediciones abiertas · ${talleres.aprobadosSinGrupo} aprobados sin grupo` : SIN_LEER,
            icono: GraduationCap,
            href: rutaPendientes(),
          },
        ]
      : []),
  ]
  return (
    <div className="grid gap-[22px] md:hidden">
      <ListaFilas id="copiloto-movil-personas" titulo="Personas" filas={filasPersonas} />
      <ListaFilas id="copiloto-movil-ministerios" titulo={iglesia ? 'Ministerios' : 'Grupos de Vida'} filas={filasMinisterios} />
    </div>
  )
}

/** Phone: Liderazgo y soporte as inset rows (1 a 1 counts only, S3). */
export function FilasLiderazgoMovil({ datos }: { readonly datos: DatosCopiloto }): ReactElement {
  const unoAUno = ok(datos.unoAUno)
  const soporte = datos.alcance === 'iglesia' ? ok(datos.soporte) : null
  const filas: FilaInicio[] = [
    {
      clave: 'uno-a-uno',
      titulo: unoAUno ? `1 a 1 · ${unoAUno.alDia} de ${unoAUno.lideres} al día` : '1 a 1 con líderes',
      detalle: unoAUno ? `${unoAUno.atrasados} líderes atrasados con sus 1 a 1 · solo conteos` : SIN_LEER,
      icono: MessagesSquare,
      href: RUTA_SUPERVISION_UNO_A_UNO,
    },
    ...(datos.alcance === 'iglesia'
      ? [{ clave: 'soporte', titulo: soporte ? `Soporte · ${soporte.abiertos} abiertos` : 'Soporte', detalle: soporte ? 'Cola de soporte' : SIN_LEER, icono: LifeBuoy, href: RUTA_TICKETS_ABIERTOS }]
      : []),
  ]
  return (
    <div className="md:hidden">
      <ListaFilas id="copiloto-movil-liderazgo" titulo={datos.alcance === 'iglesia' ? 'Liderazgo y soporte' : 'Liderazgo'} filas={filas} />
    </div>
  )
}
