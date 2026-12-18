import type { Address } from 'viem'

export type Token = {
  address: 'native' | Address
  symbol: string
  name: string
  decimals: number
  custom?: boolean
}

export type Quote = {
  amountOut: bigint
  path: Address[]
  hops: number
  priceImpactPct: number | null
}

export type MarketPair = {
  pairAddress: Address
  baseSymbol: string
  quoteSymbol: string
  baseAddress: Address
  quoteAddress: Address
  baseName: string
  quoteName: string
  priceUsd: number
  volume24h: number
  liquidityUsd: number
  change24h: number | null
  url: string
}

export type MarketSnapshot = {
  tvl: number | null
  volume: number | null
  pairs: MarketPair[]
  fetchedAt: number
}

export type LiquidityReport = {
  wbnbPair: Address | null
  usdtPair: Address | null
  wbnbReserveToken: bigint | null
  wbnbReserveWbnb: bigint | null
  usdtReserveToken: bigint | null
  usdtReserveUsdt: bigint | null
}

export type PairView = {
  pair: Address
  reserveA: bigint
  reserveB: bigint
  totalSupply: bigint
  lpBalance: bigint | null
}

export type BalanceBook = {
  native: bigint | null
  tokens: Record<string, bigint | null>
}

export type TabId = 'swap' | 'perp' | 'pool' | 'staking' | 'portfolio'
