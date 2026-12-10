/**
 * The director de etapa's home (odd/tasks/director-etapa.md T2, S1, S5):
 * decidirSecciones gives «Salud de sus grupos» right after «Para responder»,
 * then their etapa in «A tu cargo», the leaders' notes, «1 a 1 atrasados» and
 * «Nuevos de la semana» (no visitors: Grupos de Vida are closed, L4); nothing of it to whoever has no salud
 * facts (they are loaded only for who directs an etapa).
 */
import { decidirSecciones, type SeccionInicio } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'
import type { SaludEtapa } from '@/lib/platform/grupos-vida/etapa-salud'

const hechos = (h: Partial<HechosInicio> = {}): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', hizoProximoPaso: true, ...h })
const ids = (h: HechosInicio) => decidirSecciones(h).map((s) => s.id)
const seccion = <I extends SeccionInicio['id']>(h: HechosInicio, id: I) =>
  decidirSecciones(h).find((s): s is Extract<SeccionInicio, { id: I }> => s.id === id)

const SALUD: SaludEtapa = {
  grupos: [
    { grupoId: 'g-1', nombre: 'Mujeres +36 · Centro', porcentaje: 80, bajaAsistencia: false, semanasSinReporte: 0 },
    { grupoId: 'g-2', nombre: 'Mujeres +36 · El Ujano', porcentaje: 42, bajaAsistencia: true, semanasSinReporte: 0 },
    { grupoId: 'g-3', nombre: 'Mujeres +36 · Santa Rosa', porcentaje: null, bajaAsistencia: false, semanasSinReporte: 2 },
  ],
  totales: { grupos: 3, conBajaAsistencia: 1, sinReporte: 1, nuevosSemana: 2 },
}

const DIRECTORA = hechos({
  etapasDirigidas: ['sl-1'],
  saludEtapa: SALUD,
  unoAUnoAtrasados: 3,
  pendientes: { ...HECHOS_VACIOS.pendientes, lideresSinReporte: 1 },
})

describe('decidirSecciones · director de etapa (S1)', () => {
  it('ordena Para responder, Salud, etapa a cargo, notas, 1 a 1 atrasados y nuevos de la semana (D7, S1)', () => {
    const lista = ids(DIRECTORA)
    const de = lista.filter((id) =>
      ['para-responder', 'salud-grupos', 'a-cargo', 'notas-lideres', 'uno-a-uno-atrasados', 'nuevos-semana'].includes(id),
    )
    expect(de).toEqual(['para-responder', 'salud-grupos', 'a-cargo', 'notas-lideres', 'uno-a-uno-atrasados', 'nuevos-semana'])
    // Salud right after Para responder; the two new blocks right after the notes; the common ones after them.
    expect(lista.indexOf('salud-grupos')).toBe(lista.indexOf('para-responder') + 1)
    expect(lista.indexOf('uno-a-uno-atrasados')).toBe(lista.indexOf('notas-lideres') + 1)
    expect(lista.indexOf('nuevos-semana')).toBe(lista.indexOf('notas-lideres') + 2)
    expect(lista.indexOf('cumpleanos')).toBeGreaterThan(lista.indexOf('nuevos-semana'))
  })

  it('cada bloque lleva sus conteos', () => {
    expect(seccion(DIRECTORA, 'salud-grupos')).toEqual({ id: 'salud-grupos', salud: SALUD })
    expect(seccion(DIRECTORA, 'uno-a-uno-atrasados')).toEqual({ id: 'uno-a-uno-atrasados', cantidad: 3 })
    expect(seccion(DIRECTORA, 'nuevos-semana')).toEqual({ id: 'nuevos-semana', cantidad: 2 })
  })

  it('sin Para responder, Salud va antes de la etapa', () => {
    const lista = ids({ ...DIRECTORA, pendientes: HECHOS_VACIOS.pendientes })
    expect(lista).not.toContain('para-responder')
    expect(lista.indexOf('salud-grupos')).toBeLessThan(lista.indexOf('a-cargo'))
  })

  it('sin grupos asignados no muestra Salud ni nuevos de la semana', () => {
    const vacia: SaludEtapa = { grupos: [], totales: { grupos: 0, conBajaAsistencia: 0, sinReporte: 0, nuevosSemana: 0 } }
    const lista = ids({ ...DIRECTORA, saludEtapa: vacia })
    expect(lista).not.toContain('salud-grupos')
    expect(lista).not.toContain('nuevos-semana')
  })

  it('sin atrasados ni nuevos no muestra esos bloques; Salud sigue', () => {
    const lista = ids({ ...DIRECTORA, unoAUnoAtrasados: 0, saludEtapa: { ...SALUD, totales: { ...SALUD.totales, nuevosSemana: 0 } } })
    expect(lista).not.toContain('uno-a-uno-atrasados')
    expect(lista).not.toContain('nuevos-semana')
    expect(lista).toContain('salud-grupos')
  })


  it('si la salud no se pudo leer, la etapa y las notas siguen y no hay bloques de salud', () => {
    const lista = ids({ ...DIRECTORA, saludEtapa: null, unoAUnoAtrasados: 0 })
    expect(lista).toEqual(expect.arrayContaining(['a-cargo', 'notas-lideres']))
    expect(lista).not.toContain('salud-grupos')
    expect(lista).not.toContain('nuevos-semana')
    expect(lista).not.toContain('uno-a-uno-atrasados')
  })
})

describe('decidirSecciones · sin etapa', () => {
  it('nadie más recibe los bloques del director de etapa', () => {
    const lista = ids(hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres', rol: 'Líder' }] }))
    expect(lista).not.toContain('salud-grupos')
    expect(lista).not.toContain('uno-a-uno-atrasados')
    expect(lista).not.toContain('nuevos-semana')
  })
})
