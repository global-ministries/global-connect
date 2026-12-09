'use client'

/**
 * The children question of the home (odd/tasks/mis-hijos-unificado.md S1,
 * L4): a short stories-style onboarding, one question per card with a
 * segmented progress bar, that advances as the person answers.
 *
 * 1. «¿Tienes hijos que asisten a Niños o Estudiantes?» → No: stores 'no' and
 *    ends on «Listo, no volveremos a preguntarte»; Sí: stores 'si' and asks
 * 2. where they attend → 3. Niños: the existing registration in Mis hijos;
 *    Estudiantes: its registration comes next (T3; T2b wires it here).
 *
 * There is no «más tarde», close or skip: until the person answers, the home
 * keeps showing it (decidirSecciones). Only the answer is stored
 * (responderPreguntaHijos); the steps live here. The highlighted card is the
 * home's Próximo Paso highlight (seccion-proximos-pasos.tsx).
 */
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { BotonSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { responderPreguntaHijos } from '@/lib/actions/mis-hijos.actions'
import { DESTINO_MIS_HIJOS } from '@/lib/auth/destino-mis-hijos'
import { EDAD_MAXIMA_NINOS_ANOS } from '@/lib/platform/ninos/familia'
import type { RespuestaHijos } from '@/lib/platform/ninos/mis-hijos-resumen'
import { cn } from '@/lib/utils'

import { EncabezadoSeccion } from './partes-inicio'

type Paso = 'pregunta' | 'donde' | 'ninos' | 'estudiantes' | 'ambos' | 'listo'

const TOTAL_PASOS = 3
const NUMERO_PASO: Record<Paso, number> = { pregunta: 1, donde: 2, ninos: 3, estudiantes: 3, ambos: 3, listo: 3 }

// Niños receives children under EDAD_MAXIMA_NINOS_ANOS (ninos_edad_maxima_anos); Estudiantes, from there on.
const EDAD_NINOS = `Menores de ${EDAD_MAXIMA_NINOS_ANOS} años`
const EDAD_ESTUDIANTES = `De ${EDAD_MAXIMA_NINOS_ANOS} años en adelante`
const AVISO_ESTUDIANTES = 'El registro de tus hijos de Estudiantes viene a continuación: lo harás desde Mis hijos y lo aprueba el director de Estudiantes.'

function Progreso({ paso }: { readonly paso: number }): ReactElement {
  return (
    <div
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={TOTAL_PASOS}
      aria-valuenow={paso}
      aria-label={`Paso ${paso} de ${TOTAL_PASOS}`}
      className="grid grid-cols-3 gap-1"
    >
      {Array.from({ length: TOTAL_PASOS }, (_, i) => (
        <span key={i} aria-hidden="true" className={cn('h-1 rounded-full transition-colors', i < paso ? 'bg-brand' : 'bg-muted')} />
      ))}
    </div>
  )
}

function Opcion({ titulo, detalle, onClick }: { readonly titulo: string; readonly detalle?: string; readonly onClick: () => void }): ReactElement {
  return (
    <BotonSistema type="button" variante="outline" tamaño="lg" className="w-full justify-between" onClick={onClick}>
      <span>{titulo}</span>
      {detalle && <span className="text-[13px] font-normal text-muted-foreground">{detalle}</span>}
    </BotonSistema>
  )
}

function EnlaceMisHijos({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <BotonSistema asChild tamaño="lg" className="w-full sm:w-auto">
      <Link href={DESTINO_MIS_HIJOS}>{children}</Link>
    </BotonSistema>
  )
}

export function PreguntaHijos({ className }: { readonly className?: string }): ReactElement {
  const router = useRouter()
  const toast = useNotificaciones()
  const [paso, setPaso] = useState<Paso>('pregunta')
  const [guardando, setGuardando] = useState<RespuestaHijos | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const pasoMostrado = useRef(paso)

  // Each new card takes the focus, so a screen reader reads the next question; the first one does not.
  useEffect(() => {
    if (pasoMostrado.current === paso) return
    pasoMostrado.current = paso
    titulo.current?.focus()
  }, [paso])

  async function responder(respuesta: RespuestaHijos) {
    setGuardando(respuesta)
    const r = await responderPreguntaHijos(respuesta)
    setGuardando(null)
    if (!r.ok) {
      toast.error(r.message)
      return
    }
    setPaso(respuesta === 'si' ? 'donde' : 'listo')
  }

  const encabezado = (texto: string) => (
    <h3 ref={titulo} tabIndex={-1} className="text-[19px] font-semibold tracking-[-0.01em] text-foreground outline-none">
      {texto}
    </h3>
  )

  let contenido: ReactNode
  switch (paso) {
    case 'pregunta':
      contenido = (
        <>
          {encabezado('¿Tienes hijos que asisten a Niños o Estudiantes?')}
          <ul className="text-sm text-muted-foreground">
            <li>Niños: {EDAD_NINOS.toLowerCase()}</li>
            <li>Estudiantes: {EDAD_ESTUDIANTES.toLowerCase()}</li>
          </ul>
          <div className="grid grid-cols-2 gap-2.5">
            <BotonSistema type="button" tamaño="lg" cargando={guardando === 'si'} disabled={guardando !== null} onClick={() => void responder('si')}>
              Sí
            </BotonSistema>
            <BotonSistema type="button" variante="outline" tamaño="lg" cargando={guardando === 'no'} disabled={guardando !== null} onClick={() => void responder('no')}>
              No
            </BotonSistema>
          </div>
        </>
      )
      break
    case 'donde':
      contenido = (
        <>
          {encabezado('¿A dónde asisten?')}
          <p className="text-sm text-muted-foreground">Elige dónde están tus hijos para registrarlos.</p>
          <div className="grid gap-2.5">
            <Opcion titulo="Niños" detalle={EDAD_NINOS} onClick={() => setPaso('ninos')} />
            <Opcion titulo="Estudiantes" detalle={EDAD_ESTUDIANTES} onClick={() => setPaso('estudiantes')} />
            <Opcion titulo="Los dos" onClick={() => setPaso('ambos')} />
          </div>
        </>
      )
      break
    case 'ninos':
    case 'ambos':
      contenido = (
        <>
          {encabezado('Registra a tus hijos de Niños')}
          <p className="text-sm text-muted-foreground">Regístralos desde casa en Mis hijos: el domingo solo confirmas en la mesa de Niños.</p>
          {paso === 'ambos' && <p className="text-sm text-muted-foreground">{AVISO_ESTUDIANTES}</p>}
          <EnlaceMisHijos>Registrar a mis hijos</EnlaceMisHijos>
        </>
      )
      break
    case 'estudiantes':
      contenido = (
        <>
          {encabezado('El registro de Estudiantes viene a continuación')}
          <p className="text-sm text-muted-foreground">Podrás registrar a tus hijos de Estudiantes desde Mis hijos; su registro lo aprueba el director de Estudiantes.</p>
          <EnlaceMisHijos>Ir a Mis hijos</EnlaceMisHijos>
        </>
      )
      break
    case 'listo':
      contenido = (
        <>
          {encabezado('Listo, no volveremos a preguntarte')}
          <p className="text-sm text-muted-foreground">Si algún día tus hijos asisten a Niños o Estudiantes, regístralos desde Mi familia, en tu perfil.</p>
          <BotonSistema type="button" variante="outline" tamaño="lg" className="w-full sm:w-auto" onClick={() => router.refresh()}>
            Entendido
          </BotonSistema>
        </>
      )
      break
  }

  return (
    <section aria-labelledby="inicio-pregunta-hijos" className={className}>
      <EncabezadoSeccion id="inicio-pregunta-hijos" titulo="Mis hijos" />
      <article className="grid gap-3 rounded-2xl bg-brand-tint p-4 ring-[1.5px] ring-inset ring-brand">
        <Progreso paso={NUMERO_PASO[paso]} />
        {contenido}
      </article>
    </section>
  )
}
