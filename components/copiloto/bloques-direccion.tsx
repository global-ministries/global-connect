/**
 * The blocks of a director's copiloto (odd/tasks/copiloto.md T5, S4;
 * artboards 06-11): the metric cards of the dirección, Dream Team with its
 * áreas (fichas en orden and coverage), Próximo Paso (06, L9), Niños per
 * program (10), Talleres de Corto Plazo per taller (08) and asistencia per
 * segmento (09). Composed from the copiloto's and the home's parts, no new
 * styles; each block reads only its own data and shows its own empty or
 * error state; counts and labels only, never a person (S3).
 *
 * Server-safe: no hooks; the charts are the client graficos-copiloto.
 */
import type { ReactElement, ReactNode } from 'react'
import { CalendarDays, GraduationCap, HeartHandshake, UserCheck, Users } from 'lucide-react'

import { ListaFilas, type FilaInicio } from '@/components/inicio/lista-filas'
import { MetricasInicio, type MetricaInicio } from '@/components/inicio/metricas-inicio'
import { Numero } from '@/components/inicio/partes-inicio'
import { fechaCorta, hora12, RUTA_MI_EQUIPO, RUTA_NINOS_REPORTES, RUTA_PENDIENTES_DREAM_TEAM } from '@/components/inicio/textos-inicio'
import { PuntoEstado } from '@/components/ui/punto-estado'
import type { Bloque } from '@/lib/copiloto/cargar'
import type { DatosDireccion } from '@/lib/copiloto/cargar-direccion'
import { diaMes, tendencia, type PuntoDomingo, type ResumenDreamTeam, type ResumenTalleres } from '@/lib/copiloto/datos'
import {
  areasVisibles,
  coberturaDelAlcance,
  type AreaDreamTeam,
  type CoberturaNinos,
  type DomingoProgramas,
  type ResumenProximoPaso,
  type SegmentoGdv,
  type SegmentoUnoAUno,
  type TalleresPorTaller,
} from '@/lib/copiloto/datos-direccion'
import { pendiente } from '@/lib/copiloto/atencion-direccion'
import type { Direccion } from '@/lib/inicio/hechos'
import { rutaPendientes, rutaTaller } from '@/lib/platform/talleres/rutas'

import { ContenidoDreamTeam, hace4 } from './bloques-copiloto'
import { GraficoProgramas } from './graficos-copiloto'
import { BarraProporcion, ErrorBloque, ListaValores, NumeroGrande, TarjetaBloque, VacioBloque, miles } from './partes-copiloto'

export const NOMBRE_DIRECCION: Readonly<Record<Direccion, string>> = {
  experiencia: 'Dirección de Experiencia',
  conexion: 'Dirección de Conexión',
  'grupos-vida': 'Dirección de Grupos de Vida',
  ninos: 'Dirección de Niños',
  dps: 'DPS',
  estudiantes: 'Dirección de Estudiantes',
}

const TITULO_DREAM_TEAM: Readonly<Record<Direccion, string>> = {
  experiencia: 'Dream Team en tus áreas',
  conexion: 'Dream Team de Conexión',
  'grupos-vida': 'Dream Team',
  ninos: 'Voluntarios',
  dps: 'Dream Team de DPS',
  estudiantes: 'Voluntarios de Estudiantes',
}

// Line 1 has áreas below it (06, 08); an área has equipos (10).
const porArea = (d: Direccion) => d === 'experiencia' || d === 'conexion'

const ok = <T,>(b: Bloque<T> | null): T | null => (b?.estado === 'ok' ? b.datos : null)

function pistaDomingo(serie: PuntoDomingo[] | null): string | undefined {
  const ultimo = serie?.at(-1)
  if (!serie || !ultimo) return undefined
  const t = tendencia(ultimo.valor, hace4(serie)?.valor ?? null)
  const palabra = t && (t.direccion === 'estable' ? 'Estable' : `${t.direccion === 'sube' ? 'Sube' : 'Baja'} ${t.diferencia}`)
  return [`Domingo ${diaMes(ultimo.fecha)}`, palabra].filter(Boolean).join(' · ')
}

const metricaDomingo = (id: string, etiqueta: string, serie: PuntoDomingo[] | null): MetricaInicio => ({ id, etiqueta, valor: serie?.at(-1)?.valor ?? null, tono: 'info', pista: pistaDomingo(serie) })

/** Four numbers to get one's bearings (06, 08, 09, 10 `.mets`). */
export function MetricasDireccion({ datos }: { readonly datos: DatosDireccion }): ReactElement {
  const d = datos.direccion
  const dt = ok(datos.dreamTeam)
  const areas = ok(datos.areas)
  const cobertura = areas && coberturaDelAlcance(areas)
  const voluntarios = d === 'ninos' || d === 'estudiantes'
  const servidores: MetricaInicio = {
    id: 'servidores',
    etiqueta: voluntarios ? 'Voluntarios activos' : 'Servidores activos',
    valor: dt?.servidoresActivos ?? null,
    tono: 'success',
    pista: dt?.porcentajeEnOrden != null ? `${dt.porcentajeEnOrden}% con la ficha en orden` : undefined,
  }
  const ninosCob = ok(datos.coberturaNinos)
  const coberturaMetrica: MetricaInicio = datos.coberturaNinos
    ? {
        id: 'cobertura',
        etiqueta: 'Cobertura del domingo',
        valor: ninosCob?.porcentaje ?? null,
        sufijo: '%',
        total: 100,
        tono: 'success',
        pista: ninosCob ? (ninosCob.puestos > 0 ? `${ninosCob.puestosCubiertos} de ${ninosCob.puestos} puestos` : 'Sin mínimos ese domingo') : undefined,
      }
    : {
        id: 'cobertura',
        etiqueta: 'Cobertura del domingo',
        valor: cobertura?.porcentaje ?? null,
        sufijo: '%',
        total: 100,
        tono: 'success',
        // Without one row for the whole scope (several tops) no % is summed: the RPC's turnos sin cubrir instead (S6).
        pista: cobertura ? `${cobertura.cubiertos} de ${cobertura.puestos} puestos` : dt ? `${dt.turnosSinCubrir} turnos sin cubrir` : undefined,
      }
  const postulados: MetricaInicio = { id: 'postulados', etiqueta: 'Postulados por orientar', valor: dt && pendiente(dt, 'por_activar'), tono: 'warning' }

  let metricas: MetricaInicio[]
  if (d === 'grupos-vida') {
    const gdv = ok(datos.gruposVida)
    const ultima = gdv?.porSemana.at(-1)
    const u = ok(datos.unoAUno)
    metricas = [
      { id: 'grupos', etiqueta: 'Grupos activos', valor: gdv?.grupos ?? null, tono: 'muted' },
      { id: 'asistencia', etiqueta: 'Asistencia a grupos', valor: ultima?.porcentaje ?? null, sufijo: '%', total: 100, tono: 'success' },
      { id: 'presentes', etiqueta: 'Personas en grupos', valor: ultima?.presentes ?? null, tono: 'info', pista: 'Asistieron la última semana' },
      { id: 'uno-a-uno', etiqueta: '1 a 1 al día', valor: u?.alDia ?? null, total: u?.lideres, tono: 'success', pista: u ? `De ${u.lideres} líderes · solo conteos` : undefined },
    ]
  } else if (d === 'conexion') {
    const t = ok(datos.talleres)
    const porTaller = ok(datos.talleresPorTaller)
    const grupos = porTaller?.talleres.reduce((s, x) => s + x.grupos, 0)
    metricas = [
      { id: 'participantes', etiqueta: 'Participantes', valor: t?.inscritosActivos ?? null, tono: 'info', pista: grupos !== undefined ? `En ${grupos} grupos de Corto Plazo` : undefined },
      { id: 'asistencia', etiqueta: 'Asistencia', valor: porTaller?.asistencia ?? null, sufijo: '%', total: 100, tono: 'success', pista: 'Promedio en Corto Plazo' },
      servidores,
      { id: 'ediciones', etiqueta: 'Ediciones abiertas', valor: t?.edicionesAbiertas ?? null, tono: 'muted' },
    ]
  } else if (d === 'ninos') {
    const ultimo = ok(datos.programasNinos)?.at(-1)
    metricas = [
      metricaDomingo('ninos', 'Niños', ok(datos.ninos)),
      { id: 'primera-vez', etiqueta: 'Primera vez', valor: ultimo?.primeraVez ?? null, tono: 'info', pista: ultimo ? `Niños nuevos el ${diaMes(ultimo.fecha)}` : undefined },
      servidores,
      coberturaMetrica,
    ]
  } else if (d === 'experiencia') {
    metricas = [servidores, coberturaMetrica, metricaDomingo('ninos', 'Niños', ok(datos.ninos)), metricaDomingo('estudiantes', 'Estudiantes', ok(datos.estudiantes))]
  } else if (d === 'estudiantes') {
    metricas = [servidores, coberturaMetrica, metricaDomingo('estudiantes', 'Estudiantes', ok(datos.estudiantes)), postulados]
  } else {
    const pp = ok(datos.proximoPaso)
    metricas = [servidores, coberturaMetrica, postulados, { id: 'sin-marca', etiqueta: 'Sin la marca de Próximo Paso', valor: pp?.voluntariosSinMarca ?? null, tono: 'warning' }]
  }
  return <MetricasInicio etiqueta="Resumen de tu dirección" metricas={metricas} />
}

/** «—» for a figure that does not apply, with what it means for screen readers. */
const Falta = ({ texto }: { readonly texto: string }) => (
  <>
    <span aria-hidden="true">—</span>
    <span className="sr-only">{texto}</span>
  </>
)

type FilaTabla = { readonly clave: string; readonly nombre: string; readonly celdas: readonly ReactNode[]; readonly movil: FilaInicio }

/**
 * A read-only table of counts (the dense table look, 13px cells and mono numbers) from md; on the phone the same
 * rows as the home's inset list (tables become rows, docs/design-system/mobile.md).
 */
function TablaConteos({ id, titulo, etiqueta, columnas, filas }: { readonly id: string; readonly titulo: string; readonly etiqueta: string; readonly columnas: readonly string[]; readonly filas: readonly FilaTabla[] }): ReactElement {
  return (
    <div className="mt-4 min-w-0">
      <div className="md:hidden">
        <ListaFilas id={id} titulo={titulo} filas={filas.map((f) => f.movil)} />
      </div>
      <div className="hidden md:block">
        <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{titulo}</h3>
        <table className="mt-2 w-full table-fixed text-[13px]">
          <caption className="sr-only">{etiqueta}</caption>
          <thead>
            <tr className="border-b border-border/60 text-xs text-muted-foreground">
              {columnas.map((c, i) => (
                <th key={c} scope="col" className={i === 0 ? 'w-[34%] py-2 pr-3 text-left font-semibold' : 'py-2 pl-3 text-right font-semibold'}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {filas.map((f) => (
              <tr key={f.clave} className="h-9">
                <th scope="row" className="truncate py-2 pr-3 text-left font-medium text-foreground">
                  {f.nombre}
                </th>
                {f.celdas.map((celda, i) => (
                  <td key={i} className="py-2 pl-3 text-right font-mono tabular-nums text-foreground">
                    {celda}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const pc = (n: number | null, falta: string): ReactNode => (n === null ? <Falta texto={falta} /> : `${n}%`)

function TablaAreas({ bloque, direccion }: { readonly bloque: Bloque<AreaDreamTeam[]>; readonly direccion: Direccion }): ReactElement | null {
  if (bloque.estado === 'error') return <ErrorBloque que="las áreas" />
  const areas = areasVisibles(bloque.datos)
  if (areas.length === 0) return null
  const linea1 = porArea(direccion)
  return (
    <TablaConteos
      id="copiloto-por-area"
      titulo={linea1 ? 'Por área' : 'Por equipo'}
      etiqueta={linea1 ? 'Servidores por área' : 'Voluntarios por equipo'}
      columnas={[linea1 ? 'Área' : 'Equipo', linea1 ? 'Servidores' : 'Voluntarios', 'En orden', 'Cobertura', 'Sin cubrir', 'Sin cuenta']}
      filas={areas.map((a) => ({
        clave: a.equipoId,
        nombre: a.equipo,
        celdas: [miles(a.servidoresActivos), pc(a.porcentajeEnOrden, 'sin personas'), pc(a.porcentajeCobertura, 'sin turnos'), a.turnosSinCubrir === null ? <Falta texto="sin turnos" /> : a.turnosSinCubrir, a.sinCuenta],
        movil: {
          clave: a.equipoId,
          titulo: a.equipo,
          detalle: [`${miles(a.servidoresActivos)} ${linea1 ? 'servidores' : 'voluntarios'}`, a.porcentajeCobertura !== null && `cobertura ${a.porcentajeCobertura}%`, a.turnosSinCubrir ? `${a.turnosSinCubrir} sin cubrir` : null]
            .filter(Boolean)
            .join(' · '),
          icono: Users,
          porcentaje: a.porcentajeEnOrden,
          estado: a.porcentajeEnOrden !== null ? { etiqueta: 'Fichas en orden', tono: 'success' } : undefined,
        },
      }))}
    />
  )
}

/** Dream Team of the dirección (06, 08, 10): % en orden and pendientes por tipo, the Sunday coverage and the áreas. */
export function BloqueDreamTeamDireccion({
  direccion,
  dreamTeam,
  areas,
  coberturaNinos,
}: {
  readonly direccion: Direccion
  readonly dreamTeam: Bloque<ResumenDreamTeam>
  readonly areas: Bloque<AreaDreamTeam[]> | null
  readonly coberturaNinos: Bloque<CoberturaNinos> | null
}): ReactElement {
  const dt = ok(dreamTeam)
  const listaAreas = ok(areas)
  const cobertura = !coberturaNinos && listaAreas ? coberturaDelAlcance(listaAreas) : null
  return (
    <TarjetaBloque id="copiloto-dream-team" titulo={TITULO_DREAM_TEAM[direccion]} enlace={direccion === 'ninos' || direccion === 'estudiantes' ? { href: RUTA_MI_EQUIPO, texto: 'Mi equipo' } : { href: RUTA_PENDIENTES_DREAM_TEAM, texto: 'Pendientes' }}>
      {!dt ? (
        <ErrorBloque que="Dream Team" />
      ) : dt.servidoresActivos === 0 && dt.personas === 0 ? (
        <VacioBloque icono={HeartHandshake} titulo="Sin servidores activos" subtitulo="Cuando alguien empiece a servir en un área, lo verás aquí." />
      ) : (
        <ContenidoDreamTeam dt={dt} />
      )}
      {coberturaNinos ? (
        <CoberturaNinosDetalle bloque={coberturaNinos} />
      ) : (
        cobertura && (
          <p className="mt-3 text-sm text-muted-foreground">
            Cobertura del domingo: <Numero>{cobertura.porcentaje}%</Numero> · <Numero>{miles(cobertura.cubiertos)}</Numero> de <Numero>{miles(cobertura.puestos)}</Numero> puestos
          </p>
        )
      )}
      {areas && <TablaAreas bloque={areas} direccion={direccion} />}
    </TarjetaBloque>
  )
}

/**
 * Niños' own coverage of the next Sunday (10, 11; L20): the RPC's totals, one row per área and turno (the puestos)
 * and, folded under each, its salones as detail (S6: never added to any total).
 */
function CoberturaNinosDetalle({ bloque }: { readonly bloque: Bloque<CoberturaNinos> }): ReactElement {
  if (bloque.estado === 'error') return <ErrorBloque que="la cobertura de Niños" />
  const c = bloque.datos
  if (c.puestos === 0) return <p className="mt-3 text-sm text-muted-foreground">Cobertura del domingo {diaMes(c.fecha)}: sin mínimos de voluntarios para ese domingo</p>
  return (
    <div className="mt-3 min-w-0">
      <p className="text-sm text-muted-foreground">
        Cobertura del domingo {diaMes(c.fecha)}: {c.porcentaje !== null && <Numero>{c.porcentaje}%</Numero>}
        {' · '}
        <Numero>{miles(c.puestosCubiertos)}</Numero> de <Numero>{miles(c.puestos)}</Numero> puestos · <Numero>{c.turnosSinCubrir}</Numero> {c.turnosSinCubrir === 1 ? 'turno' : 'turnos'} sin cubrir
      </p>
      <h3 className="mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Por área y turno</h3>
      <ul className="mt-1 divide-y divide-border/60">
        {c.areas.map((a) => (
          <li key={`${a.areaId}-${a.turnoId}`} className="py-2">
            <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                {a.area}
                <span className="font-normal text-muted-foreground"> · {[a.turno, a.hora && hora12(a.hora)].filter(Boolean).join(' ')}</span>
              </span>
              <span className="text-sm text-muted-foreground">
                <Numero>{Math.min(a.esperados, a.minimo)}</Numero> de <Numero>{a.minimo}</Numero>
              </span>
              {a.faltan > 0 ? <PuntoEstado tono="warning" etiqueta={`Faltan ${a.faltan}`} /> : <PuntoEstado tono="success" etiqueta="Cubierto" />}
            </div>
            {a.salones.length > 0 && (
              <details className="group">
                <summary className="focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-lg px-1 text-sm font-medium text-brand-text">
                  Ver salones ({a.salones.length})
                </summary>
                <ul className="grid gap-1 pb-1 pl-1">
                  {a.salones.map((s) => (
                    <li key={s.salonId} className="flex items-center gap-3 text-[13px] text-muted-foreground">
                      <span className="min-w-0 flex-1 truncate">{s.salon}</span>
                      <span>
                        <Numero>{s.esperados}</Numero> de <Numero>{s.minimo}</Numero>
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Próximo Paso (06, 07; L9): the next edición's inscritos, who finished it and the volunteers without the mark. */
export function BloqueProximoPaso({ bloque }: { readonly bloque: Bloque<ResumenProximoPaso> }): ReactElement {
  const pp = ok(bloque)
  const proxima = pp?.ediciones?.[0]
  const vacio = pp && (pp.ediciones?.length ?? 0) === 0 && !pp.terminados30Dias && pp.voluntariosSinMarca === 0
  return (
    <TarjetaBloque id="copiloto-proximo-paso" titulo="Próximo Paso" enlace={{ href: rutaTaller('proximo-paso'), texto: 'Ver taller' }}>
      {!pp ? (
        <ErrorBloque que="Próximo Paso" />
      ) : vacio ? (
        <VacioBloque icono={UserCheck} titulo="Sin actividad de Próximo Paso" subtitulo="Cuando haya una edición abierta o voluntarios por marcar, lo verás aquí." />
      ) : (
        <>
          {proxima ? (
            <NumeroGrande valor={miles(proxima.inscritos)}>inscritos para el {fechaCorta(proxima.fechaInicio).toLowerCase()}</NumeroGrande>
          ) : (
            pp.ediciones && <p className="text-sm text-muted-foreground">Sin ediciones abiertas</p>
          )}
          <ListaValores
            filas={[
              ...(pp.terminados30Dias !== null ? [{ clave: 'terminados', etiqueta: 'Lo terminaron en los últimos 30 días', valor: pp.terminados30Dias }] : []),
              { clave: 'sin-marca', etiqueta: 'Voluntarios sin la marca de Próximo Paso', explicacion: 'Sin ella no pasan a activos', valor: pp.voluntariosSinMarca },
            ]}
          />
        </>
      )}
    </TarjetaBloque>
  )
}

const PROGRAMAS = [
  { clave: 'waumba', nombre: 'Waumba Land', color: 'bg-chart-1' },
  { clave: 'upstreet', nombre: 'UpStreet', color: 'bg-chart-2' },
] as const

/** Niños per Sunday by program (10, 11): counts only, never a child. */
export function BloqueProgramasNinos({ bloque }: { readonly bloque: Bloque<DomingoProgramas[]> }): ReactElement {
  const serie = ok(bloque)
  const ultimo = serie?.at(-1)
  return (
    <TarjetaBloque id="copiloto-programas-ninos" titulo="Niños por domingo" enlace={{ href: RUTA_NINOS_REPORTES, texto: 'Reportes' }}>
      {!serie ? (
        <ErrorBloque que="Niños por programa" />
      ) : !ultimo || serie.every((d) => d.waumba + d.upstreet === 0) ? (
        <VacioBloque icono={CalendarDays} titulo="Sin check-ins registrados" subtitulo="En los últimos domingos no hay check-ins en tus salones." />
      ) : (
        <>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {PROGRAMAS.map((p) => (
              <li key={p.clave} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={`size-2.5 rounded-sm ${p.color}`} />
                <span>{p.nombre}</span>
                <Numero>{miles(ultimo[p.clave])}</Numero>
              </li>
            ))}
          </ul>
          <GraficoProgramas titulo="Niños por domingo y programa" domingos={serie.map((d) => ({ etiqueta: diaMes(d.fecha), waumba: d.waumba, upstreet: d.upstreet }))} className="mt-2" />
          <p className="mt-2 text-sm text-muted-foreground">
            <Numero>{ultimo.primeraVez}</Numero> por primera vez el domingo {diaMes(ultimo.fecha)} · solo conteos
          </p>
        </>
      )}
    </TarjetaBloque>
  )
}

/** Talleres de Corto Plazo (08): the totals and one row per taller. */
export function BloqueTalleresCortoPlazo({ talleres, porTaller }: { readonly talleres: Bloque<ResumenTalleres>; readonly porTaller: Bloque<TalleresPorTaller> }): ReactElement {
  const t = ok(talleres)
  const p = ok(porTaller)
  const grupos = p?.talleres.reduce((s, x) => s + x.grupos, 0)
  return (
    <TarjetaBloque id="copiloto-talleres" titulo="Talleres de Corto Plazo" enlace={{ href: rutaPendientes(), texto: 'Pendientes' }}>
      {t ? (
        <p className="text-sm text-muted-foreground">
          <Numero>{miles(t.inscritosActivos)}</Numero> participantes
          {grupos !== undefined && (
            <>
              {' '}
              en <Numero>{grupos}</Numero> grupos activos
            </>
          )}
          {p?.asistencia != null && (
            <>
              {' · '}asistencia promedio <Numero>{p.asistencia}%</Numero>
            </>
          )}
          {' · '}
          <Numero>{t.edicionesAbiertas}</Numero> ediciones abiertas
        </p>
      ) : (
        <PuntoEstado tono="warning" etiqueta="No pudimos leer los totales de Talleres" />
      )}
      {!p ? (
        <ErrorBloque que="los talleres" />
      ) : p.talleres.length === 0 ? (
        <VacioBloque icono={GraduationCap} titulo="Sin grupos activos de Corto Plazo" subtitulo="Cuando un taller tenga grupos en curso, lo verás aquí." />
      ) : (
        <TablaConteos
          id="copiloto-por-taller"
          titulo="Por taller"
          etiqueta="Talleres de Corto Plazo por taller"
          columnas={['Taller', 'Grupos', 'Participantes', 'Asistencia']}
          filas={p.talleres.map((x) => ({
            clave: x.tallerId,
            nombre: x.taller,
            celdas: [x.grupos, miles(x.participantes), pc(x.asistencia, 'sin asistencias')],
            movil: { clave: x.tallerId, titulo: x.taller, detalle: `${x.grupos} grupos · ${miles(x.participantes)} participantes`, icono: GraduationCap, porcentaje: x.asistencia, estado: x.asistencia !== null ? { etiqueta: 'Asistencia', tono: 'success' } : undefined },
          }))}
        />
      )}
    </TarjetaBloque>
  )
}

/** Asistencia por segmento (09): the last 4 complete weeks. */
export function BloqueSegmentos({ bloque }: { readonly bloque: Bloque<SegmentoGdv[]> }): ReactElement {
  const segmentos = ok(bloque)
  return (
    <TarjetaBloque id="copiloto-segmentos" titulo="Asistencia por segmento">
      {!segmentos ? (
        <ErrorBloque que="los segmentos" />
      ) : segmentos.length === 0 ? (
        <VacioBloque icono={Users} titulo="Sin grupos activos en los segmentos" subtitulo="Cuando haya grupos en una temporada en curso, verás su asistencia aquí." />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Últimas 4 semanas</p>
          <ul className="mt-3 grid gap-2.5">
            {segmentos.map((s) => (
              <li key={s.segmentoId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                <span className="min-w-0 truncate text-sm text-foreground">
                  <span>{s.segmento}</span>
                  <span className="text-muted-foreground">
                    {' · '}
                    <Numero>{s.grupos}</Numero> grupos
                  </span>
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums">{s.porcentaje === null ? <Falta texto="sin asistencias" /> : `${s.porcentaje}%`}</span>
                {s.porcentaje !== null && <BarraProporcion porcentaje={s.porcentaje} tono="success" className="col-span-2" />}
              </li>
            ))}
          </ul>
        </>
      )}
    </TarjetaBloque>
  )
}

/** «Líderes atrasados con sus 1 a 1» per segmento (09), counts only; the segmentos with none are left out. */
export function AtrasadosPorSegmento({ bloque }: { readonly bloque: Bloque<SegmentoUnoAUno[]> | null }): ReactElement | null {
  const segmentos = ok(bloque)?.filter((s) => s.atrasados > 0) ?? []
  return <ListaValores filas={segmentos.map((s) => ({ clave: s.segmentoId, etiqueta: `Atrasados en ${s.segmento}`, valor: s.atrasados }))} />
}
