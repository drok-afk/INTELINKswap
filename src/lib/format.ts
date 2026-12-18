export function formatTokenAmount(amount: bigint, decimals: number, maxFrac = 6): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return '—'
  const negative = amount < 0n
  const value = negative ? -amount : amount
  const sign = negative ? '-' : ''
  if (decimals === 0) return sign + value.toString()
  const base = 10n ** BigInt(decimals)
  const whole = value / base
  const fraction = value % base
  if (fraction === 0n) return sign + whole.toString()
  const full = fraction.toString().padStart(decimals, '0')
  if (whole === 0n) {
    const first = full.search(/[1-9]/)
    if (first === -1) return `${sign}0`
    const end = Math.min(full.length, Math.max(maxFrac, first + 2))
    const shown = full.slice(0, end).replace(/0+$/, '')
    return `${sign}0.${shown}`
  }
  const shown = full.slice(0, maxFrac).replace(/0+$/, '')
  return shown ? `${sign}${whole.toString()}.${shown}` : sign + whole.toString()
}

export function formatExactAmount(amount: bigint, decimals: number): string {
  return formatTokenAmount(amount, decimals, Math.max(decimals, 0))
}

export function parseTokenAmount(input: string, decimals: number): bigint | null {
  const value = input.trim()
  if (value === '') return null
  if (!/^\d+(\.\d+)?$/.test(value)) return null
  const [whole = '0', fraction = ''] = value.split('.')
  if (whole.length > 40) return null
  if (fraction.length > decimals) return null
  const base = 10n ** BigInt(decimals)
  const frac = decimals === 0 ? '0' : fraction.padEnd(decimals, '0') || '0'
  return BigInt(whole) * base + BigInt(frac)
}

export function amountStateOf(input: string, decimals: number): 'empty' | 'invalid' | 'zero' | 'ok' {
  if (input.trim() === '') return 'empty'
  const parsed = parseTokenAmount(input, decimals)
  if (parsed === null) return 'invalid'
  if (parsed === 0n) return 'zero'
  return 'ok'
}

export function bigintToApproxNumber(amount: bigint, decimals: number): number | null {
  if (amount === 0n) return 0
  if (decimals < 0 || decimals > 36) return null
  const negative = amount < 0n
  const value = negative ? -amount : amount
  const base = 10n ** BigInt(decimals)
  const whole = value / base
  if (whole > 10n ** 15n) return null
  const fraction = value % base
  const number = Number(whole) + Number(fraction) / Number(base)
  return negative ? -number : number
}

export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const negative = value < 0
  const abs = Math.abs(value)
  const sign = negative ? '-' : ''
  if (abs === 0) return '$0.00'
  if (abs < 0.01) return `${sign}<$0.01`
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`
  if (abs >= 1e3) {
    return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`
  return `${sign}$${abs.toFixed(4)}`
}

export function formatImpact(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—'
  if (pct > 0 && pct < 0.01) return '<0.01%'
  return `${pct.toFixed(2)}%`
}

export function formatChange(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(2)}%`
}

export function formatRate(
  amountIn: bigint,
  decimalsIn: number,
  amountOut: bigint,
  decimalsOut: number,
): string | null {
  if (amountIn <= 0n || amountOut <= 0n) return null
  const scaled = (amountOut * 10n ** BigInt(18 + decimalsIn)) / (amountIn * 10n ** BigInt(decimalsOut))
  return formatTokenAmount(scaled, 18, 6)
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function formatAge(timestamp: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000))
  if (seconds < 10) return 'Updated just now'
  if (seconds < 60) return `Updated ${seconds}s ago`
  const minutes = Math.round(seconds / 60)
  return `Updated ${minutes}m ago`
}

export function tokenBadgeClass(token: { symbol: string; address: string }): string {
  const known: Record<string, string> = {
    BNB: 'bg-[#F0B90B] text-[#3a2a00]',
    WBNB: 'bg-[#F0B90B] text-[#3a2a00]',
    USDT: 'bg-[#26A17B] text-white',
    USDC: 'bg-[#2775CA] text-white',
    CAKE: 'bg-[#1FC7D4] text-[#08343a]',
    ETH: 'bg-[#627EEA] text-white',
    BTCB: 'bg-[#F7931A] text-white',
  }
  const match = known[token.symbol.toUpperCase()]
  if (match) return match
  const palette = [
    'bg-violet-500 text-white',
    'bg-fuchsia-500 text-white',
    'bg-sky-500 text-white',
    'bg-emerald-500 text-white',
    'bg-orange-500 text-white',
    'bg-rose-500 text-white',
    'bg-indigo-500 text-white',
    'bg-teal-500 text-white',
  ]
  let hash = 0
  for (const char of token.address.toLowerCase()) hash = (hash + char.charCodeAt(0)) % palette.length
  return palette[hash] ?? 'bg-violet-500 text-white'
}
