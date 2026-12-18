import type { Address } from 'viem'
import { classifyAddressInput, isSupportedDecimals, sanitizeLabel } from './validation'
import type { Token } from './types'
import type { CatalogId } from './providers'

const CUSTOM_KEY = 'intlinkswap.customTokens.v1'
const WATCH_KEY = 'intlinkswap.watchAddress.v1'
const SIGNER_KEY = 'intlinkswap.signerHint.v1'
const DISCONNECTED_KEY = 'intlinkswap.disconnected'

export type SignerHint = {
  rdns?: string
  catalogId?: CatalogId
  name?: string
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export function loadCustomTokens(): Token[] {
  const parsed = readJson(CUSTOM_KEY)
  if (!Array.isArray(parsed)) return []
  const tokens: Token[] = []
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue
    const record = item as { address?: unknown; symbol?: unknown; name?: unknown; decimals?: unknown }
    if (typeof record.address !== 'string' || typeof record.decimals !== 'number') continue
    const classified = classifyAddressInput(record.address)
    if (!classified.ok || !isSupportedDecimals(record.decimals)) continue
    tokens.push({
      address: classified.address,
      symbol: sanitizeLabel(typeof record.symbol === 'string' ? record.symbol : '', 20, 'TOKEN'),
      name: sanitizeLabel(typeof record.name === 'string' ? record.name : '', 64, 'Token'),
      decimals: record.decimals,
      custom: true,
    })
  }
  return tokens
}

export function saveCustomTokens(tokens: Token[]): void {
  const payload = tokens
    .filter((token) => token.address !== 'native')
    .map((token) => ({
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      decimals: token.decimals,
    }))
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(payload))
}

export function loadWatchAddress(): Address | null {
  try {
    const raw = localStorage.getItem(WATCH_KEY)
    if (!raw) return null
    const parsed = classifyAddressInput(raw)
    return parsed.ok ? parsed.address : null
  } catch {
    return null
  }
}

export function saveWatchAddress(address: Address | null): void {
  if (!address) {
    localStorage.removeItem(WATCH_KEY)
    return
  }
  const parsed = classifyAddressInput(address)
  if (!parsed.ok) {
    localStorage.removeItem(WATCH_KEY)
    return
  }
  localStorage.setItem(WATCH_KEY, parsed.address)
}

export function loadSignerHint(): SignerHint | null {
  try {
    const raw = sessionStorage.getItem(SIGNER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SignerHint
    if (!parsed || typeof parsed !== 'object') return null
    return parsed
  } catch {
    return null
  }
}

export function saveSignerHint(hint: SignerHint): void {
  sessionStorage.setItem(SIGNER_KEY, JSON.stringify(hint))
  sessionStorage.removeItem(DISCONNECTED_KEY)
}

export function markDisconnected(): void {
  sessionStorage.setItem(DISCONNECTED_KEY, '1')
  sessionStorage.removeItem(SIGNER_KEY)
}

export function isDisconnected(): boolean {
  return sessionStorage.getItem(DISCONNECTED_KEY) === '1'
}
