import { describe, expect, it } from 'vitest'
import { CAKE, USDT, WBNB } from './constants'
import { CAKE_TOKEN, ETH_TOKEN, USDT_TOKEN, WBNB_TOKEN, BNB } from './tokens'
import {
  applySlippage,
  buildCandidatePaths,
  feeDescription,
  getAmountOut,
  isWrapPair,
  lpSharePercent,
  marginalAmountOut,
  maxSpendable,
  NATIVE_GAS_RESERVE,
  percentToBps,
  priceImpactPercent,
  quoteLocal,
  routerFunctionName,
  underlyingForLp,
} from './swapMath'

describe('PancakeSwap V2 quote math', () => {
  it('matches the 0.25% constant-product formula', () => {
    expect(getAmountOut(1000n, 100_000n, 200_000n)).toBe(1975n)
    expect(quoteLocal(1000n, [{ reserveIn: 100_000n, reserveOut: 200_000n }])).toBe(1975n)
    expect(getAmountOut(0n, 100_000n, 200_000n)).toBe(0n)
    expect(getAmountOut(1000n, 0n, 200_000n)).toBe(0n)
  })

  it('separates the pool fee from price impact', () => {
    const hops = [{ reserveIn: 100_000n, reserveOut: 200_000n }]
    expect(marginalAmountOut(1000n, hops)).toBe(1995n)
    const impact = priceImpactPercent(1975n, 1995n)
    expect(impact).toBeCloseTo(Number((20n * 1_000_000n) / 1995n) / 10_000, 10)
    expect(priceImpactPercent(10n, 0n)).toBeNull()
    expect(priceImpactPercent(10n, 10n)).toBe(0)
  })

  it('applies slippage to minimum received', () => {
    expect(applySlippage(1975n, 50)).toBe(1965n)
    expect(applySlippage(10_000_000_000_000_000_000n, 50)).toBe(9_950_000_000_000_000_000n)
    expect(applySlippage(10_000_000_000_000_000_000n, 100)).toBe(9_900_000_000_000_000_000n)
    expect(applySlippage(1_000n, 0)).toBe(1_000n)
    expect(() => applySlippage(1_000n, -1)).toThrow()
    expect(() => applySlippage(1_000n, 5001)).toThrow()
    expect(() => applySlippage(1_000n, 1.5)).toThrow()
  })

  it('parses slippage percent into basis points', () => {
    expect(percentToBps('0.1')).toBe(10)
    expect(percentToBps('0.5')).toBe(50)
    expect(percentToBps('1')).toBe(100)
    expect(percentToBps('50')).toBe(5000)
    expect(percentToBps('50%')).toBe(5000)
    expect(percentToBps('50.01')).toBeNull()
    expect(percentToBps('0.125')).toBeNull()
    expect(percentToBps('-1')).toBeNull()
  })

  it('builds direct and WBNB/USDT routes', () => {
    expect(buildCandidatePaths(BNB, USDT_TOKEN)).toEqual([[WBNB, USDT]])
    const cakeToEth = buildCandidatePaths(CAKE_TOKEN, ETH_TOKEN)
    expect(cakeToEth).toHaveLength(3)
    expect(cakeToEth[0]).toEqual([CAKE, ETH_TOKEN.address])
    expect(cakeToEth[1]).toEqual([CAKE, WBNB, ETH_TOKEN.address])
    expect(cakeToEth[2]).toEqual([CAKE, USDT, ETH_TOKEN.address])
    expect(buildCandidatePaths(BNB, WBNB_TOKEN)).toEqual([])
  })

  it('labels wrap, unwrap, fees, and router methods', () => {
    expect(isWrapPair(BNB, WBNB_TOKEN)).toBe('wrap')
    expect(isWrapPair(WBNB_TOKEN, BNB)).toBe('unwrap')
    expect(isWrapPair(BNB, USDT_TOKEN)).toBeNull()
    expect(feeDescription(1)).toEqual({ label: '0.25%', detail: '0.25% PancakeSwap V2 pool fee' })
    expect(feeDescription(2).label).toBe('0.50%')
    expect(routerFunctionName(BNB, USDT_TOKEN)).toBe('swapExactETHForTokens')
    expect(routerFunctionName(USDT_TOKEN, BNB)).toBe('swapExactTokensForETH')
    expect(routerFunctionName(CAKE_TOKEN, USDT_TOKEN)).toBe('swapExactTokensForTokens')
    expect(routerFunctionName(BNB, WBNB_TOKEN)).toBeNull()
  })

  it('computes LP share and keeps a gas reserve on BNB', () => {
    expect(lpSharePercent(1n, 4n)).toBe(25)
    expect(underlyingForLp(1000n, 1n, 4n)).toBe(250n)
    expect(lpSharePercent(1n, 0n)).toBeNull()
    expect(maxSpendable(NATIVE_GAS_RESERVE, true)).toBe(0n)
    expect(maxSpendable(NATIVE_GAS_RESERVE + 5n, true)).toBe(5n)
    expect(maxSpendable(10n, false)).toBe(10n)
  })
})
