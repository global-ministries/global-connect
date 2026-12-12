/**
 * «Personas en un grupo que no corresponde» (odd/tasks/recesos-y-temporadas.md,
 * T5; S5, S7): the reader of gdv_genero_no_coincide()
 * (supabase/migrations/20261208500000_segmentos_genero.sql), its loader with
 * the caller's session client (the RPC applies the audience and the scope)
 * and the grouping by group of the page. A caso missing its group, person or
 * segment gender is dropped.
 */
import { leerGeneroSegmento, type GeneroSegmento } from './genero'

export interface CasoGenero {
  readonly grupoId: string
  readonly grupo: string
  readonly segmentoId: string
  readonly segmento: string
  readonly segmentoGenero: GeneroSegmento
  readonly campus: string | null
  readonly usuarioId: string
  readonly nombre: string
  readonly apellido: string
  /** usuarios.genero: Masculino or Femenino. */
  readonly genero: string
  /** The role in the group: Líder, Colíder or Miembro. */
  readonly rol: string
}

export interface ReporteGenero {
  readonly alcance: string
  readonly casos: readonly CasoGenero[]
}

type Objeto = Record<string, unknown>

const esObjeto = (valor: unknown): valor is Objeto => typeof valor === 'object' && valor !== null && !Array.isArray(valor)
const texto = (valor: unknown): string | null => (typeof valor === 'string' && valor.trim() !== '' ? valor : null)

function leerCaso(valor: unknown): CasoGenero | null {
  if (!esObjeto(valor)) return null
  const grupoId = texto(valor.grupo_id)
  const segmentoId = texto(valor.segmento_id)
  const usuarioId = texto(valor.usuario_id)
  const segmentoGenero = leerGeneroSegmento(valor.segmento_genero)
  if (!grupoId || !segmentoId || !usuarioId || !segmentoGenero) return null
  return {
    grupoId,
    grupo: texto(valor.grupo) ?? 'Grupo sin nombre',
    segmentoId,
    segmento: texto(valor.segmento) ?? '',
    segmentoGenero,
    campus: texto(valor.campus),
    usuarioId,
    nombre: texto(valor.nombre) ?? '',
    apellido: texto(valor.apellido) ?? '',
    genero: texto(valor.genero) ?? '',
    rol: texto(valor.rol) ?? '',
  }
}

/** The payload, or null when it is not one. */
export function leerReporteGenero(datos: unknown): ReporteGenero | null {
  if (!esObjeto(datos)) return null
  const alcance = texto(datos.alcance)
  if (!alcance || !Array.isArray(datos.casos)) return null
  return { alcance, casos: datos.casos.flatMap((c) => leerCaso(c) ?? []) }
}

export interface ClienteReporteGenero {
  rpc(nombre: 'gdv_genero_no_coincide'): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>
}

export type ResultadoReporteGenero =
  | { readonly tipo: 'listo'; readonly reporte: ReporteGenero }
  | { readonly tipo: 'sin_acceso' }
  | { readonly tipo: 'error'; readonly mensaje: string }

const SIN_DATOS = 'No se pudo cargar la lista. Recarga la página.'

export async function cargarReporteGenero(supabase: ClienteReporteGenero): Promise<ResultadoReporteGenero> {
  const { data, error } = await supabase.rpc('gdv_genero_no_coincide')
  if (error?.code === '42501') return { tipo: 'sin_acceso' }
  if (error) {
    console.error('[grupos-vida/reportes/genero] gdv_genero_no_coincide failed', error)
    return { tipo: 'error', mensaje: SIN_DATOS }
  }
  const reporte = leerReporteGenero(data)
  if (!reporte) {
    console.error('[grupos-vida/reportes/genero] gdv_genero_no_coincide: unexpected payload')
    return { tipo: 'error', mensaje: SIN_DATOS }
  }
  return { tipo: 'listo', reporte }
}

export interface GrupoConCasos {
  readonly grupoId: string
  readonly grupo: string
  readonly segmento: string
  readonly segmentoGenero: GeneroSegmento
  readonly campus: string | null
  readonly personas: readonly CasoGenero[]
}

/** One entry per group, in the payload order (segmento, grupo), with its people. */
export function agruparPorGrupo(casos: readonly CasoGenero[]): GrupoConCasos[] {
  const grupos = new Map<string, { base: CasoGenero; personas: CasoGenero[] }>()
  casos.forEach((caso) => {
    const grupo = grupos.get(caso.grupoId)
    if (grupo) grupo.personas.push(caso)
    else grupos.set(caso.grupoId, { base: caso, personas: [caso] })
  })
  return [...grupos.values()].map(({ base, personas }) => ({
    grupoId: base.grupoId,
    grupo: base.grupo,
    segmento: base.segmento,
    segmentoGenero: base.segmentoGenero,
    campus: base.campus,
    personas,
  }))
}
