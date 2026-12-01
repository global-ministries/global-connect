/**
 * «Mis 1 a 1» (odd/tasks/uno-a-uno.md, T13d-2): what the leader and the member
 * views derive from the rows the page loads (mis_dirigidos, mis_uno_a_uno,
 * mis_acuerdos, mis_dias_esperados). Pure, so the screens and the tests share
 * it. The parsing, counting and grouping live in lib/uno-a-uno (vista,
 * acuerdos, seguimiento); this file only arranges them for the screen.
 */

import type { MetricaAtencion } from '@/components/ui/metricas-atencion'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { hoyEnCaracas, partesEnCaracas } from '@/lib/uno-a-uno/fecha'
import { estadoPropioLider, tiempoSinUnoAUno } from '@/lib/uno-a-uno/seguimiento'
import {
  nombresDe,
  personas as personasDe,
  type DirigidoFila,
  type LiderActual,
  type PersonaUnoAUno,
  type UnoAUno,
} from '@/lib/uno-a-uno/vista'

/** Someone of the user's first line (mis_dirigidos). */
export interface PersonaLinea extends PersonaUnoAUno {
  readonly contextos: readonly string[]
  readonly conyugeId: string | null
  /** The user's own spouse when that spouse also leads this person: they join the leader side by default (S13.18). */
  readonly conyugeLider: PersonaUnoAUno | null
}

/** One choice of «Con quién»: a person, or a couple the user leads (shown once). */
export interface OpcionPersona {
  /** The id sent as dirigidoId when the 1:1 is «en pareja». */
  readonly valor: string
  /** One person, or both spouses when the user leads both (then the spouse joins by default, S13.18). */
  readonly personas: readonly PersonaLinea[]
  readonly contexto: string
}

/** The first line, one entry per person, in the received order. */
export function personasPrimeraLinea(filas: readonly DirigidoFila[]): PersonaLinea[] {
  const vistas = new Set<string>()
  const result: PersonaLinea[] = []
  for (const fila of filas) {
    if (!fila?.usuario_id || !fila.nombre || vistas.has(fila.usuario_id)) continue
    vistas.add(fila.usuario_id)
    result.push({
      id: fila.usuario_id,
      nombre: fila.nombre,
      apellido: fila.apellido ?? null,
      contextos: [...(fila.contextos ?? [])],
      conyugeId: fila.conyuge_id ?? null,
      conyugeLider: personasDe([fila.conyuge_lider])[0] ?? null,
    })
  }
  return result
}

function contextoDe(personas: readonly PersonaLinea[]): string {
  return [...new Set(personas.flatMap((p) => p.contextos))].sort((a, b) => a.localeCompare(b, 'es')).join(', ')
}

/** The «Con quién» choices: a couple the user leads shows once, like opcionesDirigidos. */
export function opcionesPersonas(linea: readonly PersonaLinea[]): OpcionPersona[] {
  const porId = new Map(linea.map((p) => [p.id, p]))
  const vistas = new Set<string>()
  const opciones: OpcionPersona[] = []
  for (const persona of linea) {
    if (vistas.has(persona.id)) continue
    vistas.add(persona.id)
    const conyuge = persona.conyugeId ? porId.get(persona.conyugeId) : undefined
    if (conyuge) vistas.add(conyuge.id)
    const personas = conyuge ? [persona, conyuge] : [persona]
    opciones.push({ valor: persona.id, personas, contexto: contextoDe(personas) })
  }
  return opciones
}

/** The choice that holds this person (either spouse of a couple). */
export function opcionDePersona(opciones: readonly OpcionPersona[], personaId: string | null | undefined): OpcionPersona | null {
  if (!personaId) return null
  return opciones.find((o) => o.personas.some((p) => p.id === personaId)) ?? null
}

export function nombreCompleto(p: Pick<PersonaUnoAUno, 'nombre' | 'apellido'>): string {
  return nombresDe([p])
}

/** The given names («María Laura»), as the screens call people. */
export function primerNombre(p: Pick<PersonaUnoAUno, 'nombre'>): string {
  return p.nombre.trim()
}

/** "Ana", "Ana y Luis", "Ana, Luis y Pedro". */
export function unirConY(partes: readonly string[]): string {
  if (partes.length <= 1) return partes[0] ?? ''
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

/** The other side of the user in a 1:1. */
export function otroLado(u: Pick<UnoAUno, 'miLado' | 'lideres' | 'dirigidos'>): readonly PersonaUnoAUno[] {
  return u.miLado === 'lider' ? u.dirigidos : u.lideres
}

// ─── Dates (Caracas calendar days, YYYY-MM-DD) ───

const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const
export const MESES_LARGOS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

const MS_POR_DIA = 86_400_000

function partesFecha(fecha: string): { y: number; m: number; d: number } {
  const [y, m, d] = fecha.split('-').map(Number)
  return { y, m, d }
}

function utc(fecha: string): Date {
  const { y, m, d } = partesFecha(fecha)
  return new Date(Date.UTC(y, m - 1, d))
}

function aFecha(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function sumarDias(fecha: string, dias: number): string {
  return aFecha(new Date(utc(fecha).getTime() + dias * MS_POR_DIA))
}

/** 0 = domingo … 6 = sábado. */
export function diaDeSemana(fecha: string): number {
  return utc(fecha).getUTCDay()
}

/** The Caracas day of an instant. */
export function fechaDe(instante: string): string {
  return partesEnCaracas(instante).fecha
}

/** "jue 3 dic". */
export function fechaCorta(fecha: string): string {
  const { m, d } = partesFecha(fecha)
  return `${DIAS_CORTOS[diaDeSemana(fecha)]} ${d} ${MESES_CORTOS[m - 1]}`
}

/** "Jueves 3 de diciembre". */
export function fechaLarga(fecha: string): string {
  const { m, d } = partesFecha(fecha)
  const dia = DIAS_LARGOS[diaDeSemana(fecha)]
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d} de ${MESES_LARGOS[m - 1]}`
}

/** "28 nov 2026". */
export function fechaConAnio(fecha: string): string {
  const { y, m, d } = partesFecha(fecha)
  return `${d} ${MESES_CORTOS[m - 1]} ${y}`
}

/** The parts of the date block of an agenda row: "DIC" / 3 / "JUE". */
export function bloqueFecha(fecha: string): { mes: string; dia: number; semana: string } {
  const { m, d } = partesFecha(fecha)
  return { mes: MESES_CORTOS[m - 1], dia: d, semana: DIAS_CORTOS[diaDeSemana(fecha)] }
}

/** "18:30" → "6:30 p. m.". */
export function hora12(hora: string): string {
  const [h, min] = hora.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(min)) return ''
  return `${h % 12 === 0 ? 12 : h % 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`
}

/** The Caracas time of an instant, "6:30 p. m.". */
export function horaDe(instante: string): string {
  return hora12(partesEnCaracas(instante).hora)
}

/** "Jueves 3 de diciembre, 6:30 p. m.". */
export function fechaHoraLarga(instante: string): string {
  const fecha = fechaDe(instante)
  return fecha ? `${fechaLarga(fecha)}, ${horaDe(instante)}` : ''
}

/** Monday to Sunday of the Caracas week of `hoy`. */
export function semanaDe(hoy: string): { inicio: string; fin: string } {
  const inicio = sumarDias(hoy, -((diaDeSemana(hoy) + 6) % 7))
  return { inicio, fin: sumarDias(inicio, 6) }
}

/** "2026-12" → "2027-01" (delta 1) or "2026-11" (delta -1). */
export function moverMes(mes: string, delta: number): string {
  const [y, m] = mes.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 + delta, 1))
  return aFecha(date).slice(0, 7)
}

// ─── Leader view ───

/** The metric that filters the screen, from the URL (?filtro=). */
export type FiltroLider = 'ultimo' | 'vencidos' | 'semana' | 'pendientes'

export const FILTROS_LIDER: readonly FiltroLider[] = ['ultimo', 'vencidos', 'semana', 'pendientes']

/** «Hace 1 día», «Hoy», «Aún ninguno»: the text value of «Tu último 1 a 1». */
function textoUltimo(dias: number | null): string {
  if (dias === null) return 'Aún ninguno'
  if (dias === 0) return 'Hoy'
  return dias === 1 ? 'Hace 1 día' : `Hace ${dias} días`
}

/** The acuerdos the user marks (leader side of their 1:1, S13.2). */
function acuerdosQueMarco(acuerdos: readonly Acuerdo[]): Acuerdo[] {
  return acuerdos.filter((a) => a.miLado === 'lider')
}

/** The scheduled 1:1s the user leads, soonest first. */
function agendadosQueLidero(lista: readonly UnoAUno[]): UnoAUno[] {
  return lista
    .filter((u) => u.estado === 'agendado' && u.miLado === 'lider')
    .sort((a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime())
}

function primerosNombresDe(acuerdos: readonly Acuerdo[]): string[] {
  const nombres: string[] = []
  for (const a of acuerdos) {
    for (const p of a.dirigidos) {
      const nombre = primerNombre(p)
      if (!nombres.includes(nombre)) nombres.push(nombre)
    }
  }
  return nombres
}

function claveOtros(a: Acuerdo): string {
  return a.dirigidos
    .map((p) => p.id)
    .sort()
    .join(',')
}

/**
 * The four indicators of «Mis 1 a 1» (S13.7, S13.23): the leader's own status
 * against the expected days, then the acuerdos the user marks that are
 * vencidos, the 1:1s the user leads this week and every pending acuerdo.
 */
export function metricasLider(
  lista: readonly UnoAUno[],
  acuerdos: readonly Acuerdo[],
  diasEsperados: number,
  filtro: FiltroLider | null,
  ahora: Date = new Date(),
): MetricaAtencion[] {
  const propio = estadoPropioLider(lista, diasEsperados, ahora)
  const mios = acuerdosQueMarco(acuerdos)
  const pendientes = mios.filter((a) => a.estado === 'pendiente')
  const vencidos = pendientes.filter((a) => a.vencido)
  const { inicio, fin } = semanaDe(hoyEnCaracas(ahora))
  const semana = agendadosQueLidero(lista).filter((u) => {
    const fecha = fechaDe(u.fechaHora)
    return fecha >= inicio && fecha <= fin
  })
  const primeroSemana = semana[0]
  const conQuienes = new Set(pendientes.map(claveOtros)).size

  return [
    {
      id: 'ultimo',
      etiqueta: 'Tu último 1 a 1',
      valor: textoUltimo(propio.dias),
      pista: `Se espera al menos uno cada ${diasEsperados} días`,
      tono: propio.dias === null ? 'muted' : propio.atrasado ? 'warning' : 'success',
      activa: filtro === 'ultimo',
    },
    {
      id: 'vencidos',
      etiqueta: 'Acuerdos vencidos',
      valor: vencidos.length,
      pista: vencidos.length ? `De ${unirConY(primerosNombresDe(vencidos))}` : 'Ninguno',
      tono: vencidos.length ? 'danger' : 'success',
      activa: filtro === 'vencidos',
    },
    {
      id: 'semana',
      etiqueta: 'Esta semana',
      valor: semana.length,
      pista: primeroSemana
        ? `${primerNombre(primeroSemana.dirigidos[0] ?? { nombre: '' })}, ${fechaCorta(fechaDe(primeroSemana.fechaHora))}`
        : 'Nada agendado',
      tono: 'info',
      activa: filtro === 'semana',
    },
    {
      id: 'pendientes',
      etiqueta: 'Acuerdos pendientes',
      valor: pendientes.length,
      pista: pendientes.length === 0 ? 'Ninguno' : conQuienes === 1 ? 'Con 1 persona' : `Entre ${conQuienes} personas`,
      tono: pendientes.length ? 'warning' : 'success',
      activa: filtro === 'pendientes',
    },
  ]
}

export interface FilaMasTiempo {
  readonly persona: PersonaLinea
  readonly dias: number | null
  /** The next 1:1 the user leads with this person, if any. */
  readonly proximo: UnoAUno | null
}

/** The next scheduled 1:1 the user leads with this person. */
export function proximoCon(lista: readonly UnoAUno[], personaId: string): UnoAUno | null {
  return agendadosQueLidero(lista).find((u) => u.dirigidos.some((p) => p.id === personaId)) ?? null
}

/** «Más tiempo sin 1 a 1 contigo»: the first line, longest without a realizado 1:1 first (informative, S13.23). */
export function masTiempoSinUnoAUno(linea: readonly PersonaLinea[], lista: readonly UnoAUno[], ahora: Date = new Date()): FilaMasTiempo[] {
  return tiempoSinUnoAUno(linea, lista, ahora).map((fila) => ({
    persona: fila.persona,
    dias: fila.dias,
    proximo: proximoCon(lista, fila.persona.id),
  }))
}

/** «hace 43 días», «hoy», «nunca». */
export function textoHaceCorto(dias: number | null): string {
  if (dias === null) return 'nunca'
  if (dias === 0) return 'hoy'
  return dias === 1 ? 'hace 1 día' : `hace ${dias} días`
}

// ─── Leaders of the user (member view and «Quienes te lideran») ───

export interface LiderDelUsuario {
  /** The ids of the leader side (a couple leads together). */
  readonly clave: string
  readonly personas: readonly PersonaUnoAUno[]
  /** What they lead the user by today (mis_lideres); none for a leader who no longer does. */
  readonly contextos: readonly string[]
  /** Days since the last realizado 1:1 with any of them; null = never. */
  readonly dias: number | null
  /** The acuerdos of those 1:1s, read-only for the user (S13.3, S13.5). */
  readonly acuerdos: readonly Acuerdo[]
}

function claveDe(personas: readonly PersonaUnoAUno[]): string {
  return personas
    .map((p) => p.id)
    .sort()
    .join(',')
}

/**
 * Who leads the user (S13.5): everyone who leads them today (`actuales`,
 * mis_lideres; a couple who both lead the user is one entry), plus every
 * leader side of the 1:1s where the user is on the dirigido side, with their
 * acuerdos. A 1:1 held by part of today's couple joins that couple's entry;
 * one held by a current leader with someone who no longer leads the user
 * joins the current leader's entry, so a person is in one card only; a leader
 * side where nobody leads the user today keeps its own (S13.15). Sorted by
 * name.
 */
export function lideresDelUsuario(
  lista: readonly UnoAUno[],
  acuerdos: readonly Acuerdo[],
  actuales: readonly LiderActual[] = [],
  ahora: Date = new Date(),
): LiderDelUsuario[] {
  type Grupo = { personas: readonly PersonaUnoAUno[]; contextos: readonly string[]; acuerdos: Acuerdo[] }
  const grupos = new Map<string, Grupo>()
  const porId = new Map(actuales.map((l) => [l.id, l]))
  // The entry of each of today's leaders.
  const unidadDe = new Map<string, string>()
  for (const lider of actuales) {
    if (unidadDe.has(lider.id)) continue
    const conyuge = lider.conyugeId ? porId.get(lider.conyugeId) : undefined
    const unidad = conyuge && !unidadDe.has(conyuge.id) ? [lider, conyuge] : [lider]
    const clave = claveDe(unidad)
    for (const p of unidad) unidadDe.set(p.id, clave)
    grupos.set(clave, {
      personas: unidad.map(({ id, nombre, apellido }) => ({ id, nombre, apellido })),
      contextos: [...new Set(unidad.flatMap((p) => p.contextos))].sort((a, b) => a.localeCompare(b, 'es')),
      acuerdos: [],
    })
  }
  function grupoDe(lideres: readonly PersonaUnoAUno[]): Grupo {
    const actual = lideres.map((p) => unidadDe.get(p.id)).find((c) => c !== undefined)
    const clave = actual ?? claveDe(lideres)
    const grupo = grupos.get(clave) ?? { personas: lideres, contextos: [], acuerdos: [] }
    grupos.set(clave, grupo)
    return grupo
  }
  for (const u of lista) {
    if (u.miLado === 'dirigido' && u.lideres.length > 0) grupoDe(u.lideres)
  }
  for (const a of acuerdos) {
    if (a.miLado === 'dirigido' && a.lideres.length > 0) grupoDe(a.lideres).acuerdos.push(a)
  }
  const dirigidoDe = lista.filter((u) => u.miLado === 'dirigido')
  return [...grupos.entries()]
    .map(([clave, grupo]) => {
      const dias = tiempoSinUnoAUno(grupo.personas, dirigidoDe, ahora)
        .map((t) => t.dias)
        .filter((d): d is number => d !== null)
      return {
        clave,
        personas: grupo.personas,
        contextos: grupo.contextos,
        dias: dias.length ? Math.min(...dias) : null,
        acuerdos: grupo.acuerdos,
      }
    })
    .sort((a, b) => nombresDe(a.personas).localeCompare(nombresDe(b.personas), 'es') || a.clave.localeCompare(b.clave))
}

/** «Llevas 43 días sin 1 a 1 con Daniel» / «Aún no has tenido 1 a 1 con Carlos» (S13.23). */
export function lineaTiempoConLider(lider: Pick<LiderDelUsuario, 'personas' | 'dias'>): string {
  const nombres = unirConY(lider.personas.map(primerNombre))
  if (lider.dias === null) return `Aún no has tenido 1 a 1 con ${nombres}`
  if (lider.dias === 0) return `Tuviste 1 a 1 hoy con ${nombres}`
  return lider.dias === 1 ? `Llevas 1 día sin 1 a 1 con ${nombres}` : `Llevas ${lider.dias} días sin 1 a 1 con ${nombres}`
}

// ─── Summary lines of the hero ───

export interface ResumenLider {
  readonly personas: number
  readonly agendadosMes: number
  readonly pendientes: number
  readonly vencidos: number
  /** No 1:1 at all yet, from either side. */
  readonly sinUnoAUno: boolean
}

/** «Tu primera línea: 5 personas · 4 agendados este mes · 7 acuerdos pendientes, 2 vencidos». */
export function resumenLider(
  linea: readonly PersonaLinea[],
  lista: readonly UnoAUno[],
  acuerdos: readonly Acuerdo[],
  ahora: Date = new Date(),
): ResumenLider {
  const mes = hoyEnCaracas(ahora).slice(0, 7)
  const pendientes = acuerdosQueMarco(acuerdos).filter((a) => a.estado === 'pendiente')
  return {
    personas: linea.length,
    agendadosMes: agendadosQueLidero(lista).filter((u) => fechaDe(u.fechaHora).startsWith(mes)).length,
    pendientes: pendientes.length,
    vencidos: pendientes.filter((a) => a.vencido).length,
    sinUnoAUno: lista.length === 0,
  }
}

export interface ResumenMiembro {
  readonly lideres: number
  /** YYYY-MM-DD of the next scheduled 1:1, if any. */
  readonly proximo: string | null
  readonly pendientes: number
}

/**
 * «Te lideran 3 personas · próximo 1 a 1 el jue 3 dic · 3 acuerdos pendientes».
 * The leaders are today's (mis_lideres) when known, else those of the 1:1s.
 */
export function resumenMiembro(
  lista: readonly UnoAUno[],
  acuerdos: readonly Acuerdo[],
  actuales: readonly LiderActual[] = [],
): ResumenMiembro {
  const lideres = actuales.length
    ? new Set(actuales.map((l) => l.id))
    : new Set(lista.filter((u) => u.miLado === 'dirigido').flatMap((u) => u.lideres.map((p) => p.id)))
  const proximo = lista
    .filter((u) => u.estado === 'agendado' && u.miLado === 'dirigido')
    .sort((a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime())[0]
  return {
    lideres: lideres.size,
    proximo: proximo ? fechaDe(proximo.fechaHora) : null,
    pendientes: acuerdos.filter((a) => a.miLado === 'dirigido' && a.estado === 'pendiente').length,
  }
}

// ─── Responsables (S13.1: people of that 1 a 1) ───

export interface OpcionResponsable {
  /** The ids joined by commas, sorted; '' = sin responsable. */
  readonly valor: string
  readonly etiqueta: string
}

export function valorResponsables(ids: readonly string[]): string {
  return [...ids].sort().join(',')
}

export function idsDeValor(valor: string): string[] {
  return valor ? valor.split(',') : []
}

/**
 * The responsable choices: each person (the user reads «Tú»), every one of
 * them together when there are two or more, and «Sin responsable». A
 * `actual` set that is none of those keeps its own choice, so editing never
 * loses it.
 */
export function opcionesResponsable(
  personas: readonly PersonaUnoAUno[],
  yoId: string | null,
  actual: readonly string[] = [],
): OpcionResponsable[] {
  const etiqueta = (p: PersonaUnoAUno) => (p.id === yoId ? 'Tú' : nombreCompleto(p))
  const opciones: OpcionResponsable[] = personas.map((p) => ({ valor: p.id, etiqueta: etiqueta(p) }))
  if (personas.length > 1) {
    opciones.push({
      valor: valorResponsables(personas.map((p) => p.id)),
      etiqueta: personas.length === 2 ? 'Las dos personas' : `Las ${personas.length} personas`,
    })
  }
  const valorActual = valorResponsables(actual)
  if (valorActual && !opciones.some((o) => o.valor === valorActual)) {
    const nombres = actual.map((id) => personas.find((p) => p.id === id)).filter((p): p is PersonaUnoAUno => Boolean(p))
    opciones.push({ valor: valorActual, etiqueta: unirConY(nombres.map(etiqueta)) || 'Responsables actuales' })
  }
  opciones.push({ valor: '', etiqueta: 'Sin responsable' })
  return opciones
}

// ─── Acuerdo lines ───

/** «Vence el jue 3 dic» / «Venció el 25 nov» / «Para el 15 dic» / «Sin fecha». */
export function lineaFechaLimite(a: Pick<Acuerdo, 'fechaLimite' | 'vencido' | 'estado'>, hoy: string): string {
  if (!a.fechaLimite) return 'Sin fecha'
  const { m, d } = partesFecha(a.fechaLimite)
  const corta = `${d} ${MESES_CORTOS[m - 1]}`
  if (a.estado === 'pendiente' && a.vencido) return `Venció el ${corta}`
  if (a.estado === 'pendiente' && a.fechaLimite <= sumarDias(hoy, 7)) return `Vence el ${fechaCorta(a.fechaLimite)}`
  return `Para el ${corta}`
}

/** The name of a person of the acuerdo's 1:1 by id; «ti» for the user. */
function quienEs(a: Pick<Acuerdo, 'lideres' | 'dirigidos'>, id: string | null, yoId: string | null): string {
  if (!id) return ''
  if (id === yoId) return 'ti'
  const persona = [...a.lideres, ...a.dirigidos].find((p) => p.id === id)
  return persona ? primerNombre(persona) : ''
}

/** «etiqueta · quién · cuándo» of an acuerdo mark; null when it has no date. */
function marca(etiqueta: string, a: Acuerdo, instante: string | null, por: string | null, yoId: string | null): string | null {
  if (!instante) return null
  const quien = quienEs(a, por, yoId)
  const { m, d } = partesFecha(fechaDe(instante))
  return [etiqueta, quien === 'ti' ? 'tú' : quien, `${d} ${MESES_CORTOS[m - 1]}`].filter(Boolean).join(' · ')
}

/** «editado · María Laura · 30 nov» (S13.19), visible to both sides. */
export function marcaEditado(a: Acuerdo, yoId: string | null): string | null {
  return marca('editado', a, a.editadoEn, a.editadoPor, yoId)
}

/** «reabierto · María Laura · 1 dic» (S13.2), visible to both sides. */
export function marcaReabierto(a: Acuerdo, yoId: string | null): string | null {
  return marca('reabierto', a, a.reabiertoEn ?? null, a.reabiertoPor ?? null, yoId)
}

/** «Cumplido el 20 nov» / «Descartado el 28 nov». */
export function lineaCierre(a: Acuerdo): string | null {
  const instante = a.estado === 'cumplido' ? a.cumplidoEn : a.estado === 'descartado' ? a.descartadoEn : null
  if (!instante) return null
  const { m, d } = partesFecha(fechaDe(instante))
  return `${a.estado === 'cumplido' ? 'Cumplido' : 'Descartado'} el ${d} ${MESES_CORTOS[m - 1]}`
}
