'use client'

/**
 * /dream-team/interesados (odd/tasks/recien-llegados.md T4, S5): the
 * «Quiero servir» requests the caller handles (interes_servir_bandeja). The
 * Dream Team director sends each new one to DPS, Estudiantes or Niños; the
 * leaders of that ministry mark it «Contactado» or close it (the director may
 * too, and may close a new one). Pills «Por atender» (what waits for the
 * caller, the home's «Para responder» count) and «Todas»; ListaResponsiva
 * (Persona · Áreas · Estado · Recibida) and one detail panel per request with
 * contact, áreas, comment and the actions accionesSolicitud allows. The
 * database checks every action again.
 */
import { useState, type ReactElement } from 'react'
import { useRouter } from 'next/navigation'
import { HandHeart } from 'lucide-react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { ListaResponsiva, type ColumnaLista } from '@/components/ui/lista-responsiva'
import { GrupoPastillas, PastillaFiltro } from '@/components/ui/PastillasFiltro'
import { PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import { BotonSistema, PaginaSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { cerrarInteresServir, enviarInteresServir, marcarContactadoInteresServir, type ResultadoInteres } from '@/lib/actions/interes.actions'
import {
  accionesSolicitud,
  DESTINOS_SERVIR,
  esPorAtender,
  NOMBRE_DESTINO,
  porAtenderServir,
  type BandejaServir,
  type DestinoServir,
  type SolicitudServir,
} from '@/lib/platform/interes/servir'

import { Dato, DatosContacto, fechaCorta, nombreCompleto, SeccionDetalle } from './partes-interes'

export interface InteresadosServirClientProps {
  readonly bandeja: BandejaServir
  readonly error: string | null
}

const COLUMNAS: readonly ColumnaLista[] = [
  { id: 'persona', titulo: 'Persona', ancho: 'minmax(0,1.2fr)' },
  { id: 'areas', titulo: 'Áreas', ancho: 'minmax(0,1.4fr)', ocultarEnTablet: true },
  { id: 'estado', titulo: 'Estado', ancho: 'minmax(0,1fr)' },
  { id: 'recibida', titulo: 'Recibida', ancho: '120px' },
]

function estado(s: SolicitudServir): { etiqueta: string; tono: TonoEstado } {
  const destino = s.destino ? NOMBRE_DESTINO[s.destino] : null
  if (s.estado === 'nuevo') return { etiqueta: 'Nueva', tono: 'warning' }
  if (s.estado === 'enviado') return { etiqueta: `Enviada a ${destino}`, tono: 'info' }
  if (s.estado === 'contactado') return { etiqueta: `Contactada${destino ? ` por ${destino}` : ''}`, tono: 'success' }
  return { etiqueta: 'Cerrada', tono: 'muted' }
}

const listaAreas = (s: SolicitudServir) => s.areas.map((a) => a.nombre).join(', ') || '—'

type Accion = { tipo: 'enviar'; destino: DestinoServir } | { tipo: 'contactado' } | { tipo: 'cerrar' }

interface PanelProps {
  readonly bandeja: BandejaServir
  readonly solicitud: SolicitudServir
  readonly onCerrar: () => void
  readonly onHecho: () => void
}

function PanelSolicitud({ bandeja, solicitud: s, onCerrar, onHecho }: PanelProps): ReactElement {
  const toast = useNotificaciones()
  const [enviando, setEnviando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const nombre = nombreCompleto(s.persona)
  const acciones = accionesSolicitud(bandeja, s)

  async function hacer(accion: Accion) {
    if (enviando) return
    const clave = accion.tipo === 'enviar' ? accion.destino : accion.tipo
    setError(null)
    setEnviando(clave)
    let r: ResultadoInteres<null>
    if (accion.tipo === 'enviar') r = await enviarInteresServir({ id: s.id, destino: accion.destino })
    else if (accion.tipo === 'contactado') r = await marcarContactadoInteresServir(s.id)
    else r = await cerrarInteresServir(s.id)
    setEnviando(null)
    if (!r.ok) {
      setError(r.message)
      return
    }
    if (accion.tipo === 'enviar') toast.success(`Enviada a ${NOMBRE_DESTINO[accion.destino]}.`)
    else if (accion.tipo === 'contactado') toast.success(`${nombre} quedó como contactada.`)
    else toast.success('Solicitud cerrada.')
    onHecho()
  }

  const pie =
    acciones.cerrar || acciones.contactado ? (
      <>
        {acciones.cerrar && (
          <BotonSistema type="button" variante="outline" cargando={enviando === 'cerrar'} disabled={enviando !== null} onClick={() => void hacer({ tipo: 'cerrar' })}>
            Cerrar solicitud
          </BotonSistema>
        )}
        {acciones.contactado && (
          <BotonSistema type="button" cargando={enviando === 'contactado'} disabled={enviando !== null} onClick={() => void hacer({ tipo: 'contactado' })}>
            Contactado
          </BotonSistema>
        )}
      </>
    ) : undefined

  return (
    <DetalleResponsivo
      abierto
      onCambioAbierto={(abierto) => {
        if (!abierto) onCerrar()
      }}
      titulo={nombre}
      descripcion={`Recibida el ${fechaCorta(s.creadoAt)} · ${estado(s).etiqueta}`}
      pie={pie}
    >
      <div className="grid gap-6">
        <SeccionDetalle titulo="Contacto">
          <DatosContacto telefono={s.persona.telefono} email={s.persona.email} />
        </SeccionDetalle>
        <SeccionDetalle titulo="Quiere servir en">
          <ul className="grid gap-1">
            {s.areas.map((a) => (
              <li key={a.id} className="text-[15px] text-foreground">
                {a.nombre}
                {a.destino && <span className="text-muted-foreground"> · {NOMBRE_DESTINO[a.destino]}</span>}
              </li>
            ))}
          </ul>
          {s.comentario && (
            <dl>
              <Dato etiqueta="Comentario">
                <span className="whitespace-normal">{s.comentario}</span>
              </Dato>
            </dl>
          )}
        </SeccionDetalle>
        {acciones.enviar && (
          <SeccionDetalle titulo="Enviar para que la contacten">
            <div className="grid gap-2 sm:grid-cols-3">
              {DESTINOS_SERVIR.map((d) => (
                <BotonSistema
                  key={d}
                  type="button"
                  variante="outline"
                  cargando={enviando === d}
                  disabled={enviando !== null}
                  onClick={() => void hacer({ tipo: 'enviar', destino: d })}
                >
                  Enviar a {NOMBRE_DESTINO[d]}
                </BotonSistema>
              ))}
            </div>
          </SeccionDetalle>
        )}
        {error && <AvisoFormulario tono="error">{error}</AvisoFormulario>}
      </div>
    </DetalleResponsivo>
  )
}

export function InteresadosServirClient({ bandeja, error }: InteresadosServirClientProps): ReactElement {
  const router = useRouter()
  const [todas, setTodas] = useState(false)
  const [abiertaId, setAbiertaId] = useState<string | null>(null)
  const porAtender = porAtenderServir(bandeja)
  const filas = todas ? bandeja.solicitudes : bandeja.solicitudes.filter((s) => esPorAtender(bandeja, s))
  const abierta = bandeja.solicitudes.find((s) => s.id === abiertaId) ?? null

  return (
    <PaginaSistema titulo="Interesados en servir" descripcion={porAtender === 1 ? '1 solicitud por atender' : `${porAtender} solicitudes por atender`}>
      {error && <AvisoFormulario tono="error">{error}</AvisoFormulario>}
      <GrupoPastillas etiqueta="Filtrar solicitudes">
        <PastillaFiltro etiqueta="Por atender" cantidad={porAtender} activa={!todas} onClick={() => setTodas(false)} />
        <PastillaFiltro etiqueta="Todas" cantidad={bandeja.solicitudes.length} activa={todas} onClick={() => setTodas(true)} />
      </GrupoPastillas>
      <ListaResponsiva
        etiqueta="Interesados en servir"
        columnas={COLUMNAS}
        filas={filas}
        claveFila={(s) => s.id}
        etiquetaFila={(s) => `Abrir la solicitud de ${nombreCompleto(s.persona)}`}
        onAbrirFila={(s) => setAbiertaId(s.id)}
        renderCelda={(s, columna) => {
          if (columna === 'persona') return <span className="block truncate font-medium">{nombreCompleto(s.persona)}</span>
          if (columna === 'areas') return <span className="block truncate text-muted-foreground">{listaAreas(s)}</span>
          if (columna === 'estado') return <PuntoEstado tono={estado(s).tono} etiqueta={estado(s).etiqueta} />
          return <span className="font-mono tabular-nums text-muted-foreground">{fechaCorta(s.creadoAt)}</span>
        }}
        renderFilaMovil={(s) => ({
          titulo: nombreCompleto(s.persona),
          subtitulo: listaAreas(s),
          meta: <PuntoEstado tono={estado(s).tono} etiqueta={estado(s).etiqueta} />,
        })}
        vacio={
          <EstadoVacioSistema
            icono={HandHeart}
            titulo={todas ? 'No hay solicitudes abiertas' : 'No hay solicitudes por atender'}
            subtitulo="Aquí llegan quienes eligen «Quiero servir» desde Inicio."
          />
        }
      />
      {abierta && (
        <PanelSolicitud
          key={abierta.id}
          bandeja={bandeja}
          solicitud={abierta}
          onCerrar={() => setAbiertaId(null)}
          onHecho={() => {
            setAbiertaId(null)
            router.refresh()
          }}
        />
      )}
    </PaginaSistema>
  )
}
