'use client'

/**
 * «Quiénes participan» (odd/tasks/uno-a-uno.md, S13.18; design/uno-a-uno-acuerdos/
 * 17): only when the chosen person is a couple the user leads (both spouses are
 * in mis_dirigidos, so the spouse would join). «En pareja» is the default; one
 * spouse alone leaves the other out. Either way it is one 1:1.
 */

import { useId, type ReactElement } from 'react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { cn } from '@/lib/utils'

import { nombreCompleto, primerNombre, unirConY, type OpcionPersona } from './modelo'

export const EN_PAREJA = 'pareja'

/** dirigidoId and the couple flag for the actions; the flag is left out while it stays «en pareja». */
export function argumentosPareja(
  opcion: OpcionPersona,
  elegido: string,
): { readonly dirigidoId: string; readonly conConyugeDirigido?: false } {
  const solo = opcion.personas.length > 1 ? opcion.personas.find((p) => p.id === elegido) : undefined
  return solo ? { dirigidoId: solo.id, conConyugeDirigido: false } : { dirigidoId: opcion.valor }
}

interface Props {
  readonly opcion: OpcionPersona
  /** EN_PAREJA or the id of the one spouse who takes part. */
  readonly valor: string
  readonly onCambio: (valor: string) => void
  /** «Quiénes participaron» when registering one that already happened. */
  readonly pasado?: boolean
}

function Opcion({
  nombre,
  valor,
  elegido,
  onCambio,
  titulo,
  detalle,
  personas,
}: {
  readonly nombre: string
  readonly valor: string
  readonly elegido: boolean
  readonly onCambio: (valor: string) => void
  readonly titulo: string
  readonly detalle: string
  readonly personas: readonly string[]
}): ReactElement {
  return (
    <label
      className={cn(
        'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 touch-manipulation transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand',
        elegido ? 'border-brand bg-brand-tint' : 'border-border/60 hover:bg-accent/50',
      )}
    >
      <input
        type="radio"
        name={nombre}
        value={valor}
        checked={elegido}
        onChange={() => onCambio(valor)}
        className="size-5 shrink-0 accent-[var(--brand-strong)] outline-none"
      />
      <AvatarIniciales nombres={personas} className="size-8 text-xs" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{titulo}</span>
        <span className="block truncate text-xs text-muted-foreground">{detalle}</span>
      </span>
    </label>
  )
}

export function CampoPareja({ opcion, valor, onCambio, pasado = false }: Props): ReactElement | null {
  const nombre = useId()
  if (opcion.personas.length < 2) return null
  const nombres = opcion.personas.map(nombreCompleto)
  return (
    <fieldset className="grid min-w-0 gap-2.5">
      <legend className="mb-1 text-sm font-semibold text-foreground">
        {pasado ? 'Quiénes participaron' : 'Quiénes participan'}
      </legend>
      <p className="text-xs text-muted-foreground">
        {`${unirConY(opcion.personas.map(primerNombre))} sirven en pareja. Elige si este 1 a 1 ${pasado ? 'fue' : 'es'} en pareja o solo con uno de los dos.`}
      </p>
      <div className="grid gap-2 @lg:grid-cols-3">
        <Opcion
          nombre={nombre}
          valor={EN_PAREJA}
          elegido={valor === EN_PAREJA}
          onCambio={onCambio}
          titulo="En pareja · por defecto"
          detalle={unirConY(nombres)}
          personas={nombres}
        />
        {opcion.personas.map((p) => (
          <Opcion
            key={p.id}
            nombre={nombre}
            valor={p.id}
            elegido={valor === p.id}
            onCambio={onCambio}
            titulo={`Solo ${primerNombre(p)}`}
            detalle={nombreCompleto(p)}
            personas={[nombreCompleto(p)]}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">En pareja o no, cuenta como un solo 1 a 1.</p>
    </fieldset>
  )
}
