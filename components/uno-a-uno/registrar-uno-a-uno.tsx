'use client'

/**
 * Registering a 1:1 after it happened (odd/tasks/uno-a-uno.md, T4, T7; T13
 * S13.1, S13.4, S13.6, S13.18; design/uno-a-uno-acuerdos/03, 15, 17b), in a
 * side panel of at least half the screen (a bottom sheet on phones):
 *
 *   1. the acuerdos still pending with that person, first, to tick the ones
 *      already done (each tick saves at once; the rest stay for the next 1:1);
 *   2. the resumen (required) under the guide questions; one resumen is
 *      stored and the supervision chain reads it;
 *   3. «Acuerdos para el próximo 1 a 1», one by one: texto, responsable (a
 *      person of this 1:1) and an optional date; empty rows are left out;
 *   4. the celebración (the chain reads it) and the private note (the leader
 *      side only).
 *
 * Under each field, who reads it. Two uses: a scheduled 1:1 (`unoAUno`,
 * registrarUnoAUno; the database keeps its time) and one that was never
 * scheduled (`opciones`, registrarSinAgenda, which also needs the person, the
 * past date and time, the place and «Quiénes participaron» for a couple on
 * either side, each sent only when it changes from «en pareja»; while the
 * user's spouse joins, they can be a responsable). A failure shows the server's
 * message and keeps everything typed.
 */

import { useId, useState, useTransition, type ReactElement, type ReactNode } from 'react'
import { Lock, NotebookPen, PartyPopper, Plus, X } from 'lucide-react'

import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { BotonSistema, InputSistema, SelectSistema, TextareaSistema } from '@/components/ui/sistema-diseno'
import { registrarSinAgenda, registrarUnoAUno, type AcuerdoNuevoInput } from '@/app/(auth)/mis-uno-a-uno/actions'
import type { Acuerdo } from '@/lib/uno-a-uno/acuerdos'
import { LIMITES_UNO_A_UNO } from '@/lib/uno-a-uno/errores'
import { hoyEnCaracas } from '@/lib/uno-a-uno/fecha'
import { nombresDe, type PersonaUnoAUno, type UnoAUno } from '@/lib/uno-a-uno/vista'

import { CampoConQuien, CamposCuando, CITA_VACIA, citaCompleta, type ValoresCita } from './campos-cita'
import { ItemAcuerdo } from './mis/acuerdos'
import {
  fechaHoraLarga,
  idsDeValor,
  opcionDePersona,
  opcionesResponsable,
  primerNombre,
  unirConY,
  type OpcionPersona,
} from './mis/modelo'
import { argumentosPareja, CampoPareja, conyugeLiderDe, EN_PAREJA, SOLO } from './mis/pareja'

/** S13.6: the guide of the conversation, above the one resumen. */
const PREGUNTAS_GUIA = [
  '¿Cómo estás tú? ¿Cómo está tu vida?',
  '¿Cómo está tu área de servicio?',
  '¿Qué temas vamos a resolver?',
] as const

interface FilaAcuerdo {
  readonly clave: number
  readonly texto: string
  readonly responsable: string
  readonly fecha: string
}

const FILA_VACIA = { texto: '', responsable: '', fecha: '' } as const

function Bloque({ titulo, id, children, extra }: { readonly titulo: string; readonly id: string; readonly children: ReactNode; readonly extra?: ReactNode }): ReactElement {
  return (
    <section aria-labelledby={id} className="grid gap-3 border-t border-border/60 pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={id} className="text-sm font-semibold text-foreground">
          {titulo}
        </h3>
        {extra}
      </div>
      {children}
    </section>
  )
}

const CLASE_CAMPO_SUELTO = 'grid gap-2 border-t border-border/60 pt-5'

function Visibilidad({ id, children }: { readonly id?: string; readonly children: string }): ReactElement {
  return (
    <p id={id} className="text-xs text-muted-foreground">
      {children}
    </p>
  )
}

type Props = {
  readonly abierto: boolean
  readonly onAbiertoChange: (abierto: boolean) => void
  readonly yoId: string | null
  /** Every acuerdo of the user (mis_acuerdos); the pending ones with that person show first. */
  readonly acuerdos: readonly Acuerdo[]
} & (
  | { readonly unoAUno: UnoAUno; readonly opciones?: never; readonly lista?: never; readonly personaId?: never }
  | {
      readonly opciones: readonly OpcionPersona[]
      readonly lista: readonly UnoAUno[]
      readonly personaId?: string | null
      readonly unoAUno?: never
    }
)

export function RegistrarUnoAUno(props: Props): ReactElement {
  const { abierto, onAbiertoChange, yoId, acuerdos } = props
  const formulario = useId()
  const [pendiente, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [hoy] = useState(() => hoyEnCaracas())
  const [resumen, setResumen] = useState('')
  const [notaPrivada, setNotaPrivada] = useState('')
  const [celebracion, setCelebracion] = useState('')
  const [cita, setCita] = useState<ValoresCita>(() => ({
    ...CITA_VACIA,
    dirigidoId: props.opciones ? (opcionDePersona(props.opciones, props.personaId)?.valor ?? '') : '',
  }))
  const [pareja, setPareja] = useState(EN_PAREJA)
  const [ladoLider, setLadoLider] = useState(EN_PAREJA)
  const [filas, setFilas] = useState<FilaAcuerdo[]>([{ clave: 0, ...FILA_VACIA }])
  const [siguienteClave, setSiguienteClave] = useState(1)
  // The acuerdos pending when the panel opened stay listed after a tick, so a tick can be undone.
  const [pendientesAlAbrir] = useState(
    () => new Set(acuerdos.filter((a) => a.miLado === 'lider' && a.estado === 'pendiente').map((a) => a.id)),
  )

  const opcion = props.opciones?.find((o) => o.valor === cita.dirigidoId) ?? null
  // The dirigido side of this 1:1 (who reads the acuerdos, never the resumen).
  const dirigidos: readonly PersonaUnoAUno[] = props.unoAUno
    ? props.unoAUno.dirigidos
    : opcion
      ? opcion.personas.filter((p) => pareja === EN_PAREJA || p.id === pareja)
      : []
  // The user's spouse joins the leader side while «en pareja» (S13.18), so they can be a responsable.
  const conyugeLider = opcion && ladoLider !== SOLO ? conyugeLiderDe(opcion, pareja) : null
  const personasDelUnoAUno: readonly PersonaUnoAUno[] = props.unoAUno
    ? [...props.unoAUno.lideres, ...props.unoAUno.dirigidos]
    : [...(yoId ? [{ id: yoId, nombre: 'Tú', apellido: null }] : []), ...(conyugeLider ? [conyugeLider] : []), ...dirigidos]
  const idsDirigidos = new Set((props.unoAUno ? props.unoAUno.dirigidos : (opcion?.personas ?? [])).map((p) => p.id))
  const pendientesConEllos = acuerdos.filter(
    (a) => pendientesAlAbrir.has(a.id) && a.dirigidos.some((p) => idsDirigidos.has(p.id)),
  )
  const otros = unirConY(dirigidos.map(primerNombre))
  const opcionesResp = opcionesResponsable(personasDelUnoAUno, yoId)
  const puedeEnviar = !pendiente && resumen.trim() !== '' && (props.unoAUno !== undefined || (opcion !== null && citaCompleta(cita)))

  function cambiarFila(clave: number, parche: Partial<FilaAcuerdo>): void {
    setFilas((actuales) => actuales.map((f) => (f.clave === clave ? { ...f, ...parche } : f)))
  }

  function agregarFila(): void {
    setFilas((actuales) => [...actuales, { clave: siguienteClave, ...FILA_VACIA }])
    setSiguienteClave((n) => n + 1)
  }

  function acuerdosParaEnviar(): AcuerdoNuevoInput[] {
    const validos = new Set(personasDelUnoAUno.map((p) => p.id))
    return filas
      .filter((f) => f.texto.trim() !== '')
      .map((f) => ({
        texto: f.texto.trim(),
        responsables: idsDeValor(f.responsable).filter((id) => validos.has(id)),
        fechaLimite: f.fecha || null,
      }))
  }

  function enviar(): void {
    if (!puedeEnviar) return
    setError(null)
    const nuevos = acuerdosParaEnviar()
    startTransition(async () => {
      const resultado = props.unoAUno
        ? await registrarUnoAUno({ id: props.unoAUno.id, resumen, notaPrivada, celebracion, acuerdos: nuevos })
        : opcion
          ? await registrarSinAgenda({
              ...argumentosPareja(opcion, pareja, ladoLider),
              fecha: cita.fecha,
              hora: cita.hora,
              lugar: cita.lugar,
              resumen,
              notaPrivada,
              celebracion,
              acuerdos: nuevos,
            })
          : null
      if (!resultado) return
      if (resultado.ok) onAbiertoChange(false)
      else setError(resultado.message)
    })
  }

  const titulo = props.unoAUno ? `Registrar 1 a 1 con ${nombresDe(props.unoAUno.dirigidos)}` : 'Registrar 1 a 1 sin agenda'
  const descripcion = props.unoAUno
    ? [fechaHoraLarga(props.unoAUno.fechaHora), props.unoAUno.lugar].filter(Boolean).join(' · ')
    : 'Para un 1 a 1 que ya hiciste y no estaba agendado.'

  return (
    <DetalleResponsivo
      abierto={abierto}
      onCambioAbierto={onAbiertoChange}
      titulo={titulo}
      descripcion={descripcion}
      ancho="xl"
      pie={
        <>
          <BotonSistema type="button" variante="outline" onClick={() => onAbiertoChange(false)} disabled={pendiente}>
            Volver
          </BotonSistema>
          <BotonSistema
            type="submit"
            form={formulario}
            variante="primario"
            icono={NotebookPen}
            cargando={pendiente}
            disabled={!puedeEnviar}
          >
            Guardar
          </BotonSistema>
        </>
      }
    >
      <form
        id={formulario}
        className="grid gap-5"
        onSubmit={(evento) => {
          evento.preventDefault()
          enviar()
        }}
      >
        {props.opciones ? (
          <section className="grid gap-5">
            <CampoConQuien
              opciones={props.opciones}
              lista={props.lista}
              valor={cita.dirigidoId}
              onCambio={(dirigidoId) => {
                setCita({ ...cita, dirigidoId })
                setPareja(EN_PAREJA)
                setLadoLider(EN_PAREJA)
              }}
            />
            <CamposCuando valores={cita} onChange={setCita} fechaMax={hoy} />
            {opcion ? (
              <CampoPareja
                opcion={opcion}
                valor={pareja}
                onCambio={setPareja}
                valorLider={ladoLider}
                onCambioLider={setLadoLider}
                pasado
              />
            ) : null}
          </section>
        ) : null}

        {pendientesConEllos.length > 0 ? (
          <Bloque
            id={`${formulario}-pendientes`}
            titulo={`Acuerdos pendientes · ${pendientesConEllos.length}`}
          >
            <Visibilidad>Marca los que ya se cumplieron. Los demás siguen en la lista para el próximo 1 a 1.</Visibilidad>
            <ul aria-label="Acuerdos pendientes" className="divide-y divide-border/60">
              {pendientesConEllos.map((a) => (
                <ItemAcuerdo key={a.id} acuerdo={a} yoId={yoId} editable compacto />
              ))}
            </ul>
          </Bloque>
        ) : null}

        <div className={CLASE_CAMPO_SUELTO}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label htmlFor={`${formulario}-resumen-campo`} className="text-sm font-semibold text-foreground">
              Resumen
            </label>
            <span className="text-xs text-muted-foreground">Obligatorio</span>
          </div>
          <div id={`${formulario}-guia`} className="rounded-xl bg-muted/50 p-3 text-sm">
            <p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Para guiar la conversación</p>
            <ul className="mt-2 grid list-disc gap-1 pl-5 text-foreground">
              {PREGUNTAS_GUIA.map((pregunta) => (
                <li key={pregunta}>{pregunta}</li>
              ))}
              <li>
                ¿Qué tareas quedan para el próximo 1 a 1?{' '}
                <span className="text-muted-foreground">Anótalas abajo, en Acuerdos.</span>
              </li>
            </ul>
          </div>
          <TextareaSistema
            id={`${formulario}-resumen-campo`}
            value={resumen}
            maxLength={LIMITES_UNO_A_UNO.resumen}
            onChange={(e) => setResumen(e.target.value)}
            filas={5}
            aria-describedby={`${formulario}-guia ${formulario}-ve-resumen`}
          />
          <Visibilidad id={`${formulario}-ve-resumen`}>
            {otros
              ? `Lo ve tu cadena de supervisión. ${otros} no lo ${dirigidos.length > 1 ? 'ven' : 've'}.`
              : 'Lo ve tu cadena de supervisión.'}
          </Visibilidad>
        </div>

        <Bloque
          id={`${formulario}-acuerdos`}
          titulo="Acuerdos para el próximo 1 a 1"
          extra={<span className="text-xs text-muted-foreground">Uno por uno</span>}
        >
          <ol className="grid gap-3">
            {filas.map((fila, i) => (
              <li key={fila.clave} className="grid gap-3 rounded-xl border border-border/60 p-3">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="grid size-7 shrink-0 place-items-center rounded-full bg-muted font-mono text-xs font-semibold tabular-nums text-foreground"
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <InputSistema
                      aria-label={`Acuerdo ${i + 1}`}
                      placeholder="Escribe el acuerdo"
                      value={fila.texto}
                      maxLength={LIMITES_UNO_A_UNO.acuerdo}
                      onChange={(e) => cambiarFila(fila.clave, { texto: e.target.value })}
                    />
                  </div>
                  <BotonSistema
                    type="button"
                    variante="ghost"
                    tamaño="sm"
                    soloIcono
                    icono={X}
                    aria-label={`Quitar el acuerdo ${i + 1}`}
                    onClick={() => setFilas((actuales) => actuales.filter((f) => f.clave !== fila.clave))}
                  />
                </div>
                <div className="grid gap-3 @md:grid-cols-2">
                  <SelectSistema
                    label="Responsable"
                    opciones={opcionesResp}
                    value={fila.responsable}
                    onValueChange={(responsable) => cambiarFila(fila.clave, { responsable })}
                  />
                  <InputSistema
                    label="Para (opcional)"
                    type="date"
                    value={fila.fecha}
                    onChange={(e) => cambiarFila(fila.clave, { fecha: e.target.value })}
                  />
                </div>
              </li>
            ))}
          </ol>
          {filas.length < LIMITES_UNO_A_UNO.acuerdos ? (
            <BotonSistema type="button" variante="outline" tamaño="sm" icono={Plus} onClick={agregarFila} className="justify-self-start">
              Agregar acuerdo
            </BotonSistema>
          ) : null}
          <Visibilidad>
            {`Los acuerdos los ven ${otros || 'las personas del 1 a 1'}, tú y tu cadena de supervisión. Solo tú los marcas como cumplidos.`}
          </Visibilidad>
        </Bloque>

        <div className={CLASE_CAMPO_SUELTO}>
          <label htmlFor={`${formulario}-celebracion-campo`} className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <PartyPopper aria-hidden className="size-4 text-brand-text" />
            Celebración (opcional)
          </label>
          <TextareaSistema
            id={`${formulario}-celebracion-campo`}
            value={celebracion}
            maxLength={LIMITES_UNO_A_UNO.celebracion}
            onChange={(e) => setCelebracion(e.target.value)}
            filas={2}
          />
          <Visibilidad>La ve tu cadena de supervisión.</Visibilidad>
        </div>

        <div className={CLASE_CAMPO_SUELTO}>
          <label htmlFor={`${formulario}-nota-campo`} className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <Lock aria-hidden className="size-4 text-muted-foreground" />
            Nota privada (opcional)
          </label>
          <TextareaSistema
            id={`${formulario}-nota-campo`}
            value={notaPrivada}
            maxLength={LIMITES_UNO_A_UNO.notaPrivada}
            onChange={(e) => setNotaPrivada(e.target.value)}
            filas={2}
          />
          <Visibilidad>Solo la ves tú (y tu cónyuge).</Visibilidad>
        </div>

        {error ? (
          <p role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        ) : null}
      </form>
    </DetalleResponsivo>
  )
}
