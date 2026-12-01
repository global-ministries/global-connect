'use client'

/**
 * «Cada cuánto se espera un 1 a 1» (odd/tasks/uno-a-uno.md, T13d-4, S13.16,
 * S13.23; artboard design/uno-a-uno-acuerdos/20-configuracion-admin-escritorio.html).
 *
 * The general value and, per active dirección, «Usa el general» or its own
 * number, both 7 to 365 (DIAS_ESPERADOS, the database's limits). A field shows
 * its error once it was left or a save was tried; an invalid form never calls
 * guardarConfiguracion. «Guardar» sends every dirección, «Usa el general» as
 * null, then reloads the route. Changes live in the sticky save bar of the
 * edit forms (BarraGuardar, docs/design-system/patterns.md#forms).
 */
import { useId, useState, type FormEvent, type ReactElement } from 'react'
import { Info } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { guardarConfiguracion } from '@/app/(auth)/mis-uno-a-uno/actions'
import { ControlSegmentado } from '@/components/ui/control-segmentado'
import { InputSistema, TarjetaSistema } from '@/components/ui/sistema-diseno'
import { BarraGuardar } from '@/components/users/editar/barra-guardar'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { DIAS_ESPERADOS, diasValidos, type ConfiguracionUnoAUno } from '@/lib/uno-a-uno/configuracion'

type Modo = 'general' | 'propio'

interface ValorDireccion {
  readonly modo: Modo
  readonly dias: string
}

interface Valores {
  readonly general: string
  readonly direcciones: Readonly<Record<string, ValorDireccion>>
}

const MODOS = [
  { valor: 'general', etiqueta: 'Usa el general' },
  { valor: 'propio', etiqueta: 'Propio' },
] as const

const MENSAJE_ERROR = `Escribe un número entre ${DIAS_ESPERADOS.minimo} y ${DIAS_ESPERADOS.maximo}.`
const GENERAL = 'general'

/** The typed text as days, or null when it is not a whole number within the limits. */
function diasDeTexto(valor: string): number | null {
  const limpio = valor.trim()
  return /^\d+$/.test(limpio) ? diasValidos(Number(limpio)) : null
}

function valoresDe(configuracion: ConfiguracionUnoAUno): Valores {
  return {
    general: String(configuracion.dias),
    direcciones: Object.fromEntries(
      configuracion.direcciones.map((d) => [
        d.direccionId,
        d.dias === null ? { modo: 'general' as const, dias: '' } : { modo: 'propio' as const, dias: String(d.dias) },
      ]),
    ),
  }
}

/** The fields (GENERAL or a direccionId) whose value is invalid. */
function camposInvalidos(valores: Valores): string[] {
  const invalidos = diasDeTexto(valores.general) === null ? [GENERAL] : []
  for (const [id, valor] of Object.entries(valores.direcciones)) {
    if (valor.modo === 'propio' && diasDeTexto(valor.dias) === null) invalidos.push(id)
  }
  return invalidos
}

function contarCambios(base: Valores, valores: Valores): number {
  let cambios = base.general.trim() === valores.general.trim() ? 0 : 1
  for (const [id, valor] of Object.entries(valores.direcciones)) {
    const antes = base.direcciones[id]
    if (!antes || antes.modo !== valor.modo || (valor.modo === 'propio' && antes.dias.trim() !== valor.dias.trim())) cambios++
  }
  return cambios
}

export interface FrecuenciaUnoAUnoProps {
  readonly configuracion: ConfiguracionUnoAUno
}

export function FrecuenciaUnoAUno({ configuracion }: FrecuenciaUnoAUnoProps): ReactElement {
  const router = useRouter()
  const toast = useNotificaciones()
  const [base, setBase] = useState(() => valoresDe(configuracion))
  const [valores, setValores] = useState(base)
  const [tocados, setTocados] = useState<ReadonlySet<string>>(() => new Set())
  const [intento, setIntento] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const idTitulo = useId()
  const idGeneral = useId()
  const idAyuda = useId()
  const idLimite = useId()

  const invalidos = camposInvalidos(valores)
  const cambios = contarCambios(base, valores)
  const errorDe = (campo: string) => ((intento || tocados.has(campo)) && invalidos.includes(campo) ? MENSAJE_ERROR : undefined)
  const tocar = (campo: string) => setTocados((actual) => new Set(actual).add(campo))
  const diasGenerales = diasDeTexto(valores.general) ?? diasDeTexto(base.general) ?? DIAS_ESPERADOS.porDefecto

  function cambiarDireccion(id: string, cambio: Partial<ValorDireccion>): void {
    setValores((actual) => {
      const previo = actual.direcciones[id] ?? { modo: 'general', dias: '' }
      const siguiente = { ...previo, ...cambio }
      // «Propio» starts from the general value when the dirección had none.
      if (cambio.modo === 'propio' && !siguiente.dias.trim()) siguiente.dias = actual.general
      return { ...actual, direcciones: { ...actual.direcciones, [id]: siguiente } }
    })
  }

  function cancelar(): void {
    setValores(base)
    setTocados(new Set())
    setIntento(false)
  }

  async function guardar(): Promise<void> {
    if (guardando) return
    setIntento(true)
    if (invalidos.length > 0) return
    setGuardando(true)
    const enviados = valores
    const r = await guardarConfiguracion({
      dias: diasDeTexto(enviados.general) as number,
      direcciones: configuracion.direcciones.map((d) => {
        const valor = enviados.direcciones[d.direccionId]
        return { direccionId: d.direccionId, dias: valor?.modo === 'propio' ? diasDeTexto(valor.dias) : null }
      }),
    })
    setGuardando(false)
    if (!r.ok) {
      toast.error(r.message)
      return
    }
    setBase(enviados)
    setTocados(new Set())
    setIntento(false)
    toast.success('Guardamos cada cuánto se espera un 1 a 1.')
    router.refresh()
  }

  function enviar(evento: FormEvent<HTMLFormElement>): void {
    evento.preventDefault()
    void guardar()
  }

  const errorGeneral = errorDe(GENERAL)
  return (
    <section aria-labelledby={idTitulo} className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 max-md:px-1">
        <h2 id={idTitulo} className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">
          Cada cuánto se espera un 1 a 1
        </h2>
        <span className="text-[13px] text-muted-foreground max-md:hidden">Se usa en Mis 1 a 1 y en Supervisión</span>
      </div>
      <form noValidate onSubmit={enviar} aria-labelledby={idTitulo} className="grid gap-3">
        <TarjetaSistema className="p-0">
          <div className="grid gap-4 px-4 py-4 sm:px-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-6">
            <div className="min-w-0">
              <label htmlFor={idGeneral} className="block text-[15px] font-semibold text-foreground">
                Para todos
              </label>
              <p id={idAyuda} className="mt-1 text-sm text-muted-foreground">
                Con este número, se espera que cada líder haga al menos un 1 a 1 cada {diasGenerales} días, con personas
                distintas. Lo usan los indicadores de Mis 1 a 1 y de Supervisión.
              </p>
            </div>
            <div className="grid w-48 gap-1.5 md:justify-items-end">
              <InputSistema
                id={idGeneral}
                type="number"
                inputMode="numeric"
                min={DIAS_ESPERADOS.minimo}
                max={DIAS_ESPERADOS.maximo}
                value={valores.general}
                error={errorGeneral}
                aria-describedby={[idAyuda, idLimite, errorGeneral ? `${idGeneral}-error` : null].filter(Boolean).join(' ')}
                accesorio={<span className="text-sm text-muted-foreground">días</span>}
                className="text-right font-mono tabular-nums"
                onChange={(e) => setValores((actual) => ({ ...actual, general: e.target.value }))}
                onBlur={() => tocar(GENERAL)}
              />
              <p id={idLimite} className="text-xs text-muted-foreground">
                Entre {DIAS_ESPERADOS.minimo} y {DIAS_ESPERADOS.maximo} · por defecto {DIAS_ESPERADOS.porDefecto}
              </p>
            </div>
          </div>

          <div className="border-t border-border/60 px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Por dirección (opcional)</h3>
              <span className="text-[13px] text-muted-foreground">
                Su número reemplaza al general para quienes lideran en esa dirección
              </span>
            </div>
            {configuracion.direcciones.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">No hay direcciones activas de Dream Team.</p>
            ) : (
              <ul className="mt-2">
                {configuracion.direcciones.map((d) => {
                  const valor = valores.direcciones[d.direccionId] ?? { modo: 'general' as const, dias: '' }
                  const idNombre = `${idTitulo}-${d.direccionId}`
                  return (
                    <li
                      key={d.direccionId}
                      aria-labelledby={idNombre}
                      className="grid gap-3 border-t border-border/60 py-3 first:border-t-0 md:min-h-16 md:grid-cols-[minmax(0,1fr)_auto_12rem] md:items-center md:gap-4"
                    >
                      <span id={idNombre} className="min-w-0 truncate text-[15px] font-semibold text-foreground">
                        {d.direccion}
                      </span>
                      <ControlSegmentado
                        opciones={MODOS}
                        valor={valor.modo}
                        onCambio={(modo) => cambiarDireccion(d.direccionId, { modo })}
                        etiqueta={`${d.direccion}: valor`}
                        className="justify-self-start"
                      />
                      <div className="md:justify-self-end">
                        {valor.modo === 'general' ? (
                          <span className="text-sm text-muted-foreground">
                            <span className="font-mono tabular-nums text-foreground">{diasGenerales}</span> días
                          </span>
                        ) : (
                          <div className="w-48">
                            <InputSistema
                              type="number"
                              inputMode="numeric"
                              min={DIAS_ESPERADOS.minimo}
                              max={DIAS_ESPERADOS.maximo}
                              aria-label={`Días para ${d.direccion}`}
                              value={valor.dias}
                              error={errorDe(d.direccionId)}
                              accesorio={<span className="text-sm text-muted-foreground">días</span>}
                              className="text-right font-mono tabular-nums"
                              onChange={(e) => cambiarDireccion(d.direccionId, { dias: e.target.value })}
                              onBlur={() => tocar(d.direccionId)}
                            />
                          </div>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="mt-2 flex items-start gap-2 text-[13px] text-muted-foreground">
              <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              Si alguien lidera en dos direcciones, se usa el número menor.
            </p>
          </div>
        </TarjetaSistema>
        <BarraGuardar
          cambios={cambios}
          errores={intento ? invalidos.length : 0}
          guardando={guardando}
          onCancelar={cancelar}
          onGuardar={() => void guardar()}
        />
      </form>
    </section>
  )
}
