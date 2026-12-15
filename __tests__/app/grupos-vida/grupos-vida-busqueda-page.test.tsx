/**
 * /grupos-vida search on the server (odd/tasks/legacy-screens-anti-ai.md S17, L14): the page reads `q` from the
 * URL and passes it as p_busqueda to the four obtener_grupos_para_usuario calls (one per tab); without `q`
 * (or a blank one) the calls carry no search, as before.
 */
import React, { type ReactElement } from 'react'
import { render } from '@testing-library/react'

const exigirAcceso = jest.fn()
const from = jest.fn()
const rpc = jest.fn()

jest.mock('@/lib/navegacion/acceso', () => ({
  exigirAcceso: (ruta: string) => exigirAcceso(ruta),
  cargarMisGruposVida: jest.fn(),
}))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    from: (...a: unknown[]) => from(...a),
    rpc: (...a: unknown[]) => rpc(...a),
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } } }) },
  }),
}))
jest.mock('@/lib/actions/configuracion-grupos-vida.actions', () => ({
  obtenerConfiguracionGrupos: async () => ({ success: true, data: { creacion_grupos_habilitada: true } }),
}))
jest.mock('@/components/grupos/GruposList.client', () => ({
  __esModule: true,
  default: () => <div data-testid="lista-gestion" />,
}))
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ titulo }: { titulo?: string }) => <h1>{titulo}</h1>,
}))

import GruposVidaPage from '@/app/(auth)/grupos-vida/page'

const abrir = async (sp: Record<string, string>) =>
  render((await GruposVidaPage({ searchParams: Promise.resolve(sp) })) as ReactElement)

function llamadasGrupos() {
  return rpc.mock.calls.filter(([nombre]) => nombre === 'obtener_grupos_para_usuario').map(([, args]) => args)
}

beforeEach(() => {
  jest.clearAllMocks()
  const consulta = { select: () => consulta, order: async () => ({ data: [], error: null }) }
  from.mockReturnValue(consulta)
  rpc.mockResolvedValue({ data: [], error: null })
  exigirAcceso.mockResolvedValue({
    roles: ['admin'],
    supportCapabilities: [],
    snapshot: { authUserId: 'auth-1', usuario: { id: 'u-1' } },
    gruposVida: { pertenece: true },
  })
})

describe('GruposVidaPage — búsqueda (S17)', () => {
  it('passes the trimmed q as p_busqueda to the four tab calls', async () => {
    await abrir({ q: '  José Pérez ', segmentoId: 's1' })

    const llamadas = llamadasGrupos()
    expect(llamadas).toHaveLength(4)
    expect(llamadas.map((args) => args.p_estado_temporal)).toEqual(['actual', 'pasado', undefined, 'futuro'])
    for (const args of llamadas) {
      expect(args).toEqual(expect.objectContaining({ p_busqueda: 'José Pérez', p_segmento_id: 's1' }))
    }
  })

  it.each([[{}], [{ q: '   ' }]])('sends no search without q or with a blank one (%j)', async (sp) => {
    await abrir(sp)

    const llamadas = llamadasGrupos()
    expect(llamadas).toHaveLength(4)
    for (const args of llamadas) expect(args.p_busqueda).toBeUndefined()
  })
})
