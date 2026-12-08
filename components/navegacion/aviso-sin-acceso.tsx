'use client'

import { useEffect } from 'react'

import { useNotificaciones } from '@/hooks/use-notificaciones'

export const MENSAJE_SIN_ACCESO = 'No tienes acceso a esa sección'

const MARCA = 'sin-acceso'

/**
 * The notice of a denied page (odd/tasks/guardian-unico.md, S3): exigirAcceso
 * (lib/navegacion/acceso.ts) sends the person to /dashboard?sin-acceso=1 and
 * Inicio renders this. It shows the toast once and drops the flag from the
 * URL, so a reload or a second effect run (StrictMode) does not repeat it.
 */
export function AvisoSinAcceso() {
  const toast = useNotificaciones()

  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has(MARCA)) return
    url.searchParams.delete(MARCA)
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    toast.error(MENSAJE_SIN_ACCESO)
  }, [toast])

  return null
}
