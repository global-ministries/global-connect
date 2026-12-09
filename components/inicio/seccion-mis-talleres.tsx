/**
 * «Mis talleres» (odd/tasks/talleres-rol.md S1): the person's talleres in
 * progress, from talleres_mis_talleres_inicio, each with its edición, grupo,
 * estado and próxima clase, and a «Certificado nuevo» row per certificate of
 * the last 30 days, linking to it. Rows as the other inset lists of the home
 * (lista-filas); the heading links to Mi recorrido. No other person's name.
 *
 * Server-safe: no hooks, no handlers.
 */
import type { ReactElement, ReactNode } from 'react'
import Link from 'next/link'
import { Award, ChevronRight, GraduationCap, type LucideIcon } from 'lucide-react'

import { PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import type { CertificadoNuevoTaller, MiTallerEnCurso } from '@/lib/platform/talleres/inicio'
import { rutaCertificado, rutaMiRecorrido } from '@/lib/platform/talleres/rutas'

import { CLASE_LINEA_FILA, CLASE_LISTA_INSET, EncabezadoSeccion, EnlaceSeccion, IconoTile, Numero } from './partes-inicio'
import { fechaCorta, hora12 } from './textos-inicio'

const ESTADOS: Record<string, { etiqueta: string; tono: TonoEstado }> = {
  aprobado: { etiqueta: 'Inscrito', tono: 'success' },
  pendiente: { etiqueta: 'Por aprobar', tono: 'warning' },
}

function Fila({ href, icono, titulo, children }: { readonly href: string; readonly icono: LucideIcon; readonly titulo: string; readonly children: ReactNode }): ReactElement {
  return (
    <li className={CLASE_LINEA_FILA}>
      <Link
        href={href}
        className="focus-ring flex min-h-16 min-w-0 items-center gap-3 px-3.5 py-2.5 touch-manipulation transition-colors active:bg-accent md:hover:bg-accent/60"
      >
        <IconoTile icono={icono} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-foreground">{titulo}</span>
          {children}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  )
}

const CLASE_DETALLE = 'mt-0.5 block truncate text-[13px] text-muted-foreground'

export function SeccionMisTalleres({
  talleres,
  certificados,
  className,
}: {
  readonly talleres: readonly MiTallerEnCurso[]
  readonly certificados: readonly CertificadoNuevoTaller[]
  readonly className?: string
}): ReactElement {
  const id = 'inicio-mis-talleres'
  return (
    <section aria-labelledby={id} className={className}>
      <EncabezadoSeccion id={id} titulo="Mis talleres">
        <EnlaceSeccion href={rutaMiRecorrido()}>Mi recorrido</EnlaceSeccion>
      </EncabezadoSeccion>
      <ul aria-labelledby={id} className={CLASE_LISTA_INSET}>
        {talleres.map((t) => {
          const estado = t.estado ? ESTADOS[t.estado] : undefined
          const detalle = [t.edicion, t.grupo].filter(Boolean).join(' · ')
          return (
            <Fila key={t.inscripcionId} href={rutaMiRecorrido()} icono={GraduationCap} titulo={t.taller ?? 'Taller'}>
              {detalle && <span className={CLASE_DETALLE}>{detalle}</span>}
              {t.proximaClase && (
                <span className={CLASE_DETALLE}>
                  Próxima clase: {fechaCorta(t.proximaClase)}
                  {t.hora && (
                    <>
                      {' · '}
                      <Numero>{hora12(t.hora)}</Numero>
                    </>
                  )}
                </span>
              )}
              {estado && <PuntoEstado tono={estado.tono} etiqueta={estado.etiqueta} className="mt-1" />}
            </Fila>
          )
        })}
        {certificados.map((c) => (
          <Fila key={c.id} href={rutaCertificado(c.id)} icono={Award} titulo="Certificado nuevo">
            <span className={CLASE_DETALLE}>{[c.taller, c.fecha && fechaCorta(c.fecha)].filter(Boolean).join(' · ')}</span>
          </Fila>
        ))}
      </ul>
    </section>
  )
}
