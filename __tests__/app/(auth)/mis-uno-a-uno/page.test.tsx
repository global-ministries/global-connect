/**
 * @jest-environment jsdom
 *
 * T7 (odd/tasks/uno-a-uno.md) — /mis-uno-a-uno: the "Supervisión" tab only
 * for whoever supervises (S7.1, uno_a_uno_acceso().supervisa), opened with
 * ?vista=supervision. T13d-2 (S13.7, S13.16, S13.23): the profile picks the
 * view — whoever leads someone gets the indicators and the actions, whoever
 * only takes part gets the read-only member view —, the expected days come
 * from mis_dias_esperados, the screen state from the URL, and a failed load
 * says so.
 */

import type { ReactElement, ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'

import MisUnoAUnoPage from '@/app/(auth)/mis-uno-a-uno/page'

const rpc = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: jest.fn(async () => ({
    rpc,
    auth: { getUser: async () => ({ data: { user: { id: 'yo' } }, error: null }) },
  })),
}))
jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  agendarUnoAUno: jest.fn(),
  registrarUnoAUno: jest.fn(),
  registrarSinAgenda: jest.fn(),
  reprogramarUnoAUno: jest.fn(),
  cancelarUnoAUno: jest.fn(),
  marcarAcuerdo: jest.fn(),
  editarAcuerdo: jest.fn(),
}))
jest.mock('@/components/ui/sistema-diseno', () => ({
  ...jest.requireActual('@/components/ui/sistema-diseno'),
  PaginaSistema: ({ children, acciones }: { children: ReactNode; acciones?: ReactNode }) => (
    <div>
      <header>{acciones}</header>
      {children}
    </div>
  ),
}))
// The Supervisión content belongs to its own unit; here only what the page hands it.
jest.mock('@/components/uno-a-uno/supervision-uno-a-uno', () => ({
  SupervisionUnoAUno: ({ lideres, recientes }: { lideres: unknown[]; recientes: unknown[] }) => (
    <p>{`Supervisión: ${lideres.length} líderes, ${recientes.length} recientes`}</p>
  ),
}))

type Resultado = { data: unknown; error: { message: string } | null }

const ok = (data: unknown): Resultado => ({ data, error: null })
const fallo: Resultado = { data: null, error: { message: 'boom' } }

const LIDER = { usuario_id: 'l-2', nombre: 'Pedro', apellido: 'Ruiz', contextos: ['GDV: Norte'], dirigidos: 3 }
const DIRIGIDO = { usuario_id: 'd-1', nombre: 'Luis', apellido: 'Gómez', conyuge_id: null, contextos: ['GDV: Norte'] }
const COMO_DIRIGIDO = {
  id: 'u-1',
  estado: 'agendado',
  fecha_hora: '2099-01-10T23:00:00Z',
  lugar: 'Café',
  mi_lado: 'dirigido',
  lideres: [{ id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }],
  dirigidos: [{ id: 'yo', nombre: 'Yo', apellido: null }],
  resumen: null,
  nota_privada: null,
  motivo_cancelacion: null,
  celebracion: null,
}

function setup(respuestas: Partial<Record<string, Resultado>>): void {
  const base: Record<string, Resultado> = {
    uno_a_uno_acceso: ok({ lidera: false, supervisa: false, participa: true }),
    mis_dirigidos: ok([]),
    mis_uno_a_uno: ok([]),
    mis_acuerdos: ok([]),
    mis_dias_esperados: ok(30),
    uno_a_uno_supervision_lideres: ok([LIDER]),
    uno_a_uno_supervision: ok([]),
    ...respuestas,
  }
  rpc.mockReset().mockImplementation(async (nombre: string) => base[nombre])
}

async function renderPage(params: Record<string, string> = {}): Promise<void> {
  const ui = (await MisUnoAUnoPage({ searchParams: Promise.resolve(params) })) as ReactElement
  render(ui)
}

const supervisa = ok({ lidera: true, supervisa: true, participa: false })
const lidera = ok({ lidera: true, supervisa: false, participa: false })

function llamadas(): string[] {
  return rpc.mock.calls.map((c) => c[0] as string)
}

describe('MisUnoAUnoPage — tabs (S7.1)', () => {
  it('shows no tabs to someone who does not supervise', async () => {
    setup({})
    await renderPage()
    expect(screen.queryByRole('navigation', { name: 'Vistas de Mis 1 a 1' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Próximos' })).toBeInTheDocument()
  })

  it('ignores ?vista=supervision for someone who does not supervise', async () => {
    setup({})
    await renderPage({ vista: 'supervision' })
    expect(screen.getByRole('region', { name: 'Próximos' })).toBeInTheDocument()
    expect(llamadas()).not.toContain('uno_a_uno_supervision')
    expect(llamadas()).not.toContain('uno_a_uno_supervision_lideres')
  })

  it('shows no tabs when the access check fails (fails closed)', async () => {
    setup({ uno_a_uno_acceso: fallo })
    await renderPage({ vista: 'supervision' })
    expect(screen.queryByRole('navigation', { name: 'Vistas de Mis 1 a 1' })).not.toBeInTheDocument()
    expect(llamadas()).not.toContain('uno_a_uno_supervision')
  })

  it('shows both tabs to a supervisor, "Mis 1 a 1" first and current', async () => {
    setup({ uno_a_uno_acceso: supervisa, mis_dirigidos: ok([DIRIGIDO]) })
    await renderPage()
    const mis = screen.getByRole('link', { name: 'Mis 1 a 1' })
    const supervision = screen.getByRole('link', { name: 'Supervisión' })
    expect(mis).toHaveAttribute('href', '/mis-uno-a-uno')
    expect(mis).toHaveAttribute('aria-current', 'page')
    expect(supervision).toHaveAttribute('href', '/mis-uno-a-uno?vista=supervision')
    expect(supervision).not.toHaveAttribute('aria-current')
  })
})

describe('MisUnoAUnoPage — Supervisión (S7.2, S7.4)', () => {
  it('loads the leaders over 30 days and the 1:1s of the last 90 days', async () => {
    setup({ uno_a_uno_acceso: supervisa })
    const antes = Date.now()
    await renderPage({ vista: 'supervision' })
    expect(rpc).toHaveBeenCalledWith('uno_a_uno_supervision_lideres', { p_dias: 30 })
    const args = rpc.mock.calls.find((c) => c[0] === 'uno_a_uno_supervision')?.[1] as { p_desde: string }
    const dias = (antes - new Date(args.p_desde).getTime()) / 86_400_000
    expect(Math.round(dias)).toBe(90)
    expect(llamadas()).not.toContain('mis_uno_a_uno')
    expect(llamadas()).not.toContain('mis_acuerdos')
  })

  it('shows the supervision view with "Supervisión" current and no schedule buttons', async () => {
    setup({ uno_a_uno_acceso: supervisa, mis_dirigidos: ok([DIRIGIDO]) })
    await renderPage({ vista: 'supervision' })
    expect(screen.getByRole('link', { name: 'Supervisión' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText('Supervisión: 1 líderes, 0 recientes')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Agendar 1 a 1' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Indicadores de tu primera línea' })).not.toBeInTheDocument()
  })

  it.each(['uno_a_uno_supervision', 'uno_a_uno_supervision_lideres'])('shows an error when %s fails', async (nombre) => {
    setup({ uno_a_uno_acceso: supervisa, [nombre]: fallo })
    await renderPage({ vista: 'supervision' })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No pudimos cargar la supervisión. Recarga la página para intentarlo de nuevo.',
    )
  })
})

describe('MisUnoAUnoPage — profiles (S13.7)', () => {
  it('gives whoever leads the indicators, the header actions and the expected days', async () => {
    setup({ uno_a_uno_acceso: lidera, mis_dirigidos: ok([DIRIGIDO]), mis_dias_esperados: ok(45) })
    await renderPage()
    expect(llamadas()).toEqual(expect.arrayContaining(['mis_dirigidos', 'mis_uno_a_uno', 'mis_acuerdos', 'mis_dias_esperados']))
    expect(screen.getByRole('group', { name: 'Indicadores de tu primera línea' })).toHaveTextContent(
      'Se espera al menos uno cada 45 días',
    )
    const cabecera = screen.getByRole('banner')
    expect(within(cabecera).getByRole('button', { name: 'Agendar 1 a 1' })).toBeInTheDocument()
    expect(within(cabecera).getByRole('button', { name: 'Registrar sin agenda' })).toBeInTheDocument()
    expect(screen.getAllByText(/Tu primera línea: /)[0]).toHaveTextContent('Tu primera línea: 1 persona · aún no has registrado ningún 1 a 1')
  })

  it('reads the expected days as 30 when mis_dias_esperados fails', async () => {
    setup({ uno_a_uno_acceso: lidera, mis_dirigidos: ok([DIRIGIDO]), mis_dias_esperados: fallo })
    await renderPage()
    expect(screen.getByRole('group', { name: 'Indicadores de tu primera línea' })).toHaveTextContent(
      'Se espera al menos uno cada 30 días',
    )
  })

  it('starts from the URL state (?filtro=)', async () => {
    setup({ uno_a_uno_acceso: lidera, mis_dirigidos: ok([DIRIGIDO]) })
    await renderPage({ filtro: 'vencidos' })
    expect(screen.getByRole('button', { name: /Acuerdos vencidos/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('gives someone who only takes part the member view: no indicators, no schedule button', async () => {
    setup({ mis_uno_a_uno: ok([COMO_DIRIGIDO]) })
    await renderPage()
    expect(screen.queryByRole('group', { name: 'Indicadores de tu primera línea' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /agendar/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /registrar sin agenda/i })).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Próximos 1 a 1' })).toHaveTextContent('Ana Pérez')
    expect(screen.getAllByText(/Te lidera /)[0]).toHaveTextContent('Te lidera 1 persona · próximo 1 a 1 el')
  })

  it.each(['mis_uno_a_uno', 'mis_dirigidos', 'mis_acuerdos'])('shows the load error when %s fails', async (nombre) => {
    setup({ [nombre]: fallo })
    await renderPage()
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar tus 1 a 1. Recarga la página para intentarlo de nuevo.')
  })
})
