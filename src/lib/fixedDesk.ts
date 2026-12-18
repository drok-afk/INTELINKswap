import type { Address } from 'viem'
import { parseTokenAmount } from './format'
import { DEFAULT_RATE, quoteAtRate } from './rate'
import { SECRET_ERROR, classifyAddressInput, looksLikeSecret } from './validation'

/** Human amounts on the desk are exact to 8 decimal places. */
export const DESK_SCALE = 8

/** 1 ITLG = 0.50 USDT, so USDT out = ITLG in * 1 / 2. */
export const ITLG_TO_USDT_NUMERATOR = 1n
export const ITLG_TO_USDT_DENOMINATOR = 2n

export const RATE_TEXT = '1 ITLG = 0.50 USDT (Harga tetap)'
export const INVERSE_RATE_TEXT = '1 USDT = 2.00 ITLG'
export const DESK_STATUS = 'pending' as const
export const DESK_STATUS_LABEL = 'Sedang diproses'

export type DeskDirection = 'itlg-to-usdt' | 'usdt-to-itlg'
export type DeskStatus = typeof DESK_STATUS
export type WalletSource = 'local' | 'env' | 'unset'

export type OwnerBook = {
  itlg: Address | null
  usdt: Address | null
  itlgSource: WalletSource
  usdtSource: WalletSource
}

export type DeskOrder = {
  id: string
  direction: DeskDirection
  amountIn: string
  amountOut: string
  paySymbol: 'ITLG' | 'USDT'
  receiveSymbol: 'USDT' | 'ITLG'
  userItlg: Address
  userUsdt: Address
  ownerDestination: Address
  txHash: string
  status: DeskStatus
  createdAt: number
}

const OWNER_KEY = 'intlinkswap.ownerWallets.v1'
const ORDER_KEY = 'intlinkswap.deskOrders.v1'
const ORDER_LIMIT = 50

export function parseDeskAmount(input: string): bigint | null {
  return parseTokenAmount(input, DESK_SCALE)
}

export function quoteDesk(direction: DeskDirection, amountIn: bigint): bigint {
  return quoteAtRate(direction, amountIn, DEFAULT_RATE)
}

export function formatDeskAmount(amount: bigint): string {
  const negative = amount < 0n
  const value = negative ? -amount : amount
  const base = 10n ** BigInt(DESK_SCALE)
  const whole = value / base
  const fraction = (value % base).toString().padStart(DESK_SCALE, '0').replace(/0+$/, '')
  const digits = fraction.length < 2 ? fraction.padEnd(2, '0') : fraction
  return `${negative ? '-' : ''}${whole.toString()}.${digits}`
}

export function directionSymbols(direction: DeskDirection): { pay: 'ITLG' | 'USDT'; receive: 'USDT' | 'ITLG' } {
  if (direction === 'itlg-to-usdt') return { pay: 'ITLG', receive: 'USDT' }
  return { pay: 'USDT', receive: 'ITLG' }
}

export function directionLabel(direction: DeskDirection): string {
  const symbols = directionSymbols(direction)
  return `${symbols.pay} → ${symbols.receive}`
}

export function ownerDestination(
  direction: DeskDirection,
  book: { itlg: Address | null; usdt: Address | null },
): Address | null {
  return direction === 'itlg-to-usdt' ? book.itlg : book.usdt
}

export function ownerDestinationLabel(direction: DeskDirection): string {
  return direction === 'itlg-to-usdt'
    ? 'Alamat Dompet ITLG / InterLink Pemilik'
    : 'Alamat Dompet USDT (BEP20) Pemilik'
}

function parseConfiguredAddress(raw: unknown): Address | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value) return null
  if (/your|paste|placeholder|changeme|unset/i.test(value)) return null
  const parsed = classifyAddressInput(value)
  return parsed.ok ? parsed.address : null
}

export function resolveOwnerWallets(
  env: { itlg?: string | undefined; usdt?: string | undefined },
  stored: unknown,
): OwnerBook {
  const envItlg = parseConfiguredAddress(env.itlg)
  const envUsdt = parseConfiguredAddress(env.usdt)
  const record = stored && typeof stored === 'object' ? (stored as { itlg?: unknown; usdt?: unknown }) : null
  if (!record) {
    return {
      itlg: envItlg,
      usdt: envUsdt,
      itlgSource: envItlg ? 'env' : 'unset',
      usdtSource: envUsdt ? 'env' : 'unset',
    }
  }
  return {
    itlg: parseConfiguredAddress(record.itlg),
    usdt: parseConfiguredAddress(record.usdt),
    itlgSource: parseConfiguredAddress(record.itlg) ? 'local' : 'unset',
    usdtSource: parseConfiguredAddress(record.usdt) ? 'local' : 'unset',
  }
}

function readStoredOwners(): unknown {
  try {
    const raw = localStorage.getItem(OWNER_KEY)
    if (!raw) return null
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export function loadOwnerWallets(): OwnerBook {
  return resolveOwnerWallets({}, readStoredOwners())
}

export function saveOwnerWallets(itlg: string, usdt: string): { ok: true; book: OwnerBook } | { ok: false; error: string } {
  if (looksLikeSecret(itlg) || looksLikeSecret(usdt)) {
    return { ok: false, error: SECRET_ERROR }
  }
  const nextItlg = itlg.trim() ? parseConfiguredAddress(itlg) : null
  const nextUsdt = usdt.trim() ? parseConfiguredAddress(usdt) : null
  if (itlg.trim() && !nextItlg) {
    return { ok: false, error: 'Enter a public ITLG / InterLink address: 0x followed by 40 hex characters.' }
  }
  if (usdt.trim() && !nextUsdt) {
    return { ok: false, error: 'Enter a public USDT (BEP20) address: 0x followed by 40 hex characters.' }
  }
  localStorage.setItem(OWNER_KEY, JSON.stringify({ itlg: nextItlg, usdt: nextUsdt }))
  return { ok: true, book: loadOwnerWallets() }
}

export function classifyTxHash(input: string): { ok: true; hash: string } | { ok: false; reason: 'secret' | 'invalid' } {
  const value = input.trim()
  if (!value) return { ok: true, hash: '' }
  // A bare 64-hex string is a private key. A 0x transaction hash has the same body, so only the
  // explicit 0x form is accepted, and only in this field.
  if (/^[a-fA-F0-9]{64}$/.test(value) || /^(0x)?[a-fA-F0-9]{128}$/.test(value)) return { ok: false, reason: 'secret' }
  const words = value.toLowerCase().split(/[\s,]+/).filter(Boolean)
  if (words.length >= 12 && words.length <= 24 && words.every((word) => /^[a-z]+$/.test(word))) return { ok: false, reason: 'secret' }
  if (/ciphertext/i.test(value) && /kdf/i.test(value)) return { ok: false, reason: 'secret' }
  if (/^0x[a-fA-F0-9]{64}$/.test(value)) return { ok: true, hash: value.toLowerCase() }
  return { ok: false, reason: 'invalid' }
}

export function createOrderId(now = Date.now()): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = new Uint8Array(4)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes)
  else bytes.set([now & 255, (now >> 8) & 255, (now >> 16) & 255, (now >> 24) & 255])
  let tail = ''
  for (const byte of bytes) tail += alphabet[byte % alphabet.length]
  return `ILS-${now.toString(36).toUpperCase()}-${tail}`
}

export function buildDeskOrder(input: {
  direction: DeskDirection
  amountText: string
  userItlg: string
  userUsdt: string
  ownerItlg: Address | null
  ownerUsdt: Address | null
  txHash: string
  now?: number
  id?: string
}): { ok: true; order: DeskOrder } | { ok: false; error: string } {
  if (looksLikeSecret(input.amountText) || looksLikeSecret(input.userItlg) || looksLikeSecret(input.userUsdt)) {
    return { ok: false, error: SECRET_ERROR }
  }
  const amountIn = parseDeskAmount(input.amountText)
  if (amountIn === null) return { ok: false, error: 'Enter a valid amount.' }
  if (amountIn === 0n) return { ok: false, error: 'Enter an amount greater than zero.' }
  const amountOut = quoteDesk(input.direction, amountIn)
  if (amountOut === 0n) return { ok: false, error: 'That amount is below the fixed-rate precision.' }
  const itlg = classifyAddressInput(input.userItlg)
  if (!itlg.ok) {
    return { ok: false, error: itlg.reason === 'secret' ? SECRET_ERROR : 'Enter your public InterLink / ITLG wallet address.' }
  }
  const usdt = classifyAddressInput(input.userUsdt)
  if (!usdt.ok) {
    return { ok: false, error: usdt.reason === 'secret' ? SECRET_ERROR : 'Enter your public USDT (BEP20) wallet address.' }
  }
  const hash = classifyTxHash(input.txHash)
  if (!hash.ok) {
    return {
      ok: false,
      error: hash.reason === 'secret' ? SECRET_ERROR : 'Tx hash must be 0x followed by 64 hex characters, or left blank.',
    }
  }
  const destination = ownerDestination(input.direction, { itlg: input.ownerItlg, usdt: input.ownerUsdt })
  if (!destination) return { ok: false, error: 'The owner receiving wallet for this direction is not set.' }
  const symbols = directionSymbols(input.direction)
  const now = input.now ?? Date.now()
  return {
    ok: true,
    order: {
      id: input.id ?? createOrderId(now),
      direction: input.direction,
      amountIn: formatDeskAmount(amountIn),
      amountOut: formatDeskAmount(amountOut),
      paySymbol: symbols.pay,
      receiveSymbol: symbols.receive,
      userItlg: itlg.address,
      userUsdt: usdt.address,
      ownerDestination: destination,
      txHash: hash.hash,
      status: DESK_STATUS,
      createdAt: now,
    },
  }
}

export function userReceiveAddress(order: Pick<DeskOrder, 'direction' | 'userItlg' | 'userUsdt'>): Address {
  return order.direction === 'itlg-to-usdt' ? order.userUsdt : order.userItlg
}

function isOrder(value: unknown): value is DeskOrder {
  if (!value || typeof value !== 'object') return false
  const order = value as DeskOrder
  return (
    typeof order.id === 'string' &&
    (order.direction === 'itlg-to-usdt' || order.direction === 'usdt-to-itlg') &&
    order.status === DESK_STATUS &&
    typeof order.amountIn === 'string' &&
    typeof order.amountOut === 'string'
  )
}

export function loadDeskOrders(): DeskOrder[] {
  try {
    const raw = localStorage.getItem(ORDER_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isOrder).slice(0, ORDER_LIMIT)
  } catch {
    return []
  }
}

export function saveDeskOrders(orders: DeskOrder[]): void {
  localStorage.setItem(ORDER_KEY, JSON.stringify(orders.slice(0, ORDER_LIMIT)))
}
