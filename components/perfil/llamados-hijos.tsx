'use client'

/**
 * The salón calls the parent inside the app (odd/tasks/mis-hijos-unificado.md
 * T5, S6): one prominent card per open call, «Te llaman del salón <X>:
 * <motivo>», for whom and since when, the note, and «Voy en camino». The SQL
 * (mis_llamados) gives it only to that child's padre / tutor, only during the
 * active visit and never to a custody-restricted parent. No push yet: it
 * refreshes like the salón (useRefrescoVisible: while visible and on focus),
 * so a new call appears and a closed one leaves; a failed refresh keeps what
 * is shown.
 */
import { useCallback, useState } from 'react'
import { BellRing } from 'lucide-react'

import { useRefrescoVisible } from '@/components/ninos/use-refresco'
import { BotonSistema, TextoSistema, TituloSistema } from '@/components/ui/sistema-diseno'
import { atenderLlamado } from '@/lib/actions/ninos-llamados.actions'
import { horaEnCaracas } from '@/lib/platform/ninos/fecha'
import { leerMisLlamados, textoMotivo, type MiLlamado } from '@/lib/platform/ninos/llamados'
import { createClient } from '@/lib/supabase/client'

function TarjetaLlamado({
  llamado,
  enviando,
  error,
  onVoy,
}: {
  llamado: MiLlamado
  enviando: boolean
  error: string | null
  onVoy: () => void
}) {
  const titulo = `llamado-${llamado.id}`
  return (
    <section aria-labelledby={titulo} className="grid gap-3 rounded-2xl bg-brand-tint p-4 ring-[1.5px] ring-inset ring-brand">
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 size-5 shrink-0 text-brand-text" aria-hidden />
        <div className="min-w-0 space-y-0.5">
          <TituloSistema nivel={3} id={titulo} className="break-words">
            Te llaman del salón {llamado.salon}: {textoMotivo(llamado.motivo)}
          </TituloSistema>
          <TextoSistema variante="sutil" tamaño="sm">
            Por {llamado.nombre} · a las {horaEnCaracas(llamado.creadoAt)}
          </TextoSistema>
          {llamado.nota && <p className="break-words text-sm text-foreground">{llamado.nota}</p>}
        </div>
      </div>
      {llamado.atendidoAt ? (
        <p className="text-sm font-medium text-foreground">Avisaste que vas en camino.</p>
      ) : (
        <BotonSistema type="button" tamaño="lg" className="w-full sm:w-auto" cargando={enviando} disabled={enviando} onClick={onVoy}>
          Voy en camino
        </BotonSistema>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
    </section>
  )
}

export function LlamadosHijos({ inicial }: { readonly inicial: MiLlamado[] }) {
  const [llamados, setLlamados] = useState(inicial)
  const [enviando, setEnviando] = useState<string | null>(null)
  const [error, setError] = useState<{ id: string; texto: string } | null>(null)

  const refrescar = useCallback(async () => {
    const leidos = await leerMisLlamados(createClient())
    if (leidos) setLlamados(leidos)
  }, [])
  useRefrescoVisible(() => void refrescar())

  async function voy(llamado: MiLlamado) {
    setEnviando(llamado.id)
    setError(null)
    const r = await atenderLlamado(llamado.id)
    if (!r.ok) {
      setEnviando(null)
      setError({ id: llamado.id, texto: r.message })
      return
    }
    // Answered: show it at once; the next read confirms it.
    setLlamados((xs) => xs.map((x) => (x.id === llamado.id ? { ...x, atendidoAt: x.atendidoAt ?? new Date().toISOString() } : x)))
    setEnviando(null)
    await refrescar()
  }

  if (llamados.length === 0) return null
  return (
    <ul aria-label="Llamados del salón" className="grid gap-3">
      {llamados.map((l) => (
        <li key={l.id}>
          <TarjetaLlamado
            llamado={l}
            enviando={enviando === l.id}
            error={error?.id === l.id ? error.texto : null}
            onVoy={() => void voy(l)}
          />
        </li>
      ))}
    </ul>
  )
}
