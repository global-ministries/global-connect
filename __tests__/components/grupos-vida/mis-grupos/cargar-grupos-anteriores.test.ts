/**
 * «Qué fue de mi grupo anterior» (odd/tasks/gdv-lider-miembro.md T3, S4, S5):
 * one call to gdv_mis_grupos_anteriores, which answers from auth.uid() with
 * each past group's name, temporada, whether it still runs, whether it was
 * eliminado and its current Líderes' names (no contact).
 */
import { cargarGruposAnteriores } from '@/components/grupos-vida/mis-grupos/cargar-grupos-anteriores'

type Cliente = Parameters<typeof cargarGruposAnteriores>[0]

const cliente = (respuesta: unknown) => ({ rpc: jest.fn(() => Promise.resolve(respuesta)) })
const cargar = (c: { rpc: jest.Mock }) => cargarGruposAnteriores(c as unknown as Cliente)

describe('cargarGruposAnteriores', () => {
  it('una sola llamada; cada grupo con lo que fue de él y solo los nombres de sus líderes', async () => {
    const c = cliente({
      data: [
        { grupo_id: 'g-0', nombre: 'Adultos Centro', temporada: 'Temporada 2026-1', sigue_activo: true, eliminado: false, lideres: ['Ana Pérez', ' ', null] },
        { grupo_id: 'g-9', nombre: 'Jóvenes', temporada: null, sigue_activo: false, eliminado: true, lideres: null },
        { grupo_id: null, nombre: 'Sin id' },
        null,
      ],
      error: null,
    })

    await expect(cargar(c)).resolves.toEqual([
      { grupoId: 'g-0', nombre: 'Adultos Centro', temporada: 'Temporada 2026-1', sigueActivo: true, eliminado: false, lideres: ['Ana Pérez'] },
      { grupoId: 'g-9', nombre: 'Jóvenes', temporada: null, sigueActivo: false, eliminado: true, lideres: [] },
    ])
    expect(c.rpc).toHaveBeenCalledTimes(1)
    expect(c.rpc).toHaveBeenCalledWith('gdv_mis_grupos_anteriores')
  })

  it('si la RPC falla o lanza no hay nada que mostrar', async () => {
    await expect(cargar(cliente({ data: null, error: { message: 'x' } }))).resolves.toEqual([])
    const lanza = { rpc: jest.fn(() => Promise.reject(new Error('red caída'))) }
    await expect(cargar(lanza)).resolves.toEqual([])
  })
})
