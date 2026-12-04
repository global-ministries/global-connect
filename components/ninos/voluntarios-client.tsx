'use client'

/**
 * Niños › Voluntarios — /ninos/voluntarios (odd/tasks/ninos-asistencia-voluntarios.md
 * V3; redesigned in odd/tasks/ninos-checkin-pco.md T5b, S11, S7, L7–L9, L27,
 * artboards design/ninos-checkin-pco/11 and 12).
 *
 * The planning frame of Eventos, Salones and Etiquetas: breadcrumbs «Niños /
 * Voluntarios», the title with the summary line (llegaron · avisaron ·
 * faltaron · sin marcar), the service picker, then one data region grouped by
 * the salón of each volunteer for this service plus «Anfitriones / mesa», each
 * group with «n/m» marcados and «Marcar el resto como Faltó». A row has
 * «Avisó» · «Faltó» and the «Llegó» circle; its name opens the volunteer's
 * panel with the salón (habitual or «Solo hoy»). Who came without being
 * called is added from «Vino sin estar convocado» (header button, FAB on a
 * phone). After 14 days the planilla is read-only: no marks, a plain notice.
 *
 * Data: ninos_voluntarios_planilla / ninos_voluntarios_marcar and
 * ninos_voluntarios_salones / ninos_voluntario_salon_asignar; the server
 * decides who may mark whom and the marking window.
 *
 * T5b2: each mark shows its hour («Llegó 09:05»), a salón band says
 * «Faltan voluntarios · falta N» with the salón screen's rule, the metric
 * cards (Sin marcar · Llegaron · Avisaron · Faltaron) and the salón pills
 * filter the rows, and the rows pending at load come first in each band (a
 * mark never reorders them until the next load).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Search, UsersRound } from 'lucide-react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { EncabezadoEventos, MigasEventos, Num } from '@/components/ninos/eventos/partes'
import { BandaSeccion, CLASE_ACCION_TEXTO, PieRegion, TablaPlanificacion } from '@/components/estudiantes/planificacion/region-datos'
import { BotonFlotante } from '@/components/ui/BotonFlotante'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { MetricasAtencion, type MetricaAtencion } from '@/components/ui/metricas-atencion'
import { GrupoPastillas, PastillaFiltro } from '@/components/ui/PastillasFiltro'
import { PuntoEstado } from '@/components/ui/punto-estado'
import { BotonSistema, InputSistema, PaginaSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import type { Servicio } from '@/lib/platform/ninos/checkin'
import {
  ajustarFecha,
  contarPlanilla,
  mensajeErrorMarcar,
  mensajeErrorPlanilla,
  nombreCompleto,
  siguienteEstado,
  urlVoluntarios,
  type EstadoAsistencia,
  type FilaVoluntario,
  type TurnoVoluntarios,
} from '@/lib/platform/ninos/voluntarios'
import {
  asignarSalonVoluntario,
  cargarSalonesPlanilla,
  textoFaltan,
  type AsignacionSalon,
  type SalonesPlanilla,
} from '@/lib/platform/ninos/salon-voluntarios'
import {
  agruparPorSalon,
  candidatosSinConvocar,
  faltanVoluntarios,
  filtrarGrupos,
  leerPlanillaNinos,
  llegaronPorSalon,
  type GrupoSalon,
  type MetricaPlanilla,
  type PlanillaNinos,
} from '@/lib/platform/ninos/voluntarios-salones'
import { createClient } from '@/lib/supabase/client'

import { SelectorServicio } from './selector-servicio'
import { useRefrescoVisible } from './use-refresco'
import { FilaVoluntarioItem } from './voluntarios-fila'
import { SalonDelVoluntario } from './voluntarios/salon-voluntario'
import { VinoSinConvocar } from './voluntarios/vino-sin-convocar'

type Props = {
  turnos: TurnoVoluntarios[]
  servicio: Servicio
  /** Today in Caracas (YYYY-MM-DD): a service on another weekday moves the date to its last day. */
  hoy: string
}

const palabra = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios)

type Marca = Pick<FilaVoluntario, 'estado' | 'marcado_at'>

/** The rows with the marks (estado and hour) of `marcas` applied. */
const conMarcas = (filas: readonly FilaVoluntario[], marcas: ReadonlyMap<string, Marca>): FilaVoluntario[] =>
  filas.map((f) => {
    const m = marcas.get(f.servicio_id)
    return m ? { ...f, ...m } : f
  })

/** What the last load said: rows pending then (they go first) and Llegó per salón (to correct the server count). */
interface AlCargar {
  readonly sinMarcar: ReadonlySet<string>
  readonly llegaron: ReadonlyMap<string, number>
}

const METRICAS: readonly { readonly id: MetricaPlanilla; readonly etiqueta: string; readonly tono: MetricaAtencion['tono']; readonly pista: string }[] = [
  { id: 'sin-marcar', etiqueta: 'Sin marcar', tono: 'muted', pista: 'convocados que aún no tienen marca' },
  { id: 'llegaron', etiqueta: 'Llegaron', tono: 'success', pista: 'con la hora de llegada' },
  { id: 'avisaron', etiqueta: 'Avisaron', tono: 'warning', pista: 'dijeron que no venían' },
  { id: 'faltaron', etiqueta: 'Faltaron', tono: 'danger', pista: 'no vinieron ni avisaron' },
]

export function VoluntariosClient({ turnos, servicio: servicioInicial, hoy }: Props) {
  const router = useRouter()
  const toast = useNotificaciones()
  const [servicio, setServicio] = useState<Servicio>(servicioInicial)
  const [planilla, setPlanilla] = useState<PlanillaNinos | null>(null)
  const [alCargar, setAlCargar] = useState<AlCargar | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [metrica, setMetrica] = useState<MetricaPlanilla | null>(null)
  const [salonFiltro, setSalonFiltro] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState<string | null>(null)
  // The volunteer whose panel is open, and the «Vino sin estar convocado» sheet.
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  const [hoja, setHoja] = useState(false)
  // The salón of each volunteer (L27); null = everyone «Anfitriones / mesa», no select.
  const [salones, setSalones] = useState<SalonesPlanilla | null>(null)
  // «Solo hoy» ticked without a write yet: the next salón chosen is for this service.
  const [soloHoyMarcado, setSoloHoyMarcado] = useState<ReadonlySet<string>>(new Set())
  const salonEnVueloRef = useRef(0)

  // A load answers only if it is the latest one. A background refresh is
  // dropped while marks are in flight or were made after it started, so it
  // never undoes an optimistic mark. `dueno` keeps, per servicio, the last
  // mark that touched it: a failed mark only rolls back the rows it still owns.
  const cargaRef = useRef(0)
  const versionRef = useRef(0)
  const enVueloRef = useRef(0)
  const duenoRef = useRef(new Map<string, number>())

  const cargar = useCallback(
    async (refresco: boolean) => {
      if (!servicio.turnoId) return
      const carga = ++cargaRef.current
      const version = versionRef.current
      const cliente = createClient()
      const [{ data, error: err }, datosSalones] = await Promise.all([
        cliente.rpc('ninos_voluntarios_planilla', {
          p_turno_id: servicio.turnoId,
          p_fecha: servicio.fecha,
        }),
        cargarSalonesPlanilla(cliente, servicio.turnoId, servicio.fecha),
      ])
      if (carga !== cargaRef.current) return
      // A salón change in flight wins over a background refresh.
      if (!refresco || salonEnVueloRef.current === 0) setSalones(datosSalones)
      if (refresco && (version !== versionRef.current || enVueloRef.current > 0)) return
      if (err) {
        setError(mensajeErrorPlanilla(err))
        setPlanilla(null)
        return
      }
      setError(null)
      const leida = leerPlanillaNinos(data)
      setPlanilla(leida)
      setAlCargar({
        sinMarcar: new Set(leida.voluntarios.filter((f) => f.estado === null).map((f) => f.servicio_id)),
        llegaron: llegaronPorSalon(leida.voluntarios, datosSalones),
      })
    },
    [servicio],
  )

  useEffect(() => {
    // Fetch on mount and on service change; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar(false)
  }, [cargar])
  useRefrescoVisible(() => void cargar(true))

  const filas = useMemo(() => planilla?.voluntarios ?? [], [planilla])
  const contadores = useMemo(() => contarPlanilla(filas), [filas])
  const grupos = useMemo(() => agruparPorSalon(filas, salones, alCargar?.sinMarcar), [filas, salones, alCargar])
  // A salón filter left over from a group that is gone shows everything.
  const salonId = grupos.some((g) => g.id === salonFiltro) ? salonFiltro : null
  const visibles = useMemo(() => filtrarGrupos(grupos, { metrica, salonId, busqueda }), [grupos, metrica, salonId, busqueda])
  // The metric cards count the rows of the salón filter, ignoring the metric and the search.
  const enAlcance = useMemo(() => {
    const filasAlcance = grupos.filter((g) => salonId === null || g.id === salonId).flatMap((g) => g.filas)
    const c = contarPlanilla(filasAlcance)
    const valores: Record<MetricaPlanilla, number> = { 'sin-marcar': c.sinMarcar, llegaron: c.presentes, avisaron: c.avisos, faltaron: c.faltas }
    return { valores, total: filasAlcance.length }
  }, [grupos, salonId])
  // Volunteers each salón lacks: the server count, corrected by the marks and salón changes made since the load.
  const faltan = useMemo(() => {
    const ahora = llegaronPorSalon(filas, salones)
    return new Map(
      (planilla?.salones ?? []).map((s) => [
        s.id,
        faltanVoluntarios(s, s.voluntariosLlegaron - (alCargar?.llegaron.get(s.id) ?? 0) + (ahora.get(s.id) ?? 0)),
      ]),
    )
  }, [planilla, filas, salones, alCargar])
  const candidatos = useMemo(() => candidatosSinConvocar(filas), [filas])
  const editable = planilla?.editable === true
  const abierto = filas.find((f) => f.servicio_id === abiertoId) ?? null

  function cambiarServicio(s: Servicio) {
    const ajustado = ajustarFecha(s, turnos, hoy)
    setServicio(ajustado)
    setPlanilla(null)
    setAlCargar(null)
    setError(null)
    setConfirmando(null)
    setSalones(null)
    setSalonFiltro(null)
    setSoloHoyMarcado(new Set())
    router.replace(urlVoluntarios(ajustado, null))
  }

  async function marcar(lista: readonly FilaVoluntario[], estado: EstadoAsistencia | null, soloSinMarcar = false) {
    if (!servicio.turnoId || lista.length === 0) return
    const version = ++versionRef.current
    const ids = lista.map((f) => f.servicio_id)
    const previos = new Map(lista.map((f) => [f.servicio_id, { estado: f.estado, marcado_at: f.marcado_at ?? null }] as const))
    for (const id of ids) duenoRef.current.set(id, version)
    const nueva: Marca = { estado, marcado_at: estado ? new Date().toISOString() : null }
    setPlanilla((p) => p && { ...p, voluntarios: conMarcas(p.voluntarios, new Map(ids.map((id) => [id, nueva] as const))) })

    enVueloRef.current += 1
    const { error: err } = await createClient().rpc('ninos_voluntarios_marcar', {
      p_turno_id: servicio.turnoId,
      p_fecha: servicio.fecha,
      p_servicio_ids: ids,
      // NULL clears the marks; the generated types cannot express a nullable argument.
      p_estado: estado as string,
      p_solo_sin_marcar: soloSinMarcar,
    })
    enVueloRef.current -= 1

    if (err) {
      const deshacer = new Map([...previos].filter(([id]) => duenoRef.current.get(id) === version))
      setPlanilla((p) => p && { ...p, voluntarios: conMarcas(p.voluntarios, deshacer) })
      toast.error(mensajeErrorMarcar(err))
      return
    }
    // Someone else may have marked part of "the rest" meanwhile: show what was stored.
    if (soloSinMarcar) void cargar(true)
  }

  function marcarResto(grupo: GrupoSalon) {
    const pendientes = new Set(grupo.pendientes)
    setConfirmando(null)
    void marcar(
      filas.filter((f) => pendientes.has(f.servicio_id)),
      'ausente',
      true,
    )
  }

  const onMarcar = (f: FilaVoluntario, e: EstadoAsistencia) => void marcar([f], siguienteEstado(f.estado, e))

  function ponerAsignacion(servicioId: string, a: AsignacionSalon | undefined) {
    setSalones((s) => {
      if (!s) return s
      const porServicio = new Map(s.porServicio)
      if (a) porServicio.set(servicioId, a)
      else porServicio.delete(servicioId)
      return { ...s, porServicio }
    })
  }

  // Habitual salón, or (soloHoy) the salón of this service; optimistic, rolled back on error.
  async function asignarSalon(servicioId: string, salonId: string | null, soloHoy: boolean) {
    if (!servicio.turnoId || !salones) return
    const previa = salones.porServicio.get(servicioId)
    const habitualId = previa?.habitualId ?? null
    ponerAsignacion(
      servicioId,
      soloHoy ? { salonId, habitualId, esDelDia: salonId !== habitualId } : { salonId, habitualId: salonId, esDelDia: false },
    )
    salonEnVueloRef.current += 1
    const r = await asignarSalonVoluntario(
      createClient(),
      soloHoy ? { servicioId, salonId, turnoId: servicio.turnoId, fecha: servicio.fecha } : { servicioId, salonId },
    )
    salonEnVueloRef.current -= 1
    if (!r.ok) {
      ponerAsignacion(servicioId, previa)
      toast.error(r.message)
    }
  }

  function alternarSoloHoy(servicioId: string, activo: boolean) {
    setSoloHoyMarcado((m) => {
      const n = new Set(m)
      if (activo) n.add(servicioId)
      else n.delete(servicioId)
      return n
    })
    const a = salones?.porServicio.get(servicioId)
    // Unchecking a salón set only for today goes back to the habitual one.
    if (!activo && a?.esDelDia) void asignarSalon(servicioId, a.habitualId, true)
  }

  /** «Vino sin estar convocado»: Llegó, in the chosen salón for this service only. */
  function agregarSinConvocar(f: FilaVoluntario, salonId: string | null) {
    if (salonId !== (salones?.porServicio.get(f.servicio_id)?.salonId ?? null)) void asignarSalon(f.servicio_id, salonId, true)
    void marcar([f], 'presente')
  }

  const agregar = editable ? () => setHoja(true) : undefined
  const resumen = planilla ? (
    <>
      <Num>{contadores.presentes}</Num> llegaron · <Num>{contadores.avisos}</Num> avisaron · <Num>{contadores.faltas}</Num> faltaron ·{' '}
      <Num>{contadores.sinMarcar}</Num> sin marcar
    </>
  ) : (
    'Marca quién sirvió en cada servicio.'
  )

  function limpiarFiltros() {
    setMetrica(null)
    setSalonFiltro(null)
    setBusqueda('')
  }

  function lista() {
    if (visibles.length === 0) {
      if (grupos.length > 0 && !busqueda.trim()) {
        return (
          <EstadoVacioSistema
            icono={UsersRound}
            titulo="Nadie con este filtro"
            subtitulo="Quita el filtro para ver toda la planilla."
            accion={
              <BotonSistema type="button" variante="outline" tamaño="sm" onClick={limpiarFiltros}>
                Limpiar todo
              </BotonSistema>
            }
          />
        )
      }
      return busqueda.trim() ? (
        <EstadoVacioSistema
          icono={UsersRound}
          titulo={`Nadie coincide con «${busqueda.trim()}»`}
          subtitulo="Revisa el nombre o, si sirvió sin estar convocado, agrégalo con «Vino sin estar convocado»."
        />
      ) : (
        <EstadoVacioSistema
          icono={UsersRound}
          titulo="No hay convocados en este servicio"
          subtitulo={`${
            filas.length > 0 && filas.every((f) => f.sin_turno)
              ? 'Tus voluntarios todavía no tienen turno asignado, así que nadie cuenta como esperado.'
              : 'A nadie le toca este servicio ese día.'
          } La dirección o la coordinación de Atención al Voluntario asignan los turnos en Mi equipo. Si alguien sirvió, agrégalo con «Vino sin estar convocado».`}
        />
      )
    }
    return visibles.map((g) => {
      const id = `voluntarios-salon-${g.id || 'mesa'}`
      const pendientes = g.pendientes.length
      const falta = faltan.get(g.id) ?? 0
      return (
        <section key={g.id} aria-labelledby={id}>
          <BandaSeccion
            id={id}
            titulo={g.nombre}
            cuenta={`${g.marcados}/${g.filas.length}`}
            pista={
              <>
                <span className="sr-only">marcados</span>
                {falta > 0 && (
                  <PuntoEstado
                    tono="warning"
                    etiqueta={`Faltan voluntarios · ${textoFaltan(falta)}`}
                    className="font-semibold text-warning-text"
                  />
                )}
              </>
            }
            accion={
              editable && pendientes > 0 && confirmando !== g.id ? (
                <button type="button" onClick={() => setConfirmando(g.id)} className={CLASE_ACCION_TEXTO}>
                  Marcar el resto como Faltó ({pendientes})
                </button>
              ) : undefined
            }
          />
          {editable && pendientes > 0 && confirmando === g.id && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border bg-danger/10 px-4 py-2.5 text-[13px] text-foreground md:px-3 md:py-2">
              <span>
                ¿Marcar a <span className="font-mono tabular-nums">{pendientes}</span> {palabra(pendientes, 'voluntario', 'voluntarios')} sin marca como Faltó?
              </span>
              <BotonSistema type="button" tamaño="sm" onClick={() => marcarResto(g)}>
                Sí, marcar
              </BotonSistema>
              <BotonSistema type="button" tamaño="sm" variante="ghost" onClick={() => setConfirmando(null)}>
                Cancelar
              </BotonSistema>
            </div>
          )}
          <ul aria-label={`Voluntarios de ${g.nombre}`}>
            {g.visibles.map((f) => (
              <FilaVoluntarioItem key={f.servicio_id} fila={f} editable={editable} onMarcar={onMarcar} onAbrir={(x) => setAbiertoId(x.servicio_id)} />
            ))}
          </ul>
        </section>
      )
    })
  }

  return (
    <PaginaSistema
      breadcrumbs={<MigasEventos actual="Voluntarios" />}
      acciones={
        agregar ? (
          <BotonSistema type="button" tamaño="sm" icono={Plus} aria-haspopup="dialog" onClick={agregar}>
            Vino sin estar convocado
          </BotonSistema>
        ) : undefined
      }
      className="pb-28 md:pb-0"
    >
      <div className="grid min-w-0 gap-4 md:flex md:items-end md:justify-between">
        <EncabezadoEventos titulo="Voluntarios" testId="resumen-voluntarios" resumen={resumen} />
        <div className="md:w-[min(100%,420px)]">
          <SelectorServicio idPrefijo="voluntarios" turnos={turnos} servicio={servicio} onCambiar={cambiarServicio} />
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}

      {servicio.turnoId && !planilla && !error && (
        <div className="space-y-2 rounded-md border border-border bg-card p-3">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonSistema key={i} alto="44px" />
          ))}
        </div>
      )}

      {planilla && (
        <div className="min-w-0 space-y-3">
          {!editable && <AvisoFormulario>Esta planilla es de solo lectura. Solo se puede marcar hoy o hasta 14 días atrás.</AvisoFormulario>}
          {grupos.length > 0 && (
            <MetricasAtencion
              etiqueta="Qué necesita atención"
              onAlternar={(id) => setMetrica((m) => (m === id ? null : (id as MetricaPlanilla)))}
              metricas={METRICAS.map((m) => ({ ...m, valor: enAlcance.valores[m.id], total: enAlcance.total, activa: metrica === m.id }))}
            />
          )}
          {grupos.length > 1 && (
            <GrupoPastillas etiqueta="Salón">
              <PastillaFiltro etiqueta="Todos" activa={salonId === null} onClick={() => setSalonFiltro(null)} />
              {grupos.map((g) => (
                <PastillaFiltro
                  key={g.id}
                  etiqueta={g.nombre}
                  tono={(faltan.get(g.id) ?? 0) > 0 ? 'warning' : undefined}
                  activa={salonId === g.id}
                  onClick={() => setSalonFiltro(g.id)}
                />
              ))}
            </GrupoPastillas>
          )}
          <div className="md:w-72">
            <InputSistema
              id="voluntarios-buscar"
              type="search"
              aria-label="Buscar voluntario"
              placeholder="Buscar voluntario"
              icono={Search}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <TablaPlanificacion className="-mx-4 sm:-mx-6 md:mx-0">{lista()}</TablaPlanificacion>
          {editable && visibles.length > 0 && (
            <PieRegion>
              <span>Se guarda al tocar. El círculo es Llegó; toca otra vez la marca activa para quitarla.</span>
            </PieRegion>
          )}
        </div>
      )}

      <DetalleResponsivo
        abierto={abierto !== null}
        onCambioAbierto={(a) => !a && setAbiertoId(null)}
        titulo={abierto ? nombreCompleto(abierto) : 'Voluntario'}
        descripcion={abierto ? `${abierto.rol} · ${abierto.equipo}` : undefined}
      >
        {abierto &&
          (salones && salones.salones.length > 0 ? (
            <SalonDelVoluntario
              servicioId={abierto.servicio_id}
              asignacion={salones.porServicio.get(abierto.servicio_id)}
              salones={salones.salones}
              editableHoy={editable}
              soloHoy={Boolean(salones.porServicio.get(abierto.servicio_id)?.esDelDia) || soloHoyMarcado.has(abierto.servicio_id)}
              onSoloHoy={(activo) => alternarSoloHoy(abierto.servicio_id, activo)}
              onCambiar={(salonId, soloHoy) => void asignarSalon(abierto.servicio_id, salonId, soloHoy)}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Este campus no tiene salones de check-in: sirve en Anfitriones / mesa.</p>
          ))}
      </DetalleResponsivo>

      <VinoSinConvocar
        abierto={hoja && editable}
        onCambioAbierto={setHoja}
        candidatos={candidatos}
        salones={salones?.salones ?? []}
        onAgregar={agregarSinConvocar}
      />

      {agregar && <BotonFlotante onClick={agregar} icono={Plus} label="Vino sin estar convocado" />}
    </PaginaSistema>
  )
}
