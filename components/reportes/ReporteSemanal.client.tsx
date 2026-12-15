"use client"

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { TarjetaSistema, TituloSistema, TextoSistema, BotonSistema, BadgeSistema } from '@/components/ui/sistema-diseno'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { MetricasInicio, type MetricaInicio } from '@/components/inicio/metricas-inicio'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { Calendar, CheckCircle2, AlertTriangle, ChevronLeft, ChevronRight, Target } from 'lucide-react'

type Semana = {
  inicio: string
  fin: string
  numero: number
}

type KPIsGlobales = {
  porcentaje_asistencia_global: number
  variacion_semana_anterior: number
  total_reuniones_registradas: number
  total_grupos_con_reunion: number
  total_grupos_activos: number
  total_miembros_asistentes: number
  total_miembros_en_grupos: number
}

type TendenciaItem = {
  semana_inicio: string
  porcentaje: number
}

type SegmentoItem = {
  id: string
  nombre: string
  porcentaje_asistencia: number
  total_reuniones: number
}

type GrupoPerfecto = {
  id: string
  nombre: string
  lideres: string
}

type GrupoRiesgo = {
  id: string
  nombre: string
  porcentaje_asistencia: number
  lideres: string
}

type ReporteSemanalData = {
  semana: Semana
  kpis_globales: KPIsGlobales
  tendencia_asistencia_global: TendenciaItem[]
  asistencia_por_segmento: SegmentoItem[]
  top_5_grupos_perfectos: GrupoPerfecto[]
  top_5_grupos_en_riesgo: GrupoRiesgo[]
  grupos_en_riesgo_todos?: GrupoRiesgo[]
}

interface ReporteSemanalProps {
  reporte: ReporteSemanalData
  incluirTodosInicial?: boolean
}

// The trend always spans the selected week and the 7 before it (the RPC's generate_series(0, 7)).
const SEMANAS_TENDENCIA = 8
const formatoNumero = new Intl.NumberFormat('es-VE')
const formatoVariacion = new Intl.NumberFormat('es-VE', { signDisplay: 'exceptZero' })

/**
 * The week's KPIs (S2, S11). Without active groups nothing is comparable: every figure is «—» with a neutral hint.
 * The variation is in percentage points, and only for a closed week: the week that contains today (Caracas) is in
 * progress and is not compared with a complete one. No figure is a status, so every tone is muted.
 */
function metricasSemana(kpis: KPIsGlobales, enCurso: boolean): MetricaInicio[] {
  const sinGrupos = kpis.total_grupos_activos === 0
  const pistaSinGrupos = 'Sin grupos activos'
  return [
    {
      id: 'asistencia',
      etiqueta: 'Asistencia global',
      valor: sinGrupos ? null : kpis.porcentaje_asistencia_global,
      sufijo: '%',
      total: 100,
      pista: sinGrupos ? pistaSinGrupos : undefined,
      tono: 'muted',
    },
    {
      id: 'variacion',
      etiqueta: enCurso ? 'Semana en curso' : 'Variación (pts)',
      valor: sinGrupos || enCurso ? null : kpis.variacion_semana_anterior,
      pista: sinGrupos
        ? pistaSinGrupos
        : enCurso
          ? 'Se compara al cerrar la semana'
          : `${formatoVariacion.format(kpis.variacion_semana_anterior)} pts vs. semana anterior`,
      tono: 'muted',
    },
    {
      id: 'miembros',
      etiqueta: 'Miembros asistentes',
      valor: sinGrupos ? null : kpis.total_miembros_asistentes,
      total: kpis.total_miembros_en_grupos,
      pista: sinGrupos ? pistaSinGrupos : `de ${formatoNumero.format(kpis.total_miembros_en_grupos)} miembros`,
      tono: 'muted',
    },
    {
      id: 'grupos',
      etiqueta: 'Grupos con reunión',
      valor: sinGrupos ? null : kpis.total_grupos_con_reunion,
      total: kpis.total_grupos_activos,
      pista: sinGrupos ? pistaSinGrupos : `de ${formatoNumero.format(kpis.total_grupos_activos)} grupos activos`,
      tono: 'muted',
    },
  ]
}

export default function ReporteSemanal({ reporte, incluirTodosInicial = true }: ReporteSemanalProps) {
  const router = useRouter()
  const [incluirTodos, setIncluirTodos] = useState<boolean>(!!incluirTodosInicial)
  const [mostrarTodosRiesgo, setMostrarTodosRiesgo] = useState<boolean>(false)

  // Formatear fecha para mostrar
  const mesesCortos = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']
  const parsearFechaUTC = (s: string) => {
    const base = (s || '').slice(0, 10) // YYYY-MM-DD
    const [yStr, mStr, dStr] = base.split('-')
    const y = Number(yStr)
    const m = Number(mStr)
    const d = Number(dStr)
    return new Date(Date.UTC(isNaN(y) ? 1970 : y, isNaN(m) ? 0 : (m - 1), isNaN(d) ? 1 : d))
  }
  const formatearFecha = (fecha: string) => {
    const f = parsearFechaUTC(fecha)
    return `${f.getUTCDate()} ${mesesCortos[f.getUTCMonth()]}`
  }
  const formatearRangoSemana = (inicioIso: string) => {
    const ini = parsearFechaUTC(inicioIso)
    const fin = new Date(ini)
    fin.setUTCDate(ini.getUTCDate() + 6)
    const iniTxt = `${ini.getUTCDate()} ${mesesCortos[ini.getUTCMonth()]}`
    const finTxt = `${fin.getUTCDate()} ${mesesCortos[fin.getUTCMonth()]}`
    return `${iniTxt} - ${finTxt}`
  }

  const inicioSemanaLunesUTC = (d: Date) => {
    const dow = d.getUTCDay() // 0=dom, 1=lun, ...
    const delta = (dow + 6) % 7 // 0 si es lunes
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
    monday.setUTCDate(monday.getUTCDate() - delta)
    return monday
  }
  const formatearFechaDesdeDateUTC = (d: Date) => `${d.getUTCDate()} ${mesesCortos[d.getUTCMonth()]}`

  const construirUrl = (fecha?: string) => {
    const params = new URLSearchParams()
    if (fecha) params.set('semana', fecha)
    if (!incluirTodos) params.set('todos', '0')
    const qs = params.toString()
    return qs ? `/grupos-vida/reportes/asistencia-semanal?${qs}` : '/grupos-vida/reportes/asistencia-semanal'
  }

  const irSemanaAnterior = () => {
    const fechaInicio = parsearFechaUTC(reporte.semana.inicio)
    fechaInicio.setUTCDate(fechaInicio.getUTCDate() - 7)
    const nuevaFecha = fechaInicio.toISOString().split('T')[0]
    router.push(construirUrl(nuevaFecha))
  }

  // Navegar a semana siguiente
  const irSemanaSiguiente = () => {
    const fechaInicio = parsearFechaUTC(reporte.semana.inicio)
    fechaInicio.setUTCDate(fechaInicio.getUTCDate() + 7)
    const nuevaFecha = fechaInicio.toISOString().split('T')[0]
    router.push(construirUrl(nuevaFecha))
  }

  // Navegar a semana actual
  const irSemanaActual = () => {
    router.push(construirUrl())
  }

  const alternarIncluirTodos = () => {
    setIncluirTodos(prev => {
      const next = !prev
      const params = new URLSearchParams()
      params.set('semana', reporte.semana.inicio)
      if (!next) params.set('todos', '0')
      router.push(`/grupos-vida/reportes/asistencia-semanal?${params.toString()}`)
      return next
    })
  }

  const hoy = hoyEnCaracas()
  const semanaEnCurso = reporte.semana.inicio.slice(0, 10) <= hoy && hoy <= reporte.semana.fin.slice(0, 10)

  // Trend (S4): the 8 Mondays up to the selected week, keyed by ISO Monday. The RPC leaves out a week where every
  // visible group is in receso; it stays on the axis as an empty point, so the chart keeps the 8 weeks of its title.
  const porcentajePorLunes = new Map(
    reporte.tendencia_asistencia_global.map((item) => [
      inicioSemanaLunesUTC(parsearFechaUTC(item.semana_inicio)).toISOString().slice(0, 10),
      item.porcentaje,
    ]),
  )
  const lunesSeleccionado = inicioSemanaLunesUTC(parsearFechaUTC(reporte.semana.inicio))
  const datosTendencia = Array.from({ length: SEMANAS_TENDENCIA }, (_, i) => {
    const monday = new Date(lunesSeleccionado)
    monday.setUTCDate(monday.getUTCDate() - 7 * (SEMANAS_TENDENCIA - 1 - i))
    const isoMonday = monday.toISOString().slice(0, 10)
    return { semana_inicio: isoMonday, porcentaje: porcentajePorLunes.get(isoMonday) ?? null }
  })

  const sinAsistenciaRegistrada =
    reporte.kpis_globales.total_grupos_activos === 0 || reporte.kpis_globales.total_grupos_con_reunion === 0

  // Preparar datos para el gráfico de segmentos
  const datosSegmentos = reporte.asistencia_por_segmento.map(item => ({
    nombre: item.nombre.length > 20 ? item.nombre.substring(0, 20) + '...' : item.nombre,
    porcentaje: item.porcentaje_asistencia,
    nombre_completo: item.nombre
  }))

  return (
    <div className="space-y-6">
      {/* Selector de Semana */}
      <TarjetaSistema className="p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Calendar className="w-5 h-5 text-muted-foreground" aria-hidden="true" />
            <div>
              <TextoSistema variante="sutil" tamaño="sm">
                Semana seleccionada
              </TextoSistema>
              <div className="text-lg font-semibold text-foreground">
                {formatearFecha(reporte.semana.inicio)} - {formatearFecha(reporte.semana.fin)}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BotonSistema
              variante="outline"
              tamaño="sm"
              icono={ChevronLeft}
              onClick={irSemanaAnterior}
              aria-label="Semana anterior"
            >
              <span className="hidden sm:inline">Anterior</span>
            </BotonSistema>
            <BotonSistema
              variante="outline"
              tamaño="sm"
              onClick={irSemanaActual}
            >
              Hoy
            </BotonSistema>
            <BotonSistema
              variante="outline"
              tamaño="sm"
              icono={ChevronRight}
              iconoPosicion="derecha"
              onClick={irSemanaSiguiente}
              aria-label="Semana siguiente"
            >
              <span className="hidden sm:inline">Siguiente</span>
            </BotonSistema>
            <BotonSistema
              variante="outline"
              tamaño="sm"
              onClick={alternarIncluirTodos}
              aria-pressed={incluirTodos}
              className={incluirTodos ? 'border-foreground bg-foreground text-background hover:bg-foreground/90' : undefined}
            >
              {incluirTodos ? 'Todos los grupos activos' : 'Solo grupos con reunión'}
            </BotonSistema>
          </div>
        </div>
      </TarjetaSistema>

      <MetricasInicio etiqueta="Indicadores de la semana" metricas={metricasSemana(reporte.kpis_globales, semanaEnCurso)} />

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico de Tendencia */}
        <TarjetaSistema className="p-6">
          <TituloSistema nivel={3} className="mb-4">
            Tendencia de Asistencia (8 semanas)
          </TituloSistema>
          <ResponsiveContainer width="100%" height={300}>
            {/* Right margin: room for the last tick label, clipped at 500px without it (S4). */}
            <LineChart data={datosTendencia} margin={{ top: 8, right: 24, bottom: 5, left: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                type="category"
                dataKey="semana_inicio"
                tickFormatter={(lunes: string) => formatearFechaDesdeDateUTC(parsearFechaUTC(lunes))}
                interval={0}
                stroke="var(--muted-foreground)"
                style={{ fontSize: '12px' }}
              />
              <YAxis
                domain={[0, 100]}
                width={40}
                stroke="var(--muted-foreground)"
                style={{ fontSize: '12px' }}
                label={{ value: '%', position: 'insideLeft' }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '8px 12px',
                  color: 'var(--foreground)',
                }}
                labelStyle={{ color: 'var(--foreground)', fontWeight: 600 }}
                formatter={(value: number) => [`${value}%`, 'Asistencia']}
                labelFormatter={(lunes: string) => formatearRangoSemana(String(lunes))}
              />
              <Line
                type="monotone"
                dataKey="porcentaje"
                stroke="var(--info)"
                strokeWidth={3}
                dot={{ fill: 'var(--info)', r: 4 }}
                activeDot={{ r: 6 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </TarjetaSistema>

        {/* Gráfico por Segmento */}
        <TarjetaSistema className="p-6">
          <TituloSistema nivel={3} className="mb-4">
            Asistencia por Segmento
          </TituloSistema>
          {datosSegmentos.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={datosSegmentos}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="nombre"
                  stroke="var(--muted-foreground)"
                  style={{ fontSize: '12px' }}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke="var(--muted-foreground)"
                  style={{ fontSize: '12px' }}
                  label={{ value: '%', position: 'insideLeft' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--card)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    padding: '8px 12px',
                    color: 'var(--foreground)',
                  }}
                  labelStyle={{ color: 'var(--foreground)', fontWeight: 600 }}
                  formatter={(value: number) => [`${value}%`, 'Asistencia']}
                  labelFormatter={(label, payload) => {
                    if (payload && payload[0]) {
                      return payload[0].payload.nombre_completo
                    }
                    return label
                  }}
                />
                <Bar
                  dataKey="porcentaje"
                  fill="var(--brand-primary)"
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[300px]">
              <TextoSistema variante="sutil">
                No hay datos de segmentos para esta semana
              </TextoSistema>
            </div>
          )}
        </TarjetaSistema>
      </div>

      {/* Listas de Grupos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Grupos Perfectos */}
        <TarjetaSistema className="p-4 sm:p-6 h-full">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-success/10 rounded-xl shrink-0">
              <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
            </div>
            <TituloSistema nivel={3}>
              Grupos con 100% de Asistencia
            </TituloSistema>
          </div>
          {reporte.top_5_grupos_perfectos && reporte.top_5_grupos_perfectos.length > 0 ? (
            <div className="space-y-1.5 max-h-72 overflow-y-auto scrollbar-glass">
              {reporte.top_5_grupos_perfectos.map((grupo) => (
                <Link
                  key={grupo.id}
                  href={`/grupos-vida/${grupo.id}`}
                  className="flex items-center gap-3 p-3 bg-[var(--surface-secondary)]/50 rounded-xl hover:bg-[var(--surface-secondary)] transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-success/10 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm text-foreground truncate">
                      {grupo.nombre}
                    </div>
                    <TextoSistema variante="sutil" tamaño="sm" className="truncate">
                      {grupo.lideres}
                    </TextoSistema>
                  </div>
                  <BadgeSistema variante="success" tamaño="sm">100%</BadgeSistema>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <div className="mx-auto mb-2 w-fit rounded-full bg-muted p-3">
                <Target className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <TextoSistema variante="sutil">
                No hay grupos con 100% de asistencia esta semana
              </TextoSistema>
            </div>
          )}
        </TarjetaSistema>

        {/* Grupos en Riesgo (< 75%) */}
        <TarjetaSistema className="p-4 sm:p-6 h-full">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="p-2 bg-danger/10 rounded-xl shrink-0">
                <AlertTriangle className="w-4 h-4 text-danger" aria-hidden="true" />
              </div>
              <TituloSistema nivel={3}>
                Grupos que Necesitan Atención
              </TituloSistema>
            </div>
            {reporte.grupos_en_riesgo_todos && reporte.grupos_en_riesgo_todos.length > 5 && (
              <BotonSistema
                variante="ghost"
                tamaño="sm"
                onClick={() => setMostrarTodosRiesgo((v) => !v)}
              >
                {mostrarTodosRiesgo ? 'Ver menos' : 'Ver más'}
              </BotonSistema>
            )}
          </div>
          {(() => {
            const lista = mostrarTodosRiesgo
              ? (reporte.grupos_en_riesgo_todos || [])
              : reporte.top_5_grupos_en_riesgo
            return lista && lista.length > 0 ? (
              <div className="space-y-1.5 max-h-72 overflow-y-auto scrollbar-glass">
                {lista.map((grupo) => (
                  <Link
                    key={grupo.id}
                    href={`/grupos-vida/${grupo.id}`}
                    className="flex items-center gap-3 p-3 bg-[var(--surface-secondary)]/50 rounded-xl hover:bg-[var(--surface-secondary)] transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-danger/10 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-4 h-4 text-danger" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm text-foreground truncate">
                        {grupo.nombre}
                      </div>
                      <TextoSistema variante="sutil" tamaño="sm" className="truncate">
                        {grupo.lideres}
                      </TextoSistema>
                    </div>
                    <BadgeSistema variante="error" tamaño="sm">
                      {grupo.porcentaje_asistencia}%
                    </BadgeSistema>
                  </Link>
                ))}
              </div>
            ) : sinAsistenciaRegistrada ? (
              // S3: zero data is not good attendance.
              <EstadoVacioSistema
                titulo="Sin asistencia registrada esta semana"
                subtitulo="Aquí verás los grupos por debajo del 70 % cuando registren su reunión."
              />
            ) : (
              <EstadoVacioSistema
                titulo="Ningún grupo por debajo del 70 %"
                subtitulo="Cuenta los grupos con asistencia registrada esta semana."
              />
            )
          })()}
        </TarjetaSistema>
      </div>
    </div>
  )
}
