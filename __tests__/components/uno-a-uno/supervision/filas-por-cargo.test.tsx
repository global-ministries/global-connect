/**
 * @jest-environment jsdom
 *
 * T13l (odd/tasks/uno-a-uno.md, S13.29) — in «Supervisión» a row is one
 * cargo (a fila), not the sum of everything a person leads. The production
 * case: José Giménez and Maria Laura Navas are three filas — the two as
 * pastors, Maria Laura as director of Experiencia, José as director general.
 * The table and the phone list key their rows by fila_id (one person may be
 * in two rows), each row shows its own people and its cargo, opening a row
 * reads the panel of that fila, and the filters, the search, the cards and
 * «Mostrando X de N» count rows.
 */

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  leerPanelLider: jest.fn(() => Promise.resolve({ ok: true, panel: null })),
}))

import { SupervisionUnoAUno } from '@/components/uno-a-uno/supervision-uno-a-uno'
import { resumenDeCadena, resumenSupervision } from '@/components/uno-a-uno/supervision/lideres-supervision'
import { filaDeLider } from '@/lib/uno-a-uno/supervision'
import { parsearLideresSupervision } from '@/lib/uno-a-uno/vista'

const leerPanelLider = jest.requireMock('@/app/(auth)/mis-uno-a-uno/actions').leerPanelLider as jest.Mock

const JOSE = { id: 'u-jose', nombre: 'José', apellido: 'Giménez' }
const MARIA = { id: 'u-mar', nombre: 'Maria Laura', apellido: 'Navas' }
const EXPERIENCIA = { direccion_id: 'd-exp', direccion: 'Dirección de Experiencia', area_id: null, area: null, equipo_id: null, equipo: null }
const MATRIMONIOS = {
  direccion_id: 'd-gdv',
  direccion: 'Dirección de Grupos de Vida',
  area_id: 'a-mat',
  area: 'Matrimonios',
  equipo_id: null,
  equipo: null,
}

function fila(over: Record<string, unknown>): Record<string, unknown> {
  return {
    usuario_id: 'u-jose',
    nombre: 'José',
    apellido: 'Giménez',
    contextos: [],
    dirigidos: 5,
    realizados: 0,
    agendados: 0,
    ultimo_realizado: null,
    ubicaciones: [],
    pareja: [JOSE],
    rango: 4,
    rol: 'Líder',
    acuerdos_pendientes: 0,
    acuerdos_vencidos: 0,
    dias_esperados: 30,
    atrasado: false,
    ...over,
  }
}

// The three filas of the production case, in the RPC order (rango first).
const FILAS = parsearLideresSupervision([
  fila({
    contextos: ['Pastor'],
    pareja: [JOSE, MARIA],
    rango: 0,
    rol: 'Pastor',
    realizados: 1,
    ultimo_realizado: '2026-11-30T12:00:00Z',
    fila_id: 'u-jose+u-mar',
  }),
  fila({
    contextos: ['Director general: Matrimonios'],
    dirigidos: 13,
    ubicaciones: [MATRIMONIOS],
    rango: 1,
    rol: 'Director general',
    atrasado: true,
    fila_id: 'u-jose',
  }),
  fila({
    usuario_id: 'u-mar',
    nombre: 'Maria Laura',
    apellido: 'Navas',
    contextos: ['Dream Team: DPS', 'Dream Team: Niños'],
    ubicaciones: [EXPERIENCIA],
    pareja: [MARIA],
    rango: 2,
    rol: 'Director',
    realizados: 2,
    ultimo_realizado: '2026-11-28T12:00:00Z',
    acuerdos_vencidos: 1,
    fila_id: 'u-mar',
  }),
])

const tablaLideres = () => screen.getByRole('table', { name: 'Líderes' })
const filasDeTabla = () => within(tablaLideres()).getAllByRole('row').slice(1)
const listaLideres = () => screen.getByRole('list', { name: 'Líderes en lista' })
const mostrando = () => screen.getByText(/^Mostrando \d+ de \d+$/)
const nombresEnTabla = () => filasDeTabla().map((f) => within(f).getAllByRole('cell')[0].querySelector('span')?.textContent)

function renderFilas(): void {
  render(<SupervisionUnoAUno lideres={FILAS} recientes={[]} />)
}

beforeEach(() => {
  leerPanelLider.mockClear()
})

describe('parsearLideresSupervision — fila_id (S13.29)', () => {
  it('reads the fila of each row, so one person can be in several rows', () => {
    expect(FILAS.map((l) => [l.usuarioId, l.filaId])).toEqual([
      ['u-jose', 'u-jose+u-mar'],
      ['u-jose', 'u-jose'],
      ['u-mar', 'u-mar'],
    ])
    expect(FILAS.map(filaDeLider)).toEqual(['u-jose+u-mar', 'u-jose', 'u-mar'])
  })

  it('leaves a row without fila_id as before: no filaId, and the row is its leader', () => {
    const [sinFila] = parsearLideresSupervision([{ usuario_id: 'l-1', nombre: 'Ana' }])
    expect(sinFila).not.toHaveProperty('filaId')
    expect(filaDeLider(sinFila)).toBe('l-1')
    expect(parsearLideresSupervision([{ usuario_id: 'l-1', nombre: 'Ana', fila_id: 7 }])[0]).not.toHaveProperty('filaId')
  })
})

describe('Supervisión — one row per fila (S13.29)', () => {
  it('shows every fila of the same person, each with its people and its cargo, keyed by fila', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      renderFilas()
      expect(nombresEnTabla()).toEqual(['José Giménez y Maria Laura Navas', 'José Giménez', 'Maria Laura Navas'])
      expect(filasDeTabla().map((f) => within(f).getAllByRole('cell')[1].textContent)).toEqual([
        'Pastor',
        'Director general',
        'Director',
      ])
      expect(filasDeTabla().map((f) => within(f).getAllByRole('cell')[3].textContent)).toEqual(['5', '13', '5'])
      const items = within(listaLideres()).getAllByRole('listitem')
      expect(items.map((li) => li.getAttribute('aria-label'))).toEqual([
        'José Giménez y Maria Laura Navas',
        'José Giménez',
        'Maria Laura Navas',
      ])
      expect(within(items[1]).getByText('Director general')).toBeInTheDocument()
      expect(error.mock.calls.some((c) => c.some((a) => typeof a === 'string' && a.includes('same key')))).toBe(false)
    } finally {
      error.mockRestore()
    }
  })

  it('opening the own row of José reads the panel of that fila', async () => {
    renderFilas()
    await userEvent.click(within(tablaLideres()).getByRole('button', { name: 'Abrir supervisión de José Giménez' }))
    expect(leerPanelLider.mock.calls).toEqual([['u-jose', 'u-jose']])
    expect(screen.getByRole('dialog', { name: 'José Giménez' })).toHaveTextContent('Director general · Director general: Matrimonios')
  })

  it('opening the couple row reads the panel of the couple fila', async () => {
    renderFilas()
    await userEvent.click(
      within(listaLideres()).getByRole('button', { name: 'Abrir supervisión de José Giménez y Maria Laura Navas' }),
    )
    expect(leerPanelLider.mock.calls).toEqual([['u-jose', 'u-jose+u-mar']])
    expect(screen.getByRole('dialog', { name: 'José Giménez y Maria Laura Navas' })).toHaveTextContent('Pastor · Pastor')
  })

  it('counts rows: the cards, «Mostrando X de N», the search and the Dirección filter', async () => {
    renderFilas()
    expect(mostrando()).toHaveTextContent('Mostrando 3 de 3')
    const tarjetas = within(screen.getByRole('group', { name: 'Resumen de líderes' }))
    expect(tarjetas.getByRole('button', { name: /^Líderes/ })).toHaveTextContent(/^Líderes3Toda tu cadena$/)

    // The search finds every fila of the person, the couple's included.
    await userEvent.type(screen.getByLabelText('Buscar'), 'jose')
    expect(nombresEnTabla()).toEqual(['José Giménez y Maria Laura Navas', 'José Giménez'])
    expect(mostrando()).toHaveTextContent('Mostrando 2 de 3')

    // A place belongs to the fila whose cargo it is: the couple's Pastor row has none.
    await userEvent.clear(screen.getByLabelText('Buscar'))
    await userEvent.selectOptions(screen.getByLabelText('Dirección'), 'Dirección de Experiencia')
    expect(nombresEnTabla()).toEqual(['Maria Laura Navas'])
    expect(mostrando()).toHaveTextContent('Mostrando 1 de 3')
  })
})

// «Tu cadena»: the rows that share a person are one líder, as the «Líderes» card counted before T13l
// (a couple row with the own rows of its two people); a person with only own rows is one; a líder is
// sin 1 a 1 when every row of it is.
describe('resumenDeCadena — leadership units (S13.29)', () => {
  const P1 = { id: 'u-p1', nombre: 'Pablo', apellido: 'Uno' }
  const P2 = { id: 'u-p2', nombre: 'Paula', apellido: 'Uno' }
  const K1 = { id: 'u-k1', nombre: 'Kevin', apellido: 'Dos' }
  const K2 = { id: 'u-k2', nombre: 'Karla', apellido: 'Dos' }
  const resumen = (filas: Record<string, unknown>[]) => resumenDeCadena(parsearLideresSupervision(filas))

  it('a single person is one líder', () => {
    expect(resumen([fila({ atrasado: true, acuerdos_vencidos: 2, fila_id: 'u-jose' })])).toEqual({
      lideres: 1,
      sinUnoAUno: 1,
      acuerdosVencidos: 2,
    })
  })

  it('a couple who lead only the same things (one row) is one líder and one atrasado', () => {
    expect(
      resumen([fila({ usuario_id: 'u-p1', pareja: [P1, P2], atrasado: true, acuerdos_vencidos: 1, fila_id: 'u-p1+u-p2' })]),
    ).toEqual({ lideres: 1, sinUnoAUno: 1, acuerdosVencidos: 1 })
  })

  it('José and Maria Laura (a couple row and their own rows) are one líder, atrasado only when all three rows are', () => {
    expect(resumenDeCadena(FILAS)).toEqual({ lideres: 1, sinUnoAUno: 0, acuerdosVencidos: 1 })
    const todasAtrasadas = FILAS.map((l) => ({ ...l, atrasado: true }))
    expect(resumenDeCadena(todasAtrasadas)).toEqual({ lideres: 1, sinUnoAUno: 1, acuerdosVencidos: 1 })
  })

  it('spouses with nothing in common (two own rows, no couple row) are two líderes', () => {
    expect(
      resumen([
        fila({ usuario_id: 'u-k1', pareja: [K1], atrasado: true, fila_id: 'u-k1' }),
        fila({ usuario_id: 'u-k2', pareja: [K2], atrasado: false, fila_id: 'u-k2' }),
      ]),
    ).toEqual({ lideres: 2, sinUnoAUno: 1, acuerdosVencidos: 0 })
  })
})

// S13.31: a 1:1 José and Maria Laura held together with someone each leads by their own cargo counts its
// overdue acuerdo in both own rows (S13.30); every total over rows counts that acuerdo once, by the ids the
// server sends per row (acuerdos_vencidos_ids). The rows keep their own numbers.
describe('totals over rows — each overdue acuerdo once (S13.31)', () => {
  const JUNTOS = parsearLideresSupervision([
    fila({ rango: 1, rol: 'Director general', acuerdos_vencidos: 1, acuerdos_vencidos_ids: ['ac-j'], fila_id: 'u-jose' }),
    fila({
      usuario_id: 'u-mar',
      nombre: 'Maria Laura',
      apellido: 'Navas',
      pareja: [MARIA],
      rango: 2,
      rol: 'Director',
      acuerdos_vencidos: 2,
      acuerdos_vencidos_ids: ['ac-2', 'ac-j'],
      fila_id: 'u-mar',
    }),
  ])

  it('two rows that share an overdue acuerdo count it once in the cards and in «Tu cadena»', () => {
    expect(resumenSupervision(JUNTOS)).toMatchObject({ conAcuerdosVencidos: 2, acuerdosVencidos: 2 })
    expect(resumenDeCadena(JUNTOS).acuerdosVencidos).toBe(2)

    render(<SupervisionUnoAUno lideres={JUNTOS} recientes={[]} />)
    expect(
      within(screen.getByRole('group', { name: 'Resumen de líderes' })).getByRole('button', { name: /^Con acuerdos vencidos/ }),
    ).toHaveTextContent('Con vencidosCon acuerdos vencidos22 acuerdos vencidos')
    // Each row still shows its own.
    expect(JUNTOS.map((l) => l.acuerdosVencidos)).toEqual([1, 2])
  })

  it('one row with the shared acuerdo alone counts it once', () => {
    const [jose] = JUNTOS
    expect(resumenSupervision([jose]).acuerdosVencidos).toBe(1)
    expect(resumenDeCadena([jose]).acuerdosVencidos).toBe(1)
  })

  it('the only shared acuerdo of two rows is 1, not 2', () => {
    const soloJunto = JUNTOS.map((l) => ({ ...l, acuerdosVencidos: 1, acuerdosVencidosIds: ['ac-j'] }))
    expect(resumenSupervision(soloJunto).acuerdosVencidos).toBe(1)
    expect(resumenDeCadena(soloJunto).acuerdosVencidos).toBe(1)
  })

  it('rows without acuerdos_vencidos_ids (a database before S13.31) add up their numbers, as before', () => {
    const sinIds = parsearLideresSupervision([
      fila({ acuerdos_vencidos: 1, fila_id: 'u-jose' }),
      fila({ usuario_id: 'u-mar', pareja: [MARIA], acuerdos_vencidos: 2, fila_id: 'u-mar' }),
    ])
    expect(resumenSupervision(sinIds).acuerdosVencidos).toBe(3)
    expect(resumenDeCadena(sinIds).acuerdosVencidos).toBe(3)
  })
})
