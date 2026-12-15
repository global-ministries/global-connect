/**
 * The time limit of every home source (lib/inicio/intentar.ts;
 * odd/tasks/legacy-screens-anti-ai.md S8, L12, L14): production edge logs
 * showed rpc/gdv_iglesia_salud reaching 3004 ms on a cold call, so the cap is
 * 5000 ms. A source answering within it is kept; one slower degrades to its
 * empty value and is logged «más de 5000 ms».
 */
import { intentar } from '@/lib/inicio/intentar'

const responderEn = <T,>(ms: number, valor: T) => () => new Promise<T>((resolver) => setTimeout(() => resolver(valor), ms))

describe('intentar: tiempo máximo de 5000 ms (S8)', () => {
  let consoleError: jest.SpyInstance

  beforeEach(() => {
    jest.useFakeTimers()
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    consoleError.mockRestore()
    jest.useRealTimers()
  })

  it('una fuente que responde a los 4000 ms se conserva', async () => {
    let resultado: string | undefined
    void intentar('gdv_iglesia_salud', responderEn(4000, 'datos'), 'vacio').then((r) => {
      resultado = r
    })

    await jest.advanceTimersByTimeAsync(4000)

    expect(resultado).toBe('datos')
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('una fuente que tarda más de 5000 ms queda vacía y se registra «más de 5000 ms»', async () => {
    let resultado: string | undefined
    void intentar('gdv_iglesia_salud', responderEn(6000, 'datos'), 'vacio').then((r) => {
      resultado = r
    })

    await jest.advanceTimersByTimeAsync(4999)
    expect(resultado).toBeUndefined()
    await jest.advanceTimersByTimeAsync(1)

    expect(resultado).toBe('vacio')
    expect(consoleError).toHaveBeenCalledTimes(1)
    expect(consoleError).toHaveBeenCalledWith('Inicio: no se pudo leer gdv_iglesia_salud:', 'más de 5000 ms')
  })
})
