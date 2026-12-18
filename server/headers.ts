import type { Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { languageFromHeader } from '../src/lib/langs.ts'

const CSP_BASE =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://bsc-dataseed.binance.org https://bsc-dataseed1.binance.org https://bsc-dataseed1.defibit.io https://bsc-dataseed1.ninicoin.io https://bsc.publicnode.com https://1rpc.io https://api.dexscreener.com https://api.llama.fi; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"

export function isSecure(c: Context): boolean {
  const forwarded = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
  if (forwarded === 'https') return true
  return new URL(c.req.url).protocol === 'https:'
}

export function applySecurity(c: Context): void {
  const secure = isSecure(c)
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.header('Permissions-Policy', 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=()')
  c.header('Content-Security-Policy', secure ? `${CSP_BASE}; upgrade-insecure-requests` : CSP_BASE)
  if (c.req.path.startsWith('/api')) c.header('Cache-Control', 'no-store')
  const type = c.res.headers.get('content-type') ?? ''
  if (type.includes('text/html')) c.header('Cache-Control', 'no-cache')
  if (!getCookie(c, 'intlink_lang_hint') && (c.req.path.startsWith('/api') || type.includes('text/html'))) {
    setCookie(c, 'intlink_lang_hint', languageFromHeader(c.req.header('accept-language')), {
      path: '/',
      sameSite: 'Lax',
      httpOnly: false,
      secure,
      maxAge: 60 * 60 * 24 * 365,
    })
  }
}

export function originAllowed(c: Context): boolean {
  const origin = c.req.header('origin')
  if (!origin) return true
  let sent: URL
  try {
    sent = new URL(origin)
  } catch {
    return false
  }
  const hosts = [c.req.header('host'), c.req.header('x-forwarded-host')]
    .flatMap((value) => (value ? value.split(',') : []))
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
  return hosts.includes(sent.host.toLowerCase())
}
