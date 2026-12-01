'use client'

/**
 * «Línea directa del pastor» (odd/tasks/uno-a-uno.md, T13d-4, S13.17, S13.20;
 * artboard design/uno-a-uno-acuerdos/20-configuracion-admin-escritorio.html).
 *
 * The admin chooses the pastor (?pastor=, the page reads his line) and adjusts
 * it person by person through ajustarLineaPastor: «Quitar» (false), «Volver a
 * incluir» (true), «Agregar» (true) and «Volver a la regla» (null for every
 * adjusted person: the added ones leave, the removed ones come back). Each
 * change is saved at once and reloads the route. The people search is the one
 * of «Fusionar personas» (buscarPersonasParaFusion: personas_fusion_buscar,
 * admin or pastor). The database refuses the pastor and his spouse.
 */
import { useEffect, useId, useRef, useState, type ReactElement } from 'react'
import { Info, Plus, RotateCcw, Search, UserRound } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'

import { ajustarLineaPastor } from '@/app/(auth)/mis-uno-a-uno/actions'
import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { BadgeSistema, BotonSistema, InputSistema, SelectSistema, TarjetaSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { buscarPersonasParaFusion } from '@/lib/actions/personas-fusionar.actions'
import type { PersonaFusionBuscada } from '@/lib/platform/personas/fusion'
import type { PersonaLineaPastor } from '@/lib/uno-a-uno/configuracion'
import { nombresDe, type PersonaUnoAUno } from '@/lib/uno-a-uno/vista'

const MIN_QUERY = 2
const DEBOUNCE_MS = 300
const REGLA = 'regla'

const nombreDe = (p: Pick<PersonaUnoAUno, 'nombre' | 'apellido'>) => nombresDe([p])

/** The row grid: one line from md (persona · por qué · origen · acción), stacked with the action on the right below. */
const COLUMNAS = 'md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.6fr)_10rem_11rem]'
const FILA = `grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-border/60 px-4 py-3 sm:px-5 md:min-h-16 md:py-2 ${COLUMNAS}`
const CELDA_FILA = 'max-md:col-start-1'
const ACCION_FILA = 'justify-self-end max-md:col-start-2 max-md:row-span-3 max-md:row-start-1'

interface Cambio {
  readonly personaId: string
  readonly incluido: boolean | null
}

interface FilaLineaProps {
  readonly persona: PersonaLineaPastor
  readonly etiqueta: string
  readonly accion: ReactElement
}

function FilaLinea({ persona, etiqueta, accion }: FilaLineaProps): ReactElement {
  const idNombre = useId()
  const apagada = !persona.incluido
  return (
    <li aria-labelledby={idNombre} className={FILA}>
      <span id={idNombre} className={`min-w-0 truncate text-[15px] font-semibold ${apagada ? 'text-muted-foreground' : 'text-foreground'}`}>
        {nombreDe(persona)}
      </span>
      {/* «Por qué está» wraps: someone with several roles has a long one that must be read whole. */}
      <span className={`${CELDA_FILA} min-w-0 text-sm [overflow-wrap:anywhere] ${apagada ? 'text-muted-foreground' : 'text-foreground'}`}>
        {persona.contexto ?? '—'}
      </span>
      <span className={CELDA_FILA}>
        <BadgeSistema tamaño="sm" variante={persona.origen === 'agregado' ? 'info' : 'default'}>
          {etiqueta}
        </BadgeSistema>
      </span>
      <span className={ACCION_FILA}>{accion}</span>
    </li>
  )
}

export interface LineaPastorProps {
  readonly pastores: readonly PersonaUnoAUno[]
  readonly pastorId: string | null
  /** uno_a_uno_linea_pastor_leer of pastorId, the removed people included. */
  readonly linea: readonly PersonaLineaPastor[]
  /** The line could not be read. */
  readonly errorLinea: boolean
}

export function LineaPastor({ pastores, pastorId, linea, errorLinea }: LineaPastorProps): ReactElement {
  const router = useRouter()
  const pathname = usePathname()
  const toast = useNotificaciones()
  const [trabajando, setTrabajando] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [resultados, setResultados] = useState<readonly PersonaFusionBuscada[]>([])
  const [buscando, setBuscando] = useState(false)
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null)
  const seq = useRef(0)
  const idTitulo = useId()

  const q = query.trim()
  const consultaValida = q.length >= MIN_QUERY

  useEffect(() => {
    const actual = ++seq.current
    if (!consultaValida) return
    const timer = setTimeout(() => {
      setBuscando(true)
      void buscarPersonasParaFusion(q).then((r) => {
        if (actual !== seq.current) return
        setBuscando(false)
        setResultados(r.ok ? r.data : [])
        setErrorBusqueda(r.ok ? null : r.error)
      })
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [q, consultaValida])

  const pastor = pastores.find((p) => p.id === pastorId) ?? null
  const nombrePastor = pastor ? nombreDe(pastor) : ''
  const incluidos = linea.filter((p) => p.incluido)
  const quitados = linea.filter((p) => !p.incluido)
  const ajustados = linea.filter((p) => p.origen === 'agregado' || !p.incluido)
  const enLinea = new Set(incluidos.map((p) => p.personaId))
  const ofrecidos = consultaValida ? resultados.filter((p) => p.id !== pastorId && !enLinea.has(p.id)) : []

  async function ajustar(clave: string, cambios: readonly Cambio[], exito: string): Promise<boolean> {
    if (!pastorId || trabajando || cambios.length === 0) return false
    setTrabajando(clave)
    let hechos = 0
    let error: string | null = null
    for (const cambio of cambios) {
      const r = await ajustarLineaPastor({ pastorId, ...cambio })
      if (!r.ok) {
        error = r.message
        break
      }
      hechos++
    }
    setTrabajando(null)
    if (hechos > 0) router.refresh()
    if (error) {
      toast.error(error)
      return false
    }
    toast.success(exito)
    return true
  }

  async function agregar(persona: PersonaFusionBuscada): Promise<void> {
    const nombre = nombreDe(persona)
    const ok = await ajustar(persona.id, [{ personaId: persona.id, incluido: true }], `Agregaste a ${nombre} a la línea directa.`)
    if (ok) {
      setQuery('')
      setResultados([])
    }
  }

  const ocupado = trabajando !== null
  const titulo = (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 max-md:px-1">
      <h2 id={idTitulo} className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">
        Línea directa del pastor
      </h2>
      <span className="text-[13px] text-muted-foreground max-md:hidden">Los cambios de esta lista se guardan al momento</span>
    </div>
  )

  if (pastores.length === 0) {
    return (
      <section aria-labelledby={idTitulo} className="grid gap-3">
        {titulo}
        <TarjetaSistema className="p-0">
          <EstadoVacioSistema
            icono={UserRound}
            titulo="Nadie tiene el rol de pastor"
            subtitulo="Dale el rol de pastor a alguien en Usuarios para elegir su línea directa."
          />
        </TarjetaSistema>
      </section>
    )
  }

  return (
    <section aria-labelledby={idTitulo} className="grid gap-3">
      {titulo}
      <TarjetaSistema className="p-0">
        <div className="grid gap-3 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="w-full sm:w-72">
              <SelectSistema
                label="Pastor"
                opciones={pastores.map((p) => ({ valor: p.id, etiqueta: nombreDe(p) }))}
                value={pastorId ?? ''}
                disabled={ocupado}
                onValueChange={(id) => router.replace(`${pathname}?pastor=${encodeURIComponent(id)}`, { scroll: false })}
              />
            </div>
            <div className="grid gap-1 sm:justify-items-end">
              <BotonSistema
                type="button"
                variante="outline"
                tamaño="sm"
                icono={RotateCcw}
                disabled={ajustados.length === 0 || ocupado || errorLinea}
                cargando={trabajando === REGLA}
                onClick={() =>
                  void ajustar(
                    REGLA,
                    ajustados.map((p) => ({ personaId: p.personaId, incluido: null })),
                    `La línea directa de ${nombrePastor} volvió a la regla.`,
                  )
                }
              >
                Volver a la regla
              </BotonSistema>
              <span className="text-[13px] text-muted-foreground">Quita los agregados y vuelve a incluir a los quitados</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Por regla, su línea directa son los directores de cada dirección de Dream Team y los directores generales de
            Grupos de Vida. {nombrePastor} agenda y registra 1 a 1 con ellos y con los de más abajo.
          </p>
        </div>

        {errorLinea ? (
          <div className="border-t border-border/60 px-4 py-4 sm:px-5">
            <AvisoFormulario tono="error">
              No pudimos cargar la línea directa de este pastor. Recarga la página para intentarlo de nuevo.
            </AvisoFormulario>
          </div>
        ) : (
          <>
            {incluidos.length === 0 ? (
              <div className="border-t border-border/60">
                <EstadoVacioSistema
                  icono={UserRound}
                  titulo="Su línea directa está vacía"
                  subtitulo="Agrega a alguien abajo o vuelve a la regla."
                  className="py-10"
                />
              </div>
            ) : (
              <>
                <div
                  aria-hidden="true"
                  className={`hidden min-h-11 items-center gap-x-4 border-t border-border/60 px-4 text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground sm:px-5 md:grid ${COLUMNAS}`}
                >
                  <span>
                    Persona · <span className="font-mono tabular-nums">{incluidos.length}</span>
                  </span>
                  <span>Por qué está</span>
                  <span>Origen</span>
                  <span />
                </div>
                <ul aria-label={`Línea directa de ${nombrePastor}, ${incluidos.length} ${incluidos.length === 1 ? 'persona' : 'personas'}`}>
                  {incluidos.map((p) => (
                    <FilaLinea
                      key={p.personaId}
                      persona={p}
                      etiqueta={p.origen === 'agregado' ? 'Agregado' : 'Por regla'}
                      accion={
                        <BotonSistema
                          type="button"
                          variante="outline"
                          tamaño="sm"
                          aria-label={`Quitar a ${nombreDe(p)} de la línea directa`}
                          disabled={ocupado}
                          cargando={trabajando === p.personaId}
                          onClick={() =>
                            void ajustar(
                              p.personaId,
                              [{ personaId: p.personaId, incluido: false }],
                              `Quitaste a ${nombreDe(p)} de la línea directa.`,
                            )
                          }
                        >
                          Quitar
                        </BotonSistema>
                      }
                    />
                  ))}
                </ul>
              </>
            )}

            {quitados.length > 0 && (
              <>
                <p className="border-t border-border px-4 pt-3.5 pb-1 text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground sm:px-5">
                  Quitados de la regla · <span className="font-mono tabular-nums">{quitados.length}</span>
                </p>
                <ul aria-label="Quitados de la regla">
                  {quitados.map((p) => (
                    <FilaLinea
                      key={p.personaId}
                      persona={p}
                      etiqueta="Por regla · quitado"
                      accion={
                        <BotonSistema
                          type="button"
                          variante="outline"
                          tamaño="sm"
                          aria-label={`Volver a incluir a ${nombreDe(p)} en la línea directa`}
                          disabled={ocupado}
                          cargando={trabajando === p.personaId}
                          onClick={() =>
                            void ajustar(
                              p.personaId,
                              [{ personaId: p.personaId, incluido: true }],
                              `${nombreDe(p)} vuelve a estar en la línea directa.`,
                            )
                          }
                        >
                          Volver a incluir
                        </BotonSistema>
                      }
                    />
                  ))}
                </ul>
              </>
            )}

            <div className="grid gap-2 border-t border-border px-4 pt-4 pb-5 sm:px-5">
              <div className="sm:max-w-[520px]">
                <InputSistema
                  type="search"
                  icono={Search}
                  label="Agregar a alguien"
                  placeholder="Nombre, cédula o teléfono…"
                  autoComplete="off"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
                {consultaValida && buscando && 'Buscando…'}
                {consultaValida && !buscando && errorBusqueda && <span className="text-danger-text">{errorBusqueda}</span>}
                {consultaValida && !buscando && !errorBusqueda && ofrecidos.length === 0 && 'Nadie coincide con esa búsqueda.'}
              </div>
              {ofrecidos.length > 0 && (
                <ul aria-label="Personas que coinciden" className="rounded-xl border border-border sm:max-w-[520px]">
                  {ofrecidos.map((p) => (
                    <li
                      key={p.id}
                      className="flex min-h-14 items-center gap-3 border-b border-border/60 py-1.5 pr-2 pl-3 last:border-b-0"
                    >
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate text-[15px] font-semibold text-foreground">{nombreDe(p)}</span>
                        <span className="truncate text-[13px] text-muted-foreground">
                          {[p.email, p.tieneCuenta ? 'Con cuenta' : 'Sin cuenta'].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <BotonSistema
                        type="button"
                        variante="outline"
                        tamaño="sm"
                        icono={Plus}
                        aria-label={`Agregar a ${nombreDe(p)}`}
                        disabled={ocupado}
                        cargando={trabajando === p.id}
                        onClick={() => void agregar(p)}
                      >
                        Agregar
                      </BotonSistema>
                    </li>
                  ))}
                </ul>
              )}
              <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                No puedes agregar al pastor ni a su cónyuge.
              </p>
            </div>
          </>
        )}
      </TarjetaSistema>
    </section>
  )
}
