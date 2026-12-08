import { render, screen } from '@testing-library/react'

import { GruposVidaAccesoProvider, useGruposVidaAcceso } from '@/hooks/useGruposVidaAcceso'

// odd/tasks/guardian-unico.md, S8: the (auth) layout hands the menu whether the person belongs or belonged to a group.
function Lector() {
  return <p>{useGruposVidaAcceso().pertenece ? 'pertenece' : 'no pertenece'}</p>
}

it('gives the menu what the layout provides', () => {
  render(
    <GruposVidaAccesoProvider acceso={{ pertenece: true }}>
      <Lector />
    </GruposVidaAccesoProvider>,
  )
  expect(screen.getByText('pertenece')).toBeInTheDocument()
})

it('fails closed outside the provider', () => {
  render(<Lector />)
  expect(screen.getByText('no pertenece')).toBeInTheDocument()
})
