/** Fixed-rate math with no other local imports, so the Node server can load it. */

export const RATE_SCALE = 8
export const DEFAULT_RATE = '0.50'

const RATE_RE = /^(?:0|[1-9]\d{0,11})(?:\.(\d{1,8}))?$/

export function parseRate(raw: string): bigint | null {
  const text = raw.trim()
  const match = RATE_RE.exec(text)
  if (!match) return null
  const [whole, frac = ''] = text.split('.')
  const scaled = BigInt(whole + frac.padEnd(RATE_SCALE, '0'))
  return scaled > 0n ? scaled : null
}

export function formatRate(raw: string): string {
  const text = raw.trim()
  if (!parseRate(text)) return DEFAULT_RATE
  const [whole, frac = ''] = text.split('.')
  const padded = frac.padEnd(2, '0').replace(/0+$/, '')
  const min = padded.length < 2 ? padded.padEnd(2, '0') : padded
  return `${whole}.${min}`
}

export function quoteAtRate(direction: 'itlg-to-usdt' | 'usdt-to-itlg', amountIn: bigint, rate: string): bigint {
  if (amountIn < 0n) throw new Error('Amount must be zero or greater.')
  const scaled = parseRate(rate)
  if (scaled === null) throw new Error('Rate is not set.')
  const base = 10n ** BigInt(RATE_SCALE)
  if (direction === 'itlg-to-usdt') return (amountIn * scaled) / base
  return (amountIn * base) / scaled
}

export function inversePerUsdt(rate: string): string | null {
  const scaled = parseRate(rate)
  if (scaled === null) return null
  const base = 10n ** BigInt(RATE_SCALE)
  const whole = base / scaled
  const frac = base % scaled
  const digits = (frac * 100n) / scaled
  return `${whole.toString()}.${digits.toString().padStart(2, '0')}`
}
