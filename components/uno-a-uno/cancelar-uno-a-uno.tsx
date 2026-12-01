'use client'

/**
 * «Cancelar 1 a 1» (odd/tasks/uno-a-uno.md, T4; T13d-2, design/uno-a-uno-acuerdos/
 * 19): a confirmation dialog with an optional motivo and what each side will
 * see; the motivo stays on the leader side and its chain (S7.3). Only a
 * scheduled 1:1 can be cancelled; its pending acuerdos stay for the next one.
 */

import { useState, useTransition, type ReactElement } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BotonSistema, TextareaSistema } from '@/components/ui/sistema-diseno'
import { cancelarUnoAUno } from '@/app/(auth)/mis-uno-a-uno/actions'
import { LIMITES_UNO_A_UNO } from '@/lib/uno-a-uno/errores'
import { nombresDe, type UnoAUno } from '@/lib/uno-a-uno/vista'

import { fechaHoraLarga, primerNombre, unirConY } from './mis/modelo'

interface Props {
  readonly abierto: boolean
  readonly onAbiertoChange: (abierto: boolean) => void
  readonly unoAUno: UnoAUno
}

export function CancelarUnoAUno({ abierto, onAbiertoChange, unoAUno }: Props): ReactElement {
  const [pendiente, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const otros = unirConY(unoAUno.dirigidos.map(primerNombre))
  const pendientes = unoAUno.acuerdosPendientes ?? 0
  const cuando = [fechaHoraLarga(unoAUno.fechaHora), unoAUno.lugar].filter(Boolean).join(' · ')

  function cancelar(): void {
    if (pendiente) return
    setError(null)
    startTransition(async () => {
      const resultado = await cancelarUnoAUno({ id: unoAUno.id, motivo })
      if (resultado.ok) onAbiertoChange(false)
      else setError(resultado.message)
    })
  }

  return (
    <Dialog open={abierto} onOpenChange={(siguiente) => !pendiente && onAbiertoChange(siguiente)}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{`¿Cancelar el 1 a 1 con ${nombresDe(unoAUno.dirigidos)}?`}</DialogTitle>
          <DialogDescription>{`${cuando}. El recordatorio ya no se envía.`}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1">
          <TextareaSistema
            label="Motivo (opcional)"
            value={motivo}
            maxLength={LIMITES_UNO_A_UNO.motivo}
            onChange={(e) => setMotivo(e.target.value)}
            filas={2}
          />
          <p className="text-xs text-muted-foreground">{`Lo ve tu cadena de supervisión. ${otros} no lo ${unoAUno.dirigidos.length > 1 ? 'ven' : 've'}.`}</p>
        </div>
        <ul aria-label="Qué verá cada lado" className="grid gap-1.5 rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
          <li>
            <strong className="font-semibold text-foreground">{otros}</strong>
            {` ${unoAUno.dirigidos.length > 1 ? 'lo ven' : 'lo ve'} como «Cancelado» en su historial, sin el motivo.`}
          </li>
          <li>
            <strong className="font-semibold text-foreground">Tú y tu cadena</strong> lo ven como «Cancelado», con el motivo.
          </li>
          {pendientes > 0 ? (
            <li>
              {pendientes === 1 ? (
                'El acuerdo pendiente sigue para el próximo 1 a 1.'
              ) : (
                <>
                  Los <span className="font-mono tabular-nums">{pendientes}</span> acuerdos pendientes siguen para el próximo 1 a 1.
                </>
              )}
            </li>
          ) : null}
        </ul>
        {error ? (
          <p role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <BotonSistema type="button" variante="outline" onClick={() => onAbiertoChange(false)} disabled={pendiente}>
            Volver
          </BotonSistema>
          <BotonSistema type="button" variante="peligro" onClick={cancelar} cargando={pendiente} disabled={pendiente}>
            Cancelar 1 a 1
          </BotonSistema>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
