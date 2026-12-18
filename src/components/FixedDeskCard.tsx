import { useEffect, useState } from 'react'
import type { Address } from 'viem'
import { useWallet, type SignerState } from '../context/WalletContext'
import { waitForTx } from '../lib/chain'
import { shortError } from '../lib/errors'
import { directionLabel, directionSymbols, formatDeskAmount, parseDeskAmount, type DeskDirection } from '../lib/fixedDesk'
import { parseTokenAmount } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { DEFAULT_RATE, formatRate, inversePerUsdt, quoteAtRate } from '../lib/rate'
import { SECRET_ERROR, looksLikeSecret } from '../lib/validation'
import { sendErc20Transfer } from '../lib/wallet'

type PublicConfig = { rateUsdtPerItlg: string; ready: boolean; hasItlgContract: boolean }
type PublicOrder = {
  id: string
  direction: DeskDirection
  amountIn: string
  amountOut: string
  rateUsdtPerItlg: string
  paySymbol: 'ITLG' | 'USDT'
  receiveSymbol: 'ITLG' | 'USDT'
  userReceive: string
  txHash: string
  status: string
  createdAt: number
}

export function FixedDeskCard() {
  const { t } = useI18n()
  const wallet = useWallet()
  const [direction, setDirection] = useState<DeskDirection>('itlg-to-usdt')
  const [amountText, setAmountText] = useState('')
  const [config, setConfig] = useState<PublicConfig>({ rateUsdtPerItlg: DEFAULT_RATE, ready: false, hasItlgContract: false })
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<PublicOrder | null>(null)
  const [itlgView, setItlgView] = useState(false)

  useEffect(() => {
    let stop = false
    async function load() {
      try {
        const response = await fetch('/api/public-config', { credentials: 'same-origin' })
        if (!response.ok) return
        const body = (await response.json()) as Partial<PublicConfig>
        if (stop || typeof body.rateUsdtPerItlg !== 'string' || typeof body.ready !== 'boolean') return
        setConfig({
          rateUsdtPerItlg: body.rateUsdtPerItlg,
          ready: body.ready,
          hasItlgContract: Boolean(body.hasItlgContract),
        })
      } catch {
        /* The desk keeps the published default until the server answers. */
      } finally {
        if (!stop) setLoaded(true)
      }
    }
    void load()
    const timer = window.setInterval(() => void load(), 15000)
    window.addEventListener('focus', load)
    return () => {
      stop = true
      window.clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [])

  const connected = direction === 'usdt-to-itlg' ? Boolean(wallet.signer) : isInterlinkSigner(wallet.signer)
  const parsed = parseDeskAmount(amountText)
  const payout = parsed === null ? null : safeQuote(direction, parsed, config.rateUsdtPerItlg)
  const symbols = directionSymbols(direction)
  const inverse = inversePerUsdt(config.rateUsdtPerItlg)
  const amountReady = parsed !== null && parsed > 0n && payout !== null && payout > 0n
  const canSwap = config.ready && !busy && (direction === 'itlg-to-usdt' || !connected || amountReady)

  function onSecretAware(value: string, commit: (next: string) => void) {
    if (looksLikeSecret(value)) {
      commit('')
      setError(SECRET_ERROR)
      return
    }
    commit(value)
    setError(null)
  }

  async function openItlgView() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/itlg-receive', { credentials: 'same-origin' })
      const body = (await response.json().catch(() => null)) as { ready?: boolean; error?: string } | null
      if (!response.ok || body?.ready !== true) {
        setItlgView(false)
        setError(t('desk.itlgNotReady'))
        return
      }
      setItlgView(true)
    } catch (loadError) {
      setError(shortError(loadError))
    } finally {
      setBusy(false)
    }
  }

  async function onCekSwap() {
    if (!itlgView) {
      setError(t('desk.itlgNotReady'))
      return
    }
    if (!isInterlinkSigner(wallet.signer) || !wallet.signer) {
      setError(null)
      wallet.openConnect()
      return
    }
    if (parsed === null || parsed <= 0n) {
      setError(t('desk.notReady'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const signer = wallet.signer
      const response = await fetch('/api/orders', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          direction: 'itlg-to-usdt',
          amount: amountText,
          walletAddress: signer.address,
          userItlg: signer.address,
          userUsdt: signer.address,
          txHash: '',
        }),
      })
      const body = (await response.json().catch(() => null)) as { order?: PublicOrder; error?: string } | null
      if (!response.ok || !body?.order) {
        setError(body?.error || 'The order was not recorded.')
        return
      }
      setOrder(body.order)
      setItlgView(false)
    } catch (swapError) {
      setError(shortError(swapError))
    } finally {
      setBusy(false)
    }
  }

  async function onSwap() {
    if (direction === 'itlg-to-usdt') {
      await openItlgView()
      return
    }
    if (!connected || !wallet.signer) {
      setError(null)
      wallet.openConnect()
      return
    }
    if (parsed === null || parsed <= 0n) {
      setError(t('desk.notReady'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      let txHash = ''
      const signer = wallet.signer
      const sendOnChain = direction === 'usdt-to-itlg'
      if (sendOnChain) {
        const targetResponse = await fetch('/api/swap-target', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ direction }),
        })
        const target = (await targetResponse.json().catch(() => null)) as { to?: string; token?: string; error?: string } | null
        if (!targetResponse.ok || !target?.to || !target.token) {
          setError(target?.error || t('desk.notReady'))
          return
        }
        const wei = parseTokenAmount(amountText, 18)
        if (wei === null || wei <= 0n) {
          setError(t('desk.notReady'))
          return
        }
        try {
          const hash = await sendErc20Transfer(signer.provider, signer.address, target.token as Address, target.to as Address, wei)
          await waitForTx(hash)
          txHash = hash
        } catch (sendError) {
          setError(shortError(sendError))
          return
        }
      }
      const response = await fetch('/api/orders', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          direction,
          amount: amountText,
          walletAddress: signer.address,
          userItlg: signer.address,
          userUsdt: signer.address,
          txHash,
        }),
      })
      const body = (await response.json().catch(() => null)) as { order?: PublicOrder; error?: string } | null
      if (!response.ok || !body?.order) {
        setError(txHash ? `${body?.error || 'The order was not recorded.'} ${txHash}` : body?.error || 'The order was not recorded.')
        return
      }
      setOrder(body.order)
    } catch (swapError) {
      setError(shortError(swapError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section data-testid="fixed-desk" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5">
      <h1 className="text-lg font-semibold">{t('desk.title')}</h1>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <DirectionButton
          testId="desk-direction-itlg"
          pressed={direction === 'itlg-to-usdt'}
          onClick={() => {
            setDirection('itlg-to-usdt')
            setItlgView(false)
            setError(null)
          }}
        >
          {t('desk.itlgToUsdt')}
        </DirectionButton>
        <button
          type="button"
          aria-label={t('desk.switchDirection')}
          onClick={() => {
            setDirection((current) => (current === 'itlg-to-usdt' ? 'usdt-to-itlg' : 'itlg-to-usdt'))
            setItlgView(false)
            setError(null)
          }}
          className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-white text-brand-500"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
            <path d="M4 7h12M13 4l3 3-3 3M16 13H4M7 10l-3 3 3 3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <DirectionButton
          testId="desk-direction-usdt"
          pressed={direction === 'usdt-to-itlg'}
          onClick={() => {
            setDirection('usdt-to-itlg')
            setItlgView(false)
            setError(null)
          }}
        >
          {t('desk.usdtToItlg')}
        </DirectionButton>
      </div>
      <p data-testid="fixed-rate" className="mt-3 text-sm font-semibold text-ink">
        {t('desk.rate', { rate: formatRate(config.rateUsdtPerItlg) })}
      </p>
      {inverse && <p className="text-xs text-muted">{t('desk.inverse', { amount: inverse })}</p>}
      {loaded && !config.ready && (
        <p data-testid="desk-not-ready" className="mt-3 rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('desk.notReady')}
        </p>
      )}
      {order && (
        <div data-testid="desk-processing" role="status" className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{t('desk.processing')}</p>
            <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-amber-800">{t('desk.badge')}</span>
          </div>
          <p className="mt-1 text-xs" data-testid="desk-order-id">
            {order.id}
          </p>
          <p className="mt-1">
            {directionLabel(order.direction)} · {order.amountIn} {order.paySymbol} → {order.amountOut} {order.receiveSymbol}
          </p>
          <p className="mt-1 break-all text-xs">
            {t('desk.yourReceive')} {order.userReceive}
          </p>
        </div>
      )}
      {direction === 'itlg-to-usdt' && itlgView ? (
        <div data-testid="itlg-swap-view" className="mt-3 rounded-2xl bg-mist px-3 py-3">
          <p className="text-sm leading-6 text-ink">{t('desk.sendItlg')}</p>
          <AmountBox label={t('desk.pay')} symbol="ITLG" value={amountText} testId="desk-amount" onChange={(value) => onSecretAware(value, setAmountText)} />
          <AmountBox
            label={t('desk.receive')}
            symbol="USDT"
            value={payout === null ? '' : formatDeskAmount(payout)}
            testId="desk-receive"
            readOnly
          />
        </div>
      ) : direction === 'usdt-to-itlg' && connected ? (
        <>
          <AmountBox label={t('desk.pay')} symbol={symbols.pay} value={amountText} testId="desk-amount" onChange={(value) => onSecretAware(value, setAmountText)} />
          <AmountBox
            label={t('desk.receive')}
            symbol={symbols.receive}
            value={payout === null ? '' : formatDeskAmount(payout)}
            testId="desk-receive"
            readOnly
          />
        </>
      ) : direction === 'usdt-to-itlg' ? (
        <p data-testid="desk-connect-hint" className="mt-3 text-sm text-muted">
          {t('desk.connectWallet')}
        </p>
      ) : null}
      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      {direction === 'itlg-to-usdt' && itlgView ? (
        <button
          type="button"
          data-testid="desk-cek-swap"
          disabled={busy || !amountReady}
          onClick={() => void onCekSwap()}
          className="mt-4 h-11 w-full rounded-2xl bg-brand-500 text-sm font-semibold text-white disabled:bg-brand-100 disabled:text-brand-700"
        >
          {busy ? t('desk.swapBusy') : t('desk.cekSwap')}
        </button>
      ) : (
        <button
          type="button"
          data-testid="desk-swap"
          disabled={!canSwap}
          onClick={() => void onSwap()}
          className="mt-4 h-11 w-full rounded-2xl bg-brand-500 text-sm font-semibold text-white disabled:bg-brand-100 disabled:text-brand-700"
        >
          {busy ? t('desk.swapBusy') : t('desk.swap')}
        </button>
      )}
      <p className="mt-3 text-xs leading-5 text-muted">{t('desk.nonCustodial')}</p>
    </section>
  )
}

function isInterlinkSigner(signer: SignerState | null): boolean {
  if (!signer) return false
  if (signer.catalogId === 'itlx') return true
  return /itlx|interlink/i.test(`${signer.walletName} ${signer.rdns ?? ''}`)
}

function safeQuote(direction: DeskDirection, amount: bigint, rate: string): bigint | null {
  try {
    return quoteAtRate(direction, amount, rate)
  } catch {
    return null
  }
}

function DirectionButton({
  children,
  pressed,
  onClick,
  testId,
}: {
  children: string
  pressed: boolean
  onClick: () => void
  testId: string
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-10 rounded-2xl text-sm font-semibold ${pressed ? 'bg-brand-500 text-white' : 'bg-mist text-ink'}`}
    >
      {children}
    </button>
  )
}

function AmountBox({
  label,
  symbol,
  value,
  testId,
  readOnly,
  onChange,
}: {
  label: string
  symbol: string
  value: string
  testId: string
  readOnly?: boolean
  onChange?: (value: string) => void
}) {
  return (
    <label className="mt-3 block rounded-2xl bg-mist px-3 py-3">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <span className="mt-1 flex items-center gap-2">
        {readOnly ? (
          <span data-testid={testId} className="w-full text-2xl font-semibold">
            {value}
          </span>
        ) : (
          <input
            data-testid={testId}
            value={value}
            inputMode="decimal"
            onChange={onChange ? (event) => onChange(event.target.value) : undefined}
            className="w-full bg-transparent text-2xl font-semibold outline-none"
          />
        )}
        <span className="shrink-0 text-sm font-semibold">{symbol}</span>
      </span>
    </label>
  )
}

