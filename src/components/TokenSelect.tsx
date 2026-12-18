import { useMemo, useState } from 'react'
import { readTokenMeta, readV2Liquidity } from '../lib/chain'
import { NO_V2_POOL_NOTICE } from '../lib/constants'
import { shortError } from '../lib/errors'
import { formatTokenAmount } from '../lib/format'
import { findKnownToken, tokenKey } from '../lib/tokens'
import type { LiquidityReport, Token } from '../lib/types'
import { SECRET_ERROR, classifyAddressInput, looksLikeSecret } from '../lib/validation'
import { Modal } from './Modal'
import { TokenIcon } from './TokenIcon'

export function TokenSelect({
  open,
  onClose,
  tokens,
  balances,
  onSelect,
  onAddCustom,
  onRemoveCustom,
}: {
  open: boolean
  onClose: () => void
  tokens: Token[]
  balances: Record<string, bigint | null>
  onSelect: (token: Token) => void
  onAddCustom: (token: Token) => void
  onRemoveCustom: (address: string) => void
}) {
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<Token | null>(null)
  const [liquidity, setLiquidity] = useState<LiquidityReport | null>(null)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return tokens
    return tokens.filter((token) => {
      const address = token.address === 'native' ? '' : token.address.toLowerCase()
      return token.symbol.toLowerCase().includes(needle) || token.name.toLowerCase().includes(needle) || address.includes(needle)
    })
  }, [query, tokens])

  function onDraft(value: string) {
    setLoaded(null)
    setLiquidity(null)
    if (looksLikeSecret(value)) {
      setDraft('')
      setError(SECRET_ERROR)
      return
    }
    setDraft(value)
    setError(null)
  }

  async function loadToken() {
    const parsed = classifyAddressInput(draft)
    if (!parsed.ok) {
      setError(parsed.reason === 'secret' ? SECRET_ERROR : 'Enter a BEP20 contract address.')
      return
    }
    const known = findKnownToken(parsed.address)
    if (known) {
      setLoaded(known)
      setError(null)
      setLiquidity(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const meta = await readTokenMeta(parsed.address)
      const report = await readV2Liquidity(parsed.address)
      setLoaded({
        address: parsed.address,
        symbol: meta.symbol,
        name: meta.name,
        decimals: meta.decimals,
        custom: true,
      })
      setLiquidity(report)
    } catch (loadError) {
      setLoaded(null)
      setLiquidity(null)
      setError(shortError(loadError) || 'This address is not a BEP20 token we could read on BNB Smart Chain.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} title="Select token" onClose={onClose} testId="token-modal">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search name or symbol"
        aria-label="Search tokens"
        className="w-full rounded-2xl border border-line bg-mist px-3 py-3 text-sm outline-none focus:border-brand-500"
      />
      <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
        {filtered.map((token) => {
          const balance = balances[tokenKey(token)]
          return (
            <div key={tokenKey(token)} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onSelect(token)
                  onClose()
                }}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-mist"
              >
                <TokenIcon token={token} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{token.symbol}</span>
                  <span className="block truncate text-xs text-muted">{token.name}</span>
                </span>
                <span className="text-sm text-muted">
                  {balance === undefined || balance === null ? '—' : formatTokenAmount(balance, token.decimals, 4)}
                </span>
              </button>
              {token.custom && token.address !== 'native' && (
                <button
                  type="button"
                  aria-label={`Remove ${token.symbol}`}
                  onClick={() => onRemoveCustom(token.address)}
                  className="px-2 text-xs font-semibold text-muted"
                >
                  Remove
                </button>
              )}
            </div>
          )
        })}
        {filtered.length === 0 && <p className="px-2 py-4 text-sm text-muted">No matching token.</p>}
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="text-sm font-semibold">Custom token (contract address)</h3>
        <p className="mt-1 text-xs text-muted">Paste a BEP20 contract. Symbol, name, and decimals are read from the chain.</p>
        <div className="mt-2 flex gap-2">
          <input
            data-testid="custom-token-input"
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            placeholder="0x…"
            autoComplete="off"
            spellCheck={false}
            aria-label="Custom token contract address"
            className="min-w-0 flex-1 rounded-2xl border border-line bg-mist px-3 py-3 font-mono text-sm outline-none focus:border-brand-500"
          />
          <button
            type="button"
            onClick={() => void loadToken()}
            disabled={loading}
            className="rounded-2xl bg-ink px-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading ? 'Loading…' : 'Load'}
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
        {loaded && (
          <div className="mt-3 rounded-2xl bg-mist px-3 py-3 text-sm">
            <div className="font-semibold">
              {loaded.symbol} · {loaded.name}
            </div>
            <div className="mt-1 text-xs text-muted">{loaded.decimals} decimals</div>
            {liquidity && !liquidity.wbnbPair && !liquidity.usdtPair && (
              <p data-testid="no-pool-notice" className="mt-2 text-amber-800">
                {NO_V2_POOL_NOTICE}
              </p>
            )}
            {liquidity && (liquidity.wbnbPair || liquidity.usdtPair) && (
              <p className="mt-2 text-emerald-700">
                PancakeSwap V2 pool found
                {liquidity.wbnbPair ? ' against WBNB' : ''}
                {liquidity.usdtPair ? ' against USDT' : ''}.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                onAddCustom(loaded)
                onSelect(loaded)
                onClose()
              }}
              className="mt-3 h-10 w-full rounded-2xl bg-brand-500 text-sm font-semibold text-white"
            >
              Use {loaded.symbol}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
