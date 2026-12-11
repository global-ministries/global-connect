/**
 * Every page of app/(auth) has an access rule (odd/tasks/guardian-unico.md,
 * S9): a rule in the registry or a place in the list open to any session.
 * And there is no /login (S4): signed-out visitors go to /.
 */
import { readdirSync, readFileSync } from 'fs'
import { join, sep } from 'path'

import { reglaDeRuta } from '@/lib/navegacion/registro'

const RAIZ = join(process.cwd(), 'app', '(auth)')

function archivos(nombre: (archivo: string) => boolean): string[] {
  return (readdirSync(RAIZ, { recursive: true }) as string[]).filter(nombre).sort()
}

/** app/(auth)/grupos-vida/[id]/edit/page.tsx → /grupos-vida/[id]/edit (route groups dropped). */
function rutaDePagina(archivo: string): string {
  const segmentos = archivo.split(sep).slice(0, -1).filter((s) => !(s.startsWith('(') && s.endsWith(')')))
  return '/' + segmentos.join('/')
}

const paginas = archivos((a) => a === 'page.tsx' || a.endsWith(`${sep}page.tsx`))

describe('access rule coverage of app/(auth) (S9)', () => {
  it('finds the pages', () => {
    expect(paginas.length).toBeGreaterThan(100)
    expect(paginas.map(rutaDePagina)).toEqual(
      expect.arrayContaining(['/dashboard', '/grupos-vida/[id]/edit', '/configuracion/soporte', '/mis-servicios', '/mis-servicios/[planId]', '/mis-servicios/fechas']),
    )
  })

  it('every page has a registry rule or is open to any session', () => {
    const sinRegla = paginas.map(rutaDePagina).filter((ruta) => reglaDeRuta(ruta) === null)
    expect(sinRegla).toEqual([])
  })

  it('the parents\' requests inbox has the Estudiantes management rule, not Mi grupo\'s (mis-hijos-unificado T2b)', () => {
    expect(paginas.map(rutaDePagina)).toContain('/estudiantes/solicitudes-padres')
    expect(reglaDeRuta('/estudiantes/solicitudes-padres')).toMatchObject({ id: 'estudiantes-grupos', acceso: ['estudiantes.grupos'] })
  })

  it('Dream Team › Asistencia and its configuración have the attendance rule, not Mi equipo\'s (dream-team-asistencia T4)', () => {
    expect(paginas.map(rutaDePagina)).toEqual(expect.arrayContaining(['/dream-team/asistencia', '/dream-team/asistencia/configuracion']))
    expect(reglaDeRuta('/dream-team/asistencia')).toMatchObject({ id: 'dt-asistencia', acceso: ['dreamTeam.asistencia'] })
    expect(reglaDeRuta('/dream-team/asistencia/configuracion')).toMatchObject({ id: 'dt-asistencia', acceso: ['dreamTeam.asistencia'] })
  })

  it('the recién llegados screens have their own rules (recien-llegados T4)', () => {
    expect(paginas.map(rutaDePagina)).toEqual(expect.arrayContaining(['/grupos-vida/interesados', '/dream-team/interesados']))
    expect(reglaDeRuta('/grupos-vida/interesados')).toMatchObject({ id: 'gv-interesados' })
    expect(reglaDeRuta('/dream-team/interesados')).toMatchObject({ id: 'dt-interesados', acceso: ['dreamTeam.interesServir'] })
  })
})

describe('no /login under app/(auth) (S4)', () => {
  it('no page or component redirects or links to /login', () => {
    const conLogin = archivos((a) => /\.(tsx?|jsx?)$/.test(a)).filter((a) =>
      /redirect\(\s*['"`]\/login['"`]|href=\{?\s*['"`]\/login['"`]/.test(readFileSync(join(RAIZ, a), 'utf8')),
    )
    expect(conLogin).toEqual([])
  })
})
