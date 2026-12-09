/**
 * «Su grupo» of a teen in Mis hijos (odd/tasks/mis-hijos-unificado.md T4, S4):
 * each group with its sub-área, schedule, leaders and the teen's attendance
 * history (newest first), as mis_hijos_estudiante returns it. Nothing else of
 * the group: no leader notes, no 1 a 1, no other member.
 */
import { TarjetaSistema, TextoSistema, TituloSistema } from '@/components/ui/sistema-diseno'
import { fechaCorta } from '@/lib/platform/ninos/eventos'
import { textoOtrosPadres } from '@/lib/platform/ninos/mis-hijos'
import { textoHorarioGrupo, type EstudianteHijo, type GrupoDelHijo } from '@/lib/platform/ninos/mis-hijos-estudiante'

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function Grupo({ grupo, nombreHijo }: { grupo: GrupoDelHijo; nombreHijo: string }) {
  const horario = grupo.horario.map(textoHorarioGrupo).filter(Boolean).join(', ')
  return (
    <div className="space-y-2">
      <div className="min-w-0">
        <p className="break-words text-[15px] font-semibold text-foreground">{grupo.nombre}</p>
        <TextoSistema variante="sutil" tamaño="sm" className="break-words">
          {[grupo.subarea, horario].filter(Boolean).join(' · ')}
        </TextoSistema>
        {grupo.lideres.length > 0 && (
          <TextoSistema variante="sutil" tamaño="sm" className="break-words">
            Líderes: {textoOtrosPadres(grupo.lideres)}
          </TextoSistema>
        )}
      </div>
      {grupo.asistencia.length === 0 ? (
        <TextoSistema variante="sutil" tamaño="sm">
          Aún no hay asistencia registrada.
        </TextoSistema>
      ) : (
        <ul aria-label={`Asistencia de ${nombreHijo}`} className="divide-y divide-border/60 rounded-md border border-border">
          {grupo.asistencia.map((a, i) => (
            <li key={`${a.fecha}-${i}`} className="flex min-h-11 items-center justify-between gap-3 px-3 text-sm">
              <span className="font-mono tabular-nums text-foreground">{mayuscula(fechaCorta(a.fecha))}</span>
              <span className={a.estado === 'presente' ? 'font-medium text-success-text' : 'text-muted-foreground'}>
                {a.estado === 'presente' ? 'Presente' : 'Ausente'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function TarjetaEstudianteHijo({ estudiante }: { readonly estudiante: EstudianteHijo }) {
  const { hijo, grupos } = estudiante
  const titulo = `estudiante-${hijo.id}`
  return (
    <TarjetaSistema className="h-full p-4">
      <section aria-labelledby={titulo} className="space-y-3">
        <div className="min-w-0">
          <TituloSistema nivel={3} id={titulo} className="break-words">
            {hijo.nombre} {hijo.apellido}
          </TituloSistema>
          <TextoSistema variante="sutil" tamaño="sm">
            Su grupo
          </TextoSistema>
        </div>
        {grupos.length === 0 ? (
          <TextoSistema variante="sutil" tamaño="sm">
            Aún no está en un grupo de Estudiantes.
          </TextoSistema>
        ) : (
          grupos.map((g) => <Grupo key={g.id} grupo={g} nombreHijo={hijo.nombre} />)
        )}
      </section>
    </TarjetaSistema>
  )
}
