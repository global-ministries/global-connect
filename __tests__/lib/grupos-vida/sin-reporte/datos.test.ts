/**
 * Reader of gdv_grupos_sin_reporte (odd/tasks/recesos-y-temporadas.md T6, S6;
 * supabase/migrations/20261208490000_gdv_grupos_sin_reporte.sql): the RPC's
 * payload to the page's list. Every person is fictitious.
 */
import { leerGruposSinReporte, RUTA_GRUPOS_SIN_REPORTE } from '@/lib/grupos-vida/sin-reporte/datos'

const G1 = 'a0000000-0000-4000-8000-000000000001'
const G2 = 'a0000000-0000-4000-8000-000000000002'
const L1 = 'b0000000-0000-4000-8000-000000000001'

const PAYLOAD = {
  alcance: 'iglesia',
  semana: '2026-11-30',
  grupos: [
    {
      grupo_id: G1,
      nombre: 'Matrimonios 5',
      segmento: 'Matrimonios',
      campus: 'Barquisimeto',
      lideres: [{ id: L1, nombre: 'Ana Pérez', telefono: '04141234567' }],
      ultimo_reporte: '2026-11-22',
      semanas_sin_reporte: 2,
      semanas_activo: 4,
    },
    { grupo_id: G2, nombre: 'Jóvenes 2', segmento: 'Jóvenes', campus: null, lideres: [], ultimo_reporte: null, semanas_sin_reporte: 1, semanas_activo: 1 },
  ],
}

describe('leerGruposSinReporte', () => {
  it('maps the week, the window and each group with its leaders, last report and weeks', () => {
    expect(leerGruposSinReporte(PAYLOAD)).toEqual({
      semana: '2026-11-30',
      grupos: [
        {
          id: G1,
          nombre: 'Matrimonios 5',
          segmento: 'Matrimonios',
          campus: 'Barquisimeto',
          lideres: [{ id: L1, nombre: 'Ana Pérez', telefono: '04141234567' }],
          ultimoReporte: '2026-11-22',
          semanasSinReporte: 2,
          semanasActivo: 4,
        },
        { id: G2, nombre: 'Jóvenes 2', segmento: 'Jóvenes', campus: null, lideres: [], ultimoReporte: null, semanasSinReporte: 1, semanasActivo: 1 },
      ],
    })
  })

  it('an empty list is a valid answer (every group reported)', () => {
    expect(leerGruposSinReporte({ alcance: 'director_etapa', semana: '2026-11-30', grupos: [] })).toEqual({ semana: '2026-11-30', grupos: [] })
  })

  it('drops a group without id, name or counts and a leader without id or name', () => {
    const r = leerGruposSinReporte({
      ...PAYLOAD,
      grupos: [
        { ...PAYLOAD.grupos[0], lideres: [{ id: L1, nombre: 'Ana Pérez', telefono: null }, { id: null, nombre: 'X' }, { id: L1 }] },
        { ...PAYLOAD.grupos[1], grupo_id: null },
        { ...PAYLOAD.grupos[1], semanas_sin_reporte: 'dos' },
      ],
    })
    expect(r?.grupos.map((g) => [g.id, g.lideres])).toEqual([[G1, [{ id: L1, nombre: 'Ana Pérez', telefono: null }]]])
  })

  it('reads a payload without the list as null (the page shows its error)', () => {
    expect(leerGruposSinReporte(null)).toBeNull()
    expect(leerGruposSinReporte({ alcance: 'iglesia', semana: '2026-11-30' })).toBeNull()
    expect(leerGruposSinReporte([])).toBeNull()
  })

  it('the page lives under the reportes of Grupos de Vida', () => {
    expect(RUTA_GRUPOS_SIN_REPORTE).toBe('/grupos-vida/reportes/sin-reporte')
  })
})
