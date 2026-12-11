/**
 * The copiloto's pantalla grande in the registry (odd/tasks/copiloto.md T4,
 * S1, S3): /dashboard/copiloto/pantalla is for admin and pastor only; the
 * home (/dashboard) stays open to any session. The page calls exigirAcceso
 * with its route (checked for every guarded page by guardian-sondas).
 */
import { permiteRegla, reglaDeRuta, type CredencialesAcceso } from '@/lib/navegacion/registro'

const sinHechos: CredencialesAcceso = {
  roles: [],
  supportCapabilities: [],
  platformSession: null,
  ninos: { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false },
  estudiantes: { grupos: 0, lidera: false, vivo: false, gestiona: false },
  unoAUno: { lidera: false, supervisa: false, participa: false },
  dps: { ver: false, planificar: false },
  dreamTeam: { habilitado: true, puedeRegistrar: false, tieneServicio: false },
  gruposVida: { pertenece: false },
  misHijos: false,
}
const permite = (ruta: string, roles: string[]) => {
  const regla = reglaDeRuta(ruta)
  return regla !== null && permiteRegla(regla, { ...sinHechos, roles })
}

describe('/dashboard/copiloto/pantalla', () => {
  it('tiene su propia regla, no la de Inicio', () => {
    expect(reglaDeRuta('/dashboard/copiloto/pantalla')).toMatchObject({ id: 'copiloto-pantalla', roles: ['admin', 'pastor'] })
  })

  it.each(['admin', 'pastor'])('abre para %s', (rol) => {
    expect(permite('/dashboard/copiloto/pantalla', [rol])).toBe(true)
  })

  it.each([[['director-general']], [['director-etapa']], [['lider']], [['miembro']], [[]]])('se cierra para %p', (roles) => {
    expect(permite('/dashboard/copiloto/pantalla', roles)).toBe(false)
  })

  it('Inicio sigue abierto a cualquier sesión', () => {
    expect(reglaDeRuta('/dashboard')).toMatchObject({ id: 'abierta' })
    expect(permite('/dashboard', ['miembro'])).toBe(true)
  })
})
