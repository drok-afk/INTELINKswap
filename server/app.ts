import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Hono } from 'hono'
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie'
import { serveStatic } from '@hono/node-server/serve-static'
import { applySecurity, isSecure, originAllowed } from './headers.ts'
import { DeskStore, type DeskDirection } from './store.ts'

const COOKIE = 'intlink_owner'
const MAX_AGE = 60 * 60 * 12

export type AppEnv = {
  OWNER_ACCESS_CODE?: string | undefined
  OWNER_ACCESS_CODE_HASH?: string | undefined
  SESSION_SECRET?: string | undefined
}

export function createApp(options: { dataPath: string; distDir?: string; env?: AppEnv }) {
  const store = new DeskStore(options.dataPath, options.env ?? {})
  const app = new Hono()
  const attempts = new Map<string, number[]>()

  app.use('*', async (c, next) => {
    await next()
    applySecurity(c)
  })

  app.get('/api/public-config', (c) => c.json(store.publicConfig()))

  app.get('/api/auth/status', async (c) => {
    return c.json({ setupRequired: store.setupRequired(), authenticated: await authenticated(c, store) })
  })

  app.post('/api/auth/setup', async (c) => {
    if (!originAllowed(c)) return c.json({ error: 'The request origin was rejected.' }, 403)
    if (limited(attempts, clientIp(c))) return c.json({ error: 'Too many attempts. Wait and try again.' }, 429)
    const body = await readBody(c)
    if (!body.ok) return c.json({ error: body.error }, body.status)
    const result = await store.setup(valueOf(body.value, 'password'))
    if (!result.ok) return c.json({ error: result.error }, result.status)
    await establish(c, store)
    return c.json({ ok: true })
  })

  app.post('/api/auth/login', async (c) => {
    if (!originAllowed(c)) return c.json({ error: 'The request origin was rejected.' }, 403)
    if (limited(attempts, clientIp(c))) return c.json({ error: 'Too many attempts. Wait and try again.' }, 429)
    const body = await readBody(c)
    if (!body.ok) return c.json({ error: body.error }, body.status)
    const result = await store.login(valueOf(body.value, 'password'))
    if (!result.ok) {
      noteFailure(attempts, clientIp(c))
      return c.json({ error: result.error }, result.status)
    }
    await establish(c, store)
    return c.json({ ok: true })
  })

  app.post('/api/auth/logout', async (c) => {
    if (!originAllowed(c)) return c.json({ error: 'The request origin was rejected.' }, 403)
    deleteCookie(c, COOKIE, { path: '/', sameSite: 'Lax', secure: isSecure(c) })
    return c.json({ ok: true })
  })

  app.get('/api/owner/settings', async (c) => {
    if (!(await authenticated(c, store))) return c.json({ error: 'Unauthorized' }, 401)
    return c.json(store.settings())
  })

  app.put('/api/owner/settings', async (c) => {
    if (!originAllowed(c)) return c.json({ error: 'The request origin was rejected.' }, 403)
    if (!(await authenticated(c, store))) return c.json({ error: 'Unauthorized' }, 401)
    const body = await readBody(c)
    if (!body.ok) return c.json({ error: body.error }, body.status)
    const result = await store.saveSettings(body.value)
    if (!result.ok) return c.json({ error: result.error }, result.status)
    return c.json(result.value)
  })

  app.get('/api/owner/orders', async (c) => {
    if (!(await authenticated(c, store))) return c.json({ error: 'Unauthorized' }, 401)
    return c.json({ orders: store.orders() })
  })

  app.patch('/api/owner/orders/:id', async (c) => {
    if (!originAllowed(c)) return c.json({ error: 'The request origin was rejected.' }, 403)
    if (!(await authenticated(c, store))) return c.json({ error: 'Unauthorized' }, 401)
    const body = await readBody(c)
    if (!body.ok) return c.json({ error: body.error }, body.status)
    const result = await store.setStatus(c.req.param('id'), valueOf(body.value, 'status'))
    if (!result.ok) return c.json({ error: result.error }, result.status)
    return c.json({ order: result.value })
  })

  app.post('/api/orders', async (c) => {
    if (!originAllowed(c)) return c.json({ error: 'The request origin was rejected.' }, 403)
    const body = await readBody(c)
    if (!body.ok) return c.json({ error: body.error }, body.status)
    const result = await store.createOrder(body.value)
    if (!result.ok) return c.json({ error: result.error }, result.status)
    return c.json({ order: result.value }, 201)
  })

  app.post('/api/swap-target', async (c) => {
    if (!originAllowed(c)) return c.json({ error: 'The request origin was rejected.' }, 403)
    const body = await readBody(c)
    if (!body.ok) return c.json({ error: body.error }, body.status)
    const direction = valueOf(body.value, 'direction')
    if (direction !== 'itlg-to-usdt' && direction !== 'usdt-to-itlg') {
      return c.json({ error: 'Choose ITLG to USDT or USDT to ITLG.' }, 400)
    }
    const result = store.swapTarget(direction as DeskDirection)
    if (!result.ok) return c.json({ error: result.error }, result.status)
    return c.json(result.value)
  })

  app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404))

  const distDir = options.distDir
  if (distDir && existsSync(distDir)) {
    app.use('*', serveStatic({ root: distDir }))
    const indexPath = join(distDir, 'index.html')
    app.get('*', (c) => {
      if (!existsSync(indexPath)) return c.text('Not found', 404)
      const html = readFileSync(indexPath)
      return c.body(html, 200, { 'content-type': 'text/html; charset=utf-8' })
    })
  }

  return app
}

async function establish(c: Parameters<typeof setSignedCookie>[0], store: DeskStore): Promise<void> {
  const exp = Date.now() + MAX_AGE * 1000
  await setSignedCookie(c, COOKIE, String(exp), store.sessionSecret, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: isSecure(c),
    maxAge: MAX_AGE,
  })
}

async function authenticated(c: Parameters<typeof getSignedCookie>[0], store: DeskStore): Promise<boolean> {
  const value = await getSignedCookie(c, store.sessionSecret, COOKIE)
  if (typeof value !== 'string') return false
  const exp = Number(value)
  return Number.isFinite(exp) && exp > Date.now()
}

async function readBody(c: { req: { header: (name: string) => string | undefined; text: () => Promise<string> } }): Promise<
  { ok: true; value: unknown } | { ok: false; status: 400 | 413; error: string }
> {
  const declared = Number(c.req.header('content-length') ?? '0')
  if (Number.isFinite(declared) && declared > 8000) return { ok: false, status: 413, error: 'Request is too large.' }
  const text = await c.req.text()
  if (text.length > 8000) return { ok: false, status: 413, error: 'Request is too large.' }
  if (!text.trim()) return { ok: true, value: {} }
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch {
    return { ok: false, status: 400, error: 'The request body was not valid JSON.' }
  }
}

function valueOf(body: unknown, key: string): unknown {
  if (!body || typeof body !== 'object') return undefined
  return (body as Record<string, unknown>)[key]
}

function clientIp(c: { req: { header: (name: string) => string | undefined } }): string {
  return c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'local'
}

function noteFailure(attempts: Map<string, number[]>, ip: string): void {
  const now = Date.now()
  const recent = (attempts.get(ip) ?? []).filter((stamp) => now - stamp < 15 * 60 * 1000)
  recent.push(now)
  attempts.set(ip, recent)
}

function limited(attempts: Map<string, number[]>, ip: string): boolean {
  const now = Date.now()
  const recent = (attempts.get(ip) ?? []).filter((stamp) => now - stamp < 15 * 60 * 1000)
  attempts.set(ip, recent)
  return recent.length >= 8
}
