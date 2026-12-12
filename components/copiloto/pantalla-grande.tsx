'use client'

/**
 * The copiloto in «Modo reunión» (odd/tasks/copiloto.md T4; S1, S3; L6;
 * artboards 03-pantalla-grande and 05-pantalla-grande-rotando): the whole
 * screen for a TV at 1080p, counts only (never a name, S3), extra-large type.
 *
 * - «Fija» (03): the summary, the Grupos de Vida trend, Niños y Estudiantes
 *   of the last 4 Sundays and «Requiere atención».
 * - «Rotando» (05): General, Grupos de Vida, Dream Team, Niños y Estudiantes
 *   and Talleres, one every 20 s, with Pausar / Reanudar and the steps to
 *   jump to one (announced). With prefers-reduced-motion the progress strip
 *   is not animated; the views still change every 20 s and can be paused.
 * - «Actualizado hace N min» and router.refresh() every 60 s: the server
 *   page reads the RPCs again and passes the new time.
 *
 * The data (DatosPantalla) is counts, dates and fixed labels by
 * construction (lib/copiloto/atencion.ts, datosPantalla).
 */
import { useEffect, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Pause, Play } from 'lucide-react'

import { fechaLarga } from '@/components/inicio/textos-inicio'
import { ControlSegmentado } from '@/components/ui/control-segmentado'
import { FONDO_TONO } from '@/components/ui/punto-estado'
import { BotonSistema } from '@/components/ui/sistema-diseno'
import type { DatosPantalla } from '@/lib/copiloto/atencion'
import type { Bloque } from '@/lib/copiloto/cargar'
import { diaMes } from '@/lib/copiloto/datos'
import { cn } from '@/lib/utils'

import { GraficoAsistencia, GraficoDomingos } from './graficos-copiloto'
import { ASISTENCIA_GRUPOS, BarraProporcion, BarrasConteo, BarrasReportes, ReunidosEnReceso, SaludApilada, miles, personasEnEsosGrupos, puntosAsistencia, reportaron, semanaSinReporte } from './partes-copiloto'

export const MS_VISTA = 20_000
export const MS_REFRESCO = 60_000

const VISTAS = ['General', 'Grupos de Vida', 'Dream Team', 'Niños y Estudiantes', 'Talleres'] as const

type Modo = 'fija' | 'rotando'

const CONSULTA_MOVIMIENTO = '(prefers-reduced-motion: reduce)'

function suscribirMovimiento(avisar: () => void): () => void {
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia(CONSULTA_MOVIMIENTO) : null
  mq?.addEventListener?.('change', avisar)
  return () => mq?.removeEventListener?.('change', avisar)
}

/** prefers-reduced-motion: reduce, false on the server. */
function useMovimientoReducido(): boolean {
  return useSyncExternalStore(
    suscribirMovimiento,
    () => typeof window.matchMedia === 'function' && window.matchMedia(CONSULTA_MOVIMIENTO).matches,
    () => false,
  )
}

const ok = <T,>(b: Bloque<T> | null): T | null => (b?.estado === 'ok' ? b.datos : null)
const numero = (n: number | null | undefined, sufijo = ''): string | null => (n === null || n === undefined ? null : `${miles(n)}${sufijo}`)

/** `leido`: its block was read; a read block without the number is empty, not an error (`vacio` says why, else «Sin registros todavía»). */
type Tile = { readonly clave: string; readonly etiqueta: string; readonly valor: string | null; readonly pie: string; readonly leido: boolean; readonly vacio?: string }

/** Big count tiles (artboard `.tiles`): the label, the number in mono and one line. «—» without the number: no records yet, or its block could not be read. */
function Tiles({ etiqueta, tiles }: { readonly etiqueta: string; readonly tiles: readonly Tile[] }): ReactElement {
  return (
    <ul aria-label={etiqueta} className={cn('grid gap-4', tiles.length >= 6 ? 'grid-cols-3 2xl:grid-cols-6' : tiles.length === 2 ? 'grid-cols-2' : 'grid-cols-2 xl:grid-cols-4')}>
      {tiles.map((t) => (
        <li key={t.clave} className="grid min-w-0 content-start gap-2 rounded-2xl border border-border bg-card p-6">
          <span className="truncate text-xl font-medium text-muted-foreground">{t.etiqueta}</span>
          <b className="font-mono text-6xl font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">{t.valor ?? '—'}</b>
          <span className="truncate text-lg text-muted-foreground">{t.valor !== null ? t.pie : t.leido ? (t.vacio ?? 'Sin registros todavía') : 'No pudimos leerlo'}</span>
        </li>
      ))}
    </ul>
  )
}

function TarjetaTV({ id, titulo, subtitulo, children, className }: { readonly id: string; readonly titulo: string; readonly subtitulo?: string; readonly children: ReactNode; readonly className?: string }): ReactElement {
  return (
    <section aria-labelledby={id} className={cn('flex min-w-0 flex-col rounded-2xl border border-border bg-card p-6', className)}>
      <h2 id={id} className="text-2xl font-semibold text-foreground">
        {titulo}
      </h2>
      {subtitulo && <p className="mt-1 text-lg text-muted-foreground">{subtitulo}</p>}
      <div className="mt-4 min-h-0 flex-1">{children}</div>
    </section>
  )
}

const SinLeer = ({ que }: { readonly que: string }) => <p className="text-xl text-muted-foreground">No pudimos leer {que}.</p>

function Atencion({ datos }: { readonly datos: DatosPantalla }): ReactElement {
  return (
    <TarjetaTV id="tv-atencion" titulo="Requiere atención" subtitulo="Solo conteos">
      {datos.atencion.length === 0 ? (
        <p className="text-2xl font-semibold text-foreground">Todo al día</p>
      ) : (
        <ul className="grid gap-3">
          {datos.atencion.map((a) => (
            <li key={a.id} className="flex min-w-0 items-center gap-4">
              <span aria-hidden="true" className={cn('size-3 shrink-0 rounded-full', FONDO_TONO[a.tono])} />
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-medium text-foreground">{a.titulo}</span>
                {a.id === 'lideres-atrasados' && <span className="block text-base text-muted-foreground">{a.detalle}</span>}
              </span>
              <b className="font-mono text-4xl font-semibold tabular-nums text-foreground">{a.cantidad}</b>
            </li>
          ))}
        </ul>
      )}
    </TarjetaTV>
  )
}

/** S7: how many groups reported the last complete week, of the ones running that week («Sin grupos activos» without any). */
function tileReportaron(d: DatosPantalla): Tile {
  const gdv = ok(d.gruposVida)
  const ultima = gdv?.porSemana.at(-1)
  const sinGrupos = ultima?.gruposActivos === 0
  return {
    clave: 'reportaron',
    etiqueta: 'Grupos que reportaron',
    valor: sinGrupos ? null : numero(ultima?.gruposConReporte),
    pie: ultima ? `de ${miles(ultima.gruposActivos)} · semana del ${diaMes(ultima.semana)}` : '',
    leido: gdv !== null,
    vacio: ultima && sinGrupos ? semanaSinReporte(ultima) : undefined,
  }
}

function tilesResumen(d: DatosPantalla): Tile[] {
  const ninos = ok(d.ninos)
  const estudiantes = ok(d.estudiantes)
  const interesados = ok(d.interesados)
  return [
    { clave: 'personas', etiqueta: 'Personas', valor: numero(d.personas), pie: d.nuevos !== null ? `+${d.nuevos} nuevas en 30 días` : '', leido: d.personas !== null },
    tileReportaron(d),
    { clave: 'servidores', etiqueta: 'Servidores activos', valor: numero(ok(d.dreamTeam)?.servidoresActivos), pie: 'en todas las áreas', leido: ok(d.dreamTeam) !== null },
    { clave: 'ninos', etiqueta: 'Niños', valor: numero(ninos?.at(-1)?.valor), pie: ninos?.at(-1) ? `el domingo ${diaMes(ninos.at(-1)?.fecha ?? '')}` : '', leido: ninos !== null },
    { clave: 'estudiantes', etiqueta: 'Estudiantes', valor: numero(estudiantes?.at(-1)?.valor), pie: estudiantes?.at(-1) ? `el domingo ${diaMes(estudiantes.at(-1)?.fecha ?? '')}` : '', leido: estudiantes !== null },
    { clave: 'interesados', etiqueta: 'Interesados', valor: numero(interesados?.interesados), pie: interesados ? `${interesados.grupoVida} ya en un grupo` : '', leido: interesados !== null },
  ]
}

function GraficoGdv({ d, className }: { readonly d: DatosPantalla; readonly className?: string }): ReactElement {
  const gdv = ok(d.gruposVida)
  const ultima = gdv?.porSemana.at(-1)
  const subtitulo = gdv && ultima ? (ultima.gruposConReporte > 0 ? `${reportaron(ultima)} · ${personasEnEsosGrupos(ultima.presentes)}` : semanaSinReporte(ultima)) : undefined
  return (
    <TarjetaTV id="tv-gdv" titulo={ASISTENCIA_GRUPOS.titulo} subtitulo={subtitulo} className={className}>
      {gdv ? (
        <>
          <GraficoAsistencia
            grande
            titulo={`${ASISTENCIA_GRUPOS.titulo}, últimas ${gdv.porSemana.length} semanas`}
            puntos={puntosAsistencia(gdv.porSemana)}
            className="h-[38vh]"
          />
          <p className="mt-2 text-lg text-muted-foreground">{ASISTENCIA_GRUPOS.nota}</p>
          <BarrasReportes grande semanas={gdv.porSemana} className="mt-4" />
          <ReunidosEnReceso grande semanas={gdv.porSemana} className="mt-2" />
        </>
      ) : (
        <SinLeer que="Grupos de Vida" />
      )}
    </TarjetaTV>
  )
}

function GraficoNe({ d, domingos, className }: { readonly d: DatosPantalla; readonly domingos: number; readonly className?: string }): ReactElement {
  const ninos = ok(d.ninos)
  const estudiantes = ok(d.estudiantes)
  const fechas = [...new Set([...(ninos ?? []), ...(estudiantes ?? [])].map((p) => p.fecha))].sort().slice(-domingos)
  // A Sunday missing in one series stays empty (null), not 0.
  const valor = (serie: { fecha: string; valor: number }[] | null, fecha: string) => serie?.find((p) => p.fecha === fecha)?.valor ?? null
  return (
    <TarjetaTV id="tv-ne" titulo="Niños y Estudiantes" subtitulo={`Últimos ${domingos} domingos`} className={className}>
      {ninos || estudiantes ? (
        <GraficoDomingos
          grande
          titulo={`Niños y Estudiantes por domingo, últimos ${domingos} domingos`}
          domingos={fechas.map((fecha) => ({ etiqueta: diaMes(fecha), ninos: valor(ninos, fecha), estudiantes: valor(estudiantes, fecha) }))}
          className="h-[38vh]"
        />
      ) : (
        <SinLeer que="Niños ni Estudiantes" />
      )}
    </TarjetaTV>
  )
}

function Embudo({ d }: { readonly d: DatosPantalla }): ReactElement {
  const i = ok(d.interesados)
  return (
    <TarjetaTV id="tv-interesados" titulo="Interesados en un grupo" subtitulo="Últimas 12 semanas">
      {!i ? (
        <SinLeer que="los interesados" />
      ) : (
        <ol className="grid gap-5">
          {[
            ['Dijeron «Me interesa»', i.interesados],
            ['Empezaron Corto Plazo', i.cortoPlazo],
            ['Entraron a un grupo', i.grupoVida],
          ].map(([nombre, valor]) => (
            <li key={nombre} className="grid gap-2">
              <span className="flex items-baseline gap-3">
                <span className="flex-1 text-xl text-foreground">{nombre}</span>
                <b className="font-mono text-4xl font-semibold tabular-nums">{valor}</b>
              </span>
              <BarraProporcion porcentaje={i.interesados > 0 ? (Number(valor) / i.interesados) * 100 : 0} tono="marca" className="h-3" />
            </li>
          ))}
        </ol>
      )}
    </TarjetaTV>
  )
}

/** The five views of «Rotando», each a group named «n de 5: <vista>». */
function VistaRotando({ indice, d }: { readonly indice: number; readonly d: DatosPantalla }): ReactElement {
  const nombre = `${indice + 1} de ${VISTAS.length}: ${VISTAS[indice]}`
  const gdv = ok(d.gruposVida)
  const ultima = gdv?.porSemana.at(-1)
  const reporto = ultima !== undefined && ultima.gruposConReporte > 0
  const dt = ok(d.dreamTeam)
  const ninos = ok(d.ninos)
  const estudiantes = ok(d.estudiantes)
  const talleres = ok(d.talleres)
  let contenido: ReactNode
  switch (indice) {
    case 0:
      contenido = (
        <>
          <Tiles etiqueta="Resumen" tiles={tilesResumen(d)} />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Embudo d={d} />
            <Atencion datos={d} />
          </div>
        </>
      )
      break
    case 1:
      contenido = (
        <>
          <Tiles
            etiqueta="Grupos de Vida"
            tiles={[
              tileReportaron(d),
              {
                clave: 'asistencia',
                etiqueta: ASISTENCIA_GRUPOS.titulo,
                valor: reporto ? numero(ultima.porcentaje, '%') : null,
                pie: ASISTENCIA_GRUPOS.nota,
                leido: gdv !== null,
                vacio: ultima && !reporto ? semanaSinReporte(ultima) : undefined,
              },
              { clave: 'personas', etiqueta: 'Personas en esos grupos', valor: numero(ultima?.presentes), pie: ultima ? `presentes la semana del ${diaMes(ultima.semana)}` : '', leido: gdv !== null },
              { clave: 'sin-casa', etiqueta: 'Sin casa anfitriona', valor: numero(d.gruposSinCasa), pie: 'grupos activos', leido: d.gruposSinCasa !== null },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
            <GraficoGdv d={d} />
            <TarjetaTV id="tv-salud" titulo="Salud de los grupos">
              {gdv ? <SaludApilada sanos={gdv.sanos} requierenAtencion={gdv.requierenAtencion} enRiesgo={gdv.enRiesgo} /> : <SinLeer que="Grupos de Vida" />}
            </TarjetaTV>
          </div>
        </>
      )
      break
    case 2:
      contenido = (
        <>
          <Tiles
            etiqueta="Dream Team"
            tiles={[
              { clave: 'servidores', etiqueta: 'Servidores activos', valor: numero(dt?.servidoresActivos), pie: 'en todas las áreas', leido: dt !== null },
              { clave: 'en-orden', etiqueta: 'Fichas en orden', valor: numero(dt?.porcentajeEnOrden, '%'), pie: dt ? `${dt.personasEnOrden} de ${dt.personas} personas` : '', leido: dt !== null },
              { clave: 'turnos', etiqueta: 'Turnos sin cubrir', valor: numero(dt?.turnosSinCubrir), pie: 'en los próximos 7 días', leido: dt !== null },
              // S6: people with something to complete, each once (not the sum of the types: one person can miss two).
              { clave: 'pendientes', etiqueta: 'Fichas por completar', valor: numero(dt ? dt.personas - dt.personasEnOrden : undefined), pie: 'personas, cada una una vez', leido: dt !== null },
            ]}
          />
          <TarjetaTV id="tv-pendientes" titulo="Pendientes por tipo" subtitulo="Fichas de servidores por completar">
            {!dt ? (
              <SinLeer que="Dream Team" />
            ) : dt.pendientes.length === 0 ? (
              <p className="text-2xl font-semibold">Todo en orden</p>
            ) : (
              <div className="text-xl [&_span]:text-xl">
                <BarrasConteo tono="warning" filas={dt.pendientes.map((p) => ({ clave: p.tipo, etiqueta: p.etiqueta, valor: p.cantidad }))} />
              </div>
            )}
          </TarjetaTV>
        </>
      )
      break
    case 3:
      contenido = (
        <>
          <Tiles
            etiqueta="Niños y Estudiantes"
            tiles={[
              { clave: 'ninos', etiqueta: 'Niños', valor: numero(ninos?.at(-1)?.valor), pie: ninos?.at(-1) ? `el domingo ${diaMes(ninos.at(-1)?.fecha ?? '')}` : '', leido: ninos !== null },
              { clave: 'estudiantes', etiqueta: 'Estudiantes', valor: numero(estudiantes?.at(-1)?.valor), pie: estudiantes?.at(-1) ? `el domingo ${diaMes(estudiantes.at(-1)?.fecha ?? '')}` : '', leido: estudiantes !== null },
            ]}
          />
          <GraficoNe d={d} domingos={8} />
        </>
      )
      break
    default:
      contenido = (
        <Tiles
          etiqueta="Talleres"
          tiles={[
            { clave: 'participantes', etiqueta: 'Participantes', valor: numero(talleres?.inscritosActivos), pie: 'en grupos activos', leido: talleres !== null },
            { clave: 'por-aprobar', etiqueta: 'Inscripciones por aprobar', valor: numero(talleres?.inscripcionesPorAprobar), pie: 'esperan respuesta', leido: talleres !== null },
            { clave: 'sin-grupo', etiqueta: 'Aprobados sin grupo', valor: numero(talleres?.aprobadosSinGrupo), pie: 'por ubicar en un grupo', leido: talleres !== null },
            { clave: 'abiertas', etiqueta: 'Ediciones abiertas', valor: numero(talleres?.edicionesAbiertas), pie: 'con inscripción abierta', leido: talleres !== null },
          ]}
        />
      )
  }
  return (
    <div role="group" aria-roledescription="vista" aria-label={nombre} className="grid content-start gap-4">
      {contenido}
    </div>
  )
}

/** The 20 s strip of the current step; restarted per view by its key. Not rendered with reduced motion. */
function FranjaProgreso(): ReactElement {
  const [llena, setLlena] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setLlena(true))
    return () => cancelAnimationFrame(id)
  }, [])
  return (
    <span aria-hidden="true" className="mt-2 block h-1 overflow-hidden rounded-full bg-muted">
      <span
        data-progreso=""
        className="block h-full origin-left rounded-full bg-brand transition-transform ease-linear"
        style={{ transform: `scaleX(${llena ? 1 : 0})`, transitionDuration: `${MS_VISTA}ms` }}
      />
    </span>
  )
}

function minutosDesde(iso: string, ahora: number): string {
  const min = Math.floor((ahora - Date.parse(iso)) / 60_000)
  return min < 1 ? 'Actualizado hace menos de 1 min' : `Actualizado hace ${min} min`
}

export function PantallaGrande({ datos, actualizado, hoy }: { readonly datos: DatosPantalla; readonly actualizado: string; readonly hoy: string }): ReactElement {
  const router = useRouter()
  const reducido = useMovimientoReducido()
  const [modo, setModo] = useState<Modo>('fija')
  const [vista, setVista] = useState(0)
  const [pausado, setPausado] = useState(false)
  const [anuncio, setAnuncio] = useState('')
  const [ahora, setAhora] = useState(() => Date.now())

  // Fresh counts every minute: the server page reads the RPCs again and passes the new time.
  useEffect(() => {
    const id = setInterval(() => {
      setAhora(Date.now())
      router.refresh()
    }, MS_REFRESCO)
    return () => clearInterval(id)
  }, [router])

  useEffect(() => {
    if (modo !== 'rotando' || pausado) return
    const id = setTimeout(() => setVista((v) => (v + 1) % VISTAS.length), MS_VISTA)
    return () => clearTimeout(id)
  }, [modo, pausado, vista])

  const cambiarModo = (siguiente: Modo) => {
    setModo(siguiente)
    setVista(0)
    setPausado(false)
  }
  const mostrar = (indice: number) => {
    setVista(indice)
    setAnuncio(`Mostrando ${VISTAS[indice]}`)
  }
  const alternarPausa = () => {
    setPausado((p) => !p)
    setAnuncio(pausado ? 'Rotación reanudada' : 'Rotación en pausa')
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col gap-5 overflow-y-auto bg-background p-6 text-foreground xl:p-8">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="text-2xl font-semibold">
          Reunión de equipo <span className="font-normal text-muted-foreground">· {fechaLarga(hoy)}</span>
        </h1>
        <span className="flex-1" />
        <span className="text-lg text-muted-foreground" suppressHydrationWarning>
          {minutosDesde(actualizado, ahora)}
        </span>
        <ControlSegmentado
          etiqueta="Vista de la reunión"
          valor={modo}
          onCambio={cambiarModo}
          opciones={[
            { valor: 'fija', etiqueta: 'Fija' },
            { valor: 'rotando', etiqueta: 'Rotando' },
          ]}
        />
        <BotonSistema asChild variante="outline" tamaño="lg">
          <Link href="/dashboard">Salir</Link>
        </BotonSistema>
      </header>

      <div className="grid min-h-0 flex-1 content-start gap-4">
        <p className="sr-only">Copiloto en modo reunión: solo conteos, sin nombres.</p>
        {modo === 'fija' ? (
          <>
            <Tiles etiqueta="Resumen" tiles={tilesResumen(datos)} />
            <div className="grid gap-4 xl:grid-cols-3">
              <GraficoGdv d={datos} />
              <GraficoNe d={datos} domingos={4} />
              <Atencion datos={datos} />
            </div>
          </>
        ) : (
          <>
            <VistaRotando indice={vista} d={datos} />
            <nav aria-label="Vistas: cambian cada 20 segundos" className="flex flex-wrap items-center gap-4">
              <BotonSistema variante="outline" tamaño="lg" icono={pausado ? Play : Pause} onClick={alternarPausa}>
                {pausado ? 'Reanudar' : 'Pausar'}
              </BotonSistema>
              <ol className="grid flex-1 grid-cols-5 gap-3">
                {VISTAS.map((nombre, i) => (
                  <li key={nombre}>
                    <button
                      type="button"
                      aria-current={i === vista ? 'true' : undefined}
                      onClick={() => mostrar(i)}
                      className={cn('focus-ring w-full min-h-11 rounded-xl px-3 py-2 text-left text-lg transition-colors', i === vista ? 'bg-brand-tint font-semibold text-foreground' : 'text-muted-foreground hover:bg-accent')}
                    >
                      {nombre}
                      {i === vista && !pausado && !reducido && <FranjaProgreso key={vista} />}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          </>
        )}
        <p role="status" aria-live="polite" className="sr-only">
          {anuncio}
        </p>
      </div>
    </div>
  )
}
