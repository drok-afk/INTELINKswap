import { getAddress, isAddress } from 'viem'
import { BTCB, CAKE, ETH_BEP20, WBNB } from './constants'
import { sanitizeLabel } from './validation'
import type { MarketPair, MarketSnapshot } from './types'

const DEX_SCREENER = 'https://api.dexscreener.com/latest/dex/tokens'
const LLAMA_CHAINS = 'https://api.llama.fi/v2/chains'
const LLAMA_VOLUME = 'https://api.llama.fi/overview/dexs/bsc?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true'

const PAIR_TOKENS = [WBNB, CAKE, ETH_BEP20, BTCB]

async function fetchJson(url: string, fetcher: typeof fetch, timeoutMs = 12_000): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetcher(url, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null
  return value as Record<string, unknown>
}

function asNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(number) || number < 0) return null
  return number
}

function asSigned(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(number)) return null
  return number
}

export function parseDexScreenerTokenResponse(payload: unknown): MarketPair[] {
  const record = asRecord(payload)
  const pairs = record?.pairs
  if (!Array.isArray(pairs)) return []
  const parsed: MarketPair[] = []
  for (const item of pairs) {
    const pair = parsePair(item)
    if (pair) parsed.push(pair)
  }
  return parsed
}

function parsePair(item: unknown): MarketPair | null {
  const record = asRecord(item)
  if (!record || record.chainId !== 'bsc' || record.dexId !== 'pancakeswap') return null
  const base = asRecord(record.baseToken)
  const quote = asRecord(record.quoteToken)
  if (!base || !quote) return null
  if (typeof base.address !== 'string' || typeof quote.address !== 'string') return null
  if (typeof base.symbol !== 'string' || typeof quote.symbol !== 'string') return null
  if (!isAddress(base.address) || !isAddress(quote.address)) return null
  if (typeof record.pairAddress !== 'string' || !isAddress(record.pairAddress)) return null
  const priceUsd = asNumber(record.priceUsd)
  const volume = asNumber(asRecord(record.volume)?.h24)
  const liquidity = asNumber(asRecord(record.liquidity)?.usd)
  if (priceUsd === null || volume === null || liquidity === null) return null
  const safeChange = asSigned(asRecord(record.priceChange)?.h24)
  return {
    pairAddress: getAddress(record.pairAddress),
    baseAddress: getAddress(base.address),
    quoteAddress: getAddress(quote.address),
    baseSymbol: sanitizeLabel(base.symbol, 20, 'TOKEN'),
    quoteSymbol: sanitizeLabel(quote.symbol, 20, 'TOKEN'),
    baseName: sanitizeLabel(typeof base.name === 'string' ? base.name : base.symbol, 64, 'Token'),
    quoteName: sanitizeLabel(typeof quote.name === 'string' ? quote.name : quote.symbol, 64, 'Token'),
    priceUsd,
    volume24h: volume,
    liquidityUsd: liquidity,
    change24h: safeChange,
    url: typeof record.url === 'string' ? record.url : `https://dexscreener.com/bsc/${record.pairAddress}`,
  }
}

export function selectMarketPairs(pairs: MarketPair[], limit = 6): MarketPair[] {
  const best = new Map<string, MarketPair>()
  for (const pair of pairs) {
    if (pair.liquidityUsd < 10_000) continue
    const key = [pair.baseSymbol, pair.quoteSymbol].map((symbol) => symbol.toUpperCase()).sort().join('/')
    const previous = best.get(key)
    if (!previous || pair.liquidityUsd > previous.liquidityUsd) best.set(key, pair)
  }
  return [...best.values()].sort((a, b) => b.volume24h - a.volume24h).slice(0, limit)
}

export function parseBscTvl(payload: unknown): number | null {
  if (!Array.isArray(payload)) return null
  for (const item of payload) {
    const record = asRecord(item)
    if (!record) continue
    if (record.name === 'BSC' && record.chainId === 56 && typeof record.tvl === 'number' && Number.isFinite(record.tvl) && record.tvl >= 0) {
      return record.tvl
    }
  }
  return null
}

export function parseDexVolume(payload: unknown): number | null {
  const record = asRecord(payload)
  if (!record || typeof record.total24h !== 'number' || !Number.isFinite(record.total24h) || record.total24h < 0) return null
  return record.total24h
}

export async function fetchMarkets(fetcher: typeof fetch = fetch): Promise<MarketSnapshot> {
  const [tvl, volume, pairLists] = await Promise.all([
    fetchJson(LLAMA_CHAINS, fetcher).then(parseBscTvl).catch(() => null),
    fetchJson(LLAMA_VOLUME, fetcher).then(parseDexVolume).catch(() => null),
    Promise.all(
      PAIR_TOKENS.map((address) =>
        fetchJson(`${DEX_SCREENER}/${address}`, fetcher)
          .then(parseDexScreenerTokenResponse)
          .catch(() => [] as MarketPair[]),
      ),
    ),
  ])
  return {
    tvl,
    volume,
    pairs: selectMarketPairs(pairLists.flat()),
    fetchedAt: Date.now(),
  }
}

export function marketStatus(snapshot: MarketSnapshot): 'ready' | 'partial' | 'unavailable' {
  const hasStats = snapshot.tvl !== null || snapshot.volume !== null
  const hasPairs = snapshot.pairs.length > 0
  if (!hasStats && !hasPairs) return 'unavailable'
  if (!hasStats || !hasPairs) return 'partial'
  return 'ready'
}
