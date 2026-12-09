'use client'

/**
 * The active visit on the parent's phone (odd/tasks/mis-hijos-unificado.md T4,
 * S5): for each child inside a salón today, the salón, since when and the
 * pickup code in large digits. The SQL (mis_hijos_visita_activa) gives it only
 * to that child's padre / tutor, only while the visit is active and never to a
 * custody-restricted parent. It refreshes like the salón (useRefrescoVisible:
 * every minute while visible and on focus), so the card leaves after the
 * pickup; a failed refresh keeps what is shown.
 */
import { useCallback, useState } from 'react'

import { useRefrescoVisible } from '@/components/ninos/use-refresco'
import { TarjetaSistema, TextoSistema, TituloSistema } from '@/components/ui/sistema-diseno'
import { horaEnCaracas } from '@/lib/platform/ninos/fecha'
import { codigoDeletreado, leerVisitasActivas, textoEstadoVisita, type VisitaActiva } from '@/lib/platform/ninos/mis-hijos-visita'
import { createClient } from '@/lib/supabase/client'

const REFRESCO_MS = 60_000

function TarjetaVisita({ visita }: { visita: VisitaActiva }) {
  const titulo = `visita-${visita.ninoId}`
  const estado = [textoEstadoVisita(visita.estado), `desde ${horaEnCaracas(visita.entradaAt)}`].filter(Boolean).join(' · ')
  return (
    <TarjetaSistema className="h-full p-4">
      <section aria-labelledby={titulo} className="space-y-3">
        <div className="min-w-0 space-y-0.5">
          <TituloSistema nivel={3} id={titulo} className="break-words">
            {visita.nombre} está en {visita.salon}
          </TituloSistema>
          <TextoSistema variante="sutil" tamaño="sm">
            {estado}
          </TextoSistema>
        </div>
        <div className="rounded-md border border-border bg-muted px-4 py-3 text-center">
          <p aria-hidden="true" className="text-xs font-medium uppercase tracking-[.08em] text-muted-foreground">
            Código de retiro
          </p>
          <p
            aria-hidden="true"
            data-testid={`codigo-retiro-${visita.ninoId}`}
            className="font-mono text-5xl font-semibold tabular-nums tracking-[0.2em] text-foreground"
          >
            {visita.codigo}
          </p>
          <p className="sr-only">Código de retiro: {codigoDeletreado(visita.codigo)}</p>
        </div>
        <TextoSistema variante="sutil" tamaño="sm">
          Muéstralo en la mesa para retirar a {visita.nombre}.
        </TextoSistema>
      </section>
    </TarjetaSistema>
  )
}

export function VisitaActivaHijos({ inicial }: { readonly inicial: VisitaActiva[] }) {
  const [visitas, setVisitas] = useState(inicial)
  const refrescar = useCallback(async () => {
    const leidas = await leerVisitasActivas(createClient())
    if (leidas) setVisitas(leidas)
  }, [])
  useRefrescoVisible(() => void refrescar(), REFRESCO_MS)

  if (visitas.length === 0) return null
  return (
    <ul aria-label="Hoy en Niños" className="grid gap-3 sm:grid-cols-2">
      {visitas.map((v) => (
        <li key={v.ninoId}>
          <TarjetaVisita visita={v} />
        </li>
      ))}
    </ul>
  )
}
