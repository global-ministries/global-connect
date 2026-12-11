/**
 * «Quiero servir» (odd/tasks/recien-llegados.md T3, T4; S5): readers of the
 * RPCs of supabase/migrations/20261208380000_interes_servir.sql, the áreas
 * grouped by ministry, what the caller must act on and which actions a
 * request offers them (the database checks every action again). Pure and
 * client-safe.
 */

export type DestinoServir = 'dps' | 'estudiantes' | 'ninos'
export const DESTINOS_SERVIR: readonly DestinoServir[] = ['dps', 'estudiantes', 'ninos']
export const NOMBRE_DESTINO: Readonly<Record<DestinoServir, string>> = { dps: 'DPS', estudiantes: 'Estudiantes', ninos: 'Niños' }

/** interes_servir.comentario: at most 300 characters after trim. */
export const MAX_COMENTARIO = 300

export type EstadoServir = 'nuevo' | 'enviado' | 'contactado' | 'cerrado'

export interface AreaServir {
  readonly id: string
  readonly nombre: string
  readonly destino: DestinoServir
  readonly destinoNombre: string
}

export interface GrupoAreas {
  readonly destino: DestinoServir
  readonly nombre: string
  readonly areas: readonly AreaServir[]
}

export interface SolicitudServirMia {
  readonly id: string
  readonly estado: EstadoServir
  readonly comentario: string | null
  readonly creadoAt: string
  readonly areas: readonly { readonly id: string; readonly nombre: string }[]
}

export interface SolicitudServir {
  readonly id: string
  readonly estado: EstadoServir
  readonly destino: DestinoServir | null
  readonly comentario: string | null
  readonly creadoAt: string
  readonly enviadoAt: string | null
  readonly contactadoAt: string | null
  readonly persona: {
    readonly id: string
    readonly nombre: string
    readonly apellido: string
    readonly telefono: string | null
    readonly email: string | null
  }
  readonly areas: readonly { readonly id: string; readonly nombre: string; readonly destino: DestinoServir | null }[]
}

export interface BandejaServir {
  /** «El director de Dream Team»: sees every open request and sends the new ones. */
  readonly directorDreamTeam: boolean
  /** The ministries whose requests the caller handles as a leader. */
  readonly destinos: readonly DestinoServir[]
  /** Open requests, oldest first. */
  readonly solicitudes: readonly SolicitudServir[]
}

export interface AccionesSolicitud {
  readonly enviar: boolean
  readonly contactado: boolean
  readonly cerrar: boolean
}

type Registro = Record<string, unknown>

const objeto = (v: unknown): Registro | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Registro) : null)
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const destino = (v: unknown): DestinoServir | null => ((DESTINOS_SERVIR as readonly unknown[]).includes(v) ? (v as DestinoServir) : null)
const ESTADOS: readonly string[] = ['nuevo', 'enviado', 'contactado', 'cerrado']
const estado = (v: unknown): EstadoServir | null => (typeof v === 'string' && ESTADOS.includes(v) ? (v as EstadoServir) : null)
const lista = <T>(v: unknown, leer: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.map(leer).filter((x): x is T => x !== null) : [])

function leerArea(raw: unknown): AreaServir | null {
  const f = objeto(raw)
  const id = texto(f?.id)
  const nombre = texto(f?.nombre)
  const d = destino(f?.destino)
  return id && nombre && d ? { id, nombre, destino: d, destinoNombre: texto(f?.destino_nombre) ?? NOMBRE_DESTINO[d] } : null
}

export function leerAreasServir(raw: unknown): AreaServir[] {
  return lista(raw, leerArea)
}

/** By ministry, in the order the áreas come (interes_servir_areas sorts DPS, Estudiantes, Niños). */
export function agruparAreas(areas: readonly AreaServir[]): GrupoAreas[] {
  const grupos: { destino: DestinoServir; nombre: string; areas: AreaServir[] }[] = []
  for (const area of areas) {
    const grupo = grupos.find((g) => g.destino === area.destino)
    if (grupo) grupo.areas.push(area)
    else grupos.push({ destino: area.destino, nombre: area.destinoNombre, areas: [area] })
  }
  return grupos
}

const leerAreaSimple = (raw: unknown) => {
  const f = objeto(raw)
  const id = texto(f?.id)
  const nombre = texto(f?.nombre)
  return id && nombre ? { id, nombre } : null
}

export function leerSolicitudServirMia(raw: unknown): SolicitudServirMia | null {
  const f = objeto(raw)
  const id = texto(f?.id)
  const e = estado(f?.estado)
  if (!f || !id || !e) return null
  return { id, estado: e, comentario: texto(f.comentario), creadoAt: texto(f.created_at) ?? '', areas: lista(f.areas, leerAreaSimple) }
}

function leerSolicitud(raw: unknown): SolicitudServir | null {
  const f = objeto(raw)
  const id = texto(f?.id)
  const e = estado(f?.estado)
  const persona = objeto(f?.persona)
  const personaId = texto(persona?.id)
  if (!f || !id || !e || !persona || !personaId) return null
  return {
    id,
    estado: e,
    destino: destino(f.destino),
    comentario: texto(f.comentario),
    creadoAt: texto(f.created_at) ?? '',
    enviadoAt: texto(f.enviado_at),
    contactadoAt: texto(f.contactado_at),
    persona: {
      id: personaId,
      nombre: texto(persona.nombre) ?? '',
      apellido: texto(persona.apellido) ?? '',
      telefono: texto(persona.telefono),
      email: texto(persona.email),
    },
    areas: lista(f.areas, (a) => {
      const simple = leerAreaSimple(a)
      return simple ? { ...simple, destino: destino(objeto(a)?.destino) } : null
    }),
  }
}

export function leerBandejaServir(raw: unknown): BandejaServir | null {
  const f = objeto(raw)
  if (!f) return null
  return {
    directorDreamTeam: f.director_dream_team === true,
    destinos: lista(f.destinos, destino),
    solicitudes: lista(f.solicitudes, leerSolicitud),
  }
}

/** What the request lets the caller do, by the rules of interes_servir_enviar / _contactado / _cerrar. */
export function accionesSolicitud(b: Pick<BandejaServir, 'directorDreamTeam' | 'destinos'>, s: Pick<SolicitudServir, 'estado' | 'destino'>): AccionesSolicitud {
  const suyo = b.directorDreamTeam || (s.destino !== null && b.destinos.includes(s.destino))
  return {
    enviar: b.directorDreamTeam && s.estado === 'nuevo',
    contactado: suyo && s.estado === 'enviado',
    cerrar: suyo && s.estado !== 'cerrado' && (b.directorDreamTeam || s.estado !== 'nuevo'),
  }
}

/**
 * The requests waiting for the caller (the home's «Para responder»): the new
 * ones for the Dream Team director, the sent and not yet contacted ones of
 * their ministry for a leader.
 */
export function porAtenderServir(b: BandejaServir): number {
  return b.solicitudes.filter((s) => esPorAtender(b, s)).length
}

/** Whether this request waits for the caller (see porAtenderServir). */
export function esPorAtender(b: Pick<BandejaServir, 'directorDreamTeam' | 'destinos'>, s: Pick<SolicitudServir, 'estado' | 'destino'>): boolean {
  return (b.directorDreamTeam && s.estado === 'nuevo') || (s.estado === 'enviado' && s.destino !== null && b.destinos.includes(s.destino))
}
