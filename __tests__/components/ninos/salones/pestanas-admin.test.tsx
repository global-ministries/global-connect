import { render, screen } from '@testing-library/react'

import { PestanasAdmin } from '@/components/ninos/salones/pestanas-admin'

/** The admin tabs of artboards 01–04: Eventos · Salones · Etiquetas · En vivo (T5c), the campus travels along. */
it('lists the four tabs, marks the current one and keeps the campus', () => {
  render(<PestanasAdmin actual="en-vivo" campusId="c1" />)
  const nav = screen.getByRole('navigation', { name: 'Administración del check-in' })
  const links = Array.from(nav.querySelectorAll('a'))
  expect(links.map((a) => a.textContent)).toEqual(['Eventos', 'Salones', 'Etiquetas', 'En vivo'])
  expect(screen.getByRole('link', { name: 'En vivo' })).toHaveAttribute('href', '/ninos/en-vivo?campus=c1')
  expect(screen.getByRole('link', { name: 'En vivo' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Etiquetas' })).not.toHaveAttribute('aria-current')
})
