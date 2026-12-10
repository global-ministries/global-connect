/**
 * Recién llegados in «Explorar» (odd/tasks/recien-llegados.md T3; S1, S5, S6):
 *   - «Grupo de Vida» opens a short form («Me interesa» + optional día and
 *     zona); after it, a warm confirmation and the invitation to Grupos de
 *     Corto Plazo, never saying it comes before a Grupo de Vida. With an open
 *     interest the tile says «Ya registraste tu interés» and opens the
 *     invitation.
 *   - «Quiero servir» goes to Próximo Paso when not done; otherwise the áreas
 *     by ministry with an optional comment, then «Te contactaremos pronto»;
 *     an open request shows its state.
 *   - The Talleres tile suggests Próximo Paso first (S6).
 */
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: jest.fn() }), usePathname: () => '/dashboard' }))

const registrarInteresGrupoVida = jest.fn()
const registrarInteresServir = jest.fn()
jest.mock('@/lib/actions/interes.actions', () => ({
  registrarInteresGrupoVida: (...a: unknown[]) => registrarInteresGrupoVida(...a),
  registrarInteresServir: (...a: unknown[]) => registrarInteresServir(...a),
}))

import { PantallaInicio } from '@/components/inicio/pantalla-inicio'
import { SeccionExplorar } from '@/components/inicio/seccion-explorar'
import { TileInteres } from '@/components/inicio/tile-interes'
import type { DatosGrupoVidaInicio, DatosServirInicio } from '@/lib/inicio/cargar-explorar'

// The page builds the tiles (TileInteres) and hands them to the section as nodes.
const gv = (datos: DatosGrupoVidaInicio) => ({ 'grupo-vida': <TileInteres tile="grupo-vida" datos={datos} /> })
const sv = (datos: DatosServirInicio) => ({ servir: <TileInteres tile="servir" datos={datos} /> })

const explorar = () => screen.getByRole('region', { name: 'Explorar' })
const SIN_GRUPO: DatosGrupoVidaInicio = { mio: null, cortoPlazo: [{ id: 't-1', slug: 'parejas', nombre: 'Parejas que crecen', abierto: true }, { id: 't-2', slug: 'amigos', nombre: 'Amigos', abierto: false }] }
const AREAS: DatosServirInicio = {
  mia: null,
  areas: [
    { id: 'a0000000-0000-4000-8000-000000000011', nombre: 'Producción', destino: 'dps', destinoNombre: 'DPS' },
    { id: 'a0000000-0000-4000-8000-000000000012', nombre: 'Bienvenida', destino: 'dps', destinoNombre: 'DPS' },
    { id: 'a0000000-0000-4000-8000-000000000013', nombre: 'Salones', destino: 'ninos', destinoNombre: 'Niños' },
  ],
}

beforeEach(() => {
  refresh.mockReset()
  registrarInteresGrupoVida.mockReset()
  registrarInteresServir.mockReset()
})

describe('Explorar · Grupo de Vida (S1)', () => {
  it('the tile opens the form; «Me interesa» sends the preferences and shows the Corto Plazo invitation', async () => {
    registrarInteresGrupoVida.mockResolvedValue({ ok: true, data: { id: 'i-1' } })
    render(<SeccionExplorar tiles={['talleres', 'grupo-vida']} ancha={false} interes={gv(SIN_GRUPO)} />)

    fireEvent.click(within(explorar()).getByRole('button', { name: /Grupo de Vida.*Me interesa unirme/ }))
    const panel = await screen.findByRole('dialog')
    fireEvent.change(within(panel).getByLabelText('Día que prefieres (opcional)'), { target: { value: 'Martes' } })
    fireEvent.change(within(panel).getByLabelText('Zona o sector (opcional)'), { target: { value: 'Zona Este' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Me interesa' }))

    await waitFor(() => expect(registrarInteresGrupoVida).toHaveBeenCalledWith({ dia: 'Martes', zona: 'Zona Este' }))
    expect(await within(panel).findByRole('status')).toHaveTextContent('Ya registraste tu interés')
    const invitacion = within(panel).getByRole('region', { name: 'Grupos de Corto Plazo' })
    expect(within(invitacion).getByRole('link', { name: /Parejas que crecen/ })).toHaveAttribute('href', '/talleres/parejas')
    expect(within(invitacion).getByRole('link', { name: /Amigos/ })).toHaveTextContent('En curso')
    // S1: never told that Corto Plazo comes before a Grupo de Vida.
    expect(panel.textContent).not.toMatch(/antes|previo|primer paso|mientras|requisito/i)
    expect(refresh).toHaveBeenCalled()
  })

  it('sends no preference when none is chosen', async () => {
    registrarInteresGrupoVida.mockResolvedValue({ ok: true, data: { id: 'i-1' } })
    render(<SeccionExplorar tiles={['grupo-vida']} ancha={false} interes={gv(SIN_GRUPO)} />)
    fireEvent.click(within(explorar()).getByRole('button', { name: /Grupo de Vida/ }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Me interesa' }))
    await waitFor(() => expect(registrarInteresGrupoVida).toHaveBeenCalledWith({ dia: null, zona: null }))
  })

  it('shows the reason when it cannot register', async () => {
    registrarInteresGrupoVida.mockResolvedValue({ ok: false, message: 'Ya estás en un Grupo de Vida de esta temporada.', codigo: 'ya_en_grupo_de_vida' })
    render(<SeccionExplorar tiles={['grupo-vida']} ancha={false} interes={gv(SIN_GRUPO)} />)
    fireEvent.click(within(explorar()).getByRole('button', { name: /Grupo de Vida/ }))
    const panel = await screen.findByRole('dialog')
    fireEvent.click(within(panel).getByRole('button', { name: 'Me interesa' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Ya estás en un Grupo de Vida de esta temporada.')
    expect(within(panel).queryByRole('region', { name: 'Grupos de Corto Plazo' })).toBeNull()
  })

  it('with an open interest the tile says so and opens the invitation', async () => {
    render(
      <SeccionExplorar tiles={['grupo-vida']} ancha={false} interes={gv({ ...SIN_GRUPO, mio: { id: 'i-1', diaPreferido: null, zona: null, estado: 'abierto', creadoAt: '2026-12-08T10:00:00Z' } })} />,
    )
    fireEvent.click(within(explorar()).getByRole('button', { name: /Grupo de Vida.*Ya registraste tu interés/ }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).queryByRole('button', { name: 'Me interesa' })).toBeNull()
    expect(within(panel).getByRole('region', { name: 'Grupos de Corto Plazo' })).toBeInTheDocument()
  })

  it('without Corto Plazo open, it points to the talleres', async () => {
    render(<SeccionExplorar tiles={['grupo-vida']} ancha={false} interes={gv({ mio: { id: 'i-1', diaPreferido: null, zona: null, estado: 'abierto', creadoAt: 'x' }, cortoPlazo: [] })} />)
    fireEvent.click(within(explorar()).getByRole('button', { name: /Grupo de Vida/ }))
    const invitacion = within(await screen.findByRole('dialog')).getByRole('region', { name: 'Grupos de Corto Plazo' })
    expect(within(invitacion).getByRole('link', { name: 'Ver talleres' })).toHaveAttribute('href', '/talleres/explorar')
  })
})

describe('Explorar · Quiero servir (S5)', () => {
  it('without Próximo Paso it links to Próximo Paso', () => {
    render(<SeccionExplorar tiles={['servir-proximo-paso']} ancha={false} />)
    const enlace = within(explorar()).getByRole('link', { name: /Quiero servir/ })
    expect(enlace).toHaveAttribute('href', '/proximo-paso')
    expect(enlace).toHaveTextContent('Empieza por Próximo Paso')
  })

  it('lists the áreas by ministry, asks for one and sends them with the comment', async () => {
    registrarInteresServir.mockResolvedValue({ ok: true, data: { estado: 'nuevo' } })
    render(<SeccionExplorar tiles={['servir']} ancha={false} interes={sv(AREAS)} />)
    fireEvent.click(within(explorar()).getByRole('button', { name: /Quiero servir.*Elige dónde servir/ }))
    const panel = await screen.findByRole('dialog')

    expect(within(panel).getAllByRole('group').map((g) => g.querySelector('legend')?.textContent)).toEqual(['DPS', 'Niños'])
    fireEvent.click(within(panel).getByRole('button', { name: 'Enviar' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Elige al menos un área.')
    expect(registrarInteresServir).not.toHaveBeenCalled()

    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Producción' }))
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Salones' }))
    fireEvent.change(within(panel).getByLabelText('Comentario (opcional)'), { target: { value: 'Los domingos' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Enviar' }))

    await waitFor(() =>
      expect(registrarInteresServir).toHaveBeenCalledWith({
        areas: ['a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000013'],
        comentario: 'Los domingos',
      }),
    )
    expect(await within(panel).findByRole('status')).toHaveTextContent('Te contactaremos pronto')
    expect(refresh).toHaveBeenCalled()
  })

  it('when the database asks for Próximo Paso, it links there', async () => {
    registrarInteresServir.mockResolvedValue({ ok: false, message: 'Para servir, primero haz Próximo Paso.', codigo: 'falta_proximo_paso' })
    render(<SeccionExplorar tiles={['servir']} ancha={false} interes={sv(AREAS)} />)
    fireEvent.click(within(explorar()).getByRole('button', { name: /Quiero servir/ }))
    const panel = await screen.findByRole('dialog')
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Producción' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Enviar' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Para servir, primero haz Próximo Paso.')
    expect(within(panel).getByRole('link', { name: 'Inscribirme en Próximo Paso' })).toHaveAttribute('href', '/proximo-paso')
  })

  it('with an open request the tile and the panel show its state', async () => {
    render(
      <SeccionExplorar
        tiles={['servir']}
        ancha={false}
        interes={sv({ ...AREAS, mia: { id: 's-1', estado: 'enviado', comentario: null, creadoAt: 'x', areas: [{ id: 'a-1', nombre: 'Producción' }] } })}
      />,
    )
    fireEvent.click(within(explorar()).getByRole('button', { name: /Quiero servir.*Te contactaremos pronto/ }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByRole('status')).toHaveTextContent('Te contactaremos pronto')
    expect(panel).toHaveTextContent('Producción')
    expect(within(panel).queryByRole('button', { name: 'Enviar' })).toBeNull()
  })

  it('a contacted request says so', () => {
    render(<SeccionExplorar tiles={['servir']} ancha={false} interes={sv({ ...AREAS, mia: { id: 's-1', estado: 'contactado', comentario: null, creadoAt: 'x', areas: [] } })} />)
    expect(within(explorar()).getByRole('button', { name: /Quiero servir.*Ya te contactamos/ })).toBeInTheDocument()
  })
})

describe('Explorar · Talleres sugiere Próximo Paso (S6)', () => {
  it('names Próximo Paso first, then the others', () => {
    render(<SeccionExplorar tiles={['talleres']} ancha={false} talleresAbiertos={4} proximoPasoSugerido />)
    const talleres = within(explorar()).getByRole('link', { name: /Talleres/ })
    expect(talleres).toHaveTextContent('TalleresSugerido: Próximo Paso4 con inscripción abierta')
  })

  it('without the suggestion it keeps the count only', () => {
    render(<SeccionExplorar tiles={['talleres']} ancha={false} talleresAbiertos={4} />)
    expect(within(explorar()).getByRole('link', { name: /Talleres/ })).not.toHaveTextContent('Sugerido')
  })
})

describe('PantallaInicio · Explorar de recién llegados', () => {
  it('places the tiles it gets and the suggestion; a tile whose node did not arrive is left out', () => {
    const { rerender } = render(
      <PantallaInicio
        nombre="Ana"
        hoy="2026-12-10"
        secciones={[{ id: 'explorar', tiles: ['talleres', 'grupo-vida', 'servir'], proximoPasoSugerido: true }]}
        tilesInteres={{ ...gv({ ...SIN_GRUPO, mio: { id: 'i-1', diaPreferido: null, zona: null, estado: 'abierto', creadoAt: 'x' } }), ...sv(AREAS) }}
      />,
    )
    const region = explorar()
    expect(within(region).getByRole('link', { name: /Talleres/ })).toHaveTextContent('Sugerido: Próximo Paso')
    expect(within(region).getByRole('button', { name: /Grupo de Vida.*Ya registraste tu interés/ })).toBeInTheDocument()
    expect(within(region).getByRole('button', { name: /Quiero servir.*Elige dónde servir/ })).toBeInTheDocument()

    rerender(<PantallaInicio nombre="Ana" hoy="2026-12-10" secciones={[{ id: 'explorar', tiles: ['talleres', 'grupo-vida', 'servir'] }]} tilesInteres={sv(AREAS)} />)
    expect(within(explorar()).queryByRole('button', { name: /Grupo de Vida/ })).toBeNull()
    expect(within(explorar()).getAllByRole('listitem')).toHaveLength(2)
  })
})
