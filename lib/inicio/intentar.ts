/**
 * How every source of the home degrades (odd/tasks/home-por-rol.md T2): one
 * read that fails, throws or takes longer than TIEMPO_MAXIMO_MS returns its
 * empty value and is logged; the others are kept. Shared by
 * cargarHechosInicio, the copiloto's blocks (lib/copiloto/cargar.ts) and,
 * through lib/inicio/cargar-grupos-miembro.ts, the group cards, the group
 * birthdays and the talleres count (S19 b: one cap for the whole home).
 * sinRomper is the same degradation for a whole loader the page awaits
 * (odd/tasks/copiloto.md T4): no time-out of its own, its sources have theirs.
 *
 * 5000 ms, not 3000 (odd/tasks/legacy-screens-anti-ai.md S8, L12): production
 * edge logs showed rpc/gdv_iglesia_salud reaching 3004 ms on a cold call, so
 * the 3 s cap cut it and the home said «No pudimos leer: Grupos de Vida». A
 * cold call still fits; a broken source still degrades.
 */
const TIEMPO_MAXIMO_MS = 5000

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
