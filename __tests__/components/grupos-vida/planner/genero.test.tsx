/**
 * Planner — género por segmento in the UI (odd/tasks/recesos-y-temporadas.md,
 * T5; S5 «Avisar y listar para corregir», S7): the genero_no_coincide warning
 * shows as an amber badge on the group card, an amber chip on the person, a
 * section of the alerts panel, and a block of the closing diagnosis that
 * links to the list. Never red, never a blocker.
 */
import { render, screen, within } from '@testing-library/react'

import { DiagnosticoCierreVista } from '@/components/grupos-vida/planner/diagnostico-cierre'
import { insigniasGrupo, insigniasPersona, seccionesAvisos } from '@/components/grupos-vida/planner/modelo'
import { diagnosticarCierre } from '@/lib/platform/grupos-vida/planner/diagnostico'
import { enGrupo, grupo, persona } from '@/lib/platform/grupos-vida/planner/__fixtures__/planner'
import type { Aviso } from '@/lib/platform/grupos-vida/planner'

const g = grupo({ grupo_id: 'g1', nombre: 'Mujeres +36 - 1', segmento_id: 'seg-muj', segmento_nombre: 'Mujeres +36', miembros: [{ ...enGrupo('m1'), nombre: 'Juan', apellido: 'Gil' }, enGrupo('m2')] })
const aviso = (personaId: string): Aviso => ({
  tipo: 'genero_no_coincide',
  grupoIds: ['g1'],
  personaIds: [personaId],
  mensaje: `${personaId} Pérez es hombre y Mujeres +36 es para mujeres`,
})

describe('genero_no_coincide on the board', () => {
  it('is one amber badge on the group with the count', () => {
    expect(insigniasGrupo(g, [], [aviso('m1')])).toContainEqual({ etiqueta: '1 de otro género', tono: 'warning' })
    expect(insigniasGrupo(g, [], [aviso('m1'), aviso('m2')])).toContainEqual({ etiqueta: '2 de otro género', tono: 'warning' })
  })

  it('is an amber chip on the person in that group', () => {
    expect(insigniasPersona('m1', 'g1', [], [aviso('m1')])).toEqual([{ etiqueta: 'No corresponde a su género', tono: 'warning' }])
    expect(insigniasPersona('m2', 'g1', [], [aviso('m1')])).toEqual([])
  })

  it('is a section of the alerts panel, first after the people to place', () => {
    const sin = { tipo: 'sin_ubicar' as const, grupoIds: [], personaIds: ['x'], mensaje: 'x' }
    const secciones = seccionesAvisos([aviso('m1'), sin, aviso('m2')], [g], '2025 - II')
    expect(secciones.map((s) => [s.id, s.titulo, s.cantidad])).toEqual([
      ['sin_ubicar', '1 persona de 2025 - II sin ubicar', 1],
      ['genero_no_coincide', '2 en un grupo que no corresponde a su género', 2],
    ])
    expect(secciones[1].items[0]).toMatchObject({ titulo: 'm1 Pérez es hombre y Mujeres +36 es para mujeres', detalle: 'Mujeres +36 - 1', grupoId: 'g1', personaIds: ['m1'] })
  })
})

describe('DiagnosticoCierreVista: fuera de género', () => {
  const generos = new Map([['seg-muj', 'mujeres' as const]])
  const fichas = [persona({ usuario_id: 'm1', genero: 'Masculino' }), persona({ usuario_id: 'm2', genero: 'Femenino' })]

  it('lists who is in a group that is not for their gender, as a warning that links to the list when the season is the current one', () => {
    render(<DiagnosticoCierreVista diagnostico={diagnosticarCierre([g], fichas, generos)} origen="2026-I" destino="2027-I" origenEsActual />)

    const bloque = screen.getByRole('region', { name: 'En un grupo que no corresponde a su género' })
    expect(within(bloque).getByRole('heading', { name: '1 persona en un grupo que no corresponde a su género en la temporada 2026-I' })).toBeInTheDocument()
    expect(within(bloque).getByText('Juan Gil es hombre y Mujeres +36 es para mujeres')).toBeInTheDocument()
    expect(within(bloque).getByText('Mujeres +36 - 1')).toBeInTheDocument()
    expect(within(bloque).getByText(/Es un aviso: no bloquea/)).toBeInTheDocument()
    expect(within(bloque).getByRole('link', { name: 'Ver la lista para corregir' })).toHaveAttribute('href', '/grupos-vida/reportes/genero')
  })

  it('does not link to the list (of the current season) when the diagnosed season is another one', () => {
    render(<DiagnosticoCierreVista diagnostico={diagnosticarCierre([g], fichas, generos)} origen="2025 - II" destino="2026-II" />)

    const bloque = screen.getByRole('region', { name: 'En un grupo que no corresponde a su género' })
    expect(within(bloque).getByRole('heading', { name: '1 persona en un grupo que no corresponde a su género en la temporada 2025 - II' })).toBeInTheDocument()
    expect(within(bloque).getByText(/Es un aviso: no bloquea/)).toBeInTheDocument()
    expect(within(bloque).queryByRole('link')).not.toBeInTheDocument()
  })

  it('has no such block when everyone matches', () => {
    render(<DiagnosticoCierreVista diagnostico={diagnosticarCierre([g], fichas)} origen="2026-I" destino="2027-I" />)
    expect(screen.queryByRole('region', { name: 'En un grupo que no corresponde a su género' })).not.toBeInTheDocument()
  })
})
