"use client"

import Link from 'next/link'
import {
    TarjetaSistema,
    TituloSistema,
    TextoSistema,
    BadgeSistema
} from '@/components/ui/sistema-diseno'
import { MetricasInicio } from '@/components/inicio/metricas-inicio'
import { FONDO_TONO, PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import { GraficoAsistencia } from '@/components/copiloto/graficos-copiloto'
import { Users, Calendar, ChevronRight, Eye } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DashboardRiesgo } from '@/lib/types/asistencia-avanzada.types'

// ─── Constantes de estilo ──────────────────────────────────────────

const NIVELES = ['normal', 'atencion', 'riesgo', 'critico'] as const
type Nivel = (typeof NIVELES)[number]

/**
 * Status tone per health level (docs/design-system/foundations.md). There is
 * no orange status token, so "En riesgo" shares `danger` with "Críticos"; the
 * label tells them apart.
 */
const TONO_NIVEL: Record<Nivel, TonoEstado> = {
    normal: 'success',
    atencion: 'warning',
    riesgo: 'danger',
    critico: 'danger'
}

/** Readable text per level: the status `-text` tokens. */
const TEXTO_NIVEL: Record<Nivel, string> = {
    normal: 'text-success-text',
    atencion: 'text-warning-text',
    riesgo: 'text-danger-text',
    critico: 'text-danger-text'
}

const ETIQUETAS_NIVEL: Record<Nivel, string> = {
    normal: 'Sanos',
    atencion: 'Atención',
    riesgo: 'En riesgo',
    critico: 'Críticos'
}

const formato = new Intl.NumberFormat('es-VE')

/** 99 weeks is the view's "no presence on record" marker, not a count. */
function semanasAusente(semanas: number): { texto: string; cifra: boolean } {
    return semanas >= 99
        ? { texto: 'Sin asistencia registrada', cifra: false }
        : { texto: `${formato.format(semanas)} sem`, cifra: true }
}

// ─── Componente Principal ────────────────────────────────────────

interface Props {
    data: DashboardRiesgo
}

export default function DashboardRiesgoClient({ data: d }: Props) {
    // The RPC counts each person once, at their worst level, so the levels sum to total_miembros (S5).
    const totalMiembros = Math.max(0, Number(d.total_miembros) || 0)
    const cantidadPorNivel: Record<Nivel, number> = {
        normal: Math.max(0, Number(d.miembros_sanos) || 0),
        atencion: Math.max(0, Number(d.miembros_en_atencion) || 0),
        riesgo: Math.max(0, Number(d.miembros_en_riesgo) || 0),
        critico: Math.max(0, Number(d.miembros_criticos) || 0),
    }
    const porcentajeDelTotal = (cantidad: number) => totalMiembros > 0
        ? Math.round((cantidad / totalMiembros) * 100)
        : 0

    return (
        <div className="space-y-6">
            {/* ─── KPI strip ─── */}
            <div className="space-y-2">
                <MetricasInicio
                    etiqueta="Miembros por nivel de salud"
                    metricas={NIVELES.map((nivel) => ({
                        id: nivel,
                        etiqueta: ETIQUETAS_NIVEL[nivel],
                        valor: cantidadPorNivel[nivel],
                        total: totalMiembros,
                        pista: `${porcentajeDelTotal(cantidadPorNivel[nivel])}% del total`,
                        tono: TONO_NIVEL[nivel],
                    }))}
                />
                <TextoSistema variante="muted" tamaño="sm">
                    Nivel según las semanas sin asistir:
                    {' '}<strong className={TEXTO_NIVEL.normal}>Sano</strong>, asistencia regular;
                    {' '}<strong className={TEXTO_NIVEL.atencion}>Atención</strong>, empezando a alejarse;
                    {' '}<strong className={TEXTO_NIVEL.riesgo}>En riesgo</strong>, varias semanas sin venir;
                    {' '}<strong className={TEXTO_NIVEL.critico}>Crítico</strong>, muchas semanas ausente.
                </TextoSistema>
            </div>

            {/* ─── Miembros Críticos: who to contact ─── */}
            {d.miembros_criticos_detalle.length > 0 && (
                <TarjetaSistema variante="default" className="p-4 sm:p-5">
                    <TituloSistema nivel={4} className="mb-1">Miembros que Necesitan Atención Urgente</TituloSistema>
                    <TextoSistema variante="muted" tamaño="sm" className="mb-3">
                        Personas con más tiempo sin asistir. Considera contactarlos para saber cómo están.
                    </TextoSistema>

                    {/* Desktop: tabla */}
                    <div className="hidden sm:block border border-border rounded-xl overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-border bg-muted/30">
                                    <th className="text-left text-xs font-medium text-muted-foreground px-4 py-2.5">Nombre</th>
                                    <th className="text-left text-xs font-medium text-muted-foreground px-4 py-2.5">Grupo</th>
                                    <th className="text-center text-xs font-medium text-muted-foreground px-4 py-2.5">Semanas ausente</th>
                                    <th className="text-center text-xs font-medium text-muted-foreground px-4 py-2.5">Asistencia</th>
                                    <th className="text-center text-xs font-medium text-muted-foreground px-4 py-2.5">Nivel</th>
                                    <th className="text-right text-xs font-medium text-muted-foreground px-4 py-2.5"><span className="sr-only">Acciones</span></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {d.miembros_criticos_detalle.map((m) => {
                                    const ausente = semanasAusente(m.semanas_ausente)
                                    return (
                                        <tr key={m.usuario_id + m.grupo_id} className="hover:bg-muted/30 transition-colors duration-200">
                                            <td className="whitespace-nowrap px-4 py-2 text-sm font-medium text-foreground">{m.nombre}</td>
                                            <td className="whitespace-nowrap px-4 py-2 text-sm text-muted-foreground">{m.grupo_nombre}</td>
                                            <td className="px-4 py-2 text-center">
                                                {/* One line: a wrapped text doubles the row height (dense rows, S14). */}
                                                <span className={cn('whitespace-nowrap text-sm font-semibold text-danger-text', ausente.cifra && 'font-mono tabular-nums')}>
                                                    {ausente.texto}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2 text-center font-mono text-sm tabular-nums text-muted-foreground">
                                                {formato.format(m.pct_asistencia)}%
                                            </td>
                                            <td className="px-4 py-2 text-center">
                                                <BadgeSistema
                                                    variante={m.nivel_riesgo === 'critico' ? 'error' : 'warning'}
                                                    tamaño="sm"
                                                >
                                                    {m.nivel_riesgo === 'critico' ? 'Crítico' : 'Riesgo'}
                                                </BadgeSistema>
                                            </td>
                                            {/* py-0.5 around the 36px link keeps the row at 40px. */}
                                            <td className="px-4 py-0.5 text-right">
                                                <Link
                                                    href={`/grupos-vida/${m.grupo_id}/salud`}
                                                    className="inline-flex min-h-9 items-center justify-end gap-1 whitespace-nowrap rounded-xl px-2 text-xs font-medium text-info-text transition-colors duration-200 hover:bg-info/10 pointer-coarse:min-h-11"
                                                >
                                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                                    Ver grupo
                                                </Link>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Móvil: cards */}
                    <div className="sm:hidden space-y-2">
                        {d.miembros_criticos_detalle.map((m) => {
                            const ausente = semanasAusente(m.semanas_ausente)
                            return (
                                <Link
                                    key={m.usuario_id + m.grupo_id}
                                    href={`/grupos-vida/${m.grupo_id}/salud`}
                                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border hover:bg-muted/30 transition-colors duration-200"
                                >
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-foreground truncate">{m.nombre}</p>
                                        <p className="text-xs text-muted-foreground truncate">{m.grupo_nombre}</p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <p className={cn('text-right text-sm font-semibold text-danger-text', ausente.cifra && 'font-mono tabular-nums')}>
                                            {ausente.texto}
                                        </p>
                                        <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                    </div>
                                </Link>
                            )
                        })}
                    </div>

                    {/* Botón ver listado completo */}
                    <div className="mt-4 pt-3 border-t border-border flex justify-center">
                        <Link
                            href="/grupos-vida/miembros-riesgo"
                            className="inline-flex h-11 items-center gap-2 px-4 rounded-xl text-sm font-medium text-info-text hover:bg-info/10 transition-colors duration-200"
                        >
                            <Users className="h-4 w-4" aria-hidden="true" />
                            Ver listado completo
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </div>
                </TarjetaSistema>
            )}

            {/* ─── Context: distribution and trend ─── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Distribución: labelled bars */}
                <TarjetaSistema variante="default" className="p-4 sm:p-5">
                    <TituloSistema nivel={4} className="mb-4">Distribución de Salud</TituloSistema>
                    {totalMiembros > 0 ? (
                        <>
                            <ul aria-label="Distribución de salud" className="space-y-3">
                                {NIVELES.map((nivel) => {
                                    const cantidad = cantidadPorNivel[nivel]
                                    const porcentaje = porcentajeDelTotal(cantidad)
                                    return (
                                        <li key={nivel} className="grid grid-cols-[minmax(0,1fr)_auto_3rem] items-center gap-x-3 gap-y-1.5">
                                            <span className="truncate text-sm text-foreground">{ETIQUETAS_NIVEL[nivel]}</span>
                                            <span className="font-mono text-sm font-semibold tabular-nums text-foreground">{formato.format(cantidad)}</span>
                                            <span className="text-right font-mono text-xs tabular-nums text-muted-foreground">{porcentaje}%</span>
                                            <span data-barra="" aria-hidden="true" className="col-span-3 h-2.5 overflow-hidden rounded-full bg-muted">
                                                <span className={cn('block h-full rounded-full', FONDO_TONO[TONO_NIVEL[nivel]])} style={{ width: `${porcentaje}%` }} />
                                            </span>
                                        </li>
                                    )
                                })}
                            </ul>
                            <div className="mt-3 pt-2 border-t border-border flex items-center justify-between">
                                <span className="text-xs text-muted-foreground">Total miembros</span>
                                <span className="font-mono text-sm font-semibold tabular-nums text-foreground">{formato.format(totalMiembros)}</span>
                            </div>
                        </>
                    ) : (
                        <TextoSistema variante="muted" className="text-center py-8">
                            No hay datos de distribución disponibles
                        </TextoSistema>
                    )}
                </TarjetaSistema>

                {/* Tendencia: plain line */}
                <TarjetaSistema variante="default" className="p-4 sm:p-5">
                    <TituloSistema nivel={4} className="mb-4">Tendencia de Asistencia</TituloSistema>
                    {d.tendencia_asistencia_4_semanas.length > 0 ? (
                        <>
                            <GraficoAsistencia
                                titulo="Asistencia promedio por semana"
                                puntos={d.tendencia_asistencia_4_semanas.map((t) => ({ etiqueta: t.semana, valor: t.pct }))}
                            />
                            <TextoSistema variante="muted" tamaño="sm" className="mt-2 text-center">
                                Porcentaje de asistencia promedio por semana (últimas 4 semanas)
                            </TextoSistema>
                        </>
                    ) : (
                        <TextoSistema variante="muted" className="text-center py-8">
                            No hay datos de tendencia disponibles
                        </TextoSistema>
                    )}
                </TarjetaSistema>
            </div>

            {/* ─── Dos columns: Top Riesgo + Sin Reunión ─── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                {/* Grupos con mayor riesgo */}
                {d.top_5_grupos_riesgo.length > 0 && (
                    <TarjetaSistema variante="default" className="p-4 sm:p-5 flex flex-col">
                        <TituloSistema nivel={4} className="mb-1">Grupos con Mayor Riesgo</TituloSistema>
                        <TextoSistema variante="muted" tamaño="sm" className="mb-3">
                            Grupos con más miembros en estado crítico o de riesgo.
                        </TextoSistema>
                        <div className="divide-y divide-border flex-1 overflow-y-auto max-h-[320px]">
                            {d.top_5_grupos_riesgo.map((g, i) => (
                                <Link
                                    key={g.grupo_id}
                                    href={`/grupos-vida/${g.grupo_id}/salud`}
                                    className="flex items-center justify-between gap-3 py-2.5 hover:bg-muted/30 px-2 -mx-2 rounded-xl transition-colors duration-200"
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="text-xs text-muted-foreground w-5 shrink-0 text-center font-mono tabular-nums">{i + 1}</span>
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-foreground truncate">{g.grupo_nombre}</p>
                                            <p className="text-xs text-muted-foreground">
                                                <span className="font-mono tabular-nums">{formato.format(g.total_miembros)}</span> miembros
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        {g.criticos > 0 && (
                                            <BadgeSistema variante="error" tamaño="sm">
                                                <span className="font-mono tabular-nums">{formato.format(g.criticos)}</span> crít.
                                            </BadgeSistema>
                                        )}
                                        <BadgeSistema variante="warning" tamaño="sm">
                                            <span className="font-mono tabular-nums">{formato.format(g.riesgo_total)}</span> riesgo
                                        </BadgeSistema>
                                        <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </TarjetaSistema>
                )}

                {/* Grupos sin reunión */}
                <TarjetaSistema variante="default" className="p-4 sm:p-5 flex flex-col">
                    <div className="flex items-center gap-2 mb-1">
                        <TituloSistema nivel={4}>Sin Reunión Esta Semana</TituloSistema>
                        <BadgeSistema variante="default" tamaño="sm">
                            <span className="font-mono tabular-nums">{formato.format(d.grupos_sin_reunion_esta_semana)}</span>
                        </BadgeSistema>
                    </div>
                    <TextoSistema variante="muted" tamaño="sm" className="mb-3">
                        Grupos que no han registrado asistencia en los últimos 7 días.
                    </TextoSistema>
                    {d.grupos_sin_reunion_detalle.length > 0 ? (
                        <div className="divide-y divide-border flex-1 overflow-y-auto max-h-[320px]">
                            {d.grupos_sin_reunion_detalle.map((g) => (
                                <Link
                                    key={g.grupo_id}
                                    href={`/grupos-vida/${g.grupo_id}`}
                                    className="flex items-center justify-between gap-3 py-2.5 hover:bg-muted/30 px-2 -mx-2 rounded-xl transition-colors duration-200"
                                >
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-foreground truncate">{g.grupo_nombre}</p>
                                        <p className="text-xs text-muted-foreground truncate">Líder: {g.lider_nombre}</p>
                                    </div>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                </Link>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-6">
                            <div className="p-3 rounded-full bg-success/10 w-fit mx-auto mb-2">
                                <Calendar className="h-5 w-5 text-success" aria-hidden="true" />
                            </div>
                            <TextoSistema variante="muted" tamaño="sm">
                                ¡Todos los grupos se reunieron esta semana! 🎉
                            </TextoSistema>
                        </div>
                    )}
                </TarjetaSistema>
            </div>

            {/* ─── Riesgo por Segmento ─── */}
            {d.segmentos_riesgo.length > 0 && (
                <TarjetaSistema variante="default" className="p-4 sm:p-5">
                    <TituloSistema nivel={4} className="mb-1">Salud por Segmento</TituloSistema>
                    <TextoSistema variante="muted" tamaño="sm" className="mb-4">
                        Distribución de riesgo en cada tipo de grupo. Las barras muestran la proporción de miembros sanos vs. en riesgo.
                    </TextoSistema>

                    {/* Horizontal stacked bars */}
                    <div className="space-y-3">
                        {d.segmentos_riesgo.map((seg) => {
                            const cantidades: Record<Nivel, number> = {
                                normal: seg.normal,
                                atencion: seg.atencion,
                                riesgo: seg.riesgo,
                                critico: seg.criticos
                            }
                            const totalSegmento = Math.max(0, seg.normal + seg.atencion + seg.riesgo + seg.criticos)
                            const anchoSegmento = (cantidad: number) => totalSegmento > 0 ? (cantidad / totalSegmento) * 100 : 0
                            return (
                                <div key={seg.segmento_nombre}>
                                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1.5">
                                        <span className="text-sm font-medium text-foreground">{seg.segmento_nombre}</span>
                                        <div className="flex items-center gap-2">
                                            {seg.criticos > 0 && (
                                                <span className={`text-xs font-medium ${TEXTO_NIVEL.critico}`}>
                                                    <span className="font-mono tabular-nums">{formato.format(seg.criticos)}</span> crít.
                                                </span>
                                            )}
                                            {seg.riesgo > 0 && (
                                                <span className={`text-xs font-medium ${TEXTO_NIVEL.riesgo}`}>
                                                    <span className="font-mono tabular-nums">{formato.format(seg.riesgo)}</span> riesgo
                                                </span>
                                            )}
                                            <span className="text-xs text-muted-foreground">
                                                <span className="font-mono tabular-nums">{formato.format(totalSegmento)}</span> total
                                            </span>
                                        </div>
                                    </div>
                                    {/* Bar visual */}
                                    <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden flex">
                                        {NIVELES.filter((nivel) => cantidades[nivel] > 0).map((nivel) => (
                                            <div
                                                key={nivel}
                                                className={cn('h-full', FONDO_TONO[TONO_NIVEL[nivel]])}
                                                style={{ width: `${anchoSegmento(cantidades[nivel])}%` }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            )
                        })}
                    </div>

                    {/* Legend */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 pt-3 border-t border-border">
                        {NIVELES.map((nivel) => (
                            <PuntoEstado key={nivel} tono={TONO_NIVEL[nivel]} etiqueta={ETIQUETAS_NIVEL[nivel]} />
                        ))}
                    </div>
                </TarjetaSistema>
            )}

            {/* ─── Info fila complementaria ─── */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <TarjetaSistema variante="default" className="p-4">
                    <p className="font-mono text-lg font-bold tabular-nums text-foreground">{formato.format(d.total_grupos)}</p>
                    <p className="text-xs text-muted-foreground">Grupos activos</p>
                </TarjetaSistema>

                <TarjetaSistema variante="default" className="p-4">
                    <p className="font-mono text-lg font-bold tabular-nums text-foreground">{formato.format(d.solicitudes_pendientes)}</p>
                    <p className="text-xs text-muted-foreground">Solicitudes pendientes</p>
                </TarjetaSistema>

                <TarjetaSistema variante="default" className="p-4">
                    <p className="font-mono text-lg font-bold tabular-nums text-foreground">{formato.format(d.visitantes_del_mes)}</p>
                    <p className="text-xs text-muted-foreground">Visitantes del mes</p>
                </TarjetaSistema>
            </div>
        </div>
    )
}
