/**
 * Where a ficha's breadcrumb root and back links lead (odd/tasks/guardian-unico.md,
 * S7): the Usuarios list for whoever may open it (permiteRuta('/users')),
 * otherwise Mi perfil, where a member opens their family's fichas (Mi familia).
 */
export interface RegresoFicha {
  readonly href: string
  readonly etiqueta: string
}

export function regresoFicha(puedeVerUsuarios: boolean): RegresoFicha {
  return puedeVerUsuarios ? { href: '/users', etiqueta: 'Usuarios' } : { href: '/perfil', etiqueta: 'Mi perfil' }
}
