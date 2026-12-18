import { createWalletClient, custom, getAddress, type Address, type Hash } from 'viem'
import { bsc } from 'viem/chains'
import { approveAbi, erc20Abi, erc20TransferAbi, routerAbi, wbnbAbi } from './abis'
import { BSC_ADD_PARAMS, BSC_CHAIN_ID, ROUTER, WBNB } from './constants'
import { publicClient, waitForTx } from './chain'
import { toRouterToken } from './swapMath'
import type { Eip1193Provider } from './providers'
import type { Token } from './types'

export function parseChainId(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value)) return value
  if (typeof value === 'string') {
    const parsed = value.startsWith('0x') || value.startsWith('0X') ? Number.parseInt(value, 16) : Number(value)
    if (Number.isInteger(parsed)) return parsed
  }
  throw new Error('The wallet returned an unreadable chain id.')
}

export async function readChainId(provider: Eip1193Provider): Promise<number> {
  return parseChainId(await provider.request({ method: 'eth_chainId' }))
}

export async function ensureBsc(provider: Eip1193Provider): Promise<void> {
  const chainId = await readChainId(provider)
  if (chainId === BSC_CHAIN_ID) return
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: BSC_ADD_PARAMS.chainId }],
    })
  } catch (error) {
    const code = (error as { code?: number }).code
    if (code === 4902 || code === -32603) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [BSC_ADD_PARAMS],
      })
      return
    }
    throw error
  }
}

export async function connectInjected(provider: Eip1193Provider): Promise<{ address: Address; chainId: number }> {
  const accounts = await provider.request({ method: 'eth_requestAccounts' })
  if (!Array.isArray(accounts) || typeof accounts[0] !== 'string' || !accounts[0]) {
    throw new Error('The wallet did not return an account.')
  }
  const address = getAddress(accounts[0])
  await ensureBsc(provider)
  const chainId = await readChainId(provider)
  return { address, chainId }
}

function walletFor(provider: Eip1193Provider, account: Address) {
  return createWalletClient({
    account,
    chain: bsc,
    transport: custom(provider),
  })
}

export async function sendApprove(
  provider: Eip1193Provider,
  account: Address,
  token: Address,
  amount: bigint,
): Promise<Hash> {
  if (amount <= 0n) throw new Error('Approval amount must be greater than zero.')
  await ensureBsc(provider)
  const wallet = walletFor(provider, account)
  const allowance = await publicClient.readContract({
    address: token,
    abi: erc20Abi,
    functionName: 'allowance',
    args: [account, ROUTER],
  })
  if (allowance > 0n && allowance < amount) {
    const resetHash = await wallet.writeContract({
      address: token,
      abi: approveAbi,
      functionName: 'approve',
      args: [ROUTER, 0n],
      account,
    })
    await waitForTx(resetHash)
  }
  return wallet.writeContract({
    address: token,
    abi: approveAbi,
    functionName: 'approve',
    args: [ROUTER, amount],
    account,
  })
}

export async function sendWrap(
  provider: Eip1193Provider,
  account: Address,
  amount: bigint,
  kind: 'wrap' | 'unwrap',
): Promise<Hash> {
  if (amount <= 0n) throw new Error('Amount must be greater than zero.')
  await ensureBsc(provider)
  const wallet = walletFor(provider, account)
  if (kind === 'wrap') {
    return wallet.writeContract({
      address: WBNB,
      abi: wbnbAbi,
      functionName: 'deposit',
      args: [],
      value: amount,
      account,
    })
  }
  return wallet.writeContract({
    address: WBNB,
    abi: wbnbAbi,
    functionName: 'withdraw',
    args: [amount],
    account,
  })
}

export async function sendSwap(
  provider: Eip1193Provider,
  params: {
    account: Address
    tokenIn: Token
    tokenOut: Token
    amountIn: bigint
    minOut: bigint
    path: Address[]
    recipient: Address
  },
): Promise<Hash> {
  if (params.amountIn <= 0n) throw new Error('Amount must be greater than zero.')
  if (params.minOut <= 0n) throw new Error('Minimum received must be greater than zero.')
  if (params.path.length < 2) throw new Error('Missing swap route.')
  const expectedIn = toRouterToken(params.tokenIn)
  const expectedOut = toRouterToken(params.tokenOut)
  const start = params.path[0]
  const end = params.path[params.path.length - 1]
  if (!start || !end) throw new Error('Missing swap route.')
  if (start.toLowerCase() !== expectedIn.toLowerCase() || end.toLowerCase() !== expectedOut.toLowerCase()) {
    throw new Error('The swap route does not match the selected tokens.')
  }
  await ensureBsc(provider)
  const wallet = walletFor(provider, params.account)
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 20 * 60)
  if (params.tokenIn.address === 'native') {
    return wallet.writeContract({
      address: ROUTER,
      abi: routerAbi,
      functionName: 'swapExactETHForTokens',
      args: [params.minOut, params.path, params.recipient, deadline],
      value: params.amountIn,
      account: params.account,
    })
  }
  if (params.tokenOut.address === 'native') {
    return wallet.writeContract({
      address: ROUTER,
      abi: routerAbi,
      functionName: 'swapExactTokensForETH',
      args: [params.amountIn, params.minOut, params.path, params.recipient, deadline],
      account: params.account,
    })
  }
  return wallet.writeContract({
    address: ROUTER,
    abi: routerAbi,
    functionName: 'swapExactTokensForTokens',
    args: [params.amountIn, params.minOut, params.path, params.recipient, deadline],
    account: params.account,
  })
}

export async function sendErc20Transfer(
  provider: Eip1193Provider,
  account: Address,
  token: Address,
  to: Address,
  amount: bigint,
): Promise<Hash> {
  if (amount <= 0n) throw new Error('Transfer amount must be greater than zero.')
  const recipient = getAddress(to)
  if (recipient === getAddress('0x0000000000000000000000000000000000000000')) {
    throw new Error('The receiving address is empty.')
  }
  await ensureBsc(provider)
  const wallet = walletFor(provider, account)
  return wallet.writeContract({
    address: token,
    abi: erc20TransferAbi,
    functionName: 'transfer',
    args: [recipient, amount],
    account,
  })
}

export async function tryRevoke(provider: Eip1193Provider): Promise<void> {
  try {
    await provider.request({
      method: 'wallet_revokePermissions',
      params: [{ eth_accounts: {} }],
    })
  } catch {
    // Not every wallet supports revoking. Local disconnect still applies.
  }
}
