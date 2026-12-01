/**
 * @jest-environment jsdom
 *
 * T13d-2 (odd/tasks/uno-a-uno.md, S13.2, S13.3, S13.19; design/uno-a-uno-acuerdos/18)
 * — the acuerdos list: the leader side ticks, reopens, edits and discards
 * (with a confirmation and an optional motivo) through the right action with
 * the right arguments and shows the server's message on failure, keeping
 * what was typed; the dirigido side sees the same marks and no control.
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const marcarMock = jest.fn()
const editarMock = jest.fn()

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  marcarAcuerdo: (...args: unknown[]) => marcarMock(...args),
  editarAcuerdo: (...args: unknown[]) => editarMock(...args),
}))

import { ListaAcuerdos } from '@/components/uno-a-uno/mis/acuerdos'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'

const YO = { id: 'yo', nombre: 'María Laura', apellido: 'Navas' }
const ROSA = { id: 'd-1', nombre: 'Rosaura', apellido: 'Afonso' }

function acuerdo(over: Partial<Acuerdo>): Acuerdo {
  return {
    id: 'a-1',
    unoAUnoId: 'u-1',
    fechaHora: '2026-11-29T21:00:00Z',
    miLado: 'lider',
    lideres: [YO],
    dirigidos: [ROSA],
    orden: 1,
    texto: 'Hacer la tríada con María Los Ángeles',
    responsables: [ROSA],
    fechaLimite: null,
    estado: 'pendiente',
    vencido: false,
    editadoEn: null,
    editadoPor: null,
    cumplidoEn: null,
    descartadoEn: null,
    motivoDescarte: null,
    ...over,
  }
}

const ERROR = { ok: false, error: 'forbidden', message: 'Solo quien lidera este 1 a 1 puede cambiar sus acuerdos.' }

beforeEach(() => {
  marcarMock.mockReset()
  editarMock.mockReset()
})

function lider(acuerdos: Acuerdo[]) {
  render(<ListaAcuerdos acuerdos={acuerdos} yoId="yo" editable etiqueta="Acuerdos con Rosaura" vacio="Sin pendientes." />)
}

describe('ListaAcuerdos — leader side (S13.2, S13.19)', () => {
  it('ticks a pending acuerdo as cumplido', async () => {
    marcarMock.mockResolvedValue({ ok: true })
    lider([acuerdo({})])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cumplido: Hacer la tríada con María Los Ángeles' }))
    await waitFor(() => expect(marcarMock).toHaveBeenCalledWith({ id: 'a-1', estado: 'cumplido' }))
  })

  it('reopens a cumplido by unticking it, from the folded «Cumplidos · n»', async () => {
    marcarMock.mockResolvedValue({ ok: true })
    lider([acuerdo({ estado: 'cumplido', cumplidoEn: '2026-11-30T15:00:00Z' })])
    expect(screen.getByText(/^Cumplidos ·/)).toHaveTextContent('Cumplidos · 1')
    expect(screen.getByText('Cumplido el 30 nov')).toBeInTheDocument()
    const casilla = screen.getByRole('checkbox', { name: 'Cumplido: Hacer la tríada con María Los Ángeles' })
    expect(casilla).toBeChecked()
    fireEvent.click(casilla)
    await waitFor(() => expect(marcarMock).toHaveBeenCalledWith({ id: 'a-1', estado: 'pendiente' }))
  })

  it('shows the server message when a tick fails', async () => {
    marcarMock.mockResolvedValue(ERROR)
    lider([acuerdo({})])
    fireEvent.click(screen.getByRole('checkbox', { name: /Cumplido:/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(ERROR.message)
  })

  it('edits texto, responsable and fecha in the same row', async () => {
    editarMock.mockResolvedValue({ ok: true })
    lider([acuerdo({})])
    fireEvent.click(screen.getByRole('button', { name: 'Editar: Hacer la tríada con María Los Ángeles' }))
    const form = screen.getByRole('form', { name: 'Editar acuerdo' })
    expect(form).toHaveTextContent('Rosaura verá que lo editaste.')
    fireEvent.change(within(form).getByLabelText('Acuerdo'), { target: { value: 'Hacer la tríada en el retiro' } })
    fireEvent.change(within(form).getByLabelText('Responsable'), { target: { value: 'd-1,yo' } })
    fireEvent.change(within(form).getByLabelText('Para (opcional)'), { target: { value: '2027-01-20' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() =>
      expect(editarMock).toHaveBeenCalledWith({
        id: 'a-1',
        texto: 'Hacer la tríada en el retiro',
        responsables: ['d-1', 'yo'],
        fechaLimite: '2027-01-20',
      }),
    )
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Editar acuerdo' })).not.toBeInTheDocument())
  })

  it('keeps the edit open with what was typed when the server refuses it', async () => {
    editarMock.mockResolvedValue({ ok: false, error: 'invalid-input', message: 'La fecha límite de un acuerdo no es válida.' })
    lider([acuerdo({})])
    fireEvent.click(screen.getByRole('button', { name: /^Editar:/ }))
    fireEvent.change(screen.getByLabelText('Acuerdo'), { target: { value: 'Texto nuevo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La fecha límite de un acuerdo no es válida.')
    expect(screen.getByLabelText('Acuerdo')).toHaveValue('Texto nuevo')
  })

  it('discards after confirming, with the optional motivo', async () => {
    marcarMock.mockResolvedValue({ ok: true })
    lider([acuerdo({})])
    fireEvent.click(screen.getByRole('button', { name: 'Descartar: Hacer la tríada con María Los Ángeles' }))
    const dialogo = screen.getByRole('dialog', { name: '¿Descartar este acuerdo?' })
    expect(dialogo).toHaveTextContent('Del 1 a 1 del dom 29 nov')
    expect(marcarMock).not.toHaveBeenCalled()
    fireEvent.change(within(dialogo).getByLabelText('Motivo (opcional)'), { target: { value: 'Se hará en el retiro.' } })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Descartar' }))
    await waitFor(() =>
      expect(marcarMock).toHaveBeenCalledWith({ id: 'a-1', estado: 'descartado', motivo: 'Se hará en el retiro.' }),
    )
  })

  it('keeps the discard dialog and the motivo when it fails', async () => {
    marcarMock.mockResolvedValue({ ok: false, error: 'invalid-input', message: 'El motivo no puede superar 300 caracteres.' })
    lider([acuerdo({})])
    fireEvent.click(screen.getByRole('button', { name: /^Descartar:/ }))
    fireEvent.change(screen.getByLabelText('Motivo (opcional)'), { target: { value: 'Largo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('El motivo no puede superar 300 caracteres.')
    expect(screen.getByLabelText('Motivo (opcional)')).toHaveValue('Largo')
  })

  it('reopens a descartado and shows its motivo', async () => {
    marcarMock.mockResolvedValue({ ok: true })
    lider([acuerdo({ estado: 'descartado', descartadoEn: '2026-11-28T15:00:00Z', motivoDescarte: 'Ya lo recibió.' })])
    expect(screen.getByText(/^Descartados ·/)).toHaveTextContent('Descartados · 1')
    expect(screen.getByText('Motivo: Ya lo recibió.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir: Hacer la tríada con María Los Ángeles' }))
    await waitFor(() => expect(marcarMock).toHaveBeenCalledWith({ id: 'a-1', estado: 'pendiente' }))
  })

  it('marks an edited acuerdo with who and when', () => {
    lider([acuerdo({ editadoEn: '2026-11-30T15:00:00Z', editadoPor: 'yo' })])
    expect(screen.getByText('editado · tú · 30 nov')).toBeInTheDocument()
  })

  // T13d-5 (S13.2; design 18): «reabierto · quién · cuándo», next to «editado».
  it('marks a reopened acuerdo with who and when', () => {
    lider([acuerdo({ reabiertoEn: '2026-12-01T14:00:00Z', reabiertoPor: 'yo' })])
    expect(screen.getByText('reabierto · tú · 1 dic')).toBeInTheDocument()
  })

  it('shows no reabierto mark on an acuerdo never reopened', () => {
    lider([acuerdo({ reabiertoEn: null, reabiertoPor: null })])
    expect(screen.queryByText(/reabierto/)).not.toBeInTheDocument()
  })
})

// T13d-5: people carry usuarios.id, so «Tú» needs the caller's usuarios.id, not the auth uid.
describe('ListaAcuerdos — who is «Tú»', () => {
  const YO_INTERNO = { id: 'usuario-7', nombre: 'Rosaura', apellido: 'Afonso' }

  function lista(yoId: string) {
    render(
      <ListaAcuerdos
        acuerdos={[acuerdo({ miLado: 'dirigido', dirigidos: [YO_INTERNO], responsables: [YO_INTERNO] })]}
        yoId={yoId}
        editable={false}
        etiqueta="Acuerdos con María Laura"
        vacio="Sin pendientes."
      />,
    )
  }

  it('resolves «Tú» with the internal id', () => {
    lista('usuario-7')
    expect(screen.getByText('Tú')).toBeInTheDocument()
    expect(screen.queryByText('Rosaura Afonso')).not.toBeInTheDocument()
  })

  it('does not take an auth uid for the user', () => {
    lista('auth-uid-7')
    expect(screen.queryByText('Tú')).not.toBeInTheDocument()
    expect(screen.getByText('Rosaura Afonso')).toBeInTheDocument()
  })
})

describe('ListaAcuerdos — the responsable stays in every state (T13e D7a)', () => {
  it.each([
    ['descartado', { estado: 'descartado', descartadoEn: '2026-11-30T15:00:00Z', motivoDescarte: 'Ya no aplica' }],
    ['cumplido', { estado: 'cumplido', cumplidoEn: '2026-11-30T15:00:00Z' }],
  ] as const)('shows the responsable chip of a %s acuerdo, as a pending one does', (_, over) => {
    lider([acuerdo(over)])
    const item = screen.getByText('Hacer la tríada con María Los Ángeles').closest('li') as HTMLElement
    expect(within(item).getByText('Rosaura Afonso')).toBeInTheDocument()
  })
})

describe('ListaAcuerdos — dirigido side (S13.3, read-only)', () => {
  it('shows the same marks without a single control', () => {
    render(
      <ListaAcuerdos
        acuerdos={[
          acuerdo({ miLado: 'dirigido', responsables: [ROSA], editadoEn: '2026-11-30T15:00:00Z', editadoPor: 'yo' }),
          acuerdo({ id: 'a-2', miLado: 'dirigido', estado: 'cumplido', cumplidoEn: '2026-11-20T15:00:00Z' }),
          acuerdo({ id: 'a-3', miLado: 'dirigido', texto: 'Hacer 1 a 1 con Miguel', responsables: [], reabiertoEn: '2026-12-01T14:00:00Z', reabiertoPor: 'yo' }),
        ]}
        yoId="d-1"
        editable={false}
        etiqueta="Acuerdos con María Laura"
        vacio="Sin pendientes."
      />,
    )
    // The pending and the cumplido one both have Rosaura (the user) as responsable.
    expect(screen.getAllByText('Tú')).toHaveLength(2)
    expect(screen.getByText('editado · María Laura · 30 nov')).toBeInTheDocument()
    expect(screen.getByText('reabierto · María Laura · 1 dic')).toBeInTheDocument()
    expect(screen.getByText('Cumplido el 20 nov')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Editar|Descartar|Reabrir/ })).not.toBeInTheDocument()
  })
})
