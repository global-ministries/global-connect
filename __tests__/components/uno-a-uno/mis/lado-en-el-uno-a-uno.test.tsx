/**
 * @jest-environment jsdom
 *
 * T13i (odd/tasks/uno-a-uno.md, S13.2, S13.3, S13.15) — the side the user
 * holds in EACH 1:1 decides what they may do, never whether they lead
 * someone today. The user once led Rosa (leader side) and today both are led
 * together, as a couple, by Isaac (dirigido side): only the leader-side
 * acuerdo carries controls; the dirigido-side one is read-only everywhere.
 * Written by the independent verifier of T13e; kept as a suite of the repo.
 */

import { render, screen, within } from '@testing-library/react'

jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  agendarUnoAUno: jest.fn(),
  registrarUnoAUno: jest.fn(),
  registrarSinAgenda: jest.fn(),
  reprogramarUnoAUno: jest.fn(),
  cancelarUnoAUno: jest.fn(),
  marcarAcuerdo: jest.fn(),
  editarAcuerdo: jest.fn(),
}))

import { ProveedorAcciones } from '@/components/uno-a-uno/mis/acciones'
import { sumarDias } from '@/components/uno-a-uno/mis/modelo'
import { PantallaLider } from '@/components/uno-a-uno/mis/pantalla-lider'
import { ESTADO_URL_VACIO } from '@/components/uno-a-uno/mis/url'
import { RegistrarUnoAUno } from '@/components/uno-a-uno/registrar-uno-a-uno'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { fechaHoraCaracasAIso, hoyEnCaracas } from '@/lib/uno-a-uno/fecha'
import type { PersonaUnoAUno, UnoAUno } from '@/lib/uno-a-uno/vista'

const HOY = hoyEnCaracas()
const enDias = (dias: number, hora = '19:00'): string => fechaHoraCaracasAIso(sumarDias(HOY, dias), hora) as string

const YO: PersonaUnoAUno = { id: 'yo', nombre: 'Ana', apellido: 'Pérez' }
const ROSA: PersonaUnoAUno = { id: 'd-1', nombre: 'Rosa', apellido: 'Afonso' }
const ISAAC: PersonaUnoAUno = { id: 'l-9', nombre: 'Isaac', apellido: 'Paez' }

function uno(over: Partial<UnoAUno>): UnoAUno {
  return {
    id: 'u',
    estado: 'realizado',
    fechaHora: enDias(-1),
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
    unoAUnoId: 'viejo',
    fechaHora: enDias(-200),
    miLado: 'lider',
    lideres: [YO],
    dirigidos: [ROSA],
    orden: 1,
    texto: 'Acuerdo',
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

// Isaac leads the user and Rosa together today; the user led Rosa 200 days ago.
const COMO_DIRIGIDOS = { miLado: 'dirigido' as const, lideres: [ISAAC], dirigidos: [YO, ROSA] }

const LISTA: UnoAUno[] = [
  uno({ id: 'viejo', fechaHora: enDias(-200) }),
  uno({ ...COMO_DIRIGIDOS, id: 'pareja', fechaHora: enDias(-5) }),
  uno({ ...COMO_DIRIGIDOS, id: 'prox', estado: 'agendado', fechaHora: enDias(3) }),
]

const ACUERDOS: Acuerdo[] = [
  acuerdo({ id: 'a-lider', texto: 'Del lado lider' }),
  acuerdo({ ...COMO_DIRIGIDOS, id: 'a-dir', unoAUnoId: 'pareja', fechaHora: enDias(-5), texto: 'Del lado dirigido' }),
]

function pantalla(persona: string | null = null) {
  render(
    <ProveedorAcciones yoId="yo" lista={LISTA} acuerdos={ACUERDOS} opciones={[]}>
      <PantallaLider
        yoId="yo"
        lista={LISTA}
        acuerdos={ACUERDOS}
        linea={[]}
        diasEsperados={30}
        inicial={{ ...ESTADO_URL_VACIO, persona }}
      />
    </ProveedorAcciones>,
  )
}

beforeEach(() => {
  window.history.replaceState(null, '', '/mis-uno-a-uno')
})

describe('PantallaLider — led today with someone the user once led (S13.2, S13.3, S13.15)', () => {
  it('opens Rosa from ?persona= with only the leader-side acuerdo, and no action on that old 1:1', async () => {
    pantalla(ROSA.id)
    const panel = await screen.findByRole('dialog', { name: 'Rosa Afonso' })
    expect(panel).toHaveTextContent('Del lado lider')
    expect(panel).not.toHaveTextContent('Del lado dirigido')
    expect(within(panel).getAllByRole('checkbox')).toHaveLength(1)
    expect(within(panel).queryByRole('button', { name: /^(Registrar|Reprogramar|Cancelar)$/ })).not.toBeInTheDocument()
  })

  it('opens no panel for ?persona= with Isaac, who leads them both', () => {
    pantalla(ISAAC.id)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the dirigido-side acuerdo read-only under «Quienes te lideran», and no action on the agenda row with Isaac', () => {
    pantalla()
    const region = screen.getByRole('region', { name: 'Quienes te lideran' })
    expect(region).toHaveTextContent('Del lado dirigido')
    expect(within(region).queryByRole('checkbox')).not.toBeInTheDocument()
    const agenda = screen.getByRole('list', { name: 'Agenda' })
    expect(within(agenda).queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('RegistrarUnoAUno — pending acuerdos of the pair (S13.4, S13.15)', () => {
  it('registering a leader-side 1:1 with Rosa lists only the leader-side pending acuerdo', () => {
    const agendado = uno({ id: 'g', estado: 'agendado', fechaHora: enDias(2) })
    render(<RegistrarUnoAUno abierto onAbiertoChange={jest.fn()} yoId="yo" acuerdos={ACUERDOS} unoAUno={agendado} />)
    expect(screen.getByText('Del lado lider')).toBeInTheDocument()
    expect(screen.queryByText('Del lado dirigido')).not.toBeInTheDocument()
  })
})
