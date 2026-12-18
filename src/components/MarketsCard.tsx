import { useEffect, useState } from 'react'
import { fetchMarkets, marketStatus } from '../lib/markets'
import { formatAge, formatChange, formatUsd } from '../lib/format'
import { shortError } from '../lib/errors'
import type { MarketPair, MarketSnapshot } from '../lib/types'
import { TokenIcon } from './TokenIcon'

export function MarketsCard({ onPick }: { onPick: (pair: MarketPair) => Promise<void> }) {
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [picking, setPicking] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchMarkets()
      .then((next) => {
        if (!cancelled) setSnapshot(next)
      })
      .catch(() => {
        if (!cancelled) setSnapshot({ tvl: null, volume: null, pairs: [], fetchedAt: Date.now() })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [nonce])

  const status = loading || !snapshot ? 'loading' : marketStatus(snapshot)

  return (
    <section data-testid="markets-card" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Markets</h2>
        <button type="button" onClick={() => setNonce((value) => value + 1)} className="text-xs font-semibold text-brand-600">
          Refresh
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">Tap a pair to trade · live BNB Chain data</p>
      <div data-testid="markets-status" data-status={status} className="mt-3">
        {status === 'loading' && (
          <div className="grid grid-cols-2 gap-3">
            <div className="h-20 animate-pulse rounded-2xl bg-mist" />
            <div className="h-20 animate-pulse rounded-2xl bg-mist" />
          </div>
        )}
        {status === 'unavailable' && (
          <div className="rounded-2xl bg-mist px-3 py-6 text-center text-sm text-muted">
            Market data is unavailable right now. Prices are not shown rather than estimated.
          </div>
        )}
        {snapshot && status !== 'loading' && status !== 'unavailable' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="BNB Chain TVL" value={snapshot.tvl} />
              <Stat label="24h DEX volume" value={snapshot.volume} />
            </div>
            <p className="mt-2 text-[11px] text-muted">DefiLlama · {formatAge(snapshot.fetchedAt)}</p>
            {snapshot.pairs.length === 0 ? (
              <p className="mt-3 text-sm text-muted">PancakeSwap pair list is unavailable.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {snapshot.pairs.map((pair) => (
                  <li key={pair.pairAddress}>
                    <button
                      type="button"
                      disabled={picking === pair.pairAddress}
                      onClick={() => {
                        setPicking(pair.pairAddress)
                        setError(null)
                        void onPick(pair)
                          .catch((pickError) => setError(shortError(pickError)))
                          .finally(() => setPicking(null))
                      }}
                      className="flex w-full items-center gap-3 py-3 text-left"
                    >
                      <span className="relative h-8 w-12 shrink-0">
                        <span className="absolute left-0 top-1">
                          <TokenIcon token={{ symbol: pair.baseSymbol, address: pair.baseAddress }} size="sm" />
                        </span>
                        <span className="absolute left-4 top-1 rounded-full ring-2 ring-white">
                          <TokenIcon token={{ symbol: pair.quoteSymbol, address: pair.quoteAddress }} size="sm" />
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {pair.baseSymbol}/{pair.quoteSymbol}
                        </span>
                        <span className="block text-xs text-muted">
                          Vol {formatUsd(pair.volume24h)} · Liq {formatUsd(pair.liquidityUsd)}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block text-sm font-semibold">{formatUsd(pair.priceUsd)}</span>
                        <span className={`block text-xs font-semibold ${pair.change24h !== null && pair.change24h < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {formatChange(pair.change24h)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[11px] text-muted">PancakeSwap pairs via DexScreener. Figures are quoted from those sources.</p>
          </>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-2xl bg-mist px-3 py-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-lg font-semibold">{value === null ? 'Unavailable' : formatUsd(value)}</div>
    </div>
  )
}
