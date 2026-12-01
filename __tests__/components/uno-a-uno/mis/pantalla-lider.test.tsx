/**
 * @jest-environment jsdom
 *
 * T13d-2 (odd/tasks/uno-a-uno.md, S13.7, S13.8, S13.23; design/uno-a-uno-acuerdos/
 * 07, 14a, 14c, 18) — «Mis 1 a 1» for whoever leads: the four indicators from
 * the data, «Más tiempo sin 1 a 1 contigo» longest first, an indicator that
 * filters (and lands in the URL), the agenda with the calendar day filter, the
 * pending acuerdos per person opening that person's panel, the user's own
 * acuerdos with their leaders read-only, and the empty states.
 */

import { fireEvent, render, screen, within } from '@testing-library/react'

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
import { opcionesPersonas, personasPrimeraLinea, sumarDias } from '@/components/uno-a-uno/mis/modelo'
import { PantallaLider } from '@/components/uno-a-uno/mis/pantalla-lider'
import { ESTADO_URL_VACIO, type EstadoUrlMis } from '@/components/uno-a-uno/mis/url'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { fechaHoraCaracasAIso, hoyEnCaracas } from '@/lib/uno-a-uno/fecha'
import type { PersonaUnoAUno, UnoAUno } from '@/lib/uno-a-uno/vista'

const HOY = hoyEnCaracas()
const enDias = (dias: number, hora = '19:00'): string => fechaHoraCaracasAIso(sumarDias(HOY, dias), hora) as string

const YO: PersonaUnoAUno = { id: 'yo', nombre: 'María Laura', apellido: 'Navas' }
const ROSA: PersonaUnoAUno = { id: 'd-1', nombre: 'Rosaura', apellido: 'Afonso' }
const ENGELS: PersonaUnoAUno = { id: 'd-2', nombre: 'Engels', apellido: 'Galindez' }
const ISAAC: PersonaUnoAUno = { id: 'l-9', nombre: 'Isaac', apellido: 'Paez' }

const LINEA = personasPrimeraLinea([
  { usuario_id: 'd-1', nombre: 'Rosaura', apellido: 'Afonso', conyuge_id: null, contextos: ['Directora · DPS'] },
  { usuario_id: 'd-2', nombre: 'Engels', apellido: 'Galindez', conyuge_id: null, contextos: ['Director · Estudiantes'] },
  { usuario_id: 'd-3', nombre: 'Miguel', apellido: 'Robles', conyuge_id: null, contextos: ['Director · Global Music'] },
])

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
    unoAUnoId: 'r1',
    fechaHora: enDias(-1),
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

const LISTA: UnoAUno[] = [
  uno({ id: 'r1', fechaHora: enDias(-1), dirigidos: [ROSA], acuerdosTotal: 2 }),
  uno({ id: 'r2', fechaHora: enDias(-43), dirigidos: [ENGELS] }),
  uno({ id: 'g1', estado: 'agendado', fechaHora: enDias(0, '23:30'), dirigidos: [ENGELS], lugar: 'Salón Waumba', acuerdosPendientes: 1 }),
  uno({ id: 'g2', estado: 'agendado', fechaHora: enDias(9), dirigidos: [ROSA] }),
  uno({ id: 'm1', fechaHora: enDias(-13), miLado: 'dirigido', lideres: [ISAAC], dirigidos: [YO] }),
]

const ACUERDOS: Acuerdo[] = [
  acuerdo({ id: 'a1', texto: 'Revisar permisos de Global Music', dirigidos: [ROSA], vencido: true, fechaLimite: sumarDias(HOY, -6) }),
  acuerdo({ id: 'a2', texto: 'Tener un nuevo líder de sonido', dirigidos: [ROSA] }),
  acuerdo({ id: 'a3', texto: 'Hacer la tríada', dirigidos: [ROSA] }),
  acuerdo({ id: 'a4', texto: 'Cargar los adolescentes', dirigidos: [ENGELS] }),
  acuerdo({ id: 'a5', texto: 'Enviar la estructura de Experiencia', miLado: 'dirigido', lideres: [ISAAC], dirigidos: [YO], responsables: [YO] }),
]

function pantalla({
  lista = LISTA,
  acuerdos = ACUERDOS,
  inicial = ESTADO_URL_VACIO,
}: { lista?: UnoAUno[]; acuerdos?: Acuerdo[]; inicial?: EstadoUrlMis } = {}) {
  render(
    <ProveedorAcciones yoId="yo" lista={lista} acuerdos={acuerdos} opciones={opcionesPersonas(LINEA)}>
      <PantallaLider yoId="yo" lista={lista} acuerdos={acuerdos} linea={LINEA} diasEsperados={30} inicial={inicial} />
    </ProveedorAcciones>,
  )
}

beforeEach(() => {
  window.history.replaceState(null, '', '/mis-uno-a-uno')
})

describe('PantallaLider — indicators (S13.7, S13.23)', () => {
  it('shows the four indicators from the data', () => {
    pantalla()
    const tarjetas = within(screen.getByRole('group', { name: 'Indicadores de tu primera línea' })).getAllByRole('button')
    expect(tarjetas.map((t) => t.textContent)).toEqual([
      'Tu último 1 a 1Hace 1 díaSe espera al menos uno cada 30 días',
      'Acuerdos vencidos1De Rosaura',
      expect.stringMatching(/^Esta semana1Engels, /),
      'Acuerdos pendientes4Entre 2 personas',
    ])
  })

  it('filters the acuerdos with «Acuerdos vencidos» and keeps it in the URL', () => {
    pantalla()
    const vencidos = screen.getByRole('button', { name: /Acuerdos vencidos/ })
    fireEvent.click(vencidos)
    expect(vencidos).toHaveAttribute('aria-pressed', 'true')
    expect(window.location.search).toBe('?filtro=vencidos')
    const region = screen.getByRole('region', { name: /Acuerdos vencidos · 1/ })
    expect(region).toHaveTextContent('Revisar permisos de Global Music')
    expect(region).not.toHaveTextContent('Tener un nuevo líder de sonido')
    fireEvent.click(vencidos)
    expect(window.location.search).toBe('')
  })
})

describe('PantallaLider — «Más tiempo sin 1 a 1 contigo» (S13.23)', () => {
  it('orders the first line by the longest time, informative, with Agendar or the next date', () => {
    pantalla()
    const filas = within(screen.getByRole('list', { name: 'Más tiempo sin 1 a 1 contigo' })).getAllByRole('listitem')
    expect(filas.map((f) => f.querySelector('button')?.textContent)).toEqual([
      'Miguel RoblesDirector · Global Music',
      'Engels GalindezDirector · Estudiantes',
      'Rosaura AfonsoDirectora · DPS',
    ])
    expect(filas[0]).toHaveTextContent('nunca')
    expect(within(filas[0]).getByRole('button', { name: 'Agendar 1 a 1 con Miguel Robles' })).toBeInTheDocument()
    expect(filas[1]).toHaveTextContent('hace 43 días')
    expect(filas[1]).toHaveTextContent('Agendado ·')
    expect(screen.getByText(/No hay plazo por persona: se espera que hagas al menos un 1 a 1 cada 30 días/)).toBeInTheDocument()
  })

  it('opens «Agendar 1 a 1» with that person chosen', () => {
    pantalla()
    fireEvent.click(screen.getByRole('button', { name: 'Agendar 1 a 1 con Miguel Robles' }))
    expect(screen.getByRole('dialog', { name: 'Agendar 1 a 1' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^Miguel Robles/ })).toBeChecked()
  })
})

describe('PantallaLider — agenda and calendar (S13.8)', () => {
  it('lists the scheduled 1:1s with their actions on the leader side', () => {
    pantalla()
    const agenda = screen.getByRole('list', { name: 'Agenda' })
    expect(agenda).toHaveTextContent('Engels Galindez')
    expect(agenda).toHaveTextContent('Salón Waumba')
    expect(agenda).toHaveTextContent('1 acuerdo pendiente')
    fireEvent.click(within(agenda).getByRole('button', { name: 'Registrar 1 a 1 con Engels Galindez' }))
    expect(screen.getByRole('dialog', { name: 'Registrar 1 a 1 con Engels Galindez' })).toBeInTheDocument()
  })

  it('shows only the tapped day and keeps it in the URL', () => {
    pantalla({ inicial: { ...ESTADO_URL_VACIO, mes: sumarDias(HOY, -1).slice(0, 7) } })
    const ayer = sumarDias(HOY, -1)
    const dia = Number(ayer.slice(8, 10))
    fireEvent.click(screen.getByRole('button', { name: (nombre) => nombre.startsWith(`${dia} de `) && nombre.endsWith(', un 1 a 1') }))
    expect(window.location.search).toContain(`dia=${ayer}`)
    const agenda = screen.getByRole('list', { name: 'Agenda' })
    expect(agenda).toHaveTextContent('Rosaura Afonso')
    expect(agenda).toHaveTextContent('Realizado')
    expect(agenda).not.toHaveTextContent('Engels Galindez')
  })
})

describe('PantallaLider — acuerdos (S13.2, S13.4)', () => {
  it('groups the pending acuerdos per person, two each and «+N», ticked only here', () => {
    pantalla()
    const region = screen.getByRole('region', { name: /Acuerdos pendientes · 4/ })
    const deRosa = within(region).getByRole('list', { name: 'Acuerdos pendientes con Rosaura Afonso' })
    expect(within(deRosa).getAllByRole('checkbox')).toHaveLength(2)
    expect(within(region).getByRole('button', { name: 'Ver los acuerdos de Rosaura Afonso' })).toHaveTextContent('+1')
    expect(within(region).queryByText('Enviar la estructura de Experiencia')).not.toBeInTheDocument()
  })

  it('opens the person panel with every acuerdo and the edit controls', async () => {
    pantalla()
    fireEvent.click(screen.getByRole('button', { name: 'Ver los acuerdos de Rosaura Afonso' }))
    const panel = await screen.findByRole('dialog', { name: 'Rosaura Afonso' })
    expect(window.location.search).toBe('?persona=d-1')
    expect(panel).toHaveTextContent('Próximo 1 a 1:')
    expect(within(panel).getAllByRole('checkbox')).toHaveLength(3)
    expect(within(panel).getByRole('button', { name: 'Editar: Hacer la tríada' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Descartar: Hacer la tríada' })).toBeInTheDocument()
  })

  it('shows the user own acuerdos with their leaders, read-only, under «Quienes te lideran»', () => {
    pantalla()
    const region = screen.getByRole('region', { name: 'Quienes te lideran' })
    expect(region).toHaveTextContent('Isaac Paez')
    expect(region).toHaveTextContent('Llevas 13 días sin 1 a 1 con Isaac')
    expect(region).toHaveTextContent('Enviar la estructura de Experiencia')
    expect(within(region).queryByRole('checkbox')).not.toBeInTheDocument()
  })

  // T13d-5 (S13.5, S13.23): every current leader from mis_lideres, also with no 1:1 yet.
  it('lists under «Quienes te lideran» a current leader with no 1:1 yet', () => {
    render(
      <ProveedorAcciones yoId="yo" lista={LISTA} acuerdos={ACUERDOS} opciones={opcionesPersonas(LINEA)}>
        <PantallaLider
          yoId="yo"
          lista={LISTA}
          acuerdos={ACUERDOS}
          linea={LINEA}
          diasEsperados={30}
          inicial={ESTADO_URL_VACIO}
          misLideres={[
            { ...ISAAC, contextos: ['Dream Team: Experiencia'], conyugeId: null },
            { id: 'l-8', nombre: 'Carlos', apellido: 'Torcate', contextos: ['Pastor'], conyugeId: null },
          ]}
        />
      </ProveedorAcciones>,
    )
    const region = screen.getByRole('region', { name: 'Quienes te lideran' })
    expect(region).toHaveTextContent('Carlos Torcate')
    expect(region).toHaveTextContent('Aún no has tenido 1 a 1 con Carlos')
    expect(region).toHaveTextContent('Llevas 13 días sin 1 a 1 con Isaac')
    expect(region).toHaveTextContent('Dream Team: Experiencia')
  })
})

// S13.2, S13.3, S13.15: what the user can do on a 1:1 or an acuerdo depends on their side in THAT 1:1.
describe('PantallaLider — the side in each 1:1', () => {
  it('gives no action to an agenda row where the user is led', () => {
    pantalla({ lista: [...LISTA, uno({ id: 'm2', estado: 'agendado', fechaHora: enDias(2), miLado: 'dirigido', lideres: [ISAAC], dirigidos: [YO] })] })
    const agenda = screen.getByRole('list', { name: 'Agenda' })
    const fila = within(agenda).getByText('Isaac Paez').closest('li') as HTMLElement
    expect(fila).toHaveTextContent('Te lidera')
    expect(within(fila).queryByRole('button')).not.toBeInTheDocument()
    expect(within(agenda).getByRole('button', { name: 'Registrar 1 a 1 con Engels Galindez' })).toBeInTheDocument()
  })

  it('renders no control for the user own acuerdos under «Quienes te lideran», whatever their state', () => {
    const comoDirigido = { miLado: 'dirigido' as const, lideres: [ISAAC], dirigidos: [YO] }
    pantalla({
      acuerdos: [
        acuerdo({ ...comoDirigido, id: 'p1', texto: 'Pendiente con Isaac' }),
        acuerdo({ ...comoDirigido, id: 'c1', texto: 'Cumplido con Isaac', estado: 'cumplido', cumplidoEn: enDias(-2) }),
        acuerdo({ ...comoDirigido, id: 'x1', texto: 'Descartado con Isaac', estado: 'descartado', descartadoEn: enDias(-2) }),
      ],
    })
    const region = screen.getByRole('region', { name: 'Quienes te lideran' })
    expect(region).toHaveTextContent('Pendiente con Isaac')
    expect(region).toHaveTextContent('Cumplido con Isaac')
    expect(region).toHaveTextContent('Descartado con Isaac')
    expect(within(region).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(region).queryByRole('button', { name: /^(Editar|Descartar|Reabrir)/ })).not.toBeInTheDocument()
  })

  it('opens no panel for ?persona= with one of the user own leaders', () => {
    pantalla({ inicial: { ...ESTADO_URL_VACIO, persona: ISAAC.id } })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('a former leader with no first line keeps the leader side of their 1:1s, without what needs a current dirigido', async () => {
    render(
      <ProveedorAcciones yoId="yo" lista={LISTA} acuerdos={ACUERDOS} opciones={[]}>
        <PantallaLider yoId="yo" lista={LISTA} acuerdos={ACUERDOS} linea={[]} diasEsperados={30} inicial={ESTADO_URL_VACIO} />
      </ProveedorAcciones>,
    )
    expect(screen.getByRole('list', { name: 'Agenda' })).toHaveTextContent('Engels Galindez')
    expect(screen.getByRole('button', { name: 'Registrar 1 a 1 con Engels Galindez' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Indicadores de tu primera línea' })).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Más tiempo sin 1 a 1 contigo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Agendar 1 a 1' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ver los acuerdos de Rosaura Afonso' }))
    const panel = await screen.findByRole('dialog', { name: 'Rosaura Afonso' })
    expect(within(panel).getAllByRole('checkbox')).toHaveLength(3)
    expect(within(panel).getByRole('button', { name: 'Registrar' })).toBeInTheDocument()
  })

  it('a former leader with nothing scheduled is not sent to «Agendar 1 a 1»', async () => {
    const lista = LISTA.filter((u) => u.estado !== 'agendado')
    render(
      <ProveedorAcciones yoId="yo" lista={lista} acuerdos={ACUERDOS} opciones={[]}>
        <PantallaLider yoId="yo" lista={lista} acuerdos={ACUERDOS} linea={[]} diasEsperados={30} inicial={ESTADO_URL_VACIO} />
      </ProveedorAcciones>,
    )
    const agenda = screen.getByRole('region', { name: 'Agenda' })
    expect(agenda).toHaveTextContent('Nada agendado')
    expect(agenda).not.toHaveTextContent('Agendar 1 a 1')
    fireEvent.click(screen.getByRole('button', { name: 'Ver los acuerdos de Engels Galindez' }))
    const panel = await screen.findByRole('dialog', { name: 'Engels Galindez' })
    expect(panel).toHaveTextContent('Sin 1 a 1 agendado con Engels.')
    expect(within(panel).queryByRole('button', { name: 'Agendar 1 a 1' })).not.toBeInTheDocument()
  })
})

describe('PantallaLider — empty states (14a, 14c)', () => {
  it('first use: «Aún ninguno», what a 1 a 1 is and the two ways to start', () => {
    pantalla({ lista: [], acuerdos: [] })
    expect(screen.getByRole('button', { name: /Tu último 1 a 1/ })).toHaveTextContent('Aún ninguno')
    expect(screen.getByText('Todavía no tienes 1 a 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar uno que ya hiciste' })).toBeInTheDocument()
    expect(screen.getByText('Ninguna tiene 1 a 1 todavía')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Quienes te lideran' })).not.toBeInTheDocument()
  })

  it('up to date: «Estás al día» instead of an empty list', () => {
    pantalla({ acuerdos: [acuerdo({ id: 'c1', estado: 'cumplido' }), acuerdo({ id: 'c2', estado: 'cumplido' })] })
    expect(screen.getByText('Estás al día')).toBeInTheDocument()
    expect(screen.getByText('Tus 2 acuerdos están cumplidos. Los nuevos aparecen aquí cuando registras un 1 a 1.')).toBeInTheDocument()
  })

  it('says when nothing is scheduled', () => {
    pantalla({ lista: LISTA.filter((u) => u.estado !== 'agendado') })
    const agenda = screen.getByRole('region', { name: 'Agenda' })
    expect(agenda).toHaveTextContent('Nada agendado')
    expect(agenda).toHaveTextContent('Usa «Agendar 1 a 1» para programar el próximo.')
  })
})
