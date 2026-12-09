/**
 * Where a ficha leads back (odd/tasks/guardian-unico.md, S7): whoever may open
 * the Usuarios list goes back to it as before; a member, who opens a ficha
 * from Mi familia and is denied /users, goes back to Mi perfil (/perfil).
 * Covers the ficha's breadcrumb and phone back link, its error state and the
 * edit page's breadcrumbs.
 */
import React from 'react'
import { render, screen } from '@testing-library/react'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/users/u-2',
}))
jest.mock('@/lib/actions/user.actions', () => ({ deleteFamilyRelation: jest.fn() }))
jest.mock('@/components/maps/LocationPicker.client', () => () => null)
jest.mock('@/components/modals/AgregarFamiliarModal', () => ({ AgregarFamiliarModal: () => null }))
jest.mock('@/components/modals/SetPasswordModal', () => ({ SetPasswordModal: () => null }))
jest.mock('@/components/modals/ConfirmationModal', () => ({ ConfirmationModal: () => null }))
jest.mock('@/components/cuentas/invitar-cuenta-panel', () => ({
  useEstadoInvitacion: () => ({ estado: null, error: null, recargar: jest.fn() }),
  InvitarCuentaPanel: () => null,
  fechaInvitacion: () => '',
}))
// The desktop header shows the breadcrumbs and the back link the page hands it.
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ breadcrumbs, botonRegreso }: { breadcrumbs?: React.ReactNode; botonRegreso?: { href: string; texto: string } }) => (
    <header>
      {breadcrumbs}
      {botonRegreso && <a href={botonRegreso.href}>{botonRegreso.texto}</a>}
    </header>
  ),
}))

import { MigasEditar } from '@/components/users/editar/migas-editar'
import { ErrorFicha } from '@/components/users/ficha/estado-ficha'
import { FichaUsuario, type FichaUsuarioProps } from '@/components/users/ficha/ficha-usuario'

const persona: FichaUsuarioProps['persona'] = {
  id: 'u-2', nombre: 'Ana', apellido: 'Pérez', cedula: null, email: null, telefono: null,
  fechaNacimiento: null, fechaRegistro: '2021-03-14', estadoCivil: null, genero: 'Femenino', fotoUrl: null,
  ocupacion: null, profesion: null, direccion: null, rol: { interno: 'miembro', etiqueta: 'Miembro' }, relaciones: [],
}

function ficha(puedeVerUsuarios: boolean) {
  return render(
    <FichaUsuario
      persona={persona}
      resumen={{ cuenta: 'si', campus: null, esDeMiGrupo: false, grupoActual: null }}
      puedeEditar
      puedeVerUsuarios={puedeVerUsuarios}
      visor={{ roles: puedeVerUsuarios ? ['lider'] : ['miembro'], usuarioId: 'u-2' }}
      tabInicial="datos"
      asistencia={null}
      grupos={null}
      servicios={[]}
    />,
  )
}

describe('the ficha', () => {
  it('sends a member back to Mi perfil: breadcrumb and phone back link', async () => {
    ficha(false)
    expect(await screen.findByRole('link', { name: 'Mi perfil' })).toHaveAttribute('href', '/perfil')
    expect(screen.getByRole('link', { name: 'Volver a Mi perfil' })).toHaveAttribute('href', '/perfil')
    expect(screen.queryByRole('link', { name: /Usuarios/ })).not.toBeInTheDocument()
  })

  it('keeps Usuarios for whoever may open the list', async () => {
    ficha(true)
    expect(await screen.findByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')
    expect(screen.getByRole('link', { name: 'Volver a Usuarios' })).toHaveAttribute('href', '/users')
    expect(screen.queryByRole('link', { name: /Mi perfil/ })).not.toBeInTheDocument()
  })
})

describe('the ficha error state', () => {
  it('sends a member back to Mi perfil', async () => {
    render(<ErrorFicha motivo="sin-permiso" mensaje="No tienes permiso." reintentarHref="/users/u-2" puedeVerUsuarios={false} />)
    const enlaces = await screen.findAllByRole('link', { name: 'Volver a Mi perfil' })
    expect(enlaces).toHaveLength(2)
    for (const enlace of enlaces) expect(enlace).toHaveAttribute('href', '/perfil')
    expect(screen.queryByRole('link', { name: /Usuarios/ })).not.toBeInTheDocument()
  })

  it('keeps Volver a Usuarios for whoever may open the list', async () => {
    render(<ErrorFicha motivo="error" mensaje="Falló." reintentarHref="/users/u-2" puedeVerUsuarios />)
    const enlaces = await screen.findAllByRole('link', { name: 'Volver a Usuarios' })
    expect(enlaces).toHaveLength(2)
    for (const enlace of enlaces) expect(enlace).toHaveAttribute('href', '/users')
    expect(screen.getByRole('link', { name: 'Reintentar' })).toHaveAttribute('href', '/users/u-2')
  })
})

describe('the edit page breadcrumbs', () => {
  it('start at Mi perfil for a member', () => {
    render(<MigasEditar usuarioId="u-2" nombre="Ana Pérez" puedeVerUsuarios={false} />)
    expect(screen.getByRole('link', { name: 'Mi perfil' })).toHaveAttribute('href', '/perfil')
    expect(screen.getByRole('link', { name: 'Ana Pérez' })).toHaveAttribute('href', '/users/u-2')
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument()
  })

  it('start at Usuarios for whoever may open the list', () => {
    render(<MigasEditar usuarioId="u-2" nombre="Ana Pérez" puedeVerUsuarios />)
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')
    expect(screen.getByRole('link', { name: 'Ana Pérez' })).toHaveAttribute('href', '/users/u-2')
  })
})
