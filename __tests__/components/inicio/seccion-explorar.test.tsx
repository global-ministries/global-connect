/**
 * «Explorar» (odd/tasks/home-por-rol.md S15): Talleres with the real number of
 * open enrollments. «Inscribir a mis hijos» gave way to the children question
 * (odd/tasks/mis-hijos-unificado.md S1, __tests__/components/inicio/pregunta-hijos.test.tsx).
 */
import React from 'react'
import { render, screen, within } from '@testing-library/react'

import { PantallaInicio } from '@/components/inicio/pantalla-inicio'
import { SeccionExplorar } from '@/components/inicio/seccion-explorar'

const explorar = () => screen.getByRole('region', { name: 'Explorar' })

describe('SeccionExplorar · Talleres', () => {
  it.each([
    [3, '3 con inscripción abierta'],
    [1, '1 con inscripción abierta'],
    [0, 'Ver talleres'],
    [null, 'Ver talleres'],
    [undefined, 'Ver talleres'],
  ])('con %p talleres abiertos dice «%s»', (abiertos, detalle) => {
    render(<SeccionExplorar tiles={['talleres']} ancha={false} talleresAbiertos={abiertos} />)

    const talleres = within(explorar()).getByRole('link', { name: /Talleres/ })
    expect(talleres).toHaveAttribute('href', '/talleres/explorar')
    expect(talleres).toHaveTextContent(`Talleres${detalle}`)
  })
})

describe('PantallaInicio · Explorar', () => {
  it('pasa el número de talleres abiertos a la sección', () => {
    render(<PantallaInicio nombre="Ana" hoy="2026-11-09" secciones={[{ id: 'explorar', tiles: ['talleres'] }]} talleresAbiertos={5} />)

    expect(within(explorar()).getByRole('link', { name: /Talleres/ })).toHaveTextContent('5 con inscripción abierta')
  })
})
