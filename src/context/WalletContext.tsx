import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getAddress, type Address } from 'viem'
import { shortError } from '../lib/errors'
import {
  matchCatalog,
  requestProviderRefresh,
  watchProviders,
  type CatalogId,
  type Eip1193Provider,
  type LiveProvider,
} from '../lib/providers'
import { isDisconnected, loadSignerHint, loadWatchAddress, markDisconnected, saveSignerHint, saveWatchAddress } from '../lib/storage'
import { connectInjected, ensureBsc, parseChainId, readChainId, tryRevoke } from '../lib/wallet'

export type SignerState = {
  address: Address
  chainId: number
  provider: Eip1193Provider
  providerId: string
  walletName: string
  rdns?: string
  catalogId: CatalogId | null
}

type WalletContextValue = {
  providers: LiveProvider[]
  signer: SignerState | null
  watchAddress: Address | null
  connectOpen: boolean
  connectingId: string | null
  error: string | null
  openConnect: () => void
  closeConnect: () => void
  connect: (providerId: string) => Promise<void>
  disconnectSigner: () => Promise<void>
  setWatchAddress: (address: Address | null) => void
  switchToBsc: () => Promise<void>
  clearError: () => void
}

const WalletContext = createContext<WalletContextValue | null>(null)

export function WalletProvider({ children }: { children: ReactNode }) {
  const [providers, setProviders] = useState<LiveProvider[]>([])
  const [signer, setSigner] = useState<SignerState | null>(null)
  const [watchAddress, setWatchState] = useState<Address | null>(() => loadWatchAddress())
  const [connectOpen, setConnectOpen] = useState(false)
  const [connectingId, setConnectingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => watchProviders(setProviders), [])

  useEffect(() => {
    if (connectOpen) requestProviderRefresh()
  }, [connectOpen])

  useEffect(() => {
    if (signer || isDisconnected()) return
    const hint = loadSignerHint()
    if (!hint) return
    const match = providers.find((provider) => {
      if (hint.rdns && provider.rdns && provider.rdns.toLowerCase() === hint.rdns.toLowerCase()) return true
      return Boolean(hint.catalogId && matchCatalog(provider) === hint.catalogId)
    })
    if (!match) return
    let cancelled = false
    void match.provider
      .request({ method: 'eth_accounts' })
      .then(async (accounts) => {
        if (cancelled || !Array.isArray(accounts) || typeof accounts[0] !== 'string' || !accounts[0]) return
        const address = getAddress(accounts[0])
        const chainId = await readChainId(match.provider)
        if (cancelled) return
        setSigner({
          address,
          chainId,
          provider: match.provider,
          providerId: match.id,
          walletName: match.name,
          rdns: match.rdns,
          catalogId: matchCatalog(match),
        })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [providers, signer])

  useEffect(() => {
    if (!signer) return
    const provider = signer.provider
    const onAccounts = (accounts: unknown) => {
      if (!Array.isArray(accounts) || typeof accounts[0] !== 'string' || !accounts[0]) {
        setSigner(null)
        return
      }
      try {
        const address = getAddress(accounts[0])
        setSigner((current) => (current ? { ...current, address } : current))
      } catch {
        setSigner(null)
      }
    }
    const onChain = (chainId: unknown) => {
      try {
        const next = parseChainId(chainId)
        setSigner((current) => (current ? { ...current, chainId: next } : current))
      } catch {
        // Ignore unreadable chain events.
      }
    }
    provider.on?.('accountsChanged', onAccounts)
    provider.on?.('chainChanged', onChain)
    return () => {
      provider.removeListener?.('accountsChanged', onAccounts)
      provider.removeListener?.('chainChanged', onChain)
    }
  }, [signer])

  const openConnect = useCallback(() => {
    setError(null)
    setConnectOpen(true)
  }, [])
  const closeConnect = useCallback(() => setConnectOpen(false), [])
  const clearError = useCallback(() => setError(null), [])

  const connect = useCallback(
    async (providerId: string) => {
      const match = providers.find((item) => item.id === providerId)
      if (!match) {
        setError('That wallet is no longer available. Reopen this dialog and try again.')
        return
      }
      setConnectingId(providerId)
      setError(null)
      try {
        const session = await connectInjected(match.provider)
        const catalogId = matchCatalog(match)
        setSigner({
          address: session.address,
          chainId: session.chainId,
          provider: match.provider,
          providerId: match.id,
          walletName: match.name,
          rdns: match.rdns,
          catalogId,
        })
        saveSignerHint({ rdns: match.rdns, catalogId: catalogId ?? undefined, name: match.name })
        setConnectOpen(false)
      } catch (connectError) {
        setError(shortError(connectError))
      } finally {
        setConnectingId(null)
      }
    },
    [providers],
  )

  const disconnectSigner = useCallback(async () => {
    const current = signer
    setSigner(null)
    markDisconnected()
    if (current) await tryRevoke(current.provider)
  }, [signer])

  const setWatchAddress = useCallback((address: Address | null) => {
    setWatchState(address)
    saveWatchAddress(address)
  }, [])

  const switchToBsc = useCallback(async () => {
    if (!signer) return
    setError(null)
    try {
      await ensureBsc(signer.provider)
      const chainId = await readChainId(signer.provider)
      setSigner((current) => (current ? { ...current, chainId } : current))
    } catch (switchError) {
      setError(shortError(switchError))
      setConnectOpen(true)
    }
  }, [signer])

  const value = useMemo<WalletContextValue>(
    () => ({
      providers,
      signer,
      watchAddress,
      connectOpen,
      connectingId,
      error,
      openConnect,
      closeConnect,
      connect,
      disconnectSigner,
      setWatchAddress,
      switchToBsc,
      clearError,
    }),
    [
      providers,
      signer,
      watchAddress,
      connectOpen,
      connectingId,
      error,
      openConnect,
      closeConnect,
      connect,
      disconnectSigner,
      setWatchAddress,
      switchToBsc,
      clearError,
    ],
  )

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}

export function useWallet(): WalletContextValue {
  const value = useContext(WalletContext)
  if (!value) throw new Error('useWallet must be used within WalletProvider')
  return value
}
