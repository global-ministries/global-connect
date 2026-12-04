/**
 * odd/tasks/panel-lateral-media-pantalla.md, S1, S2: the side panels built
 * outside PanelLateralSistema open at the same half-screen width
 * (`max(640px, 50vw)`), and the docked Estudiantes panel keeps its width
 * because it sits beside the list instead of over it.
 */
import { render, screen } from '@testing-library/react'

import { InvitarCuentaPanel } from '@/components/cuentas/invitar-cuenta-panel'
import { PanelLateralNinos } from '@/components/ninos/panel-lateral'
import { PanelAcoplado } from '@/components/estudiantes/alcance/panel-acoplado'

const MEDIA_PANTALLA = 'sm:max-w-[max(640px,50vw)]'

const matchMediaOriginal = window.matchMedia
const fetchOriginal = global.fetch
afterEach(() => {
  window.matchMedia = matchMediaOriginal
  global.fetch = fetchOriginal
})

/** Desktop viewport: `(min-width: 768px)` always matches, 1280px only when `ancho` reaches it. */
function simularAncho(ancho: number) {
  window.matchMedia = jest.fn((consulta: string) => {
    const minimo = Number(/min-width: (\d+)px/.exec(consulta)?.[1] ?? 0)
    return {
      matches: ancho >= minimo,
      media: consulta,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    } as unknown as MediaQueryList
  })
}

describe('side panels outside PanelLateralSistema', () => {
  it('the Niños panel opens at half the screen', () => {
    render(
      <PanelLateralNinos abierto titulo="Editar ficha" descripcion="Datos del niño" onCerrar={() => {}}>
        cuerpo
      </PanelLateralNinos>
    )
    const panel = screen.getByRole('dialog', { name: 'Editar ficha' })
    expect(panel).toHaveClass('w-full', MEDIA_PANTALLA)
    expect(panel).not.toHaveClass('sm:max-w-[560px]')
  })

  it('«Invitar a la plataforma» opens at half the screen', () => {
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch
    render(<InvitarCuentaPanel personaId="p-1" nombre="Ana Pérez" abierto onAbiertoChange={() => {}} />)
    const panel = screen.getByRole('dialog', { name: 'Invitar a la plataforma' })
    expect(panel).toHaveClass('w-full', MEDIA_PANTALLA)
    expect(panel).not.toHaveClass('sm:max-w-[480px]')
  })

  it('the Estudiantes panel opens over the view at half the screen below 1280px', () => {
    simularAncho(1024)
    render(
      <PanelAcoplado abierto onCambioAbierto={() => {}} titulo="2do año · Chicas" ancho="lg">
        cuerpo
      </PanelAcoplado>
    )
    expect(screen.getByRole('dialog', { name: '2do año · Chicas' })).toHaveClass(MEDIA_PANTALLA)
  })

  it('the docked Estudiantes panel keeps 480px beside the list from 1280px', () => {
    simularAncho(1440)
    render(
      <PanelAcoplado abierto onCambioAbierto={() => {}} titulo="2do año · Chicas">
        cuerpo
      </PanelAcoplado>
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: '2do año · Chicas' })).toHaveClass('w-[480px]')
  })
})
