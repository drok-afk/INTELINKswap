import { getAddress, type Address } from 'viem'

/** BNB Smart Chain mainnet. */
export const BSC_CHAIN_ID = 56
export const BSC_CHAIN_HEX = '0x38'

export const ROUTER = getAddress('0x10ED43C718714eb63d5aA57B78B54704E256024E')
export const FACTORY = getAddress('0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73')
export const WBNB = getAddress('0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c')
export const USDT = getAddress('0x55d398326f99059fF775485246999027B3197955')
export const USDC = getAddress('0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d')
export const CAKE = getAddress('0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82')
export const ETH_BEP20 = getAddress('0x2170Ed0880ac9A755fd29B2688956BD959F933F8')
export const BTCB = getAddress('0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c')

/** PancakeSwap V2 takes 0.25% per pool (9975 / 10000). */
export const V2_FEE_NUMERATOR = 9975n
export const V2_FEE_DENOMINATOR = 10000n

const configuredRpc = import.meta.env.VITE_BSC_RPC_URL

export const RPC_URLS: string[] = [
  configuredRpc,
  'https://bsc-dataseed.binance.org',
  'https://bsc-dataseed1.defibit.io',
  'https://bsc-dataseed1.ninicoin.io',
  'https://bsc.publicnode.com',
  'https://1rpc.io/bnb',
].filter((url): url is string => typeof url === 'string' && url.startsWith('https://'))

export const BSC_ADD_PARAMS = {
  chainId: BSC_CHAIN_HEX,
  chainName: 'BNB Smart Chain',
  nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
  rpcUrls: ['https://bsc-dataseed.binance.org', 'https://bsc-dataseed1.defibit.io'],
  blockExplorerUrls: ['https://bscscan.com'],
} as const

export function bscScanAddress(address: Address | string): string {
  return `https://bscscan.com/address/${address}`
}

export function bscScanTx(hash: string): string {
  return `https://bscscan.com/tx/${hash}`
}

export const NO_V2_POOL_NOTICE =
  'No PancakeSwap V2 pool was found for this token against WBNB or USDT. Swaps cannot be quoted until a liquidity pool exists.'
