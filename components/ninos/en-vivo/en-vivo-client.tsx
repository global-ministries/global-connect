'use client'

/**
 * Niños › En vivo — /ninos/en-vivo (odd/tasks/ninos-checkin-pco.md, T5c,
 * S11, S9.1, S9.2, S7; artboard design/ninos-checkin-pco/04-admin-en-vivo.html).
 *
 * Inside the app shell like Eventos, Salones and Etiquetas: `PaginaSistema`
 * with breadcrumbs, hero with the summary line, the admin tabs, the service
 * picker of the desk. The attention metrics filter the salón cards (a second
 * press clears); each open salón opens its salón screen. The alerts column
 * lists custody (child and salón only, S9.2), full salones, missing
 * volunteers and printers without connection; then the activity of the
 * service. Read-only; the page refreshes every 30 s while visible.
 * Not built (no data yet): medical alerts, first visit and return rate,
 * «Mover a un niño» (lives in the salón screen), «Pantalla completa».
 */
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type ReactElement } from 'react'
import { Radio } from 'lucide-react'

import { EncabezadoEventos, MigasEventos, Num, TarjetaDatos } from '@/components/ninos/eventos/partes'
import { PestanasAdmin } from '@/components/ninos/salones/pestanas-admin'
import { IndicadorEnVivo } from '@/components/estudiantes/vivo/indicador-en-vivo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { MetricasAtencion } from '@/components/ui/metricas-atencion'
import { PaginaSistema, SelectSistema } from '@/components/ui/sistema-diseno'
import type { Servicio, TurnoFila } from '@/lib/platform/ninos/checkin'
import { resumenSalon, type EnVivo } from '@/lib/platform/ninos/en-vivo'
import { conexionEstacion, type EstacionVista } from '@/lib/platform/ninos/impresion-vista'

import { SelectorServicio } from '../selector-servicio'
import { useRefrescoVisible } from '../use-refresco'
import { FilaAlerta, ListaActividad, TarjetaSalon } from './partes'

export interface EnVivoClientProps {
  /** Campuses where the caller configures some Niños area. */
  readonly campus: readonly { id: string; nombre: string }[]
  readonly campusId: string | null
  readonly turnos: TurnoFila[]
  readonly servicio: Servicio
  readonly datos: EnVivo | null
  /** The print stations of the campus. */
  readonly estaciones: readonly EstacionVista[]
  readonly errorLectura: string | null
}

type Filtro = 'llenos' | 'faltan' | 'esperados' | 'custodia'

const palabra = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios)

function urlEnVivo(campusId: string | null, s: Servicio): string {
  const q = new URLSearchParams()
  if (campusId) q.set('campus', campusId)
  if (s.turnoId) q.set('turno', s.turnoId)
  q.set('fecha', s.fecha)
  return `/ninos/en-vivo?${q.toString()}`
}

export function EnVivoClient({ campus, campusId, turnos, servicio, datos, estaciones, errorLectura }: EnVivoClientProps): ReactElement {
  const router = useRouter()
  const [filtro, setFiltro] = useState<Filtro | null>(null)
  // When the data was asked for, for «Actualizado hace…».
  const [leidoAt, setLeidoAt] = useState(() => Date.now())
  useRefrescoVisible(() => {
    router.refresh()
    setLeidoAt(Date.now())
  }, 30_000)

  const vistas = (datos?.salones ?? []).map((s) => ({ s, r: resumenSalon(s) }))
  const abiertos = vistas.filter((v) => v.s.abierto)
  const conCustodia = new Set((datos?.custodia ?? []).map((c) => c.salon))
  const cumple: Record<Filtro, (v: (typeof vistas)[number]) => boolean> = {
    llenos: (v) => v.r.estado === 'lleno',
    faltan: (v) => v.s.abierto && v.r.faltan > 0,
    esperados: (v) => v.s.esperados > 0,
    custodia: (v) => conCustodia.has(v.s.nombre),
  }
  const visibles = filtro ? vistas.filter(cumple[filtro]) : vistas
  const conRegla = abiertos.filter((v) => v.r.necesarios !== null)
  const llegaron = conRegla.reduce((a, v) => a + v.s.voluntariosLlegaron, 0)
  const necesarios = conRegla.reduce((a, v) => a + (v.r.necesarios ?? 0), 0)
  const adentro = datos?.totales.adentro ?? 0
  const esperados = datos?.totales.esperados ?? 0
  const sinConexion = estaciones.filter((e) => e.activa && conexionEstacion(e.ultimaConexion).estado !== 'conectada')
  const nombreCampus = campus.find((c) => c.id === campusId)?.nombre ?? ''

  const resumen = (
    <>
      {nombreCampus && <>{nombreCampus} · </>}
      <Num>{adentro}</Num> {palabra(adentro, 'niño', 'niños')} en <Num>{abiertos.length}</Num> {palabra(abiertos.length, 'salón', 'salones')} ·{' '}
      <Num>{esperados}</Num> en camino · <Num>{llegaron}</Num> de <Num>{necesarios}</Num> voluntarios
    </>
  )

  const cuerpo = (): ReactElement => {
    if (!campusId) return <EstadoVacioSistema icono={Radio} titulo="No hay campus para ver" subtitulo="El check-in en vivo se ve por campus, donde coordinas Niños." />
    if (!servicio.turnoId) return <EstadoVacioSistema icono={Radio} titulo="No hay servicios ese día" subtitulo="Elige otra fecha o crea el horario en Eventos." />
    if (errorLectura || !datos) return <EstadoVacioSistema icono={Radio} titulo="No se pudo cargar el check-in en vivo" subtitulo={errorLectura ?? ''} />
    const alertas = [
      ...datos.custodia.map((c) => <FilaAlerta key={`cu-${c.ninoId}`} tono="danger" titulo={`${c.nombre} · ${c.salon}`} detalle="Custodia: revisa la ficha antes de entregarlo." />),
      ...vistas
        .filter((v) => v.r.estado === 'lleno')
        .map((v) => <FilaAlerta key={`ll-${v.s.id}`} tono="warning" titulo={`${v.s.nombre} está lleno`} detalle="La mesa avisa y ofrece otro salón; si lo fuerzan, queda registrado." />),
      ...vistas
        .filter((v) => v.s.abierto && v.r.faltan > 0)
        .map((v) => (
          <FilaAlerta
            key={`vo-${v.s.id}`}
            tono="warning"
            titulo={`${v.s.nombre}: ${v.s.voluntariosLlegaron} ${palabra(v.s.voluntariosLlegaron, 'voluntario', 'voluntarios')} para ${v.s.adentro} ${palabra(v.s.adentro, 'niño', 'niños')}`}
            detalle={`Hacen falta ${v.r.necesarios} según la regla del salón y la planilla de Voluntarios.`}
          />
        )),
      ...sinConexion.map((e) => (
        <FilaAlerta
          key={`im-${e.id}`}
          tono="muted"
          titulo={`${e.nombre} sin conexión`}
          detalle="Sus etiquetas no salen hasta que vuelva; el código queda en pantalla."
          accion={
            <Link href={`/ninos/etiquetas?campus=${encodeURIComponent(campusId)}`} className="focus-ring rounded-sm text-xs font-medium text-brand-text hover:underline">
              Ver estaciones
            </Link>
          }
        />
      )),
    ]
    const metricas = [
      { id: 'llenos', etiqueta: 'Salones llenos', valor: vistas.filter(cumple.llenos).length, total: abiertos.length, pista: 'La mesa avisa y ofrece otro salón', tono: 'danger' as const },
      { id: 'faltan', etiqueta: 'Faltan voluntarios', valor: vistas.filter(cumple.faltan).length, total: abiertos.length, pista: 'Según la regla de cada salón', tono: 'warning' as const },
      { id: 'esperados', etiqueta: 'En camino', valor: esperados, pista: 'Pre-check desde la app', tono: 'info' as const },
      { id: 'custodia', etiqueta: 'Custodia', valor: datos.custodia.length, pista: 'Niños adentro con restricción', tono: 'danger' as const },
    ].map((m) => ({ ...m, activa: filtro === m.id }))

    return (
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="grid min-w-0 gap-4">
          <MetricasAtencion etiqueta="Qué necesita atención" metricas={metricas} onAlternar={(id) => setFiltro((f) => (f === id ? null : (id as Filtro)))} />
          {vistas.length === 0 ? (
            <EstadoVacioSistema icono={Radio} titulo="Este campus no tiene salones activos" subtitulo="Créalos en Salones de check-in." />
          ) : visibles.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Ningún salón con este filtro.</p>
          ) : (
            <ul aria-label="Salones" className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2.5">
              {visibles.map(({ s, r }) => (
                <li key={s.id} aria-label={s.nombre} className="min-w-0">
                  <TarjetaSalon
                    salon={s}
                    resumen={r}
                    href={`/ninos/salon?${new URLSearchParams({ turno: servicio.turnoId ?? '', fecha: servicio.fecha, salon: s.id }).toString()}`}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grid min-w-0 gap-4">
          <TarjetaDatos
            id="en-vivo-alertas"
            titulo={
              <>
                Alertas <span className="font-mono tabular-nums">{alertas.length}</span>
              </>
            }
          >
            {alertas.length === 0 ? <p className="px-3 py-3 text-[13px] text-muted-foreground">Nada pendiente.</p> : <ul className="divide-y divide-border/60">{alertas}</ul>}
          </TarjetaDatos>
          <TarjetaDatos id="en-vivo-llegadas" titulo="Llegadas">
            <ListaActividad vacio="Todavía no llegó nadie." filas={datos.llegadas.map((n) => ({ id: n.ninoId, texto: `${n.nombre} · ${n.salon}`, hora: n.hora }))} />
          </TarjetaDatos>
          <TarjetaDatos id="en-vivo-retiros" titulo="Retiros">
            <ListaActividad vacio="Nadie se retiró todavía." filas={datos.retiros.map((n) => ({ id: n.ninoId, texto: `${n.nombre} · ${n.salon}`, hora: n.hora }))} />
          </TarjetaDatos>
          <TarjetaDatos id="en-vivo-forzados" titulo="Ingresos con el salón lleno">
            <ListaActividad
              vacio="Ninguno."
              filas={datos.forzados.map((n) => ({ id: n.ninoId, texto: `${n.nombre} · ${n.salon} · lo autorizó ${n.forzadoPor}`, hora: n.hora }))}
            />
          </TarjetaDatos>
          <TarjetaDatos id="en-vivo-movimientos" titulo="Cambios de salón">
            <ListaActividad
              vacio="Ninguno."
              filas={datos.movimientos.map((m, i) => ({ id: `${m.ninoId}-${i}`, texto: `${m.nombre}: ${m.desde} → ${m.hacia}`, hora: m.hora }))}
            />
          </TarjetaDatos>
        </div>
      </div>
    )
  }

  return (
    <PaginaSistema breadcrumbs={<MigasEventos actual="En vivo" />}>
      <div className="grid min-w-0 gap-4 md:flex md:items-end md:justify-between">
        <EncabezadoEventos titulo="En vivo" testId="resumen-en-vivo" resumen={resumen} />
        {campus.length > 1 && (
          <div className="md:w-[min(100%,280px)]">
            <SelectSistema
              label="Campus"
              opciones={campus.map((c) => ({ valor: c.id, etiqueta: c.nombre }))}
              value={campusId ?? ''}
              onValueChange={(id) => router.push(`/ninos/en-vivo?campus=${encodeURIComponent(id)}`)}
            />
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <PestanasAdmin actual="en-vivo" campusId={campusId} />
        {datos && <IndicadorEnVivo actualizadoAt={leidoAt} oculto={false} fallo={Boolean(errorLectura)} className="text-xs" />}
      </div>

      {campusId && (
        <div className="md:max-w-md">
          <SelectorServicio idPrefijo="en-vivo" turnos={turnos} servicio={servicio} onCambiar={(s) => router.replace(urlEnVivo(campusId, s))} />
        </div>
      )}

      {cuerpo()}
    </PaginaSistema>
  )
}
