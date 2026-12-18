import type { Address } from 'viem'
import { BTCB, CAKE, ETH_BEP20, USDC, USDT, WBNB } from './constants'
import type { Token } from './types'

export const BNB: Token = {
  address: 'native',
  symbol: 'BNB',
  name: 'BNB',
  decimals: 18,
}

export const WBNB_TOKEN: Token = {
  address: WBNB,
  symbol: 'WBNB',
  name: 'Wrapped BNB',
  decimals: 18,
}

export const USDT_TOKEN: Token = {
  address: USDT,
  symbol: 'USDT',
  name: 'Tether USD',
  decimals: 18,
}

export const USDC_TOKEN: Token = {
  address: USDC,
  symbol: 'USDC',
  name: 'USD Coin',
  decimals: 18,
}

export const CAKE_TOKEN: Token = {
  address: CAKE,
  symbol: 'CAKE',
  name: 'PancakeSwap Token',
  decimals: 18,
}

export const ETH_TOKEN: Token = {
  address: ETH_BEP20,
  symbol: 'ETH',
  name: 'Ethereum',
  decimals: 18,
}

export const BTCB_TOKEN: Token = {
  address: BTCB,
  symbol: 'BTCB',
  name: 'Bitcoin BEP20',
  decimals: 18,
}

export const KNOWN_TOKENS: Token[] = [
  BNB,
  WBNB_TOKEN,
  USDT_TOKEN,
  USDC_TOKEN,
  CAKE_TOKEN,
  ETH_TOKEN,
  BTCB_TOKEN,
]

export function tokenKey(token: { address: string }): string {
  return token.address === 'native' ? 'native' : token.address.toLowerCase()
}

export function isUsdtToken(token: { address: string }): boolean {
  return token.address !== 'native' && token.address.toLowerCase() === USDT.toLowerCase()
}

export function findKnownToken(address: string): Token | undefined {
  const needle = address.toLowerCase()
  return KNOWN_TOKENS.find((token) => token.address !== 'native' && token.address.toLowerCase() === needle)
}

export function mergeTokens(custom: Token[]): Token[] {
  const seen = new Set(KNOWN_TOKENS.map((token) => tokenKey(token)))
  const extra = custom.filter((token) => token.address !== 'native' && !seen.has(tokenKey(token)))
  return [...KNOWN_TOKENS, ...extra]
}

export function tokenByAddress(tokens: Token[], address: string): Token | undefined {
  const needle = address.toLowerCase()
  return tokens.find((token) => token.address !== 'native' && token.address.toLowerCase() === needle)
}

export function sameToken(a: Token, b: Token): boolean {
  return tokenKey(a) === tokenKey(b)
}

export function asAddress(token: Token): Address | null {
  return token.address === 'native' ? null : token.address
}
