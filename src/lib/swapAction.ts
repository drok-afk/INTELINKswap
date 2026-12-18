export const HIGH_IMPACT_PCT = 5

export type AmountState = 'empty' | 'invalid' | 'zero' | 'ok'

export type SwapActionInput = {
  hasSigner: boolean
  hasWatchAddress: boolean
  wrongChain: boolean
  recipientOk: boolean
  sameToken: boolean
  wrap: 'wrap' | 'unwrap' | null
  amountState: AmountState
  amount: bigint
  balance: bigint | null
  tokenInSymbol: string
  quoting: boolean
  quoteAmountOut: bigint | null
  minReceived: bigint | null
  allowance: bigint | null
  needsAllowanceCheck: boolean
  highImpact: boolean
  impactConfirmed: boolean
  pending: 'approve' | 'swap' | 'tx' | null
}

export type SwapAction = {
  type: 'connect' | 'switch-network' | 'approve' | 'swap' | 'wrap' | 'unwrap' | 'none'
  label: string
  disabled: boolean
}

export function deriveSwapAction(input: SwapActionInput): SwapAction {
  if (input.pending === 'approve') return { type: 'none', label: 'Confirm approval in wallet…', disabled: true }
  if (input.pending === 'swap') return { type: 'none', label: 'Confirm in wallet…', disabled: true }
  if (input.pending === 'tx') return { type: 'none', label: 'Waiting for confirmation…', disabled: true }
  if (!input.hasSigner) {
    return {
      type: 'connect',
      label: input.hasWatchAddress ? 'Connect a signing wallet' : 'Connect',
      disabled: false,
    }
  }
  if (input.wrongChain) return { type: 'switch-network', label: 'Switch to BNB Smart Chain', disabled: false }
  if (!input.recipientOk) return { type: 'none', label: 'Enter a valid recipient', disabled: true }
  if (input.sameToken && !input.wrap) return { type: 'none', label: 'Choose two different tokens', disabled: true }
  if (input.amountState === 'invalid') return { type: 'none', label: 'Invalid amount', disabled: true }
  if (input.amountState === 'empty' || input.amountState === 'zero') {
    return { type: 'none', label: 'Enter an amount', disabled: true }
  }
  if (input.balance !== null && input.amount > input.balance) {
    return { type: 'none', label: `Insufficient ${input.tokenInSymbol} balance`, disabled: true }
  }
  if (input.wrap === 'wrap') return { type: 'wrap', label: 'Wrap BNB', disabled: false }
  if (input.wrap === 'unwrap') return { type: 'unwrap', label: 'Unwrap WBNB', disabled: false }
  if (input.quoting) return { type: 'none', label: 'Fetching quote…', disabled: true }
  if (input.quoteAmountOut === null || input.quoteAmountOut === 0n) {
    return { type: 'none', label: 'No PancakeSwap V2 route', disabled: true }
  }
  if (input.minReceived === null || input.minReceived === 0n) {
    return { type: 'none', label: 'Minimum received is zero', disabled: true }
  }
  if (input.needsAllowanceCheck) {
    if (input.allowance === null) return { type: 'none', label: 'Checking allowance…', disabled: true }
    if (input.allowance < input.amount) {
      return { type: 'approve', label: `Approve ${input.tokenInSymbol}`, disabled: false }
    }
  }
  if (input.highImpact && !input.impactConfirmed) {
    return { type: 'none', label: 'Review price impact', disabled: true }
  }
  return { type: 'swap', label: 'Swap', disabled: false }
}
