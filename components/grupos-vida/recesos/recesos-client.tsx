'use client'

/**
 * The recesos screen (odd/tasks/recesos-y-temporadas.md T4, S1-S3; T3, S2):
 * one tab per ámbito the caller reads — «Grupos de Vida · Dream Team · Niños ·
 * Estudiantes», in the URL as ?ambito= — with its recesos (fechas, motivo,
 * alcance). Grupos de Vida («Semanas sin Grupos de Vida») scopes by segmento
 * and campus under the 4-of-7-days rule; the others («Domingos sin servicio»)
 * by área (the equipos recesos_listar offers the caller) and campus. Whoever
 * may add (puede_editar) gets «Nuevo receso»; each receso opens a panel to
 * edit or delete it when its own puede_editar says so, read-only otherwise.
 * Past dates are allowed (S1). No new styles: PaginaSistema, TabsSistema,
 * AvisoFormulario, ListaResponsiva, DetalleResponsivo, the canonical inputs,
 * EstadoVacioSistema, BotonFlotante.
 */
import { useState, useTransition, type ReactElement } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { CalendarOff, CircleAlert, Plus } from 'lucide-react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { Dato, SeccionDetalle } from '@/components/interes/partes-interes'
import { BotonFlotante } from '@/components/ui/BotonFlotante'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { ListaResponsiva, type ColumnaLista } from '@/components/ui/lista-responsiva'
import { BotonSistema, CamposSistema, InputSistema, PaginaSistema, SelectSistema, TextoSistema } from '@/components/ui/sistema-diseno'
import { TabsContent, TabsList, TabsSistema, TabsTrigger } from '@/components/ui/TabsSistema'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { eliminarReceso, guardarReceso, type RecesoAGuardar } from '@/lib/actions/recesos.actions'
import type { AmbitoCargado } from '@/lib/grupos-vida/recesos/cargar'
import {
  alcanceReceso,
  AMBITOS_RECESO,
  esAmbitoReceso,
  PISTA_FECHAS_PASADAS,
  rangoFechas,
  REGLA_DOMINGO_SIN_SERVICIO,
  REGLA_SEMANA_RECESO,
  type AmbitoReceso,
  type OpcionAlcance,
  type Receso,
  type RecesosAmbito,
} from '@/lib/grupos-vida/recesos/datos'

export interface RecesosClientProps {
  /** The ámbitos the caller reads, in order; `datos` null: that list could not be read. */
  readonly ambitos: readonly AmbitoCargado[]
  /** The ámbito open at first (one of `ambitos`). */
  readonly inicial: AmbitoReceso
  /** The scope choices of the form (read only for editors). */
  readonly segmentos: readonly OpcionAlcance[]
  readonly campus: readonly OpcionAlcance[]
  readonly regreso?: { href: string; texto: string }
}

const FORM_ID = 'receso-form'

const COLUMNAS: readonly ColumnaLista[] = [
  { id: 'fechas', titulo: 'Fechas', ancho: 'minmax(0,1fr)' },
  { id: 'motivo', titulo: 'Motivo', ancho: 'minmax(0,1.4fr)' },
  { id: 'alcance', titulo: 'Alcance', ancho: 'minmax(0,1.2fr)' },
]

const etiquetaAmbito = (ambito: AmbitoReceso): string => AMBITOS_RECESO.find((a) => a.ambito === ambito)?.etiqueta ?? ambito

/** The copy of each ámbito: Grupos de Vida's weeks, the others' Sundays. */
function copia(ambito: AmbitoReceso) {
  if (ambito === 'grupos_vida') {
    return {
      titulo: 'Semanas sin Grupos de Vida',
      descripcion: 'Las semanas de receso no cuentan en el % de asistencia ni como «sin reporte». Los grupos pueden pasar asistencia igual: se guarda, pero no cuenta.',
      regla: REGLA_SEMANA_RECESO,
      vacio: 'Sin recesos cargados',
      vacioEditor: 'Agrega las semanas sin Grupos de Vida con «Nuevo receso».',
      vacioLector: 'Cuando la dirección cargue un receso, aparecerá aquí.',
      vuelven: 'Esas semanas vuelven a contar en las estadísticas.',
    }
  }
  return {
    titulo: 'Domingos sin servicio',
    descripcion: undefined,
    regla: REGLA_DOMINGO_SIN_SERVICIO,
    vacio: 'Sin domingos sin servicio cargados',
    vacioEditor: 'Agrega los domingos sin servicio con «Nuevo receso».',
    vacioLector: 'Cuando la dirección del área cargue uno, aparecerá aquí.',
    vuelven: 'Esos días vuelven a contar en las estadísticas.',
  }
}

/** What the panel shows: a receso of an ámbito, or a new one (null). */
type Abierto = { readonly ambito: AmbitoReceso; readonly receso: Receso | null }

function Formulario({
  ambito,
  receso,
  segmentos,
  campus,
  equipos,
  error,
  onEnviar,
}: {
  readonly ambito: AmbitoReceso
  readonly receso: Receso | null
  readonly segmentos: readonly OpcionAlcance[]
  readonly campus: readonly OpcionAlcance[]
  readonly equipos: readonly OpcionAlcance[]
  readonly error: string | null
  readonly onEnviar: (receso: RecesoAGuardar) => void
}): ReactElement {
  const [fechaInicio, setFechaInicio] = useState(receso?.fechaInicio ?? '')
  const [fechaFin, setFechaFin] = useState(receso?.fechaFin ?? '')
  const [motivo, setMotivo] = useState(receso?.motivo ?? '')
  const [segmentoId, setSegmentoId] = useState(receso?.segmentoId ?? '')
  const [campusId, setCampusId] = useState(receso?.campusId ?? '')
  const [equipoId, setEquipoId] = useState(receso?.equipoId ?? '')
  const gruposVida = ambito === 'grupos_vida'
  // The receso's own área stays a choice when it is no longer offered (an inactive equipo), so saving keeps it.
  const areas =
    receso?.equipoId && !equipos.some((e) => e.id === receso.equipoId)
      ? [{ id: receso.equipoId, etiqueta: receso.equipo ?? receso.equipoId }, ...equipos]
      : equipos

  return (
    <form
      id={FORM_ID}
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        onEnviar({
          ambito,
          id: receso?.id ?? null,
          fechaInicio,
          fechaFin,
          motivo,
          segmentoId: gruposVida ? segmentoId || null : null,
          campusId: campusId || null,
          equipoId: gruposVida ? null : equipoId || null,
        })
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
      <InputSistema label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={gruposVida ? 'Vacaciones de diciembre' : 'Navidad'} required />
      <SeccionDetalle titulo="Alcance">
        <CamposSistema>
          {gruposVida ? (
            <SelectSistema label="Segmento" value={segmentoId} onValueChange={setSegmentoId} opciones={[{ valor: '', etiqueta: 'Todos los segmentos' }, ...segmentos.map((s) => ({ valor: s.id, etiqueta: s.etiqueta }))]} />
          ) : (
            <SelectSistema label="Área" value={equipoId} onValueChange={setEquipoId} opciones={[{ valor: '', etiqueta: 'Todas las áreas' }, ...areas.map((e) => ({ valor: e.id, etiqueta: e.etiqueta }))]} />
          )}
          <SelectSistema label="Campus" value={campusId} onValueChange={setCampusId} opciones={[{ valor: '', etiqueta: 'Todos los campus' }, ...campus.map((c) => ({ valor: c.id, etiqueta: c.etiqueta }))]} />
        </CamposSistema>
        <TextoSistema variante="sutil" tamaño="sm" className="block">
          {gruposVida
            ? 'Sin segmento ni campus, vale para toda la iglesia.'
            : `Sin área ni campus, vale para todo ${etiquetaAmbito(ambito)} en toda la iglesia: solo admin y pastor pueden cargarlo así.`}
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
  segmentos,
  campus,
  equipos,
  onCerrar,
}: {
  readonly abierto: Abierto
  readonly segmentos: readonly OpcionAlcance[]
  readonly campus: readonly OpcionAlcance[]
  readonly equipos: readonly OpcionAlcance[]
  readonly onCerrar: () => void
}): ReactElement {
  const router = useRouter()
  const notificar = useNotificaciones()
  const [confirmando, setConfirmando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardando, startGuardar] = useTransition()
  const [eliminando, startEliminar] = useTransition()
  const { ambito, receso } = abierto

  const terminar = (mensaje: string) => {
    notificar.success(mensaje)
    onCerrar()
    router.refresh()
  }
  // Escape or the overlay cannot close the panel while a save or delete is running.
  const cambio = (valor: boolean) => {
    if (!valor && !guardando && !eliminando) onCerrar()
  }

  // A receso the caller may not save or delete (recesos[].puede_editar) opens read-only.
  if (receso && !receso.puedeEditar) {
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
            const r = await eliminarReceso(receso.id, ambito)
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
          <p className="text-sm text-muted-foreground">{copia(ambito).vuelven}</p>
          {error && (
            <p role="alert" className="text-sm text-danger-text">
              {error}
            </p>
          )}
        </div>
      ) : (
        <Formulario
          ambito={ambito}
          receso={receso}
          segmentos={segmentos}
          campus={campus}
          equipos={equipos}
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

function Lista({ ambito, datos, onAbrir }: { readonly ambito: AmbitoReceso; readonly datos: RecesosAmbito; readonly onAbrir: (receso: Receso) => void }): ReactElement {
  const textos = copia(ambito)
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
      vacio={<EstadoVacioSistema icono={CalendarOff} titulo={textos.vacio} subtitulo={datos.puedeEditar ? textos.vacioEditor : textos.vacioLector} />}
    />
  )
}

function Contenido({ ambito, datos, onAbrir, onNuevo }: { readonly ambito: AmbitoReceso; readonly datos: RecesosAmbito | null; readonly onAbrir: (receso: Receso) => void; readonly onNuevo: () => void }): ReactElement {
  if (!datos) return <EstadoVacioSistema icono={CircleAlert} titulo="No pudimos cargar los recesos" subtitulo="Vuelve a intentarlo en unos minutos." />
  return (
    <div className="space-y-6">
      <AvisoFormulario tono="info">
        <p>{copia(ambito).regla}</p>
      </AvisoFormulario>
      <Lista ambito={ambito} datos={datos} onAbrir={onAbrir} />
      {datos.puedeEditar && <BotonFlotante onClick={onNuevo} label="Nuevo receso" />}
    </div>
  )
}

export function RecesosClient({ ambitos, inicial, segmentos, campus, regreso }: RecesosClientProps): ReactElement {
  const router = useRouter()
  const pathname = usePathname()
  const [ambito, setAmbito] = useState<AmbitoReceso>(inicial)
  const [abierto, setAbierto] = useState<Abierto | null>(null)
  const actual = ambitos.find((a) => a.ambito === ambito) ?? ambitos[0]
  const datos = actual?.datos ?? null
  const textos = copia(actual?.ambito ?? inicial)
  const nuevo = () => setAbierto({ ambito: actual.ambito, receso: null })
  const abrir = (receso: Receso) => setAbierto({ ambito: actual.ambito, receso })
  // Closes only the panel it was given to: a late save or delete never closes one opened afterwards.
  const cerrar = (panel: Abierto) => setAbierto((actualAbierto) => (actualAbierto === panel ? null : actualAbierto))
  const cambiarAmbito = (valor: string) => {
    if (!esAmbitoReceso(valor)) return
    setAmbito(valor)
    setAbierto(null)
    router.replace(`${pathname}?ambito=${valor}`, { scroll: false })
  }
  const datosAbierto = abierto ? (ambitos.find((a) => a.ambito === abierto.ambito)?.datos ?? null) : null

  return (
    <PaginaSistema
      titulo={textos.titulo}
      descripcion={textos.descripcion}
      regreso={regreso}
      acciones={
        datos?.puedeEditar ? (
          <BotonSistema tamaño="sm" icono={Plus} onClick={nuevo}>
            Nuevo receso
          </BotonSistema>
        ) : undefined
      }
    >
      {ambitos.length > 1 ? (
        <TabsSistema value={actual.ambito} onValueChange={cambiarAmbito}>
          {/* Four segments can be wider than a phone: only this row scrolls sideways. */}
          <TabsList aria-label="Ámbito" className="max-w-full overflow-x-auto">
            {ambitos.map((a) => (
              <TabsTrigger key={a.ambito} value={a.ambito} className="shrink-0">
                {etiquetaAmbito(a.ambito)}
              </TabsTrigger>
            ))}
          </TabsList>
          {ambitos.map((a) => (
            <TabsContent key={a.ambito} value={a.ambito}>
              <Contenido ambito={a.ambito} datos={a.datos} onAbrir={abrir} onNuevo={nuevo} />
            </TabsContent>
          ))}
        </TabsSistema>
      ) : (
        <Contenido ambito={actual.ambito} datos={datos} onAbrir={abrir} onNuevo={nuevo} />
      )}
      {abierto && (
        <PanelReceso
          key={`${abierto.ambito}:${abierto.receso?.id ?? 'nuevo'}`}
          abierto={abierto}
          segmentos={segmentos}
          campus={campus}
          equipos={datosAbierto?.equipos ?? []}
          onCerrar={() => cerrar(abierto)}
        />
      )}
    </PaginaSistema>
  )
}
