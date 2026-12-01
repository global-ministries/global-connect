/**
 * @jest-environment jsdom
 *
 * T13d-2 (odd/tasks/uno-a-uno.md, S13.3, S13.5, S13.7, S13.23;
 * design/uno-a-uno-acuerdos/06, 14b) — «Mis 1 a 1» for someone who only takes
 * part: no indicators, próximos and historial, their acuerdos per leader
 * read-only with how long since the last 1:1, never a resumen, a celebración,
 * a private note or a motivo, and the first-use empty state.
 */

import { render, screen, within } from '@testing-library/react'

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  marcarAcuerdo: jest.fn(),
  editarAcuerdo: jest.fn(),
}))

import { sumarDias } from '@/components/uno-a-uno/mis/modelo'
import { PantallaMiembro } from '@/components/uno-a-uno/mis/pantalla-miembro'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { fechaHoraCaracasAIso, hoyEnCaracas } from '@/lib/uno-a-uno/fecha'
import type { PersonaUnoAUno, UnoAUno } from '@/lib/uno-a-uno/vista'

const HOY = hoyEnCaracas()
const enDias = (dias: number): string => fechaHoraCaracasAIso(sumarDias(HOY, dias), '19:30') as string

const YO: PersonaUnoAUno = { id: 'yo', nombre: 'Luis', apellido: 'Rodríguez' }
const DANIEL: PersonaUnoAUno = { id: 'l-1', nombre: 'Daniel', apellido: 'Herrera' }
const MARIA: PersonaUnoAUno = { id: 'l-2', nombre: 'María Laura', apellido: 'Navas' }
const CARLOS: PersonaUnoAUno = { id: 'l-3', nombre: 'Carlos', apellido: 'Pérez' }

function uno(over: Partial<UnoAUno>): UnoAUno {
  return {
    id: 'u',
    estado: 'realizado',
    fechaHora: enDias(-11),
    lugar: null,
    miLado: 'dirigido',
    lideres: [DANIEL],
    dirigidos: [YO],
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
    unoAUnoId: 'r1',
    fechaHora: enDias(-11),
    miLado: 'dirigido',
    lideres: [DANIEL],
    dirigidos: [YO],
    orden: 1,
    texto: 'Aprender a usar la consola nueva',
    responsables: [YO],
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
  uno({ id: 'p1', estado: 'agendado', fechaHora: enDias(2), lugar: 'Cabina de sonido' }),
  uno({ id: 'p2', estado: 'agendado', fechaHora: enDias(9), lideres: [CARLOS] }),
  // What the leader wrote must never show, even if a row carried it.
  uno({ id: 'r1', resumen: 'RESUMEN DEL LÍDER', notaPrivada: 'NOTA PRIVADA', celebracion: 'CELEBRACIÓN', acuerdosTotal: 2 }),
  uno({ id: 'r2', fechaHora: enDias(-2), lideres: [MARIA] }),
  uno({ id: 'c1', estado: 'cancelado', fechaHora: enDias(-20), lideres: [CARLOS], motivoCancelacion: 'MOTIVO' }),
]

const ACUERDOS: Acuerdo[] = [
  acuerdo({ id: 'a1' }),
  acuerdo({ id: 'a2', texto: 'Cubrir el turno de luces' }),
  acuerdo({ id: 'a3', texto: 'Presentarte a Rosaura', lideres: [MARIA], responsables: [MARIA], unoAUnoId: 'r2' }),
]

describe('PantallaMiembro (S13.7 profile 1)', () => {
  it('has no indicators and shows próximos and historial', () => {
    render(<PantallaMiembro yoId="yo" lista={LISTA} acuerdos={ACUERDOS} />)
    expect(screen.queryByRole('group', { name: /Indicadores/ })).not.toBeInTheDocument()
    const proximos = within(screen.getByRole('list', { name: 'Próximos 1 a 1' })).getAllByRole('listitem')
    expect(proximos).toHaveLength(2)
    expect(proximos[0]).toHaveTextContent('Daniel Herrera')
    expect(proximos[0]).toHaveTextContent('Cabina de sonido')
    expect(within(screen.getByRole('list', { name: 'Historial' })).getAllByRole('listitem')).toHaveLength(3)
  })

  it('separates the acuerdos by leader, read-only, with the time since the last 1:1 (S13.5, S13.23)', () => {
    render(<PantallaMiembro yoId="yo" lista={LISTA} acuerdos={ACUERDOS} />)
    const region = screen.getByRole('region', { name: 'Tus acuerdos' })
    const conDaniel = within(region).getByRole('list', { name: 'Acuerdos con Daniel Herrera' })
    expect(within(conDaniel).getAllByRole('listitem')).toHaveLength(2)
    expect(conDaniel).toHaveTextContent('Tú')
    expect(region).toHaveTextContent('Llevas 11 días sin 1 a 1 con Daniel')
    expect(region).toHaveTextContent('Llevas 2 días sin 1 a 1 con María Laura')
    expect(region).toHaveTextContent('Aún no has tenido 1 a 1 con Carlos')
    expect(region).toHaveTextContent('Sin acuerdos pendientes con Carlos.')
    expect(within(region).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(region).queryByRole('button')).not.toBeInTheDocument()
  })

  it('never renders a resumen, a private note, a celebración or a motivo', () => {
    render(<PantallaMiembro yoId="yo" lista={LISTA} acuerdos={ACUERDOS} />)
    expect(screen.queryByText(/RESUMEN DEL LÍDER|NOTA PRIVADA|CELEBRACIÓN|MOTIVO/)).not.toBeInTheDocument()
    expect(screen.queryByText('Ver lo registrado')).not.toBeInTheDocument()
    expect(
      screen.getByText(/El resumen y las notas de tus líderes no se muestran aquí\./),
    ).toBeInTheDocument()
  })

  it('first use: says who schedules it and where the acuerdos will show (14b)', () => {
    render(<PantallaMiembro yoId="yo" lista={[]} acuerdos={[]} />)
    expect(screen.getByText('Nadie te ha agendado un 1 a 1 todavía')).toBeInTheDocument()
    expect(screen.getByText('Sin acuerdos todavía')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
