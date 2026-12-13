/**
 * Recesos (odd/tasks/recesos-y-temporadas.md T4, S1-S3; T3, S2): the reader of
 * recesos_listar(p_ambito) — puede_editar, the «Área» choices (equipos) and,
 * per receso, whether the caller may edit it (recesos[].puede_editar;
 * supabase/migrations/20261208510000_domingos_sin_servicio.sql) —, the scope
 * and dates as the page says them, the copy of each ámbito and the Spanish copy
 * of every error of recesos_guardar / recesos_eliminar (the RPC raises its code
 * as the message). Pure and client-safe.
 */
import { objeto } from '@/lib/copiloto/datos'

export type AmbitoReceso = 'grupos_vida' | 'dream_team' | 'ninos' | 'estudiantes'

/** The ámbitos in the screen's order. */
export const AMBITOS_RECESO: readonly { readonly ambito: AmbitoReceso; readonly etiqueta: string }[] = [
  { ambito: 'grupos_vida', etiqueta: 'Grupos de Vida' },
  { ambito: 'dream_team', etiqueta: 'Dream Team' },
  { ambito: 'ninos', etiqueta: 'Niños' },
  { ambito: 'estudiantes', etiqueta: 'Estudiantes' },
]

export const esAmbitoReceso = (v: unknown): v is AmbitoReceso => AMBITOS_RECESO.some((a) => a.ambito === v)

/** A scope choice of the form (segmento, campus or área). */
export type OpcionAlcance = { readonly id: string; readonly etiqueta: string }

export type Receso = {
  id: string
  /** YYYY-MM-DD, past dates allowed (S1). */
  fechaInicio: string
  fechaFin: string
  motivo: string
  segmentoId: string | null
  segmento: string | null
  campusId: string | null
  campus: string | null
  /** The Dream Team equipo (área) of a Dream Team, Niños or Estudiantes receso. */
  equipoId: string | null
  equipo: string | null
  /** The caller may save or delete this receso (the rule of recesos_guardar). */
  puedeEditar: boolean
}

export type RecesosAmbito = {
  /** The caller may add recesos to this ámbito (admin, pastor, Dirección de GdV, the área's directors). */
  puedeEditar: boolean
  /** The áreas the caller may give a receso (none for Grupos de Vida). */
  equipos: OpcionAlcance[]
  /** Newest first, as the RPC orders them. */
  recesos: Receso[]
}

export const REGLA_SEMANA_RECESO = 'Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días'
export const REGLA_DOMINGO_SIN_SERVICIO = 'Un domingo sin servicio no cuenta en turnos sin cubrir, faltas ni reportes; se puede pasar asistencia igual'
export const PISTA_FECHAS_PASADAS = 'Puedes cargar fechas pasadas: las estadísticas se recalculan solas'

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const dia = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)

/** recesos_listar's payload; null when it has no list (the page shows its error state). */
export function leerRecesos(raw: unknown): RecesosAmbito | null {
  const f = objeto(raw)
  if (!f || !Array.isArray(f.recesos)) return null
  const recesos = f.recesos.flatMap((fila): Receso[] => {
    const r = objeto(fila)
    const id = texto(r?.id)
    const fechaInicio = dia(r?.fecha_inicio)
    const fechaFin = dia(r?.fecha_fin)
    if (!r || !id || !fechaInicio || !fechaFin) return []
    return [
      {
        id,
        fechaInicio,
        fechaFin,
        motivo: texto(r.motivo) ?? '',
        segmentoId: texto(r.segmento_id),
        segmento: texto(r.segmento),
        campusId: texto(r.campus_id),
        campus: texto(r.campus),
        equipoId: texto(r.equipo_id),
        equipo: texto(r.equipo),
        puedeEditar: r.puede_editar === true,
      },
    ]
  })
  const equipos = (Array.isArray(f.equipos) ? f.equipos : []).flatMap((fila): OpcionAlcance[] => {
    const e = objeto(fila)
    const id = texto(e?.id)
    return id ? [{ id, etiqueta: texto(e?.label) ?? id }] : []
  })
  return { puedeEditar: f.puede_editar === true, equipos, recesos }
}

/** «Toda la iglesia», «Segmento Mujeres», «Área Alabanza», «Campus Cabudare» or a combination. */
export function alcanceReceso(r: Pick<Receso, 'segmentoId' | 'segmento' | 'campusId' | 'campus' | 'equipoId' | 'equipo'>): string {
  const partes = [
    r.segmentoId && `Segmento ${r.segmento ?? ''}`.trim(),
    r.equipoId && `Área ${r.equipo ?? ''}`.trim(),
    r.campusId && `Campus ${r.campus ?? ''}`.trim(),
  ].filter(Boolean)
  return partes.length > 0 ? partes.join(' · ') : 'Toda la iglesia'
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function partes(iso: string): { d: number; m: string; a: number } {
  const [a, m, d] = iso.split('-').map(Number)
  return { d, m: MESES[m - 1] ?? '', a }
}

/** «25 dic 2026», «19 dic – 31 dic 2026», «28 dic 2026 – 3 ene 2027». */
export function rangoFechas(inicio: string, fin: string): string {
  const i = partes(inicio)
  const f = partes(fin)
  if (inicio === fin) return `${i.d} ${i.m} ${i.a}`
  return i.a === f.a ? `${i.d} ${i.m} – ${f.d} ${f.m} ${f.a}` : `${i.d} ${i.m} ${i.a} – ${f.d} ${f.m} ${f.a}`
}

const MENSAJES_COMUNES: Record<string, string> = {
  receso_no_encontrado: 'Este receso ya no existe: alguien lo eliminó. Recarga la página.',
  fechas_invalidas: 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.',
  rango_demasiado_largo: 'Un receso dura como máximo un año (366 días). Revisa las fechas.',
  motivo_vacio: 'Escribe el motivo del receso.',
  campus_invalido: 'Ese campus ya no existe. Elige otro o deja «Todos los campus».',
}

const MENSAJES_GRUPOS_VIDA: Record<string, string> = {
  ...MENSAJES_COMUNES,
  sin_autoridad: 'No tienes permiso para configurar recesos. Solo admin, pastor o la Dirección de Grupos de Vida pueden hacerlo.',
  ambito_invalido: 'Este receso no es de Grupos de Vida.',
  segmento_invalido: 'Ese segmento ya no existe. Elige otro o deja «Todos los segmentos».',
  equipo_invalido: 'Los recesos de Grupos de Vida se configuran por segmento o campus.',
}

const MENSAJES_DOMINGOS: Record<string, string> = {
  ...MENSAJES_COMUNES,
  sin_autoridad:
    'No tienes permiso para este receso. La dirección de un área configura los de sus áreas; los de toda la iglesia o un campus sin área, solo admin y pastor.',
  ambito_invalido: 'Elige si el receso es de Grupos de Vida, Dream Team, Niños o Estudiantes.',
  segmento_invalido: 'Los domingos sin servicio se configuran por área o campus, no por segmento.',
  equipo_invalido: 'Esa área ya no existe. Elige otra o deja «Todas las áreas».',
}

/** The Spanish copy of an RPC error in its ámbito; an unknown one says what could not be done. */
export function mensajeErrorReceso(
  error: { readonly message?: string | null; readonly code?: string | null } | null,
  accion: 'guardar' | 'eliminar',
  ambito: AmbitoReceso = 'grupos_vida',
): string {
  const codigo = error?.message?.trim() ?? ''
  const mensajes = ambito === 'grupos_vida' ? MENSAJES_GRUPOS_VIDA : MENSAJES_DOMINGOS
  return mensajes[codigo] ?? `No pudimos ${accion} el receso. Vuelve a intentarlo en unos minutos.`
}
