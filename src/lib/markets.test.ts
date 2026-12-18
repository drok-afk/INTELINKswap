import { getAddress } from 'viem'
import { describe, expect, it } from 'vitest'
import { CAKE, WBNB } from './constants'
import { fetchMarkets, parseBscTvl, parseDexScreenerTokenResponse, parseDexVolume, selectMarketPairs } from './markets'
import type { MarketPair } from './types'

const cake = getAddress(CAKE)
const wbnb = getAddress(WBNB)

function pair(overrides: Partial<MarketPair> = {}): MarketPair {
  return {
    pairAddress: getAddress('0x1111111111111111111111111111111111111111'),
    baseAddress: cake,
    quoteAddress: wbnb,
    baseSymbol: 'CAKE',
    quoteSymbol: 'WBNB',
    baseName: 'PancakeSwap Token',
    quoteName: 'Wrapped BNB',
    priceUsd: 1.5,
    volume24h: 100,
    liquidityUsd: 50_000,
    change24h: -1.25,
    url: 'https://dexscreener.com/bsc/0x1111111111111111111111111111111111111111',
    ...overrides,
  }
}

describe('market data parsing', () => {
  it('keeps real PancakeSwap BSC pairs and signed 24h changes', () => {
    const parsed = parseDexScreenerTokenResponse({
      pairs: [
        {
          chainId: 'bsc',
          dexId: 'pancakeswap',
          pairAddress: '0x2222222222222222222222222222222222222222',
          baseToken: { address: cake, symbol: 'CAKE', name: 'PancakeSwap Token' },
          quoteToken: { address: wbnb, symbol: 'WBNB', name: 'Wrapped BNB' },
          priceUsd: '1.42',
          volume: { h24: 5000 },
          liquidity: { usd: 80000 },
          priceChange: { h24: -3.5 },
          url: 'https://dexscreener.com/bsc/0x2222222222222222222222222222222222222222',
        },
        {
          chainId: 'ethereum',
          dexId: 'pancakeswap',
          pairAddress: '0x3333333333333333333333333333333333333333',
          baseToken: { address: cake, symbol: 'CAKE', name: 'CAKE' },
          quoteToken: { address: wbnb, symbol: 'WBNB', name: 'WBNB' },
          priceUsd: '1',
          volume: { h24: 1 },
          liquidity: { usd: 1 },
        },
      ],
    })
    expect(parsed).toHaveLength(1)
    expect(parsed[0]?.change24h).toBe(-3.5)
    expect(parsed[0]?.priceUsd).toBe(1.42)
  })

  it('dedupes by symbol and drops thin pools', () => {
    const selected = selectMarketPairs([
      pair({ liquidityUsd: 1000, volume24h: 999999 }),
      pair({ liquidityUsd: 80_000, volume24h: 10, pairAddress: getAddress('0x4444444444444444444444444444444444444444') }),
      pair({
        liquidityUsd: 90_000,
        volume24h: 20,
        baseSymbol: 'ETH',
        quoteSymbol: 'USDT',
        pairAddress: getAddress('0x5555555555555555555555555555555555555555'),
      }),
    ])
    expect(selected.map((item) => item.pairAddress)).toEqual([
      getAddress('0x5555555555555555555555555555555555555555'),
      getAddress('0x4444444444444444444444444444444444444444'),
    ])
  })

  it('reads BSC TVL and 24h DEX volume only from matching payloads', () => {
    expect(parseBscTvl([{ name: 'Binance', chainId: 56, tvl: 0 }, { name: 'BSC', chainId: 56, tvl: 123 }])).toBe(123)
    expect(parseBscTvl([{ name: 'Ethereum', chainId: 1, tvl: 5 }])).toBeNull()
    expect(parseDexVolume({ total24h: 456 })).toBe(456)
    expect(parseDexVolume({ total24h: '456' })).toBeNull()
  })

  it('returns nulls instead of invented numbers when the APIs fail', async () => {
    const fetcher = (async () => {
      throw new Error('offline')
    }) as typeof fetch
    const snapshot = await fetchMarkets(fetcher)
    expect(snapshot).toMatchObject({ tvl: null, volume: null, pairs: [] })
  })
})
