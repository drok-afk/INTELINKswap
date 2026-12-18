import { useEffect, useMemo, useState } from 'react'
import { ConnectModal } from './components/ConnectModal'
import { FixedDeskCard } from './components/FixedDeskCard'
import { Logo } from './components/Logo'
import { MarketsCard } from './components/MarketsCard'
import { OwnerGate } from './components/OwnerGate'
import { PoolPanel } from './components/PoolPanel'
import { PortfolioPanel } from './components/PortfolioPanel'
import { StaticPanel } from './components/StaticPanel'
import { SwapCard } from './components/SwapCard'
import { WalletProvider, useWallet } from './context/WalletContext'
import { readTokenMeta } from './lib/chain'
import { BSC_CHAIN_ID, FACTORY, ROUTER } from './lib/constants'
import { shortAddress } from './lib/format'
import { LANGS, LANG_LABEL, useI18n, I18nProvider } from './lib/i18n'
import { findKnownToken, mergeTokens, tokenKey, BNB, USDT_TOKEN } from './lib/tokens'
import { loadCustomTokens, saveCustomTokens } from './lib/storage'
import type { MarketPair, TabId, Token } from './lib/types'
import { sanitizeLabel } from './lib/validation'
import type { Address } from 'viem'

const OWNER_PATH = '/gate/intlink-owner'

const TAB_IDS: TabId[] = ['swap', 'perp', 'pool', 'staking', 'portfolio']

export function App() {
  const [path, setPath] = useState(() => window.location.pathname)
  useEffect(() => {
    const sync = () => setPath(window.location.pathname)
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  if (path === OWNER_PATH) return <OwnerGate />
  return (
    <I18nProvider>
      <WalletProvider>
        <Shell />
        <ConnectModal />
      </WalletProvider>
    </I18nProvider>
  )
}

function Shell() {
  const { t, lang, setLang } = useI18n()
  const wallet = useWallet()
  const [tab, setTab] = useState<TabId>('swap')
  const [custom, setCustom] = useState<Token[]>(() => loadCustomTokens())
  const [tokenIn, setTokenIn] = useState<Token>(BNB)
  const [tokenOut, setTokenOut] = useState<Token>(USDT_TOKEN)
  const [swapMode, setSwapMode] = useState<'fixed' | 'dex'>('fixed')
  const tokens = useMemo(() => mergeTokens(custom), [custom])

  useEffect(() => {
    saveCustomTokens(custom.filter((token) => token.custom))
  }, [custom])

  function addCustom(token: Token) {
    if (token.address === 'native' || findKnownToken(token.address)) return
    setCustom((current) => (current.some((item) => tokenKey(item) === tokenKey(token)) ? current : [...current, { ...token, custom: true }]))
  }

  function removeCustom(address: string) {
    const needle = address.toLowerCase()
    setCustom((current) => current.filter((token) => token.address === 'native' || token.address.toLowerCase() !== needle))
    setTokenIn((current) => (current.address !== 'native' && current.address.toLowerCase() === needle ? BNB : current))
    setTokenOut((current) => (current.address !== 'native' && current.address.toLowerCase() === needle ? USDT_TOKEN : current))
  }

  async function resolveToken(address: Address, symbol: string, name: string): Promise<Token> {
    const known = findKnownToken(address)
    if (known) return known
    const meta = await readTokenMeta(address)
    return {
      address,
      symbol: meta.symbol || sanitizeLabel(symbol, 20, 'TOKEN'),
      name: meta.name || sanitizeLabel(name, 64, 'Token'),
      decimals: meta.decimals,
      custom: true,
    }
  }

  async function onPickPair(pair: MarketPair) {
    const base = await resolveToken(pair.baseAddress, pair.baseSymbol, pair.baseName)
    const quote = await resolveToken(pair.quoteAddress, pair.quoteSymbol, pair.quoteName)
    if (base.custom) addCustom(base)
    if (quote.custom) addCustom(quote)
    setTokenIn(base)
    setTokenOut(quote)
    setSwapMode('dex')
    setTab('swap')
  }

  const accountLabel = wallet.signer
    ? shortAddress(wallet.signer.address)
    : wallet.watchAddress
      ? `${t('watching')} ${shortAddress(wallet.watchAddress)}`
      : t('connect')

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-3 py-3 sm:flex-nowrap sm:gap-3 sm:px-4">
          <div className="flex items-center gap-2" data-testid="brand">
            <Logo className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
            <div className="whitespace-nowrap text-[15px] font-bold tracking-tight sm:text-[17px]">
              <span>Interlink</span>
              <span className="text-brand-500">Swap</span>
            </div>
          </div>
          <div className="ml-auto flex max-w-full items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              data-testid="network-badge"
              onClick={() => {
                if (wallet.signer && wallet.signer.chainId !== BSC_CHAIN_ID) void wallet.switchToBsc()
              }}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold sm:px-3 sm:py-1.5 sm:text-xs ${
                wallet.signer && wallet.signer.chainId !== BSC_CHAIN_ID ? 'bg-amber-50 text-amber-800' : 'bg-mist text-ink'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full sm:h-2 sm:w-2 ${
                  wallet.signer && wallet.signer.chainId !== BSC_CHAIN_ID ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              {wallet.signer && wallet.signer.chainId !== BSC_CHAIN_ID ? t('wrongNetwork') : t('network')}
            </button>
            <button
              type="button"
              data-testid="connect-button"
              onClick={wallet.openConnect}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold sm:px-4 sm:py-2 ${
                wallet.signer || wallet.watchAddress ? 'bg-white text-ink ring-1 ring-line' : 'bg-brand-500 text-white'
              }`}
            >
              {accountLabel}
            </button>
          </div>
        </div>
        <div className="mx-auto flex max-w-6xl items-end gap-2 px-3">
          <div role="tablist" aria-label="Sections" className="flex min-w-0 flex-1 items-end justify-between sm:justify-start sm:gap-1">
            {TAB_IDS.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                data-testid={`tab-${id}`}
                onClick={() => setTab(id)}
                className={`min-w-0 border-b-2 px-0.5 py-3 text-center text-[11px] font-semibold leading-none tracking-tight sm:px-3 sm:text-sm sm:tracking-normal ${
                  tab === id ? 'border-brand-500 text-brand-500' : 'border-transparent text-muted'
                }`}
              >
                {t(`nav.${id}`)}
              </button>
            ))}
          </div>
          <label className="mb-2 shrink-0">
            <span className="sr-only">{t('lang.label')}</span>
            <select
              data-testid="lang-select"
              aria-label={t('lang.label')}
              value={lang}
              onChange={(event) => setLang(event.target.value as (typeof LANGS)[number])}
              className="rounded-full bg-mist px-2 py-1 text-xs font-semibold"
            >
              {LANGS.map((code) => (
                <option key={code} value={code}>
                  {LANG_LABEL[code]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {wallet.signer && wallet.signer.chainId !== BSC_CHAIN_ID && (
        <div className="bg-amber-50 text-amber-950">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm">
            <p>{t('banner.wrong', { chain: String(wallet.signer.chainId) })}</p>
            <button type="button" onClick={() => void wallet.switchToBsc()} className="font-semibold underline">
              {t('switch')}
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-10 pt-4 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start">
        <div>
          {tab === 'swap' && (
            <>
              <div role="tablist" aria-label="Swap mode" className="mb-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  role="tab"
                  aria-selected={swapMode === 'fixed'}
                  data-testid="mode-fixed"
                  onClick={() => setSwapMode('fixed')}
                  className={`rounded-full px-3 py-2 text-sm font-semibold ${
                    swapMode === 'fixed' ? 'bg-brand-500 text-white' : 'bg-white text-ink ring-1 ring-line'
                  }`}
                >
                  {t('mode.fixed')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={swapMode === 'dex'}
                  data-testid="mode-dex"
                  onClick={() => setSwapMode('dex')}
                  className={`rounded-full px-3 py-2 text-sm font-semibold ${
                    swapMode === 'dex' ? 'bg-brand-500 text-white' : 'bg-white text-ink ring-1 ring-line'
                  }`}
                >
                  {t('mode.dex')}
                </button>
              </div>
              {swapMode === 'fixed' ? (
                <FixedDeskCard />
              ) : (
                <SwapCard
                  tokenIn={tokenIn}
                  tokenOut={tokenOut}
                  tokens={tokens}
                  onTokenIn={setTokenIn}
                  onTokenOut={setTokenOut}
                  onFlip={() => {
                    setTokenIn(tokenOut)
                    setTokenOut(tokenIn)
                  }}
                  onAddCustom={addCustom}
                  onRemoveCustom={removeCustom}
                />
              )}
            </>
          )}
          {tab === 'perp' && <StaticPanel kind="perp" />}
          {tab === 'staking' && <StaticPanel kind="staking" />}
          {tab === 'pool' && (
            <PoolPanel initialA={tokenIn} initialB={tokenOut} tokens={tokens} onAddCustom={addCustom} onRemoveCustom={removeCustom} />
          )}
          {tab === 'portfolio' && <PortfolioPanel tokens={tokens} />}
        </div>
        <div className={tab === 'swap' ? 'block' : 'hidden lg:block'}>
          <MarketsCard onPick={onPickPair} />
        </div>
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-8 text-xs leading-5 text-muted">
        <p>{t('footer', { router: shortAddress(ROUTER), factory: shortAddress(FACTORY) })}</p>
      </footer>
    </div>
  )
}
