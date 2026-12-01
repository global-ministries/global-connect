'use client'

/**
 * «Mis 1 a 1» for whoever leads (odd/tasks/uno-a-uno.md, S13.7 profiles 2–4,
 * S13.8, S13.23; design/uno-a-uno-acuerdos/07, 11, 14a, 14c):
 *
 *   - four indicators that filter the screen: the leader's own status («Tu
 *     último 1 a 1», expected at least one every N days), acuerdos vencidos,
 *     this week and acuerdos pendientes;
 *   - «Más tiempo sin 1 a 1 contigo»: the first line, longest first,
 *     informative (no per-person alarm), with «Agendar» or «Agendado · fecha»;
 *   - the agenda by day with the month mini calendar beside it (phones: the
 *     agenda, the calendar behind a button) and the history;
 *   - the pending acuerdos grouped per person, ticked only here (the leader
 *     side), each person opening their panel;
 *   - «Quienes te lideran»: everyone who leads the user today (mis_lideres,
 *     T13d-5), also with no 1:1 yet, and the user's own acuerdos with them,
 *     read-only.
 *
 * Someone with no first line today who still has 1:1s or acuerdos on the
 * leader side (S13.15) keeps all of the above for them, without the
 * indicators, «Más tiempo sin 1 a 1 contigo» and scheduling a new one.
 *
 * The pressed indicator, the selected day, the calendar month and the open
 * person live in the URL (replaceState, so the page is not reloaded).
 */

import { useMemo, useState, type ReactElement, type ReactNode } from 'react'
import { CalendarDays, CalendarPlus, ListChecks, NotebookPen, Plus } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { BotonFlotante } from '@/components/ui/BotonFlotante'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { HojaInferior } from '@/components/ui/hoja-inferior'
import { MetricasAtencion } from '@/components/ui/metricas-atencion'
import { BotonSistema, TarjetaSistema } from '@/components/ui/sistema-diseno'
import { acuerdosPorContraparte, type Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { hoyEnCaracas } from '@/lib/uno-a-uno/fecha'
import { agendaPorDia, diasConUnoAUnoDelMes } from '@/lib/uno-a-uno/seguimiento'
import { nombresDe, type LiderActual, type UnoAUno } from '@/lib/uno-a-uno/vista'
import { cn } from '@/lib/utils'

import { ListaUnoAUno } from '../lista-uno-a-uno'
import { useAbrirAccion } from './acciones'
import { ItemAcuerdo } from './acuerdos'
import { AgendaUnoAUno } from './agenda'
import { CalendarioMes } from './calendario'
import { CLASE_PARES, TarjetaLider } from './lideres'
import {
  fechaCorta,
  fechaDe,
  fechaLarga,
  lideresDelUsuario,
  masTiempoSinUnoAUno,
  metricasLider,
  nombreCompleto,
  semanaDe,
  textoHaceCorto,
  type FiltroLider,
  type PersonaLinea,
} from './modelo'
import { PanelPersona } from './panel-persona'
import { EncabezadoSeccion } from './partes'
import { escribirEstadoUrl, type EstadoUrlMis } from './url'

/** On phones «Más tiempo sin 1 a 1» shows this many rows before «Ver las N». */
const FILAS_MOVIL = 3
/** Pending acuerdos per person in the summary column before «+N». */
const ACUERDOS_POR_PERSONA = 2

function Seccion({
  id,
  titulo,
  pista,
  accion,
  children,
  className,
}: {
  readonly id: string
  readonly titulo: ReactNode
  readonly pista?: ReactNode
  readonly accion?: ReactNode
  readonly children: ReactNode
  readonly className?: string
}): ReactElement {
  return (
    <section aria-labelledby={id} className={cn('flex min-w-0 flex-col gap-3', className)}>
      <EncabezadoSeccion id={id} titulo={titulo} pista={pista} accion={accion} />
      <TarjetaSistema className="flex-1 p-4 md:p-5">{children}</TarjetaSistema>
    </section>
  )
}

interface Props {
  readonly yoId: string | null
  readonly lista: readonly UnoAUno[]
  readonly acuerdos: readonly Acuerdo[]
  readonly linea: readonly PersonaLinea[]
  readonly diasEsperados: number
  readonly inicial: EstadoUrlMis
  /** Who leads the user today (mis_lideres). */
  readonly misLideres?: readonly LiderActual[]
}

const SIN_LIDERES: readonly LiderActual[] = []

export function PantallaLider({
  yoId,
  lista,
  acuerdos,
  linea,
  diasEsperados,
  inicial,
  misLideres = SIN_LIDERES,
}: Props): ReactElement {
  const abrir = useAbrirAccion()
  const [estado, setEstado] = useState<EstadoUrlMis>(inicial)
  const [panelAbierto, setPanelAbierto] = useState(inicial.persona !== null)
  const [calendarioAbierto, setCalendarioAbierto] = useState(false)
  const [todasLasPersonas, setTodasLasPersonas] = useState(false)
  const [hoy] = useState(() => hoyEnCaracas())
  const mes = estado.mes ?? hoy.slice(0, 7)
  const { filtro, dia } = estado

  function cambiar(parche: Partial<EstadoUrlMis>): void {
    const siguiente = { ...estado, ...parche }
    setEstado(siguiente)
    const consulta = escribirEstadoUrl(siguiente, window.location.search)
    window.history.replaceState(window.history.state, '', consulta ? `${window.location.pathname}?${consulta}` : window.location.pathname)
  }

  function abrirPersona(personaId: string): void {
    cambiar({ persona: personaId })
    setPanelAbierto(true)
  }

  function cambiarPanel(abierto: boolean): void {
    setPanelAbierto(abierto)
    if (!abierto) cambiar({ persona: null })
  }

  const metricas = useMemo(() => metricasLider(lista, acuerdos, diasEsperados, filtro), [lista, acuerdos, diasEsperados, filtro])
  const masTiempo = useMemo(() => masTiempoSinUnoAUno(linea, lista), [linea, lista])
  const lideres = useMemo(() => lideresDelUsuario(lista, acuerdos, misLideres), [lista, acuerdos, misLideres])
  const marcas = useMemo(() => diasConUnoAUnoDelMes(lista.filter((u) => u.estado !== 'cancelado'), mes), [lista, mes])

  const semana = semanaDe(hoy)
  const fuenteAgenda = dia
    ? lista.filter((u) => fechaDe(u.fechaHora) === dia)
    : lista.filter((u) => {
        if (u.estado !== 'agendado') return false
        if (filtro !== 'semana') return true
        const fecha = fechaDe(u.fechaHora)
        return fecha >= semana.inicio && fecha <= semana.fin
      })
  const diasAgenda = agendaPorDia(fuenteAgenda)
  const tituloAgenda = dia ? `Agenda · ${fechaLarga(dia)}` : filtro === 'semana' ? 'Agenda · esta semana' : 'Agenda'

  const soloVencidos = filtro === 'vencidos'
  const grupos = acuerdosPorContraparte(acuerdos, 'lider')
    .map((g) => ({ ...g, visibles: g.acuerdos.filter((a) => a.estado === 'pendiente' && (!soloVencidos || a.vencido)) }))
    .filter((g) => g.visibles.length > 0)
  const totalPendientes = grupos.reduce((n, g) => n + g.visibles.length, 0)
  const cumplidos = acuerdos.filter((a) => a.miLado === 'lider' && a.estado === 'cumplido').length
  const limiteAcuerdos = filtro === 'pendientes' || filtro === 'vencidos' ? Number.POSITIVE_INFINITY : ACUERDOS_POR_PERSONA

  const historial = filtro === 'ultimo' ? lista.filter((u) => u.miLado === 'lider') : lista
  const hayHistorial = historial.some((u) => u.estado !== 'agendado')
  const todosNunca = masTiempo.length > 0 && masTiempo.every((f) => f.dias === null)
  // Scheduling needs someone of the first line to choose.
  const puedeAgendar = linea.length > 0

  const calendario = (
    <CalendarioMes
      mes={mes}
      marcas={marcas}
      hoy={hoy}
      seleccionado={dia}
      onMes={(m) => cambiar({ mes: m })}
      onDia={(fecha) => {
        cambiar({ dia: fecha })
        setCalendarioAbierto(false)
      }}
    />
  )

  return (
    <div className="grid gap-6 max-md:pb-28">
      {/* The indicators are about the first line: none without anyone in it (a former leader keeps the rest, S13.15). */}
      {linea.length > 0 ? (
        <section aria-labelledby="mis-indicadores" className="grid gap-3">
          <EncabezadoSeccion
            id="mis-indicadores"
            titulo="Tu primera línea"
            pista={lista.length === 0 ? 'Empiezan a contar con tu primer 1 a 1' : 'Toca una tarjeta para filtrar'}
          />
          <MetricasAtencion
            metricas={metricas}
            etiqueta="Indicadores de tu primera línea"
            onAlternar={(id) => cambiar({ filtro: filtro === id ? null : (id as FiltroLider) })}
          />
        </section>
      ) : null}

      {masTiempo.length > 0 ? (
        <Seccion
          id="mis-mas-tiempo"
          titulo="Más tiempo sin 1 a 1 contigo"
          pista={todosNunca ? 'Ninguna tiene 1 a 1 todavía' : undefined}
        >
          <ul aria-label="Más tiempo sin 1 a 1 contigo" className="divide-y divide-border/60">
            {masTiempo.map((fila, i) => {
              const nombre = nombreCompleto(fila.persona)
              return (
                <li
                  key={fila.persona.id}
                  className={cn('flex min-w-0 items-center gap-3 py-2.5', i >= FILAS_MOVIL && !todasLasPersonas && 'max-md:hidden')}
                >
                  <AvatarIniciales nombres={[nombre]} className="size-8 text-xs" />
                  <button
                    type="button"
                    onClick={() => abrirPersona(fila.persona.id)}
                    className="focus-ring min-w-0 flex-1 rounded-md text-left touch-manipulation"
                  >
                    <span className="block truncate text-sm font-semibold text-foreground">{nombre}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {fila.persona.contextos.join(', ') || 'Tu primera línea'}
                    </span>
                  </button>
                  <span className="w-24 shrink-0 text-right text-xs text-muted-foreground sm:w-28">{textoHaceCorto(fila.dias)}</span>
                  <span className="hidden w-40 shrink-0 justify-end sm:flex">
                    {fila.proximo ? (
                      <span className="text-xs text-muted-foreground">{`Agendado · ${fechaCorta(fechaDe(fila.proximo.fechaHora))}`}</span>
                    ) : (
                      <BotonSistema
                        type="button"
                        variante="outline"
                        tamaño="sm"
                        icono={Plus}
                        aria-label={`Agendar 1 a 1 con ${nombre}`}
                        onClick={() => abrir({ tipo: 'agendar', personaId: fila.persona.id })}
                      >
                        Agendar
                      </BotonSistema>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
          {masTiempo.length > FILAS_MOVIL && !todasLasPersonas ? (
            <BotonSistema type="button" variante="ghost" tamaño="sm" className="mt-1 md:hidden" onClick={() => setTodasLasPersonas(true)}>
              {`Ver las ${masTiempo.length}`}
            </BotonSistema>
          ) : null}
          <p className="mt-3 text-xs text-muted-foreground">
            {`No hay plazo por persona: se espera que hagas al menos un 1 a 1 cada ${diasEsperados} días, con distintas personas.`}
          </p>
        </Seccion>
      ) : null}

      <div className="grid gap-3">
        {/* The agenda heading spans both columns, so the agenda and the calendar cards share their top edge. */}
        <EncabezadoSeccion
          id="mis-agenda"
          titulo={tituloAgenda}
          pista={dia || filtro === 'semana' ? undefined : 'Toca un día del calendario para ver solo ese día'}
          accion={
            dia || filtro === 'semana' ? (
              <BotonSistema type="button" variante="ghost" tamaño="sm" onClick={() => cambiar({ dia: null, filtro: filtro === 'semana' ? null : filtro })}>
                Ver toda la agenda
              </BotonSistema>
            ) : undefined
          }
        />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <div className="flex min-w-0 flex-col gap-6 [&>*:last-child]:flex-1">
            <section aria-labelledby="mis-agenda" className="flex min-w-0 flex-col">
              <TarjetaSistema className="flex-1 p-4 md:p-5">
                {diasAgenda.length > 0 ? (
                  <AgendaUnoAUno dias={diasAgenda} onAbrirPersona={abrirPersona} />
                ) : lista.length === 0 && puedeAgendar ? (
                  <EstadoVacioSistema
                    icono={CalendarDays}
                    titulo="Todavía no tienes 1 a 1"
                    subtitulo="Un 1 a 1 es un rato a solas con cada persona que lideras: cómo está, cómo va su servicio y qué acuerdan para la próxima vez. Usa «Agendar 1 a 1» para empezar."
                    accion={
                      <div className="flex flex-wrap justify-center gap-2">
                        <BotonSistema type="button" variante="primario" icono={CalendarPlus} onClick={() => abrir({ tipo: 'agendar' })}>
                          Agendar 1 a 1
                        </BotonSistema>
                        <BotonSistema type="button" variante="outline" icono={NotebookPen} onClick={() => abrir({ tipo: 'registrar-sin-agenda' })}>
                          Registrar uno que ya hiciste
                        </BotonSistema>
                      </div>
                    }
                  />
                ) : (
                  <EstadoVacioSistema
                    icono={CalendarDays}
                    titulo={dia ? 'Ese día no hay 1 a 1' : 'Nada agendado'}
                    subtitulo={
                      dia
                        ? 'Elige otro día o vuelve a toda la agenda.'
                        : puedeAgendar
                          ? 'Usa «Agendar 1 a 1» para programar el próximo.'
                          : 'No tienes 1 a 1 agendados.'
                    }
                    className="py-8"
                  />
                )}
                <BotonSistema
                  type="button"
                  variante="outline"
                  icono={CalendarDays}
                  className="mt-3 w-full md:hidden"
                  onClick={() => setCalendarioAbierto(true)}
                >
                  Ver calendario del mes
                </BotonSistema>
              </TarjetaSistema>
            </section>

            {hayHistorial ? (
              <Seccion id="mis-historial" titulo={filtro === 'ultimo' ? 'Los 1 a 1 que lideraste' : 'Historial'}>
                <ListaUnoAUno lista={historial} etiqueta="Historial" visibles={filtro === 'ultimo' ? undefined : 5} />
              </Seccion>
            ) : null}
          </div>

          <aside aria-label="Calendario y acuerdos" className="flex min-w-0 flex-col gap-6 [&>*:last-child]:flex-1">
            <TarjetaSistema className="p-4 max-md:hidden md:p-5">{calendario}</TarjetaSistema>

            <Seccion
              id="mis-acuerdos-pendientes"
              titulo={
                <>
                  {soloVencidos ? 'Acuerdos vencidos' : 'Acuerdos pendientes'} · <span className="font-mono tabular-nums">{totalPendientes}</span>
                </>
              }
              pista="Solo tú los marcas"
            >
              {grupos.length > 0 ? (
                <div className="grid gap-4">
                  {grupos.map((g) => {
                    const nombres = nombresDe(g.personas)
                    const ocultos = g.visibles.length - Math.min(g.visibles.length, limiteAcuerdos)
                    return (
                      <div key={g.clave} className="grid gap-1 border-t border-border/60 pt-3 first:border-t-0 first:pt-0">
                        <button
                          type="button"
                          onClick={() => g.personas[0] && abrirPersona(g.personas[0].id)}
                          aria-label={`Ver los acuerdos de ${nombres}`}
                          className="focus-ring flex min-h-11 min-w-0 items-center gap-2.5 rounded-md text-left touch-manipulation hover:bg-accent/50"
                        >
                          <AvatarIniciales nombres={g.personas.map(nombreCompleto)} className="size-7 text-[11px]" />
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{nombres}</span>
                          {ocultos > 0 ? <span className="font-mono text-sm tabular-nums text-brand-text">{`+${ocultos}`}</span> : null}
                        </button>
                        <ul aria-label={`Acuerdos pendientes con ${nombres}`} className="divide-y divide-border/60">
                          {g.visibles.slice(0, limiteAcuerdos).map((a) => (
                            <ItemAcuerdo key={a.id} acuerdo={a} yoId={yoId} editable compacto />
                          ))}
                        </ul>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <EstadoVacioSistema
                  icono={ListChecks}
                  titulo={soloVencidos ? 'Sin acuerdos vencidos' : 'Estás al día'}
                  subtitulo={
                    soloVencidos
                      ? 'Ningún acuerdo pasó su fecha.'
                      : cumplidos > 0
                        ? `Tus ${cumplidos} acuerdos están cumplidos. Los nuevos aparecen aquí cuando registras un 1 a 1.`
                        : 'Los acuerdos aparecen aquí cuando registras un 1 a 1.'
                  }
                  className="py-8"
                />
              )}
            </Seccion>
          </aside>
        </div>
      </div>

      {lideres.length > 0 ? (
        <section aria-labelledby="mis-lideres" className="grid gap-3">
          <EncabezadoSeccion id="mis-lideres" titulo="Quienes te lideran" pista="Tus acuerdos con ellos; los marca quien lidera el 1 a 1" />
          <div className={CLASE_PARES}>
            {lideres.map((lider) => (
              <TarjetaLider key={lider.clave} lider={lider} yoId={yoId} />
            ))}
          </div>
        </section>
      ) : null}

      {puedeAgendar ? (
        <BotonSistema
          type="button"
          variante="outline"
          icono={NotebookPen}
          className="md:hidden"
          onClick={() => abrir({ tipo: 'registrar-sin-agenda' })}
        >
          Registrar sin agenda
        </BotonSistema>
      ) : null}
      {puedeAgendar ? <BotonFlotante icono={CalendarPlus} label="Agendar 1 a 1" onClick={() => abrir({ tipo: 'agendar' })} /> : null}

      <HojaInferior abierta={calendarioAbierto} onCambioAbierta={setCalendarioAbierto} titulo="Calendario">
        {calendario}
      </HojaInferior>
      <PanelPersona
        personaId={estado.persona}
        abierto={panelAbierto}
        onCambioAbierto={cambiarPanel}
        yoId={yoId}
        linea={linea}
        lista={lista}
        acuerdos={acuerdos}
      />
    </div>
  )
}
