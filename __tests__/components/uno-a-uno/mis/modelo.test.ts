/**
 * T13d-2 (odd/tasks/uno-a-uno.md, S13.7, S13.8, S13.18, S13.23) — what «Mis 1 a 1»
 * derives from the page rows: each indicator's value from fixture data, the
 * order of «Más tiempo sin 1 a 1 contigo», the leaders of the user with their
 * acuerdos, the responsable choices, the couple options and the URL state.
 */

import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import type { PersonaUnoAUno, UnoAUno } from '@/lib/uno-a-uno/vista'
import {
  fechaCorta,
  hora12,
  lideresDelUsuario,
  lineaFechaLimite,
  lineaTiempoConLider,
  masTiempoSinUnoAUno,
  metricasLider,
  opcionDePersona,
  opcionesPersonas,
  opcionesResponsable,
  personasPrimeraLinea,
  resumenLider,
  resumenMiembro,
  semanaDe,
} from '@/components/uno-a-uno/mis/modelo'
import { escribirEstadoUrl, leerEstadoUrl } from '@/components/uno-a-uno/mis/url'

const YO: PersonaUnoAUno = { id: 'yo', nombre: 'María Laura', apellido: 'Navas' }
const ROSA: PersonaUnoAUno = { id: 'd-1', nombre: 'Rosaura', apellido: 'Afonso' }
const ENGELS: PersonaUnoAUno = { id: 'd-2', nombre: 'Engels', apellido: 'Galindez' }
const MIGUEL: PersonaUnoAUno = { id: 'd-3', nombre: 'Miguel', apellido: 'Robles' }
const ISAAC: PersonaUnoAUno = { id: 'l-9', nombre: 'Isaac', apellido: 'Paez' }

// Tuesday 1 Dec 2026, noon in Caracas.
const AHORA = new Date('2026-12-01T16:00:00Z')

function uno(over: Partial<UnoAUno>): UnoAUno {
  return {
    id: 'u',
    estado: 'realizado',
    fechaHora: '2026-11-30T20:00:00Z',
    lugar: null,
    miLado: 'lider',
    lideres: [YO],
    dirigidos: [ROSA],
    resumen: null,
    notaPrivada: null,
    motivoCancelacion: null,
    celebracion: null,
    ...over,
  }
}

function acuerdo(over: Partial<Acuerdo>): Acuerdo {
  return {
    id: 'a',
    unoAUnoId: 'u',
    fechaHora: '2026-11-20T20:00:00Z',
    miLado: 'lider',
    lideres: [YO],
    dirigidos: [ROSA],
    orden: 1,
    texto: 'Tener un nuevo líder de sonido',
    responsables: [],
    fechaLimite: null,
    estado: 'pendiente',
    vencido: false,
    editadoEn: null,
    editadoPor: null,
    cumplidoEn: null,
    descartadoEn: null,
    motivoDescarte: null,
    ...over,
  }
}

const LISTA: UnoAUno[] = [
  // Realizado yesterday with Rosaura: «Hace 1 día».
  uno({ id: 'r1', fechaHora: '2026-11-30T20:00:00Z', dirigidos: [ROSA] }),
  uno({ id: 'r2', fechaHora: '2026-10-19T20:00:00Z', dirigidos: [ENGELS] }),
  // Scheduled Thursday 3 Dec with Engels (this week) and Wednesday 16 Dec with Rosaura.
  uno({ id: 'g1', estado: 'agendado', fechaHora: '2026-12-03T22:30:00Z', dirigidos: [ENGELS] }),
  uno({ id: 'g2', estado: 'agendado', fechaHora: '2026-12-16T23:30:00Z', dirigidos: [ROSA] }),
  // Where the user is led: not counted as the user's own 1:1 as a leader.
  uno({ id: 'x1', estado: 'agendado', fechaHora: '2026-12-02T00:00:00Z', miLado: 'dirigido', lideres: [ISAAC], dirigidos: [YO] }),
]

const ACUERDOS: Acuerdo[] = [
  acuerdo({ id: 'a1', dirigidos: [ROSA], vencido: true, fechaLimite: '2026-11-25' }),
  acuerdo({ id: 'a2', dirigidos: [ROSA] }),
  acuerdo({ id: 'a3', dirigidos: [ENGELS], vencido: true, fechaLimite: '2026-11-22' }),
  acuerdo({ id: 'a4', dirigidos: [ENGELS], estado: 'cumplido' }),
  acuerdo({ id: 'a5', dirigidos: [ENGELS], estado: 'descartado' }),
  // The user's own acuerdo with Isaac (read-only): never in the leader indicators.
  acuerdo({ id: 'a6', miLado: 'dirigido', lideres: [ISAAC], dirigidos: [YO], vencido: true }),
]

describe('metricasLider (S13.7, S13.23)', () => {
  const [ultimo, vencidos, semana, pendientes] = metricasLider(LISTA, ACUERDOS, 30, null, AHORA)

  it('«Tu último 1 a 1» is the leader own status with the expected days', () => {
    expect(ultimo).toMatchObject({ id: 'ultimo', valor: 'Hace 1 día', pista: 'Se espera al menos uno cada 30 días', tono: 'success' })
  })

  it('counts the vencidos the user marks and names their people', () => {
    expect(vencidos).toMatchObject({ valor: 2, pista: 'De Rosaura y Engels', tono: 'danger' })
  })

  it('counts the 1:1s the user leads this week (Monday to Sunday) and names the first', () => {
    expect(semana).toMatchObject({ valor: 1, pista: 'Engels, jue 3 dic' })
  })

  it('counts every pending acuerdo the user marks, descartados and cumplidos aside', () => {
    expect(pendientes).toMatchObject({ valor: 3, pista: 'Entre 2 personas' })
  })

  it('marks the filtered one as pressed', () => {
    expect(metricasLider(LISTA, ACUERDOS, 30, 'vencidos', AHORA).map((m) => m.activa)).toEqual([false, true, false, false])
  })

  it('reads «Aún ninguno» in grey before the first 1:1, and zeros elsewhere (14a)', () => {
    const vacias = metricasLider([], [], 45, null, AHORA)
    expect(vacias.map((m) => m.valor)).toEqual(['Aún ninguno', 0, 0, 0])
    expect(vacias[0]).toMatchObject({ tono: 'muted', pista: 'Se espera al menos uno cada 45 días' })
    expect(vacias.slice(1).map((m) => m.pista)).toEqual(['Ninguno', 'Nada agendado', 'Ninguno'])
  })

  it('warns when the last one is older than the expected days', () => {
    const [propio] = metricasLider([uno({ fechaHora: '2026-10-01T20:00:00Z' })], [], 30, null, AHORA)
    expect(propio).toMatchObject({ valor: 'Hace 61 días', tono: 'warning' })
  })
})

describe('masTiempoSinUnoAUno (S13.23: informative, longest first)', () => {
  const linea = personasPrimeraLinea([
    { usuario_id: 'd-1', nombre: 'Rosaura', apellido: 'Afonso', conyuge_id: null, contextos: ['DPS'] },
    { usuario_id: 'd-2', nombre: 'Engels', apellido: 'Galindez', conyuge_id: null, contextos: ['Estudiantes'] },
    { usuario_id: 'd-3', nombre: 'Miguel', apellido: 'Robles', conyuge_id: null, contextos: ['Global Music'] },
  ])

  it('orders «nunca» first, then the longest time, with the next scheduled one', () => {
    const filas = masTiempoSinUnoAUno(linea, LISTA, AHORA)
    expect(filas.map((f) => [f.persona.id, f.dias, f.proximo?.id ?? null])).toEqual([
      ['d-3', null, null],
      ['d-2', 43, 'g1'],
      ['d-1', 1, 'g2'],
    ])
  })
})

describe('lideresDelUsuario (S13.5)', () => {
  it('groups the user own acuerdos per leader with the days since the last 1:1', () => {
    const lista = [
      uno({ id: 'm1', miLado: 'dirigido', lideres: [ISAAC], dirigidos: [YO], fechaHora: '2026-11-18T20:00:00Z' }),
      uno({ id: 'm2', estado: 'agendado', miLado: 'dirigido', lideres: [MIGUEL], dirigidos: [YO] }),
    ]
    const lideres = lideresDelUsuario(lista, ACUERDOS, AHORA)
    expect(lideres.map((l) => [l.clave, l.dias, l.acuerdos.map((a) => a.id)])).toEqual([
      ['l-9', 13, ['a6']],
      ['d-3', null, []],
    ])
    expect(lineaTiempoConLider(lideres[0])).toBe('Llevas 13 días sin 1 a 1 con Isaac')
    expect(lineaTiempoConLider(lideres[1])).toBe('Aún no has tenido 1 a 1 con Miguel')
  })
})

describe('summary lines', () => {
  it('summarises the leader first line', () => {
    const linea = personasPrimeraLinea([
      { usuario_id: 'd-1', nombre: 'Rosaura', apellido: null, conyuge_id: null, contextos: [] },
      { usuario_id: 'd-2', nombre: 'Engels', apellido: null, conyuge_id: null, contextos: [] },
    ])
    expect(resumenLider(linea, LISTA, ACUERDOS, AHORA)).toEqual({
      personas: 2,
      agendadosMes: 2,
      pendientes: 3,
      vencidos: 2,
      sinUnoAUno: false,
    })
  })

  it('summarises the member: leaders, next 1:1 and pending acuerdos', () => {
    expect(resumenMiembro(LISTA, ACUERDOS)).toEqual({ lideres: 1, proximo: '2026-12-01', pendientes: 1 })
  })
})

describe('responsables and couples (S13.1, S13.18)', () => {
  it('offers each person, «Tú» for the user, all of them and none', () => {
    expect(opcionesResponsable([YO, ROSA], 'yo')).toEqual([
      { valor: 'yo', etiqueta: 'Tú' },
      { valor: 'd-1', etiqueta: 'Rosaura Afonso' },
      { valor: 'd-1,yo', etiqueta: 'Las dos personas' },
      { valor: '', etiqueta: 'Sin responsable' },
    ])
  })

  it('shows a couple the user leads once and finds it from either spouse', () => {
    const linea = personasPrimeraLinea([
      { usuario_id: 'c-1', nombre: 'Carlos', apellido: 'Torcate', conyuge_id: 'c-2', contextos: ['GDV'] },
      { usuario_id: 'c-2', nombre: 'Carolina', apellido: 'de Torcate', conyuge_id: 'c-1', contextos: ['GDV'] },
      { usuario_id: 'd-1', nombre: 'Rosaura', apellido: 'Afonso', conyuge_id: 'fuera', contextos: [] },
    ])
    const opciones = opcionesPersonas(linea)
    expect(opciones.map((o) => [o.valor, o.personas.map((p) => p.id)])).toEqual([
      ['c-1', ['c-1', 'c-2']],
      ['d-1', ['d-1']],
    ])
    expect(opcionDePersona(opciones, 'c-2')?.valor).toBe('c-1')
  })
})

describe('dates', () => {
  it('formats in Spanish and Caracas time', () => {
    expect(fechaCorta('2026-12-03')).toBe('jue 3 dic')
    expect(hora12('18:30')).toBe('6:30 p. m.')
    expect(hora12('00:05')).toBe('12:05 a. m.')
    expect(semanaDe('2026-12-01')).toEqual({ inicio: '2026-11-30', fin: '2026-12-06' })
  })

  it('says when an acuerdo is due (S13.19: vencido only with a past date)', () => {
    expect(lineaFechaLimite({ fechaLimite: '2026-11-25', vencido: true, estado: 'pendiente' }, '2026-12-01')).toBe('Venció el 25 nov')
    expect(lineaFechaLimite({ fechaLimite: '2026-12-03', vencido: false, estado: 'pendiente' }, '2026-12-01')).toBe('Vence el jue 3 dic')
    expect(lineaFechaLimite({ fechaLimite: '2027-02-28', vencido: false, estado: 'pendiente' }, '2026-12-01')).toBe('Para el 28 feb')
    expect(lineaFechaLimite({ fechaLimite: null, vencido: false, estado: 'pendiente' }, '2026-12-01')).toBe('Sin fecha')
  })
})

describe('URL state', () => {
  it('reads only well-formed values', () => {
    expect(leerEstadoUrl({ filtro: 'vencidos', dia: '2026-12-03', mes: '2026-12', persona: 'd-1' })).toEqual({
      filtro: 'vencidos',
      dia: '2026-12-03',
      mes: '2026-12',
      persona: 'd-1',
    })
    expect(leerEstadoUrl({ filtro: 'otro', dia: '2026-02-30', mes: '2026-13', persona: '<x>' })).toEqual({
      filtro: null,
      dia: null,
      mes: null,
      persona: null,
    })
  })

  it('writes its keys and keeps ?vista=', () => {
    expect(escribirEstadoUrl({ filtro: 'semana', dia: null, mes: null, persona: null }, '?vista=mis&dia=2026-12-03')).toBe(
      'vista=mis&filtro=semana',
    )
  })
})
