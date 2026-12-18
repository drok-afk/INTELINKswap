import { useEffect, useMemo, useState } from 'react'
import { useWallet } from '../context/WalletContext'
import { fetchPortfolio, readPricesUsd } from '../lib/chain'
import { shortError } from '../lib/errors'
import { bigintToApproxNumber, formatTokenAmount, formatUsd, shortAddress } from '../lib/format'
import { isUsdtToken, tokenKey } from '../lib/tokens'
import type { Token } from '../lib/types'

export function PortfolioPanel({ tokens }: { tokens: Token[] }) {
  const wallet = useWallet()
  const [viewMode, setViewMode] = useState<'watch' | 'signer'>('watch')
  const [balances, setBalances] = useState<Record<string, bigint | null>>({})
  const [prices, setPrices] = useState<Record<string, number | null>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showZero, setShowZero] = useState(false)
  const [nonce, setNonce] = useState(0)

  const address =
    wallet.watchAddress && (viewMode === 'watch' || !wallet.signer)
      ? wallet.watchAddress
      : (wallet.signer?.address ?? null)

  useEffect(() => {
    if (!address) return
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([fetchPortfolio(address, tokens), readPricesUsd(tokens)])
      .then(([book, nextPrices]) => {
        if (cancelled) return
        const map: Record<string, bigint | null> = { native: book.native }
        for (const token of tokens) {
          if (token.address === 'native') map.native = book.native
          else map[tokenKey(token)] = book.tokens[tokenKey(token)] ?? null
        }
        setBalances(map)
        setPrices(nextPrices)
      })
      .catch((loadError) => {
        if (!cancelled) setError(shortError(loadError))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [address, tokens, nonce])

  const rows = useMemo(() => {
    return tokens
      .map((token) => {
        const balance = token.address === 'native' ? (balances.native ?? null) : (balances[tokenKey(token)] ?? null)
        const price = isUsdtToken(token) ? 1 : prices[tokenKey(token)]
        const units = balance === null ? null : bigintToApproxNumber(balance, token.decimals)
        const usd = units === null || price === null || price === undefined ? null : units * price
        return { token, balance, usd }
      })
      .filter((row) => showZero || row.token.address === 'native' || (row.balance !== null && row.balance > 0n))
      .sort((a, b) => {
        if (a.token.address === 'native') return -1
        if (b.token.address === 'native') return 1
        return (b.usd ?? -1) - (a.usd ?? -1)
      })
  }, [tokens, balances, prices, showZero])

  const totalKnown = rows.every((row) => row.balance === null || row.balance === 0n || row.usd !== null)
  const total = rows.reduce((sum, row) => sum + (row.usd ?? 0), 0)

  return (
    <section data-testid="portfolio-panel" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">Portfolio</h1>
          <p className="mt-1 text-sm text-muted">Live BEP20 balances on BNB Smart Chain.</p>
        </div>
        {address && (
          <button type="button" onClick={() => setNonce((value) => value + 1)} className="text-xs font-semibold text-brand-600">
            Refresh
          </button>
        )}
      </div>

      {!address && (
        <div className="mt-4 rounded-2xl bg-mist px-3 py-6 text-center text-sm">
          <p>Connect a wallet or enter a public address to load on-chain balances.</p>
          <button type="button" onClick={wallet.openConnect} className="mt-3 rounded-full bg-brand-500 px-4 py-2 font-semibold text-white">
            Connect
          </button>
        </div>
      )}

      {address && (
        <>
          <p className="mt-3 break-all font-mono text-xs text-muted">{address}</p>
          <p className="mt-1 text-xs text-muted">{shortAddress(address)} · BNB Smart Chain</p>
          {wallet.watchAddress && wallet.signer && (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setViewMode('watch')}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${viewMode === 'watch' ? 'bg-brand-500 text-white' : 'bg-mist'}`}
              >
                ITLX / pasted address
              </button>
              <button
                type="button"
                onClick={() => setViewMode('signer')}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${viewMode === 'signer' ? 'bg-brand-500 text-white' : 'bg-mist'}`}
              >
                Signing wallet
              </button>
            </div>
          )}
          <div className="mt-4 rounded-2xl bg-mist px-3 py-3">
            <div className="text-xs text-muted">Valued tokens</div>
            <div className="text-2xl font-semibold">{loading ? '…' : formatUsd(total)}</div>
            {!totalKnown && <p className="mt-1 text-xs text-muted">Total excludes tokens without a PancakeSwap V2 USDT price.</p>}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showZero} onChange={(event) => setShowZero(event.target.checked)} />
            Show zero balances
          </label>
          {loading && <p className="mt-3 text-sm text-muted">Reading balances…</p>}
          {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
          <ul className="mt-2 divide-y divide-line">
            {rows.map((row) => (
              <li key={tokenKey(row.token)} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-semibold">{row.token.symbol}</div>
                  <div className="text-xs text-muted">{row.token.name}</div>
                </div>
                <div className="text-right">
                  <div className="font-medium">
                    {row.balance === null ? '—' : formatTokenAmount(row.balance, row.token.decimals, 6)}
                  </div>
                  <div className="text-xs text-muted">{formatUsd(row.usd)}</div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
