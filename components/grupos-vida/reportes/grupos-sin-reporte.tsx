'use client'

/**
 * /grupos-vida/reportes/sin-reporte (odd/tasks/recesos-y-temporadas.md T6,
 * S6): the scoped active Grupos de Vida that did not report the last complete
 * week. ListaResponsiva (Grupo · Segmento · Campus · Líderes · Semanas sin
 * reporte · Último reporte) and one DetalleResponsivo per group with its
 * leaders' WhatsApp / Llamar (disabled without a usable number) and «Ver
 * grupo». EstadoVacioSistema for «Todos los grupos reportaron» and for a
 * failed read. No new styles (docs/design-system/patterns.md).
 */
import { useState, type ReactElement } from 'react'
import Link from 'next/link'
import { CircleAlert, ClipboardCheck, MessageCircle, Phone } from 'lucide-react'

import { Dato, fechaCorta, SeccionDetalle } from '@/components/interes/partes-interes'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { ListaResponsiva, type ColumnaLista } from '@/components/ui/lista-responsiva'
import { BotonSistema, PaginaSistema } from '@/components/ui/sistema-diseno'
import { diaMes } from '@/lib/copiloto/datos'
import type { GrupoSinReporte, GruposSinReporte, LiderSinReporte } from '@/lib/grupos-vida/sin-reporte/datos'
import { enlaceWhatsapp, normalizarTelefono } from '@/lib/utils/telefono'

export interface GruposSinReporteClientProps {
  /** null: the list could not be read. */
  readonly datos: GruposSinReporte | null
}

const TITULO = 'Grupos sin reporte'

const COLUMNAS: readonly ColumnaLista[] = [
  { id: 'grupo', titulo: 'Grupo', ancho: 'minmax(0,1.3fr)' },
  { id: 'segmento', titulo: 'Segmento', ancho: 'minmax(0,1fr)' },
  { id: 'campus', titulo: 'Campus', ancho: 'minmax(0,0.8fr)', ocultarEnTablet: true },
  { id: 'lideres', titulo: 'Líderes', ancho: 'minmax(0,1.3fr)' },
  { id: 'semanas', titulo: 'Semanas sin reporte', ancho: '150px' },
  { id: 'ultimo', titulo: 'Último reporte', ancho: '130px' },
]

const lideres = (g: GrupoSinReporte) => (g.lideres.length > 0 ? g.lideres.map((l) => l.nombre).join(', ') : 'Sin líder')
const semanas = (g: GrupoSinReporte) => `${g.semanasSinReporte} de ${g.semanasActivo}`
const ultimo = (g: GrupoSinReporte) => (g.ultimoReporte ? fechaCorta(g.ultimoReporte) : 'Nunca')
const lugar = (g: GrupoSinReporte) => [g.segmento, g.campus].filter(Boolean).join(' · ')

/** «2 grupos no reportaron la semana del 30 nov al 6 dic». */
function resumen({ grupos, semana }: GruposSinReporte): string {
  const n = grupos.length
  const cuando = semana ? ` la semana del ${diaMes(semana)} al ${diaMes(semana, 6)}` : ' la semana pasada'
  return `${n} ${n === 1 ? 'grupo no reportó' : 'grupos no reportaron'}${cuando}`
}

/** WhatsApp and Llamar of one leader, the Usuarios panel's links; disabled (and said why) without a usable number. */
function ContactoLider({ lider }: { readonly lider: LiderSinReporte }): ReactElement {
  const whatsapp = enlaceWhatsapp(lider.telefono)
  // A stored value with no digits (« - ») is no number: Llamar disabled with «Sin teléfono registrado».
  const numero = lider.telefono ? (normalizarTelefono(lider.telefono) ?? lider.telefono).replace(/[^\d+]/g, '') : ''
  const llamar = numero ? `tel:${numero}` : null
  return (
    <li className="grid gap-2">
      <span className="truncate text-[15px] font-medium text-foreground">{lider.nombre}</span>
      <div className="flex flex-wrap gap-2">
        {whatsapp ? (
          <BotonSistema asChild variante="outline" tamaño="sm" icono={MessageCircle}>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp a ${lider.nombre}`}>
              WhatsApp
            </a>
          </BotonSistema>
        ) : (
          <BotonSistema type="button" variante="outline" tamaño="sm" icono={MessageCircle} disabled>
            WhatsApp
          </BotonSistema>
        )}
        {llamar ? (
          <BotonSistema asChild variante="outline" tamaño="sm" icono={Phone}>
            <a href={llamar} aria-label={`Llamar a ${lider.nombre}`}>
              Llamar
            </a>
          </BotonSistema>
        ) : (
          <BotonSistema type="button" variante="outline" tamaño="sm" icono={Phone} disabled>
            Llamar
          </BotonSistema>
        )}
      </div>
      {!llamar ? (
        <p className="text-[13px] text-muted-foreground">Sin teléfono registrado.</p>
      ) : (
        !whatsapp && <p className="text-[13px] text-muted-foreground">Es un teléfono fijo o necesita revisión, así que WhatsApp no está disponible.</p>
      )}
    </li>
  )
}

function PanelGrupo({ grupo, onCerrar }: { readonly grupo: GrupoSinReporte; readonly onCerrar: () => void }): ReactElement {
  return (
    <DetalleResponsivo
      abierto
      onCambioAbierto={(abierto) => {
        if (!abierto) onCerrar()
      }}
      titulo={grupo.nombre}
      descripcion={lugar(grupo) || undefined}
      pie={
        <BotonSistema asChild variante="outline">
          <Link href={`/grupos-vida/${grupo.id}`}>Ver grupo</Link>
        </BotonSistema>
      }
    >
      <div className="grid gap-6">
        <SeccionDetalle titulo="Reportes">
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
            <Dato etiqueta="Semanas sin reporte">
              <span className="font-mono tabular-nums">{semanas(grupo)}</span>
            </Dato>
            <Dato etiqueta="Último reporte">
              <span className="font-mono tabular-nums">{ultimo(grupo)}</span>
            </Dato>
          </dl>
        </SeccionDetalle>
        <SeccionDetalle titulo="Líderes">
          {grupo.lideres.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Este grupo no tiene líder asignado.</p>
          ) : (
            <ul className="grid gap-4">
              {grupo.lideres.map((l) => (
                <ContactoLider key={l.id} lider={l} />
              ))}
            </ul>
          )}
        </SeccionDetalle>
      </div>
    </DetalleResponsivo>
  )
}

function Lista({ grupos }: { readonly grupos: readonly GrupoSinReporte[] }): ReactElement {
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  const abierto = grupos.find((g) => g.id === abiertoId) ?? null
  return (
    <>
      <ListaResponsiva
        etiqueta={TITULO}
        columnas={COLUMNAS}
        filas={grupos}
        claveFila={(g) => g.id}
        etiquetaFila={(g) => `Abrir ${g.nombre}`}
        onAbrirFila={(g) => setAbiertoId(g.id)}
        renderCelda={(g, columna) => {
          if (columna === 'grupo') return <span className="block truncate font-medium">{g.nombre}</span>
          if (columna === 'segmento') return <span className="block truncate text-muted-foreground">{g.segmento ?? '—'}</span>
          if (columna === 'campus') return <span className="block truncate text-muted-foreground">{g.campus ?? '—'}</span>
          if (columna === 'lideres') return <span className="block truncate">{lideres(g)}</span>
          if (columna === 'semanas') return <span className="font-mono tabular-nums">{semanas(g)}</span>
          return <span className="font-mono tabular-nums text-muted-foreground">{ultimo(g)}</span>
        }}
        renderFilaMovil={(g) => ({
          titulo: g.nombre,
          subtitulo: [g.segmento, lideres(g)].filter(Boolean).join(' · '),
          meta: <span className="font-mono tabular-nums">{semanas(g)}</span>,
        })}
        vacio={<EstadoVacioSistema icono={ClipboardCheck} titulo="Todos los grupos reportaron" subtitulo="Ningún grupo activo quedó sin reporte la semana pasada." />}
      />
      {abierto && <PanelGrupo key={abierto.id} grupo={abierto} onCerrar={() => setAbiertoId(null)} />}
    </>
  )
}

export function GruposSinReporteClient({ datos }: GruposSinReporteClientProps): ReactElement {
  return (
    <PaginaSistema titulo={TITULO} descripcion={datos ? resumen(datos) : undefined}>
      {datos ? (
        <Lista grupos={datos.grupos} />
      ) : (
        <EstadoVacioSistema icono={CircleAlert} titulo="No pudimos cargar los grupos sin reporte" subtitulo="Vuelve a intentarlo en unos minutos." />
      )}
    </PaginaSistema>
  )
}
