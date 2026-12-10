'use client'

/**
 * /grupos-vida/interesados (odd/tasks/recien-llegados.md T4; S3, S4): who
 * registered «Me interesa» in a Grupo de Vida and the funnel.
 *
 *   - Embudo (everyone the page admits; a director de etapa sees only this):
 *     interesados → iniciaron Corto Plazo → entraron a un Grupo de Vida → sin
 *     acción, 12 weeks from each registration (MetricasInicio, report only),
 *     then the same counts by week, newest first.
 *   - Lista (dirección only, `interesados` not null): pills Por ubicar ·
 *     Ubicados · Descartados · Todos, ListaResponsiva (Persona · Preferencias ·
 *     Embudo · Registrado) and one detail panel per person with contact,
 *     preferences, funnel status and «Ubicado» / «Descartado» while it is open.
 *     The database checks each mark again (marcarInteresGrupoVida).
 */
import { useState, type ReactElement } from 'react'
import { useRouter } from 'next/navigation'
import { UserPlus } from 'lucide-react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { MetricasInicio } from '@/components/inicio/metricas-inicio'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { ListaResponsiva, type ColumnaLista } from '@/components/ui/lista-responsiva'
import { GrupoPastillas, PastillaFiltro } from '@/components/ui/PastillasFiltro'
import { PuntoEstado, type TonoEstado } from '@/components/ui/punto-estado'
import { BadgeSistema, BotonSistema, PaginaSistema } from '@/components/ui/sistema-diseno'
import { useNotificaciones } from '@/hooks/use-notificaciones'
import { marcarInteresGrupoVida } from '@/lib/actions/interes.actions'
import { estadoEmbudo, type EstadoEmbudo, type EstadoInteresGrupoVida, type InteresadoGrupoVida, type MetricaEmbudo } from '@/lib/platform/interes/grupo-vida'

import { Dato, DatosContacto, fechaCorta, nombreCompleto, SeccionDetalle } from './partes-interes'

export interface InteresadosGrupoVidaClientProps {
  readonly metrica: MetricaEmbudo | null
  /** null: the caller sees only the funnel (a director de etapa). */
  readonly interesados: readonly InteresadoGrupoVida[] | null
  readonly error: string | null
}

const EMBUDO: Record<EstadoEmbudo, { etiqueta: string; tono: TonoEstado }> = {
  'grupo-vida': { etiqueta: 'Entró a un Grupo de Vida', tono: 'success' },
  'corto-plazo': { etiqueta: 'Inició Corto Plazo', tono: 'info' },
  'sin-accion': { etiqueta: 'Sin acción', tono: 'warning' },
}

type Filtro = EstadoInteresGrupoVida | 'todos'
const FILTROS: readonly { id: Filtro; etiqueta: string }[] = [
  { id: 'abierto', etiqueta: 'Por ubicar' },
  { id: 'ubicado', etiqueta: 'Ubicados' },
  { id: 'descartado', etiqueta: 'Descartados' },
  { id: 'todos', etiqueta: 'Todos' },
]
const ESTADO: Record<EstadoInteresGrupoVida, { etiqueta: string; variante: 'default' | 'success' | 'warning' }> = {
  abierto: { etiqueta: 'Por ubicar', variante: 'warning' },
  ubicado: { etiqueta: 'Ubicado', variante: 'success' },
  descartado: { etiqueta: 'Descartado', variante: 'default' },
}

const COLUMNAS: readonly ColumnaLista[] = [
  { id: 'persona', titulo: 'Persona', ancho: 'minmax(0,1.4fr)' },
  { id: 'preferencias', titulo: 'Preferencias', ancho: 'minmax(0,1.2fr)', ocultarEnTablet: true },
  { id: 'embudo', titulo: 'Embudo', ancho: 'minmax(0,1fr)' },
  { id: 'registrado', titulo: 'Registrado', ancho: '120px' },
]

const preferencias = (i: InteresadoGrupoVida) => [i.diaPreferido, i.zona].filter(Boolean).join(' · ') || 'Sin preferencias'
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

function Embudo({ metrica }: { readonly metrica: MetricaEmbudo }): ReactElement {
  const { totales: t } = metrica
  return (
    <>
      <MetricasInicio
        etiqueta="Embudo de interesados"
        metricas={[
          { id: 'interesados', etiqueta: 'Interesados', valor: t.interesados, tono: 'info', pista: '12 semanas desde su registro' },
          { id: 'corto-plazo', etiqueta: 'Iniciaron Corto Plazo', valor: t.iniciaronCortoPlazo, total: t.interesados, tono: 'info' },
          { id: 'grupo-vida', etiqueta: 'Entraron a un Grupo de Vida', valor: t.entraronGrupoVida, total: t.interesados, tono: 'success' },
          { id: 'sin-accion', etiqueta: 'Sin acción', valor: t.sinAccion, total: t.interesados, tono: 'warning' },
        ]}
      />
      <section aria-labelledby="interesados-por-semana" className="grid gap-2">
        <h2 id="interesados-por-semana" className="px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Por semana
        </h2>
        {metrica.porSemana.length === 0 ? (
          <p className="px-1 text-sm text-muted-foreground">Nadie ha registrado su interés todavía.</p>
        ) : (
          <ul className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card">
            {metrica.porSemana.map((s) => (
              <li key={s.semana} className="grid min-h-16 gap-0.5 border-t border-border/60 px-3.5 py-2.5 first:border-t-0 md:flex md:items-center md:justify-between md:gap-4">
                <span className="text-[15px] font-semibold text-foreground">Semana del {fechaCorta(s.semana)}</span>
                <span className="font-mono text-[13px] tabular-nums text-muted-foreground">
                  {plural(s.interesados, 'interesado', 'interesados')} · {s.iniciaronCortoPlazo} Corto Plazo · {s.entraronGrupoVida} Grupo de Vida ·{' '}
                  {s.sinAccion} sin acción
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

interface PanelProps {
  readonly interesado: InteresadoGrupoVida
  readonly onCerrar: () => void
  readonly onMarcado: () => void
}

function PanelInteresado({ interesado: i, onCerrar, onMarcado }: PanelProps): ReactElement {
  const toast = useNotificaciones()
  const [enviando, setEnviando] = useState<'ubicado' | 'descartado' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const nombre = nombreCompleto(i)
  const embudo = EMBUDO[estadoEmbudo(i)]

  async function marcar(estado: 'ubicado' | 'descartado') {
    if (enviando) return
    setError(null)
    setEnviando(estado)
    const r = await marcarInteresGrupoVida({ id: i.id, estado })
    setEnviando(null)
    if (!r.ok) {
      setError(r.message)
      return
    }
    toast.success(`${nombre} quedó como ${estado === 'ubicado' ? 'ubicada' : 'descartada'}.`)
    onMarcado()
  }

  const pie =
    i.estado === 'abierto' ? (
      <>
        <BotonSistema type="button" variante="outline" cargando={enviando === 'descartado'} disabled={enviando !== null} onClick={() => void marcar('descartado')}>
          Descartado
        </BotonSistema>
        <BotonSistema type="button" cargando={enviando === 'ubicado'} disabled={enviando !== null} onClick={() => void marcar('ubicado')}>
          Ubicado
        </BotonSistema>
      </>
    ) : undefined

  return (
    <DetalleResponsivo
      abierto
      onCambioAbierto={(abierto) => {
        if (!abierto) onCerrar()
      }}
      titulo={nombre}
      descripcion={`Registró su interés el ${fechaCorta(i.creadoAt)} · ${ESTADO[i.estado].etiqueta}`}
      pie={pie}
    >
      <div className="grid gap-6">
        <SeccionDetalle titulo="Contacto">
          <DatosContacto telefono={i.telefono} email={i.email} />
        </SeccionDetalle>
        <SeccionDetalle titulo="Preferencias">
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
            <Dato etiqueta="Día">{i.diaPreferido ?? 'Cualquier día'}</Dato>
            <Dato etiqueta="Zona">{i.zona ?? '—'}</Dato>
          </dl>
        </SeccionDetalle>
        <SeccionDetalle titulo="Embudo (12 semanas)">
          <PuntoEstado tono={embudo.tono} etiqueta={embudo.etiqueta} />
        </SeccionDetalle>
        {i.estado === 'abierto' && (
          <p className="text-[13px] text-muted-foreground">Márcalo como ubicado cuando le des ingreso en una conexión de la siguiente temporada.</p>
        )}
        {error && <AvisoFormulario tono="error">{error}</AvisoFormulario>}
      </div>
    </DetalleResponsivo>
  )
}

function Lista({ interesados }: { readonly interesados: readonly InteresadoGrupoVida[] }): ReactElement {
  const router = useRouter()
  const [filtro, setFiltro] = useState<Filtro>('abierto')
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  const filas = filtro === 'todos' ? interesados : interesados.filter((i) => i.estado === filtro)
  const abierto = interesados.find((i) => i.id === abiertoId) ?? null
  const cantidad = (f: Filtro) => (f === 'todos' ? interesados.length : interesados.filter((i) => i.estado === f).length)

  return (
    <section aria-labelledby="interesados-lista" className="grid gap-3">
      <h2 id="interesados-lista" className="px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        Personas con interés
      </h2>
      <GrupoPastillas etiqueta="Filtrar por estado">
        {FILTROS.map((f) => (
          <PastillaFiltro key={f.id} etiqueta={f.etiqueta} cantidad={cantidad(f.id)} activa={filtro === f.id} onClick={() => setFiltro(f.id)} />
        ))}
      </GrupoPastillas>
      <ListaResponsiva
        etiqueta="Interesados en Grupos de Vida"
        columnas={COLUMNAS}
        filas={filas}
        claveFila={(i) => i.id}
        etiquetaFila={(i) => `Abrir el interés de ${nombreCompleto(i)}`}
        onAbrirFila={(i) => setAbiertoId(i.id)}
        renderCelda={(i, columna) => {
          if (columna === 'persona') {
            return (
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium">{nombreCompleto(i)}</span>
                {i.estado !== 'abierto' && (
                  <BadgeSistema variante={ESTADO[i.estado].variante} tamaño="sm" className="shrink-0">
                    {ESTADO[i.estado].etiqueta}
                  </BadgeSistema>
                )}
              </span>
            )
          }
          if (columna === 'preferencias') return <span className="block truncate text-muted-foreground">{preferencias(i)}</span>
          if (columna === 'embudo') {
            const e = EMBUDO[estadoEmbudo(i)]
            return <PuntoEstado tono={e.tono} etiqueta={e.etiqueta} />
          }
          return <span className="font-mono tabular-nums text-muted-foreground">{fechaCorta(i.creadoAt)}</span>
        }}
        renderFilaMovil={(i) => ({
          titulo: nombreCompleto(i),
          subtitulo: preferencias(i),
          meta: <PuntoEstado tono={EMBUDO[estadoEmbudo(i)].tono} etiqueta={EMBUDO[estadoEmbudo(i)].etiqueta} />,
        })}
        vacio={
          <EstadoVacioSistema
            icono={UserPlus}
            titulo={filtro === 'abierto' ? 'No hay interesados por ubicar' : 'Nadie en este estado'}
            subtitulo="Aquí llegan quienes registran su interés en un Grupo de Vida desde Inicio."
          />
        }
      />
      {abierto && (
        <PanelInteresado
          key={abierto.id}
          interesado={abierto}
          onCerrar={() => setAbiertoId(null)}
          onMarcado={() => {
            setAbiertoId(null)
            router.refresh()
          }}
        />
      )}
    </section>
  )
}

export function InteresadosGrupoVidaClient({ metrica, interesados, error }: InteresadosGrupoVidaClientProps): ReactElement {
  const t = metrica?.totales
  return (
    <PaginaSistema
      titulo="Interesados en Grupos de Vida"
      descripcion={
        t
          ? `${plural(t.interesados, 'interesado', 'interesados')} · ${t.iniciaronCortoPlazo} iniciaron Corto Plazo · ${t.entraronGrupoVida} entraron a un Grupo de Vida`
          : undefined
      }
    >
      {error && <AvisoFormulario tono="error">{error}</AvisoFormulario>}
      {metrica && <Embudo metrica={metrica} />}
      {interesados !== null && <Lista interesados={interesados} />}
    </PaginaSistema>
  )
}
