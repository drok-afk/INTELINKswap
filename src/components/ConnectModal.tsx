import { useEffect, useMemo, useRef, useState } from 'react'
import { useWallet } from '../context/WalletContext'
import { shortAddress } from '../lib/format'
import { DETECTED_BADGE, useI18n } from '../lib/i18n'
import { buildConnectRows, safeIcon, type ConnectRow } from '../lib/providers'
import { SECRET_ERROR, classifyAddressInput, looksLikeSecret } from '../lib/validation'
import { Modal } from './Modal'

const ROW_COLOR: Record<ConnectRow['kind'], string> = {
  itlx: 'bg-brand-500',
  metamask: 'bg-orange-500',
  trust: 'bg-sky-500',
  okx: 'bg-zinc-900',
  rabby: 'bg-indigo-500',
  other: 'bg-slate-500',
  discovered: 'bg-violet-500',
}

function rowTestId(row: ConnectRow): string {
  const clean = row.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `wallet-row-${clean || 'wallet'}`
}

export function ConnectModal() {
  const { t, lang } = useI18n()
  const wallet = useWallet()
  const [draft, setDraft] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const rows = useMemo(() => buildConnectRows(wallet.providers), [wallet.providers])
  const parsed = classifyAddressInput(draft)

  useEffect(() => {
    if (!wallet.connectOpen) return
    setDraft('')
    setLocalError(null)
    setHint(null)
  }, [wallet.connectOpen])

  function onDraft(value: string) {
    if (looksLikeSecret(value)) {
      setDraft('')
      setLocalError(SECRET_ERROR)
      return
    }
    setDraft(value)
    setLocalError(null)
  }

  function onRow(row: ConnectRow) {
    if (row.providerId) {
      void wallet.connect(row.providerId)
      return
    }
    setHint(row.kind === 'itlx' ? t('modal.itlxHint') : t('modal.notDetected'))
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  function useAddress() {
    if (!parsed.ok) {
      setLocalError(
        parsed.reason === 'secret'
          ? SECRET_ERROR
          : 'Enter a valid public address: 0x followed by 40 hex characters.',
      )
      return
    }
    wallet.setWatchAddress(parsed.address)
    wallet.closeConnect()
  }

  return (
    <Modal
      open={wallet.connectOpen}
      title={t('modal.title')}
      onClose={wallet.closeConnect}
      testId="connect-modal"
      footer={
        <>
          <h3 className="text-sm font-semibold">{t('modal.addressTitle')}</h3>
          <p className="mt-1 text-xs leading-5 text-muted">{t('modal.addressHelp')}</p>
          <input
            ref={inputRef}
            data-testid="watch-input"
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            placeholder="0x…"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label={t('modal.aria')}
            className="mt-2 w-full rounded-2xl border border-line bg-mist px-3 py-2.5 font-mono text-sm outline-none focus:border-brand-500"
          />
          {localError && <p className="mt-2 text-sm text-rose-600">{localError}</p>}
          <button
            type="button"
            data-testid="watch-submit"
            onClick={useAddress}
            disabled={!parsed.ok}
            className="mt-2 h-11 w-full rounded-2xl bg-brand-500 text-sm font-semibold text-white disabled:bg-brand-100 disabled:text-brand-700"
          >
            {t('modal.use')}
          </button>
          {wallet.watchAddress && (
            <p className="mt-2 text-center text-xs text-muted">
              {t('modal.current')}: {shortAddress(wallet.watchAddress)}
            </p>
          )}
        </>
      }
    >
      <p className="text-sm text-muted">
        {t('modal.lead')}
      </p>

      {wallet.signer && (
        <div className="mt-3 rounded-2xl bg-mist px-3 py-3 text-sm">
          <div className="font-semibold">{t('modal.signing')}</div>
          <div className="mt-1 break-all font-mono text-xs">{wallet.signer.address}</div>
          <div className="mt-1 text-xs text-muted">
            {wallet.signer.walletName} · chain {wallet.signer.chainId}
          </div>
          <button
            type="button"
            onClick={() => void wallet.disconnectSigner()}
            className="mt-2 text-sm font-semibold text-brand-600"
          >
            {t('modal.disconnect')}
          </button>
        </div>
      )}

      {wallet.watchAddress && (
        <div className="mt-3 rounded-2xl bg-brand-50 px-3 py-3 text-sm">
          <div className="font-semibold">{t('modal.watching')}</div>
          <div className="mt-1 break-all font-mono text-xs">{wallet.watchAddress}</div>
          <button
            type="button"
            onClick={() => wallet.setWatchAddress(null)}
            className="mt-2 text-sm font-semibold text-brand-600"
          >
            {t('modal.stop')}
          </button>
        </div>
      )}

      <div className="mt-3 space-y-1.5">
        {rows.map((row) => {
          const icon = safeIcon(row.icon)
          const busy = wallet.connectingId === row.providerId
          return (
            <button
              key={row.id}
              type="button"
              data-testid={rowTestId(row)}
              onClick={() => onRow(row)}
              className="flex w-full items-center gap-3 rounded-2xl border border-line px-3 py-2 text-left hover:border-brand-500/40"
            >
              {icon ? (
                <img src={icon} alt="" className="h-9 w-9 rounded-xl object-cover" />
              ) : (
                <span className={`grid h-9 w-9 place-items-center rounded-xl text-sm font-bold text-white ${ROW_COLOR[row.kind]}`}>
                  {row.title.slice(0, 1)}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{row.title}</span>
                <span className="block text-xs text-muted">
                  {busy ? t('modal.waiting') : row.detected ? t('modal.detected') : row.kind === 'itlx' ? t('modal.itlxHint') : row.kind === 'other' ? t('modal.other') : t('modal.notDetected')}
                </span>
              </span>
              {row.detected && <span className="text-xs font-semibold text-emerald-600">{DETECTED_BADGE[lang]}</span>}
            </button>
          )
        })}
      </div>

      {hint && <p className="mt-3 rounded-2xl bg-mist px-3 py-2 text-sm text-ink">{hint}</p>}
      {wallet.error && <p className="mt-3 text-sm text-rose-600">{wallet.error}</p>}
    </Modal>
  )
}
