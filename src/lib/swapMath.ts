import { getAddress, type Address } from 'viem'
import { USDT, V2_FEE_DENOMINATOR, V2_FEE_NUMERATOR, WBNB } from './constants'
import type { Token } from './types'

export type HopReserves = {
  reserveIn: bigint
  reserveOut: bigint
}

const SCALE = 10n ** 36n

export function getAmountOut(amountIn: bigint, reserveIn: bigint, reserveOut: bigint): bigint {
  if (amountIn <= 0n || reserveIn <= 0n || reserveOut <= 0n) return 0n
  const amountInWithFee = amountIn * V2_FEE_NUMERATOR
  const numerator = amountInWithFee * reserveOut
  const denominator = reserveIn * V2_FEE_DENOMINATOR + amountInWithFee
  return numerator / denominator
}

export function quoteLocal(amountIn: bigint, hops: HopReserves[]): bigint {
  let amount = amountIn
  for (const hop of hops) {
    amount = getAmountOut(amount, hop.reserveIn, hop.reserveOut)
    if (amount <= 0n) return 0n
  }
  return amount
}

/** Output at the marginal pool price, including the 0.25% fee but not trade size impact. */
export function marginalAmountOut(amountIn: bigint, hops: HopReserves[]): bigint {
  if (amountIn <= 0n || hops.length === 0) return 0n
  let value = amountIn * SCALE
  for (const hop of hops) {
    if (hop.reserveIn <= 0n || hop.reserveOut <= 0n) return 0n
    value = (value * V2_FEE_NUMERATOR * hop.reserveOut) / (V2_FEE_DENOMINATOR * hop.reserveIn)
  }
  return value / SCALE
}

/** Price impact in percent, excluding the flat pool fee. Null when reserves are missing. */
export function priceImpactPercent(amountOut: bigint, spotOut: bigint): number | null {
  if (spotOut <= 0n) return null
  if (amountOut >= spotOut) return 0
  const ppm = ((spotOut - amountOut) * 1_000_000n) / spotOut
  return Number(ppm) / 10_000
}

export function applySlippage(amountOut: bigint, slippageBps: number): bigint {
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 5_000) {
    throw new Error('Slippage must be an integer between 0 and 5000 basis points.')
  }
  return (amountOut * BigInt(10_000 - slippageBps)) / 10_000n
}

export function percentToBps(raw: string): number | null {
  const value = raw.trim().replace('%', '')
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  const bps = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (bps > 5_000) return null
  return bps
}

export function toRouterToken(token: { address: string }): Address {
  if (token.address === 'native') return WBNB
  return getAddress(token.address)
}

export function buildCandidatePaths(tokenIn: { address: string }, tokenOut: { address: string }): Address[][] {
  const start = toRouterToken(tokenIn)
  const end = toRouterToken(tokenOut)
  if (start.toLowerCase() === end.toLowerCase()) return []
  const paths: Address[][] = [[start, end]]
  for (const mid of [WBNB, USDT]) {
    if (mid.toLowerCase() !== start.toLowerCase() && mid.toLowerCase() !== end.toLowerCase()) {
      paths.push([start, mid, end])
    }
  }
  return paths
}

export function isWrapPair(
  tokenIn: { address: string },
  tokenOut: { address: string },
): 'wrap' | 'unwrap' | null {
  const inNative = tokenIn.address === 'native'
  const outNative = tokenOut.address === 'native'
  const inWrapped = tokenIn.address !== 'native' && tokenIn.address.toLowerCase() === WBNB.toLowerCase()
  const outWrapped = tokenOut.address !== 'native' && tokenOut.address.toLowerCase() === WBNB.toLowerCase()
  if (inNative && outWrapped) return 'wrap'
  if (inWrapped && outNative) return 'unwrap'
  return null
}

export function feeDescription(hops: number): { label: string; detail: string } {
  const safeHops = Math.max(0, hops)
  const total = (safeHops * 0.25).toFixed(2)
  return {
    label: `${total}%`,
    detail: safeHops === 1 ? '0.25% PancakeSwap V2 pool fee' : `0.25% on each of ${safeHops} pools`,
  }
}

export function routerFunctionName(
  tokenIn: { address: string },
  tokenOut: { address: string },
): 'swapExactETHForTokens' | 'swapExactTokensForETH' | 'swapExactTokensForTokens' | null {
  if (isWrapPair(tokenIn, tokenOut)) return null
  if (toRouterToken(tokenIn).toLowerCase() === toRouterToken(tokenOut).toLowerCase()) return null
  if (tokenIn.address === 'native') return 'swapExactETHForTokens'
  if (tokenOut.address === 'native') return 'swapExactTokensForETH'
  return 'swapExactTokensForTokens'
}

export function lpSharePercent(lpBalance: bigint, totalSupply: bigint): number | null {
  if (totalSupply <= 0n) return null
  const scaled = (lpBalance * 1_000_000n) / totalSupply
  return Number(scaled) / 10_000
}

export function underlyingForLp(reserve: bigint, lpBalance: bigint, totalSupply: bigint): bigint {
  if (totalSupply <= 0n || lpBalance <= 0n) return 0n
  return (reserve * lpBalance) / totalSupply
}

export const NATIVE_GAS_RESERVE = 2_000_000_000_000_000n

export function maxSpendable(balance: bigint, native: boolean): bigint {
  if (balance <= 0n) return 0n
  if (!native) return balance
  if (balance <= NATIVE_GAS_RESERVE) return 0n
  return balance - NATIVE_GAS_RESERVE
}

export function routeSymbols(tokenIn: Token, tokenOut: Token, path: Address[]): string[] {
  return path.map((address, index) => {
    if (index === 0 && tokenIn.address === 'native') return tokenIn.symbol
    if (index === path.length - 1 && tokenOut.address === 'native') return tokenOut.symbol
    if (address.toLowerCase() === WBNB.toLowerCase()) return tokenIn.address === 'native' && index === 0 ? 'BNB' : 'WBNB'
    if (address.toLowerCase() === USDT.toLowerCase()) return 'USDT'
    if (index === 0) return tokenIn.symbol
    if (index === path.length - 1) return tokenOut.symbol
    return `${address.slice(0, 6)}…${address.slice(-4)}`
  })
}
