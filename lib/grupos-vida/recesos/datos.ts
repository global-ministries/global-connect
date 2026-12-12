/**
 * Recesos of Grupos de Vida (odd/tasks/recesos-y-temporadas.md T4, S1-S3):
 * the reader of recesos_listar('grupos_vida'), the scope and dates as the page
 * says them, and the Spanish copy of every error of recesos_guardar /
 * recesos_eliminar (supabase/migrations/20261208470000_recesos.sql: the RPC
 * raises its code as the message). Pure and client-safe.
 */
import { objeto } from '@/lib/copiloto/datos'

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
}

export type RecesosGruposVida = {
  /** The caller may create, edit and delete (admin, pastor, Dirección de GdV; S3). */
  puedeEditar: boolean
  /** Newest first, as the RPC orders them. */
  recesos: Receso[]
}

export const REGLA_SEMANA_RECESO = 'Una semana cuenta como receso cuando el receso cubre al menos 4 de sus 7 días'
export const PISTA_FECHAS_PASADAS = 'Puedes cargar fechas pasadas: las estadísticas se recalculan solas'

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const dia = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)

/** recesos_listar's payload; null when it has no list (the page shows its error state). */
export function leerRecesos(raw: unknown): RecesosGruposVida | null {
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
      },
    ]
  })
  return { puedeEditar: f.puede_editar === true, recesos }
}

/** «Toda la iglesia», «Segmento Mujeres», «Campus Cabudare» or both. */
export function alcanceReceso(r: Pick<Receso, 'segmentoId' | 'segmento' | 'campusId' | 'campus'>): string {
  const partes = [r.segmentoId && `Segmento ${r.segmento ?? ''}`.trim(), r.campusId && `Campus ${r.campus ?? ''}`.trim()].filter(Boolean)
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

const MENSAJES: Record<string, string> = {
  sin_autoridad: 'No tienes permiso para configurar recesos. Solo admin, pastor o la Dirección de Grupos de Vida pueden hacerlo.',
  ambito_invalido: 'Este receso no es de Grupos de Vida.',
  receso_no_encontrado: 'Este receso ya no existe: alguien lo eliminó. Recarga la página.',
  fechas_invalidas: 'Revisa las fechas: indica el inicio y el fin; el fin no puede ser anterior al inicio.',
  motivo_vacio: 'Escribe el motivo del receso.',
  segmento_invalido: 'Ese segmento ya no existe. Elige otro o deja «Todos los segmentos».',
  campus_invalido: 'Ese campus ya no existe. Elige otro o deja «Todos los campus».',
  equipo_invalido: 'Los recesos de Grupos de Vida se configuran por segmento o campus.',
}

/** The Spanish copy of an RPC error; an unknown one says what could not be done. */
export function mensajeErrorReceso(error: { readonly message?: string | null; readonly code?: string | null } | null, accion: 'guardar' | 'eliminar'): string {
  const codigo = error?.message?.trim() ?? ''
  return MENSAJES[codigo] ?? `No pudimos ${accion} el receso. Vuelve a intentarlo en unos minutos.`
}
