/**
 * /perfil — Mi perfil. "Mis datos" is Editar persona in `esPerfil` mode (S14
 * decision 11 of odd/tasks/sistema-diseno-v2.md): the same sections and save
 * bar, no Usuarios breadcrumbs, saving stays here with a toast, Cancelar
 * discards in place. "Mis hijos" (odd/tasks/ninos-roles-ui.md F3) shows only
 * with linked children in Niños or Estudiantes, or after answering «Sí» to the
 * children question, to register them (odd/tasks/mis-hijos-unificado.md S2).
 * "Mi familia" (S15) sits between them and offers «Registrar un hijo»; the
 * identity (photo, name, rol, campus, cuenta) is above the tabs, as in the ficha.
 * The tab also gets today's active visits with the pickup code and «Su grupo»
 * of each teen (odd/tasks/mis-hijos-unificado.md T4, S4, S5), and the salón's open calls (T5, S6).
 */
import { AlertTriangle } from 'lucide-react'
import Link from 'next/link'

import { MisHijos } from '@/components/perfil/mis-hijos'
import { PerfilPestanas } from '@/components/perfil/perfil-pestanas'
import { CabeceraEditar } from '@/components/users/editar/cabecera-editar'
import { FormularioEditarPersona } from '@/components/users/editar/formulario-editar-persona'
import { MiFamilia } from '@/components/users/familia/mi-familia'
import { MigasPerfil } from '@/components/users/editar/migas-editar'
import { BotonSistema, PaginaSistema, TituloSistema } from '@/components/ui/sistema-diseno'
import { obtenerSugerenciasDireccionFamiliar } from '@/lib/actions/direccion-familiar.actions'
import { hoyEnCaracas } from '@/lib/platform/ninos/fecha'
import { leerMisLlamados } from '@/lib/platform/ninos/llamados'
import { esMayorDeEdad, parseMisHijos } from '@/lib/platform/ninos/mis-hijos'
import { leerEstudiantesHijos } from '@/lib/platform/ninos/mis-hijos-estudiante'
import { hijosVinculados, leerResumenMisHijos } from '@/lib/platform/ninos/mis-hijos-resumen'
import { parsePendientesMisHijos } from '@/lib/platform/ninos/mis-hijos-registrar'
import { leerVisitasActivas } from '@/lib/platform/ninos/mis-hijos-visita'
import { parseMisPrechecks } from '@/lib/platform/ninos/precheck'
import { cargarCatalogosEdicion, cargarIdentidadEdicion, cargarUsuarioEditable } from '@/lib/platform/usuarios/editar-carga'
import { parseMiFamilia } from '@/lib/platform/usuarios/familia-vista'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

function ErrorPerfil({ titulo, texto, detalle, accion }: { titulo: string; texto: string; detalle?: string; accion: { href: string; texto: string } }) {
  return (
    <PaginaSistema breadcrumbs={<MigasPerfil />}>
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center">
          <AlertTriangle className="mx-auto mb-4 size-12 text-danger" aria-hidden="true" />
          <TituloSistema nivel={2}>{titulo}</TituloSistema>
          <p className="mb-4 text-muted-foreground">{texto}</p>
          {detalle && <p className="mb-4 text-sm text-muted-foreground">{detalle}</p>}
          <BotonSistema asChild variante="primario">
            <Link href={accion.href}>{accion.texto}</Link>
          </BotonSistema>
        </div>
      </div>
    </PaginaSistema>
  )
}

export default async function PerfilPage() {
  const supabase = await createSupabaseServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return <ErrorPerfil titulo="Error de autenticación" texto="No se pudo verificar tu sesión" accion={{ href: '/', texto: 'Iniciar sesión' }} />
  }

  // Admin client: the caller's own row by auth_id (bypasses RLS), as before.
  const adminSupabase = createSupabaseAdminClient()
  const { usuario, error } = await cargarUsuarioEditable(adminSupabase, { columna: 'auth_id', valor: user.id })

  if (!usuario) {
    return (
      <ErrorPerfil
        titulo="Perfil no encontrado"
        texto="No se pudo cargar tu información de perfil"
        detalle={`Error: ${error || 'Usuario no encontrado en la base de datos'}`}
        accion={{ href: '/dashboard', texto: 'Volver al inicio' }}
      />
    )
  }

  // "Mis hijos" (Niños) is read with the user's session client: the RPC finds the parent through auth.uid().
  // An account whose birth date says under 18 has no Mis hijos (G8; the SQL refuses it too).
  const conMisHijos = esMayorDeEdad(usuario.fecha_nacimiento, hoyEnCaracas())
  const sinDatos = Promise.resolve({ data: null })
  // Mi familia (S15) is read with the session client too: the actor is auth.uid().
  const [{ ocupaciones, profesiones, catalogos }, identidad, { sugerencias }, { data: misHijosData }, { data: pendientesData }, { data: prechecksData }, { data: familiaData }, resumenHijos, visitas, llamados] =
    await Promise.all([
      cargarCatalogosEdicion(adminSupabase),
      cargarIdentidadEdicion(supabase, { usuarioId: usuario.id, authId: user.id }),
      obtenerSugerenciasDireccionFamiliar(usuario.id),
      conMisHijos ? supabase.rpc('ninos_mis_hijos') : sinDatos,
      conMisHijos ? supabase.rpc('ninos_mis_hijos_pendientes') : sinDatos,
      conMisHijos ? supabase.rpc('ninos_mis_prechecks') : sinDatos,
      supabase.rpc('familia_mis_solicitudes'),
      conMisHijos ? leerResumenMisHijos(supabase) : Promise.resolve(null),
      conMisHijos ? leerVisitasActivas(supabase) : Promise.resolve(null),
      conMisHijos ? leerMisLlamados(supabase) : Promise.resolve(null),
    ])
  const familia = parseMiFamilia(familiaData)
  const hijosNinos = parseMisHijos(misHijosData)
  // The tab (S2): linked children in Niños or Estudiantes, or «Sí» to register them. Niños children already
  // read keep it when the summary fails, so a failed read never hides a parent's children.
  const conPestanaHijos =
    conMisHijos && (hijosVinculados(resumenHijos).length > 0 || resumenHijos?.respuesta === 'si' || hijosNinos.length > 0)
  // «Su grupo» (S4): one read per teen, only for the tab.
  const estudiantes = conPestanaHijos ? await leerEstudiantesHijos(supabase, resumenHijos?.hijos ?? []) : []

  return (
    <PaginaSistema breadcrumbs={<MigasPerfil />}>
      <CabeceraEditar
        usuarioId={usuario.id}
        nombre={usuario.nombre}
        apellido={usuario.apellido}
        fotoUrl={usuario.foto_perfil_url ?? null}
        identidad={identidad}
        esPerfil
      />
      {/* "Mis datos", "Mi familia" and "Mis hijos" tabs (F3, S15). Mis hijos only with children or after «Sí»;
          an adult without it gets there from Mi familia's «Registrar un hijo», which answers «Sí» first
          (after «No» it asks «¿Quieres registrar a un hijo?» before, L13). */}
      <PerfilPestanas
        familia={
          <MiFamilia
            familia={familia}
            campus={identidad?.campus ?? null}
            registrarHijo={conPestanaHijos ? 'pestana' : conMisHijos ? (resumenHijos?.respuesta === 'no' ? 'confirmar' : 'responder') : null}
          />
        }
        cuentaFamilia={{ confirmados: familia?.familiares.length ?? 0, nuevas: familia?.recibidas.length ?? 0 }}
        datos={
          <FormularioEditarPersona
            usuario={usuario}
            identidad={identidad}
            ocupaciones={ocupaciones}
            profesiones={profesiones}
            catalogos={catalogos}
            sugerenciasDireccion={sugerencias}
            esPerfil
          />
        }
        hijos={
          conPestanaHijos ? (
            <MisHijos
              hijos={hijosNinos}
              pendientes={parsePendientesMisHijos(pendientesData)}
              prechecks={parseMisPrechecks(prechecksData)}
              visitas={visitas ?? []}
              llamados={llamados ?? []}
              estudiantes={estudiantes}
            />
          ) : null
        }
      />
    </PaginaSistema>
  )
}
