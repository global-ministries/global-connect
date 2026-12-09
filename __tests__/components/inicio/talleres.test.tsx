/**
 * Talleres on the home per role (odd/tasks/talleres-rol.md T3, S1-S3). The
 * sections come from decidirSecciones and the facts from the RPC payloads
 * through the loaders' parse, as on the page; the payloads carry a person's
 * name that must never reach the screen. Every person is fictitious.
 */
import { render, screen, within } from '@testing-library/react'

import { PantallaInicio } from '@/components/inicio/pantalla-inicio'
import type { DatosCargo } from '@/lib/inicio/cargar-a-cargo'
import { decidirSecciones } from '@/lib/inicio/decidir-secciones'
import { HECHOS_VACIOS, type HechosInicio } from '@/lib/inicio/hechos'
import { parseLiderazgoTalleres, parseMisTalleresInicio, parsePendientesTalleres } from '@/lib/platform/talleres/inicio'

const hechos = (h: Partial<HechosInicio>): HechosInicio => ({ ...HECHOS_VACIOS, usuarioId: 'u-1', hizoProximoPaso: true, ...h })

const PERSONA = 'Mateo Díaz'

function pintar(h: HechosInicio) {
  const secciones = decidirSecciones(h)
  const aCargo = secciones.find((s) => s.id === 'a-cargo')?.cargos as DatosCargo[] | undefined
  return render(<PantallaInicio nombre="Daniela Rojas" hoy="2026-12-09" secciones={secciones} aCargo={aCargo} />)
}

const region = (nombre: string | RegExp) => screen.getByRole('region', { name: nombre })
const enlace = (dentro: HTMLElement, nombre: string | RegExp) => within(dentro).getByRole('link', { name: nombre })

const GRUPO_RAW = {
  grupo_id: 'g-1',
  grupo_nombre: 'Grupo A',
  taller_id: 't-1',
  taller_nombre: 'Matrimonios',
  taller_slug: 'matrimonios',
  edicion_id: 'e-1',
  edicion_nombre: 'Ene 2027',
  proxima_clase: '2026-12-10',
  participantes: 12,
  asistencias_pendientes: 2,
  reportes_sin_firmar: 1,
  lider: PERSONA,
}

describe('Mis talleres (S1)', () => {
  const MIS_TALLERES = parseMisTalleresInicio({
    talleres: [
      { inscripcion_id: 'i-1', taller: 'Matrimonios', edicion: 'Ene 2027', estado: 'aprobado', grupo: 'Grupo A', proxima_clase: '2026-12-10', hora: '19:30', companero: PERSONA },
      { inscripcion_id: 'i-2', taller: 'Finanzas', edicion: 'Feb 2027', estado: 'pendiente', grupo: null, proxima_clase: null, hora: null },
    ],
    certificados: [{ id: 'c-1', taller: 'Próximo Paso', fecha: '2026-12-01' }],
  })

  it('cada taller en curso con edición, grupo, estado y próxima clase; el certificado nuevo enlaza al certificado', () => {
    const { container } = pintar(hechos({ misTalleres: MIS_TALLERES }))

    const seccion = region('Mis talleres')
    const matrimonios = enlace(seccion, /Matrimonios/)
    expect(matrimonios).toHaveAttribute('href', '/talleres/mi-recorrido')
    expect(matrimonios).toHaveTextContent('Ene 2027 · Grupo A')
    expect(matrimonios).toHaveTextContent('Inscrito')
    expect(matrimonios).toHaveTextContent('Próxima clase: Jueves 10 dic · 7:30 pm')
    const finanzas = enlace(seccion, /Finanzas/)
    expect(finanzas).toHaveTextContent('Por aprobar')
    expect(finanzas).not.toHaveTextContent('Próxima clase')
    expect(enlace(seccion, /Certificado nuevo/)).toHaveAttribute('href', '/talleres/mi-recorrido/certificados/c-1')
    expect(enlace(seccion, /Certificado nuevo/)).toHaveTextContent('Próximo Paso')
    expect(enlace(region('Explorar'), /Talleres/)).toHaveAttribute('href', '/talleres/explorar')
    expect(container).not.toHaveTextContent(PERSONA)
  })

  it('sin talleres ni certificados no aparece', () => {
    pintar(hechos({}))
    expect(screen.queryByRole('region', { name: 'Mis talleres' })).toBeNull()
  })
})

describe('Líder de taller (S2)', () => {
  it('su grupo en «A tu cargo» con próxima clase y participantes; asistencias y reporte en «Para responder» a la página del grupo', () => {
    const talleresLidera = parseLiderazgoTalleres([GRUPO_RAW])
    const { container } = pintar(
      hechos({ talleresLidera, pendientes: { ...HECHOS_VACIOS.pendientes, asistenciasTaller: 2, reportesTallerSinEnviar: 1 } }),
    )

    const grupo = region(/Grupo de taller que lidero/)
    expect(grupo).toHaveTextContent('Grupo A')
    expect(grupo).toHaveTextContent('Matrimonios · Ene 2027')
    expect(grupo).toHaveTextContent('Próxima clase: Jueves 10 dic')
    expect(grupo).toHaveTextContent('12 participantes')
    expect(enlace(grupo, 'Ver grupo')).toHaveAttribute('href', '/talleres/matrimonios/e-1/g-1')

    const responder = region('Para responder')
    const asistencias = within(responder).getByRole('link', { name: /Asistencias de taller por pasar/ })
    expect(asistencias).toHaveAttribute('href', '/talleres/matrimonios/e-1/g-1')
    expect(asistencias).toHaveTextContent('2')
    expect(within(responder).getByRole('link', { name: /Reportes de taller sin enviar/ })).toHaveAttribute('href', '/talleres/matrimonios/e-1/g-1')
    expect(container).not.toHaveTextContent(PERSONA)
  })
})

describe('Coordinación de Talleres (S3)', () => {
  it('solo los conteos que no son cero, cada uno a su página de Talleres', () => {
    const resumen = parsePendientesTalleres({
      inscripciones_por_aprobar: 4,
      retiros_pendientes: 1,
      aprobados_sin_grupo: 3,
      ediciones_abiertas: 2,
      reportes_por_revisar: 0,
      por_taller: [{ taller_id: 't-1', taller_nombre: 'Matrimonios', participante: PERSONA }],
    })
    const { container } = pintar(
      hechos({
        pendientes: {
          ...HECHOS_VACIOS.pendientes,
          inscripcionesTaller: resumen?.inscripcionesPorAprobar ?? 0,
          retirosTaller: resumen?.retirosPendientes ?? 0,
          aprobadosSinGrupoTaller: resumen?.aprobadosSinGrupo ?? 0,
          edicionesAbiertasTaller: resumen?.edicionesAbiertas ?? 0,
          reportesTallerPorRevisar: resumen?.reportesPorRevisar ?? 0,
        },
      }),
    )

    const responder = region('Para responder')
    const hrefs = within(responder)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/talleres/pendientes?atencion=aprobar', '/talleres/pendientes?atencion=retiro', '/talleres/pendientes?atencion=sin-grupo', '/talleres?atencion=abiertas'])
    expect(within(responder).getByRole('link', { name: /Inscripciones de talleres por aprobar/ })).toHaveTextContent('4')
    expect(within(responder).queryByRole('link', { name: /Reportes de taller por revisar/ })).toBeNull()
    expect(container).not.toHaveTextContent(PERSONA)
  })

  it('los reportes por revisar van a la vista de grupos de Reportes', () => {
    pintar(hechos({ pendientes: { ...HECHOS_VACIOS.pendientes, reportesTallerPorRevisar: 5 } }))
    expect(within(region('Para responder')).getByRole('link', { name: /Reportes de taller por revisar/ })).toHaveAttribute('href', '/talleres/reportes?vista=grupos')
  })
})
