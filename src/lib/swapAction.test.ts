import { describe, expect, it } from 'vitest'
import { deriveSwapAction, type SwapActionInput } from './swapAction'

function input(overrides: Partial<SwapActionInput> = {}): SwapActionInput {
  return {
    hasSigner: true,
    hasWatchAddress: false,
    wrongChain: false,
    recipientOk: true,
    sameToken: false,
    wrap: null,
    amountState: 'ok',
    amount: 10n,
    balance: 100n,
    tokenInSymbol: 'CAKE',
    quoting: false,
    quoteAmountOut: 20n,
    minReceived: 19n,
    allowance: 100n,
    needsAllowanceCheck: true,
    highImpact: false,
    impactConfirmed: false,
    pending: null,
    ...overrides,
  }
}

describe('swap button state', () => {
  it('asks for a signing wallet, and keeps watch mode explicit', () => {
    expect(deriveSwapAction(input({ hasSigner: false })).label).toBe('Connect')
    expect(deriveSwapAction(input({ hasSigner: false, hasWatchAddress: true })).label).toBe('Connect a signing wallet')
  })

  it('blocks invalid routes, balances, recipients, and zero minimums', () => {
    expect(deriveSwapAction(input({ wrongChain: true })).label).toBe('Switch to BNB Smart Chain')
    expect(deriveSwapAction(input({ recipientOk: false })).label).toBe('Enter a valid recipient')
    expect(deriveSwapAction(input({ sameToken: true })).label).toBe('Choose two different tokens')
    expect(deriveSwapAction(input({ amountState: 'empty' })).label).toBe('Enter an amount')
    expect(deriveSwapAction(input({ amountState: 'invalid' })).label).toBe('Invalid amount')
    expect(deriveSwapAction(input({ balance: 1n })).label).toBe('Insufficient CAKE balance')
    expect(deriveSwapAction(input({ quoteAmountOut: null })).label).toBe('No PancakeSwap V2 route')
    expect(deriveSwapAction(input({ minReceived: 0n })).label).toBe('Minimum received is zero')
  })

  it('sequences approval before swap and requires a high-impact confirmation', () => {
    expect(deriveSwapAction(input({ allowance: 0n }))).toMatchObject({ type: 'approve', label: 'Approve CAKE' })
    expect(deriveSwapAction(input({ allowance: null })).label).toBe('Checking allowance…')
    expect(deriveSwapAction(input({ highImpact: true, impactConfirmed: false })).label).toBe('Review price impact')
    expect(deriveSwapAction(input({ highImpact: true, impactConfirmed: true })).type).toBe('swap')
    expect(deriveSwapAction(input()).type).toBe('swap')
  })

  it('uses wrap and unwrap instead of the router', () => {
    expect(deriveSwapAction(input({ wrap: 'wrap', needsAllowanceCheck: false })).label).toBe('Wrap BNB')
    expect(deriveSwapAction(input({ wrap: 'unwrap', needsAllowanceCheck: false })).label).toBe('Unwrap WBNB')
    expect(deriveSwapAction(input({ pending: 'swap' })).label).toBe('Confirm in wallet…')
  })
})
