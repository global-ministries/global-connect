'use client'

/**
 * The director's inbox of teen registrations made by parents
 * (/estudiantes/solicitudes-padres; odd/tasks/mis-hijos-unificado.md, T3, S3,
 * L5). A list of the pending requests (ListaResponsiva) and one detail panel
 * per request (DetalleResponsivo) with the teen's data, who asked and, when
 * someone in Estudiantes has the same name and birth date, the choice between
 * linking that student and creating a new one ("Posible coincidencia"). A new
 * student may join one of the groups of the request's campus and ámbito as
 * visitante; a rejection needs a motivo. When the parent matches a custody
 * restriction of a match (H1), linking and creating are disabled and only the
 * rejection is left. The database checks every decision again
 * (lib/actions/estudiantes-registro-padre.actions.ts).
 */
import { useId, useState, type FormEvent, type ReactElement, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Inbox } from 'lucide-react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { ListaResponsiva, type ColumnaLista } from '@/components/ui/lista-responsiva'
import { BadgeSistema, BotonSistema, PaginaSistema, SelectSistema, TextareaSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { decidirSolicitudPadre, type SolicitudPadre } from '@/lib/actions/estudiantes-registro-padre.actions'

export interface SolicitudesPadresClientProps {
  readonly solicitudes: readonly SolicitudPadre[]
  /** The load failed (the list is empty then). */
  readonly error: string | null
}

const COLUMNAS: readonly ColumnaLista[] = [
  { id: 'estudiante', titulo: 'Estudiante', ancho: 'minmax(0,1.4fr)' },
  { id: 'solicitante', titulo: 'Solicitado por', ancho: 'minmax(0,1.2fr)' },
  { id: 'alcance', titulo: 'Campus · Ámbito', ancho: 'minmax(0,1fr)', ocultarEnTablet: true },
  { id: 'recibida', titulo: 'Recibida', ancho: '120px' },
]

const SIN_GRUPO = ''
const CREAR = 'crear'
const MAX_MOTIVO = 500

const nombreCompleto = (p: { nombre: string; apellido: string }) => `${p.nombre} ${p.apellido}`.trim()
const parentesco = (s: SolicitudPadre) => (s.tipoRelacion === 'tutor' ? 'Tutor' : 'Padre')
const restringida = (s: SolicitudPadre) => s.coincidencias.some((c) => c.restringido)

function fecha(iso: string | null): string {
  if (!iso) return '—'
  const dia = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  return Number.isNaN(dia.getTime()) ? '—' : dia.toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' })
}

function Dato({ etiqueta, valor }: { readonly etiqueta: string; readonly valor: string }): ReactElement {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted-foreground">{etiqueta}</dt>
      <dd className="truncate text-[15px] text-foreground">{valor}</dd>
    </div>
  )
}

function Seccion({ titulo, children }: { readonly titulo: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="grid gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">{titulo}</h3>
      {children}
    </section>
  )
}

interface PanelSolicitudProps {
  readonly solicitud: SolicitudPadre
  readonly onCerrar: () => void
  readonly onDecidida: () => void
}

function PanelSolicitud({ solicitud, onCerrar, onDecidida }: PanelSolicitudProps): ReactElement {
  const id = useId()
  const formulario = `${id}-decision`
  const toast = useNotificaciones()
  const conCoincidencias = solicitud.coincidencias.length > 0
  const conRestriccion = restringida(solicitud)
  // With a possible match the director chooses explicitly; otherwise it is a new student.
  const [eleccion, setEleccion] = useState<string | null>(conCoincidencias ? null : CREAR)
  const [grupo, setGrupo] = useState(SIN_GRUPO)
  const [rechazando, setRechazando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [errorMotivo, setErrorMotivo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const nombre = nombreCompleto(solicitud)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    setError(null)
    let decision: Parameters<typeof decidirSolicitudPadre>[0]
    if (rechazando) {
      const limpio = motivo.trim()
      if (!limpio) {
        setErrorMotivo('Escribe el motivo del rechazo.')
        return
      }
      decision = { solicitudId: solicitud.id, decision: 'rechazar', motivo: limpio }
    } else if (eleccion === null) {
      setError('Elige si es el mismo estudiante o uno nuevo.')
      return
    } else if (eleccion === CREAR) {
      decision = { solicitudId: solicitud.id, decision: 'crear', grupoId: grupo || null }
    } else {
      decision = { solicitudId: solicitud.id, decision: 'vincular', existenteId: eleccion }
    }

    setEnviando(true)
    const resultado = await decidirSolicitudPadre(decision)
    setEnviando(false)
    if (!resultado.ok) {
      setError(resultado.message)
      return
    }
    if (resultado.data.estado === 'rechazada') toast.success(`Solicitud de ${nombre} rechazada.`)
    else if (resultado.data.creado) toast.success(`Se registró a ${nombre} en Estudiantes.`)
    else toast.success(`Se vinculó a ${nombre} con su padre o tutor.`)
    onDecidida()
  }

  const pie = rechazando ? (
    <>
      <BotonSistema type="button" variante="outline" onClick={() => setRechazando(false)} disabled={enviando}>
        Volver
      </BotonSistema>
      <BotonSistema type="submit" form={formulario} variante="peligro" cargando={enviando}>
        Confirmar rechazo
      </BotonSistema>
    </>
  ) : (
    <>
      <BotonSistema type="button" variante="outline" onClick={() => setRechazando(true)} disabled={enviando}>
        Rechazar
      </BotonSistema>
      <BotonSistema type="submit" form={formulario} cargando={enviando} disabled={conRestriccion}>
        Aprobar
      </BotonSistema>
    </>
  )

  return (
    <DetalleResponsivo
      abierto
      onCambioAbierto={(abierto) => {
        if (!abierto) onCerrar()
      }}
      titulo={nombre}
      descripcion={`${solicitud.anioEtiqueta} · ${solicitud.campus} · ${solicitud.ambito}`}
      pie={pie}
    >
      <form id={formulario} onSubmit={enviar} noValidate className="grid gap-6">
        <Seccion titulo="Datos del estudiante">
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
            <Dato etiqueta="Fecha de nacimiento" valor={fecha(solicitud.fechaNacimiento)} />
            <Dato etiqueta="Género" valor={solicitud.genero || '—'} />
            <Dato etiqueta="Año escolar" valor={solicitud.anioEtiqueta || '—'} />
            <Dato etiqueta="Teléfono" valor={solicitud.telefono ?? '—'} />
            <Dato etiqueta="Cédula" valor={solicitud.cedula ?? '—'} />
          </dl>
        </Seccion>

        <Seccion titulo="Solicitado por">
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
            <Dato etiqueta={parentesco(solicitud)} valor={nombreCompleto(solicitud.solicitante)} />
            <Dato etiqueta="Teléfono" valor={solicitud.solicitante.telefono ?? '—'} />
            <Dato etiqueta="Recibida" valor={fecha(solicitud.recibidaAt)} />
          </dl>
        </Seccion>

        {rechazando ? (
          <TextareaSistema
            label="Motivo del rechazo"
            filas={4}
            maxLength={MAX_MOTIVO}
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value)
              if (errorMotivo) setErrorMotivo(null)
            }}
            error={errorMotivo ?? undefined}
          />
        ) : (
          <>
            {conRestriccion && (
              <AvisoFormulario tono="error">
                {`${nombreCompleto(solicitud.solicitante)} coincide con una restricción de custodia de ${solicitud.coincidencias
                  .filter((c) => c.restringido)
                  .map(nombreCompleto)
                  .join(', ')}. No se puede vincular ni crear un estudiante nuevo; solo puedes rechazar la solicitud.`}
              </AvisoFormulario>
            )}
            {conCoincidencias && (
              <Seccion titulo="Posible coincidencia">
                <p className="text-[13px] text-muted-foreground">
                  Ya hay en Estudiantes alguien con el mismo nombre y fecha de nacimiento. El padre o tutor no lo sabe; elige si es la misma persona.
                </p>
                <fieldset className="grid gap-1">
                  <legend className="sr-only">¿Es el mismo estudiante?</legend>
                  {solicitud.coincidencias.map((c) => (
                    <label key={c.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl py-1.5 touch-manipulation">
                      <input
                        type="radio"
                        name={`${id}-eleccion`}
                        value={c.id}
                        checked={eleccion === c.id}
                        disabled={conRestriccion}
                        onChange={() => setEleccion(c.id)}
                        className="focus-ring mt-0.5 size-5 shrink-0 accent-[var(--brand-strong)]"
                      />
                      <span className="min-w-0 text-[15px]">
                        Vincular a {nombreCompleto(c)}
                        <span className="block text-[13px] text-muted-foreground">
                          {fecha(c.fechaNacimiento)} · {c.grupo ?? 'Sin grupo'} · {c.tienePadreOTutor ? 'Ya tiene padre o tutor vinculado' : 'Sin padre o tutor vinculado'}
                        </span>
                      </span>
                    </label>
                  ))}
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl py-1.5 touch-manipulation">
                    <input
                      type="radio"
                      name={`${id}-eleccion`}
                      value={CREAR}
                      checked={eleccion === CREAR}
                      disabled={conRestriccion}
                      onChange={() => setEleccion(CREAR)}
                      className="focus-ring mt-0.5 size-5 shrink-0 accent-[var(--brand-strong)]"
                    />
                    <span className="min-w-0 text-[15px]">
                      Crear un estudiante nuevo
                      <span className="block text-[13px] text-muted-foreground">Es otra persona con el mismo nombre.</span>
                    </span>
                  </label>
                </fieldset>
              </Seccion>
            )}
            {eleccion === CREAR && (
              <SelectSistema
                label="Agregar a un grupo (opcional)"
                value={grupo}
                onValueChange={setGrupo}
                opciones={[
                  { valor: SIN_GRUPO, etiqueta: 'Sin grupo por ahora' },
                  ...solicitud.grupos.map((g) => ({ valor: g.id, etiqueta: g.subarea ? `${g.nombre} · ${g.subarea}` : g.nombre })),
                ]}
              />
            )}
          </>
        )}

        {error && <AvisoFormulario tono="error">{error}</AvisoFormulario>}
      </form>
    </DetalleResponsivo>
  )
}

export function SolicitudesPadresClient({ solicitudes, error }: SolicitudesPadresClientProps): ReactElement {
  const router = useRouter()
  const [abiertaId, setAbiertaId] = useState<string | null>(null)
  const abierta = solicitudes.find((s) => s.id === abiertaId) ?? null
  const total = solicitudes.length

  return (
    <PaginaSistema
      titulo="Solicitudes de padres"
      descripcion={total === 1 ? '1 solicitud por decidir' : `${total} solicitudes por decidir`}
    >
      {error && <AvisoFormulario tono="error">{error}</AvisoFormulario>}
      <ListaResponsiva
        etiqueta="Solicitudes de padres"
        columnas={COLUMNAS}
        filas={solicitudes}
        claveFila={(s) => s.id}
        etiquetaFila={(s) => `Abrir la solicitud de ${nombreCompleto(s)}`}
        onAbrirFila={(s) => setAbiertaId(s.id)}
        renderCelda={(s, columna) => {
          if (columna === 'estudiante') {
            return (
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium">{nombreCompleto(s)}</span>
                {s.coincidencias.length > 0 && (
                  <BadgeSistema variante="warning" tamaño="sm" className="shrink-0">
                    Posible coincidencia
                  </BadgeSistema>
                )}
                {restringida(s) && (
                  <BadgeSistema variante="error" tamaño="sm" className="shrink-0">
                    Restricción de custodia
                  </BadgeSistema>
                )}
              </span>
            )
          }
          if (columna === 'solicitante') return <span className="block truncate">{`${nombreCompleto(s.solicitante)} · ${parentesco(s)}`}</span>
          if (columna === 'alcance') return <span className="block truncate">{`${s.campus} · ${s.ambito}`}</span>
          return <span className="font-mono tabular-nums text-muted-foreground">{fecha(s.recibidaAt)}</span>
        }}
        renderFilaMovil={(s) => ({
          titulo: nombreCompleto(s),
          subtitulo: `${nombreCompleto(s.solicitante)} · ${parentesco(s)}`,
          insignias:
            s.coincidencias.length > 0 ? (
              <>
                <BadgeSistema variante="warning" tamaño="sm">
                  Posible coincidencia
                </BadgeSistema>
                {restringida(s) && (
                  <BadgeSistema variante="error" tamaño="sm">
                    Restricción de custodia
                  </BadgeSistema>
                )}
              </>
            ) : undefined,
        })}
        vacio={<EstadoVacioSistema icono={Inbox} titulo="No hay solicitudes por decidir" subtitulo="Aquí llegan los registros de adolescentes que hacen sus padres." />}
      />
      {abierta && (
        <PanelSolicitud
          key={abierta.id}
          solicitud={abierta}
          onCerrar={() => setAbiertaId(null)}
          onDecidida={() => {
            setAbiertaId(null)
            router.refresh()
          }}
        />
      )}
    </PaginaSistema>
  )
}
