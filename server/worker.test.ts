// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getAddress } from 'viem'
import { memoryKv } from './kv.ts'
import worker, { type WorkerEnv } from './worker.ts'

const access = 'worker-unit-access'
const ownerUsdt = getAddress('0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')
const ownerItlg = getAddress('0xcccccccccccccccccccccccccccccccccccccccc')
const userItlg = getAddress('0x1111111111111111111111111111111111111111')
const userUsdt = getAddress('0x3333333333333333333333333333333333333333')

describe('Cloudflare Workers desk', () => {
  it('keeps owner settings in KV and hides receiving addresses', async () => {
    const env = fakeEnv()
    const open = await worker.fetch(new Request('http://127.0.0.1/api/owner/settings'), env)
    expect(open.status).toBe(401)
    expect(open.headers.get('x-content-type-options')).toBe('nosniff')
    expect(open.headers.get('x-frame-options')).toBe('DENY')

    const setup = await worker.fetch(
      new Request('http://127.0.0.1/api/auth/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: access }),
      }),
      env,
    )
    expect(setup.status).toBe(200)
    const cookie = cookiePair(setup, 'intlink_owner').split(';')[0] ?? ''
    expect(cookie).toMatch(/intlink_owner=/)

    const again = await worker.fetch(
      new Request('http://127.0.0.1/api/auth/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ password: 'another-pass' }),
      }),
      env,
    )
    expect(again.status).toBe(409)

    const saved = await worker.fetch(
      new Request('http://127.0.0.1/api/owner/settings', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ rateUsdtPerItlg: '0.75', usdtAddress: ownerUsdt, itlgAddress: ownerItlg, itlgContract: '' }),
      }),
      env,
    )
    expect(saved.status).toBe(200)

    const config = await worker.fetch(new Request('http://127.0.0.1/api/public-config'), env)
    const published = (await config.json()) as { rateUsdtPerItlg: string; ready: boolean; hasItlgContract: boolean }
    expect(Object.keys(published).sort()).toEqual(['hasItlgContract', 'rateUsdtPerItlg', 'ready'])
    expect(published).toEqual({ rateUsdtPerItlg: '0.75', ready: true, hasItlgContract: false })
    const publishedText = JSON.stringify(published).toLowerCase()
    expect(publishedText).not.toContain(ownerUsdt.toLowerCase())
    expect(publishedText).not.toContain(ownerItlg.toLowerCase())

    const receive = await worker.fetch(new Request('http://127.0.0.1/api/itlg-receive'), env)
    expect(receive.status).toBe(200)
    const receiveBody = (await receive.json()) as { ready: boolean }
    expect(receiveBody).toEqual({ ready: true })
    const receiveText = JSON.stringify(receiveBody).toLowerCase()
    expect(receiveText).not.toContain(ownerUsdt.toLowerCase())
    expect(receiveText).not.toContain(ownerItlg.toLowerCase())

    const login = await worker.fetch(
      new Request('http://127.0.0.1/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: access }),
      }),
      env,
    )
    expect(login.status).toBe(200)
    const loginCookie = cookiePair(login, 'intlink_owner').split(';')[0] ?? ''

    const created = await worker.fetch(
      new Request('http://127.0.0.1/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ direction: 'itlg-to-usdt', amount: '100', userItlg, userUsdt }),
      }),
      env,
    )
    expect(created.status).toBe(201)
    const createdBody = (await created.json()) as { order: { id: string; amountOut: string; userReceive: string } }
    expect(createdBody.order.amountOut).toBe('75.00')
    expect(createdBody.order.userReceive).toBe(userUsdt)
    const orderBody = JSON.stringify(createdBody).toLowerCase()
    expect(orderBody).not.toContain(ownerUsdt.toLowerCase())
    expect(orderBody).not.toContain(ownerItlg.toLowerCase())

    const patched = await worker.fetch(
      new Request(`http://127.0.0.1/api/owner/orders/${createdBody.order.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: loginCookie },
        body: JSON.stringify({ status: 'done' }),
      }),
      env,
    )
    expect(patched.status).toBe(200)
    expect(((await patched.json()) as { order: { status: string } }).order.status).toBe('done')

    const listed = await worker.fetch(new Request('http://127.0.0.1/api/owner/orders', { headers: { cookie: loginCookie } }), env)
    expect(listed.status).toBe(200)
    expect(((await listed.json()) as { orders: { status: string }[] }).orders[0]?.status).toBe('done')

    const page = await worker.fetch(new Request('http://127.0.0.1/gate/intlink-owner'), env)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('InterlinkSwap')
    expect(page.headers.get('content-type')).toContain('text/html')
  })
})

function fakeEnv(): WorkerEnv {
  return {
    DESK: memoryKv(),
    ASSETS: {
      async fetch() {
        return new Response('<!doctype html><title>InterlinkSwap</title>', { headers: { 'content-type': 'text/html; charset=utf-8' } })
      },
    },
  }
}

function cookiePair(response: Response, name: string): string {
  const rows = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [response.headers.get('set-cookie') ?? '']
  return rows.find((row) => row.startsWith(`${name}=`)) ?? ''
}
