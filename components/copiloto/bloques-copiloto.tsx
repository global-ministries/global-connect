/**
 * The copiloto's blocks, one per ministry (odd/tasks/copiloto.md T4, S1-S3;
 * artboards 02 and 04, desktop cards): Grupos de Vida (8-week trend and
 * health), Dream Team (% en orden, pendientes por tipo, turnos sin cubrir),
 * Niños y Estudiantes per Sunday, Interesados, Talleres and Liderazgo y
 * soporte. Each block reads only its own data and shows its own empty or
 * error state; counts only, never a name (S3).
 *
 * Server-safe: no hooks; the charts are the client graficos-copiloto.
 */
import type { ReactElement, ReactNode } from 'react'
import { CalendarDays, GraduationCap, HeartHandshake, MessagesSquare, Users } from 'lucide-react'

import { EnlaceSeccion, Numero } from '@/components/inicio/partes-inicio'
import { RUTA_INTERESADOS_GRUPO_VIDA, RUTA_PENDIENTES_DREAM_TEAM, RUTA_REPORTE_SEMANAL, RUTA_SUPERVISION_UNO_A_UNO, RUTA_TABLERO_GRUPOS, PENDIENTES } from '@/components/inicio/textos-inicio'
import { PuntoEstado } from '@/components/ui/punto-estado'
import { LIDERES_ATRASADOS } from '@/lib/copiloto/atencion'
import type { Bloque } from '@/lib/copiloto/cargar'
import {
  diaMes,
  tendencia,
  type AlcanceCopiloto,
  type EmbudoInteresados,
  type PuntoDomingo,
  type ResumenDreamTeam,
  type ResumenSoporte,
  type ResumenTalleres,
  type ResumenUnoAUno,
  type SaludGruposVida,
} from '@/lib/copiloto/datos'
import { rutaPendientes } from '@/lib/platform/talleres/rutas'

import { GraficoAsistencia, GraficoDomingos } from './graficos-copiloto'
import {
  ASISTENCIA_GRUPOS,
  BarraProporcion,
  BarrasConteo,
  BarrasReportes,
  ErrorBloque,
  IndicadorTendencia,
  ListaValores,
  NumeroGrande,
  ReunidosEnReceso,
  SaludApilada,
  TarjetaBloque,
  VacioBloque,
  miles,
  puntosAsistencia,
  semanaSinReporte,
} from './partes-copiloto'

/** The value of four weeks (or Sundays) before the last one, for the trend. */
export const hace4 = <T,>(serie: readonly T[]): T | undefined => serie.at(-5)

const porcentaje = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 100) : 0)

export function BloqueGruposVida({ bloque, alcance, gruposSinCasa }: { readonly bloque: Bloque<SaludGruposVida>; readonly alcance: AlcanceCopiloto; readonly gruposSinCasa: number }): ReactElement {
  const iglesia = alcance === 'iglesia'
  const titulo = iglesia ? 'Grupos de Vida' : 'Grupos de Vida de tu alcance'
  return (
    <TarjetaBloque id="copiloto-gdv" titulo={titulo} enlace={{ href: RUTA_REPORTE_SEMANAL, texto: 'Reportes' }}>
      {bloque.estado === 'error' ? (
        <ErrorBloque que="Grupos de Vida" />
      ) : bloque.datos.grupos === 0 ? (
        <VacioBloque icono={Users} titulo="Sin grupos activos" subtitulo="Cuando haya grupos en una temporada en curso, verás su asistencia aquí." />
      ) : (
        <ContenidoGruposVida salud={bloque.datos} iglesia={iglesia} gruposSinCasa={gruposSinCasa} />
      )}
    </TarjetaBloque>
  )
}

function ContenidoGruposVida({ salud, iglesia, gruposSinCasa }: { readonly salud: SaludGruposVida; readonly iglesia: boolean; readonly gruposSinCasa: number }): ReactElement {
  const ultima = salud.porSemana.at(-1)
  // S7: the week nobody reported says so instead of a %.
  const reporto = ultima !== undefined && ultima.gruposConReporte > 0
  const conPorcentaje = salud.porSemana.some((s) => s.porcentaje !== null)
  return (
    <>
      {ultima &&
        (reporto ? (
          <>
            <NumeroGrande valor={miles(ultima.gruposConReporte)}>
              {' '}de <Numero>{miles(ultima.gruposActivos)}</Numero> grupos reportaron · semana del {diaMes(ultima.semana)}
            </NumeroGrande>
            <p className="mt-1.5 text-sm text-muted-foreground">
              <Numero>{miles(ultima.presentes)}</Numero> personas en esos grupos
            </p>
          </>
        ) : (
          <p className="mt-2 text-base font-semibold text-foreground">{semanaSinReporte(ultima)}</p>
        ))}
      <p className="mt-3 text-sm text-muted-foreground">
        {ASISTENCIA_GRUPOS.titulo}
        {reporto && ultima.porcentaje !== null && (
          <>
            {' · '}
            <Numero>{ultima.porcentaje}%</Numero>{' '}
            <IndicadorTendencia t={tendencia(ultima.porcentaje, hace4(salud.porSemana)?.porcentaje ?? null)} frente="frente a hace 4 semanas" puntos />
          </>
        )}
      </p>
      <p className="text-xs text-muted-foreground">{ASISTENCIA_GRUPOS.nota}</p>
      {conPorcentaje ? (
        <GraficoAsistencia
          titulo={`${ASISTENCIA_GRUPOS.titulo}, últimas ${salud.porSemana.length} semanas`}
          puntos={puntosAsistencia(salud.porSemana)}
          className="mt-3"
        />
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Sin reportes de asistencia en estas semanas.</p>
      )}
      {salud.porSemana.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Grupos que reportaron por semana</h3>
          <BarrasReportes semanas={salud.porSemana} className="mt-2" />
          <ReunidosEnReceso semanas={salud.porSemana} className="mt-2" />
        </>
      )}
      <div className="mt-4 flex min-h-11 flex-wrap items-center gap-x-3">
        <h3 className="min-w-0 flex-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Salud de los grupos</h3>
        {iglesia && gruposSinCasa > 0 && (
          <EnlaceSeccion href={PENDIENTES['grupos-sin-casa'].href}>
            <Numero>{gruposSinCasa}</Numero>&nbsp;sin casa anfitriona
          </EnlaceSeccion>
        )}
        <EnlaceSeccion href={RUTA_TABLERO_GRUPOS}>Ver salud</EnlaceSeccion>
      </div>
      <SaludApilada sanos={salud.sanos} requierenAtencion={salud.requierenAtencion} enRiesgo={salud.enRiesgo} />
    </>
  )
}

export function BloqueDreamTeam({ bloque }: { readonly bloque: Bloque<ResumenDreamTeam> }): ReactElement {
  return (
    <TarjetaBloque id="copiloto-dream-team" titulo="Dream Team" enlace={{ href: RUTA_PENDIENTES_DREAM_TEAM, texto: 'Pendientes' }}>
      {bloque.estado === 'error' ? (
        <ErrorBloque que="Dream Team" />
      ) : bloque.datos.servidoresActivos === 0 && bloque.datos.personas === 0 ? (
        <VacioBloque icono={HeartHandshake} titulo="Sin servidores activos" subtitulo="Cuando alguien empiece a servir en un área, lo verás aquí." />
      ) : (
        <ContenidoDreamTeam dt={bloque.datos} />
      )}
    </TarjetaBloque>
  )
}

export function ContenidoDreamTeam({ dt }: { readonly dt: ResumenDreamTeam }): ReactElement {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="min-w-0">
        {dt.porcentajeEnOrden !== null && (
          <>
            <NumeroGrande valor={`${dt.porcentajeEnOrden}%`}>
              en orden · <Numero>{miles(dt.personasEnOrden)}</Numero> de <Numero>{miles(dt.personas)}</Numero> personas
            </NumeroGrande>
            <BarraProporcion porcentaje={dt.porcentajeEnOrden} tono="success" className="mt-2.5" />
          </>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          <Numero>{miles(dt.servidoresActivos)}</Numero> servidores activos · <Numero>{dt.turnosSinCubrir}</Numero> turnos sin cubrir en los próximos 7 días
        </p>
      </div>
      <div className="min-w-0">
        <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Pendientes por tipo</h3>
        {dt.pendientes.length > 0 ? (
          <BarrasConteo tono="warning" filas={dt.pendientes.map((p) => ({ clave: p.tipo, etiqueta: p.etiqueta, valor: p.cantidad }))} />
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Todo en orden: ninguna ficha por completar.</p>
        )}
      </div>
    </div>
  )
}

/** Niños and Estudiantes per Sunday; a null series is outside the scope (the Estudiantes dirección), an error one is named. */
export function BloqueNinosEstudiantes({ ninos, estudiantes }: { readonly ninos: Bloque<PuntoDomingo[]> | null; readonly estudiantes: Bloque<PuntoDomingo[]> | null }): ReactElement {
  const id = 'copiloto-ninos-estudiantes'
  const n = ninos?.estado === 'ok' ? ninos.datos : null
  const e = estudiantes?.estado === 'ok' ? estudiantes.datos : null
  const fechas = [...new Set([...(n ?? []), ...(e ?? [])].map((p) => p.fecha))].sort()
  // A Sunday missing in one series stays empty (null), not 0.
  const valor = (serie: PuntoDomingo[] | null, fecha: string) => serie?.find((p) => p.fecha === fecha)?.valor ?? null
  const domingos = fechas.map((fecha) => ({ etiqueta: diaMes(fecha), ninos: valor(n, fecha), estudiantes: valor(e, fecha) }))
  const vacio = domingos.every((d) => !d.ninos && !d.estudiantes)
  const fallo = [ninos?.estado === 'error' && 'Niños', estudiantes?.estado === 'error' && 'Estudiantes'].filter((x): x is string => Boolean(x))
  const anterior = fechas.at(-5)
  const titulo = [ninos && 'Niños', estudiantes && 'Estudiantes'].filter(Boolean).join(' y ')

  return (
    <TarjetaBloque id={id} titulo={`${titulo} por domingo`}>
      {!n && !e ? (
        <ErrorBloque que={fallo.join(' ni ')} />
      ) : (
        <>
          {fallo.length > 0 && <p className="text-sm text-warning-text">No pudimos leer {fallo.join(' ni ')}</p>}
          {vacio ? (
            <VacioBloque icono={CalendarDays} titulo="Sin asistencia registrada" subtitulo="En los últimos domingos no hay check-ins de Niños ni asistencia de Estudiantes." />
          ) : (
            <>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {n && <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-chart-1" />Niños</li>}
                {e && <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-chart-2" />Estudiantes</li>}
              </ul>
              <GraficoDomingos titulo="Asistencia por domingo" domingos={domingos} className="mt-2" />
              {anterior && (
                <p className="mt-2 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                  {n && (
                    <span>
                      Niños <IndicadorTendencia t={tendencia(n.at(-1)?.valor ?? null, n.at(-5)?.valor ?? null)} frente={`frente al ${diaMes(anterior)}`} />
                    </span>
                  )}
                  {e && (
                    <span>
                      Estudiantes <IndicadorTendencia t={tendencia(e.at(-1)?.valor ?? null, e.at(-5)?.valor ?? null)} frente={`frente al ${diaMes(anterior)}`} />
                    </span>
                  )}
                  <span aria-hidden="true">frente al {diaMes(anterior)}</span>
                </p>
              )}
            </>
          )}
        </>
      )}
    </TarjetaBloque>
  )
}

const PASOS_EMBUDO = [
  { clave: 'interesados', nombre: 'Dijeron «Me interesa»', definicion: 'Se registraron desde la app' },
  { clave: 'cortoPlazo', nombre: 'Empezaron Corto Plazo', definicion: 'Iniciaron un taller de Corto Plazo' },
  { clave: 'grupoVida', nombre: 'Entraron a un grupo', definicion: 'Ya son miembros de un grupo de vida' },
] as const

export function BloqueInteresados({ bloque, alcance }: { readonly bloque: Bloque<EmbudoInteresados>; readonly alcance: AlcanceCopiloto }): ReactElement {
  const iglesia = alcance === 'iglesia'
  const porUbicar = bloque.estado === 'ok' && bloque.datos.porUbicar > 0 ? bloque.datos.porUbicar : null
  return (
    <TarjetaBloque
      id="copiloto-interesados"
      titulo={iglesia ? 'Interesados' : 'Interesados de tu campus'}
      enlace={{ href: RUTA_INTERESADOS_GRUPO_VIDA, texto: porUbicar ? <><Numero>{porUbicar}</Numero>&nbsp;por ubicar</> : 'Ver' }}
    >
      {bloque.estado === 'error' ? (
        <ErrorBloque que="los interesados" />
      ) : bloque.datos.interesados === 0 ? (
        <VacioBloque titulo="Nadie dijo «Me interesa» en estas 12 semanas" subtitulo="Quienes lo pidan desde la app aparecerán aquí." />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Quieren un grupo de vida · últimas 12 semanas{iglesia ? '' : ' · todo tu campus'}</p>
          <ol className="mt-3 grid gap-3">
            {PASOS_EMBUDO.map((p, i) => {
              const valor = bloque.datos[p.clave]
              const pc = porcentaje(valor, bloque.datos.interesados)
              return (
                <li key={p.clave} className="grid gap-1">
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{p.nombre}</span>
                    <strong className="font-mono text-lg font-semibold tabular-nums">{miles(valor)}</strong>
                  </span>
                  <BarraProporcion porcentaje={pc} tono="marca" />
                  <span className="text-xs text-muted-foreground">
                    {p.definicion}
                    {i > 0 && (
                      <>
                        {' · '}
                        <Numero>{pc}%</Numero> de los interesados
                      </>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </TarjetaBloque>
  )
}

export function BloqueTalleres({ bloque }: { readonly bloque: Bloque<ResumenTalleres> }): ReactElement {
  const t = bloque.estado === 'ok' ? bloque.datos : null
  const vacio = t && t.inscritosActivos + t.edicionesAbiertas + t.inscripcionesPorAprobar + t.aprobadosSinGrupo === 0
  return (
    <TarjetaBloque id="copiloto-talleres" titulo="Talleres" enlace={{ href: rutaPendientes(), texto: 'Pendientes' }}>
      {!t ? (
        <ErrorBloque que="Talleres" />
      ) : vacio ? (
        <VacioBloque icono={GraduationCap} titulo="Sin participantes en grupos activos" subtitulo="Cuando abra una edición, verás sus inscripciones aquí." />
      ) : (
        <>
          <NumeroGrande valor={miles(t.inscritosActivos)}>participantes en grupos activos</NumeroGrande>
          <ListaValores
            filas={[
              { clave: 'por-aprobar', etiqueta: 'Inscripciones por aprobar', valor: t.inscripcionesPorAprobar },
              { clave: 'sin-grupo', etiqueta: 'Aprobados sin grupo', valor: t.aprobadosSinGrupo },
              { clave: 'abiertas', etiqueta: 'Ediciones abiertas', valor: t.edicionesAbiertas },
              { clave: 'certificados', etiqueta: 'Certificados este mes', valor: t.certificadosDelMes },
            ]}
          />
        </>
      )}
    </TarjetaBloque>
  )
}

/** 1 a 1 in counts only (S3) and, for the church, support; `children`: rows of a dirección (per segmento, 09). */
export function BloqueLiderazgo({
  unoAUno,
  soporte,
  alcance,
  children,
}: {
  readonly unoAUno: Bloque<ResumenUnoAUno>
  readonly soporte: Bloque<ResumenSoporte> | null
  readonly alcance: AlcanceCopiloto | 'direccion'
  readonly children?: ReactNode
}): ReactElement {
  const u = unoAUno.estado === 'ok' ? unoAUno.datos : null
  const tickets = soporte?.estado === 'ok' ? soporte.datos.abiertos : null
  return (
    <TarjetaBloque id="copiloto-liderazgo" titulo={alcance === 'iglesia' ? 'Liderazgo y soporte' : 'Liderazgo'} enlace={{ href: RUTA_SUPERVISION_UNO_A_UNO, texto: 'Mis 1 a 1' }}>
      {!u ? (
        <ErrorBloque que="los 1 a 1" />
      ) : u.lideres === 0 ? (
        <VacioBloque icono={MessagesSquare} titulo="Sin líderes con 1 a 1 configurado" subtitulo="Los líderes aparecen al tener un cargo con días esperados en Configuración de 1 a 1." />
      ) : (
        <>
          <NumeroGrande valor={miles(u.alDia)}>
            de <Numero>{miles(u.lideres)}</Numero> líderes tienen su 1 a 1 al día
          </NumeroGrande>
          <BarraProporcion porcentaje={porcentaje(u.alDia, u.lideres)} tono="success" className="mt-2.5" />
        </>
      )}
      <ListaValores
        filas={[
          ...(u ? [{ clave: 'atrasados', etiqueta: LIDERES_ATRASADOS.titulo, explicacion: LIDERES_ATRASADOS.definicion, valor: u.atrasados }] : []),
          ...(tickets !== null ? [{ clave: 'tickets', etiqueta: 'Tickets de soporte abiertos', valor: tickets }] : []),
        ]}
      />
      {soporte?.estado === 'error' && <PuntoEstado tono="warning" etiqueta="No pudimos leer Soporte" className="mt-2" />}
      {children}
    </TarjetaBloque>
  )
}
