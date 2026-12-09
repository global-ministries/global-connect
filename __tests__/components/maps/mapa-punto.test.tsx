import { render, screen } from '@testing-library/react'

import MapaPunto from '@/components/maps/MapaPunto'

const mapa = jest.fn()
const marcador = jest.fn()

jest.mock('leaflet', () => ({ __esModule: true, default: { icon: () => ({}) } }))
jest.mock('leaflet/dist/leaflet.css', () => ({}), { virtual: true })
jest.mock('react-leaflet', () => ({
  MapContainer: (props: Record<string, unknown> & { children?: React.ReactNode }) => {
    mapa(props)
    return <div data-testid="mapa">{props.children}</div>
  },
  TileLayer: () => null,
  Marker: (props: Record<string, unknown>) => {
    marcador(props)
    return null
  },
}))

describe('MapaPunto', () => {
  it('muestra el punto en un mapa de solo lectura con nombre accesible', () => {
    render(<MapaPunto lat={10.07} lng={-69.28} etiqueta="Casa de los Hernández" />)

    expect(screen.getByRole('img', { name: 'Mapa: Casa de los Hernández' })).toBeInTheDocument()
    expect(mapa).toHaveBeenCalledWith(
      expect.objectContaining({
        center: [10.07, -69.28],
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        touchZoom: false,
        boxZoom: false,
        keyboard: false,
        zoomControl: false,
      }),
    )
    expect(marcador).toHaveBeenCalledWith(expect.objectContaining({ position: [10.07, -69.28], interactive: false }))
    expect(marcador.mock.calls[0][0]).not.toHaveProperty('draggable', true)
  })
})
