/**
 * The director de etapa's home (odd/tasks/director-etapa.md T2, S1, S5): «Salud
 * de sus grupos» with the counts of gdv_etapa_salud and only the flagged
 * groups, each to its salud page; «1 a 1 atrasados» to the supervision of Mis
 * 1 a 1; no «Nuevos de la semana» nor visitors (Grupos de Vida are closed from the start, L4, L7). Counts and group names
 * only, never a person's name. The etapa block keeps its card and actions but
 * leaves the health numbers and the groups list to «Salud» (one place).
 * The sections come from decidirSecciones, as on the page. Every person is fictitious.
 */
import { render, screen, within } from '@testing-library/react'

import { PantallaInicio } from '@/components/inicio/pantalla-inicio'
import type { DatosCargo, DatosEtapa } from '@/lib/inicio/cargar-a-cargo'
import { decidirSecciones } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'
import { parseSaludEtapa, type SaludEtapa } from '@/lib/platform/grupos-vida/etapa-salud'

const hechos = (h: Partial<HechosInicio>): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', hizoProximoPaso: true, ...h })

const LIDER = 'Yelitza Rodríguez'

const ETAPA: DatosEtapa = {
  tipo: 'etapa',
  directorEtapaId: 'sl-1',
  nombre: 'Mujeres +36',
  grupos: [
    { grupoId: 'g-ok', nombre: 'Mujeres +36 · Centro', lideres: ['Ana Pérez'], asistencia: 80, reporto: true },
    { grupoId: 'g-ri', nombre: 'Mujeres +36 · El Ujano', lideres: [LIDER], asistencia: 42, reporto: true },
  ],
  personas: 212,
  asistencia: 61,
  enRiesgo: 1,
  sinReporte: 0,
}

const SALUD: SaludEtapa = {
  grupos: [
    { grupoId: 'g-ok', nombre: 'Mujeres +36 · Centro', porcentaje: 80, bajaAsistencia: false, semanasSinReporte: 0 },
    { grupoId: 'g-sr', nombre: 'Mujeres +36 · Santa Rosa', porcentaje: null, bajaAsistencia: false, semanasSinReporte: 2 },
    { grupoId: 'g-ri', nombre: 'Mujeres +36 · El Ujano', porcentaje: 42, bajaAsistencia: true, semanasSinReporte: 0 },
    { grupoId: 'g-s1', nombre: 'Mujeres +36 · Patarata', porcentaje: null, bajaAsistencia: false, semanasSinReporte: 1 },
  ],
  totales: { grupos: 4, conBajaAsistencia: 1, sinReporte: 2 },
}

const DIRECTORA = hechos({ etapasDirigidas: ['sl-1'], saludEtapa: SALUD, unoAUnoAtrasados: 3 })

function pintar(h: HechosInicio, aCargo: (DatosCargo | null)[] = [ETAPA]) {
  return render(<PantallaInicio nombre="Daniela Rojas" hoy="2026-12-09" secciones={decidirSecciones(h)} aCargo={aCargo} />)
}

const region = (nombre: string) => screen.getByRole('region', { name: nombre })
const metrica = (grupo: HTMLElement, etiqueta: string) => within(grupo).getByText(etiqueta).closest('[data-metrica]') as HTMLElement

describe('Salud de sus grupos', () => {
  it('muestra los conteos de la RPC y enlaza a Salud de los Grupos', () => {
    pintar(DIRECTORA)

    const salud = region('Salud de sus grupos')
    expect(within(salud).getByRole('link', { name: 'Ver salud' })).toHaveAttribute('href', '/grupos-vida/dashboard-riesgo')
    const metricas = within(salud).getByRole('group', { name: 'Métricas de la salud de sus grupos' })
    expect(metrica(metricas, 'Grupos')).toHaveTextContent('4')
    expect(metrica(metricas, 'Baja asistencia')).toHaveTextContent('1')
    expect(metrica(metricas, 'Sin reporte')).toHaveTextContent('2')
  })

  it('lista solo los grupos marcados, baja asistencia primero, cada uno a su página de salud', () => {
    pintar(DIRECTORA)

    const filas = within(within(region('Salud de sus grupos')).getByRole('list', { name: 'Grupos que necesitan atención' })).getAllByRole('listitem')
    expect(filas).toHaveLength(3)
    expect(filas[0]).toHaveTextContent('Mujeres +36 · El Ujano')
    expect(filas[0]).toHaveTextContent('Baja asistencia')
    expect(filas[0]).toHaveTextContent('42%')
    expect(within(filas[0]).getByRole('link')).toHaveAttribute('href', '/grupos-vida/g-ri/salud')
    expect(filas[1]).toHaveTextContent('Mujeres +36 · Santa Rosa')
    expect(filas[1]).toHaveTextContent('2 semanas sin reporte')
    expect(within(filas[1]).getByRole('link')).toHaveAttribute('href', '/grupos-vida/g-sr/salud')
    expect(filas[2]).toHaveTextContent('Mujeres +36 · Patarata')
    expect(filas[2]).toHaveTextContent('Sin reporte')
    expect(within(filas[2]).getByRole('link')).toHaveAttribute('href', '/grupos-vida/g-s1/salud')
    expect(screen.queryByText('Mujeres +36 · Centro', { selector: 'li *' })).toBeNull()
  })

  it('un grupo de baja asistencia sin porcentaje va después de los que lo tienen', () => {
    const grupos = [
      { grupoId: 'g-nu', nombre: 'Mujeres +36 · Sin dato', porcentaje: null, bajaAsistencia: true, semanasSinReporte: 0 },
      { grupoId: 'g-50', nombre: 'Mujeres +36 · Cincuenta', porcentaje: 50, bajaAsistencia: true, semanasSinReporte: 0 },
      { grupoId: 'g-20', nombre: 'Mujeres +36 · Veinte', porcentaje: 20, bajaAsistencia: true, semanasSinReporte: 0 },
    ]
    pintar(hechos({ etapasDirigidas: ['sl-1'], saludEtapa: { grupos, totales: { grupos: 3, conBajaAsistencia: 3, sinReporte: 0 } } }))

    const filas = within(within(region('Salud de sus grupos')).getByRole('list', { name: 'Grupos que necesitan atención' })).getAllByRole('listitem')
    expect(filas.map((fila) => within(fila).getByRole('link').getAttribute('href'))).toEqual([
      '/grupos-vida/g-20/salud',
      '/grupos-vida/g-50/salud',
      '/grupos-vida/g-nu/salud',
    ])
  })

  it('sin grupos marcados muestra los conteos sin lista', () => {
    pintar(hechos({ etapasDirigidas: ['sl-1'], saludEtapa: { grupos: [SALUD.grupos[0]], totales: { grupos: 1, conBajaAsistencia: 0, sinReporte: 0 } } }))

    const salud = region('Salud de sus grupos')
    expect(metrica(within(salud).getByRole('group'), 'Baja asistencia')).toHaveTextContent('0')
    expect(within(salud).queryByRole('list')).toBeNull()
  })

  it('la etapa deja la salud a «Salud de sus grupos»: sin En riesgo, Sin reporte ni lista de grupos (un solo lugar)', () => {
    pintar(DIRECTORA)

    const etapa = region('Mi etapa · Mujeres +36')
    expect(within(etapa).getByRole('link', { name: 'Abrir tablero de la etapa' })).toHaveAttribute('href', '/grupos-vida/dashboard-riesgo')
    const metricas = within(etapa).getByRole('group', { name: 'Métricas de Mujeres +36' })
    expect(metrica(metricas, 'Asistencia')).toHaveTextContent('61%')
    expect(within(metricas).queryByText('En riesgo')).toBeNull()
    expect(within(metricas).queryByText('Sin reporte')).toBeNull()
    expect(within(etapa).queryByRole('list', { name: 'Grupos que necesitan atención' })).toBeNull()
    // Counts and group names only: no leader's name reaches the DE's home.
    expect(screen.queryByText(new RegExp(LIDER))).toBeNull()
  })

  it('sin salud (no se pudo leer) la etapa conserva sus métricas y su lista', () => {
    pintar(hechos({ etapasDirigidas: ['sl-1'], saludEtapa: null }))

    expect(screen.queryByRole('region', { name: 'Salud de sus grupos' })).toBeNull()
    const etapa = region('Mi etapa · Mujeres +36')
    expect(metrica(within(etapa).getByRole('group', { name: 'Métricas de Mujeres +36' }), 'En riesgo')).toHaveTextContent('1')
    expect(within(etapa).getByRole('list', { name: 'Grupos que necesitan atención' })).toBeInTheDocument()
  })
})

describe('1 a 1 atrasados', () => {
  it('cuenta los líderes atrasados y enlaza a la supervisión de Mis 1 a 1, sin nombres', () => {
    pintar(DIRECTORA)

    const bloque = region('1 a 1 atrasados')
    const enlace = within(bloque).getByRole('link', { name: /3 líderes con el 1 a 1 atrasado/ })
    expect(enlace).toHaveAttribute('href', '/mis-uno-a-uno?vista=supervision')
  })

  it('en singular con un líder', () => {
    pintar({ ...DIRECTORA, unoAUnoAtrasados: 1 })
    expect(within(region('1 a 1 atrasados')).getByRole('link', { name: /1 líder con el 1 a 1 atrasado/ })).toBeInTheDocument()
  })
})

describe('Sin nuevos de la semana (L7: grupos cerrados desde el inicio)', () => {
  it('no muestra «Nuevos de la semana» ni visitantes aunque la respuesta traiga nuevos_semana', () => {
    const salud = parseSaludEtapa({ grupos: [], totales: { grupos: 4, con_baja_asistencia: 1, sin_reporte: 2, nuevos_semana: 3 } })
    pintar({ ...DIRECTORA, saludEtapa: salud })

    expect(region('Salud de sus grupos')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nuevos de la semana' })).toBeNull()
    expect(screen.queryByText(/nuevos de la semana/i)).toBeNull()
    expect(screen.queryByText(/visitante/i)).toBeNull()
  })
})
