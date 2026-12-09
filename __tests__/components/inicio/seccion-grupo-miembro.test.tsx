import { render, screen, within } from '@testing-library/react'

import { SeccionGrupoMiembro } from '@/components/inicio/seccion-grupo-miembro'
import type { DatosGrupoMiembro } from '@/lib/inicio/cargar-grupos-miembro'

jest.mock('@/components/maps/MapaPunto.client', () => ({
  __esModule: true,
  default: ({ lat, lng, etiqueta }: { lat: number; lng: number; etiqueta: string }) => (
    <div data-testid="mapa-punto" data-lat={lat} data-lng={lng} data-etiqueta={etiqueta} />
  ),
}))

const DATOS: DatosGrupoMiembro = {
  grupoId: 'g-1',
  nombre: 'Matrimonios · Zona Este',
  lideres: ['Luis Torres'],
  proximaReunion: { fecha: '2026-11-12', hora: '19:30' },
  casa: 'Casa de los Hernández',
  lugar: 'Calle 5, El Pedregal',
  referencia: 'Portón azul',
  coordenadas: { lat: 10.07, lng: -69.28 },
  comoLlegar: 'https://www.google.com/maps/search/?api=1&query=10.07%2C-69.28',
  escribirLider: 'https://wa.me/584145557346',
  asistencia: null,
}

const pintar = (datos: DatosGrupoMiembro, soloLectura = false) =>
  render(<SeccionGrupoMiembro grupoId="g-1" nombre="Matrimonios" soloLectura={soloLectura} conCargo={false} datos={datos} />)

describe('SeccionGrupoMiembro', () => {
  it('muestra la próxima reunión con la casa, la dirección, la referencia y el mapa del punto', () => {
    pintar(DATOS)

    const grupo = screen.getByRole('region', { name: 'Mi grupo de vida' })
    expect(within(grupo).getByText(/Jueves 12 nov/)).toBeInTheDocument()
    expect(within(grupo).getByText('Casa de los Hernández')).toBeInTheDocument()
    expect(within(grupo).getByText('Calle 5, El Pedregal')).toBeInTheDocument()
    expect(within(grupo).getByText('Portón azul')).toBeInTheDocument()
    const mapa = within(grupo).getByTestId('mapa-punto')
    expect(mapa).toHaveAttribute('data-lat', '10.07')
    expect(mapa).toHaveAttribute('data-lng', '-69.28')
    expect(mapa).toHaveAttribute('data-etiqueta', 'Casa de los Hernández')
    expect(within(grupo).getByRole('link', { name: 'Cómo llegar' })).toHaveAttribute('href', DATOS.comoLlegar)
  })

  it('el colíder también ve la casa y el mapa', () => {
    pintar(DATOS, true)

    expect(screen.getByText('Casa de los Hernández')).toBeInTheDocument()
    expect(screen.getByTestId('mapa-punto')).toBeInTheDocument()
  })

  it('sin coordenadas muestra la dirección sin mapa', () => {
    pintar({ ...DATOS, coordenadas: null })

    expect(screen.getByText('Calle 5, El Pedregal')).toBeInTheDocument()
    expect(screen.queryByTestId('mapa-punto')).not.toBeInTheDocument()
  })

  it('sin la próxima reunión (falló o no es miembro activo) no muestra casa, dirección, mapa ni «Cómo llegar»', () => {
    pintar({ ...DATOS, casa: null, lugar: null, referencia: null, coordenadas: null, comoLlegar: null })

    const grupo = screen.getByRole('region', { name: 'Mi grupo de vida' })
    expect(within(grupo).queryByText('Casa de los Hernández')).not.toBeInTheDocument()
    expect(within(grupo).queryByText('Calle 5, El Pedregal')).not.toBeInTheDocument()
    expect(within(grupo).queryByTestId('mapa-punto')).not.toBeInTheDocument()
    expect(within(grupo).queryByRole('link', { name: 'Cómo llegar' })).not.toBeInTheDocument()
    expect(within(grupo).getByRole('link', { name: 'Escribir al líder' })).toBeInTheDocument()
  })
})
