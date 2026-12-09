/**
 * «Pasar asistencia» (odd/tasks/gdv-lider-miembro.md, S2): what a leader uses
 * most every week, fixed at the top of their home and always there, whatever
 * «A tu cargo» loaded. One group: one button straight to its attendance;
 * several: one button per group with its name. Phone: full-width buttons one
 * under the other; from sm side by side.
 */
import type { ReactElement } from 'react'
import Link from 'next/link'
import { ClipboardList } from 'lucide-react'

import { BotonSistema } from '@/components/ui/sistema-diseno'
import type { GrupoAsistencia } from '@/lib/inicio/decidir-secciones'

import { rutaAsistenciaGrupo } from './textos-inicio'

const TITULO = 'Pasar asistencia'

export function SeccionPasarAsistencia({ grupos, className }: { readonly grupos: GrupoAsistencia[]; readonly className?: string }): ReactElement {
  const varios = grupos.length > 1
  return (
    <section aria-label={TITULO} className={className}>
      <div className="grid gap-2.5 sm:flex sm:flex-wrap">
        {grupos.map((g) => (
          <BotonSistema key={g.grupoId} asChild variante="primario" icono={ClipboardList} className="min-w-0">
            <Link href={rutaAsistenciaGrupo(g.grupoId)}>
              <span className="truncate">{varios ? `${TITULO} · ${g.nombre ?? 'Grupo sin nombre'}` : TITULO}</span>
            </Link>
          </BotonSistema>
        ))}
      </div>
    </section>
  )
}
