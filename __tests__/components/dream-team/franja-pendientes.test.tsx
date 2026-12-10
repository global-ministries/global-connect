/**
 * The "Pendientes" strip (odd/tasks/dream-team-pendientes-director.md, T4, S6;
 * the strip of artboards design/pendientes-director/03 and 04): the "% en
 * orden" and the urgentes at the top of Mi equipo, on every tab, linking to
 * /dream-team/pendientes. Nothing when the summary could not be read.
 */
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { FranjaPendientes } from '@/components/dream-team/pendientes/franja-pendientes'
import { MiEquipoClient, type MiEquipoClientProps } from '@/components/dream-team/mi-equipo/mi-equipo-client'
import type { ResumenPendientes } from '@/lib/platform/dream-team/pendientes'
import { listarDirecciones, vistaDeDireccion } from '@/lib/platform/dream-team/mi-equipo-vista'
import { ID_CONEXION, arbolConexion, personasPorEquipoConexion } from '@/tests/helpers/mi-equipo-conexion'

jest.mock('@/hooks/useCampus', () => ({ useCampus: () => ({ campusId: null }) }))
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn(), refresh: jest.fn(), push: jest.fn() }),
  usePathname: () => '/dream-team/mi-equipo',
}))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: () => <header /> }))

const RESUMEN: ResumenPendientes = {
  areasSinServidores: 2,
  areasTotal: 33,
  sinCedula: 14,
  fechaNacimiento: 9,
  sinTelefono: 21,
  generoEstadoCivil: 17,
  fichasIncompletas: 38,
  sinCuenta: 37,
  invitacionesVencidas: 6,
  porActivar: 13,
  sinTurno: 58,
  solicitudes: 1,
  urgentes: 9,
  urgentesTurnos: 0,
  personasTotal: 214,
  personasEnOrden: 118,
  porcentaje: 55,
}

describe('FranjaPendientes', () => {
  it('shows the % en orden, each urgent count and links to Pendientes', () => {
    render(<FranjaPendientes resumen={RESUMEN} />)
    const franja = screen.getByRole('region', { name: 'Estado de tu equipo' })
    expect(within(franja).getByRole('img', { name: '55% en orden' })).toBeInTheDocument()
    expect(within(franja).getByText('2 puestos sin servidores')).toBeInTheDocument()
    expect(within(franja).getByText('1 solicitud de cambio de área')).toBeInTheDocument()
    expect(within(franja).getByText('6 invitaciones vencidas')).toBeInTheDocument()
    expect(within(franja).getByText('96')).toBeInTheDocument()
    expect(within(franja).getByRole('link', { name: 'Ver pendientes, 9 urgentes' })).toHaveAttribute('href', '/dream-team/pendientes')
  })

  // odd/tasks/dream-team-asistencia.md S6: the uncovered turnos of the next 7 days are urgent too.
  it('names the uncovered turnos among the urgentes and counts them', () => {
    render(<FranjaPendientes resumen={{ ...RESUMEN, urgentesTurnos: 2 }} />)
    const franja = screen.getByRole('region', { name: 'Estado de tu equipo' })
    expect(within(franja).getByText('2 turnos sin cubrir')).toBeInTheDocument()
    expect(within(franja).getByRole('link', { name: 'Ver pendientes, 11 urgentes' })).toBeInTheDocument()
  })

  it('leaves out the urgent counts at 0 and says there is nothing urgent', () => {
    render(
      <FranjaPendientes resumen={{ ...RESUMEN, areasSinServidores: 0, solicitudes: 0, invitacionesVencidas: 0, urgentes: 0 }} />,
    )
    expect(screen.getByText('Nada urgente')).toBeInTheDocument()
    expect(screen.queryByText(/puestos sin servidores/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver pendientes' })).toHaveAttribute('href', '/dream-team/pendientes')
  })

  it('renders nothing without a summary or without people', () => {
    const { container, rerender } = render(<FranjaPendientes resumen={null} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<FranjaPendientes resumen={{ ...RESUMEN, porcentaje: null, personasTotal: 0 }} />)
    expect(screen.queryByRole('img', { name: /en orden/ })).not.toBeInTheDocument()
  })
})

// odd/tasks/en-orden-claro.md S2: under the "% en orden", how many people are not in order and why,
// most to fewest, each reason linking to its Pendientes filter.
describe('FranjaPendientes — what is missing to raise the % en orden', () => {
  const SIN_NADA: ResumenPendientes = {
    ...RESUMEN,
    sinCedula: 0,
    fechaNacimiento: 0,
    sinTelefono: 0,
    generoEstadoCivil: 0,
    fichasIncompletas: 0,
    sinCuenta: 0,
    invitacionesVencidas: 0,
    porActivar: 0,
    sinTurno: 0,
  }
  // L1 of odd/tasks/en-orden-claro.md: Engels' summary in production.
  const ENGELS: ResumenPendientes = {
    ...SIN_NADA,
    areasSinServidores: 0,
    solicitudes: 0,
    sinCuenta: 22,
    invitacionesVencidas: 19,
    sinTurno: 35,
    urgentes: 20,
    personasTotal: 88,
    personasEnOrden: 42,
    porcentaje: 48,
  }
  const motivos = () => screen.getByRole('group', { name: 'Qué falta para subir el % en orden' })
  const enlaces = () => within(motivos()).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])

  it('says how many people are not in order and lists the reasons, most first, with their filters', () => {
    render(<FranjaPendientes resumen={ENGELS} />)
    expect(within(motivos()).getByText((_, el) => el?.tagName === 'P' && el.textContent === '46 personas no están en orden. Para subirlo:')).toBeInTheDocument()
    expect(enlaces()).toEqual([
      ['35 sin turno', '/dream-team/pendientes?grupo=turno'],
      ['22 sin cuenta', '/dream-team/pendientes?grupo=cuenta'],
      ['19 invitaciones vencidas', '/dream-team/pendientes?grupo=cuenta'],
    ])
    expect(within(motivos()).getByText(/Una persona está en orden cuando no le falta nada/)).toBeInTheDocument()
  })

  it('orders every reason from most to fewest and names what the fichas lack', () => {
    render(<FranjaPendientes resumen={RESUMEN} />)
    expect(enlaces()).toEqual([
      ['58 sin turno', '/dream-team/pendientes?grupo=turno'],
      ['38 fichas incompletas', '/dream-team/pendientes?grupo=fichas'],
      ['37 sin cuenta', '/dream-team/pendientes?grupo=cuenta'],
      ['13 por activar', '/dream-team/pendientes'],
      ['6 invitaciones vencidas', '/dream-team/pendientes?grupo=cuenta'],
    ])
    expect(
      within(motivos()).getByText(
        (_, el) => el?.tagName === 'SPAN' && el.textContent === 'Sin teléfono 21 · Género o estado civil 17 · Sin cédula 14 · Fecha de nacimiento 9',
      ),
    ).toBeInTheDocument()
  })

  it('leaves out a reason at 0 and speaks of one person in the singular', () => {
    render(<FranjaPendientes resumen={{ ...SIN_NADA, invitacionesVencidas: 1, sinCuenta: 1, personasEnOrden: 213, porcentaje: 100 }} />)
    expect(within(motivos()).getByText((_, el) => el?.tagName === 'P' && el.textContent === '1 persona no está en orden. Para subirlo:')).toBeInTheDocument()
    expect(enlaces()).toEqual([
      ['1 sin cuenta', '/dream-team/pendientes?grupo=cuenta'],
      ['1 invitación vencida', '/dream-team/pendientes?grupo=cuenta'],
    ])
  })

  it('is hidden when everyone is in order', () => {
    render(<FranjaPendientes resumen={{ ...SIN_NADA, personasEnOrden: 214, porcentaje: 100 }} />)
    expect(screen.getByRole('img', { name: '100% en orden' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Qué falta para subir el % en orden' })).not.toBeInTheDocument()
    expect(screen.queryByText(/no están? en orden/)).not.toBeInTheDocument()
  })
})

describe('Mi equipo — the strip on every tab', () => {
  const TLR = '00000000-0000-4000-8000-000000000010'
  const fetchMock = jest.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          turnos: [
            {
              id: TLR,
              nombre: 'The Living Room',
              hora: '10:00',
              puedeGestionar: true,
              fechas: [{ id: 'f1', turnoId: TLR, fecha: '2999-11-08', hora: null, nota: null, servidores: [] }],
            },
          ],
        }),
    } as Response)
    global.fetch = fetchMock as unknown as typeof fetch
  })

  const props = (overrides: Partial<MiEquipoClientProps> = {}): MiEquipoClientProps => ({
    direcciones: listarDirecciones(arbolConexion, personasPorEquipoConexion),
    vista: vistaDeDireccion(arbolConexion, personasPorEquipoConexion, ID_CONEXION),
    direccionId: ID_CONEXION,
    rol: 'director',
    equiposAsignables: [],
    rolesPorEquipo: {},
    ...overrides,
  })

  it('stays above the Personas and the Calendario tabs', async () => {
    const user = userEvent.setup({ delay: null })
    render(<MiEquipoClient {...props({ hayTurnosPorFechas: true, resumenPendientes: RESUMEN })} />)
    const tabs = await screen.findByRole('tablist', { name: 'Secciones de Mi equipo' })
    expect(screen.getByRole('region', { name: 'Estado de tu equipo' })).toBeInTheDocument()
    await user.click(within(tabs).getByRole('tab', { name: /^Calendario/ }))
    expect(screen.getByRole('region', { name: 'Estado de tu equipo' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver pendientes, 9 urgentes' })).toHaveAttribute('href', '/dream-team/pendientes')
  })

  it('is absent when the summary was not read (previous Mi equipo)', () => {
    render(<MiEquipoClient {...props()} />)
    expect(screen.queryByRole('region', { name: 'Estado de tu equipo' })).not.toBeInTheDocument()
  })
})
