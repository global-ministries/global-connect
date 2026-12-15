"use client"

import { useMemo, useState, useCallback, useEffect, type FormEvent } from "react"
import Link from "next/link"
import { Trash2, Plus, Users2 } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import FiltrosGrupos, { type FiltrosGruposState } from "@/components/ui/FiltrosGrupos"
import { PanelLateralSistema } from "@/components/ui/panel-lateral-sistema"
import { BarraHerramientas, BotonFiltrosMovil } from "@/components/ui/barra-herramientas"
import { EstadoVacioSistema } from "@/components/ui/estado-vacio-sistema"
import { cn } from "@/lib/utils"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { TarjetaSistema, BotonSistema, BadgeSistema } from "@/components/ui/sistema-diseno"
import { BotonFlotante } from "@/components/ui/BotonFlotante"
import { MetricasInicio } from "@/components/inicio/metricas-inicio"
import { TabsSistema, TabsList, TabsTrigger, TabsContent } from "@/components/ui/TabsSistema"
import { useNotificaciones } from "@/hooks/use-notificaciones"

type Segmento = { id: string; nombre: string }
type Temporada = { id: string; nombre: string }
type Municipio = { id: string; nombre: string }
type Parroquia = { id: string; nombre: string; municipio_id: string }

type Grupo = {
  id: string
  nombre: string
  activo: boolean
  eliminado?: boolean
  segmento_nombre?: string | null
  temporada_nombre?: string | null
  municipio_nombre?: string | null
  parroquia_nombre?: string | null
  lideres?: Array<{ id: string; nombre_completo?: string | null; rol?: string | null }>
  // opcionales del RPC futuro
  fecha_creacion?: string | null
  miembros_count?: number | null
  supervisado_por_mi?: boolean | null
  soy_miembro?: boolean | null
  soy_lider?: boolean | null
  estado_temporal?: 'actual' | 'pasado' | 'futuro'
}

type SearchParamsLike = Pick<URLSearchParams, 'get'>

function getEstadoFiltro(value: string | null): FiltrosGruposState['estado'] {
  if (value === 'activo' || value === 'inactivo' || value === 'eliminado') return value
  return undefined
}

function getFiltrosFromSearchParams(sp: SearchParamsLike | null): FiltrosGruposState {
  return {
    segmentoId: sp?.get('segmentoId') || undefined,
    temporadaId: sp?.get('temporadaId') || undefined,
    estado: getEstadoFiltro(sp?.get('estado') || null),
    municipioId: sp?.get('municipioId') || undefined,
    parroquiaId: sp?.get('parroquiaId') || undefined,
  }
}

export default function GruposListClient({
  grupos,
  segmentos,
  temporadas,
  municipios,
  parroquias,
  totalCount = 0,
  pageSize = 100,
  canCreate = false,
  canDelete = false,
  canRestore = false,
  userRoles = [],
  filtroEstado,
  hayMisGrupos = false,
  preActuales,
  prePasados,
  preMios,
  preFuturos,
  totalActuales,
  totalPasados,
  totalMios,
  totalFuturos,
}: {
  grupos: Grupo[]
  segmentos: Segmento[]
  temporadas: Temporada[]
  municipios?: Municipio[]
  parroquias?: Parroquia[]
  totalCount?: number
  pageSize?: number
  canCreate?: boolean
  canDelete?: boolean
  canRestore?: boolean
  userRoles?: string[]
  filtroEstado?: string | undefined
  hayMisGrupos?: boolean
  preActuales?: Grupo[]
  prePasados?: Grupo[]
  preMios?: Grupo[]
  preFuturos?: Grupo[]
  totalActuales?: number
  totalPasados?: number
  totalMios?: number
  totalFuturos?: number
}) {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const filtros = useMemo(() => getFiltrosFromSearchParams(sp), [sp])
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const [selectedGroups, setSelectedGroups] = useState<string[]>([])
  const [isUpdating, setIsUpdating] = useState(false)
  const [updatingAction, setUpdatingAction] = useState<'activar' | 'desactivar' | null>(null)
  const initialTab = (sp?.get('tab') as 'actuales' | 'pasados' | 'futuros' | 'mios' | null) || 'actuales'
  const [pestanaActiva, setPestanaActiva] = useState<'actuales' | 'pasados' | 'futuros' | 'mios'>(initialTab)

  // Search as in Usuarios: the box edits a draft and Enter applies it as ?q= (the server filters every tab).
  const q = (sp?.get('q') ?? '').trim()
  const [borrador, setBorrador] = useState(q)
  const [qVista, setQVista] = useState(q)
  // The draft follows the applied search when the URL changes from outside (Back, a link).
  if (qVista !== q) {
    setQVista(q)
    setBorrador(q)
  }

  const escribirBusqueda = useCallback((siguiente: string) => {
    const params = new URLSearchParams(sp?.toString() || '')
    if (siguiente) params.set('q', siguiente)
    else params.delete('q')
    // Another search is another list: every tab starts again at page 1.
    for (const pagina of ['page', 'page_actuales', 'page_pasados', 'page_mios', 'page_futuros']) params.delete(pagina)
    const consulta = params.toString()
    // usePathname is typed string | null in the build's type check.
    const ruta = pathname ?? '/grupos-vida'
    router.replace(consulta ? `${ruta}?${consulta}` : ruta, { scroll: false })
  }, [pathname, router, sp])

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const siguiente = borrador.trim()
    setBorrador(siguiente)
    if (siguiente !== q) escribirBusqueda(siguiente)
  }

  function limpiarBusqueda() {
    setBorrador('')
    escribirBusqueda('')
  }

  const puedeGestionarEnLote = useMemo(() =>
    (userRoles || []).some(role =>
      ['admin', 'pastor', 'director-general'].includes(role)
    ), [userRoles]);

  const segmentoNombreById = useMemo(() => {
    const m = new Map<string, string>()
    segmentos.forEach(s => m.set(s.id, s.nombre))
    return m
  }, [segmentos])

  const onTabChange = useCallback((v: string) => {
    const next = (v as 'actuales' | 'pasados' | 'futuros' | 'mios')
    setPestanaActiva(next)
    const params = new URLSearchParams(sp?.toString() || '')
    params.set('tab', next)
    // reiniciar página de la pestaña activa
    const paramName = next === 'actuales' ? 'page_actuales' : next === 'pasados' ? 'page_pasados' : next === 'mios' ? 'page_mios' : 'page_futuros'
    params.set(paramName, '1')
    // limpiar parámetro legacy
    params.delete('page')
    router.replace(`${pathname}?${params.toString()}`)
  }, [pathname, router, sp])

  useEffect(() => {
    const t = (sp?.get('tab') as 'actuales' | 'pasados' | 'futuros' | 'mios' | null) || 'actuales'
    setPestanaActiva(t)
  }, [sp])

  const temporadaNombreById = useMemo(() => {
    const m = new Map<string, string>()
    temporadas.forEach(t => m.set(t.id, t.nombre))
    return m
  }, [temporadas])

  // Los grupos ya vienen filtrados desde el servidor
  const toast = useNotificaciones()
  const [internalGrupos, setInternalGrupos] = useState<Grupo[]>(grupos)
  useEffect(() => {
    setInternalGrupos(grupos)
    setSelectedGroups([]) // Limpiar selección si los datos de grupos cambian
  }, [grupos])

  const eliminarGrupo = useCallback(async (id: string, nombre: string) => {
    if (!canDelete) return
    const confirmar = window.confirm(`¿Enviar a la papelera el grupo "${nombre}"? Podrás restaurarlo luego si tienes permisos.`)
    if (!confirmar) return
    try {
      const res = await fetch(`/api/grupos/${id}`, { method: 'DELETE' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || !body.ok) {
        toast.error(body.error || `Error al eliminar (HTTP ${res.status})`)
        return
      }
      // Si no estamos en vista 'eliminado' quitamos la fila inmediatamente; si estamos en 'eliminado' (raro) la dejamos actualizada
      setInternalGrupos(prev => prev
        .map(g => g.id === id ? { ...g, eliminado: true, activo: false } : g)
        .filter(g => (filtroEstado === 'eliminado') || !g.eliminado ? true : (filtroEstado === 'eliminado'))
      )
      toast.success(`"${nombre}" ahora está en la papelera.`)
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Error desconocido')
    }
  }, [canDelete, toast, filtroEstado])

  const restaurarGrupo = useCallback(async (id: string, nombre: string) => {
    if (!canRestore) return
    try {
      const res = await fetch(`/api/grupos/${id}/restore`, { method: 'POST' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || !body.ok) {
        toast.error(body.error || `Error al restaurar (HTTP ${res.status})`)
        return
      }
      setInternalGrupos(prev => prev
        .map(g => g.id === id ? { ...g, eliminado: false, activo: true } : g)
        // Si estamos viendo sólo eliminados, al restaurar lo removemos de la lista
        .filter(g => filtroEstado === 'eliminado' ? g.eliminado : true)
      )
      toast.success(`"${nombre}" ha sido restaurado.`)
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Error desconocido')
    }
  }, [canRestore, toast, filtroEstado])

  // Aplicar filtro estado 'eliminado' client-side adicionalmente (ya se filtró en server, pero refuerzo por seguridad si cambian props sin recarga)
  
  const gruposActuales = useMemo(() => (preActuales && preActuales.length > 0) ? preActuales : internalGrupos.filter(g => (g.estado_temporal ?? (g.activo ? 'actual' : 'pasado')) === 'actual'), [preActuales, internalGrupos])
  const gruposPasados = useMemo(() => (prePasados && prePasados.length > 0) ? prePasados : internalGrupos.filter(g => (g.estado_temporal ?? (g.activo ? 'actual' : 'pasado')) === 'pasado'), [prePasados, internalGrupos])
  const gruposFuturos = useMemo(() => (preFuturos && preFuturos.length > 0) ? preFuturos : internalGrupos.filter(g => g.estado_temporal === 'futuro'), [preFuturos, internalGrupos])
  const gruposMios = useMemo(() => (preMios && preMios.length > 0) ? preMios : internalGrupos.filter(g => !!g.soy_miembro), [preMios, internalGrupos])
  const mostrarFuturos = useMemo(() => {
    const esSuperior = (userRoles || []).some(r => ['admin', 'pastor', 'director-general', 'director-etapa'].includes(r))
    // The open tab stays while a search empties it, so its empty state can say why.
    return esSuperior && (gruposFuturos.length > 0 || pestanaActiva === 'futuros')
  }, [userRoles, gruposFuturos.length, pestanaActiva])

  const mostrarMisGrupos = useMemo(() => hayMisGrupos || gruposMios.length > 0 || pestanaActiva === 'mios', [hayMisGrupos, gruposMios.length, pestanaActiva])

  const listaMostrada = useMemo(() => {
    let base: Grupo[]
    if (filtros.temporadaId) {
      // Cuando se filtra por temporada, combinar TODAS las tabs para buscar en todos los grupos
      // ya que cada tab solo tiene su subset (actuales, pasados, futuros)
      const seen = new Set<string>()
      const all: Grupo[] = []
      for (const g of [...gruposActuales, ...gruposPasados, ...gruposFuturos, ...gruposMios]) {
        if (!seen.has(g.id)) {
          seen.add(g.id)
          all.push(g)
        }
      }
      base = all
    } else if (pestanaActiva === 'actuales') {
      base = gruposActuales
    } else if (pestanaActiva === 'pasados') {
      base = gruposPasados
    } else if (pestanaActiva === 'futuros') {
      base = gruposFuturos
    } else {
      base = gruposMios
    }

    // Aplicar filtros del panel de filtros
    if (filtros.segmentoId) {
      const segNombre = segmentoNombreById.get(filtros.segmentoId)
      if (segNombre) base = base.filter(g => g.segmento_nombre === segNombre)
    }
    if (filtros.temporadaId) {
      const tempNombre = temporadaNombreById.get(filtros.temporadaId)
      if (tempNombre) base = base.filter(g => g.temporada_nombre === tempNombre)
    }
    if (filtros.estado) {
      if (filtros.estado === 'activo') base = base.filter(g => g.activo && !g.eliminado)
      else if (filtros.estado === 'inactivo') base = base.filter(g => !g.activo && !g.eliminado)
      else if (filtros.estado === 'eliminado') base = base.filter(g => !!g.eliminado)
    }
    if (filtros.municipioId) {
      const munNombre = municipios?.find(m => m.id === filtros.municipioId)?.nombre
      if (munNombre) base = base.filter(g => g.municipio_nombre === munNombre)
    }
    if (filtros.parroquiaId) {
      const parNombre = parroquias?.find(p => p.id === filtros.parroquiaId)?.nombre
      if (parNombre) base = base.filter(g => g.parroquia_nombre === parNombre)
    }

    return base
  }, [pestanaActiva, gruposActuales, gruposPasados, gruposFuturos, gruposMios, filtros, segmentoNombreById, temporadaNombreById, municipios, parroquias])

  const totalPorPestana = useMemo(() => {
    switch (pestanaActiva) {
      case 'actuales': return totalActuales ?? totalCount
      case 'pasados': return totalPasados ?? totalCount
      case 'mios': return totalMios ?? totalCount
      case 'futuros': return totalFuturos ?? totalCount
    }
  }, [pestanaActiva, totalActuales, totalPasados, totalMios, totalFuturos, totalCount])

  const pageParam = useMemo(() => (
    pestanaActiva === 'actuales' ? 'page_actuales' :
      pestanaActiva === 'pasados' ? 'page_pasados' :
        pestanaActiva === 'mios' ? 'page_mios' : 'page_futuros'
  ), [pestanaActiva])

  const onFiltrosChange = useCallback((f: FiltrosGruposState) => {
    const current = new URLSearchParams(sp?.toString() || '')
    const next = new URLSearchParams(current.toString())
    const setOrDel = (k: string, v?: string) => {
      if (v) next.set(k, v)
      else next.delete(k)
    }

    setOrDel('segmentoId', f.segmentoId)
    setOrDel('temporadaId', f.temporadaId)
    setOrDel('estado', f.estado)
    setOrDel('municipioId', f.municipioId)
    setOrDel('parroquiaId', f.parroquiaId)
    next.delete('page')
    next.set(pageParam, '1')

    if (next.toString() !== current.toString()) {
      router.replace(`${pathname}?${next.toString()}`)
    }
  }, [pageParam, pathname, router, sp])

  function Listado({ lista }: { lista: Grupo[] }) {
    if (q && lista.length === 0) {
      return (
        <TarjetaSistema>
          <EstadoVacioSistema
            icono={Users2}
            titulo={`Ningún grupo coincide con "${q}"`}
            subtitulo="Prueba con otro nombre o usa «Limpiar búsqueda»."
            accion={<BotonSistema type="button" variante="outline" tamaño="sm" onClick={limpiarBusqueda}>Limpiar búsqueda</BotonSistema>}
          />
        </TarjetaSistema>
      )
    }
    return (
      <>
        {/* Lista responsiva - Desktop: tabla, Móvil: tarjetas */}
        <TarjetaSistema className="hidden md:block">
          <div className="overflow-hidden">
            <table className="w-full divide-y divide-border">
              <thead>
                <tr>
                  {puedeGestionarEnLote && (
                    <th className="px-4 py-3">
                      <Checkbox
                        checked={lista.length > 0 && selectedGroups.length === lista.length}
                        onCheckedChange={(checked) => {
                          setSelectedGroups(checked ? lista.map(g => g.id) : [])
                        }}
                        aria-label="Seleccionar todos los grupos"
                      />
                    </th>
                  )}
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Grupo</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Líder</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Segmento</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Temporada</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Estado</th>
                  {canDelete && (
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lista && lista.length > 0 ? (
                  lista.map((grupo) => (
                    <tr key={grupo.id} className={cn("hover:bg-accent/50 transition-colors", selectedGroups.includes(grupo.id) && 'bg-brand-tint')}>
                      {puedeGestionarEnLote && (
                        <td className="px-4 py-2">
                          <Checkbox
                            checked={selectedGroups.includes(grupo.id)}
                            onCheckedChange={(checked) => {
                              setSelectedGroups(prev =>
                                checked
                                  ? [...prev, grupo.id]
                                  : prev.filter(id => id !== grupo.id)
                              )
                            }}
                            aria-label={`Seleccionar grupo ${grupo.nombre}`}
                          />
                        </td>
                      )}
                      <td className="px-6 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div>
                            <Link href={`/grupos-vida/${grupo.id}`} className="hover:text-brand-text transition-colors">
                              <div className="flex items-center gap-2 font-medium text-foreground hover:underline cursor-pointer">
                                <span>{grupo.nombre}</span>
                                {/* Roles are categories, not statuses: neutral badge. */}
                                {grupo.supervisado_por_mi && (
                                  <BadgeSistema variante="default" tamaño="sm">Dir. etapa</BadgeSistema>
                                )}
                              </div>
                            </Link>
                            {(grupo.soy_lider || grupo.soy_miembro) && (
                              <div className="text-xs text-muted-foreground mt-0.5">
                                {grupo.soy_lider ? 'Soy líder' : 'Soy miembro'}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-2 whitespace-nowrap text-sm text-muted-foreground align-top">
                        {(() => {
                          if (!Array.isArray(grupo.lideres) || grupo.lideres.length === 0) return 'Sin líder asignado'
                          const leaders = grupo.lideres.filter(l => (l.rol || '').toLowerCase() === 'líder')
                          if (leaders.length === 0) return 'Sin líder asignado'
                          const coliders = grupo.lideres.filter(l => (l.rol || '').toLowerCase() === 'colíder')
                          const leaderNames = leaders.map(l => l.nombre_completo).filter(Boolean)
                          return (
                            <div className="flex flex-col gap-0.5">
                              {leaderNames.map((n, idx) => (
                                <span key={idx}>{n}</span>
                              ))}
                              {coliders.length > 0 && (
                                <BadgeSistema variante="default" tamaño="sm" className="mt-0.5 w-max">
                                  +{coliders.length} {coliders.length === 1 ? 'aprendiz' : 'aprendices'}
                                </BadgeSistema>
                              )}
                            </div>
                          )
                        })()}
                      </td>
                      <td className="px-6 py-2 whitespace-nowrap">
                        {/* Segments are categories, not statuses: one neutral pill. */}
                        <BadgeSistema variante="default" tamaño="sm">
                          {grupo.segmento_nombre || "Sin segmento"}
                        </BadgeSistema>
                      </td>
                      <td className="px-6 py-2 whitespace-nowrap text-sm text-muted-foreground hidden lg:table-cell">
                        {grupo.temporada_nombre || "Sin temporada"}
                      </td>
                      <td className="px-6 py-2 whitespace-nowrap hidden lg:table-cell">
                        {grupo.eliminado ? (
                          <BadgeSistema variante="default" tamaño="sm" className="bg-danger/10 text-danger-text border-danger/30">Eliminado</BadgeSistema>
                        ) : grupo.activo ? (
                          <BadgeSistema variante="success" tamaño="sm">Activo</BadgeSistema>
                        ) : (
                          <BadgeSistema variante="default" tamaño="sm">Inactivo</BadgeSistema>
                        )}
                      </td>
                      {canDelete && (
                        <td className="px-6 py-2 whitespace-nowrap text-sm">
                          {grupo.eliminado ? (
                            canRestore && (
                              <button
                                onClick={() => restaurarGrupo(grupo.id, grupo.nombre)}
                                className="inline-flex items-center gap-1 text-success-text hover:text-success-text/80 text-xs font-medium"
                              >Restaurar</button>
                            )
                          ) : (
                            <button
                              onClick={() => eliminarGrupo(grupo.id, grupo.nombre)}
                              className="inline-flex items-center gap-1 text-danger-text hover:text-danger-text/80 text-xs font-medium"
                            >
                              <Trash2 className="w-4 h-4" /> Papelera
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={puedeGestionarEnLote ? 6 : 5} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <Users2 className="w-12 h-12 text-muted-foreground/40" />
                        <div>
                          <p className="text-muted-foreground font-medium">No hay grupos registrados</p>
                          <p className="text-muted-foreground/70 text-sm">No hay grupos que coincidan con los filtros</p>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </TarjetaSistema>

        {/* Vista móvil - Tarjetas */}
        <div className="md:hidden space-y-4">
          {lista && lista.length > 0 ? (
            lista.map((grupo) => (
              <TarjetaSistema key={grupo.id} className={cn("p-4 relative", puedeGestionarEnLote && "pr-12", selectedGroups.includes(grupo.id) && 'bg-brand-tint border-brand')}>
                {puedeGestionarEnLote && (
                  <div className="absolute top-3 right-3">
                    <Checkbox
                      checked={selectedGroups.includes(grupo.id)}
                      onCheckedChange={(checked) => {
                        setSelectedGroups(prev =>
                          checked
                            ? [...prev, grupo.id]
                            : prev.filter(id => id !== grupo.id)
                        )
                      }}
                      aria-label={`Seleccionar grupo ${grupo.nombre}`}
                    />
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0">
                        <Link href={`/grupos-vida/${grupo.id}`} className="hover:text-brand-text transition-colors">
                          <h3 className="font-semibold text-foreground truncate hover:underline cursor-pointer flex items-center gap-2">
                            <span className="truncate">{grupo.nombre}</span>
                            {grupo.supervisado_por_mi && (
                              <BadgeSistema variante="default" tamaño="sm" className="flex-shrink-0">Dir. etapa</BadgeSistema>
                            )}
                          </h3>
                        </Link>
                        {(grupo.soy_lider || grupo.soy_miembro) && (
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {grupo.soy_lider ? 'Soy líder' : 'Soy miembro'}
                          </div>
                        )}
                      </div>
                      {grupo.eliminado ? (
                        <BadgeSistema variante="default" tamaño="sm" className="ml-2 flex-shrink-0 bg-danger/10 text-danger-text border-danger/30">Eliminado</BadgeSistema>
                      ) : grupo.activo ? (
                        <BadgeSistema variante="success" tamaño="sm" className="ml-2 flex-shrink-0">Activo</BadgeSistema>
                      ) : (
                        <BadgeSistema variante="default" tamaño="sm" className="ml-2 flex-shrink-0">Inactivo</BadgeSistema>
                      )}
                    </div>
                    <div className="space-y-1 text-sm text-muted-foreground">
                      <div>
                        <span className="font-medium">Líder:</span>{" "}
                        <span>
                          {(() => {
                            if (!Array.isArray(grupo.lideres) || grupo.lideres.length === 0) return 'Sin líder asignado'
                            const leaders = grupo.lideres.filter(l => (l.rol || '').toLowerCase() === 'líder')
                            if (leaders.length === 0) return 'Sin líder asignado'
                            const coliders = grupo.lideres.filter(l => (l.rol || '').toLowerCase() === 'colíder')
                            const leaderNames = leaders.map(l => l.nombre_completo).filter(Boolean)
                            return (
                              <span className="inline-flex flex-col gap-0.5">
                                {leaderNames.map((n, idx) => (
                                  <span key={idx}>{n}</span>
                                ))}
                                {coliders.length > 0 && (
                                  <BadgeSistema variante="default" tamaño="sm" className="mt-0.5 w-max">
                                    +{coliders.length} {coliders.length === 1 ? 'aprendiz' : 'aprendices'}
                                  </BadgeSistema>
                                )}
                              </span>
                            )
                          })()}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">Segmento:</span>
                        <BadgeSistema variante="default" tamaño="sm">
                          {grupo.segmento_nombre || "Sin segmento"}
                        </BadgeSistema>
                      </div>
                    </div>
                  </div>
                </div>
              </TarjetaSistema>
            ))
          ) : (
            <TarjetaSistema className="p-8">
              <div className="text-center">
                <Users2 className="w-16 h-16 text-muted-foreground/40 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-foreground mb-2">No hay grupos disponibles</h3>
                <p className="text-muted-foreground mb-6">No hay grupos que coincidan con los filtros seleccionados</p>
                {canCreate && (
                  <Link href="/grupos-vida/crear">
                    <BotonSistema variante="primario">
                      <Plus className="w-4 h-4 mr-2" />
                      Crear Primer Grupo
                    </BotonSistema>
                  </Link>
                )}
              </div>
            </TarjetaSistema>
          )}
        </div>
      </>
    )
  }

  const handleUpdateStatus = async (status: boolean) => {
    if (selectedGroups.length === 0 || isUpdating) return;

    setUpdatingAction(status ? 'activar' : 'desactivar')
    setIsUpdating(true);
    try {
      const res = await fetch('/api/grupos/bulk-update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupIds: selectedGroups, status }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Error al actualizar los grupos.');
      }

      toast.success(`${data.count} grupos han sido actualizados.`);

      // Forzar la recarga de datos desde el servidor para reflejar los cambios
      router.refresh();
      setSelectedGroups([]);

    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Error al actualizar los grupos.');
    } finally {
      setIsUpdating(false);
      setUpdatingAction(null)
    }
  };

  // KPIs dinámicos según filtros
  // KPIs siempre muestran totales de la pestaña actual (temporada), sin filtros del panel
  const baseKpi = useMemo(() => {
    if (pestanaActiva === 'actuales') return gruposActuales
    if (pestanaActiva === 'pasados') return gruposPasados
    if (pestanaActiva === 'futuros') return gruposFuturos
    return gruposMios
  }, [pestanaActiva, gruposActuales, gruposPasados, gruposFuturos, gruposMios])

  const kpis = useMemo(() => {
    const total = baseKpi.length
    const activos = baseKpi.filter(g => g.activo).length
    const ahora = new Date()
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
    const finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0)
    const nuevosMes = baseKpi.filter(g => {
      if (!g.fecha_creacion) return false
      const d = new Date(g.fecha_creacion)
      return d >= inicioMes && d <= finMes
    }).length
    const totalMiembros = baseKpi.reduce((acc, g) => acc + (g.miembros_count ?? 0), 0)
    return { total, activos, nuevosMes, totalMiembros }
  }, [baseKpi])

  const filtrosActivos = useMemo(() => {
    let n = 0
    if (filtros.segmentoId) n++
    if (filtros.temporadaId) n++
    if (filtros.estado) n++
    if (filtros.municipioId) n++
    if (filtros.parroquiaId) n++
    return n
  }, [filtros])

  return (
    <div className="space-y-6">
      {puedeGestionarEnLote && selectedGroups.length > 0 && (
        <TarjetaSistema className="p-4 bg-brand-tint border-brand">
          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-4 gap-2">
            <span className="text-sm font-medium text-foreground whitespace-nowrap">{selectedGroups.length} seleccionados</span>
            <div className="flex items-center gap-2 flex-wrap">
              <BotonSistema onClick={() => handleUpdateStatus(true)} tamaño="sm" cargando={isUpdating && updatingAction === 'activar'} disabled={isUpdating}>
                {isUpdating && updatingAction === 'activar' ? 'Activando...' : 'Activar'}
              </BotonSistema>
              <BotonSistema onClick={() => handleUpdateStatus(false)} tamaño="sm" variante="secundario" cargando={isUpdating && updatingAction === 'desactivar'} disabled={isUpdating}>
                {isUpdating && updatingAction === 'desactivar' ? 'Desactivando...' : 'Desactivar'}
              </BotonSistema>
              <BotonSistema onClick={() => setSelectedGroups([])} tamaño="sm" variante="ghost" disabled={isUpdating}>
                Cancelar
              </BotonSistema>
            </div>
          </div>
        </TarjetaSistema>
      )}
      <form role="search" onSubmit={buscar} className="space-y-1.5">
        <BarraHerramientas
          busqueda={{
            valor: borrador,
            onCambio: setBorrador,
            placeholder: 'Buscar por nombre, líder, segmento o zona',
            etiqueta: 'Buscar grupos',
          }}
          filtrosActivos={filtrosActivos}
          onAbrirFiltros={() => setFiltrosAbiertos(true)}
          filtrosAbiertos={filtrosAbiertos}
        />
        {borrador.trim() !== q && <p className="px-1 text-xs text-muted-foreground">Enter para buscar</p>}
      </form>

      {/* Figures of the tab: the shared metric cards (2×2 compact on phone, 4 from lg). */}
      <MetricasInicio
        etiqueta="Resumen de grupos"
        metricas={[
          { id: 'total', etiqueta: 'Total de grupos', valor: kpis.total, tono: 'muted' },
          { id: 'activos', etiqueta: 'Grupos activos', valor: kpis.activos, total: kpis.total, tono: 'success' },
          { id: 'nuevos', etiqueta: 'Nuevos este mes', valor: kpis.nuevosMes, tono: 'muted' },
          { id: 'miembros', etiqueta: 'Miembros en grupos', valor: kpis.totalMiembros, tono: 'muted' },
        ]}
      />

      <h3 className="text-lg lg:text-xl font-bold text-foreground">Lista de Grupos</h3>

      {/* Pestañas + filtros en la misma fila */}
      <TabsSistema value={pestanaActiva} onValueChange={onTabChange}>
        <div className="flex items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="actuales">Grupos Actuales</TabsTrigger>
            <TabsTrigger value="pasados">Grupos Pasados</TabsTrigger>
            {mostrarMisGrupos && <TabsTrigger value="mios">Mis Grupos</TabsTrigger>}
            {mostrarFuturos && <TabsTrigger value="futuros">Grupos Futuros</TabsTrigger>}
          </TabsList>
          <div className="flex items-center gap-2 shrink-0">
            {/* The toolbar hides its Filtros below md; phones open the same panel from here. */}
            <div className="md:hidden">
              <BotonFiltrosMovil filtrosActivos={filtrosActivos} onClick={() => setFiltrosAbiertos(true)} filtrosAbiertos={filtrosAbiertos} />
            </div>
            <PanelLateralSistema abierto={filtrosAbiertos} onAbiertoChange={setFiltrosAbiertos} titulo="Filtros de grupos">
              {/* FiltrosGrupos brings its own 24px padding; cancel the panel body padding. */}
              <div className="-mx-4 -my-4 sm:-mx-6">
                <FiltrosGrupos filtros={filtros} onFiltrosChange={onFiltrosChange} segmentos={segmentos} temporadas={temporadas} municipios={municipios || []} parroquias={parroquias || []} />
              </div>
            </PanelLateralSistema>
            {canCreate && (
              <Link href="/grupos-vida/crear" className="hidden md:block">
                <BotonSistema variante="primario" tamaño="sm">
                  <Plus className="w-4 h-4 flex-shrink-0" />
                  <span className="ml-2">Crear Grupo</span>
                </BotonSistema>
              </Link>
            )}
          </div>
        </div>

        <TabsContent value="actuales">
          <Listado lista={listaMostrada} />
        </TabsContent>
        <TabsContent value="pasados">
          <Listado lista={listaMostrada} />
        </TabsContent>
        {mostrarMisGrupos && (
          <TabsContent value="mios">
            <Listado lista={listaMostrada} />
          </TabsContent>
        )}
        {mostrarFuturos && (
          <TabsContent value="futuros">
            <Listado lista={listaMostrada} />
          </TabsContent>
        )}
      </TabsSistema>

      {/* Paginación y tamaño de página */}
      {(totalPorPestana ?? 0) > 0 && (
        <div className="pt-6 mt-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <span className="text-sm text-muted-foreground select-none">Página {Number(sp?.get(pageParam) || '1')} de {Math.max(1, Math.ceil((totalPorPestana || 0) / pageSize))}</span>
          </div>
          <PaginationControls totalCount={totalPorPestana || 0} pageSize={pageSize} pageParam={pageParam} />
        </div>
      )}

      {/* FAB móvil para crear grupo */}
      {canCreate && (
        <BotonFlotante href="/grupos-vida/crear" label="Crear grupo" />
      )}
    </div>
  )
}

function PaginationControls({ totalCount, pageSize, pageParam }: { totalCount: number; pageSize: number; pageParam: string }) {
  const sp = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const page = Number(sp?.get(pageParam) || '1')
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  // Si no hay más de una página, no renderizar controles
  if (totalPages <= 1) return null
  const updatePage = (next: number) => {
    const n = Math.min(Math.max(1, next), totalPages)
    if (n === page) return
    const params = new URLSearchParams(sp?.toString() || '')
    params.set(pageParam, String(n))
    router.replace(`${pathname}?${params.toString()}`)
  }
  return totalPages > 1 ? (
    <div className="flex gap-2" aria-label="Controles de paginación">
      <BotonSistema
        variante="outline"
        tamaño="sm"
        onClick={() => updatePage(page - 1)}
        disabled={page === 1}
      >Anterior</BotonSistema>
      <BotonSistema
        variante="outline"
        tamaño="sm"
        onClick={() => updatePage(page + 1)}
        disabled={page >= totalPages}
      >Siguiente</BotonSistema>
    </div>
  ) : null
}
