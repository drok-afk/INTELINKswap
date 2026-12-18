import {
  createPublicClient,
  fallback,
  getAddress,
  hexToBytes,
  http,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from 'viem'
import { bsc } from 'viem/chains'
import { erc20Abi, erc20Bytes32Abi, factoryAbi, pairAbi, routerAbi } from './abis'
import { FACTORY, NO_V2_POOL_NOTICE, ROUTER, RPC_URLS, USDT, WBNB } from './constants'
import { bigintToApproxNumber } from './format'
import {
  buildCandidatePaths,
  marginalAmountOut,
  priceImpactPercent,
  toRouterToken,
  type HopReserves,
} from './swapMath'
import { isUsdtToken, tokenKey, USDT_TOKEN } from './tokens'
import type { BalanceBook, LiquidityReport, PairView, Quote, Token } from './types'
import { isSupportedDecimals, sanitizeLabel } from './validation'

export { NO_V2_POOL_NOTICE }

export const publicClient: PublicClient = createPublicClient({
  chain: bsc,
  transport: fallback(RPC_URLS.map((url) => http(url, { timeout: 12_000, retryCount: 0 }))),
})

function lastAmount(amounts: readonly bigint[]): bigint | null {
  if (amounts.length === 0) return null
  return amounts[amounts.length - 1] ?? null
}

function decodeBytes32(value: Hex): string {
  const bytes = hexToBytes(value)
  const end = bytes.indexOf(0)
  const slice = end === -1 ? bytes : bytes.slice(0, end)
  return new TextDecoder().decode(slice)
}

async function readText(
  address: Address,
  kind: 'symbol' | 'name',
  client: PublicClient,
): Promise<string> {
  try {
    return await client.readContract({ address, abi: erc20Abi, functionName: kind })
  } catch {
    const raw = await client.readContract({ address, abi: erc20Bytes32Abi, functionName: kind })
    return decodeBytes32(raw)
  }
}

export async function readTokenMeta(
  address: Address,
  client: PublicClient = publicClient,
): Promise<{ symbol: string; name: string; decimals: number }> {
  const checksum = getAddress(address)
  const [symbol, name, decimals] = await Promise.all([
    readText(checksum, 'symbol', client),
    readText(checksum, 'name', client),
    client.readContract({ address: checksum, abi: erc20Abi, functionName: 'decimals' }),
  ])
  if (!isSupportedDecimals(decimals)) {
    throw new Error('This token reports an unsupported decimals value.')
  }
  return {
    symbol: sanitizeLabel(symbol, 20, 'TOKEN'),
    name: sanitizeLabel(name, 64, 'Token'),
    decimals,
  }
}

async function readHopReserves(path: Address[], client: PublicClient): Promise<HopReserves[] | null> {
  const pairResults = await client.multicall({
    allowFailure: true,
    contracts: path.slice(0, -1).map((token, index) => {
      const next = path[index + 1]
      return {
        address: FACTORY,
        abi: factoryAbi,
        functionName: 'getPair' as const,
        args: [token, next ?? token] as const,
      }
    }),
  })
  const pairs: Address[] = []
  for (const result of pairResults) {
    if (result.status !== 'success') return null
    if (result.result.toLowerCase() === zeroAddress) return null
    pairs.push(getAddress(result.result))
  }
  const [reserveResults, token0Results] = await Promise.all([
    client.multicall({
      allowFailure: true,
      contracts: pairs.map((pair) => ({
        address: pair,
        abi: pairAbi,
        functionName: 'getReserves' as const,
      })),
    }),
    client.multicall({
      allowFailure: true,
      contracts: pairs.map((pair) => ({
        address: pair,
        abi: pairAbi,
        functionName: 'token0' as const,
      })),
    }),
  ])
  const hops: HopReserves[] = []
  for (let index = 0; index < pairs.length; index += 1) {
    const reservesResult = reserveResults[index]
    const token0Result = token0Results[index]
    const tokenIn = path[index]
    if (!reservesResult || reservesResult.status !== 'success') return null
    if (!token0Result || token0Result.status !== 'success' || !tokenIn) return null
    const reserve0 = reservesResult.result[0]
    const reserve1 = reservesResult.result[1]
    if (reserve0 === undefined || reserve1 === undefined) return null
    if (tokenIn.toLowerCase() === token0Result.result.toLowerCase()) {
      hops.push({ reserveIn: reserve0, reserveOut: reserve1 })
    } else {
      hops.push({ reserveIn: reserve1, reserveOut: reserve0 })
    }
  }
  return hops
}

export async function quoteExactIn(
  tokenIn: Token,
  tokenOut: Token,
  amountIn: bigint,
  client: PublicClient = publicClient,
): Promise<Quote | null> {
  const paths = buildCandidatePaths(tokenIn, tokenOut)
  if (paths.length === 0 || amountIn <= 0n) return null
  const results = await client.multicall({
    allowFailure: true,
    contracts: paths.map((path) => ({
      address: ROUTER,
      abi: routerAbi,
      functionName: 'getAmountsOut' as const,
      args: [amountIn, path] as const,
    })),
  })
  let bestPath: Address[] | null = null
  let bestOut = 0n
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index]
    const path = paths[index]
    if (!result || result.status !== 'success' || !path) continue
    const amountOut = lastAmount(result.result)
    if (!amountOut || amountOut <= bestOut) continue
    bestOut = amountOut
    bestPath = path
  }
  if (!bestPath || bestOut <= 0n) return null
  const hops = await readHopReserves(bestPath, client)
  const impact = hops ? priceImpactPercent(bestOut, marginalAmountOut(amountIn, hops)) : null
  return {
    amountOut: bestOut,
    path: bestPath,
    hops: bestPath.length - 1,
    priceImpactPct: impact,
  }
}

export async function readPricesUsd(
  tokens: Token[],
  client: PublicClient = publicClient,
): Promise<Record<string, number | null>> {
  const result: Record<string, number | null> = {}
  const plans: { key: string; token: Token; probe: bigint; paths: Address[][] }[] = []
  const seen = new Set<string>()
  for (const token of tokens) {
    const key = tokenKey(token)
    if (seen.has(key)) continue
    seen.add(key)
    if (isUsdtToken(token)) {
      result[key] = 1
      continue
    }
    result[key] = null
    plans.push({
      key,
      token,
      probe: 10n ** BigInt(Math.max(token.decimals - 3, 0)),
      paths: buildCandidatePaths(token, USDT_TOKEN),
    })
  }
  const flat = plans.flatMap((plan) => plan.paths.map((path) => ({ plan, path })))
  if (flat.length === 0) return result
  const responses = await client.multicall({
    allowFailure: true,
    contracts: flat.map(({ plan, path }) => ({
      address: ROUTER,
      abi: routerAbi,
      functionName: 'getAmountsOut' as const,
      args: [plan.probe, path] as const,
    })),
  })
  const bestHop = new Map<string, number>()
  responses.forEach((response, index) => {
    const item = flat[index]
    if (!item || response.status !== 'success') return
    const out = lastAmount(response.result)
    if (!out || out <= 0n) return
    const usdOut = bigintToApproxNumber(out, 18)
    const usdIn = bigintToApproxNumber(item.plan.probe, item.plan.token.decimals)
    if (usdOut === null || usdIn === null || usdIn === 0) return
    const usd = usdOut / usdIn
    const previousHop = bestHop.get(item.plan.key)
    const previous = result[item.plan.key] ?? null
    if (
      previousHop === undefined ||
      item.path.length < previousHop ||
      (item.path.length === previousHop && (previous === null || usd > previous))
    ) {
      bestHop.set(item.plan.key, item.path.length)
      result[item.plan.key] = usd
    }
  })
  return result
}

async function pairReserves(
  token: Address,
  quote: Address,
  client: PublicClient,
): Promise<{ pair: Address; reserveToken: bigint; reserveQuote: bigint } | null> {
  const pair = await client.readContract({
    address: FACTORY,
    abi: factoryAbi,
    functionName: 'getPair',
    args: [token, quote],
  })
  if (pair.toLowerCase() === zeroAddress) return null
  const checksum = getAddress(pair)
  const [reserves, token0] = await Promise.all([
    client.readContract({ address: checksum, abi: pairAbi, functionName: 'getReserves' }),
    client.readContract({ address: checksum, abi: pairAbi, functionName: 'token0' }),
  ])
  const tokenIs0 = token.toLowerCase() === token0.toLowerCase()
  return {
    pair: checksum,
    reserveToken: tokenIs0 ? reserves[0] : reserves[1],
    reserveQuote: tokenIs0 ? reserves[1] : reserves[0],
  }
}

export async function readV2Liquidity(token: Address, client: PublicClient = publicClient): Promise<LiquidityReport> {
  const checksum = getAddress(token)
  const [wbnb, usdt] = await Promise.all([
    pairReserves(checksum, WBNB, client).catch(() => null),
    checksum.toLowerCase() === USDT.toLowerCase()
      ? Promise.resolve(null)
      : pairReserves(checksum, USDT, client).catch(() => null),
  ])
  return {
    wbnbPair: wbnb?.pair ?? null,
    usdtPair: usdt?.pair ?? null,
    wbnbReserveToken: wbnb?.reserveToken ?? null,
    wbnbReserveWbnb: wbnb?.reserveQuote ?? null,
    usdtReserveToken: usdt?.reserveToken ?? null,
    usdtReserveUsdt: usdt?.reserveQuote ?? null,
  }
}

export async function readPair(
  tokenA: Token,
  tokenB: Token,
  owner: Address | null,
  client: PublicClient = publicClient,
): Promise<PairView | null> {
  const a = toRouterToken(tokenA)
  const b = toRouterToken(tokenB)
  if (a.toLowerCase() === b.toLowerCase()) return null
  const pair = await client.readContract({
    address: FACTORY,
    abi: factoryAbi,
    functionName: 'getPair',
    args: [a, b],
  })
  if (pair.toLowerCase() === zeroAddress) return null
  const checksum = getAddress(pair)
  const [reserves, token0, totalSupply, lpBalance] = await Promise.all([
    client.readContract({ address: checksum, abi: pairAbi, functionName: 'getReserves' }),
    client.readContract({ address: checksum, abi: pairAbi, functionName: 'token0' }),
    client.readContract({ address: checksum, abi: pairAbi, functionName: 'totalSupply' }),
    owner
      ? client.readContract({ address: checksum, abi: pairAbi, functionName: 'balanceOf', args: [owner] })
      : Promise.resolve(null),
  ])
  const aIs0 = a.toLowerCase() === token0.toLowerCase()
  return {
    pair: checksum,
    reserveA: aIs0 ? reserves[0] : reserves[1],
    reserveB: aIs0 ? reserves[1] : reserves[0],
    totalSupply,
    lpBalance,
  }
}

export async function fetchPortfolio(
  owner: Address,
  tokens: Token[],
  client: PublicClient = publicClient,
): Promise<BalanceBook> {
  const erc20 = tokens.filter((token) => token.address !== 'native')
  const [nativeResult, tokenResults] = await Promise.all([
    client.getBalance({ address: owner }).then(
      (value) => value,
      () => null,
    ),
    erc20.length
      ? client.multicall({
          allowFailure: true,
          contracts: erc20.map((token) => ({
            address: token.address as Address,
            abi: erc20Abi,
            functionName: 'balanceOf' as const,
            args: [owner] as const,
          })),
        })
      : Promise.resolve([]),
  ])
  const book: Record<string, bigint | null> = {}
  erc20.forEach((token, index) => {
    const result = tokenResults[index]
    book[tokenKey(token)] = result && result.status === 'success' ? result.result : null
  })
  return { native: nativeResult, tokens: book }
}

export async function readAllowance(
  owner: Address,
  token: Token,
  client: PublicClient = publicClient,
): Promise<bigint> {
  if (token.address === 'native') return 2n ** 256n - 1n
  return client.readContract({
    address: token.address,
    abi: erc20Abi,
    functionName: 'allowance',
    args: [owner, ROUTER],
  })
}

export async function waitForTx(hash: `0x${string}`, client: PublicClient = publicClient) {
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000 })
  if (receipt.status !== 'success') throw new Error('Transaction reverted on BNB Smart Chain.')
  return receipt
}
