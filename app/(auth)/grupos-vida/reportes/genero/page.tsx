/**
 * Grupos de Vida — /grupos-vida/reportes/genero (RSC): «Personas en un grupo
 * que no corresponde» (odd/tasks/recesos-y-temporadas.md, T5; S5 «Avisar y
 * listar para corregir», S7).
 *
 * The route has the rule of the other reportes (gv-reportes in
 * lib/navegacion/registro.ts). gdv_genero_no_coincide() reads, with the
 * session client, the current members of the active groups whose gender the
 * segment is not for, scoped by the caller (admin, pastor, Dirección de
 * Grupos de Vida: every group; a director general: their segments' groups;
 * a director de etapa: the groups linked to them); anyone else gets 42501
 * and the page says who can see it.
 */
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { agruparPorGrupo, cargarReporteGenero, type ClienteReporteGenero } from '@/lib/grupos-vida/genero/reporte'

import { PaginaSistema } from '@/components/ui/sistema-diseno'
import { EstadoVacioSistema } from '@/components/ui/estado-vacio-sistema'
import { ListaGenero } from '@/components/grupos-vida/genero/lista-genero'

const TITULO = 'Personas en un grupo que no corresponde'
const DESCRIPCION = 'Hombres en grupos de mujeres y mujeres en grupos de hombres, en los grupos activos. Es un aviso: no bloquea nada.'

export default async function ReporteGeneroPage() {
  await exigirAcceso('/grupos-vida/reportes/genero')
  const supabase = await createSupabaseServerClient()
  // gdv_genero_no_coincide is not in database.types.ts yet.
  const rpc = supabase.rpc as unknown as ClienteReporteGenero['rpc']
  const resultado = await cargarReporteGenero({ rpc: (nombre) => rpc.call(supabase, nombre) })

  return (
    <PaginaSistema titulo={TITULO} descripcion={DESCRIPCION} regreso={{ href: '/grupos-vida', texto: 'Grupos de Vida' }}>
      {resultado.tipo === 'listo' ? (
        <ListaGenero grupos={agruparPorGrupo(resultado.reporte.casos)} />
      ) : (
        <div className="rounded-md border border-border bg-card">
          {resultado.tipo === 'sin_acceso' ? (
            <EstadoVacioSistema
              titulo="No tienes acceso a esta lista"
              subtitulo="La ven administradores, pastores, la Dirección de Grupos de Vida, los directores generales y los directores de etapa."
            />
          ) : (
            <EstadoVacioSistema titulo="No se pudo cargar la lista" subtitulo={resultado.mensaje} />
          )}
        </div>
      )}
    </PaginaSistema>
  )
}
