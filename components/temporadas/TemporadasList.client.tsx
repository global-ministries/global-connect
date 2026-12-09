"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Calendar, Edit } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import { useRouter } from "next/navigation"
import { TarjetaSistema, BotonSistema, BadgeSistema } from "@/components/ui/sistema-diseno"
import { useNotificaciones } from "@/hooks/use-notificaciones"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

/**
 * Manual Activar / Desactivar only flips `activa`. It stays (other workflows
 * may depend on it), but asks first: opening a season is publishing it from
 * the planner, which also closes the previous season of its cohort and
 * activates its groups (T9a of odd/tasks/planner-gdv.md; S12, S19).
 */
const CONFIRMACION = {
  activar: {
    accion: "Activar",
    consecuencia: "Activar a mano no cierra la temporada anterior de su cohorte ni activa sus grupos. Para abrir una temporada nueva, publícala desde el planificador.",
  },
  desactivar: {
    accion: "Desactivar",
    consecuencia: "Desactivar a mano no archiva sus grupos. Al publicar la siguiente temporada de su cohorte desde el planificador, esta se cierra sola.",
  },
} as const

type Temporada = {
  id: string
  nombre: string
  fecha_inicio: string
  fecha_fin: string
  activa: boolean
}

export default function TemporadasListClient({
  temporadas,
  userRoles = [],
  puedeEditar = false,
}: {
  temporadas: Temporada[]
  userRoles?: string[]
  /** Whether the person may open /grupos-vida/temporadas/[id]/edit (the page decides with its route rule). */
  puedeEditar?: boolean
}) {
  const router = useRouter()
  const toast = useNotificaciones()
  const [selectedSeasons, setSelectedSeasons] = useState<string[]>([])
  const [isUpdating, setIsUpdating] = useState(false)
  const [updatingAction, setUpdatingAction] = useState<'activar' | 'desactivar' | null>(null)
  const [confirmando, setConfirmando] = useState<'activar' | 'desactivar' | null>(null)

  const puedeGestionarEnLote = useMemo(() =>
    (userRoles || []).some(role =>
      ['admin', 'pastor', 'director-general'].includes(role)
    ), [userRoles]);

  const handleUpdateStatus = async (status: boolean) => {
    if (selectedSeasons.length === 0 || isUpdating) return;

    setUpdatingAction(status ? 'activar' : 'desactivar')
    setIsUpdating(true);
    try {
      const res = await fetch('/api/temporadas/bulk-update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seasonIds: selectedSeasons, status }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Error al actualizar las temporadas.');
      }

      toast.success(`${data.count} temporadas han sido actualizadas.`);

      // Forzar la recarga de datos desde el servidor para reflejar los cambios
      router.refresh();
      setSelectedSeasons([]);

    } catch (e: any) {
      toast.error(e.message || 'Error al actualizar las temporadas.');
    } finally {
      setIsUpdating(false);
      setUpdatingAction(null)
    }
  };

  return (
    <div className="space-y-6">
      {puedeGestionarEnLote && selectedSeasons.length > 0 && (
        <TarjetaSistema className="p-4 bg-orange-50 border-orange-200">
          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-4 gap-2">
            <span className="text-sm font-medium text-foreground whitespace-nowrap">{selectedSeasons.length} seleccionados</span>
            <div className="flex items-center gap-2 flex-wrap">
              <BotonSistema onClick={() => setConfirmando('activar')} tamaño="sm" cargando={isUpdating && updatingAction === 'activar'} disabled={isUpdating}>
                {isUpdating && updatingAction === 'activar' ? 'Activando...' : 'Activar'}
              </BotonSistema>
              <BotonSistema onClick={() => setConfirmando('desactivar')} tamaño="sm" variante="secundario" cargando={isUpdating && updatingAction === 'desactivar'} disabled={isUpdating}>
                {isUpdating && updatingAction === 'desactivar' ? 'Desactivando...' : 'Desactivar'}
              </BotonSistema>
              <BotonSistema onClick={() => setSelectedSeasons([])} tamaño="sm" variante="ghost" disabled={isUpdating}>
                Cancelar
              </BotonSistema>
            </div>
          </div>
        </TarjetaSistema>
      )}

      <AlertDialog open={confirmando !== null} onOpenChange={(abierto) => { if (!abierto) setConfirmando(null) }}>
        {confirmando && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                ¿{CONFIRMACION[confirmando].accion} {selectedSeasons.length} {selectedSeasons.length === 1 ? "temporada" : "temporadas"} a mano?
              </AlertDialogTitle>
              <AlertDialogDescription>{CONFIRMACION[confirmando].consecuencia}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <BotonSistema asChild variante="ghost" tamaño="sm">
                <Link href="/grupos-vida/planificar">Ir al planificador</Link>
              </BotonSistema>
              <BotonSistema type="button" variante="secundario" tamaño="sm" onClick={() => setConfirmando(null)}>
                Cancelar
              </BotonSistema>
              <BotonSistema
                type="button"
                variante="primario"
                tamaño="sm"
                onClick={() => {
                  const activar = confirmando === 'activar'
                  setConfirmando(null)
                  void handleUpdateStatus(activar)
                }}
              >
                {CONFIRMACION[confirmando].accion} de todos modos
              </BotonSistema>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>

      {/* Lista de Temporadas - Vista Desktop */}
      <div className="hidden md:block">
        <TarjetaSistema>
          <div className="overflow-hidden">
            <table className="w-full divide-y divide-border">
              <thead>
                <tr>
                  {puedeGestionarEnLote && (
                    <th className="px-4 py-3">
                      <Checkbox
                        checked={temporadas.length > 0 && selectedSeasons.length === temporadas.length}
                        onCheckedChange={(checked) => {
                          setSelectedSeasons(checked ? temporadas.map(t => t.id) : [])
                        }}
                        aria-label="Seleccionar todas las temporadas"
                      />
                    </th>
                  )}
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Nombre</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Fecha de Inicio</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Fecha de Fin</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Estado</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {temporadas && temporadas.length > 0 ? (
                  temporadas.map(temporada => (
                    <tr key={temporada.id} className={cn("hover:bg-accent/50 transition-colors", selectedSeasons.includes(temporada.id) && 'bg-orange-50')}>
                      {puedeGestionarEnLote && (
                        <td className="px-4 py-4">
                          <Checkbox
                            checked={selectedSeasons.includes(temporada.id)}
                            onCheckedChange={(checked) => {
                              setSelectedSeasons(prev =>
                                checked
                                  ? [...prev, temporada.id]
                                  : prev.filter(id => id !== temporada.id)
                              )
                            }}
                            aria-label={`Seleccionar temporada ${temporada.nombre}`}
                          />
                        </td>
                      )}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="font-medium text-foreground">{temporada.nombre}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                        {new Date(temporada.fecha_inicio).toLocaleDateString('es-ES')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground hidden lg:table-cell">
                        {new Date(temporada.fecha_fin).toLocaleDateString('es-ES')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap hidden lg:table-cell">
                        <BadgeSistema
                          variante={temporada.activa ? "success" : "default"}
                          tamaño="sm"
                        >
                          {temporada.activa ? "Activa" : "Inactiva"}
                        </BadgeSistema>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {puedeEditar && (
                          <Link href={`/grupos-vida/temporadas/${temporada.id}/edit`}>
                            <BotonSistema variante="ghost" tamaño="sm">
                              <Edit className="w-4 h-4" />
                            </BotonSistema>
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={puedeGestionarEnLote ? 6 : 5} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <Calendar className="w-12 h-12 text-muted-foreground/30" />
                        <div>
                          <p className="text-muted-foreground font-medium">No hay temporadas registradas</p>
                          <p className="text-muted-foreground/50 text-sm">Crea tu primera temporada para comenzar</p>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </TarjetaSistema>
      </div>

      {/* Lista de Temporadas - Vista Mobile */}
      <div className="md:hidden space-y-4">
        {temporadas && temporadas.length > 0 ? (
          temporadas.map(temporada => (
            <TarjetaSistema key={temporada.id} className={cn("p-4 relative", puedeGestionarEnLote && "pr-12", selectedSeasons.includes(temporada.id) && 'bg-orange-50 border-orange-200')}>
              {puedeGestionarEnLote && (
                <div className="absolute top-3 right-3">
                  <Checkbox
                    checked={selectedSeasons.includes(temporada.id)}
                    onCheckedChange={(checked) => {
                      setSelectedSeasons(prev =>
                        checked
                          ? [...prev, temporada.id]
                          : prev.filter(id => id !== temporada.id)
                      )
                    }}
                    aria-label={`Seleccionar temporada ${temporada.nombre}`}
                  />
                </div>
              )}
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center shrink-0">
                      <Calendar className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-foreground truncate">{temporada.nombre}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <BadgeSistema
                          variante={temporada.activa ? "success" : "default"}
                          tamaño="sm"
                        >
                          {temporada.activa ? "Activa" : "Inactiva"}
                        </BadgeSistema>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">Inicio:</span>
                      <span>{new Date(temporada.fecha_inicio).toLocaleDateString('es-ES')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">Fin:</span>
                      <span>{new Date(temporada.fecha_fin).toLocaleDateString('es-ES')}</span>
                    </div>
                  </div>
                </div>

                {puedeEditar && (
                  <div className="ml-3">
                    <Link href={`/grupos-vida/temporadas/${temporada.id}/edit`}>
                      <BotonSistema variante="ghost" tamaño="sm">
                        <Edit className="w-4 h-4" />
                      </BotonSistema>
                    </Link>
                  </div>
                )}
              </div>
            </TarjetaSistema>
          ))
        ) : (
          <TarjetaSistema className="p-8">
            <div className="text-center">
              <Calendar className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">No hay temporadas registradas</h3>
              <p className="text-muted-foreground mb-6">Crea tu primera temporada para comenzar a organizar los períodos de tu organización</p>
            </div>
          </TarjetaSistema>
        )}
      </div>
    </div>
  )
}
