'use client'

/**
 * «Semanas sin Grupos de Vida» (odd/tasks/recesos-y-temporadas.md T4, S1-S3):
 * the recesos of Grupos de Vida (fechas, motivo, alcance) and, for whoever may
 * edit (recesos_listar.puede_editar: admin, pastor, Dirección de GdV), «Nuevo
 * receso» and one panel per receso to edit or delete it. Past dates are
 * allowed (S1). Readers get the same list and a read-only panel. No new
 * styles: PaginaSistema, AvisoFormulario, ListaResponsiva, DetalleResponsivo,
 * the canonical inputs, EstadoVacioSistema, BotonFlotante.
 */
import { useState, useTransition, type ReactElement } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarOff, CircleAlert, Plus } from 'lucide-react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { Dato, SeccionDetalle } from '@/components/interes/partes-interes'
import { BotonFlotante } from '@/components/ui/BotonFlotante'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { ListaResponsiva, type ColumnaLista } from '@/components/ui/lista-responsiva'
import { BotonSistema, CamposSistema, InputSistema, PaginaSistema, SelectSistema, TextoSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { eliminarReceso, guardarReceso, type RecesoAGuardar } from '@/lib/actions/recesos.actions'
import { alcanceReceso, PISTA_FECHAS_PASADAS, rangoFechas, REGLA_SEMANA_RECESO, type Receso, type RecesosGruposVida } from '@/lib/grupos-vida/recesos/datos'

export type OpcionAlcance = { readonly id: string; readonly etiqueta: string }

export interface RecesosClientProps {
  /** null: the list could not be read. */
  readonly datos: RecesosGruposVida | null
  /** The scope choices of the form (read only for editors). */
  readonly segmentos: readonly OpcionAlcance[]
  readonly campus: readonly OpcionAlcance[]
}

const TITULO = 'Semanas sin Grupos de Vida'
const FORM_ID = 'receso-form'

const COLUMNAS: readonly ColumnaLista[] = [
  { id: 'fechas', titulo: 'Fechas', ancho: 'minmax(0,1fr)' },
  { id: 'motivo', titulo: 'Motivo', ancho: 'minmax(0,1.4fr)' },
  { id: 'alcance', titulo: 'Alcance', ancho: 'minmax(0,1.2fr)' },
]

/** What the panel shows: a receso, or a new one (null). */
type Abierto = { readonly receso: Receso | null }

function Formulario({
  receso,
  segmentos,
  campus,
  error,
  onEnviar,
}: {
  readonly receso: Receso | null
  readonly segmentos: readonly OpcionAlcance[]
  readonly campus: readonly OpcionAlcance[]
  readonly error: string | null
  readonly onEnviar: (receso: RecesoAGuardar) => void
}): ReactElement {
  const [fechaInicio, setFechaInicio] = useState(receso?.fechaInicio ?? '')
  const [fechaFin, setFechaFin] = useState(receso?.fechaFin ?? '')
  const [motivo, setMotivo] = useState(receso?.motivo ?? '')
  const [segmentoId, setSegmentoId] = useState(receso?.segmentoId ?? '')
  const [campusId, setCampusId] = useState(receso?.campusId ?? '')

  return (
    <form
      id={FORM_ID}
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        onEnviar({ id: receso?.id ?? null, fechaInicio, fechaFin, motivo, segmentoId: segmentoId || null, campusId: campusId || null })
      }}
    >
      <SeccionDetalle titulo="Fechas">
        <CamposSistema>
          <InputSistema label="Desde" type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} required />
          <InputSistema label="Hasta" type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} required />
        </CamposSistema>
        <TextoSistema variante="sutil" tamaño="sm" className="block">
          {PISTA_FECHAS_PASADAS}
        </TextoSistema>
      </SeccionDetalle>
      <InputSistema label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Vacaciones de diciembre" required />
      <SeccionDetalle titulo="Alcance">
        <CamposSistema>
          <SelectSistema label="Segmento" value={segmentoId} onValueChange={setSegmentoId} opciones={[{ valor: '', etiqueta: 'Todos los segmentos' }, ...segmentos.map((s) => ({ valor: s.id, etiqueta: s.etiqueta }))]} />
          <SelectSistema label="Campus" value={campusId} onValueChange={setCampusId} opciones={[{ valor: '', etiqueta: 'Todos los campus' }, ...campus.map((c) => ({ valor: c.id, etiqueta: c.etiqueta }))]} />
        </CamposSistema>
        <TextoSistema variante="sutil" tamaño="sm" className="block">
          Sin segmento ni campus, vale para toda la iglesia.
        </TextoSistema>
      </SeccionDetalle>
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
    </form>
  )
}

function PanelReceso({
  abierto,
  puedeEditar,
  segmentos,
  campus,
  onCerrar,
}: {
  readonly abierto: Abierto
  readonly puedeEditar: boolean
  readonly segmentos: readonly OpcionAlcance[]
  readonly campus: readonly OpcionAlcance[]
  readonly onCerrar: () => void
}): ReactElement {
  const router = useRouter()
  const notificar = useNotificaciones()
  const [confirmando, setConfirmando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardando, startGuardar] = useTransition()
  const [eliminando, startEliminar] = useTransition()
  const { receso } = abierto

  const terminar = (mensaje: string) => {
    notificar.success(mensaje)
    onCerrar()
    router.refresh()
  }
  // Escape or the overlay cannot close the panel while a save or delete is running.
  const cambio = (valor: boolean) => {
    if (!valor && !guardando && !eliminando) onCerrar()
  }

  if (!puedeEditar && receso) {
    return (
      <DetalleResponsivo abierto onCambioAbierto={cambio} titulo={receso.motivo || 'Receso'} descripcion={rangoFechas(receso.fechaInicio, receso.fechaFin)}>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
          <Dato etiqueta="Fechas">{rangoFechas(receso.fechaInicio, receso.fechaFin)}</Dato>
          <Dato etiqueta="Alcance">{alcanceReceso(receso)}</Dato>
        </dl>
      </DetalleResponsivo>
    )
  }

  const pie = confirmando ? (
    <>
      <BotonSistema type="button" variante="outline" onClick={() => setConfirmando(false)} disabled={eliminando}>
        Cancelar
      </BotonSistema>
      <BotonSistema
        type="button"
        variante="peligro"
        cargando={eliminando}
        onClick={() => {
          if (!receso) return
          setError(null)
          startEliminar(async () => {
            const r = await eliminarReceso(receso.id)
            if (r.ok) terminar('Receso eliminado')
            else setError(r.mensaje)
          })
        }}
      >
        Sí, eliminar
      </BotonSistema>
    </>
  ) : (
    <>
      {receso && (
        <BotonSistema
          type="button"
          variante="ghost"
          onClick={() => {
            setError(null)
            setConfirmando(true)
          }}
          disabled={guardando}
          className="sm:mr-auto"
        >
          Eliminar
        </BotonSistema>
      )}
      <BotonSistema type="button" variante="outline" onClick={onCerrar} disabled={guardando}>
        Cancelar
      </BotonSistema>
      <BotonSistema type="submit" form={FORM_ID} cargando={guardando}>
        Guardar receso
      </BotonSistema>
    </>
  )

  return (
    <DetalleResponsivo abierto onCambioAbierto={cambio} titulo={receso ? 'Editar receso' : 'Nuevo receso'} pie={pie}>
      {confirmando ? (
        <div className="grid gap-2">
          <p className="text-[15px] font-medium text-foreground">¿Eliminar este receso?</p>
          <p className="text-sm text-muted-foreground">Esas semanas vuelven a contar en las estadísticas.</p>
          {error && (
            <p role="alert" className="text-sm text-danger-text">
              {error}
            </p>
          )}
        </div>
      ) : (
        <Formulario
          receso={receso}
          segmentos={segmentos}
          campus={campus}
          error={error}
          onEnviar={(valores) => {
            // Once at a time: a second click while saving would create the receso twice.
            if (guardando) return
            setError(null)
            startGuardar(async () => {
              const r = await guardarReceso(valores)
              if (r.ok) terminar('Receso guardado')
              else setError(r.mensaje)
            })
          }}
        />
      )}
    </DetalleResponsivo>
  )
}

function Lista({ datos, onAbrir }: { readonly datos: RecesosGruposVida; readonly onAbrir: (receso: Receso) => void }): ReactElement {
  return (
    <ListaResponsiva
      etiqueta="Recesos"
      columnas={COLUMNAS}
      filas={datos.recesos}
      claveFila={(r) => r.id}
      etiquetaFila={(r) => `Abrir ${r.motivo}`}
      onAbrirFila={onAbrir}
      renderCelda={(r, columna) => {
        if (columna === 'fechas') return <span className="block truncate font-medium">{rangoFechas(r.fechaInicio, r.fechaFin)}</span>
        if (columna === 'motivo') return <span className="block truncate">{r.motivo}</span>
        return <span className="block truncate text-muted-foreground">{alcanceReceso(r)}</span>
      }}
      renderFilaMovil={(r) => ({ titulo: r.motivo, subtitulo: `${rangoFechas(r.fechaInicio, r.fechaFin)} · ${alcanceReceso(r)}` })}
      vacio={
        <EstadoVacioSistema
          icono={CalendarOff}
          titulo="Sin recesos cargados"
          subtitulo={datos.puedeEditar ? 'Agrega las semanas sin Grupos de Vida con «Nuevo receso».' : 'Cuando la dirección cargue un receso, aparecerá aquí.'}
        />
      }
    />
  )
}

export function RecesosClient({ datos, segmentos, campus }: RecesosClientProps): ReactElement {
  const [abierto, setAbierto] = useState<Abierto | null>(null)
  const puedeEditar = datos?.puedeEditar === true
  const nuevo = () => setAbierto({ receso: null })
  // Closes only the panel it was given to: a late save or delete never closes one opened afterwards.
  const cerrar = (panel: Abierto) => setAbierto((actual) => (actual === panel ? null : actual))
  return (
    <PaginaSistema
      titulo={TITULO}
      descripcion="Las semanas de receso no cuentan en el % de asistencia ni como «sin reporte». Los grupos pueden pasar asistencia igual: se guarda, pero no cuenta."
      regreso={{ href: '/grupos-vida', texto: 'Grupos de Vida' }}
      acciones={
        puedeEditar ? (
          <BotonSistema tamaño="sm" icono={Plus} onClick={nuevo}>
            Nuevo receso
          </BotonSistema>
        ) : undefined
      }
    >
      {datos ? (
        <>
          <AvisoFormulario tono="info">
            <p>{REGLA_SEMANA_RECESO}</p>
          </AvisoFormulario>
          <Lista datos={datos} onAbrir={(receso) => setAbierto({ receso })} />
          {puedeEditar && <BotonFlotante onClick={nuevo} label="Nuevo receso" />}
          {abierto && (
            <PanelReceso key={abierto.receso?.id ?? 'nuevo'} abierto={abierto} puedeEditar={puedeEditar} segmentos={segmentos} campus={campus} onCerrar={() => cerrar(abierto)} />
          )}
        </>
      ) : (
        <EstadoVacioSistema icono={CircleAlert} titulo="No pudimos cargar los recesos" subtitulo="Vuelve a intentarlo en unos minutos." />
      )}
    </PaginaSistema>
  )
}
