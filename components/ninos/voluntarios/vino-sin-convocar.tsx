'use client'

/**
 * Niños › Voluntarios — «Vino sin estar convocado» (odd/tasks/ninos-checkin-pco.md,
 * T5b, L9; dialog of design/ninos-checkin-pco/11, sheet B of 12). It replaces
 * the «Otros voluntarios» and «Sin turno asignado» folds: pick who came among
 * the volunteers not called for this service and the salón where they served;
 * «Agregar como Llegó» marks them Llegó and sets that salón for this service.
 */
import { useState, type ReactElement } from 'react'
import { Search } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { GrupoPastillas, PastillaFiltro } from '@/components/ui/PastillasFiltro'
import { BotonSistema, InputSistema } from '@/components/ui/sistema-diseno'
import { MESA, type SalonOpcionPlanilla } from '@/lib/platform/ninos/salon-voluntarios'
import { filtrarPorNombre, nombreCompleto, type FilaVoluntario } from '@/lib/platform/ninos/voluntarios'
import { NOMBRE_MESA } from '@/lib/platform/ninos/voluntarios-salones'
import { cn } from '@/lib/utils'

type Props = {
  abierto: boolean
  onCambioAbierto: (abierto: boolean) => void
  /** Neither called nor marked (candidatosSinConvocar). */
  candidatos: readonly FilaVoluntario[]
  salones: readonly SalonOpcionPlanilla[]
  /** `salonId` null = Anfitriones / mesa. */
  onAgregar: (fila: FilaVoluntario, salonId: string | null) => void
}

export function VinoSinConvocar({ abierto, onCambioAbierto, candidatos, salones, onAgregar }: Props): ReactElement {
  const [busqueda, setBusqueda] = useState('')
  const [elegido, setElegido] = useState<string | null>(null)
  const [salon, setSalon] = useState<string | null>(null)
  const persona = candidatos.find((f) => f.servicio_id === elegido) ?? null
  const opciones = [...salones, { id: MESA, nombre: NOMBRE_MESA }]
  const destino = opciones.find((s) => s.id === salon)

  function cambiarAbierto(a: boolean) {
    if (!a) {
      setBusqueda('')
      setElegido(null)
      setSalon(null)
    }
    onCambioAbierto(a)
  }

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={cambiarAbierto}
      titulo="Vino sin estar convocado"
      descripcion="Queda como «Llegó» en el salón donde sirvió, solo para este servicio."
      pie={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <p className="mr-auto min-w-0 text-[13px] text-muted-foreground">
            {persona && destino ? `${nombreCompleto(persona)} → ${destino.nombre}` : 'Elige a la persona y el salón.'}
          </p>
          <BotonSistema
            type="button"
            disabled={!persona || !destino}
            onClick={() => {
              if (!persona || !destino) return
              onAgregar(persona, destino.id === MESA ? null : destino.id)
              cambiarAbierto(false)
            }}
          >
            Agregar como Llegó
          </BotonSistema>
        </div>
      }
    >
      <div className="space-y-4">
        <InputSistema
          type="search"
          label="Buscar en el equipo de Niños"
          placeholder="Nombre o apellido"
          icono={Search}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <section className="space-y-2">
          <h3 id="vino-quien" className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            ¿Quién vino?
          </h3>
          {candidatos.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Todos tus voluntarios ya están en la planilla. Si sirve alguien nuevo, la coordinación lo agrega en Mi equipo.</p>
          ) : (
            <div role="group" aria-labelledby="vino-quien" className="grid gap-1.5">
              {filtrarPorNombre(candidatos, busqueda).map((f) => {
                const nombre = nombreCompleto(f)
                const pulsado = f.servicio_id === elegido
                return (
                  <button
                    key={f.servicio_id}
                    type="button"
                    aria-pressed={pulsado}
                    onClick={() => setElegido(f.servicio_id)}
                    className={cn(
                      'focus-ring flex min-h-14 w-full min-w-0 items-center gap-3 rounded-md border px-3 py-1.5 text-left transition-colors',
                      pulsado ? 'border-brand/40 bg-brand-tint' : 'border-border hover:bg-accent',
                    )}
                  >
                    <AvatarIniciales nombres={[nombre]} className="size-8 text-xs" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">{nombre}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {f.equipo} · {f.sin_turno ? 'Sin turno asignado' : 'Tiene otro turno o no le toca hoy'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>
        <section className="space-y-2">
          <h3 id="vino-salon" className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            ¿En qué salón sirvió?
          </h3>
          <GrupoPastillas etiqueta="¿En qué salón sirvió?" className="mx-0 flex-wrap overflow-visible px-0 sm:mx-0 sm:px-0">
            {opciones.map((s) => (
              <PastillaFiltro key={s.id} etiqueta={s.nombre} activa={s.id === salon} onClick={() => setSalon(s.id)} />
            ))}
          </GrupoPastillas>
        </section>
      </div>
    </DetalleResponsivo>
  )
}
