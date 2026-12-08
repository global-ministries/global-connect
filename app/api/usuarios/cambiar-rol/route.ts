import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getUserWithRoles } from '@/lib/getUserWithRoles'

/*
POST /api/usuarios/cambiar-rol
Body: { userIds: string[], rol: 'miembro'|'lider'|'pastor'|'director-etapa'|'director-general'|'admin' }
Reemplaza el rol principal de cada usuario:
  - Elimina cualquier rol existente del set manejado y asigna el nuevo
  - Requiere que el solicitante sea admin
El cambio corre en una sola transacción en la base (RPC cambiar_rol_usuarios,
migración 20261208100000_cambiar_rol_atomico.sql), con la sesión de quien llama;
la RPC vuelve a comprobar que es admin. Los errores no exponen roles ni
mensajes de Postgres: el detalle va a console.error.
*/

const ROLES_VALIDOS = ['miembro','lider','pastor','director-etapa','director-general','admin'];

export async function POST(req: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const userData = await getUserWithRoles(supabase);
    if (!userData) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    const esAdmin = (userData.roles || []).includes('admin');
    if (!esAdmin) return NextResponse.json({ error: 'Permiso denegado' }, { status: 403 });

    let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: 'JSON inválido' }, { status: 400 }); }
    const { userIds, rol } = body || {};
    if (!Array.isArray(userIds) || userIds.length === 0) return NextResponse.json({ error: 'userIds requerido' }, { status: 400 });
    if (!ROLES_VALIDOS.includes(rol)) return NextResponse.json({ error: 'Rol inválido' }, { status: 400 });

    const { error } = await supabase.rpc('cambiar_rol_usuarios', {
      p_auth_id: userData.user.id,
      p_usuario_ids: userIds,
      p_rol: rol,
    });
    if (error) {
      if (error.message === 'rol_no_encontrado') return NextResponse.json({ error: 'Rol no encontrado en catálogo' }, { status: 400 });
      console.error('[cambiar-rol] RPC error', error);
      return NextResponse.json({ error: 'No se pudo cambiar el rol.' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, count: userIds.length, rol });
  } catch (e) {
    console.error('[cambiar-rol] Exception', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
