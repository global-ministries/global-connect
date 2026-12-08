/**
 * The /api/segmentos/[segmentoId]/** routes read and write with the service
 * client after a global role check. They now also check that the segment is in
 * the caller's scope (S4, odd/tasks/seguridad-fase-0.md): admin and pastor reach
 * every segment, a director general the segments they hold
 * (director_general_segmentos), a director de etapa the segments where they are
 * director de etapa (segmento_lideres). Out of scope answers 403 and the service
 * client neither reads the segment's data nor writes.
 */
import { GET as getUbicaciones } from '@/app/api/segmentos/[segmentoId]/ubicaciones/route'
import {
  DELETE as deleteDirectoresEtapa,
  GET as getDirectoresEtapa,
  POST as postDirectoresEtapa,
} from '@/app/api/segmentos/[segmentoId]/directores-etapa/route'
import { POST as postCrear } from '@/app/api/segmentos/[segmentoId]/directores-etapa/crear/route'
import {
  GET as getUbicacionesDirectores,
  POST as postUbicacionesDirectores,
} from '@/app/api/segmentos/[segmentoId]/directores-etapa/ubicaciones/route'
import {
  GET as getGruposAsignables,
  POST as postGruposAsignables,
} from '@/app/api/segmentos/[segmentoId]/directores-etapa/[directorId]/grupos-asignables/route'

const createSupabaseServerClient = jest.fn()
const createSupabaseAdminClient = jest.fn()
const getUserWithRoles = jest.fn()

jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => createSupabaseServerClient() }))
jest.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => createSupabaseAdminClient() }))
jest.mock('@/lib/getUserWithRoles', () => ({ getUserWithRoles: (client: unknown) => getUserWithRoles(client) }))
jest.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      status: init?.status ?? 200,
      json: () => Promise.resolve(body),
    }),
  },
}))

type Fila = Record<string, unknown>
type Escritura = { op: 'insert' | 'delete'; tabla: string }

const dgAuth = 'aaaaaaaa-0000-4000-8000-000000000001'
const dgUsuario = 'bbbbbbbb-0000-4000-8000-000000000001'
const deAuth = 'aaaaaaaa-0000-4000-8000-000000000002'
const deUsuario = 'bbbbbbbb-0000-4000-8000-000000000002'
const otroDeUsuario = 'bbbbbbbb-0000-4000-8000-000000000003'
const candidato = 'bbbbbbbb-0000-4000-8000-000000000004'
const segPropio = 'cccccccc-0000-4000-8000-000000000001'
const segAjeno = 'cccccccc-0000-4000-8000-000000000002'
const dirPropio = 'dddddddd-0000-4000-8000-000000000001'
const dirAjeno = 'dddddddd-0000-4000-8000-000000000002'
const grupoPropio = 'eeeeeeee-0000-4000-8000-000000000001'
const grupoAjeno = 'eeeeeeee-0000-4000-8000-000000000002'
const ubicPropia = 'ffffffff-0000-4000-8000-000000000001'
const ubicAjena = 'ffffffff-0000-4000-8000-000000000002'

/** In-memory tables behind a chainable, awaitable query builder that logs reads and writes. */
function crearBase(tablas: Record<string, Fila[]>, leidas: string[], escrituras: Escritura[]) {
  return (tabla: string) => {
    leidas.push(tabla)
    const filtros: Array<(f: Fila) => boolean> = []
    let op: 'select' | 'insert' | 'delete' = 'select'
    let payload: Fila[] = []
    let soloConteo = false
    const filas = () => (tablas[tabla] ??= [])
    const ejecutar = () => {
      if (op === 'insert') {
        const nuevas = payload.map((f, i) => ({ id: `${tabla}-nuevo-${i}`, ...f }))
        filas().push(...nuevas)
        return { data: nuevas, error: null }
      }
      if (op === 'delete') {
        tablas[tabla] = filas().filter((f) => !filtros.every((fn) => fn(f)))
        return { data: null, error: null }
      }
      const resultado = filas().filter((f) => filtros.every((fn) => fn(f)))
      return soloConteo ? { data: null, count: resultado.length, error: null } : { data: resultado, error: null }
    }
    const query: Record<string, unknown> = {}
    query.select = jest.fn((_cols?: string, opciones?: { head?: boolean }) => {
      soloConteo = Boolean(opciones?.head)
      return query
    })
    query.eq = jest.fn((col: string, valor: unknown) => {
      filtros.push((f) => f[col] === valor)
      return query
    })
    query.is = jest.fn((col: string, valor: unknown) => {
      filtros.push((f) => (f[col] ?? null) === valor)
      return query
    })
    query.in = jest.fn((col: string, valores: unknown[]) => {
      filtros.push((f) => valores.includes(f[col]))
      return query
    })
    query.limit = jest.fn(() => query)
    query.order = jest.fn(() => query)
    const escribir = (rows: Fila | Fila[]) => {
      op = 'insert'
      payload = Array.isArray(rows) ? rows : [rows]
      escrituras.push({ op, tabla })
      return query
    }
    query.insert = jest.fn(escribir)
    query.upsert = jest.fn(escribir)
    query.delete = jest.fn(() => {
      op = 'delete'
      escrituras.push({ op, tabla })
      return query
    })
    query.maybeSingle = jest.fn(async () => ({ data: (ejecutar().data as Fila[] | null)?.[0] ?? null, error: null }))
    query.single = query.maybeSingle
    query.then = (resolve: (v: unknown) => unknown) => Promise.resolve(ejecutar()).then(resolve)
    return query
  }
}

function escenario(auth: string, roles: string[]) {
  const tablas: Record<string, Fila[]> = {
    usuarios: [
      { id: dgUsuario, auth_id: dgAuth },
      { id: deUsuario, auth_id: deAuth },
      { id: candidato, auth_id: 'candidato-auth' },
    ],
    director_general_segmentos: [{ usuario_id: dgUsuario, segmento_id: segPropio }],
    segmento_lideres: [
      { id: dirPropio, segmento_id: segPropio, tipo_lider: 'director_etapa', usuario_id: deUsuario },
      { id: dirAjeno, segmento_id: segAjeno, tipo_lider: 'director_etapa', usuario_id: otroDeUsuario },
    ],
    segmento_ubicaciones: [
      { id: ubicPropia, segmento_id: segPropio, nombre: 'Barquisimeto' },
      { id: ubicAjena, segmento_id: segAjeno, nombre: 'Barquisimeto' },
    ],
    grupos: [
      { id: grupoPropio, segmento_id: segPropio, eliminado: false, nombre: 'Propio', activo: true },
      { id: grupoAjeno, segmento_id: segAjeno, eliminado: false, nombre: 'Ajeno', activo: true },
    ],
    director_etapa_grupos: [
      { id: 'deg1', director_etapa_id: dirPropio, grupo_id: grupoPropio },
      { id: 'deg2', director_etapa_id: dirAjeno, grupo_id: grupoAjeno },
    ],
    director_etapa_ubicaciones: [],
    v_directores_etapa_segmento: [],
    grupo_miembros: [],
  }
  const leidasServicio: string[] = []
  const escrituras: Escritura[] = []
  const sesion = {
    auth: { getUser: jest.fn(async () => ({ data: { user: { id: auth } }, error: null })) },
    rpc: jest.fn(async () => ({ data: null, error: null })),
    from: jest.fn(crearBase(tablas, [], escrituras)),
  }
  const servicio = {
    rpc: jest.fn(async () => ({ data: null, error: null })),
    from: jest.fn(crearBase(tablas, leidasServicio, escrituras)),
  }
  createSupabaseServerClient.mockResolvedValue(sesion)
  createSupabaseAdminClient.mockReturnValue(servicio)
  getUserWithRoles.mockResolvedValue({ user: { id: auth }, roles })
  return { leidasServicio, escrituras }
}

const peticion = (url: string, cuerpo?: unknown) => ({ url, json: async () => cuerpo }) as unknown as Request
const base = (seg: string) => `http://localhost/api/segmentos/${seg}`
const datos = (seg: string) =>
  seg === segPropio
    ? { dir: dirPropio, grupo: grupoPropio, ubic: ubicPropia }
    : { dir: dirAjeno, grupo: grupoAjeno, ubic: ubicAjena }

/** Every route of S4 that a director general reaches, called on segment `seg`. */
const rutas = [
  ['GET ubicaciones', (seg: string) => getUbicaciones(peticion(`${base(seg)}/ubicaciones`), { params: Promise.resolve({ segmentoId: seg }) })],
  ['GET directores-etapa', (seg: string) => getDirectoresEtapa(peticion(`${base(seg)}/directores-etapa`), { params: { segmentoId: seg } })],
  [
    'POST directores-etapa',
    (seg: string) =>
      postDirectoresEtapa(
        peticion(`${base(seg)}/directores-etapa`, { director_etapa_segmento_lider_id: datos(seg).dir, grupo_id: datos(seg).grupo, accion: 'agregar' }),
        { params: { segmentoId: seg } },
      ),
  ],
  [
    'DELETE directores-etapa',
    (seg: string) => deleteDirectoresEtapa(peticion(`${base(seg)}/directores-etapa?directorId=${datos(seg).dir}`), { params: { segmentoId: seg } }),
  ],
  [
    'POST directores-etapa/crear',
    (seg: string) => postCrear(peticion(`${base(seg)}/directores-etapa/crear`, { usuario_id: candidato }), { params: Promise.resolve({ segmentoId: seg }) }),
  ],
  [
    'GET directores-etapa/ubicaciones',
    (seg: string) => getUbicacionesDirectores(peticion(`${base(seg)}/directores-etapa/ubicaciones`), { params: { segmentoId: seg } }),
  ],
  [
    'POST directores-etapa/ubicaciones',
    (seg: string) =>
      postUbicacionesDirectores(
        peticion(`${base(seg)}/directores-etapa/ubicaciones`, { director_etapa_segmento_lider_id: datos(seg).dir, segmento_ubicacion_id: datos(seg).ubic, accion: 'agregar' }),
        { params: { segmentoId: seg } },
      ),
  ],
  [
    'GET grupos-asignables',
    (seg: string) =>
      getGruposAsignables(peticion(`${base(seg)}/directores-etapa/${datos(seg).dir}/grupos-asignables`), {
        params: { segmentoId: seg, directorId: datos(seg).dir },
      }),
  ],
  [
    'POST grupos-asignables',
    (seg: string) =>
      postGruposAsignables(peticion(`${base(seg)}/directores-etapa/${datos(seg).dir}/grupos-asignables`, { agregar: [datos(seg).grupo] }), {
        params: { segmentoId: seg, directorId: datos(seg).dir },
      }),
  ],
] as const

/** The only service-client reads allowed before the scope is known. */
const LECTURAS_DE_ALCANCE = ['usuarios', 'director_general_segmentos', 'segmento_lideres']

beforeEach(() => {
  jest.clearAllMocks()
})

describe.each(rutas)('%s', (_nombre, llamar) => {
  it('answers 403 to a director general on a segment they do not hold, reading and writing nothing of it', async () => {
    const e = escenario(dgAuth, ['director-general'])

    const respuesta = await llamar(segAjeno)

    expect(respuesta.status).toBe(403)
    await expect(respuesta.json()).resolves.toEqual({ error: 'Segmento fuera de tu alcance' })
    expect(e.escrituras).toEqual([])
    expect(e.leidasServicio.filter((t) => !['usuarios', 'director_general_segmentos'].includes(t))).toEqual([])
  })

  it('still serves a director general on a segment they hold', async () => {
    escenario(dgAuth, ['director-general'])

    expect((await llamar(segPropio)).status).toBe(200)
  })

  it.each([['admin'], ['pastor']])('still serves %s on any segment', async (rol) => {
    escenario('admin-auth', [rol])

    expect((await llamar(segAjeno)).status).toBe(200)
  })
})

describe('GET grupos-asignables for a director de etapa', () => {
  const llamar = (seg: string, dir: string) =>
    getGruposAsignables(peticion(`${base(seg)}/directores-etapa/${dir}/grupos-asignables`), { params: { segmentoId: seg, directorId: dir } })

  it('answers 403 on a segment where they are not director de etapa, without reading its groups', async () => {
    const e = escenario(deAuth, ['director-etapa'])

    const respuesta = await llamar(segAjeno, dirAjeno)

    expect(respuesta.status).toBe(403)
    expect(e.leidasServicio.filter((t) => !LECTURAS_DE_ALCANCE.includes(t))).toEqual([])
  })

  it('still lists the groups of their own segment', async () => {
    escenario(deAuth, ['director-etapa'])

    const respuesta = await llamar(segPropio, dirPropio)

    expect(respuesta.status).toBe(200)
    await expect(respuesta.json()).resolves.toMatchObject({ grupos: [expect.objectContaining({ id: grupoPropio, asignado: true })] })
  })
})

describe('POST routes a director de etapa uses on their own record', () => {
  it('still lets them link a group of their segment to themselves', async () => {
    const e = escenario(deAuth, ['director-etapa'])

    const respuesta = await postGruposAsignables(
      peticion(`${base(segPropio)}/directores-etapa/${dirPropio}/grupos-asignables`, { agregar: [grupoPropio] }),
      { params: { segmentoId: segPropio, directorId: dirPropio } },
    )

    expect(respuesta.status).toBe(200)
    expect(e.escrituras).toEqual([{ op: 'insert', tabla: 'director_etapa_grupos' }])
  })
})
