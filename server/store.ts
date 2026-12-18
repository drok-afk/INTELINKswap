import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { getAddress, type Address } from 'viem'
import { parseTokenAmount } from '../src/lib/format.ts'
import { DEFAULT_RATE, formatRate, parseRate, quoteAtRate } from '../src/lib/rate.ts'
import { SECRET_ERROR, classifyAddressInput, looksLikeSecret } from '../src/lib/validation.ts'

export const USDT_BEP20 = getAddress('0x55d398326f99059fF775485246999027B3197955')
const DESK_SCALE = 8
const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 32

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

type AccessRecord = { salt: string; hash: string; N: number; r: number; p: number; keylen: number }

type FileState = {
  access: AccessRecord | null
  sessionSecret: string
  rateUsdtPerItlg: string
  usdtAddress: string
  itlgAddress: string
  itlgContract: string
  orders: OwnerOrder[]
}

type Failure = { ok: false; status: 400 | 401 | 409; error: string }
type Success<T> = { ok: true; value: T }

function emptyState(): FileState {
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

function parseAccessHash(raw: string | undefined): AccessRecord | null {
  if (!raw) return null
  const parts = raw.split(':')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return null
  const N = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  const salt = parts[4] ?? ''
  const hash = parts[5] ?? ''
  if (!Number.isInteger(N) || N < 1024 || !Number.isInteger(r) || r < 1 || !Number.isInteger(p) || p < 1) return null
  if (!salt || !hash) return null
  return { salt, hash, N, r, p, keylen: SCRYPT_KEYLEN }
}

function verifyRecord(password: string, record: AccessRecord): boolean {
  const salt = Buffer.from(record.salt, 'base64')
  const expected = Buffer.from(record.hash, 'base64')
  if (salt.length === 0 || expected.length === 0) return false
  const got = scryptSync(password, salt, record.keylen, { N: record.N, r: record.r, p: record.p, maxmem: 128 * 1024 * 1024 })
  if (got.length !== expected.length) return false
  return timingSafeEqual(got, expected)
}

function hashPassword(password: string): AccessRecord {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 128 * 1024 * 1024,
  })
  return {
    salt: salt.toString('base64'),
    hash: hash.toString('base64'),
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    keylen: SCRYPT_KEYLEN,
  }
}

function publicAddress(value: unknown): Address | null {
  if (typeof value !== 'string') return null
  const parsed = classifyAddressInput(value)
  return parsed.ok ? parsed.address : null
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

export class DeskStore {
  private state: FileState
  private queue: Promise<unknown> = Promise.resolve()
  private envHash: AccessRecord | null
  private envCode: string | null
  private envDerived: AccessRecord | null = null
  private hashLocked: boolean
  private dataPath: string

  constructor(
    dataPath: string,
    env: { OWNER_ACCESS_CODE?: string | undefined; OWNER_ACCESS_CODE_HASH?: string | undefined; SESSION_SECRET?: string | undefined } = {},
  ) {
    this.dataPath = dataPath
    this.envHash = parseAccessHash(env.OWNER_ACCESS_CODE_HASH)
    this.hashLocked = Boolean(env.OWNER_ACCESS_CODE_HASH) && this.envHash === null
    this.envCode = env.OWNER_ACCESS_CODE && env.OWNER_ACCESS_CODE.length > 0 ? env.OWNER_ACCESS_CODE : null
    this.state = this.read()
    if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 16) this.state.sessionSecret = env.SESSION_SECRET
    this.persist()
  }

  get sessionSecret(): string {
    return this.state.sessionSecret
  }

  setupRequired(): boolean {
    return !this.hashLocked && this.envHash === null && this.envCode === null && this.state.access === null
  }

  async setup(password: unknown): Promise<Failure | Success<true>> {
    return this.enqueue(() => {
      if (!this.setupRequired()) return { ok: false, status: 409, error: 'Setup is already complete.' }
      if (!acceptablePassword(password)) return { ok: false, status: 400, error: 'Choose a password between 4 and 128 characters.' }
      this.state = { ...this.state, access: hashPassword(password) }
      this.persist()
      return { ok: true, value: true }
    })
  }

  async login(password: unknown): Promise<Failure | Success<true>> {
    return this.enqueue(() => {
      if (this.hashLocked || !acceptablePassword(password)) return { ok: false, status: 401, error: 'The password is not valid.' }
      const record = this.accessRecord()
      if (!record || !verifyRecord(password, record)) return { ok: false, status: 401, error: 'The password is not valid.' }
      return { ok: true, value: true }
    })
  }

  publicConfig(): PublicConfig {
    return {
      rateUsdtPerItlg: formatRate(this.state.rateUsdtPerItlg),
      ready: this.ready(),
      hasItlgContract: publicAddress(this.state.itlgContract) !== null,
    }
  }

  settings(): OwnerSettings {
    return {
      rateUsdtPerItlg: formatRate(this.state.rateUsdtPerItlg),
      usdtAddress: this.state.usdtAddress,
      itlgAddress: this.state.itlgAddress,
      itlgContract: this.state.itlgContract,
    }
  }

  async saveSettings(input: unknown): Promise<Failure | Success<OwnerSettings>> {
    return this.enqueue(() => {
      if (!input || typeof input !== 'object') return { ok: false, status: 400, error: 'Settings were not readable.' }
      const body = input as Record<string, unknown>
      if (looksLikeSecret(String(body.rateUsdtPerItlg ?? '')) || looksLikeSecret(String(body.usdtAddress ?? '')) || looksLikeSecret(String(body.itlgAddress ?? '')) || looksLikeSecret(String(body.itlgContract ?? ''))) {
        return { ok: false, status: 400, error: SECRET_ERROR }
      }
      const rate = typeof body.rateUsdtPerItlg === 'string' ? parseRate(body.rateUsdtPerItlg) : null
      if (rate === null || typeof body.rateUsdtPerItlg !== 'string') {
        return { ok: false, status: 400, error: 'Enter a positive rate with at most 8 decimal places.' }
      }
      const usdt = publicAddress(body.usdtAddress)
      const itlg = publicAddress(body.itlgAddress)
      if (!usdt) return { ok: false, status: 400, error: 'Enter the public USDT (BEP20) receiving address.' }
      if (!itlg) return { ok: false, status: 400, error: 'Enter the public ITLG receiving address.' }
      const contractRaw = typeof body.itlgContract === 'string' ? body.itlgContract.trim() : ''
      const contract = contractRaw ? publicAddress(contractRaw) : null
      if (contractRaw && !contract) return { ok: false, status: 400, error: 'Enter a public ITLG token contract, or leave it blank.' }
      this.state = {
        ...this.state,
        rateUsdtPerItlg: formatRate(body.rateUsdtPerItlg),
        usdtAddress: usdt,
        itlgAddress: itlg,
        itlgContract: contract ?? '',
      }
      this.persist()
      return { ok: true, value: this.settings() }
    })
  }

  async createOrder(input: unknown): Promise<Failure | Success<PublicOrder>> {
    return this.enqueue(() => {
      if (!this.ready()) return { ok: false, status: 409, error: 'The desk is not open yet.' }
      if (!input || typeof input !== 'object') return { ok: false, status: 400, error: 'The order was not readable.' }
      const body = input as Record<string, unknown>
      const direction = directionOf(body.direction)
      if (!direction) return { ok: false, status: 400, error: 'Choose ITLG to USDT or USDT to ITLG.' }
      if (typeof body.amount !== 'string') return { ok: false, status: 400, error: 'Enter an amount.' }
      if (looksLikeSecret(body.amount)) return { ok: false, status: 400, error: SECRET_ERROR }
      const amount = parseTokenAmount(body.amount, DESK_SCALE)
      if (amount === null || amount <= 0n) return { ok: false, status: 400, error: 'Enter an amount greater than zero.' }
      let payout: bigint
      try {
        payout = quoteAtRate(direction, amount, this.state.rateUsdtPerItlg)
      } catch {
        return { ok: false, status: 400, error: 'The rate is not available.' }
      }
      if (payout <= 0n) return { ok: false, status: 400, error: 'That amount is too small for this rate.' }
      const userItlg = publicAddress(body.userItlg)
      const userUsdt = publicAddress(body.userUsdt)
      if (!userItlg || !userUsdt) return { ok: false, status: 400, error: 'Enter the public InterLink / ITLG address and the public USDT address.' }
      const hash = txHashOf(body.txHash)
      if (!hash.ok) return { ok: false, status: 400, error: hash.error }
      const symbols = direction === 'itlg-to-usdt' ? { pay: 'ITLG' as const, receive: 'USDT' as const } : { pay: 'USDT' as const, receive: 'ITLG' as const }
      const order: OwnerOrder = {
        id: `ILS-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`,
        direction,
        amountIn: formatAmount(amount),
        amountOut: formatAmount(payout),
        rateUsdtPerItlg: formatRate(this.state.rateUsdtPerItlg),
        paySymbol: symbols.pay,
        receiveSymbol: symbols.receive,
        userReceive: symbols.receive === 'USDT' ? userUsdt : userItlg,
        userItlg,
        userUsdt,
        txHash: hash.hash,
        status: 'pending',
        createdAt: Date.now(),
      }
      this.state = { ...this.state, orders: [order, ...this.state.orders].slice(0, 200) }
      this.persist()
      return { ok: true, value: toPublic(order) }
    })
  }

  orders(): OwnerOrder[] {
    return this.state.orders.map((order) => ({ ...order }))
  }

  async setStatus(id: string, status: unknown): Promise<Failure | Success<OwnerOrder>> {
    return this.enqueue(() => {
      if (status !== 'done' && status !== 'cancelled' && status !== 'pending') {
        return { ok: false, status: 400, error: 'Choose a status of pending, done, or cancelled.' }
      }
      const index = this.state.orders.findIndex((order) => order.id === id)
      const current = this.state.orders[index]
      if (!current) return { ok: false, status: 400, error: 'That order was not found.' }
      const next: OwnerOrder = { ...current, status }
      const orders = this.state.orders.slice()
      orders[index] = next
      this.state = { ...this.state, orders }
      this.persist()
      return { ok: true, value: next }
    })
  }

  swapTarget(direction: DeskDirection): Failure | Success<{ to: Address; token: Address }> {
    if (!this.ready()) return { ok: false, status: 409, error: 'The desk is not open yet.' }
    if (direction === 'usdt-to-itlg') {
      const to = publicAddress(this.state.usdtAddress)
      if (!to) return { ok: false, status: 409, error: 'The desk is not open yet.' }
      return { ok: true, value: { to, token: USDT_BEP20 } }
    }
    const to = publicAddress(this.state.itlgAddress)
    const token = publicAddress(this.state.itlgContract)
    if (!to || !token) return { ok: false, status: 409, error: 'ITLG is recorded as an order until a token contract is set.' }
    return { ok: true, value: { to, token } }
  }

  private ready(): boolean {
    return parseRate(this.state.rateUsdtPerItlg) !== null && publicAddress(this.state.usdtAddress) !== null && publicAddress(this.state.itlgAddress) !== null
  }

  private accessRecord(): AccessRecord | null {
    if (this.envHash) return this.envHash
    if (this.envCode) {
      if (this.envDerived) return this.envDerived
      const salt = createHash('sha256').update(`intlinkswap-env-salt:${this.state.sessionSecret}`).digest()
      const hash = scryptSync(this.envCode, salt, SCRYPT_KEYLEN, {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: 128 * 1024 * 1024,
      })
      this.envDerived = {
        salt: salt.toString('base64'),
        hash: hash.toString('base64'),
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        keylen: SCRYPT_KEYLEN,
      }
      return this.envDerived
    }
    return this.state.access
  }

  private enqueue<T>(fn: () => T): Promise<T> {
    const run = this.queue.then(fn, fn)
    this.queue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  private read(): FileState {
    try {
      const parsed = JSON.parse(readFileSync(this.dataPath, 'utf8')) as Partial<FileState>
      const base = emptyState()
      return {
        access: parsed.access && typeof parsed.access === 'object' ? parsed.access : null,
        sessionSecret: typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 16 ? parsed.sessionSecret : base.sessionSecret,
        rateUsdtPerItlg: typeof parsed.rateUsdtPerItlg === 'string' && parseRate(parsed.rateUsdtPerItlg) ? formatRate(parsed.rateUsdtPerItlg) : DEFAULT_RATE,
        usdtAddress: publicAddress(parsed.usdtAddress) ?? '',
        itlgAddress: publicAddress(parsed.itlgAddress) ?? '',
        itlgContract: publicAddress(parsed.itlgContract) ?? '',
        orders: Array.isArray(parsed.orders) ? parsed.orders.filter(isOrder).slice(0, 200) : [],
      }
    } catch {
      return emptyState()
    }
  }

  private persist(): void {
    mkdirSync(dirname(this.dataPath), { recursive: true })
    const tmp = `${this.dataPath}.tmp`
    writeFileSync(tmp, JSON.stringify(this.state))
    renameSync(tmp, this.dataPath)
  }
}

function isOrder(value: unknown): value is OwnerOrder {
  if (!value || typeof value !== 'object') return false
  const order = value as Partial<OwnerOrder>
  return typeof order.id === 'string' && (order.direction === 'itlg-to-usdt' || order.direction === 'usdt-to-itlg') && typeof order.userReceive === 'string'
}
