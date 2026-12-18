export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>
  on?: (event: string, listener: (...args: unknown[]) => void) => void
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void
  providers?: Eip1193Provider[]
}

export type ProviderFlags = Record<string, boolean>

export type ProviderMeta = {
  id: string
  name: string
  rdns?: string
  icon?: string
  flags: ProviderFlags
  source: 'eip-6963' | 'legacy'
}

export type LiveProvider = ProviderMeta & { provider: Eip1193Provider }

export type CatalogId = 'itlx' | 'metamask' | 'trust' | 'okx' | 'rabby'

export type ConnectRow = {
  id: string
  title: string
  subtitle: string
  detected: boolean
  providerId?: string
  icon?: string
  kind: CatalogId | 'other' | 'discovered'
}

const FLAG_KEYS = [
  'isItlx',
  'isITLX',
  'isItlxWallet',
  'isITLXWallet',
  'isInterLink',
  'isInterlink',
  'isMetaMask',
  'isTrust',
  'isTrustWallet',
  'isOkxWallet',
  'isOKExWallet',
  'isOkx',
  'isRabby',
  'isBitKeep',
  'isBitget',
  'isCoinbaseWallet',
  'isBraveWallet',
  'isPhantom',
  'isTokenPocket',
] as const

const CATALOG: {
  id: CatalogId
  name: string
  rdns: string[]
  flags: string[]
  namePattern: RegExp
}[] = [
  {
    id: 'itlx',
    name: 'ITLX Wallet',
    rdns: ['io.itlx', 'io.itlx.wallet', 'app.itlx', 'com.itlx.wallet'],
    flags: ['isItlx', 'isITLX', 'isItlxWallet', 'isITLXWallet', 'isInterLink', 'isInterlink'],
    namePattern: /itlx|interlink/i,
  },
  {
    id: 'metamask',
    name: 'MetaMask',
    rdns: ['io.metamask', 'io.metamask.mobile'],
    flags: ['isMetaMask'],
    namePattern: /metamask/i,
  },
  {
    id: 'trust',
    name: 'Trust Wallet',
    rdns: ['com.trustwallet.app'],
    flags: ['isTrust', 'isTrustWallet'],
    namePattern: /trust\s*wallet/i,
  },
  {
    id: 'okx',
    name: 'OKX Wallet',
    rdns: ['com.okex.wallet', 'com.okx.wallet'],
    flags: ['isOkxWallet', 'isOKExWallet', 'isOkx'],
    namePattern: /okx|okex/i,
  },
  {
    id: 'rabby',
    name: 'Rabby',
    rdns: ['io.rabby'],
    flags: ['isRabby'],
    namePattern: /rabby/i,
  },
]

const NON_METAMASK_FLAGS = [
  'isTrust',
  'isTrustWallet',
  'isOkxWallet',
  'isOKExWallet',
  'isOkx',
  'isRabby',
  'isBraveWallet',
  'isCoinbaseWallet',
  'isBitKeep',
  'isBitget',
  'isPhantom',
  'isItlx',
  'isITLX',
  'isItlxWallet',
  'isITLXWallet',
  'isInterLink',
  'isInterlink',
  'isTokenPocket',
]

export function readProviderFlags(provider: object): ProviderFlags {
  const record = provider as Record<string, unknown>
  const flags: ProviderFlags = {}
  for (const key of FLAG_KEYS) {
    if (record[key] === true) flags[key] = true
  }
  return flags
}

export function matchCatalog(meta: { name?: string; rdns?: string; flags: ProviderFlags }): CatalogId | null {
  const rdns = (meta.rdns ?? '').toLowerCase()
  if (rdns) {
    if (rdns.includes('itlx') || rdns.includes('interlink')) return 'itlx'
    for (const wallet of CATALOG) {
      if (wallet.rdns.some((item) => rdns === item || rdns.startsWith(`${item}.`) || rdns.endsWith(`.${item}`))) {
        return wallet.id
      }
    }
  }
  const name = meta.name ?? ''
  for (const wallet of CATALOG) {
    if (wallet.namePattern.test(name)) return wallet.id
  }
  for (const wallet of CATALOG) {
    if (!wallet.flags.some((flag) => meta.flags[flag])) continue
    if (wallet.id === 'metamask' && NON_METAMASK_FLAGS.some((flag) => meta.flags[flag])) continue
    return wallet.id
  }
  return null
}

export function guessLegacyName(flags: ProviderFlags): string {
  if (flags.isItlx || flags.isITLX || flags.isItlxWallet || flags.isITLXWallet || flags.isInterLink || flags.isInterlink) {
    return 'ITLX Wallet'
  }
  if (flags.isRabby) return 'Rabby'
  if (flags.isTrust || flags.isTrustWallet) return 'Trust Wallet'
  if (flags.isOkxWallet || flags.isOKExWallet || flags.isOkx) return 'OKX Wallet'
  if (flags.isCoinbaseWallet) return 'Coinbase Wallet'
  if (flags.isBitKeep || flags.isBitget) return 'Bitget Wallet'
  if (flags.isBraveWallet) return 'Brave Wallet'
  if (flags.isPhantom) return 'Phantom'
  if (flags.isMetaMask) return 'MetaMask'
  return 'Injected BEP20 wallet'
}

export function safeIcon(icon?: string): string | undefined {
  if (!icon) return undefined
  if (icon.length > 100_000) return undefined
  if (!/^data:image\/(png|svg\+xml|webp|gif)[;,]/i.test(icon)) return undefined
  if (/<script/i.test(icon)) return undefined
  return icon
}

export function buildConnectRows(providers: ProviderMeta[]): ConnectRow[] {
  const used = new Set<string>()
  const rows: ConnectRow[] = CATALOG.map((wallet) => {
    const match = providers.find((provider) => matchCatalog(provider) === wallet.id)
    if (match) used.add(match.id)
    const detectedName = match && match.name && match.name.toLowerCase() !== wallet.name.toLowerCase() ? ` · ${match.name}` : ''
    return {
      id: wallet.id,
      title: wallet.name,
      subtitle: match
        ? `Detected in this browser${detectedName}`
        : wallet.id === 'itlx'
          ? 'InterLink / ITLX is not injected — paste its public address below'
          : 'Not detected in this browser',
      detected: Boolean(match),
      providerId: match?.id,
      icon: match?.icon,
      kind: wallet.id,
    }
  })

  for (const provider of providers) {
    if (used.has(provider.id)) continue
    if (matchCatalog(provider)) continue
    used.add(provider.id)
    rows.push({
      id: `discovered-${provider.id}`,
      title: provider.name || 'Injected wallet',
      subtitle: 'Detected in this browser',
      detected: true,
      providerId: provider.id,
      icon: provider.icon,
      kind: 'discovered',
    })
  }

  const unmatched = providers.find((provider) => !used.has(provider.id) && matchCatalog(provider) === null)
  rows.push({
    id: 'other',
    title: 'Other BEP20 Wallet',
    subtitle: unmatched
      ? `Use ${unmatched.name || 'the injected wallet'}`
      : providers.length > 0
        ? 'Pick a detected wallet above, or paste a public address'
        : 'No injected wallet found — paste a public address below',
    detected: Boolean(unmatched),
    providerId: unmatched?.id,
    kind: 'other',
  })
  return rows
}

function legacyCandidates(): Eip1193Provider[] {
  const browser = window as Window & {
    trustwallet?: Eip1193Provider
    okxwallet?: Eip1193Provider
    bitkeep?: { ethereum?: Eip1193Provider }
    coinbaseWalletExtension?: Eip1193Provider
  }
  const found: Eip1193Provider[] = []
  const push = (provider?: Eip1193Provider) => {
    if (!provider || typeof provider.request !== 'function') return
    if (found.includes(provider)) return
    found.push(provider)
  }
  const ethereum = window.ethereum as Eip1193Provider | undefined
  ethereum?.providers?.forEach((provider) => push(provider))
  push(ethereum)
  push(browser.trustwallet)
  push(browser.okxwallet)
  push(browser.bitkeep?.ethereum)
  push(browser.coinbaseWalletExtension)
  return found
}

export function watchProviders(onChange: (providers: LiveProvider[]) => void): () => void {
  const map = new Map<string, LiveProvider>()
  const emit = () => onChange([...map.values()])

  const add = (entry: LiveProvider) => {
    const existing = [...map.values()].find((item) => item.provider === entry.provider)
    if (existing) {
      if (existing.source === 'legacy' && entry.source === 'eip-6963') {
        map.delete(existing.id)
        map.set(entry.id, entry)
        emit()
      }
      return
    }
    map.set(entry.id, entry)
    emit()
  }

  const onAnnounce = (event: Event) => {
    const detail = (event as CustomEvent<{ info?: { uuid?: string; name?: string; icon?: string; rdns?: string }; provider?: Eip1193Provider }>).detail
    const info = detail?.info
    const provider = detail?.provider
    if (!info?.uuid || !provider || typeof provider.request !== 'function') return
    add({
      id: String(info.uuid),
      name: String(info.name || 'Wallet'),
      rdns: typeof info.rdns === 'string' ? info.rdns : undefined,
      icon: typeof info.icon === 'string' ? info.icon : undefined,
      flags: readProviderFlags(provider),
      source: 'eip-6963',
      provider,
    })
  }

  const scanLegacy = () => {
    legacyCandidates().forEach((provider, index) => {
      const flags = readProviderFlags(provider)
      add({
        id: `legacy-${index}-${guessLegacyName(flags).replace(/\s+/g, '-').toLowerCase()}`,
        name: guessLegacyName(flags),
        flags,
        source: 'legacy',
        provider,
      })
    })
  }

  const onRescan = () => {
    window.dispatchEvent(new Event('eip6963:requestProvider'))
    scanLegacy()
  }

  window.addEventListener('eip6963:announceProvider', onAnnounce)
  window.addEventListener('intlinkswap:rescan', onRescan)
  onRescan()
  const timer = window.setTimeout(scanLegacy, 500)
  return () => {
    window.removeEventListener('eip6963:announceProvider', onAnnounce)
    window.removeEventListener('intlinkswap:rescan', onRescan)
    window.clearTimeout(timer)
  }
}

export function requestProviderRefresh(): void {
  window.dispatchEvent(new Event('intlinkswap:rescan'))
}
