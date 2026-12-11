/**
 * «Niños hoy» (odd/tasks/ninos-estudiantes-rol.md S2-S4): for who operates,
 * sees a salón or configures, after «Mis servicios» and before «Mis hijos».
 * Built from the cargo block of «A tu cargo» (Bloque), one per role:
 *
 * - coordinador: the En vivo totals of today (adentro, pre-checks por llegar,
 *   voluntarios faltantes) and the turnos sin cubrir of the next 7 days, a row
 *   per turno to En vivo, shortcuts Eventos and Reportes;
 * - operador: shortcuts Check-in and Cartel QR and the pending pre-checks per
 *   turno;
 * - líder de salón: per salón and turno of today, a shortcut to the live room
 *   and dentro · con alertas · pre-check llegando · voluntarios presentes of
 *   esperados.
 *
 * Under the pastor's copiloto, while its «En vivo» shows (sinConteosEnVivo,
 * odd/tasks/copiloto.md T4), the coordinador and operador blocks keep their
 * shortcuts, turnos and per-turno counts without the totals «En vivo» shows
 * (adentro, pre-checks por llegar, voluntarios faltantes).
 *
 * Counts only (S4): never a child's name, allergy or custody. Server-safe.
 */
import type { ReactElement } from 'react'
import { Radio } from 'lucide-react'

import type { SeccionInicio } from '@/lib/inicio/decidir-secciones'
import type { SalonNinosHoy } from '@/lib/platform/ninos/inicio'

import type { FilaInicio } from './lista-filas'
import { ListaFilas } from './lista-filas'
import type { MetricaInicio } from './metricas-inicio'
import { Bloque } from './seccion-a-cargo'
import {
  hora12,
  RUTA_NINOS_CARTEL,
  RUTA_NINOS_CHECKIN,
  RUTA_NINOS_EN_VIVO,
  RUTA_NINOS_EVENTOS,
  RUTA_NINOS_REPORTES,
  rutaEnVivoNinos,
  rutaSalonNinos,
} from './textos-inicio'

type Props = Omit<Extract<SeccionInicio, { id: 'ninos-hoy' }>, 'id'> & { readonly className?: string }

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const turnoHora = (t: { turno: string | null; hora: string | null }) => [t.turno ?? 'Turno', t.hora && hora12(t.hora)].filter(Boolean).join(' · ')
const linea = (texto: string) => <p className="mt-0.5 text-sm text-muted-foreground">{texto}</p>

function BloqueCoordinador({ c, sinConteosEnVivo, className }: { readonly c: NonNullable<Props['coordinador']>; readonly sinConteosEnVivo?: boolean; readonly className?: string }): ReactElement {
  const suma = (valor: (t: (typeof c.enVivo)[number]) => number) => c.enVivo.reduce((total, t) => total + valor(t), 0)
  const faltantes = suma((t) => t.voluntariosFaltantes)
  const turnos: FilaInicio[] = c.enVivo.map((t) => ({
    clave: `${t.campusId ?? ''}-${t.turnoId}`,
    titulo: turnoHora(t),
    detalle: `${t.adentro} adentro · ${t.salieron} salieron · ${t.esperados} por llegar`,
    icono: Radio,
    estado:
      t.voluntariosFaltantes > 0
        ? { etiqueta: plural(t.voluntariosFaltantes, 'voluntario falta', 'voluntarios faltan'), tono: 'danger' }
        : { etiqueta: 'Voluntarios completos', tono: 'success' },
    href: rutaEnVivoNinos(t.campusId, t.turnoId),
  }))
  const metricas: MetricaInicio[] = [
    { id: 'adentro', etiqueta: 'Adentro', valor: suma((t) => t.adentro), tono: 'success' },
    { id: 'prechecks', etiqueta: 'Pre-checks', valor: suma((t) => t.esperados), tono: 'info', pista: 'Por llegar' },
    { id: 'faltantes', etiqueta: 'Voluntarios faltantes', valor: faltantes, tono: faltantes > 0 ? 'danger' : 'success' },
    { id: 'sin-cubrir', etiqueta: 'Turnos sin cubrir', valor: c.turnosSinCubrir, tono: c.turnosSinCubrir > 0 ? 'warning' : 'success', pista: 'Próximos 7 días' },
  ]
  return (
    <Bloque
      id="inicio-ninos-en-vivo"
      titulo="Niños hoy · En vivo"
      enlace={{ texto: 'Ver En vivo', href: RUTA_NINOS_EN_VIVO }}
      nombre="Niños en vivo"
      linea={linea(c.enVivo.length > 0 ? plural(c.enVivo.length, 'turno hoy', 'turnos hoy') : 'Hoy no hay turnos')}
      acciones={[
        { texto: 'Eventos', href: RUTA_NINOS_EVENTOS },
        { texto: 'Reportes', href: RUTA_NINOS_REPORTES },
      ]}
      metricas={sinConteosEnVivo ? metricas.filter((m) => m.id === 'sin-cubrir') : metricas}
      listas={[turnos.length > 0 && <ListaFilas key="turnos" id="inicio-ninos-en-vivo-turnos" titulo="Turnos de hoy" filas={turnos} />]}
      className={className}
    />
  )
}

function BloqueOperador({ prechecks, sinConteosEnVivo, className }: { readonly prechecks: NonNullable<Props['operador']>; readonly sinConteosEnVivo?: boolean; readonly className?: string }): ReactElement {
  const total = prechecks.reduce((suma, p) => suma + p.pendientes, 0)
  const resumen = prechecks.length === 0 ? 'Hoy no hay turnos' : sinConteosEnVivo ? plural(prechecks.length, 'turno hoy', 'turnos hoy') : plural(total, 'pre-check pendiente', 'pre-checks pendientes')
  return (
    <Bloque
      id="inicio-ninos-checkin"
      titulo="Niños hoy · Check-in"
      nombre="Mesa de check-in"
      linea={linea(resumen)}
      acciones={[
        { texto: 'Check-in', href: RUTA_NINOS_CHECKIN },
        { texto: 'Cartel QR', href: RUTA_NINOS_CARTEL },
      ]}
      metricas={prechecks.map((p) => ({
        id: `${p.campusId ?? ''}-${p.turnoId}`,
        etiqueta: turnoHora(p),
        valor: p.pendientes,
        tono: p.pendientes > 0 ? 'warning' : 'success',
        pista: 'Pre-checks pendientes',
      }))}
      listas={[]}
      className={className}
    />
  )
}

function BloqueSalon({ s, className }: { readonly s: SalonNinosHoy; readonly className?: string }): ReactElement {
  const nombre = s.salon ?? 'Tu salón'
  return (
    <Bloque
      id={`inicio-ninos-salon-${s.salonId}-${s.turnoId}`}
      titulo={`Niños hoy · ${nombre}`}
      nombre={nombre}
      linea={linea(turnoHora(s))}
      acciones={[{ texto: 'Abrir salón', href: rutaSalonNinos(s.salonId, s.turnoId) }]}
      metricas={[
        { id: 'dentro', etiqueta: 'Dentro', valor: s.ninosDentro, tono: 'success' },
        { id: 'alertas', etiqueta: 'Con alertas', valor: s.conAlertas, total: s.ninosDentro, tono: s.conAlertas > 0 ? 'warning' : 'muted' },
        { id: 'llegando', etiqueta: 'Pre-check llegando', valor: s.precheckLlegando, tono: 'info' },
        {
          id: 'voluntarios',
          etiqueta: 'Voluntarios',
          valor: s.voluntariosPresentes,
          total: s.voluntariosEsperados,
          tono: s.voluntariosPresentes < s.voluntariosEsperados ? 'warning' : 'success',
          pista: `de ${s.voluntariosEsperados} esperados`,
        },
      ]}
      listas={[]}
      className={className}
    />
  )
}

export function SeccionNinosHoy({ salones, operador, coordinador, sinConteosEnVivo, className }: Props): ReactElement {
  return (
    <>
      {coordinador && <BloqueCoordinador c={coordinador} sinConteosEnVivo={sinConteosEnVivo} className={className} />}
      {operador && <BloqueOperador prechecks={operador} sinConteosEnVivo={sinConteosEnVivo} className={className} />}
      {salones.map((s) => (
        <BloqueSalon key={`${s.salonId}-${s.turnoId}`} s={s} className={className} />
      ))}
    </>
  )
}
