/**
 * The home (/dashboard) by person (odd/tasks/home-por-rol.md T3, S1, S9;
 * design/home-por-rol): renders the sections decidirSecciones returns, in that
 * order, and nothing else. A section whose content is missing is not shown.
 * Desktop: a full-width 12-column grid where consecutive narrow sections
 * share a row (7 + 5); phone: one column.
 *
 * Server-safe. The page loads the data: «A tu cargo» gets one entry per
 * cargo (null where it did not load, T4), «Visión general» the campus
 * numbers, «Notas de líderes» and «Próximos cumpleaños» their lists (T7,
 * hidden when empty); «Mis hijos», the children question
 * (odd/tasks/mis-hijos-unificado.md S1) and «Mis servicios» arrive as nodes.
 * Explorar's «Grupo de Vida» and «Quiero servir» (odd/tasks/recien-llegados.md
 * T3) arrive as nodes too. «Niños hoy» and «Tu grupo» of Estudiantes (odd/tasks/ninos-estudiantes-rol.md
 * S2-S5) carry their counts in the section itself, as «Mis talleres»
 * (odd/tasks/talleres-rol.md S1) its talleres and certificates. The director
 * de etapa's «Salud de sus grupos» and «1 a 1 atrasados»
 * (odd/tasks/director-etapa.md S1) carry theirs too; with «Salud»
 * shown, the etapa block leaves the groups' health to it (one place).
 */
import { Fragment, type ReactElement, type ReactNode } from 'react'

import type { DatosCargo } from '@/lib/inicio/cargar-a-cargo'
import type { Cumpleanos } from '@/lib/inicio/cargar-cumpleanos'
import type { DatosGrupoMiembro } from '@/lib/inicio/cargar-grupos-miembro'
import type { NotaLider } from '@/lib/inicio/cargar-notas-lideres'
import type { SeccionInicio } from '@/lib/inicio/decidir-secciones'

import { HeroInicio, resumenInicio } from './hero-inicio'
import { RanuraMisServicios } from './ranura-mis-servicios'
import { SeccionesACargo } from './seccion-a-cargo'
import { SeccionCumpleanos } from './seccion-cumpleanos'
import { SeccionSaludGrupos, SeccionUnoAUnoAtrasados } from './seccion-director-etapa'
import { SeccionExplorar, type TilesInteres } from './seccion-explorar'
import { SeccionGrupoEstudiantes } from './seccion-grupo-estudiantes'
import { SeccionGrupoMiembro } from './seccion-grupo-miembro'
import { SeccionMisTalleres } from './seccion-mis-talleres'
import { SeccionNinosHoy } from './seccion-ninos-hoy'
import { SeccionNotasLideres } from './seccion-notas-lideres'
import { SeccionParaResponder } from './seccion-para-responder'
import { SeccionPasarAsistencia } from './seccion-pasar-asistencia'
import { SeccionProximosPasos } from './seccion-proximos-pasos'
import { SeccionVisionGeneral, type DatosVisionGeneral } from './seccion-vision-general'

export type PantallaInicioProps = {
  readonly nombre: string | null
  /** YYYY-MM-DD in Caracas. */
  readonly hoy: string
  readonly secciones: SeccionInicio[]
  readonly gruposMiembro?: Record<string, DatosGrupoMiembro>
  /** «Mis servicios» of feat/dps-avisos (S2); empty until it is merged. */
  readonly misServicios?: ReactNode
  readonly misHijos?: ReactNode
  /** The children question (PreguntaHijos) for the «pregunta-hijos» section. */
  readonly preguntaHijos?: ReactNode
  /** One entry per cargo of the «a-cargo» section, in its order; null where it did not load. */
  readonly aCargo?: readonly (DatosCargo | null)[]
  readonly visionGeneral?: DatosVisionGeneral | null
  readonly notasLideres?: readonly NotaLider[]
  readonly cumpleanos?: readonly Cumpleanos[]
  /** «Contextos visibles» of the platform navigation, after Visión general or the cargos. */
  readonly contextos?: ReactNode
  /** The Próximo Paso card (odd/tasks/proximo-paso.md T8) inside «Tus próximos pasos». */
  readonly proximoPaso?: ReactNode
  /** Talleres with open enrollment for the person (S15); null or absent when unknown. */
  readonly talleresAbiertos?: number | null
  /** Explorar's «Grupo de Vida» and «Quiero servir» tiles (TileInteres; odd/tasks/recien-llegados.md T3), as nodes. */
  readonly tilesInteres?: TilesInteres
}

type Ancho = 'completa' | 'izquierda' | 'derecha'

const CLASE_ANCHO: Record<Ancho, string> = {
  completa: 'md:col-span-12',
  izquierda: 'md:col-span-12 lg:col-span-7',
  derecha: 'md:col-span-12 lg:col-span-5',
}

// Sections that fit half a desktop row; the rest always take the whole row.
const ANGOSTAS = new Set<SeccionInicio['id']>(['mis-hijos', 'pregunta-hijos', 'notas-lideres', 'uno-a-uno-atrasados', 'grupo-miembro', 'grupo-estudiantes', 'mis-talleres', 'cumpleanos', 'proximos-pasos', 'explorar'])

/** Pairs consecutive narrow sections (7 + 5); a narrow section alone takes the row. */
function anchos(secciones: SeccionInicio[]): Ancho[] {
  const resultado: Ancho[] = []
  for (let i = 0; i < secciones.length; i++) {
    const angosta = ANGOSTAS.has(secciones[i].id)
    if (angosta && i + 1 < secciones.length && ANGOSTAS.has(secciones[i + 1].id)) {
      resultado.push('izquierda', 'derecha')
      i++
    } else {
      resultado.push('completa')
    }
  }
  return resultado
}

export function PantallaInicio({
  nombre,
  hoy,
  secciones,
  gruposMiembro = {},
  misServicios,
  misHijos,
  preguntaHijos,
  aCargo = [],
  visionGeneral,
  notasLideres = [],
  cumpleanos = [],
  contextos,
  proximoPaso,
  talleresAbiertos,
  tilesInteres,
}: PantallaInicioProps): ReactElement {
  const conCargos = aCargo.some((c) => c !== null)
  // Sections whose content is loaded elsewhere and did not arrive (or is empty) are left out (S1).
  const visibles = secciones.filter(
    (s) =>
      (s.id !== 'mis-hijos' || misHijos) &&
      (s.id !== 'pregunta-hijos' || preguntaHijos) &&
      (s.id !== 'a-cargo' || conCargos) &&
      (s.id !== 'vision-general' || visionGeneral) &&
      (s.id !== 'notas-lideres' || notasLideres.length > 0) &&
      (s.id !== 'cumpleanos' || cumpleanos.length > 0),
  )
  // The contexts go with the campus view, else after the cargos.
  const contextosEn = visibles.some((s) => s.id === 'vision-general') ? 'vision-general' : 'a-cargo'
  const conCargo = secciones.some((s) => s.id === 'a-cargo')
  const conSalud = visibles.some((s) => s.id === 'salud-grupos')
  const ancho = anchos(visibles)

  return (
    <div className="grid grid-cols-1 gap-[22px] *:min-w-0 md:grid-cols-12 md:gap-x-6 md:gap-y-7">
      <HeroInicio nombre={nombre} hoy={hoy} resumen={resumenInicio(secciones, gruposMiembro, hoy)} />
      {visibles.map((s, i) => {
        const clase = CLASE_ANCHO[ancho[i]]
        switch (s.id) {
          case 'pasar-asistencia':
            return <SeccionPasarAsistencia key={s.id} grupos={s.grupos} className={clase} />
          case 'para-responder':
            return <SeccionParaResponder key={s.id} items={s.items} className={clase} />
          case 'salud-grupos':
            return <SeccionSaludGrupos key={s.id} salud={s.salud} className={clase} />
          case 'mis-servicios':
            return (
              <RanuraMisServicios key={s.id} className={clase}>
                {misServicios}
              </RanuraMisServicios>
            )
          case 'ninos-hoy':
            return <SeccionNinosHoy key={s.id} salones={s.salones} operador={s.operador} coordinador={s.coordinador} className={clase} />
          case 'mis-hijos':
            return (
              <div key={s.id} className={clase}>
                {misHijos}
              </div>
            )
          case 'pregunta-hijos':
            return (
              <div key={s.id} className={clase}>
                {preguntaHijos}
              </div>
            )
          case 'a-cargo':
            return (
              <Fragment key={s.id}>
                <SeccionesACargo datos={aCargo} hoy={hoy} conSalud={conSalud} className={clase} />
                {contextos && contextosEn === 'a-cargo' && <div className={clase}>{contextos}</div>}
              </Fragment>
            )
          case 'notas-lideres':
            return <SeccionNotasLideres key={s.id} notas={notasLideres} hoy={hoy} className={clase} />
          case 'uno-a-uno-atrasados':
            return <SeccionUnoAUnoAtrasados key={s.id} cantidad={s.cantidad} className={clase} />
          case 'cumpleanos':
            return <SeccionCumpleanos key={s.id} cumpleanos={cumpleanos} hoy={hoy} className={clase} />
          case 'grupo-miembro':
            return (
              <SeccionGrupoMiembro
                key={`${s.id}-${s.grupoId}`}
                grupoId={s.grupoId}
                nombre={s.nombre}
                soloLectura={s.soloLectura}
                conCargo={conCargo}
                datos={gruposMiembro[s.grupoId]}
                className={clase}
              />
            )
          case 'grupo-estudiantes':
            return <SeccionGrupoEstudiantes key={`${s.id}-${s.grupo.id}`} grupo={s.grupo} className={clase} />
          case 'mis-talleres':
            return <SeccionMisTalleres key={s.id} talleres={s.talleres} certificados={s.certificados} className={clase} />
          case 'vision-general':
            return (
              visionGeneral && (
                <SeccionVisionGeneral key={s.id} datos={visionGeneral} className={clase}>
                  {contextosEn === 'vision-general' && contextos}
                </SeccionVisionGeneral>
              )
            )
          case 'proximos-pasos':
            return <SeccionProximosPasos key={s.id} pasos={s.pasos} className={clase} proximoPaso={proximoPaso} />
          case 'explorar':
            return (
              <SeccionExplorar
                key={s.id}
                tiles={s.tiles}
                ancha={ancho[i] === 'completa'}
                talleresAbiertos={talleresAbiertos}
                proximoPasoSugerido={s.proximoPasoSugerido}
                interes={tilesInteres}
                className={clase}
              />
            )
        }
      })}
    </div>
  )
}
