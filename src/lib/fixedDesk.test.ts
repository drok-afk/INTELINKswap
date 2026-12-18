import { getAddress } from 'viem'
import { beforeEach, describe, expect, it } from 'vitest'
import { quoteAtRate } from './rate'
import {
  DESK_STATUS_LABEL,
  RATE_TEXT,
  buildDeskOrder,
  formatDeskAmount,
  loadOwnerWallets,
  ownerDestination,
  parseDeskAmount,
  quoteDesk,
  resolveOwnerWallets,
  saveDeskOrders,
  saveOwnerWallets,
  loadDeskOrders,
  userReceiveAddress,
} from './fixedDesk'
import { SECRET_ERROR } from './validation'

const ITLG = getAddress('0x1111111111111111111111111111111111111111')
const USDT_USER = getAddress('0x3333333333333333333333333333333333333333')
const OWNER_ITLG = getAddress('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
const OWNER_USDT = getAddress('0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')

describe('fixed ITLG USDT desk', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('prices both directions at 1 ITLG = 0.50 USDT', () => {
    expect(RATE_TEXT).toBe('1 ITLG = 0.50 USDT (Harga tetap)')
    expect(formatDeskAmount(quoteDesk('itlg-to-usdt', parseDeskAmount('100')!))).toBe('50.00')
    expect(formatDeskAmount(quoteDesk('itlg-to-usdt', parseDeskAmount('1')!))).toBe('0.50')
    expect(formatDeskAmount(quoteDesk('usdt-to-itlg', parseDeskAmount('50')!))).toBe('100.00')
    expect(formatDeskAmount(quoteDesk('usdt-to-itlg', parseDeskAmount('1')!))).toBe('2.00')
    expect(formatDeskAmount(quoteAtRate('itlg-to-usdt', parseDeskAmount('100')!, '0.75'))).toBe('75.00')
    expect(formatDeskAmount(quoteAtRate('usdt-to-itlg', parseDeskAmount('3')!, '0.75'))).toBe('4.00')
  })

  it('routes each direction to the matching owner wallet', () => {
    const fromEnv = resolveOwnerWallets({ itlg: OWNER_ITLG, usdt: 'unset' }, null)
    expect(fromEnv.itlgSource).toBe('env')
    expect(fromEnv.usdtSource).toBe('unset')
    expect(ownerDestination('itlg-to-usdt', fromEnv)).toBe(OWNER_ITLG)
    expect(ownerDestination('usdt-to-itlg', fromEnv)).toBeNull()

    const saved = saveOwnerWallets(OWNER_ITLG, OWNER_USDT)
    expect(saved.ok).toBe(true)
    const loaded = loadOwnerWallets()
    expect(loaded.itlgSource).toBe('local')
    expect(loaded.usdtSource).toBe('local')
    expect(ownerDestination('itlg-to-usdt', loaded)).toBe(OWNER_ITLG)
    expect(ownerDestination('usdt-to-itlg', loaded)).toBe(OWNER_USDT)

    const placeholder = resolveOwnerWallets({ itlg: '0xYOUR_ITLG_WALLET', usdt: 'placeholder' }, null)
    expect(placeholder.itlg).toBeNull()
    expect(placeholder.usdt).toBeNull()
  })

  it('builds a Sedang diproses order and rejects secrets', () => {
    const created = buildDeskOrder({
      direction: 'itlg-to-usdt',
      amountText: '100',
      userItlg: ITLG,
      userUsdt: USDT_USER,
      ownerItlg: OWNER_ITLG,
      ownerUsdt: OWNER_USDT,
      txHash: '',
      now: 1_700_000_000_000,
      id: 'ILS-TEST',
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return
    expect(created.order.status).toBe('pending')
    expect(DESK_STATUS_LABEL).toBe('Sedang diproses')
    expect(created.order.amountIn).toBe('100.00')
    expect(created.order.amountOut).toBe('50.00')
    expect(created.order.paySymbol).toBe('ITLG')
    expect(created.order.receiveSymbol).toBe('USDT')
    expect(created.order.ownerDestination).toBe(OWNER_ITLG)
    expect(userReceiveAddress(created.order)).toBe(USDT_USER)

    const reverse = buildDeskOrder({
      direction: 'usdt-to-itlg',
      amountText: '50',
      userItlg: ITLG,
      userUsdt: USDT_USER,
      ownerItlg: OWNER_ITLG,
      ownerUsdt: OWNER_USDT,
      txHash: `0x${'ab'.repeat(32)}`,
      id: 'ILS-REV',
    })
    expect(reverse.ok).toBe(true)
    if (!reverse.ok) return
    expect(reverse.order.amountOut).toBe('100.00')
    expect(reverse.order.ownerDestination).toBe(OWNER_USDT)
    expect(userReceiveAddress(reverse.order)).toBe(ITLG)

    saveDeskOrders([created.order, reverse.order])
    expect(loadDeskOrders().map((order) => order.id)).toEqual(['ILS-TEST', 'ILS-REV'])

    const bareKey = buildDeskOrder({
      direction: 'itlg-to-usdt',
      amountText: '1',
      userItlg: ITLG,
      userUsdt: USDT_USER,
      ownerItlg: OWNER_ITLG,
      ownerUsdt: OWNER_USDT,
      txHash: 'ab'.repeat(32),
    })
    expect(bareKey.ok).toBe(false)
    if (bareKey.ok) return
    expect(bareKey.error).toBe(SECRET_ERROR)

    const secret = buildDeskOrder({
      direction: 'itlg-to-usdt',
      amountText: '1',
      userItlg: `0x${'cd'.repeat(32)}`,
      userUsdt: USDT_USER,
      ownerItlg: OWNER_ITLG,
      ownerUsdt: OWNER_USDT,
      txHash: '',
    })
    expect(secret.ok).toBe(false)
    if (secret.ok) return
    expect(secret.error).toBe(SECRET_ERROR)

    const missingOwner = buildDeskOrder({
      direction: 'usdt-to-itlg',
      amountText: '1',
      userItlg: ITLG,
      userUsdt: USDT_USER,
      ownerItlg: OWNER_ITLG,
      ownerUsdt: null,
      txHash: '',
    })
    expect(missingOwner.ok).toBe(false)
  })
})
