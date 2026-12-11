/**
 * The copiloto home of the pastor, the admin and the director general
 * (odd/tasks/copiloto.md T4; S1, S2, S3, S5; artboards 01, 02 and 04, L12).
 *
 * One tree in the phone's order: greeting → «Te toca responder» →
 * «Requiere atención hoy» → En vivo → Personas / Ministerios (phone rows,
 * desktop metric cards and blocks) → Liderazgo → «Lo tuyo». From lg the
 * grid puts «Te toca responder» and «Requiere atención hoy» at the top of
 * the right column (4/12), the church's blocks in the left one (8/12,
 * spanning both rows) and Liderazgo and «Lo tuyo» under the attention.
 *
 * Each block reads its own data and fails on its own. The director general
 * gets his scope only: Grupos de Vida, 1 a 1 and the interesados of his
 * campus; no Dream Team, Niños, Estudiantes, Talleres nor Soporte.
 *
 * Server-safe: no hooks, no handlers.
 */
import type { ReactElement, ReactNode } from 'react'

import { HeroInicio } from '@/components/inicio/hero-inicio'
import type { Atencion, EnVivo } from '@/lib/copiloto/atencion'
import type { DatosCopiloto } from '@/lib/copiloto/cargar'
import type { PersonasIglesia } from '@/lib/copiloto/datos'

import { BloqueDreamTeam, BloqueGruposVida, BloqueInteresados, BloqueLiderazgo, BloqueNinosEstudiantes, BloqueTalleres } from './bloques-copiloto'
import { FilasLiderazgoMovil, FilasMovil, MetricasCopiloto, SeccionAtencion, SeccionEnVivo, SeccionTeToca } from './resumen-copiloto'

export type PantallaCopilotoProps = {
  readonly nombre: string | null
  /** YYYY-MM-DD in Caracas. */
  readonly hoy: string
  readonly datos: DatosCopiloto
  readonly personas: PersonasIglesia | null
  readonly atencion: Atencion
  readonly enVivo: EnVivo | null
  readonly gruposSinCasa: number
  /** The service to confirm (TarjetaMisServicios) with its count; null without one. */
  readonly teTocaResponder: { readonly cantidad: number; readonly contenido: ReactNode } | null
  /** «Contextos visibles» of the platform navigation, after the blocks. */
  readonly contextos?: ReactNode
  /** The personal home (PantallaInicio enColumna with «Lo tuyo»'s sections). */
  readonly loTuyo: ReactNode
}

function resumen(atencion: Atencion, iglesia: boolean): ReactNode {
  const n = atencion.items.length
  if (n === 0) return atencion.sinLeer.length > 0 ? 'Algunos datos no se pudieron leer.' : 'Todo al día.'
  return (
    <>
      <strong className="font-mono font-semibold tabular-nums">{n}</strong> {n === 1 ? 'tema requiere' : 'temas requieren'} atención hoy{iglesia ? '' : ' en tu alcance'}
    </>
  )
}

export function PantallaCopiloto({ nombre, hoy, datos, personas, atencion, enVivo, gruposSinCasa, teTocaResponder, contextos, loTuyo }: PantallaCopilotoProps): ReactElement {
  const iglesia = datos.alcance === 'iglesia'
  return (
    <div className="grid grid-cols-1 gap-[22px] *:min-w-0 md:grid-cols-12 md:gap-x-6 md:gap-y-7 lg:grid-rows-[auto_auto_1fr]">
      <HeroInicio nombre={nombre} hoy={hoy} resumen={resumen(atencion, iglesia)} />

      <div className="grid content-start gap-[22px] md:col-span-12 md:gap-7 lg:col-span-4 lg:col-start-9 lg:row-start-2">
        {teTocaResponder && <SeccionTeToca cantidad={teTocaResponder.cantidad}>{teTocaResponder.contenido}</SeccionTeToca>}
        <SeccionAtencion atencion={atencion} />
      </div>

      <div className="grid content-start gap-[22px] md:col-span-12 md:gap-6 lg:col-span-8 lg:col-start-1 lg:row-span-2 lg:row-start-2">
        {enVivo && <SeccionEnVivo vivo={enVivo} />}
        <FilasMovil datos={datos} personas={personas} />
        <div className="hidden gap-6 md:grid">
          <MetricasCopiloto datos={datos} personas={personas} />
          <BloqueGruposVida bloque={datos.gruposVida} alcance={datos.alcance} gruposSinCasa={gruposSinCasa} />
          {datos.dreamTeam && <BloqueDreamTeam bloque={datos.dreamTeam} />}
          {datos.ninos && datos.estudiantes && <BloqueNinosEstudiantes ninos={datos.ninos} estudiantes={datos.estudiantes} />}
          <div className="grid gap-6 *:min-w-0 xl:grid-cols-2">
            <BloqueInteresados bloque={datos.interesados} alcance={datos.alcance} />
            {datos.talleres && <BloqueTalleres bloque={datos.talleres} />}
          </div>
        </div>
        {contextos}
      </div>

      <div className="grid content-start gap-[22px] md:col-span-12 md:gap-7 lg:col-span-4 lg:col-start-9 lg:row-start-3">
        <FilasLiderazgoMovil datos={datos} />
        <div className="hidden md:block">
          <BloqueLiderazgo unoAUno={datos.unoAUno} soporte={datos.soporte} alcance={datos.alcance} />
        </div>
        <section aria-labelledby="copiloto-lo-tuyo" className="grid gap-[22px] border-t border-border/60 pt-5 md:gap-7">
          <div className="px-1">
            <h2 id="copiloto-lo-tuyo" className="text-[17px] font-semibold leading-tight tracking-[-0.01em] text-foreground">
              Lo tuyo
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{iglesia ? 'Tus servicios, tu familia y los cumpleaños de la iglesia' : 'Tu familia, tu grupo y los cumpleaños de tu alcance'}</p>
          </div>
          {loTuyo}
        </section>
      </div>
    </div>
  )
}
