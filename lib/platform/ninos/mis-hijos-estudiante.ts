/**
 * A teen's group for their parent (odd/tasks/mis-hijos-unificado.md T4, S4):
 * mis_hijos_estudiante(p_hijo) (20261208240000) read with the caller's
 * session — each active group with its sub-área, schedule, current leaders'
 * names and the teen's own last 12 marks. No leader notes, no 1 a 1, no other
 * member: the SQL returns only that and only for the caller's own teen.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

import { horarioTexto } from '@/lib/platform/estudiantes/grupos-vista'

import type { HijoResumen } from './mis-hijos-resumen'

type Cliente = Pick<SupabaseClient, 'rpc'>

/** The Living Room: the group's own day and hour (no nombre). Transit / Inside Out: a turno of the ámbito. */
export type HorarioGrupo = { nombre: string | null; diaSemana: number | null; hora: string | null }

export type MarcaAsistencia = { fecha: string; estado: 'presente' | 'ausente' }

export type GrupoDelHijo = {
  id: string
  nombre: string
  subarea: string
  horario: HorarioGrupo[]
  lideres: { nombre: string; apellido: string }[]
  /** Newest first. */
  asistencia: MarcaAsistencia[]
}

export type EstudianteHijo = {
  hijo: Pick<HijoResumen, 'id' | 'nombre' | 'apellido'>
  grupos: GrupoDelHijo[]
}

type Objeto = Record<string, unknown>

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string => (typeof v === 'string' ? v : '')
const textoONulo = (v: unknown): string | null => (typeof v === 'string' ? v : null)
const lista = (v: unknown): Objeto[] => (Array.isArray(v) ? v.filter(esObjeto) : [])

/** The groups of the jsonb; null when it is not the contract. */
export function parseGruposEstudiante(data: unknown): GrupoDelHijo[] | null {
  if (!esObjeto(data)) return null
  return lista(data.grupos)
    .filter((g) => typeof g.id === 'string')
    .map((g) => ({
      id: g.id as string,
      nombre: texto(g.nombre),
      subarea: texto(g.subarea),
      horario: lista(g.horario).map((h) => ({
        nombre: textoONulo(h.nombre),
        diaSemana: typeof h.dia_semana === 'number' ? h.dia_semana : null,
        hora: textoONulo(h.hora),
      })),
      lideres: lista(g.lideres).map((l) => ({ nombre: texto(l.nombre), apellido: texto(l.apellido) })),
      asistencia: lista(g.asistencia).flatMap((a) =>
        typeof a.fecha === 'string' && (a.estado === 'presente' || a.estado === 'ausente') ? [{ fecha: a.fecha, estado: a.estado }] : [],
      ),
    }))
}

/** "Viernes · 19:00", "Domingo · 09:00 (Primer servicio)"; the turno name alone without a day. */
export function textoHorarioGrupo(h: HorarioGrupo): string {
  const dia = horarioTexto(h.diaSemana, h.hora)
  if (!dia) return h.nombre ?? ''
  return h.nombre ? `${dia} (${h.nombre})` : dia
}

/**
 * The group view of each child in Estudiantes, one call per teen. A teen whose
 * read fails is left out (a 42501 quietly: not theirs to see).
 */
export async function leerEstudiantesHijos(cliente: Cliente, hijos: readonly HijoResumen[]): Promise<EstudianteHijo[]> {
  const leidos = await Promise.all(
    hijos
      .filter((h) => h.enEstudiantes)
      .map(async (h): Promise<EstudianteHijo | null> => {
        try {
          const { data, error } = await (cliente as SupabaseClient).rpc('mis_hijos_estudiante', { p_hijo: h.id })
          if (error) {
            if (error.code !== '42501') console.error('mis_hijos_estudiante:', error.code ?? error.message ?? 'sin código')
            return null
          }
          const grupos = parseGruposEstudiante(data)
          return grupos ? { hijo: { id: h.id, nombre: h.nombre, apellido: h.apellido }, grupos } : null
        } catch (error) {
          console.error('mis_hijos_estudiante:', error instanceof Error ? error.message : error)
          return null
        }
      }),
  )
  return leidos.filter((e): e is EstudianteHijo => e !== null)
}
