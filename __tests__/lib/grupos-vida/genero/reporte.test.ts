/**
 * «Personas en un grupo que no corresponde» (T5, S5, S7): the reader of
 * gdv_genero_no_coincide() (supabase/migrations/20261208500000), the loader
 * with the session client and the grouping by group for the page.
 */
import { agruparPorGrupo, cargarReporteGenero, leerReporteGenero, type CasoGenero } from '@/lib/grupos-vida/genero/reporte'

const fila = (parcial: Record<string, unknown> = {}) => ({
  grupo_id: 'g1',
  grupo: 'Mujeres +36 - 1',
  segmento_id: 's1',
  segmento: 'Mujeres +36',
  segmento_genero: 'mujeres',
  campus: 'Cabudare',
  usuario_id: 'u1',
  nombre: 'Juan',
  apellido: 'Pérez',
  genero: 'Masculino',
  rol: 'Miembro',
  ...parcial,
})

const caso = (parcial: Partial<CasoGenero> = {}): CasoGenero => ({
  grupoId: 'g1',
  grupo: 'Mujeres +36 - 1',
  segmentoId: 's1',
  segmento: 'Mujeres +36',
  segmentoGenero: 'mujeres',
  campus: 'Cabudare',
  usuarioId: 'u1',
  nombre: 'Juan',
  apellido: 'Pérez',
  genero: 'Masculino',
  rol: 'Miembro',
  ...parcial,
})

describe('leerReporteGenero', () => {
  it('reads the alcance and every caso', () => {
    expect(leerReporteGenero({ alcance: 'iglesia', casos: [fila(), fila({ usuario_id: 'u2', campus: null, rol: 'Líder' })] })).toEqual({
      alcance: 'iglesia',
      casos: [caso(), caso({ usuarioId: 'u2', campus: null, rol: 'Líder' })],
    })
  })

  it('drops a caso without group, person or segment gender', () => {
    const r = leerReporteGenero({ alcance: 'iglesia', casos: [fila({ grupo_id: null }), fila({ usuario_id: '' }), fila({ segmento_genero: 'otro' }), fila()] })
    expect(r?.casos.map((c) => c.usuarioId)).toEqual(['u1'])
  })

  it('is null when the answer is not the payload', () => {
    expect(leerReporteGenero(null)).toBeNull()
    expect(leerReporteGenero({ casos: [] })).toBeNull()
    expect(leerReporteGenero({ alcance: 'iglesia', casos: null })).toBeNull()
  })
})

describe('cargarReporteGenero', () => {
  const cliente = (respuesta: { data: unknown; error: { code?: string; message?: string } | null }) => ({ rpc: jest.fn().mockResolvedValue(respuesta) })

  it('calls gdv_genero_no_coincide without arguments', async () => {
    const c = cliente({ data: { alcance: 'director_general', casos: [fila()] }, error: null })
    expect(await cargarReporteGenero(c)).toEqual({ tipo: 'listo', reporte: { alcance: 'director_general', casos: [caso()] } })
    expect(c.rpc).toHaveBeenCalledWith('gdv_genero_no_coincide')
  })

  it('sin_acceso on 42501, an error otherwise', async () => {
    expect(await cargarReporteGenero(cliente({ data: null, error: { code: '42501', message: 'sin_autoridad' } }))).toEqual({ tipo: 'sin_acceso' })
    const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await cargarReporteGenero(cliente({ data: null, error: { code: 'XX000', message: 'boom' } }))).toEqual({
      tipo: 'error',
      mensaje: 'No se pudo cargar la lista. Recarga la página.',
    })
    expect(await cargarReporteGenero(cliente({ data: { nada: true }, error: null }))).toEqual({
      tipo: 'error',
      mensaje: 'No se pudo cargar la lista. Recarga la página.',
    })
    consola.mockRestore()
  })
})

describe('agruparPorGrupo', () => {
  it('one entry per group in the payload order, with its people', () => {
    const grupos = agruparPorGrupo([caso(), caso({ usuarioId: 'u2' }), caso({ grupoId: 'g2', grupo: 'Hombres - 1', segmentoGenero: 'hombres', usuarioId: 'u3' })])
    expect(grupos.map((g) => [g.grupoId, g.grupo, g.personas.map((p) => p.usuarioId)])).toEqual([
      ['g1', 'Mujeres +36 - 1', ['u1', 'u2']],
      ['g2', 'Hombres - 1', ['u3']],
    ])
    expect(grupos[0]).toMatchObject({ segmento: 'Mujeres +36', segmentoGenero: 'mujeres', campus: 'Cabudare' })
  })
})
