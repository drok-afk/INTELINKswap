import { useEffect, useState } from 'react'
import { useWallet } from '../context/WalletContext'
import { readPair } from '../lib/chain'
import { bscScanAddress } from '../lib/constants'
import { shortError } from '../lib/errors'
import { formatTokenAmount, shortAddress } from '../lib/format'
import { isWrapPair, lpSharePercent, underlyingForLp } from '../lib/swapMath'
import type { PairView, Token } from '../lib/types'
import { TokenIcon } from './TokenIcon'
import { TokenSelect } from './TokenSelect'

export function PoolPanel({
  initialA,
  initialB,
  tokens,
  onAddCustom,
  onRemoveCustom,
}: {
  initialA: Token
  initialB: Token
  tokens: Token[]
  onAddCustom: (token: Token) => void
  onRemoveCustom: (address: string) => void
}) {
  const wallet = useWallet()
  const [tokenA, setTokenA] = useState(initialA)
  const [tokenB, setTokenB] = useState(initialB)
  const [picking, setPicking] = useState<'a' | 'b' | null>(null)
  const [pair, setPair] = useState<PairView | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const view = wallet.watchAddress ?? wallet.signer?.address ?? null
  const wrap = isWrapPair(tokenA, tokenB)

  useEffect(() => {
    if (wrap) {
      setPair(null)
      setError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    readPair(tokenA, tokenB, view)
      .then((next) => {
        if (!cancelled) setPair(next)
      })
      .catch((readError) => {
        if (!cancelled) {
          setPair(null)
          setError(shortError(readError))
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [tokenA, tokenB, view, wrap])

  const share = pair?.lpBalance !== null && pair?.lpBalance !== undefined && pair ? lpSharePercent(pair.lpBalance, pair.totalSupply) : null

  return (
    <section data-testid="pool-panel" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5">
      <h1 className="text-lg font-semibold">Pool</h1>
      <p className="mt-1 text-sm text-muted">PancakeSwap V2 reserves for the selected pair, read from BNB Smart Chain.</p>
      <div className="mt-4 grid gap-2">
        <TokenButton token={tokenA} onClick={() => setPicking('a')} />
        <button
          type="button"
          aria-label="Swap pair direction"
          onClick={() => {
            setTokenA(tokenB)
            setTokenB(tokenA)
          }}
          className="mx-auto grid h-9 w-9 place-items-center rounded-xl border border-line text-brand-500"
        >
          ↕
        </button>
        <TokenButton token={tokenB} onClick={() => setPicking('b')} />
      </div>

      {wrap && (
        <p className="mt-4 rounded-2xl bg-mist px-3 py-3 text-sm">
          BNB and WBNB are the same asset. Wrapping is 1:1 through the WBNB contract, not a liquidity pool.
        </p>
      )}
      {loading && <p className="mt-4 text-sm text-muted">Reading pair reserves…</p>}
      {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
      {!loading && !error && !wrap && pair === null && (
        <p className="mt-4 rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-800">
          No PancakeSwap V2 pair exists for this combination.
        </p>
      )}
      {pair && (
        <dl className="mt-4 space-y-2 text-sm">
          <Info label="Pair" value={shortAddress(pair.pair)} />
          <Info label={`${tokenA.symbol} reserve`} value={formatTokenAmount(pair.reserveA, tokenA.decimals, 6)} />
          <Info label={`${tokenB.symbol} reserve`} value={formatTokenAmount(pair.reserveB, tokenB.decimals, 6)} />
          <Info
            label="Your LP balance"
            value={
              view === null
                ? 'Connect a wallet or paste an address'
                : pair.lpBalance === null
                  ? '—'
                  : formatTokenAmount(pair.lpBalance, 18, 6)
            }
          />
          {view && pair.lpBalance !== null && share !== null && (
            <>
              <Info label="Pool share" value={`${share.toFixed(4)}%`} />
              <Info
                label={`Your ${tokenA.symbol}`}
                value={formatTokenAmount(underlyingForLp(pair.reserveA, pair.lpBalance, pair.totalSupply), tokenA.decimals, 6)}
              />
              <Info
                label={`Your ${tokenB.symbol}`}
                value={formatTokenAmount(underlyingForLp(pair.reserveB, pair.lpBalance, pair.totalSupply), tokenB.decimals, 6)}
              />
            </>
          )}
          {(tokenA.address === 'native' || tokenB.address === 'native') && (
            <p className="text-xs text-muted">BNB is wrapped as WBNB inside the PancakeSwap V2 pair.</p>
          )}
          <a className="inline-block text-sm font-semibold text-brand-600" href={bscScanAddress(pair.pair)} target="_blank" rel="noreferrer">
            View pair on BscScan
          </a>
        </dl>
      )}
      {view && <p className="mt-3 text-xs text-muted">Reading LP for {shortAddress(view)}.</p>}

      <TokenSelect
        open={picking !== null}
        onClose={() => setPicking(null)}
        tokens={tokens}
        balances={{}}
        onSelect={(token) => {
          if (picking === 'a') setTokenA(token)
          if (picking === 'b') setTokenB(token)
        }}
        onAddCustom={onAddCustom}
        onRemoveCustom={onRemoveCustom}
      />
    </section>
  )
}

function TokenButton({ token, onClick }: { token: Token; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-3 rounded-2xl bg-mist px-3 py-3 text-left">
      <TokenIcon token={token} />
      <span>
        <span className="block font-semibold">{token.symbol}</span>
        <span className="block text-xs text-muted">{token.name}</span>
      </span>
    </button>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  )
}
