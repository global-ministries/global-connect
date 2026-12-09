/**
 * Niños › Salón, the «Aquí» list (odd/tasks/ninos-checkin-pco.md, T5a, S11;
 * artboard design/ninos-checkin-pco/06-salon-celular.html, A, `.grp .row`):
 * one row per child at every width, the same surface as the Esperados and
 * Retirados lists (`ListaEstado`). The row shows the initials, the name, «3
 * años · código 4827 · desde 8:58» and the alerts (custody, allergies, needs,
 * diaper, food, photos, habits) in words, since the volunteer must read them
 * without opening anything. With the salón data the name is a button that
 * covers the row and opens the child sheet; the custody chip stays above it.
 * The caller's own child carries «Tu hijo está en este salón»
 * (odd/tasks/mis-hijos-unificado.md T4, S7), and a child whose parent was
 * called carries «Llamado: <motivo>» or, once answered, «Viene en camino» (T5, S6).
 */
import { ChevronRight } from 'lucide-react'

import { AvatarIniciales } from '@/components/grupos-vida/planner/avatar-iniciales'
import { BadgeSistema } from '@/components/ui/sistema-diseno'
import type { RestriccionCustodia } from '@/lib/platform/ninos/custodia'
import { horaEnCaracas } from '@/lib/platform/ninos/fecha'
import { textoMotivo, type LlamadosSalon } from '@/lib/platform/ninos/llamados'
import { alertasDeLista, edadOGrado, type FilaLista } from '@/lib/platform/ninos/salon'
import { cn } from '@/lib/utils'

import { ChipCustodia } from '../custodia/chip-custodia'
import { AlertaBadge } from './alerta-badge'

type Props = {
  readonly filas: readonly FilaLista[]
  /** The service date, for the age. */
  readonly fecha: string
  readonly custodia: Readonly<Record<string, readonly RestriccionCustodia[]>>
  /** Opens the child sheet; null without the salón data (no sheet). */
  readonly onAbrir: ((fila: FilaLista) => void) | null
  /** The caller's own children here (ninos_mis_hijos_en_salon). */
  readonly misHijos?: ReadonlySet<string>
  /** Today's open calls to the parents, by child (ninos_llamados_salon). */
  readonly llamados?: LlamadosSalon
}

const Mono = ({ children }: { readonly children: string }) => <span className="font-mono tabular-nums tracking-[-0.02em]">{children}</span>

export function ListaAqui({ filas, fecha, custodia, onAbrir, misHijos, llamados }: Props) {
  return (
    <ul aria-label="Niños presentes" className="divide-y divide-border/60 overflow-hidden rounded-md border border-border bg-card">
      {filas.map((f) => {
        const nombre = `${f.nombre} ${f.apellido}`
        const alertas = alertasDeLista(f)
        const restricciones = custodia[f.nino_id] ?? []
        const edad = edadOGrado(f, fecha)
        const esMio = misHijos?.has(f.nino_id) ?? false
        const llamado = llamados?.[f.nino_id]?.llamado ?? null
        return (
          <li
            key={f.nino_id}
            data-testid={`fila-${f.nino_id}`}
            className={cn(
              'relative flex min-h-16 items-start gap-3 px-4 py-2.5',
              onAbrir &&
                'transition-colors hover:bg-accent/50 active:bg-accent has-[[data-abrir]:focus-visible]:ring-2 has-[[data-abrir]:focus-visible]:ring-inset has-[[data-abrir]:focus-visible]:ring-brand',
            )}
          >
            <AvatarIniciales nombres={[nombre]} className="mt-0.5 size-10 text-sm" />
            <div className="min-w-0 flex-1">
              {onAbrir ? (
                <button
                  type="button"
                  data-abrir=""
                  aria-label={`Abrir ${nombre}`}
                  onClick={() => onAbrir(f)}
                  className="block max-w-full truncate text-left text-base font-semibold text-foreground outline-none after:absolute after:inset-0 after:content-['']"
                >
                  {nombre}
                </button>
              ) : (
                <p className="truncate text-base font-semibold text-foreground">{nombre}</p>
              )}
              <p className="text-[13px] text-muted-foreground">
                {edad && <>{edad} · </>}código <Mono>{f.codigo}</Mono> · desde <Mono>{horaEnCaracas(f.entrada_at)}</Mono>
              </p>
              {(esMio || llamado || alertas.length > 0 || f.habitos || restricciones.length > 0) && (
                <div className="relative z-10 mt-1.5 flex flex-wrap gap-1.5">
                  {llamado &&
                    (llamado.atendidoAt ? (
                      <BadgeSistema variante="success" tamaño="sm">
                        Viene en camino
                      </BadgeSistema>
                    ) : (
                      <BadgeSistema variante="warning" tamaño="sm">
                        Llamado: {textoMotivo(llamado.motivo)}
                      </BadgeSistema>
                    ))}
                  {esMio && (
                    <BadgeSistema variante="info" tamaño="sm">
                      Tu hijo está en este salón
                    </BadgeSistema>
                  )}
                  <ChipCustodia restricciones={restricciones} />
                  {alertas.map((a) => (
                    <AlertaBadge key={a.texto} alerta={a} />
                  ))}
                  {f.habitos && <p className="w-full text-[13px] text-muted-foreground">Hábitos: {f.habitos}</p>}
                </div>
              )}
            </div>
            {onAbrir && <ChevronRight aria-hidden="true" className="size-4 shrink-0 self-center text-muted-foreground" />}
          </li>
        )
      })}
    </ul>
  )
}
