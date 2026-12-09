/**
 * The pages of Dream Team, Niños, Estudiantes, DPS, Mis servicios, Ayuda, Mis
 * 1 a 1, Talleres' Reportes and Pendientes and the admin pages ask the one
 * guard (odd/tasks/guardian-unico.md, S2, S3, S6):
 * each page passes its route to exigirAcceso before it reads anything, and a
 * section-level denial is the guard's redirect to Inicio with the notice, not
 * a 404 of its own. The Dream Team flag still answers first with a 404.
 */
const exigirAcceso = jest.fn()
const from = jest.fn()
const rpc = jest.fn()
const getUser = jest.fn()
const redirect = jest.fn((ruta: string) => {
  throw new Error(`NEXT_REDIRECT:${ruta}`)
})
const notFound = jest.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})

jest.mock('@/lib/navegacion/acceso', () => ({ exigirAcceso: (ruta: string) => exigirAcceso(ruta) }))
jest.mock('next/navigation', () => ({
  redirect: (ruta: string) => redirect(ruta),
  notFound: () => notFound(),
  usePathname: () => '/',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
jest.mock('next/headers', () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }))
jest.mock('next/cache', () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (f: unknown) => f }))
jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    from: (...a: unknown[]) => from(...a),
    rpc: (...a: unknown[]) => rpc(...a),
    auth: { getUser: () => getUser() },
  }),
}))

const isDreamTeamEnabled = jest.fn(() => true)
const requireDreamTeamSession = jest.fn()
jest.mock('@/lib/platform/dream-team/route-access', () => ({
  ...jest.requireActual('@/lib/platform/dream-team/route-access'),
  isDreamTeamEnabled: () => isDreamTeamEnabled(),
  requireDreamTeamSession: (opciones: unknown) => requireDreamTeamSession(opciones),
}))

const soporte = {
  listStaffSupportTickets: jest.fn(),
  listSupportTickets: jest.fn(),
  getSupportTicketDetail: jest.fn(),
  updateSupportTicketStatus: jest.fn(),
  createStaffSupportTicketReply: jest.fn(),
  createSupportTicketMessage: jest.fn(),
}
jest.mock('@/lib/actions/support.actions', () => ({
  listStaffSupportTickets: (...a: unknown[]) => soporte.listStaffSupportTickets(...a),
  listSupportTickets: (...a: unknown[]) => soporte.listSupportTickets(...a),
  getSupportTicketDetail: (...a: unknown[]) => soporte.getSupportTicketDetail(...a),
  updateSupportTicketStatus: (...a: unknown[]) => soporte.updateSupportTicketStatus(...a),
  createStaffSupportTicketReply: (...a: unknown[]) => soporte.createStaffSupportTicketReply(...a),
  createSupportTicketMessage: (...a: unknown[]) => soporte.createSupportTicketMessage(...a),
}))

const avisosDps = {
  cargarMisFechasBloqueadasDps: jest.fn(),
  cargarMisServiciosDps: jest.fn(),
  cargarMiServicioDps: jest.fn(),
}
jest.mock('@/lib/actions/dps-avisos.actions', () => ({
  cargarMisFechasBloqueadasDps: (...a: unknown[]) => avisosDps.cargarMisFechasBloqueadasDps(...a),
  cargarMisServiciosDps: (...a: unknown[]) => avisosDps.cargarMisServiciosDps(...a),
  cargarMiServicioDps: (...a: unknown[]) => avisosDps.cargarMiServicioDps(...a),
}))

const resolveEdicionBridge = jest.fn()
jest.mock('@/lib/platform/talleres/bridges', () => ({ resolveEdicionBridge: (...a: unknown[]) => resolveEdicionBridge(...a) }))

import FusionarPersonasPage from '@/app/(auth)/admin/personas/fusionar/page'
import ConfiguracionUnoAUnoPage from '@/app/(auth)/admin/uno-a-uno/page'
import EstructuraPage from '@/app/(auth)/admin/dream-team/estructura/page'
import ServidoresPage from '@/app/(auth)/admin/dream-team/servidores/page'
import EdicionBridgePage from '@/app/(auth)/admin/talleres/edicion/[id]/page'
import DreamTeamPage from '@/app/(auth)/dream-team/page'
import MiEquipoPage from '@/app/(auth)/dream-team/mi-equipo/page'
import PendientesPage from '@/app/(auth)/dream-team/pendientes/page'
import PendientesUnificadoPage from '@/app/(auth)/pendientes/page'
import PendientesDreamTeamPage from '@/app/(auth)/pendientes/dream-team/page'
import PendientesTalleresPage from '@/app/(auth)/pendientes/talleres/page'
import NinosCartelPage from '@/app/(auth)/ninos/cartel/page'
import NinosCheckinPage from '@/app/(auth)/ninos/checkin/page'
import NinosEnVivoPage from '@/app/(auth)/ninos/en-vivo/page'
import NinosEtiquetasPage from '@/app/(auth)/ninos/etiquetas/page'
import NinosEventosPage from '@/app/(auth)/ninos/eventos/page'
import NinosFamiliasPage from '@/app/(auth)/ninos/familias/page'
import NinosReportesPage from '@/app/(auth)/ninos/reportes/page'
import NinosSalonPage from '@/app/(auth)/ninos/salon/page'
import NinosSalonesPage from '@/app/(auth)/ninos/salones/page'
import NinosVoluntariosPage from '@/app/(auth)/ninos/voluntarios/page'
import EstudiantesPage from '@/app/(auth)/estudiantes/page'
import EstudiantesGruposPage from '@/app/(auth)/estudiantes/grupos/page'
import ListaGrupoPage from '@/app/(auth)/estudiantes/grupos/[grupoId]/page'
import EstudiantesPromocionPage from '@/app/(auth)/estudiantes/promocion/page'
import EstudiantesReportesPage from '@/app/(auth)/estudiantes/reportes/page'
import EstudiantesVivoPage from '@/app/(auth)/estudiantes/vivo/page'
import EstudiantesVoluntariosPage from '@/app/(auth)/estudiantes/voluntarios/page'
import DpsPage from '@/app/(auth)/dps/page'
import DpsAsistenciaPage from '@/app/(auth)/dps/asistencia/page'
import DpsConfiguracionPage from '@/app/(auth)/dps/configuracion/page'
import DpsMatrizPage from '@/app/(auth)/dps/matriz/page'
import DpsPlanPage from '@/app/(auth)/dps/plan/page'
import DpsProgramacionPage from '@/app/(auth)/dps/programacion/page'
import MisServiciosPage from '@/app/(auth)/mis-servicios/page'
import FechasBloqueadasPage from '@/app/(auth)/mis-servicios/fechas/page'
import MiServicioPage from '@/app/(auth)/mis-servicios/[planId]/page'
import SupportAdminPage from '@/app/(auth)/ayuda/admin/page'
import TicketsPage from '@/app/(auth)/ayuda/tickets/page'
import TicketDetailPage from '@/app/(auth)/ayuda/tickets/[id]/page'
import MisUnoAUnoPage from '@/app/(auth)/mis-uno-a-uno/page'
import TalleresReportesPage from '@/app/(auth)/talleres/reportes/page'

const UUID = '11111111-1111-4111-8111-111111111111'
const props = {
  params: Promise.resolve({ id: UUID, planId: UUID, grupoId: UUID }),
  searchParams: Promise.resolve({}),
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page takes its own props
type Pagina = (p: any) => unknown
const abrir = (pagina: Pagina) => async () => pagina(props)

const PAGINAS: readonly [string, () => Promise<unknown>][] = [
  ['/admin/personas/fusionar', abrir(FusionarPersonasPage)],
  ['/admin/uno-a-uno', abrir(ConfiguracionUnoAUnoPage)],
  ['/admin/dream-team/estructura', abrir(EstructuraPage)],
  ['/admin/dream-team/servidores', abrir(ServidoresPage)],
  ['/admin/talleres/edicion/[id]', abrir(EdicionBridgePage)],
  ['/dream-team', abrir(DreamTeamPage)],
  ['/dream-team/mi-equipo', abrir(MiEquipoPage)],
  // The old route only redirects to /pendientes/dream-team (odd/tasks/talleres-rol.md T5), under its rule.
  ['/dream-team/pendientes', abrir(PendientesPage)],
  // One Pendientes for Dream Team and Talleres (odd/tasks/talleres-rol.md S5): the union and the Dream Team section.
  ['/pendientes', abrir(PendientesUnificadoPage)],
  ['/pendientes/dream-team', abrir(PendientesDreamTeamPage)],
  ['/ninos/cartel', abrir(NinosCartelPage)],
  ['/ninos/checkin', abrir(NinosCheckinPage)],
  ['/ninos/en-vivo', abrir(NinosEnVivoPage)],
  ['/ninos/etiquetas', abrir(NinosEtiquetasPage)],
  ['/ninos/eventos', abrir(NinosEventosPage)],
  ['/ninos/familias', abrir(NinosFamiliasPage)],
  ['/ninos/reportes', abrir(NinosReportesPage)],
  ['/ninos/salon', abrir(NinosSalonPage)],
  ['/ninos/salones', abrir(NinosSalonesPage)],
  ['/ninos/voluntarios', abrir(NinosVoluntariosPage)],
  ['/estudiantes', abrir(EstudiantesPage)],
  ['/estudiantes/grupos', abrir(EstudiantesGruposPage)],
  ['/estudiantes/grupos/[grupoId]', abrir(ListaGrupoPage)],
  ['/estudiantes/promocion', abrir(EstudiantesPromocionPage)],
  ['/estudiantes/reportes', abrir(EstudiantesReportesPage)],
  ['/estudiantes/vivo', abrir(EstudiantesVivoPage)],
  ['/estudiantes/voluntarios', abrir(EstudiantesVoluntariosPage)],
  ['/dps', abrir(DpsPage)],
  ['/dps/asistencia', abrir(DpsAsistenciaPage)],
  ['/dps/configuracion', abrir(DpsConfiguracionPage)],
  ['/dps/matriz', abrir(DpsMatrizPage)],
  ['/dps/plan', abrir(DpsPlanPage)],
  ['/dps/programacion', abrir(DpsProgramacionPage)],
  // Open to any session (the person's own data, odd/tasks/mi-servicio-dream-team.md S4); the guard still asks for the session.
  ['/mis-servicios', abrir(MisServiciosPage)],
  ['/mis-servicios/fechas', abrir(FechasBloqueadasPage)],
  ['/mis-servicios/[planId]', abrir(MiServicioPage)],
  ['/ayuda/admin', abrir(SupportAdminPage)],
  ['/ayuda/tickets', abrir(TicketsPage)],
  ['/ayuda/tickets/[id]', abrir(TicketDetailPage)],
  // Open to any session (guardian-unico L5): the guard only asks for the session; the RPC and RLS decide.
  ['/mis-uno-a-uno', abrir(MisUnoAUnoPage)],
  ['/talleres/reportes', abrir(TalleresReportesPage)],
  // Talleres' Pendientes moved here (talleres-rol T5, L9); /talleres/pendientes only redirects.
  ['/pendientes/talleres', abrir(PendientesTalleresPage)],
]

/** The pages behind the Dream Team flag: off, they stay a 404 for everyone. */
const CON_BANDERA = new Set([
  '/admin/dream-team/estructura',
  '/admin/dream-team/servidores',
  '/dream-team',
  '/dream-team/mi-equipo',
  '/pendientes/dream-team',
  '/dps/asistencia',
  '/dps/configuracion',
  '/dps/matriz',
  '/dps/plan',
  '/dps/programacion',
  '/mis-servicios',
  '/mis-servicios/fechas',
  '/mis-servicios/[planId]',
])

const lecturas = () => [
  from,
  rpc,
  getUser,
  requireDreamTeamSession,
  resolveEdicionBridge,
  ...Object.values(soporte),
  ...Object.values(avisosDps),
]

beforeEach(() => {
  jest.clearAllMocks()
  isDreamTeamEnabled.mockReturnValue(true)
  exigirAcceso.mockImplementation(async () => {
    throw new Error('NEXT_REDIRECT:/dashboard?sin-acceso=1')
  })
})

describe.each(PAGINAS)('%s', (ruta, pagina) => {
  it('asks exigirAcceso for its route and reads nothing when denied', async () => {
    await expect(pagina()).rejects.toThrow('NEXT_REDIRECT:/dashboard?sin-acceso=1')

    expect(exigirAcceso).toHaveBeenCalledWith(ruta)
    expect(notFound).not.toHaveBeenCalled()
    for (const lectura of lecturas()) expect(lectura).not.toHaveBeenCalled()
  })

  if (CON_BANDERA.has(ruta)) {
    it('is still a 404 with Dream Team off, before the guard', async () => {
      isDreamTeamEnabled.mockReturnValue(false)

      await expect(pagina()).rejects.toThrow('NEXT_NOT_FOUND')

      expect(exigirAcceso).not.toHaveBeenCalled()
    })
  }
})
