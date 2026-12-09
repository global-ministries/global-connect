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

// The guard lets any session in here (guardian-unico L5; __tests__/app/guardian-areas.test.tsx).
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: jest.fn(async () => ({})) }))

jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: jest.fn(async () => ({
    rpc,
    // The auth uid is not usuarios.id (staging: only 20 of 1194 match): the page must never use it as the user.
    auth: { getUser: async () => ({ data: { user: { id: 'auth-uid-1' } }, error: null }) },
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
// The Supervisión content belongs to its own unit; here only what the page hands it
// (T13k S13.27: the page tabs too, for the toolbar row they share with the selector).
jest.mock('@/components/uno-a-uno/supervision-uno-a-uno', () => ({
  SupervisionUnoAUno: ({ lideres, recientes, pestanas }: { lideres: unknown[]; recientes: unknown[]; pestanas?: ReactNode }) => (
    <section aria-label="Contenido de Supervisión">
      {pestanas}
      <p>{`Supervisión: ${lideres.length} líderes, ${recientes.length} recientes`}</p>
    </section>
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
    mis_lideres: ok([]),
    get_my_internal_id: ok('u-yo'),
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
    // T13k S13.27: the tabs go to the supervision view, which puts them in one row with its selector.
    const contenido = screen.getByRole('region', { name: 'Contenido de Supervisión' })
    expect(within(contenido).getByRole('navigation', { name: 'Vistas de Mis 1 a 1' })).toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Vistas de Mis 1 a 1' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Agendar 1 a 1' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Indicadores de tu primera línea' })).not.toBeInTheDocument()
  })

  it('says the chain in one summary line above the tabs, as «Mis 1 a 1» does (T13e D5, design 08)', async () => {
    setup({
      uno_a_uno_acceso: supervisa,
      uno_a_uno_supervision_lideres: ok([
        { ...LIDER, realizados: 0, dias_esperados: 30, atrasado: true, acuerdos_vencidos: 2 },
        { ...LIDER, usuario_id: 'l-3', nombre: 'Ana', realizados: 2, dias_esperados: 30, atrasado: false, acuerdos_vencidos: 1 },
        { ...LIDER, usuario_id: 'l-4', nombre: 'Luis', realizados: 1, dias_esperados: 30, atrasado: false, acuerdos_vencidos: 0 },
      ]),
    })
    await renderPage({ vista: 'supervision' })
    const resumen = screen.getAllByText(/^Tu cadena: /)[0]
    expect(resumen).toHaveTextContent('Tu cadena: 3 líderes · 1 sin 1 a 1 en 30 días · 3 acuerdos vencidos')
    // Above the tabs, like the summary of «Mis 1 a 1».
    const pestanas = screen.getByRole('link', { name: 'Supervisión' })
    expect(resumen.compareDocumentPosition(pestanas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('says «atrasados» in the summary when the leaders expect different days, and the singulars', async () => {
    setup({
      uno_a_uno_acceso: supervisa,
      uno_a_uno_supervision_lideres: ok([
        { ...LIDER, dias_esperados: 15, atrasado: true, acuerdos_vencidos: 1 },
        { ...LIDER, usuario_id: 'l-3', nombre: 'Ana', dias_esperados: 60, atrasado: false },
      ]),
    })
    await renderPage({ vista: 'supervision' })
    expect(screen.getAllByText(/^Tu cadena: /)[0]).toHaveTextContent('Tu cadena: 2 líderes · 1 atrasado · 1 acuerdo vencido')
  })

  // T13l (S13.29): one person can be in several rows (filas); the line counts leadership units as the card did
  // before T13l: the rows that share a person are one líder, sin 1 a 1 only when every row of it is.
  it('counts the rows that share a person as one líder in the summary line', async () => {
    const jose = { id: 'u-jose', nombre: 'José', apellido: 'Giménez' }
    const maria = { id: 'u-mar', nombre: 'Maria Laura', apellido: 'Navas' }
    const fila = { ...LIDER, usuario_id: 'u-jose', nombre: 'José', apellido: 'Giménez', dias_esperados: 30, acuerdos_vencidos: 0 }
    setup({
      uno_a_uno_acceso: supervisa,
      uno_a_uno_supervision_lideres: ok([
        { ...fila, pareja: [jose, maria], atrasado: true, fila_id: 'u-jose+u-mar' },
        { ...fila, pareja: [jose], atrasado: true, fila_id: 'u-jose' },
        { ...fila, usuario_id: 'u-mar', nombre: 'Maria Laura', apellido: 'Navas', pareja: [maria], atrasado: true, acuerdos_vencidos: 1, fila_id: 'u-mar' },
      ]),
    })
    await renderPage({ vista: 'supervision' })
    expect(screen.getAllByText(/^Tu cadena: /)[0]).toHaveTextContent('Tu cadena: 1 líder · 1 sin 1 a 1 en 30 días · 1 acuerdo vencido')
    // The rows still go to the tab, one per fila.
    expect(screen.getByText('Supervisión: 3 líderes, 0 recientes')).toBeInTheDocument()
  })

  it('has no summary line when the chain could not be loaded', async () => {
    setup({ uno_a_uno_acceso: supervisa, uno_a_uno_supervision_lideres: fallo })
    await renderPage({ vista: 'supervision' })
    expect(screen.queryByText(/^Tu cadena: /)).not.toBeInTheDocument()
  })

  it.each(['uno_a_uno_supervision', 'uno_a_uno_supervision_lideres'])('shows an error when %s fails', async (nombre) => {
    setup({ uno_a_uno_acceso: supervisa, [nombre]: fallo })
    await renderPage({ vista: 'supervision' })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No pudimos cargar la supervisión. Recarga la página para intentarlo de nuevo.',
    )
    // The tabs stay, so «Mis 1 a 1» is one click away.
    expect(screen.getByRole('link', { name: 'Mis 1 a 1' })).toHaveAttribute('href', '/mis-uno-a-uno')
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

  // T13d-5 (S13.5, S13.7, S13.23; design 14b): today's leaders from mis_lideres.
  it('shows a member with leaders and no 1:1 yet who leads them, instead of only empty states', async () => {
    setup({
      mis_lideres: ok([
        { usuario_id: 'l-1', nombre: 'Daniel', apellido: 'Herrera', contextos: ['Dream Team: Producción Técnica'], conyuge_id: null },
        { usuario_id: 'l-2', nombre: 'Yohana', apellido: 'Pérez', contextos: ['GDV: Mujeres'], conyuge_id: null },
      ]),
    })
    await renderPage()
    expect(llamadas()).toContain('mis_lideres')
    expect(screen.getAllByText(/Te lideran /)[0]).toHaveTextContent('Te lideran 2 personas · todavía no tienes 1 a 1')
    const lideres = screen.getByRole('list', { name: 'Quienes te lideran' })
    expect(lideres).toHaveTextContent('Aún no has tenido 1 a 1 con Daniel')
    expect(lideres).toHaveTextContent('Aún no has tenido 1 a 1 con Yohana')
  })

  it('keeps the member view from the history when mis_lideres fails', async () => {
    setup({ mis_uno_a_uno: ok([COMO_DIRIGIDO]), mis_lideres: fallo })
    await renderPage()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getAllByText(/Te lidera /)[0]).toHaveTextContent('Te lidera 1 persona · próximo 1 a 1 el')
  })

  it('gives a leader «Quienes te lideran» from mis_lideres', async () => {
    setup({
      uno_a_uno_acceso: lidera,
      mis_dirigidos: ok([DIRIGIDO]),
      mis_lideres: ok([{ usuario_id: 'l-1', nombre: 'Isaac', apellido: 'Paez', contextos: ['Pastor'], conyuge_id: null }]),
    })
    await renderPage()
    expect(screen.getByRole('region', { name: 'Quienes te lideran' })).toHaveTextContent('Aún no has tenido 1 a 1 con Isaac')
  })

  // T13d-5: «Tú» is the caller's usuarios.id (get_my_internal_id, the id mis_acuerdos compares with), never the auth uid.
  describe('the caller is their usuarios.id', () => {
    const fila = (over: Record<string, unknown>) => ({
      id: 'a-1',
      uno_a_uno_id: 'u-1',
      fecha_hora: '2026-11-20T22:00:00Z',
      mi_lado: 'dirigido',
      lideres: [{ id: 'l-1', nombre: 'Ana', apellido: 'Pérez' }],
      dirigidos: [{ id: 'u-yo', nombre: 'Luis', apellido: 'Gómez' }],
      orden: 1,
      texto: 'Traer la lista de servidores',
      responsables: [{ id: 'u-yo', nombre: 'Luis', apellido: 'Gómez' }],
      fecha_limite: null,
      estado: 'pendiente',
      vencido: false,
      editado_en: null,
      cumplido_en: null,
      descartado_en: null,
      motivo_descarte: null,
      editado_por: null,
      ...over,
    })

    it('member view: the acuerdo whose responsable is the internal id reads «Tú»', async () => {
      setup({ mis_uno_a_uno: ok([COMO_DIRIGIDO]), mis_acuerdos: ok([fila({})]) })
      await renderPage()
      expect(llamadas()).toContain('get_my_internal_id')
      const lista = screen.getByRole('list', { name: 'Acuerdos con Ana Pérez' })
      expect(within(lista).getByText('Tú')).toBeInTheDocument()
      expect(lista).not.toHaveTextContent('Luis Gómez')
    })

    it('leader view: an acuerdo edited by the internal id reads «editado · tú»', async () => {
      setup({
        uno_a_uno_acceso: lidera,
        mis_dirigidos: ok([DIRIGIDO]),
        mis_acuerdos: ok([
          fila({
            mi_lado: 'lider',
            lideres: [{ id: 'u-yo', nombre: 'Ana', apellido: 'Pérez' }],
            dirigidos: [{ id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }],
            responsables: [],
            editado_en: '2026-11-30T15:00:00Z',
            editado_por: 'u-yo',
          }),
        ]),
      })
      await renderPage()
      expect(screen.getAllByText('editado · tú · 30 nov').length).toBeGreaterThan(0)
    })

    it('shows nobody as «Tú» when the internal id cannot be read', async () => {
      setup({ mis_uno_a_uno: ok([COMO_DIRIGIDO]), mis_acuerdos: ok([fila({})]), get_my_internal_id: fallo })
      await renderPage()
      const lista = screen.getByRole('list', { name: 'Acuerdos con Ana Pérez' })
      expect(within(lista).queryByText('Tú')).not.toBeInTheDocument()
      expect(lista).toHaveTextContent('Luis Gómez')
    })
  })

  // S13.2, S13.15: the side in THAT 1:1 (mi_lado) decides, never whether the caller leads someone today.
  it('a former leader keeps the leader side of their own 1:1s', async () => {
    const LUIS = { id: 'd-1', nombre: 'Luis', apellido: 'Gómez' }
    const YO = { id: 'u-yo', nombre: 'Ana', apellido: 'Pérez' }
    const comoLider = {
      ...COMO_DIRIGIDO,
      id: 'u-2',
      mi_lado: 'lider',
      lideres: [YO],
      dirigidos: [LUIS],
    }
    setup({
      uno_a_uno_acceso: ok({ lidera: false, supervisa: false, participa: true }),
      mis_dirigidos: ok([]),
      mis_uno_a_uno: ok([
        comoLider,
        {
          ...comoLider,
          id: 'u-3',
          estado: 'realizado',
          fecha_hora: '2026-11-20T22:00:00Z',
          resumen: 'Hablamos de su equipo',
          nota_privada: 'Nota de Ana',
        },
        {
          ...COMO_DIRIGIDO,
          id: 'u-4',
          estado: 'realizado',
          fecha_hora: '2026-11-10T22:00:00Z',
          dirigidos: [YO],
          resumen: 'Escrito por el líder',
          nota_privada: 'Nota del líder',
          celebracion: 'Celebración del líder',
        },
      ]),
      mis_acuerdos: ok([
        {
          id: 'a-1',
          uno_a_uno_id: 'u-3',
          fecha_hora: '2026-11-20T22:00:00Z',
          mi_lado: 'lider',
          lideres: [YO],
          dirigidos: [LUIS],
          orden: 1,
          texto: 'Armar el equipo de sonido',
          responsables: [],
          fecha_limite: null,
          estado: 'pendiente',
          vencido: false,
          editado_en: null,
          cumplido_en: null,
          descartado_en: null,
          motivo_descarte: null,
          editado_por: null,
        },
      ]),
    })
    await renderPage()
    const agenda = screen.getByRole('list', { name: 'Agenda' })
    expect(within(agenda).getByRole('button', { name: 'Registrar 1 a 1 con Luis Gómez' })).toBeInTheDocument()
    expect(within(agenda).getByRole('button', { name: 'Reprogramar 1 a 1 con Luis Gómez' })).toBeInTheDocument()
    expect(within(agenda).getByRole('button', { name: 'Cancelar 1 a 1 con Luis Gómez' })).toBeInTheDocument()
    expect(agenda).not.toHaveTextContent('Ana Pérez')
    expect(screen.getAllByRole('checkbox', { name: 'Cumplido: Armar el equipo de sonido' }).length).toBeGreaterThan(0)
    const historial = screen.getByRole('list', { name: 'Historial' })
    expect(historial).toHaveTextContent('Hablamos de su equipo')
    expect(historial).toHaveTextContent('Nota de Ana')
    expect(historial).not.toHaveTextContent('Escrito por el líder')
    expect(historial).not.toHaveTextContent('Nota del líder')
    expect(historial).not.toHaveTextContent('Celebración del líder')
    // No one in the first line: nothing to schedule a new 1:1 with.
    expect(within(screen.getByRole('banner')).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Indicadores de tu primera línea' })).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Más tiempo sin 1 a 1 contigo' })).not.toBeInTheDocument()
  })

  it.each(['mis_uno_a_uno', 'mis_dirigidos', 'mis_acuerdos'])('shows the load error when %s fails', async (nombre) => {
    setup({ [nombre]: fallo })
    await renderPage()
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar tus 1 a 1. Recarga la página para intentarlo de nuevo.')
  })
})
