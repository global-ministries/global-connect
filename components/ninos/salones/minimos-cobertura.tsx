'use client'

/**
 * Niños › Salones — «Mínimo de voluntarios por turno» (odd/tasks/copiloto.md
 * T5, S4, S6; L16): the Niños director sets, per área and turno, how many
 * volunteers the Niños coverage of the copilot asks for. One row per turno
 * with its day and hour, the saved minimum (empty when none is saved: then the
 * sum of the área's salón minimums counts, shown as the hint), the minimum
 * that counts and a save button with its own Guardando… / Guardado / error.
 * A row with a saved minimum also has «Quitar mínimo» (Quitando… / Mínimo
 * quitado / error): the action with null removes it and the sum of the salones
 * counts again (odd/tasks/pendientes-tecnicos.md T3, S4).
 * Saves through lib/actions/ninos-cobertura.actions.ts. The page passes only
 * the áreas ninos_cobertura_minimos_leer() returns; without áreas nothing is
 * rendered.
 */
import { useId, useState, type FormEvent, type ReactElement } from 'react'
import { Users } from 'lucide-react'

import { Num } from '@/components/ninos/eventos/partes'
import { BotonSistema, InputSistema } from '@/components/ui/sistema-diseno'
import { fijarMinimoCobertura } from '@/lib/actions/ninos-cobertura.actions'
import { DIAS_SEMANA } from '@/lib/platform/ninos/eventos'

import type { AreaMinimos, TurnoMinimo } from './minimos-cobertura-datos'

const MINIMO_INVALIDO = 'El mínimo por turno va de 0 a 100.'
const NO_SE_GUARDO = 'No se pudo guardar el mínimo. Intenta de nuevo.'
const NO_SE_QUITO = 'No se pudo quitar el mínimo. Intenta de nuevo.'

const nombreDia = (dia: number): string => {
  const d = DIAS_SEMANA[dia] ?? ''
  return d.charAt(0).toUpperCase() + d.slice(1)
}

type Estado = 'inactivo' | 'guardando' | 'guardado' | 'quitando' | 'quitado' | 'error'

const TEXTO_ESTADO: Partial<Record<Estado, string>> = {
  guardando: 'Guardando…',
  guardado: 'Guardado',
  quitando: 'Quitando…',
  quitado: 'Mínimo quitado',
}

function FilaMinimo({ areaId, area, turno }: { readonly areaId: string; readonly area: string; readonly turno: TurnoMinimo }): ReactElement {
  const id = useId()
  const [texto, setTexto] = useState(turno.minimoGuardado === null ? '' : String(turno.minimoGuardado))
  const [guardado, setGuardado] = useState(turno.minimoGuardado)
  const [estado, setEstado] = useState<Estado>('inactivo')
  const [error, setError] = useState<string | null>(null)

  const cuando = `${nombreDia(turno.dia)} ${turno.hora}`
  const efectivo = guardado ?? turno.sumaSalones
  const idPista = `${id}-pista`
  // With an error InputSistema describes the field with it; otherwise only the hint, when shown.
  const describe = !error && guardado === null ? { 'aria-describedby': idPista } : {}

  const guardar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const limpio = texto.trim()
    if (!/^\d{1,3}$/.test(limpio) || Number(limpio) > 100) {
      setEstado('error')
      setError(MINIMO_INVALIDO)
      return
    }
    setEstado('guardando')
    setError(null)
    try {
      const r = await fijarMinimoCobertura({ areaId, turnoId: turno.turnoId, minimo: Number(limpio) })
      if (r.ok) {
        setGuardado(r.data.minimo)
        setTexto(String(r.data.minimo))
        setEstado('guardado')
      } else {
        setEstado('error')
        setError(r.message)
      }
    } catch {
      // A network failure or a thrown action: the row leaves «Guardando…» and can be retried.
      setEstado('error')
      setError(NO_SE_GUARDO)
    }
  }

  const quitar = async () => {
    setEstado('quitando')
    setError(null)
    try {
      const r = await fijarMinimoCobertura({ areaId, turnoId: turno.turnoId, minimo: null })
      if (r.ok) {
        setGuardado(null)
        setTexto('')
        setEstado('quitado')
      } else {
        setEstado('error')
        setError(r.message)
      }
    } catch {
      setEstado('error')
      setError(NO_SE_QUITO)
    }
  }

  const ocupado = estado === 'guardando' || estado === 'quitando'

  return (
    <li aria-label={`${area}, ${cuando} · ${turno.turno}`} className="border-b border-border/60 px-3 py-2.5 last:border-b-0">
      <form
        noValidate
        onSubmit={(e) => void guardar(e)}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 md:grid-cols-[minmax(0,1.2fr)_120px_minmax(0,1fr)_auto] md:items-center"
      >
        <span className="col-span-2 min-w-0 text-[13px] md:col-span-1">
          <span className="font-semibold text-foreground">
            {nombreDia(turno.dia)} <Num>{turno.hora}</Num>
          </span>
          <span className="text-muted-foreground"> · {turno.turno}</span>
        </span>
        <span className="min-w-0">
          <InputSistema
            id={id}
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            aria-label={`Mínimo de ${area}, ${cuando}`}
            {...describe}
            value={texto}
            error={error ?? undefined}
            onChange={(e) => {
              setTexto(e.target.value)
              if (!ocupado) {
                setEstado('inactivo')
                setError(null)
              }
            }}
            className="font-mono tabular-nums"
          />
          {guardado === null && (
            <span id={idPista} className="mt-1 block text-xs text-muted-foreground">
              Usa la suma de sus salones: <span className="font-mono tabular-nums">{turno.sumaSalones}</span>
            </span>
          )}
        </span>
        <span className="col-start-1 text-[13px] text-muted-foreground md:col-auto">
          Mínimo que cuenta: <Num>{efectivo}</Num>
        </span>
        <span className="col-start-2 row-start-2 flex flex-wrap items-center justify-end gap-2 md:col-auto md:row-auto">
          <span role="status" aria-live="polite" className="text-xs text-muted-foreground">
            {TEXTO_ESTADO[estado] ?? ''}
          </span>
          {guardado !== null && (
            <BotonSistema
              type="button"
              variante="ghost"
              tamaño="sm"
              cargando={estado === 'quitando'}
              disabled={estado === 'guardando'}
              onClick={() => void quitar()}
              aria-label={`Quitar mínimo de ${area}, ${cuando}`}
            >
              Quitar mínimo
            </BotonSistema>
          )}
          <BotonSistema
            type="submit"
            variante="secundario"
            tamaño="sm"
            cargando={estado === 'guardando'}
            disabled={estado === 'quitando'}
            aria-label={`Guardar mínimo de ${area}, ${cuando}`}
          >
            Guardar
          </BotonSistema>
        </span>
      </form>
    </li>
  )
}

export function MinimosCobertura({ areas }: { readonly areas: readonly AreaMinimos[] }): ReactElement | null {
  if (areas.length === 0) return null
  return (
    <section aria-labelledby="minimos-cobertura" className="min-w-0 overflow-hidden rounded-md border border-border bg-card">
      <div className="flex min-h-12 items-center gap-3 border-b border-border px-3 py-2">
        <Users aria-hidden="true" className="size-4 text-muted-foreground" />
        <h2 id="minimos-cobertura" className="text-[15px] font-[650] text-foreground">
          Mínimo de voluntarios por turno
        </h2>
      </div>
      <p className="border-b border-border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
        0 = sin mínimo; si no fijas uno, se usa la suma de los mínimos de sus salones.
      </p>
      {areas.map((a) => (
        <div key={`${a.areaId}-${a.campusId}`} className="border-b border-border last:border-b-0">
          <h3 className="px-3 pt-3 pb-1 text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">{a.area}</h3>
          {a.turnos.length ? (
            <ul aria-label={`Turnos de ${a.area}`}>
              {a.turnos.map((t) => (
                <FilaMinimo key={t.turnoId} areaId={a.areaId} area={a.area} turno={t} />
              ))}
            </ul>
          ) : (
            <p className="px-3 pb-3 text-[13px] text-muted-foreground">Esta área no tiene turnos.</p>
          )}
        </div>
      ))}
    </section>
  )
}
