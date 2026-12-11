/**
 * «Explorar» (design/home-por-rol; odd/tasks/home-por-rol.md S15): only what
 * the person can still add. Talleres for everyone, with how many have open
 * enrollment for them (registering children is the children question,
 * odd/tasks/mis-hijos-unificado.md S1). Always last; the tiles come from
 * decidirSecciones.
 *
 * Recién llegados (odd/tasks/recien-llegados.md T3; S1, S5, S6): «Grupo de
 * Vida» and «Quiero servir» arrive as nodes (TileInteres, a client island the
 * page builds, as «Mis hijos»), each opening its form in a panel; a tile
 * whose node did not arrive is left out. «Quiero servir» without Próximo
 * Paso links there; the Talleres tile names Próximo Paso first to whoever has
 * not done it, then the open count.
 */
import type { ReactElement, ReactNode } from 'react'
import Link from 'next/link'

import type { TileExplorar } from '@/lib/inicio/decidir-secciones'
import { cn } from '@/lib/utils'

import { CLASE_TILE, EncabezadoSeccion, IconoTile } from './partes-inicio'
import { TILES } from './textos-inicio'

type Props = {
  readonly tiles: TileExplorar[]
  /** Alone on its desktop row: one row of four instead of a 2×2 block. */
  readonly ancha: boolean
  /** Talleres with open enrollment for the person; null or undefined when unknown. */
  readonly talleresAbiertos?: number | null
  /** S6: the Talleres tile suggests Próximo Paso first. */
  readonly proximoPasoSugerido?: boolean
  /** The «Grupo de Vida» and «Quiero servir» tiles (TileInteres), built by the page. */
  readonly interes?: TilesInteres
  readonly className?: string
}

export type TilesInteres = Partial<Record<'grupo-vida' | 'servir', ReactNode>>

function detalle(tile: TileExplorar, talleresAbiertos: number | null | undefined, proximoPasoSugerido: boolean): ReactNode {
  if (tile !== 'talleres') return TILES[tile].detalle
  const abiertos =
    talleresAbiertos && talleresAbiertos > 0 ? (
      <>
        <span className="font-mono tabular-nums">{talleresAbiertos}</span> con inscripción abierta
      </>
    ) : (
      TILES.talleres.detalle
    )
  if (!proximoPasoSugerido) return abiertos
  return (
    <>
      <span className="block font-medium text-brand-text">Sugerido: Próximo Paso</span>
      <span className="block">{abiertos}</span>
    </>
  )
}

export function SeccionExplorar({ tiles, ancha, talleresAbiertos, proximoPasoSugerido = false, interes = {}, className }: Props): ReactElement {
  return (
    <section aria-labelledby="inicio-explorar" className={className}>
      <EncabezadoSeccion id="inicio-explorar" titulo="Explorar" />
      <ul aria-labelledby="inicio-explorar" className={cn('grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2.5 md:gap-3', ancha && 'lg:grid-cols-[repeat(4,minmax(0,1fr))]')}>
        {tiles.map((tile) => {
          if (tile === 'grupo-vida' || tile === 'servir') {
            return (
              interes[tile] && (
                <li key={tile} className="min-w-0">
                  {interes[tile]}
                </li>
              )
            )
          }
          const t = TILES[tile]
          return (
            <li key={tile} className="min-w-0">
              <Link href={t.href} className={CLASE_TILE}>
                <IconoTile icono={t.icono} />
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-tight text-foreground">{t.titulo}</span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">{detalle(tile, talleresAbiertos, proximoPasoSugerido)}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
