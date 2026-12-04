/**
 * Niños › Salón, voluntarios de hoy (odd/tasks/ninos-checkin-pco.md, T2c, S7,
 * S5; T5a puts it in the planning frame, artboard
 * design/ninos-checkin-pco/06-salon-celular.html, `.hd` and «Voluntarios de
 * hoy»). Read-only: attendance and each volunteer's salón are set only in the
 * volunteers sheet (/ninos/voluntarios, L27).
 *  - `resumenSalon` and `VeredictoVoluntarios`: the header's summary
 *    («14/18 niños · 3 voluntarios»), the verdict and the capacity bar.
 *  - `VoluntariosSalon`: the list of today's volunteers.
 */
import type { ReactNode } from 'react'

import { Num, TarjetaDatos } from '@/components/ninos/eventos/partes'
import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import {
  resumenVoluntarios,
  textoEstadoVoluntario,
  textoFaltan,
  textoRegla,
  type SalonVoluntarios,
  type VoluntarioSalon,
} from '@/lib/platform/ninos/salon-voluntarios'

function tonoVoluntario(v: VoluntarioSalon): TonoEstado {
  if (v.estado === 'presente') return 'success'
  if (v.estado === 'ausente') return 'danger'
  if (v.estado === 'justificado') return 'info'
  return 'warning'
}

/** «7/18 niños · 1 voluntario» (numbers in mono); the capacity only when the salón has one. */
export function resumenSalon(datos: SalonVoluntarios, ninos: number): ReactNode {
  const { llegaron } = resumenVoluntarios(datos, ninos)
  const capacidad = datos.capacidad === null ? '' : `/${datos.capacidad}`
  return (
    <>
      <Num>{`${ninos}${capacidad}`}</Num> niños · <Num>{llegaron}</Num> {llegaron === 1 ? 'voluntario' : 'voluntarios'}
    </>
  )
}

/** «Hay voluntarios suficientes» / «Faltan voluntarios · falta 1» with the rule, and the 4px capacity bar. */
export function VeredictoVoluntarios({ datos, ninos }: { readonly datos: SalonVoluntarios; readonly ninos: number }) {
  const r = resumenVoluntarios(datos, ninos)
  const regla = textoRegla(datos)
  const veredicto = datos.asignados > 0 && r.suficientes !== null
  const lleno = datos.capacidad && datos.capacidad > 0 ? Math.min(100, (ninos / datos.capacidad) * 100) : null
  if (!veredicto && lleno === null) return null
  return (
    <div className="min-w-0 space-y-2.5">
      {veredicto && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
          <PuntoEstado
            tono={r.suficientes ? 'success' : 'warning'}
            etiqueta={r.suficientes ? 'Hay voluntarios suficientes' : `Faltan voluntarios · ${textoFaltan(r.faltan)}`}
            className={r.suficientes ? 'font-semibold text-success-text' : 'font-semibold text-warning-text'}
          />
          {regla && <span className="text-muted-foreground">{regla}</span>}
        </div>
      )}
      {lleno !== null && (
        <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted md:max-w-md">
          <span className="block h-full rounded-full bg-success" style={{ width: `${lleno}%` }} />
        </div>
      )}
    </div>
  )
}

export function VoluntariosSalon({ datos }: { readonly datos: SalonVoluntarios }) {
  const conAsignados = datos.asignados > 0
  return (
    <TarjetaDatos id="salon-voluntarios-titulo" titulo="Voluntarios de hoy">
      {!conAsignados && (
        <p className="px-3 py-3 text-sm text-muted-foreground">
          Todavía no hay voluntarios asignados a este salón. Se asignan en la planilla de Voluntarios.
        </p>
      )}
      {conAsignados && datos.voluntarios.length === 0 && (
        <p className="px-3 py-3 text-sm text-muted-foreground">A ninguno de sus voluntarios le toca este horario.</p>
      )}
      {datos.voluntarios.length > 0 && (
        <ul className="divide-y divide-border/60">
          {datos.voluntarios.map((v) => (
            <li key={v.servicioId} className="flex min-h-11 items-center gap-2.5 px-3 py-1.5">
              <AvatarIniciales nombres={[`${v.nombre} ${v.apellido}`]} className="size-8 text-xs" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-foreground">
                  {v.nombre} {v.apellido}
                </p>
                <p className="truncate text-xs text-muted-foreground">{v.esperado ? (v.rol ?? 'Voluntario') : 'Vino sin estar convocado'}</p>
              </div>
              <PuntoEstado tono={tonoVoluntario(v)} etiqueta={textoEstadoVoluntario(v)} className="shrink-0 text-[13px] font-medium tabular-nums" />
            </li>
          ))}
        </ul>
      )}
      <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">La asistencia se marca en la planilla de Voluntarios.</p>
    </TarjetaDatos>
  )
}
