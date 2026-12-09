/**
 * Grupos de Vida asks the one guard (odd/tasks/guardian-unico.md, S2, S6, T2):
 * each page passes its route to exigirAcceso before it reads anything, and a
 * denial is the guard's redirect, not a page or a role list of its own. The
 * per-group and per-casa checks stay in the pages (their own tests).
 */
import React, { type ReactElement } from 'react'
import { render, screen } from '@testing-library/react'

const exigirAcceso = jest.fn()
const from = jest.fn()
const rpc = jest.fn()
const getUser = jest.fn()
const getUserWithRoles = jest.fn()
const cargarPlanner = jest.fn()
const cargarDiagnostico = jest.fn()
const redirect = jest.fn((ruta: string) => {
  throw new Error(`redirect:${ruta}`)
})

jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('next/navigation', () => ({
  redirect: (ruta: string) => redirect(ruta),
  notFound: () => {
    throw new Error('notFound')
  },
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grupos-vida',
  useSearchParams: () => new URLSearchParams(),
}))
jest.mock('@/lib/supabase/server', () => {
  const cliente = () => ({ from: (...a: unknown[]) => from(...a), rpc: (...a: unknown[]) => rpc(...a), auth: { getUser: () => getUser() } })
  return { createSupabaseServerClient: async () => cliente(), createSupabaseServerClientOrNull: async () => cliente() }
})
jest.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: () => ({ from: (...a: unknown[]) => from(...a), rpc: (...a: unknown[]) => rpc(...a) }),
}))
// next/cache pulls Next's fetch patch, which needs TextEncoder (jsdom lacks it); the server actions only revalidate.
jest.mock('next/cache', () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }))
jest.mock('@/lib/getUserWithRoles', () => ({ getUserWithRoles: (...a: unknown[]) => getUserWithRoles(...a) }))
jest.mock('@/lib/platform/grupos-vida/planner/datos', () => ({
  comoClientePlanner: (cliente: unknown) => cliente,
  cargarPlanner: (...a: unknown[]) => cargarPlanner(...a),
  cargarDiagnostico: (...a: unknown[]) => cargarDiagnostico(...a),
}))
// The page header renders behind Suspense (React.lazy): a synchronous double with the title and the breadcrumb.
jest.mock('@/components/ui/desktop-header', () => ({
  DesktopHeader: ({ titulo, breadcrumbs }: { titulo?: string; breadcrumbs?: React.ReactNode }) => (
    <header>
      <h1>{titulo}</h1>
      {breadcrumbs}
    </header>
  ),
}))

import GruposVidaPage from '@/app/(auth)/grupos-vida/page'
import GrupoPage from '@/app/(auth)/grupos-vida/[id]/page'
import RegistrarAsistenciaPage from '@/app/(auth)/grupos-vida/[id]/asistencia/page'
import AsistenciaEventoPage from '@/app/(auth)/grupos-vida/[id]/asistencia/[eventoId]/page'
import EditarAsistenciaPage from '@/app/(auth)/grupos-vida/[id]/asistencia/editar/[eventoId]/page'
import HistorialAsistenciaPage from '@/app/(auth)/grupos-vida/[id]/asistencia/historial/page'
import MasAusenciasPage from '@/app/(auth)/grupos-vida/[id]/asistencia/historial/mas-ausencias/page'
import MasConstantesPage from '@/app/(auth)/grupos-vida/[id]/asistencia/historial/mas-constantes/page'
import AuditoriaPage from '@/app/(auth)/grupos-vida/[id]/auditoria/page'
import EditarGrupoPage from '@/app/(auth)/grupos-vida/[id]/edit/page'
import SaludPage from '@/app/(auth)/grupos-vida/[id]/salud/page'
import CasasPage from '@/app/(auth)/grupos-vida/casas-anfitrionas/page'
import NuevaCasaPage from '@/app/(auth)/grupos-vida/casas-anfitrionas/nueva/page'
import CasaPage from '@/app/(auth)/grupos-vida/casas-anfitrionas/[id]/page'
import EditarCasaPage from '@/app/(auth)/grupos-vida/casas-anfitrionas/[id]/editar/page'
import AsignarCasaPage from '@/app/(auth)/grupos-vida/casas-anfitrionas/asignar/page'
import RevisionCasaPage from '@/app/(auth)/grupos-vida/casas-anfitrionas/revision/page'
import ConfiguracionPage from '@/app/(auth)/grupos-vida/configuracion/page'
import CrearGrupoPage from '@/app/(auth)/grupos-vida/crear/page'
import ImportarPage from '@/app/(auth)/grupos-vida/importar/page'
import DashboardRiesgoPage from '@/app/(auth)/grupos-vida/dashboard-riesgo/page'
import MiembrosRiesgoPage from '@/app/(auth)/grupos-vida/miembros-riesgo/page'
import DirectoresPage from '@/app/(auth)/grupos-vida/directores/page'
import MapaPage from '@/app/(auth)/grupos-vida/mapa/page'
import PlanificarPage from '@/app/(auth)/grupos-vida/planificar/page'
import DiagnosticoPage from '@/app/(auth)/grupos-vida/planificar/diagnostico/page'
import NuevaTemporadaPage from '@/app/(auth)/grupos-vida/planificar/nueva/page'
import PublicarPage from '@/app/(auth)/grupos-vida/planificar/publicar/page'
import ReporteSemanalPage from '@/app/(auth)/grupos-vida/reportes/asistencia-semanal/page'
import SegmentosPage from '@/app/(auth)/grupos-vida/segmentos/page'
import SegmentoPage from '@/app/(auth)/grupos-vida/segmentos/[segmentoId]/page'
import DirectoresSegmentoPage from '@/app/(auth)/grupos-vida/segmentos/[segmentoId]/directores/page'
import SolicitudesPage from '@/app/(auth)/grupos-vida/solicitudes/page'
import MisSolicitudesPage from '@/app/(auth)/grupos-vida/solicitudes/mis-solicitudes/page'
import TemporadasPage from '@/app/(auth)/grupos-vida/temporadas/page'
import CrearTemporadaPage from '@/app/(auth)/grupos-vida/temporadas/crear/page'
import EditarTemporadaPage from '@/app/(auth)/grupos-vida/temporadas/[id]/edit/page'

const SIN_ACCESO = 'redirect:/dashboard?sin-acceso=1'
const negar = () => {
  throw new Error(SIN_ACCESO)
}

const params = Promise.resolve({ id: 'g-1', eventoId: 'e-1', segmentoId: 's-1' })
const props = () => ({ params, searchParams: Promise.resolve({}) })
// Each page as Next calls it; the casted signature keeps one table for pages with different props.
const abrir = (pagina: unknown) => () => (pagina as (p: ReturnType<typeof props>) => unknown)(props())

/** The credentials exigirAcceso hands an allowed page. */
const credenciales = (roles: string[]) => ({ roles, supportCapabilities: [], snapshot: { authUserId: 'auth-1' } })

beforeEach(() => {
  jest.clearAllMocks()
  exigirAcceso.mockImplementation(negar)
})

describe.each([
  ['/grupos-vida', abrir(GruposVidaPage)],
  ['/grupos-vida/[id]', abrir(GrupoPage)],
  ['/grupos-vida/[id]/asistencia', abrir(RegistrarAsistenciaPage)],
  ['/grupos-vida/[id]/asistencia/[eventoId]', abrir(AsistenciaEventoPage)],
  ['/grupos-vida/[id]/asistencia/editar/[eventoId]', abrir(EditarAsistenciaPage)],
  ['/grupos-vida/[id]/asistencia/historial', abrir(HistorialAsistenciaPage)],
  ['/grupos-vida/[id]/asistencia/historial/mas-ausencias', abrir(MasAusenciasPage)],
  ['/grupos-vida/[id]/asistencia/historial/mas-constantes', abrir(MasConstantesPage)],
  ['/grupos-vida/[id]/auditoria', abrir(AuditoriaPage)],
  ['/grupos-vida/[id]/edit', abrir(EditarGrupoPage)],
  ['/grupos-vida/[id]/salud', abrir(SaludPage)],
  ['/grupos-vida/casas-anfitrionas', abrir(CasasPage)],
  ['/grupos-vida/casas-anfitrionas/nueva', abrir(NuevaCasaPage)],
  ['/grupos-vida/casas-anfitrionas/[id]', abrir(CasaPage)],
  ['/grupos-vida/casas-anfitrionas/[id]/editar', abrir(EditarCasaPage)],
  ['/grupos-vida/casas-anfitrionas/asignar', abrir(AsignarCasaPage)],
  ['/grupos-vida/casas-anfitrionas/revision', abrir(RevisionCasaPage)],
  ['/grupos-vida/configuracion', abrir(ConfiguracionPage)],
  ['/grupos-vida/crear', abrir(CrearGrupoPage)],
  ['/grupos-vida/importar', abrir(ImportarPage)],
  ['/grupos-vida/dashboard-riesgo', abrir(DashboardRiesgoPage)],
  ['/grupos-vida/miembros-riesgo', abrir(MiembrosRiesgoPage)],
  ['/grupos-vida/directores', abrir(DirectoresPage)],
  ['/grupos-vida/mapa', abrir(MapaPage)],
  ['/grupos-vida/planificar', abrir(PlanificarPage)],
  ['/grupos-vida/planificar/diagnostico', abrir(DiagnosticoPage)],
  ['/grupos-vida/planificar/nueva', abrir(NuevaTemporadaPage)],
  ['/grupos-vida/planificar/publicar', abrir(PublicarPage)],
  ['/grupos-vida/reportes/asistencia-semanal', abrir(ReporteSemanalPage)],
  ['/grupos-vida/segmentos', abrir(SegmentosPage)],
  ['/grupos-vida/segmentos/[segmentoId]', abrir(SegmentoPage)],
  ['/grupos-vida/segmentos/[segmentoId]/directores', abrir(DirectoresSegmentoPage)],
  ['/grupos-vida/solicitudes', abrir(SolicitudesPage)],
  ['/grupos-vida/solicitudes/mis-solicitudes', abrir(MisSolicitudesPage)],
  ['/grupos-vida/temporadas', abrir(TemporadasPage)],
  ['/grupos-vida/temporadas/crear', abrir(CrearTemporadaPage)],
  ['/grupos-vida/temporadas/[id]/edit', abrir(EditarTemporadaPage)],
])('%s', (ruta, pagina) => {
  it('asks exigirAcceso for its route and reads nothing when denied', async () => {
    await expect(Promise.resolve().then(pagina)).rejects.toThrow(SIN_ACCESO)

    expect(exigirAcceso).toHaveBeenCalledWith(ruta)
    expect(getUserWithRoles).not.toHaveBeenCalled()
    expect(getUser).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
})

// S6: the planner links a director de etapa to /grupos-vida/temporadas, whose rule is direction only.
describe('planner breadcrumb: Temporadas only for whoever opens it', () => {
  const enlaceTemporadas = () => screen.queryByRole('link', { name: 'Temporadas' })

  beforeEach(() => {
    cargarPlanner.mockResolvedValue({ tipo: 'sin_temporada', capacidades: { puede_crear_temporada: false } })
    cargarDiagnostico.mockResolvedValue({ tipo: 'sin_temporada' })
  })

  it.each([
    ['/grupos-vida/planificar', PlanificarPage],
    ['/grupos-vida/planificar/diagnostico', DiagnosticoPage],
  ])('%s: a director de etapa gets no link to Temporadas', async (_ruta, pagina) => {
    exigirAcceso.mockResolvedValue(credenciales(['director-etapa']))
    render((await abrir(pagina)()) as ReactElement)

    // The header is lazy (Suspense): wait for its breadcrumb.
    expect(await screen.findByRole('link', { name: 'Grupos de Vida' })).toHaveAttribute('href', '/grupos-vida')
    expect(enlaceTemporadas()).not.toBeInTheDocument()
  })

  it.each([
    ['/grupos-vida/planificar', PlanificarPage],
    ['/grupos-vida/planificar/diagnostico', DiagnosticoPage],
  ])('%s: a director general keeps the link to Temporadas', async (_ruta, pagina) => {
    exigirAcceso.mockResolvedValue(credenciales(['director-general']))
    render((await abrir(pagina)()) as ReactElement)

    expect(await screen.findByRole('link', { name: 'Temporadas' })).toHaveAttribute('href', '/grupos-vida/temporadas')
  })
})
