/**
 * What the home shows of each group where the person is Miembro or Colíder
 * (odd/tasks/home-por-rol.md T3, S6; design/home-por-rol 4b): leaders, next
 * meeting, place, how many of the last meetings they went to, and the links
 * «Cómo llegar» and «Escribir al líder». The day, hour, host home, address and
 * coordinates come only from gdv_mi_proxima_reunion() (odd/tasks/gdv-lider-miembro.md
 * S3), read once for every group: it answers only for groups where the person
 * is a current member of a running group, so any other group, or a failed
 * read, has no place and no map. Every field degrades on its own: a
 * source that fails, throws or takes longer than TIEMPO_MAXIMO_MS leaves its
 * fields empty and is logged; the card still shows what is known.
 */
import { enlaceWhatsapp } from '@/lib/utils/telefono'

import type { ClienteInicio } from './cargar-hechos'

export type ReunionGrupo = { fecha: string; hora: string | null }

export type DatosGrupoMiembro = {
  grupoId: string
  nombre: string | null
  /** Full names of the group's Líderes. */
  lideres: string[]
  proximaReunion: ReunionGrupo | null
  /** Name of the host home (casas_anfitrionas.nombre_lugar). */
  casa: string | null
  /** Street and barrio. */
  lugar: string | null
  referencia: string | null
  /** For the read-only map. */
  coordenadas: { lat: number; lng: number } | null
  comoLlegar: string | null
  /** WhatsApp of the first leader with a mobile number. */
  escribirLider: string | null
  /** null when there is no past meeting or it could not be read. */
  asistencia: { fui: number; de: number } | null
}

export type PedidoGruposMiembro = {
  authId: string
  usuarioId: string
  /** YYYY-MM-DD in Caracas. */
  hoy: string
  grupos: { grupoId: string; nombre: string | null }[]
}

const TIEMPO_MAXIMO_MS = 3000
const ULTIMAS_REUNIONES = 8
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

type Respuesta = { data: unknown; error: { message?: string } | null }

/** Runs `leer` with the time limit; a failure is logged and gives `vacio`. Also used by the group birthdays. */
export async function intentar<T>(fuente: string, leer: () => PromiseLike<T>, vacio: T): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined
  const limite = new Promise<never>((_, rechazar) => {
    reloj = setTimeout(() => rechazar(new Error(`más de ${TIEMPO_MAXIMO_MS} ms`)), TIEMPO_MAXIMO_MS)
  })
  try {
    return await Promise.race([leer(), limite])
  } catch (error) {
    console.error(`Inicio: no se pudo leer ${fuente}:`, error instanceof Error ? error.message : error)
    return vacio
  } finally {
    clearTimeout(reloj)
  }
}

export async function datos(consulta: PromiseLike<Respuesta>): Promise<unknown> {
  const { data, error } = await consulta
  if (error) throw new Error(error.message ?? 'error de Supabase')
  return data
}

const objeto = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

const filas = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.map(objeto).filter((f): f is Record<string, unknown> => f !== null) : []

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** `19:30:00` → `19:30`. */
const hora = (v: unknown): string | null => texto(v)?.slice(0, 5) ?? null

/** The first date from `hoy` (included) that falls on `dia`. */
function proximoDia(hoy: string, dia: string): string | null {
  const objetivo = DIAS.indexOf(dia)
  if (objetivo < 0) return null
  const fecha = new Date(`${hoy}T00:00:00Z`)
  fecha.setUTCDate(fecha.getUTCDate() + ((objetivo - fecha.getUTCDay() + 7) % 7))
  return fecha.toISOString().slice(0, 10)
}

type Detalle = Pick<DatosGrupoMiembro, 'nombre' | 'lideres' | 'escribirLider'>

function aDetalle(data: unknown): Detalle {
  const g = objeto(data)
  if (!g) throw new Error('sin detalle')
  const lideres = filas(g.miembros).filter((m) => m.rol === 'Líder')
  return {
    nombre: texto(g.nombre),
    lideres: lideres.map((m) => [texto(m.nombre), texto(m.apellido)].filter(Boolean).join(' ')).filter(Boolean),
    escribirLider: lideres.map((m) => enlaceWhatsapp(texto(m.telefono))).find((e) => e !== null) ?? null,
  }
}

type Lugar = Pick<DatosGrupoMiembro, 'casa' | 'lugar' | 'referencia' | 'coordenadas' | 'comoLlegar'> & {
  reunionHabitual: ReunionGrupo | null
}

/** The rows of gdv_mi_proxima_reunion() by group id. */
function aLugares(data: unknown, hoy: string): Map<string, Lugar> {
  if (!Array.isArray(data)) throw new Error('sin próxima reunión')
  const lugares = new Map<string, Lugar>()
  for (const f of filas(data)) {
    const grupoId = texto(f.grupo_id)
    if (!grupoId) continue
    const lat = numero(f.latitud)
    const lng = numero(f.longitud)
    // 0,0 is not a place (as puntoDelMapa in GrupoDetailClient): no map, the link goes by the address.
    const coordenadas = lat !== null && lng !== null && !(lat === 0 && lng === 0) ? { lat, lng } : null
    const lugar = [texto(f.calle), texto(f.barrio)].filter(Boolean).join(', ') || null
    const consulta = coordenadas ? `${coordenadas.lat},${coordenadas.lng}` : lugar
    const dia = texto(f.dia_reunion)
    const fecha = dia ? proximoDia(hoy, dia) : null
    lugares.set(grupoId, {
      casa: texto(f.casa_nombre),
      lugar,
      referencia: texto(f.referencia),
      coordenadas,
      comoLlegar: consulta ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}` : null,
      reunionHabitual: fecha ? { fecha, hora: hora(f.hora_reunion) } : null,
    })
  }
  return lugares
}

async function cargarGrupo(
  supabase: ClienteInicio,
  pedido: PedidoGruposMiembro,
  grupo: PedidoGruposMiembro['grupos'][number],
  lugares: Promise<Map<string, Lugar> | null>,
): Promise<DatosGrupoMiembro> {
  const { grupoId } = grupo
  const [detalle, lugar, siguiente, pasadas] = await Promise.all([
    intentar(
      'obtener_detalle_grupo',
      async () => aDetalle(await datos(supabase.rpc('obtener_detalle_grupo', { p_auth_id: pedido.authId, p_grupo_id: grupoId }))),
      null,
    ),
    lugares.then((l) => l?.get(grupoId) ?? null),
    intentar<ReunionGrupo | null>(
      'próxima reunión',
      async () => {
        const [f] = filas(
          await datos(supabase.from('eventos_grupo').select('fecha, hora').eq('grupo_id', grupoId).gte('fecha', pedido.hoy).order('fecha', { ascending: true }).limit(1)),
        )
        const fecha = texto(f?.fecha)
        return fecha ? { fecha, hora: hora(f?.hora) } : null
      },
      null,
    ),
    intentar<string[] | null>(
      'reuniones pasadas',
      async () =>
        filas(
          await datos(
            supabase
              .from('eventos_grupo')
              .select('id, no_hubo_reunion')
              .eq('grupo_id', grupoId)
              .lt('fecha', pedido.hoy)
              .order('fecha', { ascending: false })
              // A few extra in case some had no meeting.
              .limit(ULTIMAS_REUNIONES * 2),
          ),
        )
          .filter((f) => f.no_hubo_reunion !== true)
          .map((f) => texto(f.id))
          .filter((id): id is string => id !== null)
          .slice(0, ULTIMAS_REUNIONES),
      null,
    ),
  ])

  const asistencia =
    pasadas && pasadas.length > 0
      ? await intentar(
          'asistencia',
          async () => {
            const presentes = filas(
              await datos(supabase.from('asistencia').select('evento_grupo_id').eq('usuario_id', pedido.usuarioId).eq('presente', true).in('evento_grupo_id', pasadas)),
            )
            return { fui: new Set(presentes.map((f) => f.evento_grupo_id)).size, de: pasadas.length }
          },
          null,
        )
      : null

  return {
    grupoId,
    nombre: detalle?.nombre ?? grupo.nombre,
    lideres: detalle?.lideres ?? [],
    proximaReunion: siguiente ?? lugar?.reunionHabitual ?? null,
    casa: lugar?.casa ?? null,
    lugar: lugar?.lugar ?? null,
    referencia: lugar?.referencia ?? null,
    coordenadas: lugar?.coordenadas ?? null,
    comoLlegar: lugar?.comoLlegar ?? null,
    escribirLider: detalle?.escribirLider ?? null,
    asistencia,
  }
}

export async function cargarGruposMiembro(supabase: ClienteInicio, pedido: PedidoGruposMiembro): Promise<Record<string, DatosGrupoMiembro>> {
  if (pedido.grupos.length === 0) return {}
  const lugares = intentar('gdv_mi_proxima_reunion', async () => aLugares(await datos(supabase.rpc('gdv_mi_proxima_reunion')), pedido.hoy), null)
  const grupos = await Promise.all(pedido.grupos.map((g) => cargarGrupo(supabase, pedido, g, lugares)))
  return Object.fromEntries(grupos.map((g) => [g.grupoId, g]))
}
