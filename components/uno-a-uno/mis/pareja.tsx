'use client'

/**
 * «Quiénes participan» (odd/tasks/uno-a-uno.md, S13.18; design/uno-a-uno-acuerdos/
 * 16, 17): one row per side with a couple. «De tu lado» only when the user's
 * spouse also leads the person (mis_dirigidos.conyuge_lider, so the spouse
 * would join, T13d-5); «Con» only when the chosen person is a couple the user
 * leads (both spouses are in mis_dirigidos). «En pareja» is the default on
 * both sides; one person alone leaves the other spouse out. Either way it is
 * one 1:1, and each flag is sent only when it changes from the default.
 */

import { useId, type ReactElement } from 'react'
import { Info } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import type { PersonaUnoAUno } from '@/lib/uno-a-uno/vista'
import { cn } from '@/lib/utils'

import { nombreCompleto, primerNombre, unirConY, type OpcionPersona } from './modelo'

export const EN_PAREJA = 'pareja'
/** «Solo tú»: the user's spouse stays out of the leader side. */
export const SOLO = 'solo'

/** The spouse the user chose alone, when the choice is one spouse of a couple. */
function soloDe(opcion: OpcionPersona, elegido: string) {
  return opcion.personas.length > 1 ? opcion.personas.find((p) => p.id === elegido) : undefined
}

/** The user's spouse who would join the leader side for that choice (they lead the person sent), or null. */
export function conyugeLiderDe(opcion: OpcionPersona, elegido: string): PersonaUnoAUno | null {
  return (soloDe(opcion, elegido) ?? opcion.personas[0])?.conyugeLider ?? null
}

/** dirigidoId and the couple flags for the actions; each flag is left out while its side stays «en pareja». */
export function argumentosPareja(
  opcion: OpcionPersona,
  elegido: string,
  lider: string = EN_PAREJA,
): { readonly dirigidoId: string; readonly conConyugeDirigido?: false; readonly conConyugeLider?: false } {
  const solo = soloDe(opcion, elegido)
  return {
    dirigidoId: solo ? solo.id : opcion.valor,
    ...(solo ? { conConyugeDirigido: false as const } : {}),
    ...(lider === SOLO && conyugeLiderDe(opcion, elegido) ? { conConyugeLider: false as const } : {}),
  }
}

interface Props {
  readonly opcion: OpcionPersona
  /** EN_PAREJA or the id of the one spouse who takes part. */
  readonly valor: string
  readonly onCambio: (valor: string) => void
  /** EN_PAREJA or SOLO, the user's side. */
  readonly valorLider: string
  readonly onCambioLider: (valor: string) => void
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

const CLASE_LADO = 'grid min-w-0 gap-2'
const CLASE_LEYENDA = 'mb-1 text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground'
const CLASE_OPCIONES = 'grid gap-2 @lg:grid-cols-3'

export function CampoPareja({
  opcion,
  valor,
  onCambio,
  valorLider,
  onCambioLider,
  pasado = false,
}: Props): ReactElement | null {
  const nombre = useId()
  const nombreLider = useId()
  const conyuge = conyugeLiderDe(opcion, valor)
  const parejaDirigida = opcion.personas.length > 1
  if (!conyuge && !parejaDirigida) return null
  const nombres = opcion.personas.map(nombreCompleto)
  const verbo = pasado ? 'fue' : 'es'
  const ayuda = conyuge
    ? parejaDirigida
      ? `Tú y ${primerNombre(opcion.personas[0])} sirven en pareja. Elige si este 1 a 1 ${verbo} en pareja o solo con uno de cada lado.`
      : `Tú y ${primerNombre(conyuge)} sirven en pareja. Elige si este 1 a 1 ${verbo} en pareja o solo contigo.`
    : `${unirConY(opcion.personas.map(primerNombre))} sirven en pareja. Elige si este 1 a 1 ${verbo} en pareja o solo con uno de los dos.`

  return (
    <fieldset className="grid min-w-0 gap-2.5">
      <legend className="mb-1 text-sm font-semibold text-foreground">
        {pasado ? 'Quiénes participaron' : 'Quiénes participan'}
      </legend>
      <p className="text-xs text-muted-foreground">{ayuda}</p>
      {conyuge ? (
        <fieldset className={CLASE_LADO}>
          <legend className={CLASE_LEYENDA}>De tu lado</legend>
          <div className={CLASE_OPCIONES}>
            <Opcion
              nombre={nombreLider}
              valor={EN_PAREJA}
              elegido={valorLider !== SOLO}
              onCambio={onCambioLider}
              titulo="En pareja · por defecto"
              detalle={`Tú y ${nombreCompleto(conyuge)}`}
              personas={['Tú', nombreCompleto(conyuge)]}
            />
            <Opcion
              nombre={nombreLider}
              valor={SOLO}
              elegido={valorLider === SOLO}
              onCambio={onCambioLider}
              titulo="Solo tú"
              detalle={`Sin ${primerNombre(conyuge)}`}
              personas={['Tú']}
            />
          </div>
          {valorLider === SOLO ? (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Info aria-hidden className="mt-px size-3.5 shrink-0" />
              {`${primerNombre(conyuge)} verá que hubo 1 a 1 (fecha y estado), pero no el resumen, la nota ni los acuerdos.`}
            </p>
          ) : null}
        </fieldset>
      ) : null}
      {parejaDirigida ? (
        <fieldset className={CLASE_LADO}>
          <legend className={CLASE_LEYENDA}>Con</legend>
          <div className={CLASE_OPCIONES}>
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
        </fieldset>
      ) : null}
      <p className="text-xs text-muted-foreground">En pareja o no, cuenta como un solo 1 a 1.</p>
    </fieldset>
  )
}
