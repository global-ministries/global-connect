'use client'

/**
 * The «with whom, when, where» fields of scheduling a 1:1 and of registering
 * one that was never scheduled (odd/tasks/uno-a-uno.md, T4; T13d-2,
 * design/uno-a-uno-acuerdos/10, 16, 17). «Con quién» is a single-choice list
 * of the user's first line (a couple the user leads shows once) with how long
 * since the last 1:1 or the next one, and a search when the line is long.
 * The date and time are Caracas time; the server action turns them into a
 * timestamptz.
 */

import { useId, useMemo, useState, type ReactElement } from 'react'
import { Search } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { InputSistema } from '@/components/ui/sistema-diseno'
import { LIMITES_UNO_A_UNO } from '@/lib/uno-a-uno/errores'
import { nombresDe, type UnoAUno } from '@/lib/uno-a-uno/vista'
import { cn } from '@/lib/utils'

import {
  fechaCorta,
  fechaDe,
  masTiempoSinUnoAUno,
  nombreCompleto,
  textoHaceCorto,
  type OpcionPersona,
} from './mis/modelo'

export interface ValoresCita {
  readonly dirigidoId: string
  readonly fecha: string
  readonly hora: string
  readonly lugar: string
}

export const CITA_VACIA: ValoresCita = { dirigidoId: '', fecha: '', hora: '', lugar: '' }

export function citaCompleta(valores: ValoresCita): boolean {
  return valores.dirigidoId !== '' && valores.fecha !== '' && valores.hora !== ''
}

/** From this many people on, «Con quién» gets a search. */
const CON_BUSQUEDA = 7

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es')
}

export function etiquetaOpcion(opcion: OpcionPersona): string {
  return nombresDe(opcion.personas)
}

interface ConQuienProps {
  readonly opciones: readonly OpcionPersona[]
  readonly lista: readonly UnoAUno[]
  readonly valor: string
  readonly onCambio: (valor: string) => void
}

/** «Con quién»: one native radio per person or couple; the whole row is its label. */
export function CampoConQuien({ opciones, lista, valor, onCambio }: ConQuienProps): ReactElement {
  const nombre = useId()
  const [busqueda, setBusqueda] = useState('')
  const meta = useMemo(() => {
    const filas = masTiempoSinUnoAUno(
      opciones.map((o) => o.personas[0]),
      lista,
    )
    return new Map(
      filas.map((f) => [
        f.persona.id,
        f.proximo
          ? `Próximo ${fechaCorta(fechaDe(f.proximo.fechaHora))}`
          : f.dias === null
            ? 'nunca han tenido 1 a 1'
            : `${textoHaceCorto(f.dias)} sin 1 a 1`,
      ]),
    )
  }, [opciones, lista])
  const filtro = normalizar(busqueda.trim())
  const visibles = filtro
    ? opciones.filter((o) => o.personas.some((p) => normalizar(nombreCompleto(p)).includes(filtro)))
    : opciones

  return (
    <fieldset className="grid min-w-0 gap-2.5">
      <legend className="mb-2.5 text-sm font-semibold text-foreground">Con quién</legend>
      {opciones.length >= CON_BUSQUEDA ? (
        <InputSistema
          type="search"
          icono={Search}
          aria-label="Buscar persona"
          placeholder="Buscar persona de tu línea"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      ) : null}
      <p className="text-xs text-muted-foreground">
        Tu primera línea · <span className="font-mono tabular-nums">{visibles.length}</span>
      </p>
      <ul className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
        {visibles.map((opcion) => {
          const elegida = opcion.valor === valor
          return (
            <li key={opcion.valor} className="relative border-t border-border/60 first:border-t-0">
              <label
                className={cn(
                  'flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2 touch-manipulation transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-brand',
                  elegida ? 'bg-brand-tint' : 'hover:bg-accent/50',
                )}
              >
                <input
                  type="radio"
                  name={nombre}
                  value={opcion.valor}
                  checked={elegida}
                  onChange={() => onCambio(opcion.valor)}
                  className="size-5 shrink-0 accent-[var(--brand-strong)] outline-none"
                />
                <AvatarIniciales nombres={opcion.personas.map(nombreCompleto)} className="size-8 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-foreground">{etiquetaOpcion(opcion)}</span>
                  {opcion.contexto ? (
                    <span className="block truncate text-xs text-muted-foreground">{opcion.contexto}</span>
                  ) : null}
                </span>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                  {meta.get(opcion.personas[0].id)}
                </span>
              </label>
            </li>
          )
        })}
        {visibles.length === 0 ? (
          <li className="px-3.5 py-4 text-sm text-muted-foreground">Nadie coincide con esa búsqueda.</li>
        ) : null}
      </ul>
    </fieldset>
  )
}

interface CuandoProps {
  readonly valores: ValoresCita
  readonly onChange: (valores: ValoresCita) => void
  /** Bounds for the date input, YYYY-MM-DD (a schedule is future, a log is past). */
  readonly fechaMin?: string
  readonly fechaMax?: string
}

/** Fecha, hora and the optional place, in a grid that follows the panel width. */
export function CamposCuando({ valores, onChange, fechaMin, fechaMax }: CuandoProps): ReactElement {
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 @md:grid-cols-2">
        <InputSistema
          label="Fecha"
          type="date"
          min={fechaMin}
          max={fechaMax}
          value={valores.fecha}
          onChange={(e) => onChange({ ...valores, fecha: e.target.value })}
        />
        <InputSistema
          label="Hora"
          type="time"
          value={valores.hora}
          onChange={(e) => onChange({ ...valores, hora: e.target.value })}
        />
      </div>
      <InputSistema
        label="Lugar (opcional)"
        value={valores.lugar}
        maxLength={LIMITES_UNO_A_UNO.lugar}
        onChange={(e) => onChange({ ...valores, lugar: e.target.value })}
      />
    </div>
  )
}
