import { getNinosNavItems } from '@/components/ninos/ninos-menu-item'

const base = { puedeOperar: false, puedeVerSalon: false, puedeConfigurar: false, puedeMarcarVoluntarios: false }

const ids = (acceso: typeof base) => getNinosNavItems(acceso).map((item) => item.id)

describe('getNinosNavItems reportes entry', () => {
  it('shows Reportes to configurers', () => {
    expect(ids({ ...base, puedeConfigurar: true })).toContain('ninos-reportes')
  })

  it('shows Reportes to volunteer markers (sub-area coordinators)', () => {
    expect(ids({ ...base, puedeMarcarVoluntarios: true })).toContain('ninos-reportes')
  })

  it('hides Reportes from operators without either permission', () => {
    expect(ids({ ...base, puedeOperar: true })).not.toContain('ninos-reportes')
  })
})

describe('getNinosNavItems eventos entry', () => {
  it('shows Eventos to configurers, right before Salones', () => {
    expect(ids({ ...base, puedeOperar: true, puedeVerSalon: true, puedeConfigurar: true })).toEqual([
      'ninos-checkin',
      'ninos-familias',
      'ninos-eventos',
      'ninos-salones',
      'ninos-etiquetas',
      'ninos-en-vivo',
      'ninos-salon',
      'ninos-cartel',
      'ninos-reportes',
    ])
    const eventos = getNinosNavItems({ ...base, puedeConfigurar: true }).find((item) => item.id === 'ninos-eventos')
    expect(eventos).toMatchObject({ label: 'Eventos', href: '/ninos/eventos' })
  })

  it('hides Eventos from operators, room viewers and volunteer markers', () => {
    expect(ids({ ...base, puedeOperar: true, puedeVerSalon: true, puedeMarcarVoluntarios: true })).not.toContain('ninos-eventos')
  })
})

describe('getNinosNavItems salones entry (T1d)', () => {
  it('shows Salones de check-in to configurers, right after Eventos, apart from the roster', () => {
    const items = getNinosNavItems({ ...base, puedeConfigurar: true })
    expect(items.find((item) => item.id === 'ninos-salones')).toMatchObject({ label: 'Salones de check-in', href: '/ninos/salones' })
    expect(ids({ ...base, puedeConfigurar: true })).toEqual(['ninos-eventos', 'ninos-salones', 'ninos-etiquetas', 'ninos-en-vivo', 'ninos-reportes'])
  })

  it('hides Salones de check-in from operators, room viewers and volunteer markers', () => {
    expect(ids({ ...base, puedeOperar: true, puedeVerSalon: true, puedeMarcarVoluntarios: true })).not.toContain('ninos-salones')
  })
})

describe('getNinosNavItems etiquetas entry (T3b)', () => {
  it('shows Etiquetas to configurers, right after Salones de check-in', () => {
    const items = getNinosNavItems({ ...base, puedeConfigurar: true })
    expect(items.find((item) => item.id === 'ninos-etiquetas')).toMatchObject({ label: 'Etiquetas', href: '/ninos/etiquetas' })
  })

  it('hides Etiquetas from operators, room viewers and volunteer markers', () => {
    expect(ids({ ...base, puedeOperar: true, puedeVerSalon: true, puedeMarcarVoluntarios: true })).not.toContain('ninos-etiquetas')
  })
})

describe('getNinosNavItems en vivo entry (T5c)', () => {
  it('shows En vivo to configurers, right after Etiquetas', () => {
    const items = getNinosNavItems({ ...base, puedeConfigurar: true })
    expect(items.find((item) => item.id === 'ninos-en-vivo')).toMatchObject({ label: 'En vivo', href: '/ninos/en-vivo' })
  })

  it('hides En vivo from operators (anfitriones), room viewers and volunteer markers', () => {
    expect(ids({ ...base, puedeOperar: true, puedeVerSalon: true, puedeMarcarVoluntarios: true })).not.toContain('ninos-en-vivo')
  })
})

describe('getNinosNavItems salon entry (guardian-unico S6)', () => {
  it('hides Salones from an operator without verSalon: /ninos/salon requires ninos.verSalon', () => {
    expect(ids({ ...base, puedeOperar: true })).not.toContain('ninos-salon')
  })

  it('shows Salones to whoever has verSalon', () => {
    const items = getNinosNavItems({ ...base, puedeVerSalon: true })
    expect(items.find((item) => item.id === 'ninos-salon')).toMatchObject({ label: 'Salones', href: '/ninos/salon' })
  })
})
