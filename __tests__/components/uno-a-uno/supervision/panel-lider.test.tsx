/**
 * @jest-environment jsdom
 *
 * T13j (odd/tasks/uno-a-uno.md, S13.26, S13.7; design 08) — what the leader
 * panel of «Supervisión» reads from the server when it opens
 * (leerPanelLider → uno_a_uno_supervision_lider): «A quién acompaña · n»
 * with each person of the first line (a couple together), their last 1:1
 * and their acuerdos pendientes · vencidos; «lo lidera X» in the header; and
 * the acuerdos cumplidos of the 30 days against those that were due. A
 * loading state, an error state with a retry, an empty first line, and
 * nothing of it for a leader the server returned nothing for. Every open
 * reads again from the loading state, and a late answer never shows under
 * another leader (R3-001, R3-002). Without matchMedia the panel renders as
 * the desktop side panel.
 */

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  leerPanelLider: jest.fn(),
}))

import type { PanelLiderResult } from '@/app/(auth)/mis-uno-a-uno/actions'
import { PanelLider } from '@/components/uno-a-uno/supervision/panel-lider'
import type { PanelLiderDatos } from '@/lib/uno-a-uno/panel-lider'
import type { LiderSupervisado, UnoAUnoSupervisado } from '@/lib/uno-a-uno/vista'

const leerPanelLider = jest.requireMock('@/app/(auth)/mis-uno-a-uno/actions').leerPanelLider as jest.Mock<
  Promise<PanelLiderResult>,
  [string, string?]
>

const ROSAURA: LiderSupervisado = {
  usuarioId: 'l-ros',
  nombre: 'Rosaura',
  apellido: 'Afonso',
  contextos: ['Dream Team: DPS'],
  dirigidos: 4,
  realizados: 3,
  agendados: 1,
  ultimoRealizado: '2026-11-27T19:30:00Z',
  ubicaciones: [],
  pareja: [],
  rango: 2,
  rol: 'Director',
  acuerdosPendientes: 5,
  acuerdosVencidos: 1,
  diasEsperados: 30,
  atrasado: false,
}

const LAURA = { id: 'l-mar', nombre: 'María Laura', apellido: 'Navas' }

const DATOS: PanelLiderDatos = {
  lideres: [LAURA],
  acompana: [
    {
      personas: [{ id: 'p-mig', nombre: 'Miguel', apellido: 'Robles' }],
      contextos: ['Dream Team: Global Music'],
      ultimoRealizado: null,
      acuerdosPendientes: 0,
      acuerdosVencidos: 0,
    },
    {
      personas: [
        { id: 'p-car', nombre: 'Carla', apellido: 'Díaz' },
        { id: 'p-jos', nombre: 'José', apellido: 'Díaz' },
      ],
      contextos: ['Dream Team: Bienvenida'],
      ultimoRealizado: '2026-11-12T23:30:00Z',
      acuerdosPendientes: 3,
      acuerdosVencidos: 1,
    },
    {
      personas: [{ id: 'p-kel', nombre: 'Kelly', apellido: 'Suárez' }],
      contextos: ['Dream Team: Producción Creativa'],
      ultimoRealizado: '2026-11-27T19:30:00Z',
      acuerdosPendientes: 2,
      acuerdosVencidos: 0,
    },
  ],
  acuerdosCumplidos: 41,
  acuerdosVencian: 63,
}

function listo(panel: PanelLiderDatos | null): Promise<PanelLiderResult> {
  return Promise.resolve({ ok: true, panel })
}

function panel(lider: LiderSupervisado = ROSAURA, abierto = true) {
  return render(<PanelLider lider={lider} recientes={[]} abierto={abierto} onAbiertoChange={jest.fn()} />)
}

const dialogo = (nombre = 'Rosaura Afonso') => within(screen.getByRole('dialog', { name: nombre }))

beforeEach(() => {
  leerPanelLider.mockReset()
})

describe('PanelLider — reading the panel (S13.26)', () => {
  it('reads the panel of that leader when it opens, and nothing while closed', async () => {
    leerPanelLider.mockReturnValue(listo(DATOS))
    const { rerender } = panel(ROSAURA, false)
    expect(leerPanelLider).not.toHaveBeenCalled()
    rerender(<PanelLider lider={ROSAURA} recientes={[]} abierto onAbiertoChange={jest.fn()} />)
    expect(await dialogo().findByRole('list', { name: 'A quién acompaña' })).toBeInTheDocument()
    expect(leerPanelLider.mock.calls).toEqual([['l-ros']])
  })

  it('shows «A quién acompaña» as loading until the data arrives', async () => {
    let responder: (r: PanelLiderResult) => void = () => {}
    leerPanelLider.mockReturnValue(new Promise((resolve) => (responder = resolve)))
    panel()
    const bloque = dialogo().getByRole('region', { name: 'A quién acompaña' })
    expect(bloque).toHaveAttribute('aria-busy', 'true')
    expect(bloque).toHaveTextContent('Cargando…')
    responder({ ok: true, panel: DATOS })
    expect(await dialogo().findByRole('region', { name: 'A quién acompaña · 4' })).not.toHaveAttribute('aria-busy')
  })
})

describe('PanelLider — «A quién acompaña» (S13.26)', () => {
  it('lists each person of the first line, a couple together, with the last 1:1 and the acuerdos, counting people', async () => {
    leerPanelLider.mockReturnValue(listo(DATOS))
    panel()
    const bloque = within(await dialogo().findByRole('region', { name: 'A quién acompaña · 4' }))
    const filas = within(bloque.getByRole('list', { name: 'A quién acompaña' })).getAllByRole('listitem')
    expect(filas.map((fila) => fila.textContent)).toEqual([
      'Miguel RoblesDream Team: Global MusicÚltimo 1 a 1NuncaSin acuerdos pendientes',
      'Carla Díaz y José DíazDream Team: BienvenidaÚltimo 1 a 112 nov 20263 pendientes · 1 vencido',
      'Kelly SuárezDream Team: Producción CreativaÚltimo 1 a 127 nov 20262 pendientes',
    ])
    expect(within(filas[1]).getByText('3')).toHaveClass('font-mono', 'tabular-nums')
    expect(within(filas[1]).getByText('1')).toHaveClass('font-mono', 'tabular-nums', 'text-danger-text')
  })

  it('says when the leader has nobody in the first line', async () => {
    leerPanelLider.mockReturnValue(listo({ ...DATOS, acompana: [] }))
    panel()
    const bloque = await dialogo().findByRole('region', { name: 'A quién acompaña · 0' })
    expect(bloque).toHaveTextContent('Sin personas en su primera línea.')
    expect(within(bloque).queryByRole('list')).not.toBeInTheDocument()
  })
})

describe('PanelLider — «lo lidera X» (S13.26)', () => {
  it('adds who leads the leader to the header line', async () => {
    leerPanelLider.mockReturnValue(listo(DATOS))
    panel()
    expect(await dialogo().findByText('Director · Dream Team: DPS · lo lidera María Laura Navas')).toBeInTheDocument()
  })

  it('says «lo lideran» for two leaders and «los lidera» for a couple row', async () => {
    leerPanelLider.mockReturnValue(listo({ ...DATOS, lideres: [LAURA, { id: 'l-isa', nombre: 'Isaac', apellido: 'Paez' }] }))
    const { unmount } = panel()
    expect(await dialogo().findByText('Director · Dream Team: DPS · lo lideran María Laura Navas y Isaac Paez')).toBeInTheDocument()
    unmount()

    leerPanelLider.mockReturnValue(listo(DATOS))
    const pareja = {
      ...ROSAURA,
      pareja: [
        { id: 'l-ros', nombre: 'Rosaura', apellido: 'Afonso' },
        { id: 'l-ped', nombre: 'Pedro', apellido: 'Afonso' },
      ],
    }
    panel(pareja)
    expect(
      await dialogo('Rosaura Afonso y Pedro Afonso').findByText('Director · Dream Team: DPS · los lidera María Laura Navas'),
    ).toBeInTheDocument()
  })

  it('leaves the header line as it was when nobody the caller may know leads them', async () => {
    leerPanelLider.mockReturnValue(listo({ ...DATOS, lideres: [] }))
    panel()
    await dialogo().findByRole('region', { name: 'A quién acompaña · 4' })
    expect(dialogo().getByText('Director · Dream Team: DPS')).toBeInTheDocument()
  })
})

describe('PanelLider — acuerdos cumplidos (S13.26)', () => {
  it('shows the cumplidos of the 30 days against those that were due, the number in mono', async () => {
    leerPanelLider.mockReturnValue(listo(DATOS))
    panel()
    const cumplidos = await dialogo().findByRole('region', { name: 'Acuerdos cumplidos' })
    expect(cumplidos).toHaveTextContent('Acuerdos cumplidos (30 días)41de 63 que vencían')
    expect(within(cumplidos).getByText('41')).toHaveClass('font-mono', 'tabular-nums')
  })

  it('says when no acuerdo was due in the 30 days', async () => {
    leerPanelLider.mockReturnValue(listo({ ...DATOS, acuerdosCumplidos: 0, acuerdosVencian: 0 }))
    panel()
    const cumplidos = await dialogo().findByRole('region', { name: 'Acuerdos cumplidos' })
    expect(cumplidos).toHaveTextContent('Acuerdos cumplidos (30 días)0Ningún acuerdo vencía en estos días')
  })
})

describe('PanelLider — failed or empty reads (S13.26)', () => {
  it('shows the error with a retry that reads again', async () => {
    leerPanelLider
      .mockReturnValueOnce(Promise.resolve({ ok: false, error: 'unknown', message: 'No pudimos cargar los datos de este líder.' }))
      .mockReturnValueOnce(listo(DATOS))
    panel()
    const alerta = await dialogo().findByRole('alert')
    expect(alerta).toHaveTextContent('No pudimos cargar los datos de este líder.')
    expect(dialogo().queryByRole('region', { name: 'Acuerdos cumplidos' })).not.toBeInTheDocument()
    await userEvent.click(dialogo().getByRole('button', { name: 'Reintentar' }))
    expect(await dialogo().findByRole('region', { name: 'A quién acompaña · 4' })).toBeInTheDocument()
    expect(leerPanelLider).toHaveBeenCalledTimes(2)
  })

  it('shows the error when the request itself fails', async () => {
    leerPanelLider.mockReturnValue(Promise.reject(new Error('red')))
    panel()
    expect(await dialogo().findByRole('alert')).toHaveTextContent('No pudimos cargar los datos de este líder.')
  })

  it('renders nothing of it for a leader the server returned nothing for, and keeps the rest of the panel', async () => {
    leerPanelLider.mockReturnValue(listo(null))
    panel()
    await waitFor(() => expect(dialogo().queryByRole('region', { name: /A quién acompaña/ })).not.toBeInTheDocument())
    expect(dialogo().queryByRole('region', { name: 'Acuerdos cumplidos' })).not.toBeInTheDocument()
    expect(dialogo().queryByText(/lo lidera/)).not.toBeInTheDocument()
    expect(dialogo().queryByRole('alert')).not.toBeInTheDocument()
    expect(dialogo().getByText('Director · Dream Team: DPS')).toBeInTheDocument()
    expect(dialogo().getByRole('list', { name: 'Números de Rosaura Afonso' })).toBeInTheDocument()
  })
})

// R3-001 / R3-002: the panel reads each time it opens; an answer belongs to the open that asked for it.
describe('PanelLider — every open reads again, late answers dropped', () => {
  const ANA: LiderSupervisado = { ...ROSAURA, usuarioId: 'l-ana', nombre: 'Ana', apellido: 'Uno' }
  const BETO: LiderSupervisado = { ...ROSAURA, usuarioId: 'l-bet', nombre: 'Beto', apellido: 'Dos' }

  function datosDe(quien: string): PanelLiderDatos {
    return {
      lideres: [{ id: `x-${quien}`, nombre: 'Jefe', apellido: quien }],
      acompana: [
        {
          personas: [{ id: `p-${quien}`, nombre: 'Persona', apellido: quien }],
          contextos: [],
          ultimoRealizado: null,
          acuerdosPendientes: 0,
          acuerdosVencidos: 0,
        },
      ],
      acuerdosCumplidos: 0,
      acuerdosVencian: 0,
    }
  }

  /** A read that answers when the test says so. */
  function diferida(): { promesa: Promise<PanelLiderResult>; responder: (r: PanelLiderResult) => Promise<void> } {
    let resolver: (r: PanelLiderResult) => void = () => {}
    const promesa = new Promise<PanelLiderResult>((resolve) => (resolver = resolve))
    return { promesa, responder: (r) => act(async () => resolver(r)) }
  }

  function vista(lider: LiderSupervisado, abierto: boolean) {
    return <PanelLider lider={lider} recientes={[]} abierto={abierto} onAbiertoChange={jest.fn()} />
  }

  const cargando = (nombre: string) => dialogo(nombre).getByRole('region', { name: 'A quién acompaña' })

  it('reopening the same leader shows the loading state again, then the fresh data', async () => {
    const primera = diferida()
    const segunda = diferida()
    leerPanelLider.mockReturnValueOnce(primera.promesa).mockReturnValueOnce(segunda.promesa)
    const { rerender } = render(vista(ANA, true))
    await primera.responder({ ok: true, panel: datosDe('Viejo') })
    expect(dialogo('Ana Uno').getByText('Persona Viejo')).toBeInTheDocument()

    rerender(vista(ANA, false))
    rerender(vista(ANA, true))
    expect(cargando('Ana Uno')).toHaveAttribute('aria-busy', 'true')
    expect(dialogo('Ana Uno').queryByText('Persona Viejo')).not.toBeInTheDocument()
    expect(dialogo('Ana Uno').queryByText(/lo lidera Jefe Viejo/)).not.toBeInTheDocument()

    await segunda.responder({ ok: true, panel: datosDe('Nuevo') })
    expect(dialogo('Ana Uno').getByText('Persona Nuevo')).toBeInTheDocument()
    expect(leerPanelLider.mock.calls).toEqual([['l-ana'], ['l-ana']])
  })

  it('reopening after an error shows the loading state, not the old error', async () => {
    const segunda = diferida()
    leerPanelLider
      .mockReturnValueOnce(Promise.resolve({ ok: false, error: 'unknown', message: 'No pudimos cargar los datos de este líder.' }))
      .mockReturnValueOnce(segunda.promesa)
    const { rerender } = render(vista(ANA, true))
    expect(await dialogo('Ana Uno').findByRole('alert')).toBeInTheDocument()

    rerender(vista(ANA, false))
    rerender(vista(ANA, true))
    expect(dialogo('Ana Uno').queryByRole('alert')).not.toBeInTheDocument()
    expect(cargando('Ana Uno')).toHaveAttribute('aria-busy', 'true')
    await segunda.responder({ ok: true, panel: datosDe('Nuevo') })
    expect(dialogo('Ana Uno').getByText('Persona Nuevo')).toBeInTheDocument()
  })

  it('changing leader while a read is pending: the late answer never shows under the other leader', async () => {
    const deAna = diferida()
    const deBeto = diferida()
    leerPanelLider.mockImplementation((id) => (id === 'l-ana' ? deAna.promesa : deBeto.promesa))
    const { rerender } = render(vista(ANA, true))
    rerender(vista(BETO, true))
    await deAna.responder({ ok: true, panel: datosDe('A') })
    expect(dialogo('Beto Dos').queryByText(/Persona A|Jefe A/)).not.toBeInTheDocument()
    expect(cargando('Beto Dos')).toHaveAttribute('aria-busy', 'true')
    await deBeto.responder({ ok: true, panel: datosDe('B') })
    expect(dialogo('Beto Dos').getByText('Persona B')).toBeInTheDocument()
    expect(dialogo('Beto Dos').getByText(/lo lidera Jefe B/)).toBeInTheDocument()
  })

  it('closing mid-read and opening another leader: the answer that arrives last is dropped', async () => {
    const deAna = diferida()
    const deBeto = diferida()
    leerPanelLider.mockImplementation((id) => (id === 'l-ana' ? deAna.promesa : deBeto.promesa))
    const { rerender } = render(vista(ANA, true))
    rerender(vista(ANA, false))
    rerender(vista(BETO, true))
    await deBeto.responder({ ok: true, panel: datosDe('B') })
    await deAna.responder({ ok: true, panel: datosDe('A') })
    expect(dialogo('Beto Dos').getByText('Persona B')).toBeInTheDocument()
    expect(dialogo('Beto Dos').queryByText(/Persona A/)).not.toBeInTheDocument()
  })

  it('a late error for one leader never shows under another', async () => {
    const deAna = diferida()
    const deBeto = diferida()
    leerPanelLider.mockImplementation((id) => (id === 'l-ana' ? deAna.promesa : deBeto.promesa))
    const { rerender } = render(vista(ANA, true))
    rerender(vista(BETO, true))
    await deBeto.responder({ ok: true, panel: datosDe('B') })
    await deAna.responder({ ok: false, error: 'unknown', message: 'No pudimos cargar los datos de este líder.' })
    expect(dialogo('Beto Dos').queryByRole('alert')).not.toBeInTheDocument()
    expect(dialogo('Beto Dos').getByText('Persona B')).toBeInTheDocument()
  })
})

// T13l (S13.29): a row is one fila; the panel reads that fila, and another fila of the same person is another read.
describe('PanelLider — the panel of one fila (T13l)', () => {
  const JOSE = { id: 'u-jose', nombre: 'José', apellido: 'Giménez' }
  const MARIA = { id: 'u-mar', nombre: 'Maria Laura', apellido: 'Navas' }
  const PASTORES: LiderSupervisado = {
    ...ROSAURA,
    usuarioId: 'u-jose',
    nombre: 'José',
    apellido: 'Giménez',
    pareja: [JOSE, MARIA],
    rol: 'Pastor',
    contextos: ['Pastor'],
    filaId: 'u-jose+u-mar',
  }
  const DIRECTOR_GENERAL: LiderSupervisado = {
    ...ROSAURA,
    usuarioId: 'u-jose',
    nombre: 'José',
    apellido: 'Giménez',
    pareja: [JOSE],
    rol: 'Director general',
    contextos: ['Director general: Matrimonios'],
    filaId: 'u-jose',
  }

  function persona(apellido: string): PanelLiderDatos {
    return {
      ...DATOS,
      acompana: [{ personas: [{ id: `p-${apellido}`, nombre: 'Persona', apellido }], contextos: [], ultimoRealizado: null, acuerdosPendientes: 0, acuerdosVencidos: 0 }],
    }
  }

  function diferida(): { promesa: Promise<PanelLiderResult>; responder: (r: PanelLiderResult) => Promise<void> } {
    let resolver: (r: PanelLiderResult) => void = () => {}
    const promesa = new Promise<PanelLiderResult>((resolve) => (resolver = resolve))
    return { promesa, responder: (r) => act(async () => resolver(r)) }
  }

  it('reads the panel of the fila it opens', async () => {
    leerPanelLider.mockReturnValue(listo(DATOS))
    panel(PASTORES)
    expect(await dialogo('José Giménez y Maria Laura Navas').findByRole('list', { name: 'A quién acompaña' })).toBeInTheDocument()
    expect(leerPanelLider.mock.calls).toEqual([['u-jose', 'u-jose+u-mar']])
  })

  it('another fila of the same person is another read, and the late answer of the first never shows', async () => {
    const dePastores = diferida()
    const delDirector = diferida()
    leerPanelLider.mockImplementation((_id, filaId) => (filaId === 'u-jose+u-mar' ? dePastores.promesa : delDirector.promesa))
    const { rerender } = render(<PanelLider lider={PASTORES} recientes={[]} abierto onAbiertoChange={jest.fn()} />)
    rerender(<PanelLider lider={DIRECTOR_GENERAL} recientes={[]} abierto onAbiertoChange={jest.fn()} />)
    expect(leerPanelLider.mock.calls).toEqual([
      ['u-jose', 'u-jose+u-mar'],
      ['u-jose', 'u-jose'],
    ])
    await dePastores.responder({ ok: true, panel: persona('Pastoral') })
    expect(dialogo('José Giménez').queryByText('Persona Pastoral')).not.toBeInTheDocument()
    await delDirector.responder({ ok: true, panel: persona('Etapa') })
    expect(dialogo('José Giménez').getByText('Persona Etapa')).toBeInTheDocument()
  })
})

// T13l B2: the panel of a fila lists exactly the 1:1s the server counts in it (uno_a_uno_ids),
// never those of another fila of the same people.
describe('PanelLider — the 1:1s of the fila only (T13l B2)', () => {
  const JOSE = { id: 'u-jose', nombre: 'José', apellido: 'Giménez' }
  const MARIA = { id: 'u-mar', nombre: 'Maria Laura', apellido: 'Navas' }
  const PASTORES: LiderSupervisado = {
    ...ROSAURA,
    usuarioId: 'u-jose',
    nombre: 'José',
    apellido: 'Giménez',
    pareja: [JOSE, MARIA],
    rol: 'Pastor',
    contextos: ['Pastor'],
    acuerdosPendientes: 0,
    acuerdosVencidos: 0,
    filaId: 'u-jose+u-mar',
  }
  const BASE: UnoAUnoSupervisado = {
    id: 'u-c1',
    estado: 'realizado',
    fechaHora: '2026-11-30T12:00:00Z',
    lugar: null,
    lideres: [JOSE, MARIA],
    dirigidos: [{ id: 'p-rob', nombre: 'Roberto', apellido: 'Lima' }],
    resumen: 'De los dos',
    celebracion: null,
    motivoCancelacion: null,
    acuerdos: [],
  }
  // Maria Laura alone with someone of her own área: her own fila's 1:1, with an overdue acuerdo.
  const DE_SU_AREA: UnoAUnoSupervisado = {
    ...BASE,
    id: 'u-c2',
    lideres: [MARIA],
    dirigidos: [{ id: 'p-hec', nombre: 'Héctor', apellido: 'Paz' }],
    resumen: 'Solo de ella',
    acuerdos: [{ texto: 'Plan del área', responsables: [], fechaLimite: '2026-11-01', estado: 'pendiente', vencido: true }],
  }

  it("lists only the 1:1s of the fila: no other fila's overdue acuerdo nor person", async () => {
    leerPanelLider.mockReturnValue(listo({ ...DATOS, unoAUnoIds: ['u-c1'] }))
    render(<PanelLider lider={PASTORES} recientes={[BASE, DE_SU_AREA]} abierto onAbiertoChange={jest.fn()} />)
    const dialogoPareja = dialogo('José Giménez y Maria Laura Navas')
    expect(await dialogoPareja.findByRole('region', { name: 'Acuerdos vencidos · 0' })).toHaveTextContent('Ningún acuerdo vencido.')
    expect(dialogoPareja.queryByRole('region', { name: 'Acuerdos vencidos · 1' })).not.toBeInTheDocument()
    expect(dialogoPareja.getByRole('region', { name: '1 a 1 recientes' })).toHaveTextContent('Con Roberto Lima.')
    expect(dialogoPareja.queryByText(/Héctor Paz/)).not.toBeInTheDocument()
    expect(dialogoPareja.queryByText(/Solo de ella|Plan del área/)).not.toBeInTheDocument()
  })

  it('says a 1:1 was held together with the other leader in a one-person fila, and nothing for one held alone or in the couple fila (S13.30)', async () => {
    const SOLO_JOSE: LiderSupervisado = { ...ROSAURA, usuarioId: 'u-jose', nombre: 'José', apellido: 'Giménez', filaId: 'u-jose' }
    const SOLO: UnoAUnoSupervisado = { ...BASE, id: 'u-c3', lideres: [JOSE], dirigidos: [{ id: 'p-ana', nombre: 'Ana', apellido: 'Ríos' }] }
    leerPanelLider.mockReturnValue(listo({ ...DATOS, unoAUnoIds: ['u-c1', 'u-c3'] }))
    const { unmount } = render(<PanelLider lider={SOLO_JOSE} recientes={[BASE, SOLO]} abierto onAbiertoChange={jest.fn()} />)
    const recientes = await dialogo('José Giménez').findByRole('region', { name: '1 a 1 recientes' })
    expect(await within(recientes).findByText('Con Roberto Lima.')).toBeInTheDocument()
    expect(within(recientes).getAllByText('Junto con Maria Laura Navas.')).toHaveLength(1)
    unmount()

    leerPanelLider.mockReturnValue(listo({ ...DATOS, unoAUnoIds: ['u-c1'] }))
    render(<PanelLider lider={PASTORES} recientes={[BASE]} abierto onAbiertoChange={jest.fn()} />)
    const dePareja = await dialogo('José Giménez y Maria Laura Navas').findByRole('region', { name: '1 a 1 recientes' })
    expect(await within(dePareja).findByText('Con Roberto Lima.')).toBeInTheDocument()
    expect(within(dePareja).queryByText(/Junto con/)).not.toBeInTheDocument()
  })

  it('shows no empty block when the read fails: one error with «Reintentar», nothing listed', async () => {
    leerPanelLider.mockReturnValue(Promise.resolve({ ok: false, error: 'unknown', message: 'No pudimos cargar los datos de este líder.' }))
    render(<PanelLider lider={PASTORES} recientes={[BASE, DE_SU_AREA]} abierto onAbiertoChange={jest.fn()} />)
    const dialogoPareja = dialogo('José Giménez y Maria Laura Navas')
    expect(await dialogoPareja.findByRole('alert')).toHaveTextContent('No pudimos cargar los datos de este líder.')
    expect(dialogoPareja.getAllByRole('button', { name: 'Reintentar' })).toHaveLength(1)
    expect(dialogoPareja.queryByRole('region', { name: /^Acuerdos vencidos/ })).not.toBeInTheDocument()
    expect(dialogoPareja.queryByRole('region', { name: '1 a 1 recientes' })).not.toBeInTheDocument()
    expect(dialogoPareja.queryByText(/Héctor Paz|Roberto Lima/)).not.toBeInTheDocument()
  })

  it('lists nothing when the server answered with no row for the fila', async () => {
    leerPanelLider.mockReturnValue(listo(null))
    render(<PanelLider lider={PASTORES} recientes={[BASE, DE_SU_AREA]} abierto onAbiertoChange={jest.fn()} />)
    const dialogoPareja = dialogo('José Giménez y Maria Laura Navas')
    expect(await dialogoPareja.findByRole('region', { name: 'Acuerdos vencidos · 0' })).toHaveTextContent('Ningún acuerdo vencido.')
    expect(dialogoPareja.getByRole('region', { name: '1 a 1 recientes' })).toHaveTextContent('Sin 1 a 1 en los últimos 90 días.')
    expect(dialogoPareja.queryByText(/Héctor Paz|Roberto Lima|Plan del área/)).not.toBeInTheDocument()
  })

  it("lists none of them while the fila's 1:1s are loading", () => {
    leerPanelLider.mockReturnValue(new Promise(() => {}))
    render(<PanelLider lider={PASTORES} recientes={[BASE, DE_SU_AREA]} abierto onAbiertoChange={jest.fn()} />)
    const dialogoPareja = dialogo('José Giménez y Maria Laura Navas')
    expect(dialogoPareja.getByRole('region', { name: 'Acuerdos vencidos' })).toHaveAttribute('aria-busy', 'true')
    expect(dialogoPareja.getByRole('region', { name: '1 a 1 recientes' })).toHaveAttribute('aria-busy', 'true')
    expect(dialogoPareja.queryByText(/Héctor Paz|Roberto Lima/)).not.toBeInTheDocument()
  })
})
