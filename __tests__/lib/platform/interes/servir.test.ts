/**
 * «Quiero servir» (odd/tasks/recien-llegados.md T3, T4; S5): the readers of
 * interes_servir_areas, interes_servir_mio and interes_servir_bandeja
 * (supabase/migrations/20261208380000), the áreas grouped by ministry, what
 * the caller must act on (the home's «Para responder» count) and which
 * actions each request offers them.
 */
import {
  accionesSolicitud,
  agruparAreas,
  leerAreasServir,
  leerBandejaServir,
  leerSolicitudServirMia,
  porAtenderServir,
  type BandejaServir,
  type SolicitudServir,
} from '@/lib/platform/interes/servir'

const A1 = 'a0000000-0000-4000-8000-000000000011'
const A2 = 'a0000000-0000-4000-8000-000000000012'
const A3 = 'a0000000-0000-4000-8000-000000000013'
const S1 = 'a0000000-0000-4000-8000-000000000021'

describe('leerAreasServir · agruparAreas', () => {
  const areas = leerAreasServir([
    { id: A1, nombre: 'Producción', destino: 'dps', destino_nombre: 'DPS' },
    { id: A2, nombre: 'Bienvenida', destino: 'dps', destino_nombre: 'DPS' },
    { id: A3, nombre: 'Salones', destino: 'ninos', destino_nombre: 'Niños' },
    { id: 'x', nombre: 'Rota', destino: 'otro', destino_nombre: '?' },
  ])

  it('reads the áreas with their ministry and skips the malformed ones', () => {
    expect(areas).toEqual([
      { id: A1, nombre: 'Producción', destino: 'dps', destinoNombre: 'DPS' },
      { id: A2, nombre: 'Bienvenida', destino: 'dps', destinoNombre: 'DPS' },
      { id: A3, nombre: 'Salones', destino: 'ninos', destinoNombre: 'Niños' },
    ])
    expect(leerAreasServir(null)).toEqual([])
  })

  it('groups them by ministry in the RPC order, without empty groups', () => {
    expect(agruparAreas(areas)).toEqual([
      { destino: 'dps', nombre: 'DPS', areas: [areas[0], areas[1]] },
      { destino: 'ninos', nombre: 'Niños', areas: [areas[2]] },
    ])
  })
})

describe('leerSolicitudServirMia', () => {
  it('reads the open request with its áreas', () => {
    expect(
      leerSolicitudServirMia({ id: S1, estado: 'enviado', comentario: 'Los domingos', created_at: '2026-12-08T10:00:00+00:00', areas: [{ id: A1, nombre: 'Producción' }] }),
    ).toEqual({ id: S1, estado: 'enviado', comentario: 'Los domingos', creadoAt: '2026-12-08T10:00:00+00:00', areas: [{ id: A1, nombre: 'Producción' }] })
  })

  it.each([[null], ['x'], [{ id: S1, estado: 'raro' }]])('%p is no open request', (raw) => {
    expect(leerSolicitudServirMia(raw)).toBeNull()
  })
})

const solicitud = (s: Partial<Record<string, unknown>> = {}) => ({
  id: S1,
  estado: 'nuevo',
  destino: null,
  comentario: null,
  created_at: '2026-12-08T10:00:00+00:00',
  enviado_at: null,
  contactado_at: null,
  persona: { id: 'p-1', nombre: 'Luis', apellido: 'Mora', telefono: '04140000000', email: null },
  areas: [{ id: A1, nombre: 'Producción', destino: 'dps' }],
  ...s,
})

describe('leerBandejaServir', () => {
  it('reads who the caller is and the open requests', () => {
    expect(leerBandejaServir({ director_dream_team: true, destinos: ['dps'], solicitudes: [solicitud()] })).toEqual({
      directorDreamTeam: true,
      destinos: ['dps'],
      solicitudes: [
        {
          id: S1,
          estado: 'nuevo',
          destino: null,
          comentario: null,
          creadoAt: '2026-12-08T10:00:00+00:00',
          enviadoAt: null,
          contactadoAt: null,
          persona: { id: 'p-1', nombre: 'Luis', apellido: 'Mora', telefono: '04140000000', email: null },
          areas: [{ id: A1, nombre: 'Producción', destino: 'dps' }],
        },
      ],
    })
  })

  it('drops unknown destinos and malformed requests', () => {
    const b = leerBandejaServir({ director_dream_team: false, destinos: ['ninos', 'x'], solicitudes: [{ id: 3 }, solicitud({ estado: 'enviado', destino: 'ninos', enviado_at: 'x' })] })
    expect(b?.destinos).toEqual(['ninos'])
    expect(b?.solicitudes.map((s) => s.id)).toEqual([S1])
  })

  it.each([[null], ['x'], [[]]])('%p is unreadable', (raw) => {
    expect(leerBandejaServir(raw)).toBeNull()
  })
})

const bandeja = (b: Partial<BandejaServir>): BandejaServir => ({ directorDreamTeam: false, destinos: [], solicitudes: [], ...b })
const s = (estado: SolicitudServir['estado'], destino: SolicitudServir['destino'] = null, id = S1): SolicitudServir => ({
  ...(leerBandejaServir({ director_dream_team: false, destinos: [], solicitudes: [solicitud()] }) as BandejaServir).solicitudes[0],
  id,
  estado,
  destino,
})

describe('porAtenderServir', () => {
  it('the Dream Team director acts on the new ones', () => {
    expect(porAtenderServir(bandeja({ directorDreamTeam: true, solicitudes: [s('nuevo'), s('nuevo', null, 'b'), s('enviado', 'dps', 'c')] }))).toBe(2)
  })

  it('a ministry leader acts on what was sent to them and not contacted yet', () => {
    expect(porAtenderServir(bandeja({ destinos: ['dps'], solicitudes: [s('enviado', 'dps'), s('contactado', 'dps', 'b'), s('enviado', 'ninos', 'c')] }))).toBe(1)
  })

  it('a director who also leads a ministry counts both, each request once', () => {
    expect(porAtenderServir(bandeja({ directorDreamTeam: true, destinos: ['dps'], solicitudes: [s('nuevo'), s('enviado', 'dps', 'b')] }))).toBe(2)
  })

  it('anyone else has nothing', () => {
    expect(porAtenderServir(bandeja({ solicitudes: [] }))).toBe(0)
  })
})

describe('accionesSolicitud', () => {
  const director = bandeja({ directorDreamTeam: true })
  const lider = bandeja({ destinos: ['ninos'] })

  it('the director sends a new one and may close it', () => {
    expect(accionesSolicitud(director, s('nuevo'))).toEqual({ enviar: true, contactado: false, cerrar: true })
  })

  it('a leader marks contacted and closes what was sent to them', () => {
    expect(accionesSolicitud(lider, s('enviado', 'ninos'))).toEqual({ enviar: false, contactado: true, cerrar: true })
    expect(accionesSolicitud(lider, s('contactado', 'ninos'))).toEqual({ enviar: false, contactado: false, cerrar: true })
  })

  it('a leader cannot act on another ministry or a new one', () => {
    expect(accionesSolicitud(lider, s('enviado', 'dps'))).toEqual({ enviar: false, contactado: false, cerrar: false })
    expect(accionesSolicitud(lider, s('nuevo'))).toEqual({ enviar: false, contactado: false, cerrar: false })
  })

  it('the director follows a sent one: contacted and close', () => {
    expect(accionesSolicitud(director, s('enviado', 'dps'))).toEqual({ enviar: false, contactado: true, cerrar: true })
  })
})
