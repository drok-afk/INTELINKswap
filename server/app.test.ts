// @vitest-environment node
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { getAddress } from 'viem'
import { createApp } from './app.ts'

const access = 'unit-test-access'
const ownerUsdt = getAddress('0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')
const ownerItlg = getAddress('0xcccccccccccccccccccccccccccccccccccccccc')
const userItlg = getAddress('0x1111111111111111111111111111111111111111')
const userUsdt = getAddress('0x3333333333333333333333333333333333333333')

describe('owner desk server', () => {
  const dirs: string[] = []

  afterEach(() => {
    dirs.splice(0)
  })

  it('locks setup, hides owner addresses, and records orders', async () => {
    const app = createApp({ dataPath: fresh(dirs) })
    const open = await app.request('http://127.0.0.1/api/owner/settings')
    expect(open.status).toBe(401)
    expect(open.headers.get('x-content-type-options')).toBe('nosniff')
    expect(open.headers.get('x-frame-options')).toBe('DENY')
    expect(open.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
    expect(open.headers.get('permissions-policy')).toContain('camera=()')

    const setup = await app.request('http://127.0.0.1/api/auth/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'accept-language': 'id-ID,en;q=0.5' },
      body: JSON.stringify({ password: access }),
    })
    expect(setup.status).toBe(200)
    const session = cookiePair(setup, 'intlink_owner')
    expect(session).toMatch(/HttpOnly/i)
    expect(session).toMatch(/SameSite=Lax/i)
    expect(cookiePair(setup, 'intlink_lang_hint')).toContain('intlink_lang_hint=id')
    const cookie = session.split(';')[0] ?? ''

    const again = await app.request('http://127.0.0.1/api/auth/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ password: 'another-pass' }),
    })
    expect(again.status).toBe(409)

    const wrong = await app.request('http://127.0.0.1/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'wrong-pass' }),
    })
    expect(wrong.status).toBe(401)

    const saved = await app.request('http://127.0.0.1/api/owner/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ rateUsdtPerItlg: '0.75', usdtAddress: ownerUsdt, itlgAddress: ownerItlg, itlgContract: '' }),
    })
    expect(saved.status).toBe(200)

    const config = await app.request('http://127.0.0.1/api/public-config')
    const published = (await config.json()) as { rateUsdtPerItlg: string; ready: boolean; hasItlgContract: boolean }
    expect(Object.keys(published).sort()).toEqual(['hasItlgContract', 'rateUsdtPerItlg', 'ready'])
    expect(published).toEqual({ rateUsdtPerItlg: '0.75', ready: true, hasItlgContract: false })
    expect(JSON.stringify(published)).not.toContain(ownerUsdt.toLowerCase())
    expect(JSON.stringify(published)).not.toContain(ownerItlg.toLowerCase())

    const created = await app.request('http://127.0.0.1/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ direction: 'itlg-to-usdt', amount: '100', userItlg, userUsdt, txHash: '' }),
    })
    expect(created.status).toBe(201)
    const createdBody = (await created.json()) as { order: { id: string; amountOut: string; userReceive: string; status: string } }
    expect(createdBody.order.amountOut).toBe('75.00')
    expect(createdBody.order.userReceive).toBe(userUsdt)
    expect(createdBody.order.status).toBe('pending')
    expect(JSON.stringify(createdBody)).not.toContain(ownerItlg)
    expect(JSON.stringify(createdBody)).not.toContain(ownerUsdt)

    const listed = await app.request('http://127.0.0.1/api/owner/orders', { headers: { cookie } })
    expect(listed.status).toBe(200)
    const listBody = (await listed.json()) as { orders: { id: string }[] }
    expect(listBody.orders.map((order) => order.id)).toEqual([createdBody.order.id])

    const guest = await app.request('http://127.0.0.1/api/owner/orders')
    expect(guest.status).toBe(401)

    const patched = await app.request(`http://127.0.0.1/api/owner/orders/${createdBody.order.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ status: 'done' }),
    })
    expect(patched.status).toBe(200)
    expect(((await patched.json()) as { order: { status: string } }).order.status).toBe('done')

    const foreign = await app.request('http://127.0.0.1/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
      body: JSON.stringify({ direction: 'itlg-to-usdt', amount: '1', userItlg, userUsdt }),
    })
    expect(foreign.status).toBe(403)
  })

  it('opens the desk with a rate and a USDT address and no ITLG address', async () => {
    const app = createApp({ dataPath: fresh(dirs) })
    const setup = await app.request('http://127.0.0.1/api/auth/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: access }),
    })
    const cookie = cookiePair(setup, 'intlink_owner').split(';')[0] ?? ''
    const saved = await app.request('http://127.0.0.1/api/owner/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ rateUsdtPerItlg: '0.50', usdtAddress: ownerUsdt, itlgAddress: '', itlgContract: '' }),
    })
    expect(saved.status).toBe(200)
    const settings = (await saved.json()) as { usdtAddress: string; itlgAddress: string }
    expect(settings.usdtAddress).toBe(ownerUsdt)
    expect(settings.itlgAddress).toBe('')

    const config = await app.request('http://127.0.0.1/api/public-config')
    const published = (await config.json()) as { rateUsdtPerItlg: string; ready: boolean; hasItlgContract: boolean }
    expect(Object.keys(published).sort()).toEqual(['hasItlgContract', 'rateUsdtPerItlg', 'ready'])
    expect(published).toEqual({ rateUsdtPerItlg: '0.50', ready: true, hasItlgContract: false })
    expect(JSON.stringify(published).toLowerCase()).not.toContain(ownerUsdt.toLowerCase())

    const missing = await app.request('http://127.0.0.1/api/itlg-receive')
    expect(missing.status).toBe(409)
    expect(JSON.stringify(await missing.json()).toLowerCase()).not.toContain(ownerUsdt.toLowerCase())

    const refused = await app.request('http://127.0.0.1/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ direction: 'itlg-to-usdt', amount: '100', walletAddress: userUsdt }),
    })
    expect(refused.status).toBe(409)

    const usdtOrder = await app.request('http://127.0.0.1/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ direction: 'usdt-to-itlg', amount: '50', walletAddress: userUsdt, userItlg, userUsdt }),
    })
    expect(usdtOrder.status).toBe(201)
    const usdtBody = (await usdtOrder.json()) as { order: { amountOut: string; userReceive: string } }
    expect(usdtBody.order.amountOut).toBe('100.00')
    expect(usdtBody.order.userReceive).toBe(userItlg)
    expect(JSON.stringify(usdtBody).toLowerCase()).not.toContain(ownerUsdt.toLowerCase())

    const usdtTarget = await app.request('http://127.0.0.1/api/swap-target', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ direction: 'usdt-to-itlg' }),
    })
    expect(usdtTarget.status).toBe(200)
    const usdtTargetBody = (await usdtTarget.json()) as { to: string; token: string }
    expect(usdtTargetBody.to).toBe(ownerUsdt)
    expect(usdtTargetBody.token).toBe(getAddress('0x55d398326f99059fF775485246999027B3197955'))

    const savedItlg = await app.request('http://127.0.0.1/api/owner/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ rateUsdtPerItlg: '0.50', usdtAddress: ownerUsdt, itlgAddress: ownerItlg, itlgContract: '' }),
    })
    expect(savedItlg.status).toBe(200)
    const receive = await app.request('http://127.0.0.1/api/itlg-receive')
    expect(receive.status).toBe(200)
    const receiveBody = (await receive.json()) as { ready: boolean }
    expect(Object.keys(receiveBody)).toEqual(['ready'])
    expect(receiveBody).toEqual({ ready: true })
    expect(JSON.stringify(receiveBody).toLowerCase()).not.toContain(ownerUsdt.toLowerCase())
    expect(JSON.stringify(receiveBody).toLowerCase()).not.toContain(ownerItlg.toLowerCase())

    const created = await app.request('http://127.0.0.1/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ direction: 'itlg-to-usdt', amount: '100', walletAddress: userUsdt }),
    })
    expect(created.status).toBe(201)
    const createdBody = (await created.json()) as { order: { amountOut: string; userReceive: string } }
    expect(createdBody.order.amountOut).toBe('50.00')
    expect(createdBody.order.userReceive).toBe(userUsdt)
    expect(JSON.stringify(createdBody).toLowerCase()).not.toContain(ownerUsdt.toLowerCase())
  })

  it('refuses setup when an access code is already configured', async () => {
    const app = createApp({ dataPath: fresh(dirs), env: { OWNER_ACCESS_CODE: 'env-unit-code' } })
    const setup = await app.request('http://127.0.0.1/api/auth/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'env-unit-code' }),
    })
    expect(setup.status).toBe(409)
    const login = await app.request('http://127.0.0.1/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'env-unit-code' }),
    })
    expect(login.status).toBe(200)
    expect(cookiePair(login, 'intlink_owner')).toMatch(/HttpOnly/i)
  })

  it('serves the SPA and keeps API misses off the HTML fallback', async () => {
    const dir = tempDir(dirs)
    const dist = join(dir, 'dist')
    mkdirSync(dist)
    writeFileSync(join(dist, 'index.html'), '<!doctype html><title>InterlinkSwap</title>')
    const app = createApp({ dataPath: join(dir, 'desk.json'), distDir: dist })
    const page = await app.request('http://127.0.0.1/gate/intlink-owner', { headers: { 'accept-language': 'vi,en;q=0.2' } })
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toContain('text/html')
    expect(await page.text()).toContain('InterlinkSwap')
    expect(page.headers.get('x-frame-options')).toBe('DENY')
    expect(cookiePair(page, 'intlink_lang_hint')).toContain('intlink_lang_hint=vi')
    const missing = await app.request('http://127.0.0.1/api/missing')
    expect(missing.status).toBe(404)
    expect(await missing.json()).toEqual({ error: 'Not found.' })
  })
})

function tempDir(dirs: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'intlinkswap-'))
  dirs.push(dir)
  return dir
}

function fresh(dirs: string[]): string {
  return join(tempDir(dirs), 'desk.json')
}

function cookiePair(response: Response, name: string): string {
  const rows = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [response.headers.get('set-cookie') ?? '']
  return rows.find((row) => row.startsWith(`${name}=`)) ?? ''
}
