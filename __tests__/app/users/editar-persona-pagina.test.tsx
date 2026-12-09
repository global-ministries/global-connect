/**
 * /users/[id]/edit and /perfil after S14 (odd/tasks/sistema-diseno-v2.md):
 * who may open the edit page is unchanged (signed in + puede_editar_usuario,
 * otherwise back to the ficha, before any data is read); "Asignar
 * contraseña" is not on the page, not even for admin (decision 10); /perfil
 * renders the same form as the caller's own profile (decision 11) under
 * "Mi perfil", without Usuarios breadcrumbs.
 */
import React from 'react'
import { render, screen } from '@testing-library/react'

const redirect = jest.fn((ruta: string) => {
  throw new Error(`NEXT_REDIRECT ${ruta}`)
})
jest.mock('next/navigation', () => ({ redirect: (ruta: string) => redirect(ruta) }))

const getUser = jest.fn()
const rpc = jest.fn()
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ auth: { getUser }, rpc }) }))
jest.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => ({}) }))
// The one guard (lib/navegacion/acceso.ts): any session opens a ficha to edit (the welcome flow, Mi familia);
// signed out goes home. puede_editar_usuario then decides the person.
let roles = ['admin']
const exigirAcceso = jest.fn(async (_ruta: string) => {
  const { data } = await getUser()
  if (!data.user) return redirect('/')
  return { roles, supportCapabilities: [], snapshot: { authUserId: data.user.id } }
})
jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))

const cargarUsuarioEditable = jest.fn()
jest.mock('@/lib/platform/usuarios/editar-carga', () => ({
  cargarUsuarioEditable: (...a: unknown[]) => cargarUsuarioEditable(...a),
  cargarCatalogosEdicion: async () => ({ ocupaciones: [], profesiones: [], catalogos: { paises: [], estados: [], municipios: [], parroquias: [] } }),
  cargarIdentidadEdicion: async () => ({ rol: 'Administrador', campus: null, cuenta: 'si' }),
}))
jest.mock('@/lib/actions/direccion-familiar.actions', () => ({ obtenerSugerenciasDireccionFamiliar: async () => ({ sugerencias: [] }) }))
jest.mock('@/components/users/editar/formulario-editar-persona', () => ({
  FormularioEditarPersona: ({ usuario, esPerfil }: { usuario: { id: string }; esPerfil?: boolean }) => (
    <form aria-label="Formulario">{`${usuario.id}${esPerfil ? ' perfil' : ''}`}</form>
  ),
}))
jest.mock('@/components/ui/desktop-header', () => ({ DesktopHeader: ({ breadcrumbs }: { breadcrumbs?: React.ReactNode }) => <header>{breadcrumbs}</header> }))
const misHijos = jest.fn()
jest.mock('@/components/perfil/mis-hijos', () => ({
  MisHijos: (props: Record<string, unknown>) => {
    misHijos(props)
    return <section aria-label="Mis hijos" />
  },
}))
const miFamilia = jest.fn()
jest.mock('@/components/users/familia/mi-familia', () => ({
  MiFamilia: (props: Record<string, unknown>) => {
    miFamilia(props)
    return <section aria-label="Mi familia" />
  },
}))

import EditUserPage from '@/app/(auth)/users/[id]/edit/page'
import PerfilPage from '@/app/(auth)/perfil/page'

const USUARIO = { id: 'u-1', nombre: 'Ana', apellido: 'Pérez', fecha_nacimiento: '1990-01-01' }
const parametros = { params: Promise.resolve({ id: 'u-1' }) }

beforeEach(() => {
  roles = ['admin']
  redirect.mockClear()
  getUser.mockReset().mockResolvedValue({ data: { user: { id: 'auth-admin' } }, error: null })
  rpc.mockReset().mockImplementation(async (nombre: string) => (nombre === 'puede_editar_usuario' ? { data: true, error: null } : { data: [], error: null }))
  cargarUsuarioEditable.mockReset().mockResolvedValue({ usuario: USUARIO, error: null })
})

describe('/users/[id]/edit: who may open it (unchanged)', () => {
  it('sends a signed-out visitor home', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null })
    await expect(EditUserPage(parametros)).rejects.toThrow('NEXT_REDIRECT /')
    expect(exigirAcceso).toHaveBeenCalledWith('/users/[id]/edit')
    expect(cargarUsuarioEditable).not.toHaveBeenCalled()
  })

  it('sends a caller without puede_editar_usuario back to the ficha before reading anything', async () => {
    rpc.mockResolvedValue({ data: false, error: null })
    await expect(EditUserPage(parametros)).rejects.toThrow('NEXT_REDIRECT /users/u-1')
    expect(rpc).toHaveBeenCalledWith('puede_editar_usuario', { p_auth_id: 'auth-admin', p_target_user_id: 'u-1' })
    expect(cargarUsuarioEditable).not.toHaveBeenCalled()
  })

  it('renders the form for an editor, with the crumbs and without "Asignar contraseña" (decision 10)', async () => {
    render(await EditUserPage(parametros))
    expect(screen.getByRole('form', { name: 'Formulario' })).toHaveTextContent('u-1')
    // The desktop header (breadcrumbs) renders after its Suspense boundary.
    expect(await screen.findByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users')
    expect(screen.getByRole('link', { name: 'Ana Pérez' })).toHaveAttribute('href', '/users/u-1')
    expect(screen.queryByText(/Asignar contraseña/)).not.toBeInTheDocument()
  })

  // guardian-unico S7: a member editing their own or a family ficha cannot open Usuarios.
  it('starts the crumbs at Mi perfil for a member', async () => {
    roles = ['miembro']
    render(await EditUserPage(parametros))
    expect(await screen.findByRole('link', { name: 'Mi perfil' })).toHaveAttribute('href', '/perfil')
    expect(screen.getByRole('link', { name: 'Ana Pérez' })).toHaveAttribute('href', '/users/u-1')
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument()
  })

  it.each([
    ['miembro', 'Volver a Mi perfil', '/perfil'],
    ['lider', 'Volver a Usuarios', '/users'],
  ])('when the person cannot be loaded, sends %s back with %p', async (rol, texto, href) => {
    roles = [rol]
    cargarUsuarioEditable.mockResolvedValue({ usuario: null, error: 'no existe' })
    render(await EditUserPage(parametros))
    const enlaces = await screen.findAllByRole('link', { name: texto })
    expect(enlaces.length).toBeGreaterThan(0)
    for (const enlace of enlaces) expect(enlace).toHaveAttribute('href', href)
  })
})

describe('/perfil "Mis datos" (decision 11)', () => {
  it('renders the same form as the profile, under "Mi perfil", with no Usuarios crumbs', async () => {
    render(await PerfilPage())
    expect(cargarUsuarioEditable).toHaveBeenCalledWith(expect.anything(), { columna: 'auth_id', valor: 'auth-admin' })
    expect(screen.getByRole('form', { name: 'Formulario' })).toHaveTextContent('u-1 perfil')
    expect(await screen.findByText('Mi perfil')).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument()
  })
})

// odd/tasks/mis-hijos-unificado.md T2, S2: the «Mis hijos» tab only with linked children (Niños or
// Estudiantes) or after answering «Sí» (to register them); Mi familia offers «Registrar un hijo».
describe('/perfil «Mis hijos» tab (mis-hijos-unificado S2)', () => {
  const respuestas = (r: Record<string, unknown>) =>
    rpc.mockImplementation(async (nombre: string) => (nombre in r ? r[nombre] : { data: [], error: null }))
  const hijo = (en_ninos: boolean, en_estudiantes: boolean) => ({ id: 'h-1', nombre: 'Sofía', apellido: 'Pérez', en_ninos, en_estudiantes })

  // L13: after «No», Mi familia asks «¿Quieres registrar a un hijo?» before answering «Sí» ('confirmar').
  it.each([
    ['sin responder', { respuesta: null, hijos: [] }, 'responder'],
    ['respondió «No»', { respuesta: 'no', hijos: [] }, 'confirmar'],
    ['con un hijo que no asiste a Niños ni Estudiantes', { respuesta: null, hijos: [hijo(false, false)] }, 'responder'],
  ])('a un adulto %s no le muestra la pestaña; Mi familia abre el registro respondiendo «Sí»', async (_caso, resumen, registrarHijo) => {
    respuestas({ mis_hijos_resumen: { data: resumen, error: null } })
    render(await PerfilPage())
    expect(screen.getByRole('tab', { name: 'Mi familia' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Mis hijos' })).not.toBeInTheDocument()
    expect(miFamilia).toHaveBeenLastCalledWith(expect.objectContaining({ registrarHijo }))
  })

  it.each([
    ['respondió «Sí»', { respuesta: 'si', hijos: [] }],
    ['tiene un hijo en Estudiantes', { respuesta: null, hijos: [hijo(false, true)] }],
    ['tiene un hijo en Niños', { respuesta: 'no', hijos: [hijo(true, false)] }],
  ])('a un adulto que %s le muestra la pestaña; Mi familia la abre', async (_caso, resumen) => {
    respuestas({ mis_hijos_resumen: { data: resumen, error: null } })
    render(await PerfilPage())
    expect(screen.getByRole('tab', { name: 'Mis hijos' })).toBeInTheDocument()
    expect(miFamilia).toHaveBeenLastCalledWith(expect.objectContaining({ registrarHijo: 'pestana' }))
  })

  it('si el resumen falla, los hijos de Niños ya registrados mantienen la pestaña', async () => {
    respuestas({
      mis_hijos_resumen: { data: null, error: { code: '42883', message: 'no existe' } },
      ninos_mis_hijos: { data: [{ id: 'n-1', nombre: 'Sofía', apellido: 'Pérez' }], error: null },
    })
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    render(await PerfilPage())
    expect(screen.getByRole('tab', { name: 'Mis hijos' })).toBeInTheDocument()
    consola.mockRestore()
  })

  // T4 (S4, S5): the active visit and «Su grupo» of each teen reach the tab.
  it('pasa la visita activa y el grupo de cada adolescente a la pestaña', async () => {
    respuestas({
      mis_hijos_resumen: { data: { respuesta: null, hijos: [hijo(false, true), { ...hijo(true, false), id: 'k-1', nombre: 'Luis' }] }, error: null },
      mis_hijos_visita_activa: {
        data: [{ nino_id: 'k-1', nombre: 'Luis', salon: 'Preescolar II', entrada_at: '2026-12-06T13:05:00Z', estado: 'en_salon', codigo: '7301' }],
        error: null,
      },
      mis_hijos_estudiante: { data: { grupos: [] }, error: null },
    })
    render(await PerfilPage())
    expect(rpc).toHaveBeenCalledWith('mis_hijos_estudiante', { p_hijo: 'h-1' })
    expect(rpc).not.toHaveBeenCalledWith('mis_hijos_estudiante', { p_hijo: 'k-1' })
    expect(misHijos).toHaveBeenLastCalledWith(
      expect.objectContaining({
        visitas: [expect.objectContaining({ ninoId: 'k-1', codigo: '7301' })],
        estudiantes: [{ hijo: { id: 'h-1', nombre: 'Sofía', apellido: 'Pérez' }, grupos: [] }],
      }),
    )
  })

  // T5 (S6): the open calls of the salón reach the tab.
  it('pasa los llamados del salón a la pestaña', async () => {
    respuestas({
      mis_hijos_resumen: { data: { respuesta: null, hijos: [{ ...hijo(true, false), id: 'k-1', nombre: 'Luis' }] }, error: null },
      mis_llamados: {
        data: [{ llamado_id: 'l-1', nino_id: 'k-1', nombre: 'Luis', salon: 'Preescolar II', motivo: 'panal', nota: null, created_at: '2026-12-09T13:05:00Z', atendido_at: null }],
        error: null,
      },
    })
    render(await PerfilPage())
    expect(rpc).toHaveBeenCalledWith('mis_llamados')
    expect(misHijos).toHaveBeenLastCalledWith(expect.objectContaining({ llamados: [expect.objectContaining({ id: 'l-1', salon: 'Preescolar II' })] }))
  })

  it('a un menor no le muestra la pestaña ni «Registrar un hijo», y no lee sus hijos', async () => {
    cargarUsuarioEditable.mockResolvedValue({ usuario: { ...USUARIO, fecha_nacimiento: '2015-01-01' }, error: null })
    respuestas({ mis_hijos_resumen: { data: { respuesta: 'si', hijos: [hijo(true, false)] }, error: null } })
    render(await PerfilPage())
    expect(screen.queryByRole('tab', { name: 'Mis hijos' })).not.toBeInTheDocument()
    expect(miFamilia).toHaveBeenLastCalledWith(expect.objectContaining({ registrarHijo: null }))
    expect(rpc).not.toHaveBeenCalledWith('mis_hijos_resumen')
    expect(rpc).not.toHaveBeenCalledWith('mis_hijos_visita_activa')
    expect(rpc).not.toHaveBeenCalledWith('mis_llamados')
  })
})
