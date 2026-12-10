'use client'

/**
 * Dream Team › Asistencia — «Agregar a alguien que vino»
 * (odd/tasks/dream-team-asistencia.md, T4, S4: "se puede agregar a alguien
 * que vino de extra"), the sheet of the Niños «Vino sin estar convocado»: pick
 * among the active servers of the área not in the planilla yet (read when it
 * opens) and «Agregar como Presente».
 */
import { useEffect, useState, type ReactElement } from 'react'
import { Search } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { BotonSistema, InputSistema, SkeletonSistema } from '@/components/ui/sistema-diseno'
import { cargarCandidatosExtra } from '@/lib/actions/dream-team-asistencia.actions'
import { normalizarTexto } from '@/lib/platform/dream-team/mi-equipo-vista'
import { candidatosExtra, type FilaAsistencia, type ServidorActivo } from '@/lib/platform/dream-team/asistencia'
import { cn } from '@/lib/utils'

interface Props {
  readonly abierto: boolean
  readonly onCambioAbierto: (abierto: boolean) => void
  readonly equipoId: string
  /** The rows of the planilla: who is there already is not offered. */
  readonly filas: readonly FilaAsistencia[]
  readonly onAgregar: (servidor: ServidorActivo) => void
}

type Lista = { readonly equipoId: string } & ({ readonly ok: true; readonly data: ServidorActivo[] } | { readonly ok: false; readonly message: string })

export function AgregarExtra({ abierto, onCambioAbierto, equipoId, filas, onAgregar }: Props): ReactElement {
  const [lista, setLista] = useState<Lista | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [elegido, setElegido] = useState<string | null>(null)
  const vigente = lista?.equipoId === equipoId ? lista : null

  useEffect(() => {
    if (!abierto || vigente) return
    let activo = true
    void cargarCandidatosExtra({ equipoId }).then((r) => {
      if (activo) setLista({ ...r, equipoId })
    })
    return () => {
      activo = false
    }
  }, [abierto, vigente, equipoId])

  const candidatos = vigente?.ok ? candidatosExtra(vigente.data, filas) : []
  const palabras = normalizarTexto(busqueda).split(/\s+/).filter(Boolean)
  const visibles = candidatos.filter((c) => palabras.every((p) => normalizarTexto(c.nombre).includes(p)))
  const persona = candidatos.find((c) => c.servicioId === elegido) ?? null

  function cambiarAbierto(a: boolean) {
    if (!a) {
      setBusqueda('')
      setElegido(null)
    }
    onCambioAbierto(a)
  }

  function contenido(): ReactElement {
    if (!vigente) {
      return (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <SkeletonSistema key={i} alto="56px" />
          ))}
        </div>
      )
    }
    if (!vigente.ok) {
      return (
        <p role="alert" className="text-sm text-danger-text">
          {vigente.message}
        </p>
      )
    }
    if (candidatos.length === 0) {
      return <p className="text-[13px] text-muted-foreground">Todos los servidores del área ya están en la planilla.</p>
    }
    return (
      <div role="group" aria-labelledby="extra-quien" className="grid gap-1.5">
        {visibles.map((c) => {
          const pulsado = c.servicioId === elegido
          return (
            <button
              key={c.servicioId}
              type="button"
              aria-pressed={pulsado}
              onClick={() => setElegido(c.servicioId)}
              className={cn(
                'focus-ring flex min-h-14 w-full min-w-0 items-center gap-3 rounded-md border px-3 py-1.5 text-left transition-colors',
                pulsado ? 'border-brand/40 bg-brand-tint' : 'border-border hover:bg-accent',
              )}
            >
              <AvatarIniciales nombres={[c.nombre]} className="size-8 text-xs" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-foreground">{c.nombre}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{c.subarea}</span>
              </span>
            </button>
          )
        })}
        {visibles.length === 0 && <p className="text-[13px] text-muted-foreground">Nadie coincide con «{busqueda.trim()}».</p>}
      </div>
    )
  }

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={cambiarAbierto}
      titulo="Agregar a alguien que vino"
      descripcion="Queda como «Presente» en este turno, aunque no le tocara."
      pie={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <p className="mr-auto min-w-0 truncate text-[13px] text-muted-foreground">{persona ? persona.nombre : 'Elige a la persona.'}</p>
          <BotonSistema
            type="button"
            disabled={!persona}
            onClick={() => {
              if (!persona) return
              onAgregar(persona)
              cambiarAbierto(false)
            }}
          >
            Agregar como Presente
          </BotonSistema>
        </div>
      }
    >
      <div className="space-y-4">
        <InputSistema
          type="search"
          label="Buscar en el área"
          placeholder="Nombre o apellido"
          icono={Search}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <section className="space-y-2">
          <h3 id="extra-quien" className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            ¿Quién vino?
          </h3>
          {contenido()}
        </section>
      </div>
    </DetalleResponsivo>
  )
}
