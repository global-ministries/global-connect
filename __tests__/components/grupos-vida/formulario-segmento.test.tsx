/**
 * FormularioSegmento — the create and edit form of a segment. The table has no
 * description column, so the form asks for the name and, since T5 of
 * odd/tasks/recesos-y-temporadas.md, the gender of the segment (Mujeres,
 * Hombres, Mixto; Mixto by default). Editing a segment whose gender the
 * caller did not pass leaves it as it is.
 */
import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import GestionSegmentosModales from '@/components/grupos/FormularioSegmento.client'

const crearSegmento = jest.fn()
const editarSegmento = jest.fn()
jest.mock('@/lib/actions/segmentos.actions', () => ({
  crearSegmento: (...a: unknown[]) => crearSegmento(...a),
  editarSegmento: (...a: unknown[]) => editarSegmento(...a),
  eliminarSegmento: jest.fn(),
}))

const toast = { success: jest.fn(), error: jest.fn(), info: jest.fn() }
jest.mock('@/hooks/use-notificaciones', () => ({ useNotificaciones: () => toast }))

beforeEach(() => {
  jest.clearAllMocks()
  crearSegmento.mockResolvedValue({ success: true })
  editarSegmento.mockResolvedValue({ success: true })
})

describe('FormularioSegmento', () => {
  it('asks for the name and the gender (Mixto by default) and creates the segment with them', async () => {
    render(<GestionSegmentosModales segmentos={[]} trigger="boton" />)
    await userEvent.click(screen.getByRole('button', { name: /Crear Segmento/ }))

    expect(screen.queryByLabelText(/Descripción/)).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Género' })).toHaveValue('mixto')
    await userEvent.type(screen.getByRole('textbox', { name: /Nombre/ }), '  Jóvenes ')
    await userEvent.click(screen.getAllByRole('button', { name: 'Crear Segmento' }).at(-1) as HTMLElement) // the submit button

    await waitFor(() => expect(crearSegmento).toHaveBeenCalledWith({ nombre: 'Jóvenes', genero: 'mixto' }))
  })

  it('creates a segment for women', async () => {
    render(<GestionSegmentosModales segmentos={[]} trigger="boton" />)
    await userEvent.click(screen.getByRole('button', { name: /Crear Segmento/ }))

    expect(screen.getByText(/Avisamos si alguien no corresponde; no bloquea/)).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: /Nombre/ }), 'Mujeres +36')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Género' }), 'Mujeres')
    await userEvent.click(screen.getAllByRole('button', { name: 'Crear Segmento' }).at(-1) as HTMLElement)

    await waitFor(() => expect(crearSegmento).toHaveBeenCalledWith({ nombre: 'Mujeres +36', genero: 'mujeres' }))
  })

  it('edits the gender of a segment, starting from its own', async () => {
    const segmento = { id: 'seg-2', nombre: 'Hombres', genero: 'hombres' as const }
    render(<GestionSegmentosModales segmentos={[segmento]} trigger="editar" segmentoEditar={segmento} />)
    await userEvent.click(screen.getByRole('button', { name: /Editar/ }))

    expect(screen.getByRole('combobox', { name: 'Género' })).toHaveValue('hombres')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Género' }), 'Mixto')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))

    await waitFor(() => expect(editarSegmento).toHaveBeenCalledWith('seg-2', { nombre: 'Hombres', genero: 'mixto' }))
  })

  it('edits the segment sending only the name', async () => {
    const segmento = { id: 'seg-1', nombre: 'Matrimonios' }
    render(<GestionSegmentosModales segmentos={[segmento]} trigger="editar" segmentoEditar={segmento} />)
    await userEvent.click(screen.getByRole('button', { name: /Editar/ }))

    expect(screen.queryByLabelText(/Descripción/)).not.toBeInTheDocument()
    // Without its gender the form does not offer it, so it cannot overwrite it.
    expect(screen.queryByRole('combobox', { name: 'Género' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))

    await waitFor(() => expect(editarSegmento).toHaveBeenCalledWith('seg-1', { nombre: 'Matrimonios' }))
  })
})
