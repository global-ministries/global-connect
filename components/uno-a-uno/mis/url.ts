/**
 * The state of «Mis 1 a 1» that lives in the URL (docs/design-system/
 * patterns.md#url-synced-filters): the pressed indicator (?filtro=), the
 * selected day (?dia=), the month of the mini calendar (?mes=) and the
 * person whose acuerdos are open (?persona=). Anything malformed reads as
 * absent. ?vista= belongs to the tabs and is left untouched.
 */

import { esFechaReal } from '@/lib/uno-a-uno/fecha'

import { FILTROS_LIDER, type FiltroLider } from './modelo'

export interface EstadoUrlMis {
  readonly filtro: FiltroLider | null
  readonly dia: string | null
  readonly mes: string | null
  readonly persona: string | null
}

export const ESTADO_URL_VACIO: EstadoUrlMis = { filtro: null, dia: null, mes: null, persona: null }

type Parametro = string | readonly string[] | undefined

function uno(valor: Parametro): string | null {
  const v = Array.isArray(valor) ? valor[0] : valor
  return typeof v === 'string' && v !== '' ? v : null
}

const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const ID_RE = /^[0-9a-f-]{1,64}$/i

export function leerEstadoUrl(params: Readonly<Record<string, Parametro>> | undefined): EstadoUrlMis {
  const filtro = uno(params?.filtro)
  const dia = uno(params?.dia)
  const mes = uno(params?.mes)
  const persona = uno(params?.persona)
  return {
    filtro: filtro && (FILTROS_LIDER as readonly string[]).includes(filtro) ? (filtro as FiltroLider) : null,
    dia: dia && esFechaReal(dia) ? dia : null,
    mes: mes && MES_RE.test(mes) ? mes : null,
    persona: persona && ID_RE.test(persona) ? persona : null,
  }
}

/** The query with this state written over `actual` (other keys kept), without the leading «?». */
export function escribirEstadoUrl(estado: EstadoUrlMis, actual: string): string {
  const params = new URLSearchParams(actual)
  for (const clave of ['filtro', 'dia', 'mes', 'persona'] as const) {
    const valor = estado[clave]
    if (valor) params.set(clave, valor)
    else params.delete(clave)
  }
  return params.toString()
}
