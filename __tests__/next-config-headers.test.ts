/**
 * @jest-environment node
 *
 * S6 of odd/tasks/seguridad-fase-0.md: next.config.mjs sends the security
 * headers on every route, and the frame-blocking ones (CSP frame-ancestors
 * 'self' and X-Frame-Options) everywhere EXCEPT the public reservation pages,
 * which other sites embed (middleware.ts gives them `frame-ancestors *`).
 *
 * Paths are matched with Next's own compiler for custom routes
 * (buildCustomRoute), the same regex Next writes to the routes manifest.
 */
import { buildCustomRoute } from 'next/dist/lib/build-custom-route'
import { NextResponse } from 'next/server'

jest.mock('@supabase/ssr', () => ({
  createServerClient: jest.fn(() => ({
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: null }, error: null }) },
  })),
}))

import nextConfig from '@/next.config.mjs'
import { middleware } from '@/middleware'

type Header = { key: string; value: string }
type HeaderRoute = { source: string; headers: Header[] }

/** The headers Next sends for a path: every matching entry in order, a later key overrides an earlier one. */
async function headersFor(path: string): Promise<Record<string, string>> {
  const routes = ((await nextConfig.headers?.()) ?? []) as HeaderRoute[]
  const out: Record<string, string> = {}
  for (const route of routes) {
    const { regex } = buildCustomRoute('header', route)
    if (!new RegExp(regex).test(path)) continue
    for (const h of route.headers) out[h.key.toLowerCase()] = h.value
  }
  return out
}

const COMMON = {
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(self), microphone=(self), geolocation=(self)',
}

const FRAME = {
  'content-security-policy': "frame-ancestors 'self'",
  'x-frame-options': 'SAMEORIGIN',
}

describe('next.config.mjs headers() — S6', () => {
  it.each(['/', '/dashboard', '/talleres', '/talleres/reservarx', '/talleres/reservar/slug/otra', '/api/usuarios/cambiar-rol'])(
    '%s gets the security headers and may only be framed by the app',
    async (path) => {
      expect(await headersFor(path)).toEqual({ ...COMMON, ...FRAME })
    },
  )

  it.each(['/talleres/reservar', '/talleres/reservar/matrimonios-fuertes'])(
    'the public reservation page %s keeps the security headers but no frame-blocking header',
    async (path) => {
      expect(await headersFor(path)).toEqual(COMMON)
    },
  )

  it.each([
    ['/talleres/reservar', true],
    ['/talleres/reservar/matrimonios-fuertes', true],
    ['/talleres/reservar/slug/otra', false],
    ['/dashboard', false],
  ])('the frame exception matches the pages middleware.ts opens to framing: %s → %s', async (path, embebible) => {
    const res = await middleware(new Request(`http://localhost${path}`) as never)
    const middlewareOpens = res instanceof NextResponse && res.headers.get('content-security-policy') === 'frame-ancestors *'
    expect(middlewareOpens).toBe(embebible)
    expect('x-frame-options' in (await headersFor(path))).toBe(!embebible)
  })

  it('keeps the Sentry wrapper and the existing redirects', async () => {
    const redirects = (await nextConfig.redirects?.()) ?? []
    expect(redirects).toContainEqual({ source: '/talleres/grupos', destination: '/talleres', permanent: true })
    expect(nextConfig.images?.unoptimized).toBe(true)
  })
})
