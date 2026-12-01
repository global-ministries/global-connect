/**
 * The acuerdos of the user with each of their leaders, read-only
 * (odd/tasks/uno-a-uno.md, S13.3–S13.5, S13.23; design/uno-a-uno-acuerdos/06,
 * 07, 18b): one card per leader side with how long since the last 1:1
 * (informative, never an alarm) and their acuerdos. Cards in a row share
 * their edges; with an odd count the last one takes the whole row.
 * Server-safe; the list itself is the shared client list without controls.
 */

import type { ReactElement } from 'react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { TarjetaSistema } from '@/components/ui/sistema-diseno'
import { nombresDe } from '@/lib/uno-a-uno/vista'

import { ListaAcuerdos } from './acuerdos'
import { lineaTiempoConLider, nombreCompleto, primerNombre, unirConY, type LiderDelUsuario } from './modelo'

/** Two columns from md; an odd last card spans both. */
export const CLASE_PARES = 'grid gap-4 md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2'

export function TarjetaLider({ lider, yoId }: { readonly lider: LiderDelUsuario; readonly yoId: string | null }): ReactElement {
  const nombres = nombresDe(lider.personas)
  return (
    <TarjetaSistema className="grid content-start gap-3 p-4 md:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <AvatarIniciales nombres={lider.personas.map(nombreCompleto)} className="size-10 text-sm" />
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-foreground">{nombres}</h3>
          <p className="text-xs text-muted-foreground">{lineaTiempoConLider(lider)}</p>
        </div>
      </div>
      <ListaAcuerdos
        acuerdos={lider.acuerdos}
        yoId={yoId}
        editable={false}
        etiqueta={`Acuerdos con ${nombres}`}
        vacio={`Sin acuerdos pendientes con ${unirConY(lider.personas.map(primerNombre))}.`}
      />
    </TarjetaSistema>
  )
}
