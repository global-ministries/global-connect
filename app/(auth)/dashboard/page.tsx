/**
 * Inicio (/dashboard) by person (odd/tasks/home-por-rol.md T3, T4): the facts
 * of the person decide the sections (decidirSecciones) and each section loads
 * only when present: «A tu cargo» one block per cargo (cargarACargo),
 * «Visión general» the campus numbers for admin and pastor, «Notas de
 * líderes» (cargarNotasLideres) and «Próximos cumpleaños» (from the tablero,
 * T7, plus the groups where the person is Miembro or Colíder, T8).
 * obtener_datos_dashboard (tablero.tsx) is read only where needed; each
 * section degrades on its own.
 *
 * Próximo Paso (odd/tasks/proximo-paso.md T8, design/proximo-paso 08–09):
 * only where «Tus próximos pasos» highlights it (who has not done it), the
 * open ediciones and the own inscripción are read with the person's client
 * and the live card takes the highlight's place; a failed read keeps it.
 *
 * The children question (odd/tasks/mis-hijos-unificado.md S1) shows where
 * decidirSecciones puts it; it loads nothing of its own.
 *
 * «Explorar» (S15): only when present, the talleres with open enrollment for
 * the person (cargarTalleresAbiertos); unknown says «Ver talleres». Recién
 * llegados (odd/tasks/recien-llegados.md T3; S1, S5): only for the tiles
 * present, the open interest and the Corto Plazo talleres of «Grupo de Vida»
 * and the open request and áreas of «Quiero servir» (cargarExplorar), each
 * handed to its client tile (TileInteres).
 *
 * Niños and Estudiantes by role (odd/tasks/ninos-estudiantes-rol.md T4, T5):
 * the facts read the role summaries with the credentials the (auth) layout
 * already resolved (resolverCredenciales, cached per request); the Niños
 * service of today goes inside «Mis servicios» (S1), also without a DPS
 * service. The tablero stays for Grupos de Vida and Dream Team cargos: the
 * Estudiantes blocks bring their own counts.
 *
 * Talleres by role (odd/tasks/talleres-rol.md T3, S1-S3): the facts bring
 * the participant's talleres, the leader's grupos and coordination's counts;
 * a taller grupo in «A tu cargo» needs no tablero either.
 *
 * «Tu equipo» (odd/tasks/mi-servicio-dream-team.md S3): only for who has an
 * active Dream Team servicio, their equipo, rol and next 3 dates
 * (dream_team_mi_servicio) next to the DPS card in the «Mis servicios» slot;
 * no card when it cannot be read.
 *
 * A page that denied the person sends them here with `?sin-acceso=1`
 * (exigirAcceso, odd/tasks/guardian-unico.md S3): Inicio shows the notice once.
 */
import { redirect } from 'next/navigation'

import { TarjetaMisHijosDashboard } from '@/components/dashboard/TarjetaMisHijosDashboard'
import { TarjetaProximoPaso } from '@/components/dashboard/tarjeta-proximo-paso'
import { PantallaInicio } from '@/components/inicio/pantalla-inicio'
import { PreguntaHijos } from '@/components/inicio/pregunta-hijos'
import { TileInteres } from '@/components/inicio/tile-interes'
import { cargarMiServicioDreamTeam } from '@/components/mis-servicios/cargar-mi-servicio'
import { cargarMisServiciosPanel } from '@/components/mis-servicios/cargar-mis-servicios'
import { TarjetaMisServicios } from '@/components/mis-servicios/tarjeta-mis-servicios'
import { TarjetaTuEquipo } from '@/components/mis-servicios/tu-equipo'
import { AvisoSinAcceso } from '@/components/navegacion/aviso-sin-acceso'
import { MigasInicio } from '@/components/inicio/partes-inicio'
import { PaginaSistema } from '@/components/ui/sistema-diseno'
import { cargarACargo, type DatosCargo } from '@/lib/inicio/cargar-a-cargo'
import { cargarCumpleanosGrupos, cumpleanosDelTablero, unirCumpleanos, type Cumpleanos } from '@/lib/inicio/cargar-cumpleanos'
import { cargarExplorar, type DatosExplorar } from '@/lib/inicio/cargar-explorar'
import { cargarGruposMiembro, type DatosGrupoMiembro } from '@/lib/inicio/cargar-grupos-miembro'
import { cargarHechosInicio } from '@/lib/inicio/cargar-hechos'
import { cargarNotasLideres, type NotaLider } from '@/lib/inicio/cargar-notas-lideres'
import { cargarTalleresAbiertos } from '@/lib/inicio/cargar-talleres-abiertos'
import { resolverCredenciales } from '@/lib/navegacion/acceso'
import { decidirSecciones } from '@/lib/inicio/decidir-secciones'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { cargarEstadoProximoPaso, varianteProximoPaso, type ClienteProximoPaso, type EstadoProximoPaso } from '@/lib/platform/proximo-paso/estado'
import { isTalleresEnabled } from '@/lib/platform/talleres/flags'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

import { cargarMisHijosDashboard } from './mis-hijos-dashboard'
import { cargarTablero, cargarVisionGeneral } from './tablero'

export const dynamic = 'force-dynamic'

// First name for the greeting: one column of the own row by auth_id, as cargarHechosInicio.
async function leerNombre(authId: string): Promise<string | null> {
  try {
    const { data } = await createSupabaseAdminClient().from('usuarios').select('nombre').eq('auth_id', authId).maybeSingle()
    return data?.nombre ?? null
  } catch (error) {
    console.error('Inicio: no se pudo leer el nombre:', error)
    return null
  }
}

interface PaginaInicioProps {
  readonly searchParams?: Promise<Readonly<Record<string, string | readonly string[] | undefined>>>
}

export default async function PaginaInicio({ searchParams }: PaginaInicioProps = {}) {
  // Started first so it runs alongside the facts; shown only when «Mis hijos» is decided.
  const misHijosPromesa = cargarMisHijosDashboard()
  // «Mis servicios» (S2, feat/dps-avisos #696): null without services or unseen notices.
  const misServiciosPromesa = cargarMisServiciosPanel()
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const sinAcceso = (await searchParams)?.['sin-acceso'] !== undefined

  const hoy = hoyEnCaracas()
  const [hechosBase, nombre, misServicios] = await Promise.all([
    // A failure resolving the role credentials degrades to «no roles», never the whole home.
    resolverCredenciales()
      .catch(() => undefined)
      .then((credenciales) => cargarHechosInicio(supabase, user, credenciales)),
    leerNombre(user.id),
    misServiciosPromesa,
  ])
  // DPS convocations and answers come from «Mis servicios»: it decides the section and the jump row.
  const hechos = misServicios
    ? { ...hechosBase, convocadoEnDps: true, serviciosPorConfirmar: misServicios.porResponder }
    : hechosBase
  const secciones = decidirSecciones(hechos)

  const grupos = secciones.flatMap((s) => (s.id === 'grupo-miembro' ? [{ grupoId: s.grupoId, nombre: s.nombre }] : []))
  const aCargo = secciones.find((s) => s.id === 'a-cargo')
  const conVision = secciones.some((s) => s.id === 'vision-general')
  const conNotas = secciones.some((s) => s.id === 'notas-lideres')
  const conCumpleanos = secciones.some((s) => s.id === 'cumpleanos')
  const conExplorar = secciones.some((s) => s.id === 'explorar' && s.tiles.includes('talleres'))
  const tilesExplorar = secciones.find((s) => s.id === 'explorar')?.tiles ?? []
  const conInteres = tilesExplorar.includes('grupo-vida') || tilesExplorar.includes('servir')
  // The group names the leader's birthdays only when they lead one: the list mixes their groups.
  const gruposLider = aCargo?.cargos.flatMap((c) => (c.tipo === 'grupo-lider' ? [c.nombre] : [])) ?? []
  const grupoCumpleanos = gruposLider.length === 1 ? gruposLider[0] : null

  const usuarioId = hechos.usuarioId
  // The highlight is decidirSecciones' rule: never for who already did Próximo Paso.
  const pideProximoPaso = secciones.some((s) => s.id === 'proximos-pasos' && s.pasos.some((p) => p.destacado))
  const proximoPasoPromesa: Promise<EstadoProximoPaso | null> =
    pideProximoPaso && isTalleresEnabled()
      ? cargarEstadoProximoPaso(supabase as unknown as ClienteProximoPaso, { usuarioId, hoy }).catch((error: unknown) => {
          console.error('Inicio: no se pudo leer Próximo Paso:', error)
          return null
        })
      : Promise.resolve(null)
  // The tablero has birthdays only for who leads or oversees, and they all have a cargo or the campus view.
  const cargoTablero = aCargo?.cargos.some((c) => c.tipo !== 'grupo-estudiantes' && c.tipo !== 'estudiantes-subarea' && c.tipo !== 'grupo-taller') ?? false
  const tableroPromesa = cargoTablero || conVision ? cargarTablero() : Promise.resolve(null)
  const ninosHoy = hechos.ninosHoy
  const [gruposMiembro, cargos, visionGeneral, tablero, misHijos, notasLideres, cumpleanosGrupos, proximoPaso, talleresAbiertos, tuEquipo, explorar] = await Promise.all([
    usuarioId && grupos.length > 0
      ? cargarGruposMiembro(supabase, { authId: user.id, usuarioId, hoy, grupos })
      : Promise.resolve<Record<string, DatosGrupoMiembro>>({}),
    usuarioId && aCargo
      ? cargarACargo(supabase, { authId: user.id, usuarioId, hoy, cargos: aCargo.cargos })
      : Promise.resolve<(DatosCargo | null)[]>([]),
    conVision ? tableroPromesa.then((t) => cargarVisionGeneral(supabase, t, hechos.pendientes.gruposSinCasa)) : Promise.resolve(null),
    tableroPromesa,
    misHijosPromesa,
    conNotas ? cargarNotasLideres(supabase, user.id) : Promise.resolve<NotaLider[]>([]),
    usuarioId && conCumpleanos
      ? cargarCumpleanosGrupos(supabase, { authId: user.id, usuarioId, hoy, grupos })
      : Promise.resolve<Cumpleanos[]>([]),
    proximoPasoPromesa,
    conExplorar ? cargarTalleresAbiertos(supabase, { hizoProximoPaso: hechos.hizoProximoPaso }) : Promise.resolve(null),
    hechos.serviciosActivos.length > 0 ? cargarMiServicioDreamTeam(supabase) : Promise.resolve(null),
    conInteres ? cargarExplorar(supabase, tilesExplorar) : Promise.resolve<DatosExplorar>({ grupoVida: null, servir: null }),
  ])
  // A leader who is also a member elsewhere sees both groups in one list, each person once (S14a).
  const cumpleanos = conCumpleanos ? unirCumpleanos(cumpleanosDelTablero(tablero, grupoCumpleanos), cumpleanosGrupos) : []

  return (
    <PaginaSistema breadcrumbs={<MigasInicio />}>
      {sinAcceso && <AvisoSinAcceso />}
      <PantallaInicio
        nombre={nombre}
        hoy={hoy}
        secciones={secciones}
        gruposMiembro={gruposMiembro}
        misServicios={
          <>
            {(misServicios || ninosHoy.length > 0) && (
              <TarjetaMisServicios inicial={misServicios ?? { servicios: [], avisos: [], porResponder: 0, fechasBloqueadas: 0 }} hoy={hoy} ninosHoy={ninosHoy} />
            )}
            {tuEquipo && <TarjetaTuEquipo servicios={tuEquipo} hoy={hoy} fechas={3} enlace />}
          </>
        }
        misHijos={misHijos && <TarjetaMisHijosDashboard hijos={misHijos.hijos} prechecks={misHijos.prechecks} visitas={misHijos.visitas} llamados={misHijos.llamados} />}
        preguntaHijos={<PreguntaHijos />}
        aCargo={cargos}
        visionGeneral={visionGeneral}
        notasLideres={notasLideres}
        cumpleanos={cumpleanos}
        contextos={tablero?.contextos}
        talleresAbiertos={talleresAbiertos}
        tilesInteres={{
          'grupo-vida': explorar.grupoVida && <TileInteres tile="grupo-vida" datos={explorar.grupoVida} />,
          servir: explorar.servir && <TileInteres tile="servir" datos={explorar.servir} />,
        }}
        proximoPaso={
          proximoPaso && (
            <TarjetaProximoPaso estado={varianteProximoPaso(proximoPaso)} hoy={hoy} nombre={nombre?.trim().split(/\s+/)[0] ?? null} />
          )
        }
      />
    </PaginaSistema>
  )
}
