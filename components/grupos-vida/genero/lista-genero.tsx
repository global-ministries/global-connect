/**
 * «Personas en un grupo que no corresponde» — the list (odd/tasks/
 * recesos-y-temporadas.md, T5; S5 «Avisar y listar para corregir», S7). One
 * block per group: its name, segment (and who it is for) and campus, the
 * people whose gender the segment is not for with their role, and a link to
 * the group to fix it. Nobody: «Todo en orden». Server-safe (no state).
 *
 * Planning style: one flat `rounded-md` surface, groups split by lines, 13px
 * rows, meta 12px; the summary line is the page's hero.
 */
import type { ReactElement } from 'react'
import Link from 'next/link'
import { CheckCircle2 } from 'lucide-react'

import { BotonSistema } from '@/components/ui/sistema-diseno'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import type { GrupoConCasos } from '@/lib/grupos-vida/genero/reporte'
import { contar } from '@/lib/platform/grupos-vida/planner/textos'

const PERSONA: Readonly<Record<string, string>> = { Masculino: 'Hombre', Femenino: 'Mujer' }

/** "3 personas en 2 grupos". */
export function resumenGenero(grupos: readonly GrupoConCasos[]): string {
  const personas = grupos.reduce((suma, g) => suma + g.personas.length, 0)
  return `${contar(personas, 'persona', 'personas')} en ${contar(grupos.length, 'grupo', 'grupos')}`
}

function BloqueGrupo({ grupo }: { readonly grupo: GrupoConCasos }): ReactElement {
  const meta = [grupo.segmento, `para ${grupo.segmentoGenero}`, grupo.campus].filter(Boolean).join(' · ')
  return (
    <section aria-label={grupo.grupo} className="border-b border-border last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0">
          <h2 className="break-words text-sm font-[650] text-foreground">{grupo.grupo}</h2>
          <p className="break-words text-xs text-muted-foreground">{meta}</p>
        </div>
        <BotonSistema asChild variante="outline" tamaño="md">
          <Link href={`/grupos-vida/${grupo.grupoId}`} aria-label={`Abrir ${grupo.grupo} para corregir`}>
            Abrir grupo
          </Link>
        </BotonSistema>
      </div>
      <ul className="border-t border-border/60">
        {grupo.personas.map((p) => (
          <li key={p.usuarioId} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-0.5 border-b border-border/60 px-4 py-2 text-[13px] last:border-b-0">
            <span className="min-w-0 break-words font-medium text-foreground">{`${p.nombre} ${p.apellido}`.trim()}</span>
            <span className="text-xs text-muted-foreground">{[PERSONA[p.genero] ?? p.genero, p.rol].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ListaGenero({ grupos }: { readonly grupos: readonly GrupoConCasos[] }): ReactElement {
  if (grupos.length === 0) {
    return (
      <div className="rounded-md border border-border bg-card">
        <EstadoVacioSistema icono={CheckCircle2} titulo="Todo en orden" subtitulo="Nadie está en un grupo que no corresponde a su género." />
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{resumenGenero(grupos)}</p>
      <div className="overflow-hidden rounded-md border border-border bg-card">
        {grupos.map((g) => (
          <BloqueGrupo key={g.grupoId} grupo={g} />
        ))}
      </div>
    </div>
  )
}
