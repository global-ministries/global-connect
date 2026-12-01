/**
 * Maps a uno_a_uno_* function error (supabase/migrations/
 * 20261015120000_uno_a_uno_modelo.sql; T13: 20261201100000_uno_a_uno_acuerdos.sql
 * and 20261201110000_uno_a_uno_configuracion.sql) to the {error, message}
 * the server actions return. The functions already raise Spanish, user-facing messages;
 * only those known messages are passed through, never a raw Postgres one.
 */

export interface ErrorUnoAUno {
  readonly error: 'unauthorized' | 'forbidden' | 'invalid-input' | 'not-found' | 'unknown'
  readonly message: string
}

const SIN_SESION_DB = 'Debes iniciar sesión.'

const MENSAJES_CONOCIDOS: ReadonlySet<string> = new Set([
  'No lideras a esta persona.',
  'Solo quien lidera este 1 a 1 puede cambiarlo.',
  'La fecha del 1 a 1 debe ser futura.',
  'La fecha de un 1 a 1 realizado no puede ser futura.',
  'El resumen es obligatorio.',
  'Este 1 a 1 ya no está agendado.',
  'No encontramos este 1 a 1.',
  'La celebración no puede superar 500 caracteres.',
  // T13a: acuerdos.
  'Los acuerdos deben ser una lista.',
  'Puedes registrar hasta 20 acuerdos.',
  'Cada acuerdo necesita un texto.',
  'Un acuerdo no puede superar 300 caracteres.',
  'Los responsables de un acuerdo deben ser una lista.',
  'El responsable de un acuerdo debe ser una persona de este 1 a 1.',
  'La fecha límite de un acuerdo no es válida.',
  'Solo quien lidera este 1 a 1 puede cambiar sus acuerdos.',
  'El estado de un acuerdo debe ser pendiente, cumplido o descartado.',
  'Solo un acuerdo descartado lleva motivo.',
  'El motivo no puede superar 300 caracteres.',
  'No encontramos este acuerdo.',
  // T13b: configuración y línea del pastor.
  'Solo un administrador puede cambiar esta configuración.',
  'Solo un administrador puede ver esta configuración.',
  'Los días esperados deben estar entre 7 y 365.',
  'Las direcciones deben ser una lista.',
  'Esa dirección no existe.',
  'Cada dirección puede aparecer una sola vez.',
  'Esta persona no tiene el rol de pastor.',
  'El pastor y su cónyuge no pueden estar en su propia línea directa.',
  'No encontramos a esta persona.',
])

// 'Un acuerdo % no puede pasar a %.' (uno_a_uno_acuerdo_estado), filled with two estados.
const TRANSICION_ACUERDO = /^Un acuerdo (pendiente|cumplido|descartado) no puede pasar a (pendiente|cumplido|descartado)\.$/

export const MENSAJE_SIN_SESION = 'Necesitas iniciar sesión.'

function conocido(message: string | undefined, fallback: string): string {
  return message && (MENSAJES_CONOCIDOS.has(message) || TRANSICION_ACUERDO.test(message)) ? message : fallback
}

export function traducirErrorUnoAUno(
  error: { readonly code?: string; readonly message?: string },
  fallback: string,
): ErrorUnoAUno {
  switch (error.code) {
    case '42501':
      if (error.message === SIN_SESION_DB) return { error: 'unauthorized', message: MENSAJE_SIN_SESION }
      return { error: 'forbidden', message: conocido(error.message, 'No tienes permiso para hacer esto.') }
    case '22023':
      return { error: 'invalid-input', message: conocido(error.message, 'Revisa los datos e inténtalo de nuevo.') }
    case 'P0002':
      return { error: 'not-found', message: conocido(error.message, 'No encontramos este 1 a 1.') }
    default:
      return { error: 'unknown', message: fallback }
  }
}

/** Text limits shared by the dialogs (maxLength) and the server actions. */
export const LIMITES_UNO_A_UNO = {
  lugar: 200,
  resumen: 4000,
  notaPrivada: 4000,
  motivo: 300,
  celebracion: 500,
  // T13a: each acuerdo, how many per 1:1 and the motivo of a descartado.
  acuerdo: 300,
  acuerdos: 20,
  motivoDescarte: 300,
} as const
