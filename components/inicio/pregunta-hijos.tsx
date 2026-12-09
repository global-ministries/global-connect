'use client'

/**
 * The children question of the home (odd/tasks/mis-hijos-unificado.md S1,
 * L4): a short stories-style onboarding, one question per card with a
 * segmented progress bar, that advances as the person answers.
 *
 * 1. «¿Tienes hijos que asisten a Niños o Estudiantes?» → No: stores 'no' and
 *    ends on «Listo, no volveremos a preguntarte»; Sí: stores 'si' and asks
 * 2. where they attend → 3. Niños: the existing registration in Mis hijos;
 *    Estudiantes: the teen registration by the parent right in the card
 *    (RegistrarAdolescenteForm, T2b, S3); Los dos: the teen first (3 of 4),
 *    then «Seguir con Niños» (4 of 4).
 *
 * Niños is described by age (EDAD_MAXIMA_NINOS_ANOS); Estudiantes by school
 * year (L9), from the first year of its scale (estudiantes_escala: «1er año»
 * … «6to año» of bachillerato).
 *
 * There is no «más tarde», close or skip: until the person answers, the home
 * keeps showing it (decidirSecciones). Only the answer is stored
 * (responderPreguntaHijos); the steps live here. The highlighted card is the
 * home's Próximo Paso highlight (seccion-proximos-pasos.tsx).
 */
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { RegistrarAdolescenteForm } from '@/components/estudiantes/registro-padre/registrar-adolescente-form'
import { BotonSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { responderPreguntaHijos } from '@/lib/actions/mis-hijos.actions'
import { DESTINO_MIS_HIJOS } from '@/lib/auth/destino-mis-hijos'
import { EDAD_MAXIMA_NINOS_ANOS } from '@/lib/platform/ninos/familia'
import type { RespuestaHijos } from '@/lib/platform/ninos/mis-hijos-resumen'
import { cn } from '@/lib/utils'

import { EncabezadoSeccion } from './partes-inicio'

type Paso = 'pregunta' | 'donde' | 'ninos' | 'estudiantes' | 'listo'

// Los dos adds a card: the teen first, then Niños.
const NUMERO_PASO: Record<Paso, number> = { pregunta: 1, donde: 2, estudiantes: 3, ninos: 3, listo: 3 }

// Niños receives children under EDAD_MAXIMA_NINOS_ANOS (ninos_edad_maxima_anos); Estudiantes goes by school year (L9).
const EDAD_NINOS = `Menores de ${EDAD_MAXIMA_NINOS_ANOS} años`
const GRADO_ESTUDIANTES = 'De 1er año de bachillerato en adelante'

function Progreso({ paso, total }: { readonly paso: number; readonly total: number }): ReactElement {
  return (
    <div
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={paso}
      aria-label={`Paso ${paso} de ${total}`}
      className={cn('grid gap-1', total === 4 ? 'grid-cols-4' : 'grid-cols-3')}
    >
      {Array.from({ length: total }, (_, i) => (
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
  const [ambos, setAmbos] = useState(false)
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
            <li>Estudiantes: {GRADO_ESTUDIANTES.toLowerCase()}</li>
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
            <Opcion titulo="Estudiantes" detalle={GRADO_ESTUDIANTES} onClick={() => setPaso('estudiantes')} />
            <Opcion
              titulo="Los dos"
              onClick={() => {
                setAmbos(true)
                setPaso('estudiantes')
              }}
            />
          </div>
        </>
      )
      break
    case 'ninos':
      contenido = (
        <>
          {encabezado('Registra a tus hijos de Niños')}
          <p className="text-sm text-muted-foreground">Regístralos desde casa en Mis hijos: el domingo solo confirmas en la mesa de Niños.</p>
          <EnlaceMisHijos>Registrar a mis hijos</EnlaceMisHijos>
        </>
      )
      break
    case 'estudiantes':
      contenido = (
        <>
          {encabezado('Registra a tu hijo de Estudiantes')}
          <p className="text-sm text-muted-foreground">Lo aprueba la dirección de Estudiantes. Si tienes más de uno, al enviar puedes registrar otro.</p>
          {/* Alone, «Listo» closes the onboarding; with Los dos, «Seguir con Niños» goes on. */}
          <RegistrarAdolescenteForm onCerrar={ambos ? undefined : () => router.refresh()} />
          {ambos && (
            <BotonSistema type="button" variante="outline" tamaño="lg" className="w-full sm:w-auto" onClick={() => setPaso('ninos')}>
              Seguir con Niños
            </BotonSistema>
          )}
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
        <Progreso paso={ambos && paso === 'ninos' ? 4 : NUMERO_PASO[paso]} total={ambos ? 4 : 3} />
        {contenido}
      </article>
    </section>
  )
}
