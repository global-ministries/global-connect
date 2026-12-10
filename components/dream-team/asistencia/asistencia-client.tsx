'use client'

/**
 * Dream Team › Asistencia — /dream-team/asistencia
 * (odd/tasks/dream-team-asistencia.md, T4, S2-S5), on the frame of the Niños
 * and Estudiantes volunteer planillas: crumbs «Dream Team / Asistencia», the
 * title with «N presentes · N justificados · N ausentes · N sin marcar», the
 * área · turno · fecha picker (dream_team_asistencia_marcables, newest first,
 * kept in the URL with `replace`), then one data region with a band per
 * sub-área («n/m» marcados) and a row per server: Justificado · Ausente and the
 * Presente circle, «Avisó en DPS» when DPS has a notice (it counts as
 * justificado). Marks are optimistic and roll back with the RPC's sentence; a
 * mark is only changed, never cleared. «Agregar a alguien que vino» adds an
 * active server of the área as Presente. Outside the window (the same day up to
 * 14 days after) the planilla is read-only. «Configurar» for who configures
 * some área.
 */
import { useRef, useState, type ReactElement } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ClipboardCheck, Plus, Settings, UsersRound } from 'lucide-react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { BandaSeccion, CLASE_ACCION_TEXTO, PieRegion, TablaPlanificacion } from '@/components/estudiantes/planificacion/region-datos'
import { EncabezadoEventos, Num } from '@/components/ninos/eventos/partes'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { BotonSistema, PaginaSistema, SelectSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { cargarPlanillaAsistencia, marcarAsistencia } from '@/lib/actions/dream-team-asistencia.actions'
import {
  agruparPorSubarea,
  claveMarcable,
  conMarca,
  contarAsistencia,
  etiquetaMarcable,
  RUTA_CONFIGURACION_ASISTENCIA,
  urlAsistencia,
  type EstadoAsistencia,
  type FilaAsistencia,
  type Marcable,
  type PlanillaAsistencia,
  type ServidorActivo,
} from '@/lib/platform/dream-team/asistencia'
import { cn } from '@/lib/utils'

import { AgregarExtra } from './agregar-extra'
import { FilaServidorAsistencia } from './fila-servidor'
import { MigasAsistencia } from './partes'

export interface AsistenciaClientProps {
  readonly marcables: readonly Marcable[]
  /** Today in Caracas (YYYY-MM-DD), for the date labels. */
  readonly hoy: string
  /** The área · turno · fecha of the URL, or the most recent. */
  readonly elegida: Marcable | null
  readonly planilla: PlanillaAsistencia | null
  /** The sentence of a failed first load. */
  readonly error: string | null
  readonly puedeConfigurar: boolean
}

const palabra = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios)

export function AsistenciaClient({
  marcables,
  hoy,
  elegida,
  planilla: planillaInicial,
  error: errorInicial,
  puedeConfigurar,
}: AsistenciaClientProps): ReactElement {
  const router = useRouter()
  const toast = useNotificaciones()
  const [actual, setActual] = useState<Marcable | null>(elegida)
  const [planilla, setPlanilla] = useState<PlanillaAsistencia | null>(planillaInicial)
  const [error, setError] = useState<string | null>(errorInicial)
  const [hoja, setHoja] = useState(false)
  // Only the latest load answers; per servicio, the last mark that touched it owns the rollback.
  const cargaRef = useRef(0)
  const versionRef = useRef(0)
  const duenoRef = useRef(new Map<string, number>())

  const conCampus = new Set(marcables.map((m) => m.campusId)).size > 1
  const filas = planilla?.servidores ?? []
  const conteo = contarAsistencia(filas)
  const grupos = agruparPorSubarea(filas)
  const editable = planilla?.editable === true

  async function cargar(m: Marcable) {
    const carga = ++cargaRef.current
    const r = await cargarPlanillaAsistencia({ equipoId: m.equipoId, turnoId: m.turnoId, fecha: m.fecha })
    if (carga !== cargaRef.current) return
    if (r.ok) {
      setPlanilla(r.data)
      setError(null)
    } else {
      setPlanilla(null)
      setError(r.message)
    }
  }

  function cambiar(clave: string) {
    const m = marcables.find((x) => claveMarcable(x) === clave)
    if (!m) return
    setActual(m)
    setPlanilla(null)
    setError(null)
    router.replace(urlAsistencia(m), { scroll: false })
    void cargar(m)
  }

  function ponerFila(servicioId: string, cambio: (f: FilaAsistencia) => FilaAsistencia) {
    setPlanilla((p) => p && { ...p, servidores: p.servidores.map((s) => (s.servicioId === servicioId ? cambio(s) : s)) })
  }

  async function marcar(f: FilaAsistencia, estado: EstadoAsistencia) {
    if (!actual || f.estado === estado) return
    const version = ++versionRef.current
    duenoRef.current.set(f.servicioId, version)
    ponerFila(f.servicioId, (s) => conMarca(s, estado, new Date().toISOString()))
    const r = await marcarAsistencia({ equipoId: actual.equipoId, turnoId: actual.turnoId, fecha: actual.fecha, servicioId: f.servicioId, estado })
    if (duenoRef.current.get(f.servicioId) !== version) return
    if (r.ok) {
      ponerFila(f.servicioId, (s) => ({ ...s, marcadoAt: r.data.marcadoAt }))
    } else {
      ponerFila(f.servicioId, () => f)
      toast.error(r.message)
    }
  }

  async function agregarExtra(servidor: ServidorActivo) {
    if (!actual) return
    const r = await marcarAsistencia({
      equipoId: actual.equipoId,
      turnoId: actual.turnoId,
      fecha: actual.fecha,
      servicioId: servidor.servicioId,
      estado: 'presente',
    })
    if (!r.ok) {
      toast.error(r.message)
      return
    }
    // The extra comes back from the planilla with its sub-área, as one more row.
    void cargar(actual)
  }

  const resumen = planilla ? (
    <>
      <Num>{conteo.presentes}</Num> {palabra(conteo.presentes, 'presente', 'presentes')} · <Num>{conteo.justificados}</Num>{' '}
      {palabra(conteo.justificados, 'justificado', 'justificados')} · <Num>{conteo.ausentes}</Num> {palabra(conteo.ausentes, 'ausente', 'ausentes')} ·{' '}
      <Num>{conteo.sinMarcar}</Num> sin marcar
    </>
  ) : (
    'Marca quién sirvió en cada turno de tu área.'
  )

  // In the content, not the header actions: the desktop header is hidden on phones.
  const configurar = puedeConfigurar ? (
    <BotonSistema asChild variante="outline" icono={Settings}>
      <Link href={actual ? `${RUTA_CONFIGURACION_ASISTENCIA}?area=${encodeURIComponent(actual.equipoId)}` : RUTA_CONFIGURACION_ASISTENCIA}>Configurar</Link>
    </BotonSistema>
  ) : null

  function region(): ReactElement | null {
    if (!planilla) return null
    if (filas.length === 0) {
      return (
        <EstadoVacioSistema
          icono={UsersRound}
          titulo="Nadie esperado en este turno"
          subtitulo={
            editable
              ? 'A nadie del área le toca este turno ese día. Si alguien vino, agrégalo con «Agregar a alguien que vino».'
              : 'A nadie del área le tocaba este turno ese día.'
          }
        />
      )
    }
    return (
      <TablaPlanificacion>
        {grupos.map((g) => {
          const id = `asistencia-subarea-${g.id}`
          const marcados = g.filas.filter((f) => f.estadoEfectivo !== null).length
          return (
            <section key={g.id} aria-labelledby={id}>
              <BandaSeccion id={id} titulo={g.nombre} cuenta={`${marcados}/${g.filas.length}`} pista={<span className="sr-only">marcados</span>} />
              <ul aria-label={`Servidores de ${g.nombre}`}>
                {g.filas.map((f) => (
                  <FilaServidorAsistencia key={f.servicioId} fila={f} editable={editable} onMarcar={(x, e) => void marcar(x, e)} />
                ))}
              </ul>
            </section>
          )
        })}
      </TablaPlanificacion>
    )
  }

  return (
    <PaginaSistema breadcrumbs={<MigasAsistencia />} className="pb-28 md:pb-0">
      <div className="grid min-w-0 gap-4 md:flex md:items-end md:justify-between">
        <EncabezadoEventos titulo="Asistencia" testId="resumen-asistencia" resumen={resumen} />
        {(marcables.length > 0 || configurar) && (
          <div className="flex min-w-0 items-end gap-2 md:w-[min(100%,560px)]">
            {marcables.length > 0 && (
              <div className="min-w-0 flex-1">
                <SelectSistema
                  id="asistencia-turno"
                  label="Turno"
                  opciones={marcables.map((m) => ({ valor: claveMarcable(m), etiqueta: etiquetaMarcable(m, hoy, conCampus) }))}
                  value={actual ? claveMarcable(actual) : ''}
                  onValueChange={cambiar}
                />
              </div>
            )}
            {configurar}
          </div>
        )}
      </div>

      {marcables.length === 0 && (
        <EstadoVacioSistema
          icono={ClipboardCheck}
          titulo="No tienes turnos para pasar asistencia"
          subtitulo="Aquí aparecen los turnos de tus áreas de hoy y de los últimos 14 días, cuando tienen servidores asignados."
        />
      )}

      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}

      {actual && !planilla && !error && (
        <div className="space-y-2 rounded-md border border-border bg-card p-3">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonSistema key={i} alto="44px" />
          ))}
        </div>
      )}

      {planilla && (
        <div className="min-w-0 space-y-3">
          {!editable && (
            <AvisoFormulario>Esta planilla es de solo lectura. La asistencia se pasa el mismo día y hasta 14 días después.</AvisoFormulario>
          )}
          {region()}
          {editable && actual && (
            <button type="button" aria-haspopup="dialog" onClick={() => setHoja(true)} className={cn(CLASE_ACCION_TEXTO, 'min-h-14 w-full justify-start px-4 md:min-h-11')}>
              <Plus aria-hidden="true" className="size-4" />
              Agregar a alguien que vino
            </button>
          )}
          {editable && (
            <PieRegion>
              <span>Se guarda al tocar la marca. Si te equivocaste, toca otra para cambiarla.</span>
            </PieRegion>
          )}
        </div>
      )}

      {actual && (
        <AgregarExtra abierto={hoja} onCambioAbierto={setHoja} equipoId={actual.equipoId} filas={filas} onAgregar={(s) => void agregarExtra(s)} />
      )}
    </PaginaSistema>
  )
}
