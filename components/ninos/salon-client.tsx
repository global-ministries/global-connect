'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'

import { EncabezadoEventos, MigasEventos, TarjetaDatos } from '@/components/ninos/eventos/partes'
import { ControlSegmentado } from '@/components/ui/control-segmentado'
import { SkeletonLista } from '@/components/ui/estado-vacio-sistema'
import { PaginaSistema, SelectSistema } from '@/components/ui/sistema-diseno'
import type { Servicio, TurnoFila } from '@/lib/platform/ninos/checkin'
import { fechaCorta } from '@/lib/platform/ninos/eventos'
import { leerLlamadosSalon, type LlamadosSalon } from '@/lib/platform/ninos/llamados'
import { leerMisHijosEnSalon } from '@/lib/platform/ninos/mis-hijos-visita'
import type { FilaLista } from '@/lib/platform/ninos/salon'
import {
  cargarEstadoSalon,
  opcionesPestanas,
  textoEsperado,
  textoRetiradoSalon,
  type EstadoSalon,
  type Pestana,
} from '@/lib/platform/ninos/salon-estados'
import { cargarSalonVoluntarios, type SalonVoluntarios } from '@/lib/platform/ninos/salon-voluntarios'
import { createClient } from '@/lib/supabase/client'

import { useCustodia } from './custodia/use-custodia'
import { RetiroPanel } from './retiro-panel'
import { HojaNino, type SeleccionSalon } from './salon/hoja-nino'
import { ListaAqui } from './salon/lista-aqui'
import { ListaEstado } from './salon/lista-estado'
import { resumenSalon, VeredictoVoluntarios, VoluntariosSalon } from './salon/voluntarios-salon'
import { SelectorServicio } from './selector-servicio'
import { useRefrescoVisible } from './use-refresco'

export type SalonOpcion = { id: string; nombre: string }

type Props = {
  salones: SalonOpcion[]
  turnos: TurnoFila[]
  servicio: Servicio
  salonId: string | null
  /** Check-out is offered only to whoever may operate (Anfitriones, coordinators, admin). */
  puedeOperar: boolean
}

function urlSalon(s: Servicio, salonId: string | null): string {
  return `/ninos/salon?turno=${encodeURIComponent(s.turnoId ?? '')}&fecha=${s.fecha}&salon=${encodeURIComponent(salonId ?? '')}`
}

/**
 * Live list of one room: Esperados · Aquí · Retirados (T2b of
 * odd/tasks/ninos-checkin-pco.md, artboard 06-salon-celular) with a sheet per
 * child (move to another salón, pickup, «Llegó»), the volunteers of today and
 * check-out for operators. Without ninos_salon_estado it is the Aquí list as
 * before. A child with an active custody restriction carries the «Custodia»
 * icon and its sheet says who not to hand over to (T2e, S9.2).
 *
 * T5a (S11): the planning frame of Eventos / Salones / Etiquetas —
 * `PaginaSistema` with «Niños / Salón», the date and horario above the salón
 * name (24px `h1`, `TituloGrande` on phones), the summary «14/18 niños · 3
 * voluntarios» with the volunteers verdict and the capacity bar, then the
 * service pickers. Phones and tablets stack volunteers, the lists and the
 * pickup; from lg the lists take the main column and the volunteers and the
 * pickup the side column. No primary action, so no `BotonFlotante`.
 */
export function SalonClient({ salones, turnos, servicio: servicioInicial, salonId: salonInicial, puedeOperar }: Props) {
  const router = useRouter()
  const [servicio, setServicio] = useState<Servicio>(servicioInicial)
  const [salonId, setSalonId] = useState<string | null>(salonInicial)
  const [filas, setFilas] = useState<FilaLista[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Today's volunteers of the room (read-only); null hides the block, as before T2c.
  const [voluntarios, setVoluntarios] = useState<SalonVoluntarios | null>(null)
  // Esperados, Retirados, moves and destinations; null shows only Aquí, as before T2b.
  const [estado, setEstado] = useState<EstadoSalon | null>(null)
  const [pestana, setPestana] = useState<Pestana>('aqui')
  const [seleccion, setSeleccion] = useState<SeleccionSalon | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // «Tu hijo está en este salón» (odd/tasks/mis-hijos-unificado.md T4, S7): the caller's own children here.
  const [misHijos, setMisHijos] = useState<ReadonlySet<string>>(() => new Set())
  // «Llamar al padre» (T5, S6): today's check-ins of the room and their open calls, by child.
  const [llamados, setLlamados] = useState<LlamadosSalon>({})

  const cargar = useCallback(async () => {
    if (!servicio.turnoId || !salonId) return
    const cliente = createClient()
    const [{ data, error: err }, datosVoluntarios, datosEstado, idsMisHijos, datosLlamados] = await Promise.all([
      cliente.rpc('ninos_lista_salon', {
        p_salon_id: salonId,
        p_fecha: servicio.fecha,
        p_turno_id: servicio.turnoId,
      }),
      cargarSalonVoluntarios(cliente, salonId, servicio.turnoId, servicio.fecha),
      cargarEstadoSalon(cliente, salonId, servicio.turnoId, servicio.fecha),
      leerMisHijosEnSalon(cliente, salonId, servicio.fecha),
      leerLlamadosSalon(cliente, salonId),
    ])
    setVoluntarios(datosVoluntarios)
    setEstado(datosEstado)
    setMisHijos(idsMisHijos)
    setLlamados(datosLlamados)
    if (err) {
      setError('No se pudo cargar la lista del salón.')
      return
    }
    setError(null)
    setFilas((data ?? []) as FilaLista[])
  }, [servicio, salonId])

  useEffect(() => {
    // Fetch on mount and on service/room change; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar()
  }, [cargar])
  useRefrescoVisible(() => void cargar())

  function cambiar(s: Servicio, salon: string | null) {
    setServicio(s)
    setSalonId(salon)
    setFilas(null)
    setVoluntarios(null)
    setEstado(null)
    setMisHijos(new Set())
    setLlamados({})
    setSeleccion(null)
    setAviso(null)
    router.replace(urlSalon(s, salon))
  }

  function hecho(mensaje: string) {
    setSeleccion(null)
    setAviso(mensaje)
    void cargar()
  }

  /** «Retirar» from the sheet: the pickup by code of this screen, focused. */
  function retirar(f: FilaLista) {
    setSeleccion(null)
    setAviso(`Escribe el código ${f.codigo} en Retiro y elige quién retira a ${f.nombre}.`)
    // After the sheet gives the focus back, move it to the code field.
    window.setTimeout(() => {
      const campo = document.getElementById('retiro-codigo')
      campo?.scrollIntoView?.({ block: 'center' })
      campo?.focus()
    }, 0)
  }

  const idsCustodia = useMemo(
    () => [...(filas ?? []).map((f) => f.nino_id), ...(estado?.esperados ?? []).map((f) => f.nino_id)],
    [filas, estado],
  )
  const custodia = useCustodia(idsCustodia)

  const nombreSalon = salones.find((s) => s.id === salonId)?.nombre
  const turno = turnos.find((t) => t.id === servicio.turnoId)
  const fechaTexto = fechaCorta(servicio.fecha)
  const meta = [fechaTexto.charAt(0).toUpperCase() + fechaTexto.slice(1), turno?.nombre].filter(Boolean).join(' · ')
  let resumen: ReactNode = 'Cargando…'
  if (filas && voluntarios) resumen = resumenSalon(voluntarios, filas.length)
  else if (filas) resumen = `${filas.length} ${filas.length === 1 ? 'niño presente' : 'niños presentes'}`
  const conLateral = Boolean(puedeOperar || (filas && voluntarios))
  const verAqui = pestana === 'aqui' || !estado

  return (
    <PaginaSistema breadcrumbs={<MigasEventos actual="Salón" />}>
      <div data-testid="encabezado-salon" className="min-w-0 space-y-2.5">
        <p className="text-[13px] text-muted-foreground max-md:px-1">{meta}</p>
        <EncabezadoEventos titulo={nombreSalon ?? 'Salón'} testId="resumen-salon" resumen={resumen} />
        {filas && voluntarios && (
          <div className="max-md:px-1">
            <VeredictoVoluntarios datos={voluntarios} ninos={filas.length} />
          </div>
        )}
      </div>

      <div className="space-y-4 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:items-end md:gap-4 md:space-y-0">
        <SelectorServicio idPrefijo="salon" turnos={turnos} servicio={servicio} onCambiar={(s) => cambiar(s, salonId)} />
        <SelectSistema
          id="salon-salon"
          label="Salón"
          opciones={salones.length === 0 ? [{ valor: '', etiqueta: 'Sin salones' }] : salones.map((s) => ({ valor: s.id, etiqueta: s.nombre }))}
          value={salonId ?? ''}
          onValueChange={(v) => cambiar(servicio, v || null)}
        />
      </div>

      <div
        className={
          conLateral
            ? 'space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-6 lg:space-y-0'
            : 'space-y-6'
        }
      >
        {filas && voluntarios && (
          <div className="min-w-0 lg:col-start-2 lg:row-start-1">
            <VoluntariosSalon datos={voluntarios} />
          </div>
        )}

        <section className="min-w-0 space-y-3 lg:col-start-1 lg:row-span-2 lg:row-start-1" aria-label="Niños en el salón">
          {filas && estado && (
            <ControlSegmentado
              etiqueta="Mostrar"
              opciones={opcionesPestanas(estado, filas.length)}
              valor={pestana}
              onCambio={setPestana}
              className="flex w-full md:w-auto [&>button]:flex-1"
            />
          )}
          {aviso && (
            <p role="status" className="rounded-md border border-success/20 bg-success/10 p-3 text-sm font-medium text-success-text">
              {aviso}
            </p>
          )}
          {estado && pestana === 'esperados' && (
            <ListaEstado
              etiqueta="Esperados"
              vacio="No hay más niños avisados para este salón."
              filas={estado.esperados.map((f) => ({
                id: f.nino_id,
                nombre: `${f.nombre} ${f.apellido}`,
                detalle: textoEsperado(f),
                custodia: (custodia[f.nino_id]?.length ?? 0) > 0,
              }))}
              onAbrir={(id) => {
                const f = estado.esperados.find((x) => x.nino_id === id)
                if (f) setSeleccion({ tipo: 'esperado', fila: f })
              }}
            />
          )}
          {estado && pestana === 'retirados' && (
            <ListaEstado
              etiqueta="Retirados"
              vacio="Nadie ha salido todavía."
              filas={estado.retirados.map((f) => ({ id: f.checkinId, nombre: `${f.nombre} ${f.apellido}`, detalle: textoRetiradoSalon(f) }))}
              onAbrir={(id) => {
                const f = estado.retirados.find((x) => x.checkinId === id)
                if (f) setSeleccion({ tipo: 'retirado', fila: f })
              }}
            />
          )}
          {error && (
            <p role="alert" className="text-sm text-danger-text">
              {error}
            </p>
          )}
          {verAqui && filas === null && !error && (
            <div className="overflow-hidden rounded-md border border-border bg-card">
              <SkeletonLista filas={3} />
            </div>
          )}
          {verAqui && filas && filas.length === 0 && (
            <p className="rounded-md border border-border bg-card p-4 text-sm text-muted-foreground">Aún no hay niños en este salón.</p>
          )}
          {verAqui && filas && filas.length > 0 && (
            <ListaAqui
              filas={filas}
              fecha={servicio.fecha}
              custodia={custodia}
              onAbrir={estado ? (f: FilaLista) => setSeleccion({ tipo: 'aqui', fila: f }) : null}
              misHijos={misHijos}
              llamados={llamados}
            />
          )}
        </section>

        {puedeOperar && (
          <div className="min-w-0 lg:sticky lg:top-20 lg:col-start-2">
            <TarjetaDatos id="salon-retiro-titulo" titulo="Retiro">
              <div className="p-3 md:p-4">
                <RetiroPanel servicio={servicio} onRetirado={() => void cargar()} />
              </div>
            </TarjetaDatos>
          </div>
        )}
      </div>

      {estado && salonId && (
        <HojaNino
          seleccion={seleccion}
          onCerrar={() => setSeleccion(null)}
          servicio={servicio}
          salonId={salonId}
          estado={estado}
          puedeRetirar={puedeOperar && estado.puedeOperar}
          onHecho={hecho}
          onRetirar={retirar}
          custodia={seleccion && seleccion.tipo !== 'retirado' ? (custodia[seleccion.fila.nino_id] ?? []) : []}
          llamado={seleccion?.tipo === 'aqui' ? llamados[seleccion.fila.nino_id] : undefined}
        />
      )}
    </PaginaSistema>
  )
}
