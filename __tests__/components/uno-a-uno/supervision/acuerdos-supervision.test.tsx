/**
 * @jest-environment jsdom
 *
 * T13d-3 (odd/tasks/uno-a-uno.md, S13.3, S13.7, S13.16, S13.17, S13.23,
 * S13.24) — «Supervisión» with acuerdos: «atrasado» from the server drives
 * the mark, the counter and the Estado filter, with the real number of days;
 * the «Acuerdos pendientes» column with its sort and «n vencidos» tag; the
 * «Con acuerdos vencidos» card and filter; the «Pastor» row (rango 0); the
 * leader panel built from the leader's row and the recent 1:1s where they
 * lead; the acuerdos of each recent 1:1. Read-only, never a private note.
 *
 * The table and the phone list are both rendered (jsdom applies no
 * breakpoints), so assertions are scoped to one of them. Without matchMedia
 * the detail overlays render as the desktop side panel.
 */

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// T13j: the leader panel reads its server part when it opens; here the server returns nothing for it
// (its own suite is supervision/panel-lider.test.tsx).
jest.mock('@/app/(auth)/mis-uno-a-uno/actions', () => ({
  leerPanelLider: jest.fn(() => Promise.resolve({ ok: true, panel: null })),
}))

import { SupervisionUnoAUno } from '@/components/uno-a-uno/supervision-uno-a-uno'
import type {
  AcuerdoSupervisado,
  LiderSupervisado,
  UbicacionLider,
  UnoAUnoSupervisado,
} from '@/lib/uno-a-uno/vista'

const NORTE: UbicacionLider = {
  direccionId: 'd-gdv',
  direccion: 'Dirección de Grupos de Vida',
  areaId: 'a-adu',
  area: 'Adultos',
  equipoId: 'g-norte',
  equipo: 'Norte',
}
const DPS: UbicacionLider = {
  direccionId: 'd-exp',
  direccion: 'Dirección de Experiencia',
  areaId: 'a-dps',
  area: 'DPS',
  equipoId: null,
  equipo: null,
}

const rosaura = { id: 'l-ros', nombre: 'Rosaura', apellido: 'Afonso' }
const yusmary = { id: 'p-yus', nombre: 'Yusmary', apellido: 'Castillo' }
const kelly = { id: 'p-kel', nombre: 'Kelly', apellido: 'Suárez' }
const laura = { id: 'p-lau', nombre: 'María Laura', apellido: 'Navas' }

function lider(over: Partial<LiderSupervisado>): LiderSupervisado {
  return {
    usuarioId: 'l-1',
    nombre: 'Ana',
    apellido: 'Pérez',
    contextos: ['GDV: Norte'],
    dirigidos: 3,
    realizados: 2,
    agendados: 1,
    ultimoRealizado: '2026-10-20T19:30:00Z',
    ubicaciones: [NORTE],
    pareja: [],
    rango: 4,
    rol: 'Líder',
    acuerdosPendientes: 0,
    acuerdosVencidos: 0,
    diasEsperados: 30,
    atrasado: false,
    ...over,
  }
}

function acuerdo(over: Partial<AcuerdoSupervisado>): AcuerdoSupervisado {
  return { texto: 'Acuerdo', responsables: [], fechaLimite: null, estado: 'pendiente', vencido: false, ...over }
}

function supervisado(over: Partial<UnoAUnoSupervisado>): UnoAUnoSupervisado {
  return {
    id: 's-1',
    estado: 'realizado',
    fechaHora: '2026-11-12T19:30:00Z',
    lugar: null,
    lideres: [rosaura],
    dirigidos: [yusmary],
    resumen: null,
    celebracion: null,
    motivoCancelacion: null,
    acuerdos: [],
    ...over,
  }
}

const tablaLideres = () => screen.getByRole('table', { name: 'Líderes' })
const filasDe = (tabla: HTMLElement) => within(tabla).getAllByRole('row').slice(1)
const nombresEnTabla = () =>
  filasDe(tablaLideres()).map((fila) => within(fila).getAllByRole('cell')[0].querySelector('span')?.textContent)
const filaDe = (nombre: string) =>
  filasDe(tablaLideres()).find((fila) => within(fila).getAllByRole('cell')[0].textContent?.startsWith(nombre)) as HTMLElement
const celdaAcuerdos = (nombre: string) => within(filaDe(nombre)).getAllByRole('cell')[7]
const listaLideres = () => screen.getByRole('list', { name: 'Líderes en lista' })
const resumen = () => within(screen.getByRole('group', { name: 'Resumen de líderes' }))
const opcionesDe = (selector: HTMLElement) => within(selector).getAllByRole('option').map((o) => o.textContent)
const mostrando = () => screen.getByText(/^Mostrando \d+ de \d+$/)

/** The 1:1 rows of a «1 a 1 recientes» block, without the acuerdos listed inside each one. */
function unoAUnosDe(bloque: ReturnType<typeof within>): HTMLElement[] {
  const lista = bloque.getAllByRole('list')[0]
  return within(lista)
    .getAllByRole('listitem')
    .filter((item) => item.parentElement === lista)
}

function renderSupervision(lideres: readonly LiderSupervisado[], recientes: readonly UnoAUnoSupervisado[] = []): void {
  render(<SupervisionUnoAUno lideres={lideres} recientes={recientes} />)
}

describe('Supervisión — atrasado from the server (S13.16, S13.23)', () => {
  // Pedro did 2 in the 30-day window but his frequency is 15 days; Luis did none but is within 60.
  const PEDRO = lider({ usuarioId: 'l-2', nombre: 'Pedro', apellido: 'Ruiz', realizados: 2, diasEsperados: 15, atrasado: true })
  const LUIS = lider({ usuarioId: 'l-3', nombre: 'Luis', apellido: 'Mora', realizados: 0, diasEsperados: 60, atrasado: false })
  const ANA = lider({})

  it('marks the row by atrasado, with that row\'s own number of days', () => {
    renderSupervision([PEDRO, LUIS, ANA])
    expect(within(filaDe('Pedro Ruiz')).getByText('Sin 1 a 1 en 15 días')).toBeInTheDocument()
    expect(within(filaDe('Luis Mora')).queryByText(/^Sin 1 a 1 en/)).not.toBeInTheDocument()
    expect(within(filaDe('Ana Pérez')).queryByText(/^Sin 1 a 1 en/)).not.toBeInTheDocument()
    const lista = within(listaLideres())
    expect(within(lista.getByRole('listitem', { name: 'Pedro Ruiz' })).getByText('Sin 1 a 1 en 15 días')).toBeInTheDocument()
    expect(within(lista.getByRole('listitem', { name: 'Luis Mora' })).queryByText(/^Sin 1 a 1 en/)).not.toBeInTheDocument()
  })

  it('counts and filters by atrasado, saying «Atrasados» when the rows expect different days', async () => {
    renderSupervision([PEDRO, LUIS, ANA])
    const atrasados = resumen().getByRole('button', { name: /^Atrasados/ })
    expect(atrasados).toHaveTextContent(/^Atrasados1/)
    expect(resumen().getByRole('button', { name: /^Al día/ })).toHaveTextContent(/^Al día2/)
    expect(opcionesDe(screen.getByLabelText('Estado'))).toEqual([
      'Todos',
      'Atrasados',
      'Al día',
      'Con agendados',
      'Con acuerdos vencidos',
    ])

    await userEvent.click(atrasados)
    expect(atrasados).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Estado')).toHaveValue('sin_uno_a_uno')
    expect(nombresEnTabla()).toEqual(['Pedro Ruiz'])

    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'Al día')
    expect(nombresEnTabla()).toEqual(['Luis Mora', 'Ana Pérez'])
  })

  it('says the single number of days in the card and the filter when every row shares it', () => {
    renderSupervision([
      lider({ usuarioId: 'l-2', nombre: 'Pedro', apellido: 'Ruiz', diasEsperados: 45, atrasado: true }),
      lider({ diasEsperados: 45 }),
    ])
    expect(resumen().getByRole('button', { name: /^Sin 1 a 1 en 45 días/ })).toHaveTextContent(/^Sin 1 a 1 en 45 días1/)
    expect(opcionesDe(screen.getByLabelText('Estado'))[1]).toBe('Sin 1 a 1 en 45 días')
    expect(within(filaDe('Pedro Ruiz')).getByText('Sin 1 a 1 en 45 días')).toBeInTheDocument()
  })
})

describe('Supervisión — Acuerdos pendientes column (S13.7)', () => {
  const ROSAURA = lider({ usuarioId: 'l-ros', nombre: 'Rosaura', apellido: 'Afonso', acuerdosPendientes: 9, acuerdosVencidos: 2 })
  const ENGELS = lider({ usuarioId: 'l-eng', nombre: 'Engels', apellido: 'Galindez', acuerdosPendientes: 3, acuerdosVencidos: 1 })
  const JENNIFER = lider({ usuarioId: 'l-jen', nombre: 'Jennifer', apellido: 'De Leone', acuerdosPendientes: 6 })
  const MIGUEL = lider({ usuarioId: 'l-mig', nombre: 'Miguel', apellido: 'Robles' })
  const LIDERES = [ROSAURA, ENGELS, JENNIFER, MIGUEL]

  it('shows the count with a «n vencidos» tag, and «Ninguno» without pendientes', () => {
    renderSupervision(LIDERES)
    expect(within(tablaLideres()).getAllByRole('columnheader').at(-1)).toHaveTextContent('Acuerdos pendientes')
    expect(celdaAcuerdos('Rosaura Afonso')).toHaveTextContent('92 vencidos')
    expect(celdaAcuerdos('Engels Galindez')).toHaveTextContent('31 vencido')
    expect(celdaAcuerdos('Jennifer De Leone')).toHaveTextContent(/^6$/)
    expect(celdaAcuerdos('Miguel Robles')).toHaveTextContent(/^Ninguno$/)
    const rosauraEnLista = within(within(listaLideres()).getByRole('listitem', { name: 'Rosaura Afonso' }))
    expect(rosauraEnLista.getByText('Acuerdos pendientes 9')).toBeInTheDocument()
    expect(rosauraEnLista.getByText('2 vencidos')).toBeInTheDocument()
  })

  it('sorts by acuerdos pendientes ascending, then descending', async () => {
    renderSupervision(LIDERES)
    const boton = () => screen.getByRole('button', { name: 'Ordenar por acuerdos pendientes' })
    await userEvent.click(boton())
    expect(nombresEnTabla()).toEqual(['Miguel Robles', 'Engels Galindez', 'Jennifer De Leone', 'Rosaura Afonso'])
    expect(boton().closest('th')).toHaveAttribute('aria-sort', 'ascending')
    await userEvent.click(boton())
    expect(nombresEnTabla()).toEqual(['Rosaura Afonso', 'Jennifer De Leone', 'Engels Galindez', 'Miguel Robles'])
    expect(boton().closest('th')).toHaveAttribute('aria-sort', 'descending')
  })

  it('counts the leaders «Con acuerdos vencidos», filters by it from the card and from Estado, and clears it', async () => {
    renderSupervision(LIDERES)
    const tarjeta = resumen().getByRole('button', { name: /^Con acuerdos vencidos/ })
    expect(tarjeta).toHaveTextContent('Con vencidosCon acuerdos vencidos23 acuerdos vencidos')

    await userEvent.click(tarjeta)
    expect(tarjeta).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Estado')).toHaveValue('con_acuerdos_vencidos')
    expect(nombresEnTabla()).toEqual(['Rosaura Afonso', 'Engels Galindez'])
    expect(mostrando()).toHaveTextContent('Mostrando 2 de 4')

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(nombresEnTabla()).toHaveLength(4)
    expect(screen.getByLabelText('Estado')).toHaveValue('')
    expect(tarjeta).toHaveAttribute('aria-pressed', 'false')

    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'Con acuerdos vencidos')
    expect(nombresEnTabla()).toEqual(['Rosaura Afonso', 'Engels Galindez'])
    // A second tap on the active card removes the filter.
    await userEvent.click(tarjeta)
    expect(nombresEnTabla()).toHaveLength(4)
  })

  it('says «1 acuerdo vencido» in the card for a single one', () => {
    renderSupervision([ENGELS, MIGUEL])
    expect(resumen().getByRole('button', { name: /^Con acuerdos vencidos/ })).toHaveTextContent(
      'Con vencidosCon acuerdos vencidos11 acuerdo vencido',
    )
  })
})

describe('Supervisión — the four cards lay out alike (T13e D5)', () => {
  const LIDERES = [
    lider({ usuarioId: 'l-ros', nombre: 'Rosaura', apellido: 'Afonso', acuerdosVencidos: 2 }),
    lider({ usuarioId: 'l-eng', nombre: 'Engels', apellido: 'Galindez', atrasado: true }),
    lider({ usuarioId: 'l-jen', nombre: 'Jennifer', apellido: 'De Leone' }),
    lider({ usuarioId: 'l-mig', nombre: 'Miguel', apellido: 'Robles' }),
  ]

  it('gives every card the same parts — label, number, bar and hint — so the numbers share one line', () => {
    renderSupervision(LIDERES)
    const tarjetas = resumen().getAllByRole('button')
    expect(tarjetas.map((t) => t.textContent)).toEqual([
      'Líderes4Toda tu cadena',
      'Sin 1 a 1 en 30 días13 de 4 al día',
      'Al día375% de tu cadena',
      'Con vencidosCon acuerdos vencidos12 acuerdos vencidos',
    ])
    for (const tarjeta of tarjetas) {
      expect(tarjeta.querySelector('[data-barra]')).not.toBeNull()
      expect(tarjeta.querySelector('[data-pista]')).not.toBeNull()
    }
  })

  // T13i (S13.25): «Con acuerdos vencidos» from md and as the name, «Con vencidos» on phones.
  it('names the overdue card «Con acuerdos vencidos», shows «Con vencidos» on phones, and keeps the Estado option', () => {
    renderSupervision(LIDERES)
    const tarjeta = resumen().getByRole('button', { name: 'Con acuerdos vencidos 1 2 acuerdos vencidos' })
    expect(within(tarjeta).getByText('Con vencidos').closest('[aria-hidden="true"]')).toHaveClass('md:hidden')
    expect(within(tarjeta).getByText('Con acuerdos vencidos').closest('.max-md\\:sr-only')).not.toBeNull()
    expect(opcionesDe(screen.getByLabelText('Estado'))).toContain('Con acuerdos vencidos')
  })
})

describe('Supervisión — the «Pastor» row (S13.17)', () => {
  const PASTOR = lider({
    usuarioId: 'l-pas',
    nombre: 'Samuel',
    apellido: 'Paez',
    contextos: ['Pastor'],
    rango: 0,
    rol: 'Pastor',
    ubicaciones: [],
  })
  const DIRECTOR = lider({ usuarioId: 'l-dir', nombre: 'Eduardo', apellido: 'Durán', rango: 1, rol: 'Director general' })
  const ANA = lider({})

  it('keeps the pastor first, says «Pastor» in Rol and sorts him first by Rol', async () => {
    renderSupervision([PASTOR, DIRECTOR, ANA])
    expect(nombresEnTabla()).toEqual(['Samuel Paez', 'Eduardo Durán', 'Ana Pérez'])
    expect(within(filaDe('Samuel Paez')).getAllByRole('cell')[1]).toHaveTextContent('Pastor')
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por rol' }))
    expect(nombresEnTabla()).toEqual(['Samuel Paez', 'Eduardo Durán', 'Ana Pérez'])
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por rol' }))
    expect(nombresEnTabla()).toEqual(['Ana Pérez', 'Eduardo Durán', 'Samuel Paez'])
  })

  it('shows a pastor without ubicación under «Todas» and under no dirección, keeping the cascade', async () => {
    renderSupervision([PASTOR, DIRECTOR, ANA])
    expect(opcionesDe(screen.getByLabelText('Dirección'))).toEqual(['Todas', 'Dirección de Grupos de Vida'])
    await userEvent.selectOptions(screen.getByLabelText('Dirección'), 'Dirección de Grupos de Vida')
    expect(nombresEnTabla()).toEqual(['Eduardo Durán', 'Ana Pérez'])
    expect(opcionesDe(screen.getByLabelText('Área'))).toEqual(['Todas', 'Adultos'])
    await userEvent.selectOptions(screen.getByLabelText('Dirección'), 'Todas')
    expect(nombresEnTabla()).toEqual(['Samuel Paez', 'Eduardo Durán', 'Ana Pérez'])
    await userEvent.type(screen.getByLabelText('Buscar'), 'samuel')
    expect(nombresEnTabla()).toEqual(['Samuel Paez'])
  })
})

describe('Supervisión — the leader panel (S13.7, S13.3)', () => {
  const ROSAURA = lider({
    usuarioId: 'l-ros',
    nombre: 'Rosaura',
    apellido: 'Afonso',
    contextos: ['Dream Team: DPS'],
    ubicaciones: [DPS],
    rango: 2,
    rol: 'Director',
    dirigidos: 6,
    realizados: 3,
    acuerdosPendientes: 9,
    acuerdosVencidos: 2,
  })
  const OTRO = lider({ usuarioId: 'l-otr', nombre: 'Daniel', apellido: 'Herrera' })
  const CON_YUSMARY = supervisado({
    id: 's-yus',
    fechaHora: '2026-11-12T19:30:00Z',
    resumen: 'Hablamos de la coordinación de Bienvenida.',
    acuerdos: [
      acuerdo({
        texto: 'Nombrar el reemplazo de la coordinación de Bienvenida',
        responsables: [yusmary],
        fechaLimite: '2026-11-22',
        vencido: true,
      }),
      acuerdo({ texto: 'Revisar la lista de servidores', fechaLimite: '2026-12-20' }),
      acuerdo({ texto: 'Cumplido hace poco', estado: 'cumplido' }),
    ],
  })
  const CON_KELLY = {
    ...supervisado({
      id: 's-kel',
      fechaHora: '2026-11-27T19:30:00Z',
      dirigidos: [kelly],
      resumen: 'Revisamos la programación de enero.',
      celebracion: 'Su equipo creció a 12 personas.',
      acuerdos: [
        acuerdo({ texto: 'Pasar la lista de cantantes de enero', responsables: [kelly], fechaLimite: '2026-11-28', vencido: true }),
      ],
    }),
    // Never in the data the view receives; the panel must not show it even if it were.
    notaPrivada: 'Secreto pastoral',
  } as UnoAUnoSupervisado
  // Rosaura on the dirigido side: not hers to show.
  const CON_LAURA = supervisado({
    id: 's-lau',
    lideres: [laura],
    dirigidos: [rosaura],
    resumen: 'Lo que habló María Laura con Rosaura.',
  })
  const DE_OTRO = supervisado({ id: 's-otr', lideres: [{ id: 'l-otr', nombre: 'Daniel', apellido: 'Herrera' }], resumen: 'De Daniel.' })

  async function abrirPanel(): Promise<ReturnType<typeof within>> {
    renderSupervision([ROSAURA, OTRO], [CON_KELLY, CON_YUSMARY, CON_LAURA, DE_OTRO])
    await userEvent.click(within(tablaLideres()).getByRole('button', { name: 'Abrir supervisión de Rosaura Afonso' }))
    return within(screen.getByRole('dialog', { name: 'Rosaura Afonso' }))
  }

  it('opens from the row and the phone list with the leader\'s rol and what they lead', async () => {
    const panel = await abrirPanel()
    expect(panel.getByText('Director · Dream Team: DPS')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(within(listaLideres()).getByRole('button', { name: 'Abrir supervisión de Rosaura Afonso' }))
    expect(screen.getByRole('dialog', { name: 'Rosaura Afonso' })).toBeInTheDocument()
  })

  it('shows the four numbers: primera línea, realizados, acuerdos pendientes and vencidos', async () => {
    const panel = await abrirPanel()
    const numeros = within(panel.getByRole('list', { name: 'Números de Rosaura Afonso' }))
    expect(numeros.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Su primera línea6',
      'Realizados (30 días)3',
      'Acuerdos pendientes9',
      'Vencidos2',
    ])
  })

  it('lists the overdue acuerdos read-only with who is responsible and with whom', async () => {
    const panel = await abrirPanel()
    const vencidos = within(panel.getByRole('region', { name: 'Acuerdos vencidos · 2' }))
    const items = vencidos.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Pasar la lista de cantantes de enero')
    expect(items[0]).toHaveTextContent('Responsable: Kelly Suárez')
    expect(items[0]).toHaveTextContent('Venció el 28 nov 2026')
    expect(items[0]).toHaveTextContent('Rosaura Afonso con Kelly Suárez · 27 nov 2026')
    expect(items[1]).toHaveTextContent('Nombrar el reemplazo de la coordinación de Bienvenida')
    expect(items[1]).toHaveTextContent('Responsable: Yusmary Castillo')
    expect(items[1]).toHaveTextContent('Venció el 22 nov 2026')
    expect(items[1]).toHaveTextContent('Rosaura Afonso con Yusmary Castillo · 12 nov 2026')
    expect(vencidos.getByText('Solo lectura')).toBeInTheDocument()
    expect(vencidos.queryByText('Revisar la lista de servidores')).not.toBeInTheDocument()
    expect(panel.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: /editar|descartar|reabrir|cumplido|registrar/i })).not.toBeInTheDocument()
  })

  it('shows the recent 1:1s where the leader leads, with resumen and celebración, and never the private note', async () => {
    const panel = await abrirPanel()
    const recientes = within(panel.getByRole('region', { name: '1 a 1 recientes' }))
    const items = unoAUnosDe(recientes)
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('27 nov 2026')
    expect(items[0]).toHaveTextContent('Con Kelly Suárez.')
    expect(items[0]).toHaveTextContent('Revisamos la programación de enero.')
    expect(items[0]).toHaveTextContent('Su equipo creció a 12 personas.')
    expect(items[0]).toHaveTextContent('Realizado')
    expect(items[1]).toHaveTextContent('Hablamos de la coordinación de Bienvenida.')
    expect(panel.queryByText(/María Laura/)).not.toBeInTheDocument()
    expect(panel.queryByText('De Daniel.')).not.toBeInTheDocument()
    expect(panel.queryByText('Secreto pastoral')).not.toBeInTheDocument()
    expect(panel.getByText('La nota privada de Rosaura Afonso nunca se muestra en Supervisión.')).toBeInTheDocument()
    expect(panel.queryByText(/A quién acompaña/)).not.toBeInTheDocument()
  })

  it('shows the acuerdos of each recent 1:1 read-only under it: text, responsable, date and state (T13e D2)', async () => {
    const panel = await abrirPanel()
    const [kelly, yus] = unoAUnosDe(within(panel.getByRole('region', { name: '1 a 1 recientes' })))
    const deKelly = within(kelly).getAllByRole('listitem')
    expect(deKelly).toHaveLength(1)
    expect(deKelly[0]).toHaveTextContent('Pasar la lista de cantantes de enero')
    expect(deKelly[0]).toHaveTextContent('Vencido')
    expect(deKelly[0]).toHaveTextContent('Responsable: Kelly Suárez')
    expect(deKelly[0]).toHaveTextContent('Venció el 28 nov 2026')
    const deYus = within(yus).getAllByRole('listitem')
    expect(deYus.map((item) => item.querySelector('p')?.textContent)).toEqual([
      'Nombrar el reemplazo de la coordinación de Bienvenida',
      'Revisar la lista de servidores',
      'Cumplido hace poco',
    ])
    expect(deYus[1]).toHaveTextContent('Pendiente')
    expect(deYus[1]).toHaveTextContent('Vence el 20 dic 2026')
    expect(deYus[2]).toHaveTextContent('Cumplido')
    expect(kelly).not.toHaveTextContent('Secreto pastoral')
    expect(panel.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('says when the 1:1s of the window do not hold every overdue acuerdo, and the empty states', async () => {
    renderSupervision([ROSAURA], [])
    await userEvent.click(within(tablaLideres()).getByRole('button', { name: 'Abrir supervisión de Rosaura Afonso' }))
    const panel = within(screen.getByRole('dialog', { name: 'Rosaura Afonso' }))
    expect(panel.getByText('Solo se listan los de sus 1 a 1 de los últimos 90 días.')).toBeInTheDocument()
    expect(panel.getByText('Sin 1 a 1 en los últimos 90 días.')).toBeInTheDocument()
  })
})

describe('Supervisión — acuerdos of the recent 1:1s (S13.3)', () => {
  const CON_ACUERDOS = {
    ...supervisado({
      id: 's-1',
      resumen: 'Revisamos la programación.',
      celebracion: 'Su equipo creció.',
      acuerdos: [
        acuerdo({ texto: 'Pasar la lista de cantantes', responsables: [kelly], fechaLimite: '2026-11-28', vencido: true }),
        acuerdo({ texto: 'Llamar a los nuevos', estado: 'cumplido' }),
        acuerdo({ texto: 'Cambiar de sala', estado: 'descartado' }),
      ],
    }),
    notaPrivada: 'Secreto pastoral',
  } as UnoAUnoSupervisado
  const AGENDADO = supervisado({ id: 's-2', estado: 'agendado', dirigidos: [kelly] })

  async function abrirRecientes(): Promise<void> {
    renderSupervision([lider({})], [CON_ACUERDOS, AGENDADO])
    await userEvent.click(within(screen.getByRole('group', { name: 'Supervisión' })).getByRole('button', { name: '1 a 1 recientes' }))
  }

  it('shows the count of acuerdos in the row of each realizado, table and list', async () => {
    await abrirRecientes()
    const [fila, agendado] = filasDe(screen.getByRole('table', { name: '1 a 1 recientes' }))
    expect(within(fila).getByText('3 acuerdos')).toBeInTheDocument()
    expect(within(agendado).queryByText(/acuerdo/)).not.toBeInTheDocument()
    const lista = within(screen.getByRole('list', { name: '1 a 1 recientes en lista' }))
    expect(within(lista.getAllByRole('listitem')[0]).getByText('3 acuerdos')).toBeInTheDocument()
  })

  it('lists the acuerdos read-only when the row expands in place (T13k S13.28), never with the private note', async () => {
    await abrirRecientes()
    const [fila] = filasDe(screen.getByRole('table', { name: '1 a 1 recientes' }))
    // Collapsed: neither the acuerdos nor what was written.
    expect(screen.queryByText('Pasar la lista de cantantes')).not.toBeInTheDocument()
    expect(screen.queryByText('Revisamos la programación.')).not.toBeInTheDocument()
    const boton = within(fila).getByRole('button', { name: 'Rosaura Afonso → Yusmary Castillo' })
    await userEvent.click(boton)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const detalle = within(document.getElementById(boton.getAttribute('aria-controls') ?? '') as HTMLElement)
    expect(detalle.getByText('Revisamos la programación.')).toBeInTheDocument()
    expect(detalle.getByText('Su equipo creció.')).toBeInTheDocument()
    const acuerdos = within(detalle.getByRole('region', { name: 'Acuerdos · 3' }))
    const items = acuerdos.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Pasar la lista de cantantes')
    expect(items[0]).toHaveTextContent('Vencido')
    expect(items[0]).toHaveTextContent('Responsable: Kelly Suárez')
    expect(items[0]).toHaveTextContent('Venció el 28 nov 2026')
    expect(items[1]).toHaveTextContent('Cumplido')
    expect(items[2]).toHaveTextContent('Descartado')
    expect(detalle.queryByText('Secreto pastoral')).not.toBeInTheDocument()
    expect(detalle.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(detalle.queryByRole('button', { name: /editar|descartar|reabrir|registrar/i })).not.toBeInTheDocument()
  })
})
