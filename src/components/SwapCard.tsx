import { useEffect, useMemo, useState } from 'react'
import { useWallet } from '../context/WalletContext'
import { useI18n } from '../lib/i18n'
import { fetchPortfolio, quoteExactIn, readAllowance, readPricesUsd, waitForTx } from '../lib/chain'
import { bscScanTx } from '../lib/constants'
import { shortError } from '../lib/errors'
import {
  amountStateOf,
  bigintToApproxNumber,
  formatExactAmount,
  formatImpact,
  formatRate,
  formatTokenAmount,
  formatUsd,
  parseTokenAmount,
  shortAddress,
} from '../lib/format'
import { deriveSwapAction, HIGH_IMPACT_PCT } from '../lib/swapAction'
import {
  applySlippage,
  feeDescription,
  isWrapPair,
  maxSpendable,
  percentToBps,
  routeSymbols,
  routerFunctionName,
} from '../lib/swapMath'
import { isUsdtToken, sameToken, tokenKey } from '../lib/tokens'
import type { BalanceBook, Quote, Token } from '../lib/types'
import { SECRET_ERROR, looksLikeSecret, resolveRecipient } from '../lib/validation'
import { sendApprove, sendSwap, sendWrap } from '../lib/wallet'
import { TokenIcon } from './TokenIcon'
import { TokenSelect } from './TokenSelect'
import { useDebounced } from '../hooks/useDebounced'

const PRESETS = [
  { label: '0.1%', bps: 10 },
  { label: '0.5%', bps: 50 },
  { label: '1%', bps: 100 },
]

function usdValue(token: Token, amount: bigint | null, prices: Record<string, number | null>): number | null {
  if (amount === null) return null
  if (amount === 0n) return 0
  if (isUsdtToken(token)) return bigintToApproxNumber(amount, token.decimals)
  const price = prices[tokenKey(token)]
  if (price === null || price === undefined) return null
  const units = bigintToApproxNumber(amount, token.decimals)
  if (units === null) return null
  return units * price
}

export function SwapCard({
  tokenIn,
  tokenOut,
  tokens,
  onTokenIn,
  onTokenOut,
  onFlip,
  onAddCustom,
  onRemoveCustom,
}: {
  tokenIn: Token
  tokenOut: Token
  tokens: Token[]
  onTokenIn: (token: Token) => void
  onTokenOut: (token: Token) => void
  onFlip: () => void
  onAddCustom: (token: Token) => void
  onRemoveCustom: (address: string) => void
}) {
  const { t } = useI18n()
  const wallet = useWallet()
  const [amountText, setAmountText] = useState('')
  const [slippageBps, setSlippageBps] = useState(50)
  const [customMode, setCustomMode] = useState(false)
  const [customText, setCustomText] = useState('0.5')
  const [recipientOn, setRecipientOn] = useState(false)
  const [recipientText, setRecipientText] = useState('')
  const [secretWarning, setSecretWarning] = useState<string | null>(null)
  const [impactOk, setImpactOk] = useState(false)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [book, setBook] = useState<BalanceBook | null>(null)
  const [prices, setPrices] = useState<Record<string, number | null>>({})
  const [allowance, setAllowance] = useState<bigint | null>(null)
  const [allowanceError, setAllowanceError] = useState(false)
  const [pending, setPending] = useState<'approve' | 'swap' | 'tx' | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [txNote, setTxNote] = useState<string | null>(null)
  const [txHash, setTxHash] = useState<string | null>(null)
  const [picking, setPicking] = useState<'in' | 'out' | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const debouncedAmount = useDebounced(amountText, 300)
  const quoteStale = amountText !== debouncedAmount
  const liveState = amountStateOf(amountText, tokenIn.decimals)
  const amount = liveState === 'ok' ? parseTokenAmount(amountText, tokenIn.decimals) : null
  const wrap = isWrapPair(tokenIn, tokenOut)
  const identical = sameToken(tokenIn, tokenOut)
  const balanceOwner = wallet.signer?.address ?? wallet.watchAddress ?? null
  const customBps = percentToBps(customText)
  const slippageInvalid = customMode && customBps === null

  useEffect(() => {
    if (!wallet.watchAddress) return
    setRecipientOn(true)
    setRecipientText(wallet.watchAddress)
    setSecretWarning(null)
  }, [wallet.watchAddress])

  useEffect(() => {
    if (!balanceOwner) {
      setBook(null)
      return
    }
    let cancelled = false
    fetchPortfolio(balanceOwner, [tokenIn, tokenOut])
      .then((next) => {
        if (!cancelled) setBook(next)
      })
      .catch(() => {
        if (!cancelled) setBook(null)
      })
    return () => {
      cancelled = true
    }
  }, [balanceOwner, tokenIn, tokenOut, reloadKey])

  useEffect(() => {
    let cancelled = false
    readPricesUsd([tokenIn, tokenOut])
      .then((next) => {
        if (!cancelled) setPrices(next)
      })
      .catch(() => {
        if (!cancelled) setPrices({})
      })
    return () => {
      cancelled = true
    }
  }, [tokenIn, tokenOut])

  useEffect(() => {
    const needsCheck = Boolean(wallet.signer) && tokenIn.address !== 'native' && !wrap
    if (!needsCheck || !wallet.signer) {
      setAllowance(null)
      setAllowanceError(false)
      return
    }
    let cancelled = false
    setAllowance(null)
    setAllowanceError(false)
    readAllowance(wallet.signer.address, tokenIn)
      .then((value) => {
        if (!cancelled) setAllowance(value)
      })
      .catch(() => {
        if (!cancelled) setAllowanceError(true)
      })
    return () => {
      cancelled = true
    }
  }, [wallet.signer, tokenIn, wrap, reloadKey])

  useEffect(() => {
    const state = amountStateOf(debouncedAmount, tokenIn.decimals)
    if (state !== 'ok' || wrap || identical) {
      setQuote(null)
      setQuoteError(null)
      setQuoting(false)
      return
    }
    const parsed = parseTokenAmount(debouncedAmount, tokenIn.decimals)
    if (!parsed) return
    let cancelled = false
    setQuoting(true)
    setQuoteError(null)
    quoteExactIn(tokenIn, tokenOut, parsed)
      .then((next) => {
        if (cancelled) return
        setQuote(next)
        setQuoteError(next ? null : 'No PancakeSwap V2 route for this pair.')
      })
      .catch(() => {
        if (cancelled) return
        setQuote(null)
        setQuoteError('The BSC network did not return a quote.')
      })
      .finally(() => {
        if (!cancelled) setQuoting(false)
      })
    return () => {
      cancelled = true
    }
  }, [debouncedAmount, tokenIn, tokenOut, wrap, identical])

  useEffect(() => {
    setImpactOk(false)
  }, [quote?.amountOut, quote?.path, slippageBps])

  const settledQuote = !quoteStale && !quoting ? quote : null
  const minReceived = settledQuote ? applySlippage(settledQuote.amountOut, slippageBps) : null
  const payBalance = book ? (tokenIn.address === 'native' ? book.native : (book.tokens[tokenKey(tokenIn)] ?? null)) : null
  const receiveBalance = book ? (tokenOut.address === 'native' ? book.native : (book.tokens[tokenKey(tokenOut)] ?? null)) : null
  const recipient = resolveRecipient({
    enabled: recipientOn,
    input: recipientText,
    signer: wallet.signer?.address ?? null,
  })
  const routePending = liveState === 'ok' && !wrap && !identical && quote === null && !quoteError
  const impact = settledQuote?.priceImpactPct ?? null
  const highImpact = impact !== null && impact >= HIGH_IMPACT_PCT

  const action = deriveSwapAction({
    hasSigner: Boolean(wallet.signer),
    hasWatchAddress: Boolean(wallet.watchAddress),
    wrongChain: Boolean(wallet.signer && wallet.signer.chainId !== 56),
    recipientOk: recipient.ok && !secretWarning,
    sameToken: identical,
    wrap,
    amountState: liveState,
    amount: amount ?? 0n,
    balance: payBalance,
    tokenInSymbol: tokenIn.symbol,
    quoting: quoting || quoteStale || routePending,
    quoteAmountOut: settledQuote?.amountOut ?? null,
    minReceived,
    allowance,
    needsAllowanceCheck: Boolean(wallet.signer) && tokenIn.address !== 'native' && !wrap,
    highImpact,
    impactConfirmed: impactOk,
    pending,
  })
  const shownAction = slippageInvalid
    ? { type: 'none' as const, label: 'Enter a valid slippage', disabled: true }
    : allowanceError && action.type !== 'connect' && action.type !== 'switch-network'
      ? { type: 'none' as const, label: 'Allowance unavailable', disabled: true }
      : action

  const balanceMap = useMemo(() => {
    const map: Record<string, bigint | null> = {}
    for (const token of tokens) {
      if (!book) {
        map[tokenKey(token)] = null
        continue
      }
      map[tokenKey(token)] = token.address === 'native' ? book.native : (book.tokens[tokenKey(token)] ?? null)
    }
    return map
  }, [book, tokens])

  function onRecipient(value: string) {
    if (looksLikeSecret(value)) {
      setRecipientText('')
      setSecretWarning(SECRET_ERROR)
      return
    }
    setSecretWarning(null)
    setRecipientText(value)
  }

  function onMax() {
    if (payBalance === null) return
    setAmountText(formatExactAmount(maxSpendable(payBalance, tokenIn.address === 'native'), tokenIn.decimals))
  }

  async function onAction() {
    if (shownAction.type === 'connect') {
      wallet.openConnect()
      return
    }
    if (shownAction.type === 'switch-network') {
      await wallet.switchToBsc()
      return
    }
    const signer = wallet.signer
    const parsedAmount = parseTokenAmount(amountText, tokenIn.decimals)
    if (!signer || !parsedAmount || shownAction.disabled) return
    setFormError(null)
    setTxNote(null)
    try {
      if (shownAction.type === 'approve' && tokenIn.address !== 'native') {
        setPending('approve')
        const hash = await sendApprove(signer.provider, signer.address, tokenIn.address, parsedAmount)
        setTxHash(hash)
        setPending('tx')
        await waitForTx(hash)
        setAllowance(await readAllowance(signer.address, tokenIn))
        setTxNote('Approval confirmed. You can swap now.')
        return
      }
      if (shownAction.type === 'wrap' || shownAction.type === 'unwrap') {
        setPending('swap')
        const hash = await sendWrap(signer.provider, signer.address, parsedAmount, shownAction.type)
        setTxHash(hash)
        setPending('tx')
        await waitForTx(hash)
        setTxNote(shownAction.type === 'wrap' ? 'Wrapped BNB into WBNB.' : 'Unwrapped WBNB into BNB.')
        setAmountText('')
        setReloadKey((value) => value + 1)
        return
      }
      if (shownAction.type === 'swap' && settledQuote && recipient.ok && recipient.to && minReceived && minReceived > 0n) {
        setPending('swap')
        const hash = await sendSwap(signer.provider, {
          account: signer.address,
          tokenIn,
          tokenOut,
          amountIn: parsedAmount,
          minOut: minReceived,
          path: settledQuote.path,
          recipient: recipient.to,
        })
        setTxHash(hash)
        setPending('tx')
        await waitForTx(hash)
        setTxNote('Swap confirmed on BNB Smart Chain.')
        setAmountText('')
        setQuote(null)
        setReloadKey((value) => value + 1)
      }
    } catch (error) {
      setFormError(shortError(error))
    } finally {
      setPending(null)
    }
  }

  const fee = settledQuote ? feeDescription(settledQuote.hops) : null
  const rate = settledQuote ? formatRate(amount ?? 0n, tokenIn.decimals, settledQuote.amountOut, tokenOut.decimals) : null
  const method = routerFunctionName(tokenIn, tokenOut)
  const recipientError = secretWarning || (!recipient.ok ? recipient.error : null)

  return (
    <section data-testid="swap-card" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">{t('nav.swap')}</h1>
        <div className="flex flex-wrap items-center justify-end gap-1" role="group" aria-label="Slippage" data-testid="slippage">
          <span className="mr-1 text-xs text-muted">Slippage</span>
          {PRESETS.map((preset) => (
            <button
              key={preset.bps}
              type="button"
              aria-pressed={!customMode && slippageBps === preset.bps}
              onClick={() => {
                setCustomMode(false)
                setSlippageBps(preset.bps)
              }}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                !customMode && slippageBps === preset.bps ? 'bg-brand-500 text-white' : 'bg-mist text-ink'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={customMode}
            onClick={() => setCustomMode(true)}
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${customMode ? 'bg-brand-500 text-white' : 'bg-mist text-ink'}`}
          >
            Custom
          </button>
          {customMode && (
            <input
              value={customText}
              onChange={(event) => {
                const next = event.target.value
                setCustomText(next)
                const bps = percentToBps(next)
                if (bps !== null) setSlippageBps(bps)
              }}
              aria-label="Custom slippage percent"
              inputMode="decimal"
              className="w-16 rounded-full border border-line bg-white px-2 py-1 text-center text-xs outline-none"
            />
          )}
        </div>
      </div>
      {slippageInvalid && <p className="mt-2 text-xs text-rose-600">Enter a slippage from 0 to 50, with at most 2 decimals.</p>}
      {slippageBps > 500 && !slippageInvalid && (
        <p className="mt-2 text-xs text-amber-700">High slippage can give you a much worse price.</p>
      )}

      <div className="relative mt-3">
        <AmountBox
          label={t('desk.pay')}
          token={tokenIn}
          amount={amountText}
          editable
          usd={usdValue(tokenIn, amount, prices)}
          balance={payBalance}
          onAmount={setAmountText}
          onPick={() => setPicking('in')}
          onMax={payBalance !== null ? onMax : undefined}
          testId="pay-amount"
        />
        <div className="relative z-10 -my-3 flex justify-center">
          <button
            type="button"
            aria-label="Swap direction"
            onClick={onFlip}
            className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-white text-brand-500 shadow-sm"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
              <path d="M6 4v12M6 16l-2.5-2.5M6 16l2.5-2.5M14 16V4M14 4l-2.5 2.5M14 4l2.5 2.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <AmountBox
          label={t('desk.receive')}
          token={tokenOut}
          amount={settledQuote ? formatTokenAmount(settledQuote.amountOut, tokenOut.decimals, 6) : wrap && amount ? amountText : ''}
          usd={usdValue(tokenOut, settledQuote?.amountOut ?? (wrap && amount ? amount : null), prices)}
          balance={receiveBalance}
          onPick={() => setPicking('out')}
          testId="receive-amount"
        />
      </div>

      <dl className="mt-4 space-y-1.5 text-sm">
        <Row label="Rate" value={rate ? `1 ${tokenIn.symbol} = ${rate} ${tokenOut.symbol}` : '—'} testId="quote-rate" />
        <Row label="Fee" value={fee ? fee.label : '—'} detail={fee?.detail} testId="quote-fee" />
        <Row
          label="Price impact"
          value={formatImpact(impact)}
          testId="quote-impact"
          danger={highImpact}
        />
        <Row
          label="Min. received"
          value={minReceived !== null ? `${formatTokenAmount(minReceived, tokenOut.decimals, 6)} ${tokenOut.symbol}` : '—'}
          testId="quote-min"
        />
        {settledQuote && (
          <Row label="Route" value={routeSymbols(tokenIn, tokenOut, settledQuote.path).join(' → ')} />
        )}
        {method && settledQuote && <Row label="Router" value={method} />}
        {recipient.ok && recipient.to && wallet.signer && recipient.to.toLowerCase() !== wallet.signer.address.toLowerCase() && (
          <Row label="Recipient" value={shortAddress(recipient.to)} />
        )}
      </dl>
      {quoteError && liveState === 'ok' && !quoting && !quoteStale && <p className="mt-2 text-sm text-rose-600">{quoteError}</p>}

      <div className="mt-4 rounded-2xl bg-mist px-3 py-3">
        <label className="flex items-start gap-2 text-sm font-semibold">
          <input
            data-testid="recipient-toggle"
            type="checkbox"
            checked={recipientOn}
            onChange={(event) => {
              setRecipientOn(event.target.checked)
              setSecretWarning(null)
            }}
            className="mt-1"
          />
          <span>Send output to another wallet</span>
        </label>
        {recipientOn && (
          <div className="mt-2">
            <label htmlFor="recipient" className="text-xs font-semibold text-muted">
              Recipient wallet (ITLX / other BEP20 address)
            </label>
            <input
              id="recipient"
              data-testid="recipient-input"
              value={recipientText}
              onChange={(event) => onRecipient(event.target.value)}
              placeholder="0x…"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 font-mono text-sm outline-none focus:border-brand-500"
            />
            <p className="mt-1 text-xs leading-5 text-muted">
              Swapped tokens are sent to this address through the PancakeSwap V2 router <span className="font-mono">to</span> parameter.
              The signing wallet still pays the tokens and the network fee.
            </p>
            {recipient.ok && recipient.to && (
              <p className="mt-1 text-xs text-ink">Output tokens will be sent to {shortAddress(recipient.to)}.</p>
            )}
          </div>
        )}
        {recipientError && <p className="mt-2 text-sm text-rose-600">{recipientError}</p>}
      </div>

      {highImpact && settledQuote && (
        <label className="mt-3 flex items-start gap-2 rounded-2xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <input type="checkbox" checked={impactOk} onChange={(event) => setImpactOk(event.target.checked)} className="mt-1" />
          <span>Price impact is {formatImpact(impact)}. This trade moves the pool price.</span>
        </label>
      )}

      <button
        type="button"
        data-testid="swap-action"
        disabled={shownAction.disabled}
        onClick={() => void onAction()}
        className="mt-4 h-12 w-full rounded-2xl bg-brand-500 text-base font-semibold text-white disabled:cursor-not-allowed disabled:bg-brand-100 disabled:text-brand-700"
      >
        {shownAction.label}
      </button>
      <p className="mt-2 text-center text-xs text-muted">
        {shownAction.type === 'approve'
          ? `This allows the PancakeSwap V2 router to spend exactly this amount of ${tokenIn.symbol}.`
          : 'Network fee is paid in BNB by the signing wallet. InterlinkSwap never holds funds.'}
      </p>
      {tokenIn.address !== 'native' && allowance !== null && amount !== null && allowance > 0n && allowance < amount && shownAction.type === 'approve' && (
        <p className="mt-1 text-center text-xs text-amber-700">This token needs the old approval reset to zero first. You will confirm two wallet requests.</p>
      )}
      {formError && <p className="mt-2 text-center text-sm text-rose-600">{formError}</p>}
      {txNote && (
        <p className="mt-2 text-center text-sm text-emerald-700">
          {txNote}{' '}
          {txHash && (
            <a className="font-semibold underline" href={bscScanTx(txHash)} target="_blank" rel="noreferrer">
              View on BscScan
            </a>
          )}
        </p>
      )}

      <TokenSelect
        open={picking !== null}
        onClose={() => setPicking(null)}
        tokens={tokens}
        balances={balanceMap}
        onSelect={(token) => {
          if (picking === 'in') onTokenIn(token)
          if (picking === 'out') onTokenOut(token)
        }}
        onAddCustom={onAddCustom}
        onRemoveCustom={onRemoveCustom}
      />
    </section>
  )
}

function AmountBox({
  label,
  token,
  amount,
  editable,
  usd,
  balance,
  onAmount,
  onPick,
  onMax,
  testId,
}: {
  label: string
  token: Token
  amount: string
  editable?: boolean
  usd: number | null
  balance: bigint | null
  onAmount?: (value: string) => void
  onPick: () => void
  onMax?: () => void
  testId: string
}) {
  return (
    <div className="rounded-2xl bg-mist p-3 ring-1 ring-inset ring-black/5">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{label}</span>
        <span>
          Balance: {balance === null ? '—' : formatTokenAmount(balance, token.decimals, 4)}
          {onMax && (
            <button type="button" onClick={onMax} className="ml-2 font-semibold text-brand-600">
              Max
            </button>
          )}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          {editable ? (
            <input
              data-testid={testId}
              value={amount}
              onChange={(event) => onAmount?.(event.target.value)}
              inputMode="decimal"
              placeholder="0.0"
              aria-label={label}
              className="w-full bg-transparent text-3xl font-semibold outline-none"
            />
          ) : (
            <div data-testid={testId} className="truncate text-3xl font-semibold" aria-label={label}>
              {amount || '0.0'}
            </div>
          )}
          <div className="text-xs text-muted">
            ≈ {amount.trim() === '' || /^0+(?:\.0+)?$/.test(amount.trim()) ? '$0.00' : formatUsd(usd)}
          </div>
        </div>
        <button
          type="button"
          onClick={onPick}
          className="flex items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-3 shadow-sm ring-1 ring-black/5"
        >
          <TokenIcon token={token} size="sm" />
          <span className="font-semibold">{token.symbol}</span>
          <span aria-hidden="true" className="text-xs text-muted">
            ▾
          </span>
        </button>
      </div>
    </div>
  )
}

function Row({
  label,
  value,
  detail,
  testId,
  danger,
}: {
  label: string
  value: string
  detail?: string
  testId?: string
  danger?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-muted" title={detail}>
        {label}
      </dt>
      <dd data-testid={testId} className={`text-right font-medium ${danger ? 'text-rose-600' : 'text-ink'}`}>
        {value}
      </dd>
    </div>
  )
}
