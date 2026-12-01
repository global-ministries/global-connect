'use client'

/**
 * The acuerdos of a 1:1 pair (odd/tasks/uno-a-uno.md, T13, S13.2–S13.5,
 * S13.19; design/uno-a-uno-acuerdos/18): pendientes first, then «Cumplidos · n»
 * and «Descartados · n» folded below. The leader side ticks one as cumplido
 * (unticking reopens it), edits it in the same row («editado · quién ·
 * cuándo» for both sides), discards it with an optional motivo after a
 * confirmation and reopens a descartado («reabierto · quién · cuándo» for
 * both sides, T13d-5). The dirigido side sees the same
 * marks without any control. Each action shows the server's message and keeps
 * what the user typed when it fails; a success refreshes the page data
 * (the actions revalidate /mis-uno-a-uno).
 */

import { useId, useState, useTransition, type ReactElement } from 'react'
import { Ban, CalendarDays, CheckCircle2, Circle, Pencil, RotateCcw, TriangleAlert } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BotonSistema, InputSistema, SelectSistema, TextareaSistema } from '@/components/ui/sistema-diseno'
import { editarAcuerdo, marcarAcuerdo } from '@/app/(auth)/mis-uno-a-uno/actions'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { LIMITES_UNO_A_UNO } from '@/lib/uno-a-uno/errores'
import { hoyEnCaracas } from '@/lib/uno-a-uno/fecha'
import type { EstadoAcuerdo, PersonaUnoAUno } from '@/lib/uno-a-uno/vista'
import { cn } from '@/lib/utils'

import {
  fechaCorta,
  fechaDe,
  idsDeValor,
  lineaCierre,
  lineaFechaLimite,
  marcaEditado,
  marcaReabierto,
  nombreCompleto,
  opcionesResponsable,
  primerNombre,
  unirConY,
  valorResponsables,
} from './modelo'

/** A person of the acuerdo: initials and name, «Tú» for the user. */
export function ChipPersona({ persona, yoId }: { readonly persona: PersonaUnoAUno; readonly yoId: string | null }): ReactElement {
  const esYo = persona.id === yoId
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border/60 py-0.5 pr-2.5 pl-0.5 text-xs text-foreground">
      <AvatarIniciales nombres={[esYo ? 'Tú' : nombreCompleto(persona)]} className="size-5 text-[9px]" />
      <span className="truncate">{esYo ? 'Tú' : nombreCompleto(persona)}</span>
    </span>
  )
}

/** The other side of the user in that acuerdo's 1:1, by first name. */
function otrosDe(a: Acuerdo): readonly PersonaUnoAUno[] {
  return a.miLado === 'lider' ? a.dirigidos : a.lideres
}

function ErrorAccion({ mensaje }: { readonly mensaje: string | null }): ReactElement | null {
  if (!mensaje) return null
  return (
    <p role="alert" className="mt-1 text-sm text-danger-text">
      {mensaje}
    </p>
  )
}

interface EditorProps {
  readonly acuerdo: Acuerdo
  readonly yoId: string | null
  readonly onTerminar: () => void
}

/** Inline edit of a pending acuerdo (S13.19): texto, responsable and fecha límite. */
function EditorAcuerdo({ acuerdo, yoId, onTerminar }: EditorProps): ReactElement {
  const id = useId()
  const personas = [...acuerdo.lideres, ...acuerdo.dirigidos]
  const [texto, setTexto] = useState(acuerdo.texto)
  const [responsable, setResponsable] = useState(valorResponsables(acuerdo.responsables.map((p) => p.id)))
  const [fecha, setFecha] = useState(acuerdo.fechaLimite ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pendiente, startTransition] = useTransition()
  const otros = unirConY(otrosDe(acuerdo).map(primerNombre))

  function guardar(): void {
    if (pendiente || !texto.trim()) return
    setError(null)
    startTransition(async () => {
      const resultado = await editarAcuerdo({
        id: acuerdo.id,
        texto,
        responsables: idsDeValor(responsable),
        fechaLimite: fecha || null,
      })
      if (resultado.ok) onTerminar()
      else setError(resultado.message)
    })
  }

  return (
    <form
      aria-label="Editar acuerdo"
      className="grid gap-3 rounded-xl border border-brand/40 bg-background p-3"
      onSubmit={(evento) => {
        evento.preventDefault()
        guardar()
      }}
    >
      <InputSistema
        id={`${id}-texto`}
        label="Acuerdo"
        value={texto}
        maxLength={LIMITES_UNO_A_UNO.acuerdo}
        onChange={(e) => setTexto(e.target.value)}
      />
      <div className="grid gap-3 @md:grid-cols-2">
        <SelectSistema
          label="Responsable"
          opciones={opcionesResponsable(personas, yoId, acuerdo.responsables.map((p) => p.id))}
          value={responsable}
          onValueChange={setResponsable}
        />
        <InputSistema label="Para (opcional)" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>
      {otros ? <p className="text-xs text-muted-foreground">{`${otros} verá que lo editaste.`}</p> : null}
      <ErrorAccion mensaje={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <BotonSistema type="button" variante="outline" tamaño="sm" onClick={onTerminar} disabled={pendiente}>
          Cancelar
        </BotonSistema>
        <BotonSistema type="submit" variante="primario" tamaño="sm" cargando={pendiente} disabled={pendiente || !texto.trim()}>
          Guardar cambios
        </BotonSistema>
      </div>
    </form>
  )
}

interface DescartarProps {
  readonly acuerdo: Acuerdo
  readonly yoId: string | null
  readonly abierto: boolean
  readonly onCerrar: () => void
}

/** «¿Descartar este acuerdo?» with an optional motivo (S13.19): it is never deleted. */
function DialogoDescartar({ acuerdo, yoId, abierto, onCerrar }: DescartarProps): ReactElement {
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pendiente, startTransition] = useTransition()
  const otros = unirConY(otrosDe(acuerdo).map(primerNombre))

  function descartar(): void {
    if (pendiente) return
    setError(null)
    startTransition(async () => {
      const resultado = await marcarAcuerdo({ id: acuerdo.id, estado: 'descartado', motivo })
      if (resultado.ok) onCerrar()
      else setError(resultado.message)
    })
  }

  return (
    <Dialog open={abierto} onOpenChange={(siguiente) => !siguiente && !pendiente && onCerrar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>¿Descartar este acuerdo?</DialogTitle>
          <DialogDescription>
            Deja de contar como pendiente y queda en el historial de los dos. Puedes reabrirlo después.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5 rounded-xl border border-border/60 p-3">
          <p className="text-sm font-medium text-foreground">{acuerdo.texto}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {acuerdo.responsables.map((p) => (
              <ChipPersona key={p.id} persona={p} yoId={yoId} />
            ))}
            <span>{`Del 1 a 1 del ${fechaCorta(fechaDe(acuerdo.fechaHora))}`}</span>
          </div>
        </div>
        <div className="grid gap-1">
          <TextareaSistema
            label="Motivo (opcional)"
            value={motivo}
            maxLength={LIMITES_UNO_A_UNO.motivoDescarte}
            onChange={(e) => setMotivo(e.target.value)}
            filas={2}
          />
          <p className="text-xs text-muted-foreground">
            {otros ? `Lo ven ${otros}, tú y tu cadena de supervisión.` : 'Lo ven tú y tu cadena de supervisión.'}
          </p>
        </div>
        <ErrorAccion mensaje={error} />
        <DialogFooter>
          <BotonSistema type="button" variante="outline" onClick={onCerrar} disabled={pendiente}>
            Volver
          </BotonSistema>
          <BotonSistema type="button" variante="peligro" onClick={descartar} cargando={pendiente} disabled={pendiente}>
            Descartar
          </BotonSistema>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** «editado · quién · cuándo», «reabierto · quién · cuándo» (design 18), the same for both sides. */
function Marca({ icono: Icono, texto }: { readonly icono: typeof Pencil; readonly texto: string }): ReactElement {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground italic">
      <Icono aria-hidden className="size-3.5 shrink-0" />
      {texto}
    </span>
  )
}

const TONO_FECHA = {
  vencido: 'text-danger-text',
  pronto: 'text-warning-text',
  normal: 'text-muted-foreground',
} as const

function LineaFecha({ acuerdo, hoy }: { readonly acuerdo: Acuerdo; readonly hoy: string }): ReactElement | null {
  if (acuerdo.estado !== 'pendiente') return null
  const texto = lineaFechaLimite(acuerdo, hoy)
  const tono = texto.startsWith('Venció') ? TONO_FECHA.vencido : texto.startsWith('Vence') ? TONO_FECHA.pronto : TONO_FECHA.normal
  const Icono = texto.startsWith('Venc') ? TriangleAlert : CalendarDays
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs', tono)}>
      <Icono aria-hidden className="size-3.5 shrink-0" />
      {texto}
    </span>
  )
}

export interface ItemAcuerdoProps {
  readonly acuerdo: Acuerdo
  readonly yoId: string | null
  /** The user is on the leader side of its 1:1 (S13.2): the controls show. */
  readonly editable: boolean
  /** Only the tick, no edit or discard (the summary column of the screen). */
  readonly compacto?: boolean
}

export function ItemAcuerdo({ acuerdo, yoId, editable, compacto = false }: ItemAcuerdoProps): ReactElement {
  const [editando, setEditando] = useState(false)
  const [descartando, setDescartando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, startTransition] = useTransition()
  const hoy = hoyEnCaracas()
  const editado = marcaEditado(acuerdo, yoId)
  const reabierto = marcaReabierto(acuerdo, yoId)
  const cierre = lineaCierre(acuerdo)

  function marcar(estado: EstadoAcuerdo): void {
    if (pendiente) return
    setError(null)
    startTransition(async () => {
      const resultado = await marcarAcuerdo({ id: acuerdo.id, estado })
      if (!resultado.ok) setError(resultado.message)
    })
  }

  if (editando) {
    return (
      <li className="py-2.5">
        <EditorAcuerdo acuerdo={acuerdo} yoId={yoId} onTerminar={() => setEditando(false)} />
      </li>
    )
  }

  const marcable = editable && acuerdo.estado !== 'descartado'
  const IconoEstado = acuerdo.estado === 'cumplido' ? CheckCircle2 : acuerdo.estado === 'descartado' ? Ban : Circle

  return (
    <li className="flex min-w-0 items-start gap-3 py-2.5">
      {marcable ? (
        <input
          type="checkbox"
          checked={acuerdo.estado === 'cumplido'}
          disabled={pendiente}
          aria-label={`Cumplido: ${acuerdo.texto}`}
          onChange={(e) => marcar(e.target.checked ? 'cumplido' : 'pendiente')}
          className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--brand-strong)] pointer-coarse:size-6"
        />
      ) : (
        <IconoEstado
          aria-hidden
          className={cn(
            'mt-0.5 size-5 shrink-0',
            acuerdo.estado === 'cumplido' ? 'text-success-text' : 'text-muted-foreground',
          )}
        />
      )}
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-sm text-foreground [overflow-wrap:anywhere]',
            acuerdo.estado !== 'pendiente' && 'text-muted-foreground',
            acuerdo.estado === 'descartado' && 'line-through',
          )}
        >
          {acuerdo.texto}
          {!marcable && acuerdo.estado !== 'pendiente' ? (
            <span className="sr-only">{acuerdo.estado === 'cumplido' ? ' (cumplido)' : ' (descartado)'}</span>
          ) : null}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          {/* In every state: a cumplido or descartado acuerdo still says whose it was. */}
          {acuerdo.responsables.map((p) => (
            <ChipPersona key={p.id} persona={p} yoId={yoId} />
          ))}
          <LineaFecha acuerdo={acuerdo} hoy={hoy} />
          {cierre ? <span className="text-xs text-muted-foreground">{cierre}</span> : null}
          {editado ? <Marca icono={Pencil} texto={editado} /> : null}
          {reabierto ? <Marca icono={RotateCcw} texto={reabierto} /> : null}
        </div>
        {acuerdo.estado === 'descartado' && acuerdo.motivoDescarte ? (
          <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{`Motivo: ${acuerdo.motivoDescarte}`}</p>
        ) : null}
        <ErrorAccion mensaje={error} />
      </div>
      {editable && !compacto && acuerdo.estado === 'pendiente' ? (
        <div className="flex shrink-0 items-center">
          <BotonSistema
            type="button"
            variante="ghost"
            tamaño="sm"
            soloIcono
            icono={Pencil}
            aria-label={`Editar: ${acuerdo.texto}`}
            onClick={() => setEditando(true)}
          />
          <BotonSistema
            type="button"
            variante="ghost"
            tamaño="sm"
            soloIcono
            icono={Ban}
            aria-label={`Descartar: ${acuerdo.texto}`}
            onClick={() => setDescartando(true)}
          />
        </div>
      ) : null}
      {editable && !compacto && acuerdo.estado === 'descartado' ? (
        <BotonSistema
          type="button"
          variante="outline"
          tamaño="sm"
          icono={RotateCcw}
          aria-label={`Reabrir: ${acuerdo.texto}`}
          cargando={pendiente}
          disabled={pendiente}
          onClick={() => marcar('pendiente')}
        >
          Reabrir
        </BotonSistema>
      ) : null}
      {descartando ? (
        <DialogoDescartar acuerdo={acuerdo} yoId={yoId} abierto={descartando} onCerrar={() => setDescartando(false)} />
      ) : null}
    </li>
  )
}

const CLASE_LISTA = 'divide-y divide-border/60'

function Plegable({ titulo, acuerdos, yoId, editable }: { readonly titulo: string; readonly acuerdos: readonly Acuerdo[]; readonly yoId: string | null; readonly editable: boolean }): ReactElement | null {
  if (acuerdos.length === 0) return null
  return (
    <details className="group rounded-xl border border-border/60 px-3">
      <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-foreground">
        <span>
          {titulo} · <span className="font-mono tabular-nums">{acuerdos.length}</span>
        </span>
        <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <ul className={cn(CLASE_LISTA, 'pb-1')}>
        {acuerdos.map((a) => (
          <ItemAcuerdo key={a.id} acuerdo={a} yoId={yoId} editable={editable} />
        ))}
      </ul>
    </details>
  )
}

export interface ListaAcuerdosProps {
  readonly acuerdos: readonly Acuerdo[]
  readonly yoId: string | null
  readonly editable: boolean
  /** Shown when there is no pending acuerdo. */
  readonly vacio: string
  readonly etiqueta: string
}

/** Pendientes, then the folded «Cumplidos · n» and «Descartados · n». */
export function ListaAcuerdos({ acuerdos, yoId, editable, vacio, etiqueta }: ListaAcuerdosProps): ReactElement {
  const pendientes = acuerdos.filter((a) => a.estado === 'pendiente')
  const cumplidos = acuerdos.filter((a) => a.estado === 'cumplido')
  const descartados = acuerdos.filter((a) => a.estado === 'descartado')
  return (
    <div className="grid gap-3">
      {pendientes.length ? (
        <ul aria-label={etiqueta} className={CLASE_LISTA}>
          {pendientes.map((a) => (
            <ItemAcuerdo key={a.id} acuerdo={a} yoId={yoId} editable={editable} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{vacio}</p>
      )}
      <Plegable titulo="Cumplidos" acuerdos={cumplidos} yoId={yoId} editable={editable} />
      <Plegable titulo="Descartados" acuerdos={descartados} yoId={yoId} editable={editable} />
    </div>
  )
}
