'use client'

/**
 * Dream Team › Asistencia › Configuración — /dream-team/asistencia/configuracion
 * (odd/tasks/dream-team-asistencia.md, T4, S1, S2, L3 "que sea flexible
 * configurar"): per área, two sections (`TarjetaSistema` in
 * `SeccionesSistema`, the form layout of /dps/configuracion):
 *
 * - «Quién pasa asistencia»: the people the área designates, with «Quitar»,
 *   and «Agregar» among its active servers (dream_team_asistencia_designar /
 *   _quitar_designado). Only for the área's director or coordinator.
 * - «Mínimo por turno»: one row per turno of the área's own with its minimum
 *   (dream_team_turno_minimo_fijar). The área director edits it; a
 *   coordinator reads it.
 *
 * Each action shows only to who can perform it (the page reads the same
 * capability checks as the RPCs) and the RPC still decides: a refusal comes
 * back as a sentence. The área is in the URL (`?area=`, `replace`).
 */
import { useState, type ReactElement } from 'react'
import { useRouter } from 'next/navigation'
import { Settings, UserMinus } from 'lucide-react'

import { EncabezadoEventos } from '@/components/ninos/eventos/partes'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import {
  BotonSistema,
  InputSistema,
  PaginaSistema,
  SeccionesSistema,
  SelectSistema,
  TarjetaSistema,
  TextoSistema,
  TituloSistema,
} from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { designarAsistencia, fijarMinimoTurno, quitarDesignadoAsistencia } from '@/lib/actions/dream-team-asistencia.actions'
import {
  RUTA_CONFIGURACION_ASISTENCIA,
  type Designado,
  type PermisosConfiguracion,
  type TurnoMinimo,
} from '@/lib/platform/dream-team/asistencia'

import { MigasAsistencia } from './partes'

/** What the page read for the chosen área. */
export interface ConfiguracionArea {
  readonly id: string
  readonly nombre: string
  readonly permisos: PermisosConfiguracion
  /** null: not read (no permission, or the read failed). */
  readonly designados: readonly Designado[] | null
  readonly turnos: readonly TurnoMinimo[]
  /** The active servers of the área, one per person: who may be designated. */
  readonly candidatos: readonly { readonly personaId: string; readonly nombre: string }[]
}

export interface ConfiguracionAsistenciaClientProps {
  /** The áreas the person configures (designates in), by name. */
  readonly areas: readonly { readonly id: string; readonly nombre: string }[]
  readonly area: ConfiguracionArea | null
}

const ES = 'es'

export function ConfiguracionAsistenciaClient({ areas, area }: ConfiguracionAsistenciaClientProps): ReactElement {
  const router = useRouter()

  return (
    <PaginaSistema breadcrumbs={<MigasAsistencia configuracion />}>
      <div className="grid min-w-0 gap-4 md:flex md:items-end md:justify-between">
        <EncabezadoEventos
          titulo="Configuración de asistencia"
          testId="resumen-configuracion-asistencia"
          resumen="Quién pasa asistencia en tu área y cuántos servidores necesita cada turno."
        />
        {areas.length > 1 && area && (
          <div className="md:w-[min(100%,320px)]">
            <SelectSistema
              id="configuracion-area"
              label="Área"
              opciones={areas.map((a) => ({ valor: a.id, etiqueta: a.nombre }))}
              value={area.id}
              onValueChange={(id) => router.replace(`${RUTA_CONFIGURACION_ASISTENCIA}?area=${encodeURIComponent(id)}`)}
            />
          </div>
        )}
      </div>

      {area ? (
        // Keyed by área: another área starts from what the server read for it.
        <SeccionesSistema key={area.id}>
          {area.permisos.designar && <QuienPasaAsistencia area={area} />}
          <MinimoPorTurno area={area} />
        </SeccionesSistema>
      ) : (
        <EstadoVacioSistema
          icono={Settings}
          titulo="No configuras ninguna área"
          subtitulo="La dirección o la coordinación de un área eligen quién pasa asistencia y cuántos servidores necesita cada turno."
        />
      )}
    </PaginaSistema>
  )
}

function QuienPasaAsistencia({ area }: { readonly area: ConfiguracionArea }): ReactElement {
  const toast = useNotificaciones()
  const [designados, setDesignados] = useState<readonly Designado[] | null>(area.designados)
  const [elegido, setElegido] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const yaEstan = new Set((designados ?? []).map((d) => d.usuarioId))
  const disponibles = area.candidatos.filter((c) => !yaEstan.has(c.personaId))

  async function agregar() {
    const persona = area.candidatos.find((c) => c.personaId === elegido)
    if (!persona) return
    setOcupado(persona.personaId)
    const r = await designarAsistencia({ equipoId: area.id, usuarioId: persona.personaId })
    setOcupado(null)
    if (!r.ok) {
      toast.error(r.message)
      return
    }
    setElegido('')
    setDesignados((lista) =>
      [...(lista ?? []).filter((d) => d.usuarioId !== persona.personaId), { usuarioId: persona.personaId, nombre: persona.nombre }].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, ES),
      ),
    )
  }

  async function quitar(d: Designado) {
    setOcupado(d.usuarioId)
    const r = await quitarDesignadoAsistencia({ equipoId: area.id, usuarioId: d.usuarioId })
    setOcupado(null)
    if (!r.ok) {
      toast.error(r.message)
      return
    }
    setDesignados((lista) => (lista ?? []).filter((x) => x.usuarioId !== d.usuarioId))
  }

  return (
    <TarjetaSistema role="region" aria-labelledby="config-quien" className="space-y-4">
      <div className="space-y-1">
        <TituloSistema nivel={2} id="config-quien">
          Quién pasa asistencia
        </TituloSistema>
        <TextoSistema variante="muted" tamaño="sm">
          La dirección y la coordinación de {area.nombre} siempre pueden pasarla. Agrega aquí a otras personas que sirven en el área.
        </TextoSistema>
      </div>

      {designados === null ? (
        <p role="alert" className="text-sm text-danger-text">
          No se pudo cargar quién pasa asistencia.
        </p>
      ) : designados.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no designaste a nadie.</p>
      ) : (
        <ul aria-label="Personas designadas" className="divide-y divide-border/60 rounded-md border border-border">
          {designados.map((d) => (
            <li key={d.usuarioId} className="flex min-h-11 min-w-0 items-center justify-between gap-2 py-1 pr-1 pl-3">
              <span className="min-w-0 truncate text-sm text-foreground">{d.nombre}</span>
              <BotonSistema
                type="button"
                variante="ghost"
                tamaño="sm"
                icono={UserMinus}
                aria-label={`Quitar a ${d.nombre}`}
                cargando={ocupado === d.usuarioId}
                disabled={ocupado !== null}
                onClick={() => void quitar(d)}
              >
                Quitar
              </BotonSistema>
            </li>
          ))}
        </ul>
      )}

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <SelectSistema
          id="config-agregar"
          label="Agregar a alguien del área"
          placeholder="Elige a alguien"
          opciones={disponibles.map((c) => ({ valor: c.personaId, etiqueta: c.nombre }))}
          value={elegido}
          onValueChange={setElegido}
        />
        <BotonSistema type="button" disabled={!elegido || ocupado !== null} cargando={ocupado === elegido && elegido !== ''} onClick={() => void agregar()}>
          Agregar
        </BotonSistema>
      </div>
    </TarjetaSistema>
  )
}

function MinimoPorTurno({ area }: { readonly area: ConfiguracionArea }): ReactElement {
  const toast = useNotificaciones()
  const [guardados, setGuardados] = useState<Readonly<Record<string, number>>>(() =>
    Object.fromEntries(area.turnos.map((t) => [t.turnoId, t.minimo])),
  )
  const [valores, setValores] = useState<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(area.turnos.map((t) => [t.turnoId, String(t.minimo)])),
  )
  const [ocupado, setOcupado] = useState<string | null>(null)
  const edita = area.permisos.minimo

  async function guardar(t: TurnoMinimo) {
    const minimo = Number(valores[t.turnoId])
    if (!Number.isInteger(minimo) || minimo < 0 || minimo > 100) {
      toast.error('El mínimo por turno va de 0 a 100.')
      return
    }
    setOcupado(t.turnoId)
    const r = await fijarMinimoTurno({ equipoId: area.id, turnoId: t.turnoId, minimo })
    setOcupado(null)
    if (!r.ok) {
      toast.error(r.message)
      return
    }
    setGuardados((g) => ({ ...g, [t.turnoId]: r.data.minimo }))
    setValores((v) => ({ ...v, [t.turnoId]: String(r.data.minimo) }))
    toast.success('Mínimo guardado')
  }

  return (
    <TarjetaSistema role="region" aria-labelledby="config-minimo" className="space-y-4">
      <div className="space-y-1">
        <TituloSistema nivel={2} id="config-minimo">
          Mínimo por turno
        </TituloSistema>
        <TextoSistema variante="muted" tamaño="sm">
          {edita
            ? 'Cuántos servidores necesita el área en cada turno. 0 es sin mínimo.'
            : 'Solo la dirección del área fija el mínimo por turno.'}
        </TextoSistema>
      </div>

      {area.turnos.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {area.nombre} no tiene turnos propios: sirve en todos los turnos de su campus. Para fijar un mínimo, primero elige sus turnos en Estructura.
        </p>
      ) : (
        <ul aria-label="Turnos del área" className="divide-y divide-border/60 rounded-md border border-border">
          {area.turnos.map((t) => {
            const valor = valores[t.turnoId] ?? ''
            const cambiado = valor !== String(guardados[t.turnoId])
            return (
              <li key={t.turnoId} className="flex min-h-12 min-w-0 items-center justify-between gap-3 py-1.5 pr-1.5 pl-3">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{t.turno}</span>
                  {t.hora && <span className="block font-mono text-xs tabular-nums text-muted-foreground">{t.hora}</span>}
                </span>
                {edita ? (
                  <span className="flex shrink-0 items-center gap-2">
                    <InputSistema
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      step={1}
                      aria-label={`Mínimo de ${t.turno}`}
                      value={valor}
                      onChange={(e) => setValores((v) => ({ ...v, [t.turnoId]: e.target.value }))}
                      className="w-20 font-mono tabular-nums"
                    />
                    <BotonSistema
                      type="button"
                      variante="outline"
                      tamaño="sm"
                      aria-label={`Guardar mínimo de ${t.turno}`}
                      disabled={!cambiado || ocupado !== null}
                      cargando={ocupado === t.turnoId}
                      onClick={() => void guardar(t)}
                    >
                      Guardar
                    </BotonSistema>
                  </span>
                ) : (
                  <span data-testid={`minimo-${t.turnoId}`} className="shrink-0 font-mono text-sm tabular-nums text-foreground">
                    {guardados[t.turnoId]}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </TarjetaSistema>
  )
}
