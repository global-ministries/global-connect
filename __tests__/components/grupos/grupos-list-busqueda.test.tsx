/**
 * The Grupos list search and palette (odd/tasks/legacy-screens-anti-ai.md S17, S18; decisions in L14).
 *
 * S17: like Usuarios, a BarraHerramientas inside <form role="search">: typing only changes the draft («Enter
 * para buscar»), Enter writes ?q= with router.replace (scroll false) and sends every tab back to page 1; the
 * filters panel opens from the toolbar's Filtros; a search without matches says so and offers «Limpiar
 * búsqueda», which drops q.
 * S18: selection, bulk bar and pills in tokens (brand tint, neutral BadgeSistema), no raw orange/indigo;
 * table cells py-2.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'

let params = new URLSearchParams()
const replace = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace, refresh: jest.fn() }),
  usePathname: () => '/grupos-vida',
  useSearchParams: () => params,
}))
jest.mock('@/hooks/use-notificaciones', () => ({
  useNotificaciones: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}))
jest.mock('@/components/ui/FiltrosGrupos', () => ({
  __esModule: true,
  default: () => <form aria-label="Filtros de búsqueda" />,
}))

import GruposListClient from '@/components/grupos/GruposList.client'

const GRUPOS = [
  {
    id: 'g1',
    nombre: 'Grupo Norte',
    activo: true,
    segmento_nombre: 'Matrimonios',
    supervisado_por_mi: true,
    lideres: [
      { id: 'u1', nombre_completo: 'Ana Pérez', rol: 'Líder' },
      { id: 'u2', nombre_completo: 'Luis Gómez', rol: 'Colíder' },
    ],
    estado_temporal: 'actual' as const,
  },
  { id: 'g2', nombre: 'Grupo Sur', activo: true, segmento_nombre: 'Jóvenes', estado_temporal: 'actual' as const },
]

function montar(props: Partial<React.ComponentProps<typeof GruposListClient>> = {}) {
  return render(
    <GruposListClient grupos={[]} segmentos={[]} temporadas={[]} totalCount={0} pageSize={100} {...props} />,
  )
}

function ultimaUrl(): URL {
  const [url] = replace.mock.calls[replace.mock.calls.length - 1]
  return new URL(url as string, 'http://x')
}

beforeEach(() => {
  params = new URLSearchParams()
  replace.mockClear()
})

describe('GruposListClient — búsqueda (S17)', () => {
  it('has a search box with its accessible name and placeholder inside a search form', () => {
    montar()
    const caja = screen.getByRole('searchbox', { name: 'Buscar grupos' })
    expect(caja).toHaveAttribute('placeholder', 'Buscar por nombre, líder, segmento o zona')
    expect(screen.getByRole('search')).toContainElement(caja)
  })

  it('typing only shows «Enter para buscar»; Enter writes ?q= and resets every tab to page 1', () => {
    params = new URLSearchParams('tab=pasados&page_pasados=3&page_actuales=2&page=4&segmentoId=s1')
    montar()
    const caja = screen.getByRole('searchbox', { name: 'Buscar grupos' })
    expect(screen.queryByText('Enter para buscar')).not.toBeInTheDocument()

    fireEvent.change(caja, { target: { value: '  Ana Pérez ' } })
    expect(screen.getByText('Enter para buscar')).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()

    fireEvent.submit(screen.getByRole('search'))

    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace.mock.calls[0][1]).toEqual({ scroll: false })
    const url = ultimaUrl()
    expect(url.pathname).toBe('/grupos-vida')
    expect(url.searchParams.get('q')).toBe('Ana Pérez')
    expect(url.searchParams.get('tab')).toBe('pasados')
    expect(url.searchParams.get('segmentoId')).toBe('s1')
    for (const pagina of ['page', 'page_actuales', 'page_pasados', 'page_mios', 'page_futuros']) {
      expect(url.searchParams.has(pagina)).toBe(false)
    }
  })

  it('starts from the q of the URL and shows no hint while the draft is the applied search', () => {
    params = new URLSearchParams('q=norte')
    montar({ preActuales: GRUPOS, totalActuales: 2 })
    expect(screen.getByRole('searchbox', { name: 'Buscar grupos' })).toHaveValue('norte')
    expect(screen.queryByText('Enter para buscar')).not.toBeInTheDocument()
  })

  it('opens the filters panel from the toolbar and counts the active filters', async () => {
    params = new URLSearchParams('segmentoId=s1&temporadaId=t1')
    montar()
    const barra = screen.getByRole('region', { name: 'Buscar y filtrar' })
    fireEvent.click(within(barra).getByRole('button', { name: 'Filtros, 2 activos' }))
    expect(await screen.findByRole('dialog', { name: 'Filtros de grupos' })).toBeInTheDocument()
  })

  it('a search without matches says so once and «Limpiar búsqueda» drops q (page 1)', () => {
    params = new URLSearchParams('q=zeta&tab=actuales&page_actuales=2')
    montar()
    expect(screen.getAllByText('Ningún grupo coincide con "zeta"')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))

    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace.mock.calls[0][1]).toEqual({ scroll: false })
    const url = ultimaUrl()
    expect(url.searchParams.has('q')).toBe(false)
    expect(url.searchParams.has('page_actuales')).toBe(false)
    expect(url.searchParams.get('tab')).toBe('actuales')
    expect(screen.getByRole('searchbox', { name: 'Buscar grupos' })).toHaveValue('')
  })

  it('renders no stray "0" under an empty search result (pagination is hidden without groups)', () => {
    params = new URLSearchParams('q=zeta')
    const { container } = montar({ totalCount: 0 })
    const sueltos: string[] = []
    const recorrido = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
    for (let nodo = recorrido.nextNode(); nodo; nodo = recorrido.nextNode()) {
      if (nodo.textContent?.trim() === '0' && !nodo.parentElement?.closest('[data-metrica]')) sueltos.push(nodo.parentElement?.className ?? '')
    }
    expect(sueltos).toEqual([])
    expect(screen.queryByText(/^Página /)).not.toBeInTheDocument()
  })

  it('keeps the empty state reachable on the Mis grupos tab when the search leaves it empty', () => {
    params = new URLSearchParams('q=zeta&tab=mios')
    montar({ preActuales: GRUPOS, totalActuales: 2 })
    expect(screen.getByRole('tab', { name: 'Mis Grupos' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Ningún grupo coincide con "zeta"')).toBeInTheDocument()
  })
})

describe('GruposListClient — paleta y densidad (S18)', () => {
  function montarConSeleccion() {
    params = new URLSearchParams('segmentoId=s1')
    const vista = montar({ preActuales: GRUPOS, totalActuales: 2, userRoles: ['admin'], canDelete: true })
    // The table row and the phone card share the selection: one click marks the group in both.
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Seleccionar grupo Grupo Norte' })[0])
    return vista
  }

  it('leaves no raw orange or indigo class (selection, bulk bar, pills, filter counter)', () => {
    const { container } = montarConSeleccion()
    expect(screen.getByText('1 seleccionados')).toBeInTheDocument()
    expect(container.innerHTML).not.toMatch(/(?:bg|text|border)-(?:orange|indigo)-/)
  })

  it('paints the selected row, the phone card and the bulk bar with the brand tint', () => {
    const { container } = montarConSeleccion()
    const fila = screen.getAllByText('Grupo Norte')[0].closest('tr') as HTMLElement
    expect(fila).toHaveClass('bg-brand-tint')
    const tarjeta = screen.getAllByRole('checkbox', { name: 'Seleccionar grupo Grupo Norte' })[1].closest('[class*="relative"]') as HTMLElement
    expect(tarjeta).toHaveClass('bg-brand-tint', 'border-brand')
    const barra = within(container).getByText('1 seleccionados').closest('[class*="bg-brand-tint"]')
    expect(barra).toHaveClass('border-brand')
  })

  it('shows «Dir. etapa» and the aprendiz count as neutral badges', () => {
    montar({ preActuales: GRUPOS, totalActuales: 2 })
    for (const texto of ['Dir. etapa', '+1 aprendiz']) {
      for (const pill of screen.getAllByText(texto)) {
        expect(pill).toHaveClass('bg-muted', 'text-muted-foreground', 'border-border')
      }
    }
  })

  it('uses py-2 table cells', () => {
    const { container } = montar({ preActuales: GRUPOS, totalActuales: 2, userRoles: ['admin'], canDelete: true })
    const celdas = Array.from(container.querySelectorAll('tbody td'))
    expect(celdas.length).toBeGreaterThan(0)
    for (const celda of celdas) {
      expect(celda).toHaveClass('py-2')
      expect(celda.className).not.toMatch(/\bpy-4\b/)
    }
  })
})
