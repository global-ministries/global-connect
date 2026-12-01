/**
 * @jest-environment node
 *
 * /admin/uno-a-uno (odd/tasks/uno-a-uno.md, T13d-4, S13.16, S13.20): only an
 * administrator reaches it, the same rule the configuration RPCs enforce
 * (42501 for anyone else). A signed-out visitor goes to /login and anyone
 * else gets a 404 before any configuration is read, like «Fusionar personas».
 */
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: jest.fn() }))
jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
}))
jest.mock('@/components/uno-a-uno/configuracion/frecuencia-uno-a-uno', () => ({ FrecuenciaUnoAUno: () => null }))
jest.mock('@/components/uno-a-uno/configuracion/linea-pastor', () => ({ LineaPastor: () => null }))

import ConfiguracionUnoAUnoPage from '@/app/(auth)/admin/uno-a-uno/page'
import { FrecuenciaUnoAUno } from '@/components/uno-a-uno/configuracion/frecuencia-uno-a-uno'
import { LineaPastor } from '@/components/uno-a-uno/configuracion/linea-pastor'

const crearCliente = jest.requireMock('@/lib/supabase/server').createSupabaseServerClient as jest.Mock

const P1 = '11111111-1111-4111-8111-111111111111'
const P2 = '22222222-2222-4222-8222-222222222222'
const D1 = '33333333-3333-4333-8333-333333333333'
const A1 = '44444444-4444-4444-8444-444444444444'

type Respuesta = { data: unknown; error: unknown }

let rpc: jest.Mock

function setup({
  user = { id: 'auth-1' } as { id: string } | null,
  roles = { data: ['admin'], error: null } as Respuesta,
  config = {
    data: { dias: 21, direcciones: [{ direccion_id: D1, direccion: 'Dirección de Conexión', dias: null }] },
    error: null,
  } as Respuesta,
  pastores = {
    data: [
      { usuario_id: P1, nombre: 'Alfredo', apellido: 'Gomez' },
      { usuario_id: P2, nombre: 'Blanca', apellido: 'Rojas' },
    ],
    error: null,
  } as Respuesta,
  linea = {
    data: [{ persona_id: A1, nombre: 'Ana', apellido: 'Pérez', contexto: 'Directora · Conexión', origen: 'defecto', incluido: true }],
    error: null,
  } as Respuesta,
} = {}) {
  const respuestas: Record<string, Respuesta> = {
    obtener_roles_usuario: roles,
    uno_a_uno_config_leer: config,
    uno_a_uno_pastores: pastores,
    uno_a_uno_linea_pastor_leer: linea,
  }
  rpc = jest.fn((nombre: string) => Promise.resolve(respuestas[nombre] ?? { data: null, error: { message: 'inesperada' } }))
  crearCliente.mockReset().mockResolvedValue({
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user } }) },
    rpc,
  })
}

/** Props of the first element of the given type in the rendered tree. */
function propsDe(nodo: unknown, tipo: unknown): Record<string, unknown> | null {
  if (!nodo || typeof nodo !== 'object') return null
  if (Array.isArray(nodo)) {
    for (const hijo of nodo) {
      const encontrado = propsDe(hijo, tipo)
      if (encontrado) return encontrado
    }
    return null
  }
  const el = nodo as { type?: unknown; props?: Record<string, unknown> }
  if (el.type === tipo) return el.props ?? {}
  return propsDe(el.props?.children, tipo)
}

function textoDe(nodo: unknown): string {
  if (typeof nodo === 'string' || typeof nodo === 'number') return String(nodo)
  if (!nodo || typeof nodo !== 'object') return ''
  if (Array.isArray(nodo)) return nodo.map(textoDe).join(' ')
  const props = (nodo as { props?: Record<string, unknown> }).props ?? {}
  return [props.titulo, props.descripcion, props.children].map(textoDe).join(' ')
}

const pagina = (pastor?: string) => ConfiguracionUnoAUnoPage({ searchParams: Promise.resolve(pastor ? { pastor } : {}) })

describe('/admin/uno-a-uno — who reaches it', () => {
  it('redirects a signed-out visitor to /login without reading anything', async () => {
    setup({ user: null })
    await expect(pagina()).rejects.toThrow('NEXT_REDIRECT /login')
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([[['pastor']], [['director-general']], [['lider']], [[]]])(
    'is a 404 for roles %j, and no configuration RPC is called',
    async (roles) => {
      setup({ roles: { data: roles, error: null } })
      await expect(pagina()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(rpc.mock.calls).toEqual([['obtener_roles_usuario', { p_auth_id: 'auth-1' }]])
    },
  )

  it('is a 404 when the role check fails', async () => {
    setup({ roles: { data: null, error: { message: 'boom' } } })
    await expect(pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(rpc.mock.calls.map(([nombre]) => nombre)).toEqual(['obtener_roles_usuario'])
  })
})

describe('/admin/uno-a-uno — what an admin gets', () => {
  it('loads the configuration, the pastors and the first pastor’s line', async () => {
    setup()
    const arbol = await pagina()
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_config_leer')
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_pastores')
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_linea_pastor_leer', { p_pastor: P1 })

    expect(propsDe(arbol, FrecuenciaUnoAUno)).toEqual({
      configuracion: { dias: 21, direcciones: [{ direccionId: D1, direccion: 'Dirección de Conexión', dias: null }] },
    })
    expect(propsDe(arbol, LineaPastor)).toEqual({
      pastores: [
        { id: P1, nombre: 'Alfredo', apellido: 'Gomez' },
        { id: P2, nombre: 'Blanca', apellido: 'Rojas' },
      ],
      pastorId: P1,
      linea: [{ personaId: A1, nombre: 'Ana', apellido: 'Pérez', contexto: 'Directora · Conexión', origen: 'defecto', incluido: true }],
      errorLinea: false,
    })
    expect(textoDe(arbol)).toContain('Configuración de 1 a 1')
    expect(textoDe(arbol)).toContain('Solo un administrador puede cambiar esto.')
  })

  it('reads the line of the pastor chosen in ?pastor=', async () => {
    setup()
    const arbol = await pagina(P2)
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_linea_pastor_leer', { p_pastor: P2 })
    expect(propsDe(arbol, LineaPastor)?.pastorId).toBe(P2)
  })

  it('falls back to the first pastor when ?pastor= is not one of them', async () => {
    setup()
    await pagina('99999999-9999-4999-8999-999999999999')
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_linea_pastor_leer', { p_pastor: P1 })
  })

  it('does not read a line when nobody holds the pastor role', async () => {
    setup({ pastores: { data: [], error: null } })
    const arbol = await pagina()
    expect(rpc.mock.calls.map(([nombre]) => nombre)).not.toContain('uno_a_uno_linea_pastor_leer')
    expect(propsDe(arbol, LineaPastor)).toEqual({ pastores: [], pastorId: null, linea: [], errorLinea: false })
  })

  it('flags the line when it cannot be read', async () => {
    setup({ linea: { data: null, error: { code: '22023', message: 'Esta persona no tiene el rol de pastor.' } } })
    const arbol = await pagina()
    expect(propsDe(arbol, LineaPastor)).toMatchObject({ pastorId: P1, linea: [], errorLinea: true })
  })

  it('shows a load error instead of the form when the configuration cannot be read', async () => {
    setup({ config: { data: null, error: { message: 'boom' } } })
    const arbol = await pagina()
    expect(propsDe(arbol, FrecuenciaUnoAUno)).toBeNull()
    expect(textoDe(arbol)).toContain('No pudimos cargar la configuración. Recarga la página para intentarlo de nuevo.')
  })

  it('shows a load error instead of the line when the pastors cannot be read', async () => {
    setup({ pastores: { data: null, error: { message: 'boom' } } })
    const arbol = await pagina()
    expect(propsDe(arbol, LineaPastor)).toBeNull()
    expect(textoDe(arbol)).toContain('No pudimos cargar los pastores. Recarga la página para intentarlo de nuevo.')
  })
})
