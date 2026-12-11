import { render, screen, within } from '@testing-library/react'

import { PantallaInicio } from '@/components/inicio/pantalla-inicio'
import type { DatosGrupoMiembro } from '@/lib/inicio/cargar-grupos-miembro'
import { decidirSecciones } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'

// Profiles of design/home-por-rol (01 nuevo, 02 asiste, 04 servidor, 08 colíder): the
// sections come from decidirSecciones, as on the page.
const hechos = (h: Partial<HechosInicio>): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', ...h })

const NUEVO = hechos({ perfilCompleto: false, hizoProximoPaso: false })
const ASISTE = hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Matrimonios · Zona Este', rol: 'Miembro' }], hizoProximoPaso: false })
const SERVIDOR = hechos({
  grupos: [{ grupoId: 'g-1', nombre: 'Jóvenes profesionales · Centro', rol: 'Miembro' }],
  serviciosActivos: [{ servicioId: 's-1', equipoId: 'eq-1', nivel: 'servidor' }],
})
const COLIDER = hechos({ grupos: [{ grupoId: 'g-1', nombre: 'Hombres +36 · Cabudare Este', rol: 'Colíder' }], hizoProximoPaso: true })

const GRUPO: DatosGrupoMiembro = {
  grupoId: 'g-1',
  nombre: 'Matrimonios · Zona Este',
  lideres: ['Luis Torres', 'Andreína Torres'],
  proximaReunion: { fecha: '2026-11-12', hora: '19:30' },
  casa: null,
  lugar: 'Casa de los Hernández · Urb. El Pedregal',
  referencia: null,
  coordenadas: null,
  comoLlegar: 'https://www.google.com/maps/search/?api=1&query=10.07%2C-69.28',
  escribirLider: 'https://wa.me/584145557346',
  asistencia: { fui: 6, de: 8 },
}

function pintar(h: HechosInicio, nombre = 'Daniela Rojas') {
  return render(<PantallaInicio nombre={nombre} hoy="2026-11-09" secciones={decidirSecciones(h)} gruposMiembro={{ 'g-1': GRUPO }} />)
}

const titulosSecciones = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)

describe('PantallaInicio', () => {
  it('saluda con la fecha y el nombre', () => {
    pintar(NUEVO)

    expect(screen.getAllByRole('heading', { level: 1, name: 'Hola, Daniela' }).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Lunes 9 de noviembre').length).toBeGreaterThan(0)
  })

  it('01 nuevo: Próximo Paso destacado primero y sin nombrar Dream Team', () => {
    const { container } = pintar(NUEVO)

    expect(titulosSecciones()).toEqual(['Tus próximos pasos', 'Explorar'])
    const destacado = screen.getByRole('article', { name: 'Próximo Paso' })
    expect(within(destacado).getByText('Tu siguiente paso')).toBeInTheDocument()
    expect(
      within(destacado).getByText('Conoce la visión de Global, cómo funciona la iglesia y dónde puedes crecer. Es el primer paso para todo lo demás.'),
    ).toBeInTheDocument()
    expect(within(destacado).getByRole('link', { name: 'Inscribirme' })).toHaveAttribute('href', '/talleres/explorar')
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === '0 de 3 pasos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Completar/ })).toHaveAttribute('href', '/perfil')
    expect(container.textContent).not.toMatch(/Dream Team/)
  })

  it('02 asiste: su grupo, Próximo Paso destacado y sin Dream Team', () => {
    const { container } = pintar(ASISTE, 'Carlos Mendoza')

    expect(titulosSecciones()).toEqual(['Mi grupo de vida', 'Tus próximos pasos', 'Explorar'])
    const grupo = screen.getByRole('region', { name: 'Mi grupo de vida' })
    expect(within(grupo).getByRole('heading', { level: 3, name: 'Matrimonios · Zona Este' })).toBeInTheDocument()
    expect(within(grupo).getByText('Líderes: Luis Torres y Andreína Torres')).toBeInTheDocument()
    expect(within(grupo).getByText(/Jueves 12 nov/)).toBeInTheDocument()
    expect(within(grupo).getByText('Casa de los Hernández · Urb. El Pedregal')).toBeInTheDocument()
    expect(within(grupo).getByText(/Fuiste a/)).toHaveTextContent('Fuiste a 6 de las últimas 8 reuniones')
    expect(within(grupo).getByRole('link', { name: 'Cómo llegar' })).toHaveAttribute('href', GRUPO.comoLlegar)
    expect(within(grupo).getByRole('link', { name: 'Escribir al líder' })).toHaveAttribute('href', GRUPO.escribirLider)
    expect(screen.getByRole('article', { name: 'Próximo Paso' })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/Dream Team/)
  })

  it('04 servidor: reserva Mis servicios antes de su grupo, sin nada visible', () => {
    pintar(SERVIDOR, 'Valentina Duarte')

    expect(titulosSecciones()).toEqual(['Mi grupo de vida', 'Explorar'])
    const ranura = document.getElementById('mis-servicios')
    expect(ranura).not.toBeNull()
    expect(ranura).toBeEmptyDOMElement()
    const grupo = screen.getByRole('region', { name: 'Mi grupo de vida' })
    expect(ranura!.compareDocumentPosition(grupo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // A plain servant cannot open /dream-team: the tile is gone, «Mis servicios» is their Dream Team.
    expect(within(screen.getByRole('region', { name: 'Explorar' })).queryByText('Dream Team')).toBeNull()
  })

  it('08 colíder: su grupo en solo lectura, sin acciones de edición', () => {
    const { container } = pintar(COLIDER, 'Ramón Pérez')

    // Hizo Próximo Paso and has nothing pending: without «Servir en Dream Team» (S13) the steps go away.
    expect(titulosSecciones()).toEqual(['Mi grupo de vida', 'Explorar'])
    const grupo = screen.getByRole('region', { name: 'Mi grupo de vida' })
    expect(within(grupo).getByText('Colíder · solo lectura')).toBeInTheDocument()
    expect(within(grupo).getByRole('link', { name: 'Ver asistencia y miembros' })).toHaveAttribute('href', '/grupos-vida/g-1')
    expect(within(grupo).queryByRole('button')).not.toBeInTheDocument()
    expect(within(grupo).queryByText(/editar|pasar asistencia/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Próximo Paso' })).not.toBeInTheDocument()
    // Without a servicio Dream Team is not named anywhere (S13).
    expect(container.textContent).not.toMatch(/Dream Team/)
  })

  it('para responder enlaza cada cola con su cantidad', () => {
    render(
      <PantallaInicio
        nombre="Ricardo Colmenárez"
        hoy="2026-11-09"
        secciones={decidirSecciones(hechos({ esAdminOPastor: true, pendientes: { ...HECHOS_VACIOS.pendientes, solicitudesGrupo: 5, casasPorRevisar: 3 } }))}
      />,
    )

    expect(titulosSecciones()).toEqual(['Para responder', 'Explorar'])
    const pendientes = screen.getByRole('region', { name: 'Para responder' })
    expect(within(pendientes).getByRole('link', { name: /Solicitudes de grupo/ })).toHaveAttribute('href', '/grupos-vida/solicitudes')
    expect(within(pendientes).getByRole('link', { name: /Casas anfitrionas por revisar/ })).toHaveAttribute('href', '/grupos-vida/casas-anfitrionas/revision')
    expect(screen.getAllByText(/cosas por responder/)[0]).toHaveTextContent('Tienes 8 cosas por responder.')
  })

  it('los tickets de soporte llevan a los abiertos de la cola de soporte (S16.3)', () => {
    render(<PantallaInicio nombre="Ana" hoy="2026-11-09" secciones={decidirSecciones(hechos({ pendientes: { ...HECHOS_VACIOS.pendientes, ticketsAbiertos: 3 } }))} />)

    const pendientes = screen.getByRole('region', { name: 'Para responder' })
    expect(within(pendientes).getByRole('link', { name: /Tickets de soporte/ })).toHaveAttribute('href', '/ayuda/admin?estado=abiertos')
  })

  // odd/tasks/mis-hijos-unificado.md S1: the children question, where «Mis hijos» would go.
  it('el adulto sin hijos que no ha respondido ve la pregunta de hijos', () => {
    const pregunta = <h2>Pregunta de hijos</h2>
    render(<PantallaInicio nombre="Ana" hoy="2026-11-09" secciones={decidirSecciones(hechos({ respuestaHijos: null, hijos: 0, hizoProximoPaso: true }))} preguntaHijos={pregunta} />)

    expect(titulosSecciones()).toEqual(['Pregunta de hijos', 'Explorar'])
  })

  it('después de responder «No» no aparece nada de hijos', () => {
    render(<PantallaInicio nombre="Ana" hoy="2026-11-09" secciones={decidirSecciones(hechos({ respuestaHijos: 'no', hijos: 0, hizoProximoPaso: true }))} preguntaHijos={<h2>Pregunta de hijos</h2>} />)

    expect(titulosSecciones()).toEqual(['Explorar'])
    expect(screen.queryByText(/hijos/i)).toBeNull()
  })

  it('una sección sin contenido no se muestra', () => {
    render(<PantallaInicio nombre="Ana" hoy="2026-11-09" secciones={[{ id: 'mis-hijos', cantidad: 1 }, { id: 'explorar', tiles: ['talleres'] }]} />)

    expect(titulosSecciones()).toEqual(['Explorar'])
  })

  // T8 (odd/tasks/proximo-paso.md, design/proximo-paso 08–09): the Próximo Paso card fills the slot.
  describe('tarjeta de Próximo Paso', () => {
    const tarjeta = <article aria-label="Tarjeta Próximo Paso">Inscripciones abiertas</article>

    it('ocupa el lugar del destacado dentro de «Tus próximos pasos»', () => {
      render(<PantallaInicio nombre="Ana" hoy="2026-11-09" secciones={decidirSecciones(NUEVO)} proximoPaso={tarjeta} />)

      const seccion = screen.getByRole('region', { name: 'Tus próximos pasos' })
      expect(within(seccion).getByRole('article', { name: 'Tarjeta Próximo Paso' })).toBeInTheDocument()
      expect(screen.queryByRole('article', { name: 'Próximo Paso' })).not.toBeInTheDocument()
    })

    it('no aparece cuando la persona ya hizo Próximo Paso', () => {
      render(<PantallaInicio nombre="Ana" hoy="2026-11-09" secciones={decidirSecciones(COLIDER)} proximoPaso={tarjeta} />)

      expect(screen.queryByRole('article', { name: 'Tarjeta Próximo Paso' })).not.toBeInTheDocument()
    })
  })
})

// odd/tasks/gdv-lider-miembro.md, S2: «Pasar asistencia» fixed at the top of a leader's home.
describe('PantallaInicio · pasar asistencia (gdv-lider-miembro S2)', () => {
  const lider = (grupos: HechosInicio['grupos'], reportesSinCargar = 1) =>
    hechos({ grupos, hizoProximoPaso: true, pendientes: { ...HECHOS_VACIOS.pendientes, reportesSinCargar, solicitudesGrupo: 2 } })
  const enlaces = (raiz: HTMLElement) => within(raiz).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])

  it('con un grupo: un acceso directo arriba de todo, aunque «A tu cargo» no haya cargado', () => {
    render(<PantallaInicio nombre="Luis" hoy="2026-11-09" secciones={decidirSecciones(lider([{ grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Líder' }]))} aCargo={[null]} />)

    const atajo = screen.getByRole('region', { name: 'Pasar asistencia' })
    expect(enlaces(atajo)).toEqual([['Pasar asistencia', '/grupos-vida/g-1/asistencia']])
    const responder = screen.getByRole('region', { name: 'Para responder' })
    expect(atajo.compareDocumentPosition(responder) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Grupo que lidero' })).not.toBeInTheDocument()
    // The overdue reports go to that group.
    expect(within(responder).getByRole('link', { name: /Reportes de asistencia sin cargar/ })).toHaveAttribute('href', '/grupos-vida/g-1/asistencia')
  })

  it('siempre visible, también sin reportes pendientes', () => {
    render(<PantallaInicio nombre="Luis" hoy="2026-11-09" secciones={decidirSecciones(lider([{ grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Líder' }], 0))} />)

    expect(enlaces(screen.getByRole('region', { name: 'Pasar asistencia' }))).toEqual([['Pasar asistencia', '/grupos-vida/g-1/asistencia']])
  })

  it('con varios grupos: un botón por grupo con su nombre, y los reportes van a la lista', () => {
    const grupos: HechosInicio['grupos'] = [
      { grupoId: 'g-1', nombre: 'Hombres +36', rol: 'Líder' },
      { grupoId: 'g-2', nombre: 'Matrimonios', rol: 'Miembro' },
      { grupoId: 'g-3', nombre: null, rol: 'Líder' },
    ]
    render(<PantallaInicio nombre="Luis" hoy="2026-11-09" secciones={decidirSecciones(lider(grupos, 2))} />)

    expect(enlaces(screen.getByRole('region', { name: 'Pasar asistencia' }))).toEqual([
      ['Pasar asistencia · Hombres +36', '/grupos-vida/g-1/asistencia'],
      ['Pasar asistencia · Grupo sin nombre', '/grupos-vida/g-3/asistencia'],
    ])
    const responder = screen.getByRole('region', { name: 'Para responder' })
    expect(within(responder).getByRole('link', { name: /Reportes de asistencia sin cargar/ })).toHaveAttribute('href', '/grupos-vida')
  })

  it('no aparece para el colíder ni el miembro', () => {
    pintar(COLIDER)
    expect(screen.queryByRole('region', { name: 'Pasar asistencia' })).not.toBeInTheDocument()
  })
})

// odd/tasks/copiloto.md T4 (S5): «Lo tuyo» of the copiloto reuses the same sections in its narrow column.
describe('PantallaInicio en columna («Lo tuyo»)', () => {
  it('sin saludo y cada sección en su propia fila, sin columnas de 12', () => {
    const { container } = render(<PantallaInicio nombre="Ricardo Colmenárez" hoy="2026-11-09" secciones={decidirSecciones(ASISTE)} gruposMiembro={{ 'g-1': GRUPO }} enColumna />)

    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(titulosSecciones()).toEqual(expect.arrayContaining(['Explorar']))
    expect(container.innerHTML).not.toMatch(/col-span/)
  })
})
