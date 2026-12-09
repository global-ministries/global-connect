/**
 * «Tu grupo» (odd/tasks/ninos-estudiantes-rol.md S5): an Estudiantes group
 * the person belongs to, from estudiantes_mi_grupo: its name, adult leaders,
 * schedule, place and sub-área. The look of «Mi grupo de vida»
 * (seccion-grupo-miembro); no link, since a student has no Estudiantes page.
 */
import type { ReactElement } from 'react'
import { CalendarDays, GraduationCap, MapPin, Users } from 'lucide-react'

import { TarjetaSistema } from '@/components/ui/sistema-diseno'
import type { MiGrupoEstudiante } from '@/lib/platform/estudiantes/inicio'

import { EncabezadoSeccion, IconoTile } from './partes-inicio'
import { Dato } from './seccion-grupo-miembro'
import { horarioSemanal, listaNombres } from './textos-inicio'

export function SeccionGrupoEstudiantes({ grupo, className }: { readonly grupo: MiGrupoEstudiante; readonly className?: string }): ReactElement {
  const id = `inicio-estudiantes-${grupo.id}`
  const lideres = grupo.lideres.map((l) => `${l.nombre} ${l.apellido}`.trim()).filter(Boolean)
  const horario = horarioSemanal(grupo.horario)

  return (
    <section aria-labelledby={id} className={className}>
      <EncabezadoSeccion id={id} titulo="Tu grupo" />
      <TarjetaSistema className="p-4 md:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <IconoTile icono={Users} />
          <div className="min-w-0 flex-1">
            <h3 className="text-[17px] font-semibold leading-tight tracking-[-0.01em] text-foreground">{grupo.nombre ?? 'Tu grupo'}</h3>
            {lideres.length > 0 && <p className="mt-0.5 text-sm text-muted-foreground">{`${lideres.length === 1 ? 'Líder' : 'Líderes'}: ${listaNombres(lideres)}`}</p>}
          </div>
        </div>
        <ul className="mt-3 grid gap-2">
          {horario && <Dato icono={CalendarDays}>{horario}</Dato>}
          {grupo.zona && <Dato icono={MapPin}>{grupo.zona}</Dato>}
          {grupo.subarea && <Dato icono={GraduationCap}>{grupo.subarea}</Dato>}
        </ul>
      </TarjetaSistema>
    </section>
  )
}
