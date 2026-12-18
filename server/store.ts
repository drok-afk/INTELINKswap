import { randomBytes } from 'node:crypto'
import { getAddress, type Address } from 'viem'
import { parseTokenAmount } from '../src/lib/format.ts'
import { DEFAULT_RATE, formatRate, parseRate, quoteAtRate } from '../src/lib/rate.ts'
import { SECRET_ERROR, classifyAddressInput, looksLikeSecret } from '../src/lib/validation.ts'
import {
  NODE_SCRYPT,
  deriveEnvRecord,
  hashPassword,
  parseAccessHash,
  verifyPassword,
  type AccessRecord,
  type ScryptParams,
} from './password.ts'

export const USDT_BEP20 = getAddress('0x55d398326f99059fF775485246999027B3197955')
const DESK_SCALE = 8

export type DeskDirection = 'itlg-to-usdt' | 'usdt-to-itlg'
export type OrderStatus = 'pending' | 'done' | 'cancelled'

export type PublicOrder = {
  id: string
  direction: DeskDirection
  amountIn: string
  amountOut: string
  rateUsdtPerItlg: string
  paySymbol: 'ITLG' | 'USDT'
  receiveSymbol: 'ITLG' | 'USDT'
  userReceive: string
  txHash: string
  status: OrderStatus
  createdAt: number
}

export type OwnerOrder = PublicOrder & { userItlg: string; userUsdt: string }

export type PublicConfig = { rateUsdtPerItlg: string; ready: boolean; hasItlgContract: boolean }

export type OwnerSettings = {
  rateUsdtPerItlg: string
  usdtAddress: string
  itlgAddress: string
  itlgContract: string
}

export type DeskState = {
  access: AccessRecord | null
  sessionSecret: string
  rateUsdtPerItlg: string
  usdtAddress: string
  itlgAddress: string
  itlgContract: string
  orders: OwnerOrder[]
}

export type DeskEnv = {
  OWNER_ACCESS_CODE?: string | undefined
  OWNER_ACCESS_CODE_HASH?: string | undefined
  SESSION_SECRET?: string | undefined
}

export interface DeskBackend {
  load(): Promise<unknown>
  save(state: DeskState): Promise<void>
}

type Failure = { ok: false; status: 400 | 401 | 409; error: string }
type Success<T> = { ok: true; value: T }

function emptyState(): DeskState {
  return {
    access: null,
    sessionSecret: randomBytes(32).toString('base64url'),
    rateUsdtPerItlg: DEFAULT_RATE,
    usdtAddress: '',
    itlgAddress: '',
    itlgContract: '',
    orders: [],
  }
}

function formatAmount(amount: bigint): string {
  const base = 10n ** BigInt(DESK_SCALE)
  const whole = amount / base
  const fraction = (amount % base).toString().padStart(DESK_SCALE, '0').replace(/0+$/, '')
  const digits = fraction.length < 2 ? fraction.padEnd(2, '0') : fraction
  return `${whole.toString()}.${digits}`
}

export function acceptablePassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 4 && value.length <= 128 && !/[\u0000-\u001F\u007F]/.test(value)
}

function publicAddress(value: unknown): Address | null {
  if (typeof value !== 'string') return null
  const parsed = classifyAddressInput(value)
  return parsed.ok ? parsed.address : null
}

function optionalAddress(value: unknown): { ok: true; address: string } | { ok: false } {
  if (value === undefined || value === null || value === '') return { ok: true, address: '' }
  if (typeof value !== 'string' || !value.trim()) return { ok: true, address: '' }
  const address = publicAddress(value)
  return address ? { ok: true, address } : { ok: false }
}

function txHashOf(value: unknown): { ok: true; hash: string } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') return { ok: true, hash: '' }
  if (typeof value !== 'string') return { ok: false, error: 'Enter a transaction hash or leave it blank.' }
  const text = value.trim()
  if (!text) return { ok: true, hash: '' }
  if (/^[a-fA-F0-9]{64}$/.test(text) || /^(0x)?[a-fA-F0-9]{128}$/.test(text) || looksLikeSecret(text)) {
    return { ok: false, error: SECRET_ERROR }
  }
  if (!/^0x[a-fA-F0-9]{64}$/.test(text)) return { ok: false, error: 'Enter a transaction hash or leave it blank.' }
  return { ok: true, hash: text.toLowerCase() }
}

function directionOf(value: unknown): DeskDirection | null {
  return value === 'itlg-to-usdt' || value === 'usdt-to-itlg' ? value : null
}

function toPublic(order: OwnerOrder): PublicOrder {
  return {
    id: order.id,
    direction: order.direction,
    amountIn: order.amountIn,
    amountOut: order.amountOut,
    rateUsdtPerItlg: order.rateUsdtPerItlg,
    paySymbol: order.paySymbol,
    receiveSymbol: order.receiveSymbol,
    userReceive: order.userReceive,
    txHash: order.txHash,
    status: order.status,
    createdAt: order.createdAt,
  }
}

function isOrder(value: unknown): value is OwnerOrder {
  if (!value || typeof value !== 'object') return false
  const order = value as Partial<OwnerOrder>
  return typeof order.id === 'string' && (order.direction === 'itlg-to-usdt' || order.direction === 'usdt-to-itlg') && typeof order.userReceive === 'string'
}

function isAccess(value: unknown): value is AccessRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<AccessRecord>
  return typeof record.salt === 'string' && typeof record.hash === 'string' && typeof record.N === 'number'
}

function normalize(value: unknown): DeskState | null {
  if (!value || typeof value !== 'object') return null
  const parsed = value as Partial<DeskState>
  const base = emptyState()
  return {
    access: isAccess(parsed.access) ? parsed.access : null,
    sessionSecret: typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 16 ? parsed.sessionSecret : base.sessionSecret,
    rateUsdtPerItlg: typeof parsed.rateUsdtPerItlg === 'string' && parseRate(parsed.rateUsdtPerItlg) ? formatRate(parsed.rateUsdtPerItlg) : DEFAULT_RATE,
    usdtAddress: publicAddress(parsed.usdtAddress) ?? '',
    itlgAddress: publicAddress(parsed.itlgAddress) ?? '',
    itlgContract: publicAddress(parsed.itlgContract) ?? '',
    orders: Array.isArray(parsed.orders) ? parsed.orders.filter(isOrder).slice(0, 200) : [],
  }
}

export class DeskStore {
  private cached: DeskState | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private envHash: AccessRecord | null
  private envCode: string | null
  private envDerived: AccessRecord | null = null
  private hashLocked: boolean

  private backend: DeskBackend
  private env: DeskEnv
  private scrypt: ScryptParams

  constructor(backend: DeskBackend, env: DeskEnv = {}, scrypt: ScryptParams = NODE_SCRYPT) {
    this.backend = backend
    this.env = env
    this.scrypt = scrypt
    this.envHash = parseAccessHash(env.OWNER_ACCESS_CODE_HASH)
    this.hashLocked = Boolean(env.OWNER_ACCESS_CODE_HASH) && this.envHash === null
    this.envCode = env.OWNER_ACCESS_CODE && env.OWNER_ACCESS_CODE.length > 0 ? env.OWNER_ACCESS_CODE : null
  }

  /** Drop the in-memory copy so the next call reads durable storage again. */
  reload(): void {
    this.cached = null
    this.envDerived = null
  }

  async sessionSecret(): Promise<string> {
    const state = await this.loaded()
    return state.sessionSecret
  }

  async setupRequired(): Promise<boolean> {
    const state = await this.loaded()
    return !this.hashLocked && this.envHash === null && this.envCode === null && state.access === null
  }

  async setup(password: unknown): Promise<Failure | Success<true>> {
    return this.enqueue(async () => {
      const state = await this.loaded()
      if (!(await this.setupRequired())) return { ok: false, status: 409 as const, error: 'Setup is already complete.' }
      if (!acceptablePassword(password)) return { ok: false, status: 400 as const, error: 'Choose a password between 4 and 128 characters.' }
      await this.commit({ ...state, access: hashPassword(password, this.scrypt) })
      return { ok: true as const, value: true as const }
    })
  }

  async login(password: unknown): Promise<Failure | Success<true>> {
    return this.enqueue(async () => {
      if (this.hashLocked || !acceptablePassword(password)) return { ok: false, status: 401 as const, error: 'The password is not valid.' }
      const record = await this.accessRecord()
      if (!record || !verifyPassword(password, record)) return { ok: false, status: 401 as const, error: 'The password is not valid.' }
      return { ok: true as const, value: true as const }
    })
  }

  async publicConfig(): Promise<PublicConfig> {
    const state = await this.loaded()
    return {
      rateUsdtPerItlg: formatRate(state.rateUsdtPerItlg),
      ready: this.ready(state),
      hasItlgContract: publicAddress(state.itlgContract) !== null,
    }
  }

  async settings(): Promise<OwnerSettings> {
    const state = await this.loaded()
    return {
      rateUsdtPerItlg: formatRate(state.rateUsdtPerItlg),
      usdtAddress: state.usdtAddress,
      itlgAddress: state.itlgAddress,
      itlgContract: state.itlgContract,
    }
  }

  async saveSettings(input: unknown): Promise<Failure | Success<OwnerSettings>> {
    return this.enqueue(async () => {
      const state = await this.loaded()
      if (!input || typeof input !== 'object') return { ok: false, status: 400 as const, error: 'Settings were not readable.' }
      const body = input as Record<string, unknown>
      if (looksLikeSecret(String(body.rateUsdtPerItlg ?? '')) || looksLikeSecret(String(body.usdtAddress ?? '')) || looksLikeSecret(String(body.itlgAddress ?? '')) || looksLikeSecret(String(body.itlgContract ?? ''))) {
        return { ok: false, status: 400 as const, error: SECRET_ERROR }
      }
      const rate = typeof body.rateUsdtPerItlg === 'string' ? parseRate(body.rateUsdtPerItlg) : null
      if (rate === null || typeof body.rateUsdtPerItlg !== 'string') {
        return { ok: false, status: 400 as const, error: 'Enter a positive rate with at most 8 decimal places.' }
      }
      const usdt = publicAddress(body.usdtAddress)
      if (!usdt) return { ok: false, status: 400 as const, error: 'Enter the public USDT (BEP20) receiving address.' }
      const itlgRaw = typeof body.itlgAddress === 'string' ? body.itlgAddress.trim() : ''
      const itlg = itlgRaw ? publicAddress(itlgRaw) : ''
      if (itlgRaw && !itlg) return { ok: false, status: 400 as const, error: 'Enter a public ITLG receiving address, or leave it blank.' }
      const contractRaw = typeof body.itlgContract === 'string' ? body.itlgContract.trim() : ''
      const contract = contractRaw ? publicAddress(contractRaw) : null
      if (contractRaw && !contract) return { ok: false, status: 400 as const, error: 'Enter a public ITLG token contract, or leave it blank.' }
      const next = {
        ...state,
        rateUsdtPerItlg: formatRate(body.rateUsdtPerItlg),
        usdtAddress: usdt,
        itlgAddress: itlg || '',
        itlgContract: contract ?? '',
      }
      await this.commit(next)
      return { ok: true as const, value: await this.settings() }
    })
  }

  async createOrder(input: unknown): Promise<Failure | Success<PublicOrder>> {
    return this.enqueue(async () => {
      const state = await this.loaded()
      if (!this.ready(state)) return { ok: false, status: 409 as const, error: 'The desk is not open yet.' }
      if (!input || typeof input !== 'object') return { ok: false, status: 400 as const, error: 'The order was not readable.' }
      const body = input as Record<string, unknown>
      const direction = directionOf(body.direction)
      if (!direction) return { ok: false, status: 400 as const, error: 'Choose ITLG to USDT or USDT to ITLG.' }
      if (direction === 'itlg-to-usdt' && !publicAddress(state.itlgAddress)) {
        return { ok: false, status: 409 as const, error: 'The desk is not ready for ITLG.' }
      }
      if (typeof body.amount !== 'string') return { ok: false, status: 400 as const, error: 'Enter an amount.' }
      if (looksLikeSecret(body.amount)) return { ok: false, status: 400 as const, error: SECRET_ERROR }
      const amount = parseTokenAmount(body.amount, DESK_SCALE)
      if (amount === null || amount <= 0n) return { ok: false, status: 400 as const, error: 'Enter an amount greater than zero.' }
      let payout: bigint
      try {
        payout = quoteAtRate(direction, amount, state.rateUsdtPerItlg)
      } catch {
        return { ok: false, status: 400 as const, error: 'The rate is not available.' }
      }
      if (payout <= 0n) return { ok: false, status: 400 as const, error: 'That amount is too small for this rate.' }
      const walletAddress = optionalAddress(body.walletAddress)
      const postedItlg = optionalAddress(body.userItlg)
      const postedUsdt = optionalAddress(body.userUsdt)
      if (!walletAddress.ok || !postedItlg.ok || !postedUsdt.ok) {
        return { ok: false, status: 400 as const, error: 'Connect the InterLink wallet and use its public address.' }
      }
      const userUsdt = postedUsdt.address || walletAddress.address
      const userItlg = postedItlg.address || walletAddress.address
      if (!userUsdt) return { ok: false, status: 400 as const, error: 'Connect the InterLink wallet before recording the order.' }
      const hash = txHashOf(body.txHash)
      if (!hash.ok) return { ok: false, status: 400 as const, error: hash.error }
      const symbols = direction === 'itlg-to-usdt' ? { pay: 'ITLG' as const, receive: 'USDT' as const } : { pay: 'USDT' as const, receive: 'ITLG' as const }
      const order: OwnerOrder = {
        id: `ILS-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`,
        direction,
        amountIn: formatAmount(amount),
        amountOut: formatAmount(payout),
        rateUsdtPerItlg: formatRate(state.rateUsdtPerItlg),
        paySymbol: symbols.pay,
        receiveSymbol: symbols.receive,
        userReceive: symbols.receive === 'USDT' ? userUsdt : userItlg || userUsdt,
        userItlg,
        userUsdt,
        txHash: hash.hash,
        status: 'pending',
        createdAt: Date.now(),
      }
      await this.commit({ ...state, orders: [order, ...state.orders].slice(0, 200) })
      return { ok: true as const, value: toPublic(order) }
    })
  }

  async orders(): Promise<OwnerOrder[]> {
    const state = await this.loaded()
    return state.orders.map((order) => ({ ...order }))
  }

  async setStatus(id: string, status: unknown): Promise<Failure | Success<OwnerOrder>> {
    return this.enqueue(async () => {
      const state = await this.loaded()
      if (status !== 'done' && status !== 'cancelled' && status !== 'pending') {
        return { ok: false, status: 400 as const, error: 'Choose a status of pending, done, or cancelled.' }
      }
      const index = state.orders.findIndex((order) => order.id === id)
      const current = state.orders[index]
      if (!current) return { ok: false, status: 400 as const, error: 'That order was not found.' }
      const next: OwnerOrder = { ...current, status }
      const orders = state.orders.slice()
      orders[index] = next
      await this.commit({ ...state, orders })
      return { ok: true as const, value: next }
    })
  }

  async itlgReceive(): Promise<Failure | Success<{ ready: true }>> {
    const state = await this.loaded()
    const address = publicAddress(state.itlgAddress)
    if (!address) return { ok: false, status: 409, error: 'The desk is not ready for ITLG.' }
    return { ok: true, value: { ready: true } }
  }

  async swapTarget(direction: DeskDirection): Promise<Failure | Success<{ to: Address; token: Address }>> {
    const state = await this.loaded()
    if (!this.ready(state)) return { ok: false, status: 409, error: 'The desk is not open yet.' }
    if (direction === 'usdt-to-itlg') {
      const to = publicAddress(state.usdtAddress)
      if (!to) return { ok: false, status: 409, error: 'The desk is not open yet.' }
      return { ok: true, value: { to, token: USDT_BEP20 } }
    }
    const to = publicAddress(state.itlgAddress)
    const token = publicAddress(state.itlgContract)
    if (!to || !token) return { ok: false, status: 409, error: 'ITLG is recorded as an order until a token contract is set.' }
    return { ok: true, value: { to, token } }
  }

  private ready(state: DeskState): boolean {
    return parseRate(state.rateUsdtPerItlg) !== null && publicAddress(state.usdtAddress) !== null
  }

  private async accessRecord(): Promise<AccessRecord | null> {
    if (this.envHash) return this.envHash
    if (this.envCode) {
      if (this.envDerived) return this.envDerived
      const state = await this.loaded()
      this.envDerived = deriveEnvRecord(this.envCode, state.sessionSecret, this.scrypt)
      return this.envDerived
    }
    const state = await this.loaded()
    return state.access
  }

  private async loaded(): Promise<DeskState> {
    if (this.cached) return this.cached
    const raw = await this.backend.load()
    const record = raw && typeof raw === 'object' ? (raw as Partial<DeskState>) : null
    const storedSecret = typeof record?.sessionSecret === 'string' && record.sessionSecret.length >= 16
    const stored = normalize(raw) ?? emptyState()
    const envSecret = this.env.SESSION_SECRET && this.env.SESSION_SECRET.length >= 16 ? this.env.SESSION_SECRET : null
    if (envSecret) stored.sessionSecret = envSecret
    this.cached = stored
    // Persist a generated cookie secret once. A read must not rewrite KV on every request.
    if (!storedSecret && !envSecret) await this.backend.save(stored)
    return stored
  }

  private async commit(state: DeskState): Promise<void> {
    this.cached = state
    await this.backend.save(state)
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn)
    this.queue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }
}
