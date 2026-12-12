/**
 * A director's copiloto home (odd/tasks/copiloto.md T5; S4, S5; artboards
 * 06-11, L9, L12): the frame of the pastor's copiloto (MarcoCopiloto) with
 * the blocks of the dirección. «Te toca responder» and «Requiere atención
 * hoy» at the top of the right column (phone: right after the greeting), the
 * dirección's blocks on the left, Liderazgo (counts only) and «Lo tuyo»
 * under the attention.
 *
 *   Experiencia   En vivo, Dream Team por área, Niños y Estudiantes, Próximo Paso.
 *   DPS           Dream Team por equipo, Próximo Paso.
 *   Niños         En vivo, Niños por programa, Voluntarios por equipo
 *                 (coverage: ninos_cobertura_resumen, áreas with salones as detail).
 *   Estudiantes   En vivo, Estudiantes por domingo, Voluntarios por equipo.
 *   Conexión      Talleres de Corto Plazo por taller, Dream Team por área.
 *   Grupos de Vida  Health and trend of every group, asistencia por segmento,
 *                 1 a 1 atrasados por segmento.
 *
 * Each block reads its own data and fails on its own. Server-safe: no hooks,
 * no handlers.
 */
import type { ReactElement, ReactNode } from 'react'

import { HeroInicio } from '@/components/inicio/hero-inicio'
import type { Atencion, EnVivo } from '@/lib/copiloto/atencion'
import type { DatosDireccion } from '@/lib/copiloto/cargar-direccion'
import type { Direccion } from '@/lib/inicio/hechos'

import { BloqueGruposVida, BloqueLiderazgo, BloqueNinosEstudiantes } from './bloques-copiloto'
import {
  AtrasadosPorSegmento,
  BloqueDreamTeamDireccion,
  BloqueProgramasNinos,
  BloqueProximoPaso,
  BloqueSegmentos,
  BloqueTalleresCortoPlazo,
  MetricasDireccion,
  NOMBRE_DIRECCION,
} from './bloques-direccion'
import { MarcoCopiloto, resumenAtencion } from './pantalla-copiloto'
import { SeccionAtencion, SeccionEnVivo, SeccionTeToca } from './resumen-copiloto'

export type PantallaDireccionProps = {
  readonly nombre: string | null
  /** YYYY-MM-DD in Caracas. */
  readonly hoy: string
  readonly datos: DatosDireccion
  readonly atencion: Atencion
  /** Only for the direcciones with En vivo (lib/inicio/decidir-copiloto.ts DIRECCIONES_EN_VIVO). */
  readonly enVivo: EnVivo | null
  readonly gruposSinCasa: number
  readonly teTocaResponder: { readonly cantidad: number; readonly contenido: ReactNode } | null
  readonly contextos?: ReactNode
  readonly loTuyo: ReactNode
}

// Experiencia sees both ministries live; Niños and Estudiantes their own.
const EN_VIVO: Partial<Record<Direccion, 'ambos' | 'ninos' | 'estudiantes'>> = { experiencia: 'ambos', ninos: 'ninos', estudiantes: 'estudiantes' }

export function PantallaDireccion({ nombre, hoy, datos, atencion, enVivo, gruposSinCasa, teTocaResponder, contextos, loTuyo }: PantallaDireccionProps): ReactElement {
  const d = datos.direccion
  const deEnVivo = EN_VIVO[d]
  return (
    <MarcoCopiloto
      saludo={<HeroInicio nombre={nombre} hoy={hoy} resumen={resumenAtencion(atencion, ` · ${NOMBRE_DIRECCION[d]}`)} />}
      atencion={
        <>
          {teTocaResponder && <SeccionTeToca cantidad={teTocaResponder.cantidad}>{teTocaResponder.contenido}</SeccionTeToca>}
          <SeccionAtencion atencion={atencion} />
        </>
      }
      bloques={
        <>
          {enVivo && deEnVivo && <SeccionEnVivo vivo={enVivo} de={deEnVivo} />}
          <MetricasDireccion datos={datos} />
          {datos.gruposVida && <BloqueGruposVida bloque={datos.gruposVida} alcance="iglesia" gruposSinCasa={gruposSinCasa} />}
          {datos.segmentos && <BloqueSegmentos bloque={datos.segmentos} />}
          {datos.talleres && datos.talleresPorTaller && <BloqueTalleresCortoPlazo talleres={datos.talleres} porTaller={datos.talleresPorTaller} />}
          {datos.programasNinos && <BloqueProgramasNinos bloque={datos.programasNinos} />}
          {datos.dreamTeam && <BloqueDreamTeamDireccion direccion={d} dreamTeam={datos.dreamTeam} areas={datos.areas} coberturaNinos={datos.coberturaNinos} />}
          {/* Niños reads its Sundays per program above; the series stays in its metric. */}
          {!datos.programasNinos && (datos.ninos || datos.estudiantes) && <BloqueNinosEstudiantes ninos={datos.ninos} estudiantes={datos.estudiantes} />}
          {datos.proximoPaso && <BloqueProximoPaso bloque={datos.proximoPaso} />}
          {contextos}
        </>
      }
      liderazgo={
        <BloqueLiderazgo unoAUno={datos.unoAUno} soporte={null} alcance="direccion">
          <AtrasadosPorSegmento bloque={datos.unoAUnoSegmentos} />
        </BloqueLiderazgo>
      }
      subtituloLoTuyo="Tus servicios, tu familia y los cumpleaños de tu gente"
      loTuyo={loTuyo}
    />
  )
}
