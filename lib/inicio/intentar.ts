/**
 * How every source of the home degrades (odd/tasks/home-por-rol.md T2): one
 * read that fails, throws or takes longer than TIEMPO_MAXIMO_MS returns its
 * empty value and is logged; the others are kept. Shared by
 * cargarHechosInicio and the copiloto's blocks (lib/copiloto/cargar.ts).
 * sinRomper is the same degradation for a whole loader the page awaits
 * (odd/tasks/copiloto.md T4): no time-out of its own, its sources have theirs.
 */
const TIEMPO_MAXIMO_MS = 3000

/** A `.catch` that logs the failed read and returns `vacio`. */
export function sinRomper<T>(fuente: string, vacio: T): (error: unknown) => T {
  return (error) => {
    console.error(`Inicio: no se pudo leer ${fuente}:`, error instanceof Error ? error.message : error)
    return vacio
  }
}

/** Runs one source; on error, throw or time-out returns `vacio`. */
export async function intentar<T>(fuente: string, leer: () => PromiseLike<T>, vacio: T): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined
  const limite = new Promise<never>((_, rechazar) => {
    reloj = setTimeout(() => rechazar(new Error(`más de ${TIEMPO_MAXIMO_MS} ms`)), TIEMPO_MAXIMO_MS)
  })
  try {
    return await Promise.race([leer(), limite])
  } catch (error) {
    return sinRomper(fuente, vacio)(error)
  } finally {
    clearTimeout(reloj)
  }
}
