/**
 * "Mis 1 a 1" — /mis-uno-a-uno (RSC), odd/tasks/uno-a-uno.md T4, T7 and
 * T13d-2 (S13.7, S13.8, S13.23; design/uno-a-uno-acuerdos/06, 07, 11, 14).
 *
 * Two profiles, from uno_a_uno_acceso, mis_dirigidos and the side the user
 * holds in each 1:1 (mi_lado):
 *   - whoever leads someone, or has any 1:1 or acuerdo on the leader side
 *     (S13.2, S13.15: someone who no longer leads anyone keeps their own),
 *     gets the leader view: their own status and the acuerdo indicators,
 *     «Más tiempo sin 1 a 1 contigo», the agenda with the month calendar,
 *     the pending acuerdos per person (only the leader side marks them),
 *     «Quienes te lideran» and the actions to register, reschedule and
 *     cancel; scheduling a new one and the first-line parts need someone in
 *     mis_dirigidos;
 *   - whoever only takes part gets the member view: próximos, historial and
 *     their acuerdos per leader, read-only, never anything the leader wrote.
 *
 * Both views list everyone who leads the user today (mis_lideres, T13d-5),
 * also with no 1:1 yet; if that read fails they fall back to the leaders of
 * the user's 1:1s. «Tú» is the user's usuarios.id (get_my_internal_id, the
 * id mis_acuerdos and mis_uno_a_uno compare with), never the auth uid.
 *
 * Whoever supervises (uno_a_uno_acceso().supervisa) also gets the
 * "Supervisión" tab, ?vista=supervision, read-only, with the chain's summary
 * line above the tabs (T13e, design 08). The pressed indicator,
 * the day, the month and the open person come from the URL (?filtro=, ?dia=,
 * ?mes=, ?persona=). Every check lives in the database functions; this page
 * only reads through them.
 */

import type { ReactElement, ReactNode } from 'react'

import { AvisoFormulario } from '@/components/forms/aviso-formulario'
import { TituloGrande } from '@/components/ui/barra-navegacion-movil'
import { PaginaSistema } from '@/components/ui/sistema-diseno'
import { BotonesCabecera, ProveedorAcciones } from '@/components/uno-a-uno/mis/acciones'
import {
  fechaCorta,
  opcionesPersonas,
  personasPrimeraLinea,
  resumenLider,
  resumenMiembro,
} from '@/components/uno-a-uno/mis/modelo'
import { PantallaLider } from '@/components/uno-a-uno/mis/pantalla-lider'
import { PantallaMiembro } from '@/components/uno-a-uno/mis/pantalla-miembro'
import { Num } from '@/components/uno-a-uno/mis/partes'
import { leerEstadoUrl } from '@/components/uno-a-uno/mis/url'
import { PestanasUnoAUno } from '@/components/uno-a-uno/pestanas-uno-a-uno'
import { etiquetaAtrasados, resumenDeCadena } from '@/components/uno-a-uno/supervision/lideres-supervision'
import { SupervisionUnoAUno } from '@/components/uno-a-uno/supervision-uno-a-uno'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { parsearAccesoUnoAUno } from '@/lib/uno-a-uno/acceso'
import { parsearAcuerdos } from '@/lib/uno-a-uno/acuerdos'
import { parsearDiasEsperados } from '@/lib/uno-a-uno/configuracion'
import { desdeHaceDias } from '@/lib/uno-a-uno/fecha'
import {
  DIAS_SUPERVISION_LIDERES,
  DIAS_SUPERVISION_RECIENTES,
  parsearLideresSupervision,
  parsearMisLideres,
  parsearSupervision,
  parsearUnoAUno,
  vistaUnoAUno,
  type LiderSupervisado,
} from '@/lib/uno-a-uno/vista'

export const metadata = { title: 'Mis 1 a 1' }

const TITULO = 'Mis 1 a 1'

type Cliente = Awaited<ReturnType<typeof createSupabaseServerClient>>
type Parametro = string | readonly string[] | undefined

interface MisUnoAUnoPageProps {
  readonly searchParams?: Promise<Readonly<Record<string, Parametro>>>
}

function ErrorDeCarga({ mensaje }: { mensaje: string }): ReactElement {
  return <AvisoFormulario tono="error">{mensaje}</AvisoFormulario>
}

/** Phones: large title and summary; from md the summary under the header. */
function Heroe({ resumen }: { resumen?: ReactNode }): ReactElement {
  return (
    <div className="-mt-2 grid gap-1">
      <TituloGrande nivel={2} titulo={TITULO} resumen={resumen} />
      {resumen ? <p className="hidden text-[15px] text-muted-foreground md:block">{resumen}</p> : null}
    </div>
  )
}

/**
 * «Tu cadena: 85 líderes · 23 sin 1 a 1 en 30 días · 14 acuerdos vencidos» (design 08), over the
 * same rows and rules as the cards of «Líderes»; «atrasados» when the leaders expect different days.
 * T13l: «líderes» and «sin 1 a 1» count leadership units, not rows (resumenDeCadena): the rows that
 * share a person are one líder; S13.31: each acuerdo vencido counts once even when two rows count it.
 */
function resumenCadena(lideres: readonly LiderSupervisado[]): ReactNode {
  if (lideres.length === 0) return undefined
  const r = resumenDeCadena(lideres)
  const etiqueta = etiquetaAtrasados(lideres)
  const atrasados = etiqueta === 'Atrasados' ? (r.sinUnoAUno === 1 ? ' atrasado' : ' atrasados') : ` ${etiqueta.toLowerCase()}`
  return (
    <>
      {'Tu cadena: '}
      <Num>{r.lideres}</Num>
      {r.lideres === 1 ? ' líder · ' : ' líderes · '}
      <Num>{r.sinUnoAUno}</Num>
      {`${atrasados} · `}
      <Num>{r.acuerdosVencidos}</Num>
      {r.acuerdosVencidos === 1 ? ' acuerdo vencido' : ' acuerdos vencidos'}
    </>
  )
}

/** The tabs go inside the supervision view, which puts them in one row with its selector (T13k, S13.27). */
async function cargarSupervision(
  supabase: Cliente,
  pestanas: ReactNode,
): Promise<{ resumen?: ReactNode; contenido: ReactElement }> {
  const [lideres, recientes] = await Promise.all([
    supabase.rpc('uno_a_uno_supervision_lideres', { p_dias: DIAS_SUPERVISION_LIDERES }),
    supabase.rpc('uno_a_uno_supervision', { p_desde: desdeHaceDias(DIAS_SUPERVISION_RECIENTES) }),
  ])

  if (lideres.error || recientes.error) {
    return {
      contenido: (
        <>
          {pestanas}
          <ErrorDeCarga mensaje="No pudimos cargar la supervisión. Recarga la página para intentarlo de nuevo." />
        </>
      ),
    }
  }
  const filas = parsearLideresSupervision(lideres.data ?? [])
  return {
    resumen: resumenCadena(filas),
    contenido: (
      <SupervisionUnoAUno lideres={filas} recientes={parsearSupervision(recientes.data ?? [])} pestanas={pestanas} />
    ),
  }
}

export default async function MisUnoAUnoPage({ searchParams }: MisUnoAUnoPageProps) {
  // Open to any session (guardian-unico L5): uno_a_uno_acceso and the 1:1 RPCs decide what shows.
  await exigirAcceso('/mis-uno-a-uno')
  const supabase = await createSupabaseServerClient()
  const params = (await searchParams) ?? {}
  const acceso = parsearAccesoUnoAUno(await supabase.rpc('uno_a_uno_acceso'))
  const vista = vistaUnoAUno(params.vista, acceso.supervisa)
  const pestanas = acceso.supervisa ? <PestanasUnoAUno vista={vista} /> : null

  if (vista === 'supervision') {
    const { resumen, contenido } = await cargarSupervision(supabase, pestanas)
    return (
      <PaginaSistema titulo={TITULO}>
        <Heroe resumen={resumen} />
        {contenido}
      </PaginaSistema>
    )
  }

  const [dirigidos, unoAUno, misAcuerdos, dias, lideresHoy, miId] = await Promise.all([
    supabase.rpc('mis_dirigidos'),
    supabase.rpc('mis_uno_a_uno'),
    supabase.rpc('mis_acuerdos'),
    supabase.rpc('mis_dias_esperados'),
    supabase.rpc('mis_lideres'),
    // The caller's usuarios.id, the id every person of these rows carries (the auth uid is another one).
    supabase.rpc('get_my_internal_id'),
  ])

  if (dirigidos.error || unoAUno.error || misAcuerdos.error) {
    return (
      <PaginaSistema titulo={TITULO}>
        <Heroe />
        {pestanas}
        <ErrorDeCarga mensaje="No pudimos cargar tus 1 a 1. Recarga la página para intentarlo de nuevo." />
      </PaginaSistema>
    )
  }

  const yoId = !miId.error && typeof miId.data === 'string' && miId.data ? miId.data : null
  const linea = personasPrimeraLinea(dirigidos.data ?? [])
  const lista = parsearUnoAUno(unoAUno.data ?? [])
  const acuerdos = parsearAcuerdos(misAcuerdos.data ?? [])
  const misLideres = parsearMisLideres(lideresHoy.error ? [] : lideresHoy.data)

  // The side in each 1:1 decides (S13.2, S13.15), never only whether the user leads someone today.
  const ladoLider = lista.some((u) => u.miLado === 'lider') || acuerdos.some((a) => a.miLado === 'lider')
  if (!acceso.lidera && linea.length === 0 && !ladoLider) {
    const r = resumenMiembro(lista, acuerdos, misLideres)
    const resumen =
      r.lideres === 0 ? (
        'Todavía no tienes 1 a 1.'
      ) : (
        <>
          {r.lideres === 1 ? 'Te lidera ' : 'Te lideran '}
          <Num>{r.lideres}</Num>
          {r.lideres === 1 ? ' persona' : ' personas'}
          {lista.length === 0 ? ' · todavía no tienes 1 a 1' : null}
          {r.proximo ? (
            <>
              {' · próximo 1 a 1 el '}
              <strong className="font-semibold text-foreground">{fechaCorta(r.proximo)}</strong>
            </>
          ) : null}
          {r.pendientes > 0 ? (
            <>
              {' · '}
              <Num>{r.pendientes}</Num>
              {r.pendientes === 1 ? ' acuerdo pendiente' : ' acuerdos pendientes'}
            </>
          ) : null}
        </>
      )
    return (
      <PaginaSistema titulo={TITULO}>
        <Heroe resumen={resumen} />
        {pestanas}
        <PantallaMiembro yoId={yoId} lista={lista} acuerdos={acuerdos} misLideres={misLideres} />
      </PaginaSistema>
    )
  }

  const r = resumenLider(linea, lista, acuerdos)
  const resumen = (
    <>
      {'Tu primera línea: '}
      <Num>{r.personas}</Num>
      {r.personas === 1 ? ' persona' : ' personas'}
      {r.sinUnoAUno ? (
        ' · aún no has registrado ningún 1 a 1'
      ) : (
        <>
          {' · '}
          <Num>{r.agendadosMes}</Num>
          {r.agendadosMes === 1 ? ' agendado este mes · ' : ' agendados este mes · '}
          <Num>{r.pendientes}</Num>
          {r.pendientes === 1 ? ' acuerdo pendiente' : ' acuerdos pendientes'}
          {r.vencidos > 0 ? (
            <>
              {', '}
              <Num>{r.vencidos}</Num>
              {r.vencidos === 1 ? ' vencido' : ' vencidos'}
            </>
          ) : null}
        </>
      )}
    </>
  )

  return (
    <ProveedorAcciones yoId={yoId} lista={lista} acuerdos={acuerdos} opciones={opcionesPersonas(linea)}>
      <PaginaSistema titulo={TITULO} acciones={linea.length > 0 ? <BotonesCabecera /> : undefined}>
        <Heroe resumen={resumen} />
        {pestanas}
        <PantallaLider
          yoId={yoId}
          lista={lista}
          acuerdos={acuerdos}
          linea={linea}
          diasEsperados={parsearDiasEsperados(dias.error ? null : dias.data)}
          inicial={leerEstadoUrl(params)}
          misLideres={misLideres}
        />
      </PaginaSistema>
    </ProveedorAcciones>
  )
}
