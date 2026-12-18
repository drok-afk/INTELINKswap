import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { getAddress } from 'viem'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WBNB, USDT } from './lib/constants'

vi.mock('./lib/wallet', async () => {
  const actual = await vi.importActual<typeof import('./lib/wallet')>('./lib/wallet')
  return {
    ...actual,
    sendErc20Transfer: vi.fn(async () => `0x${'ab'.repeat(32)}`),
  }
})

vi.mock('./lib/chain', () => ({
  fetchPortfolio: vi.fn(async () => ({ native: 0n, tokens: {} })),
  quoteExactIn: vi.fn(async () => null),
  readPricesUsd: vi.fn(async () => ({})),
  readAllowance: vi.fn(async () => 0n),
  readTokenMeta: vi.fn(),
  readV2Liquidity: vi.fn(async () => ({
    wbnbPair: null,
    usdtPair: null,
    wbnbReserveToken: null,
    wbnbReserveWbnb: null,
    usdtReserveToken: null,
    usdtReserveUsdt: null,
  })),
  readPair: vi.fn(async () => null),
  waitForTx: vi.fn(),
  publicClient: {},
}))

import { App } from './App'
import { quoteExactIn, readTokenMeta, readV2Liquidity } from './lib/chain'
import { sendErc20Transfer } from './lib/wallet'

const quotedOut = 10_000_000_000_000_000_000n

describe('InterlinkSwap UI', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem('intlinkswap.lang', 'en')
    vi.mocked(quoteExactIn).mockReset()
    vi.mocked(quoteExactIn).mockResolvedValue(null)
    vi.mocked(readTokenMeta).mockReset()
    vi.mocked(readV2Liquidity).mockReset()
    vi.mocked(readV2Liquidity).mockResolvedValue({
      wbnbPair: null,
      usdtPair: null,
      wbnbReserveToken: null,
      wbnbReserveWbnb: null,
      usdtReserveToken: null,
      usdtReserveUsdt: null,
    })
    vi.mocked(sendErc20Transfer).mockClear()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  })

  it('renders the original BSC swap shell without fabricated market numbers', async () => {
    render(<App />)
    expect(screen.getByTestId('brand')).toHaveTextContent('InterlinkSwap')
    expect(screen.getByTestId('network-badge')).toHaveTextContent('BSC (BEP20)')
    expect(screen.getByRole('tab', { name: 'Swap' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Perp' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pool' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Staking' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Portfolio' })).toBeInTheDocument()
    expect(screen.getByTestId('lang-select')).toHaveValue('en')
    expect(screen.queryByTestId('owner-settings-button')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('InterlinkChain')
    expect(document.body).not.toHaveTextContent('Link Swap')
    expect(document.body).not.toHaveTextContent('$239.8M')
    expect(document.body).not.toHaveTextContent('$43.2M')
    await waitFor(() => expect(screen.getByTestId('markets-status')).toHaveAttribute('data-status', 'unavailable'))
    expect(screen.getByTestId('markets-status')).toHaveTextContent('unavailable')
  })

  it('shows only market figures returned by the data source', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v2/chains')) {
          return json([{ name: 'BSC', chainId: 56, tvl: 111_000_000 }])
        }
        if (url.includes('/overview/dexs')) {
          return json({ total24h: 222_000_000 })
        }
        return json({
          pairs: [
            {
              chainId: 'bsc',
              dexId: 'pancakeswap',
              pairAddress: '0x9999999999999999999999999999999999999999',
              baseToken: { address: WBNB, name: 'Wrapped BNB', symbol: 'WBNB' },
              quoteToken: { address: USDT, name: 'Tether USD', symbol: 'USDT' },
              priceUsd: '12.34',
              volume: { h24: 50_000 },
              liquidity: { usd: 80_000 },
              priceChange: { h24: 1.5 },
            },
          ],
        })
      }),
    )
    render(<App />)
    await waitFor(() => expect(screen.getByTestId('markets-status')).toHaveAttribute('data-status', 'ready'))
    expect(screen.getByText('$111.00M')).toBeInTheDocument()
    expect(screen.getByText('$222.00M')).toBeInTheDocument()
    expect(screen.getByText('WBNB/USDT')).toBeInTheDocument()
    expect(screen.getByText('$12.34')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('$239.8M')
  })

  it('quotes minimum received from slippage', async () => {
    vi.mocked(quoteExactIn).mockResolvedValue({
      amountOut: quotedOut,
      path: [WBNB, USDT],
      hops: 1,
      priceImpactPct: 0.2,
    })
    render(<App />)
    fireEvent.click(screen.getByTestId('mode-dex'))
    fireEvent.change(screen.getByTestId('pay-amount'), { target: { value: '1' } })
    await waitFor(() => expect(screen.getByTestId('quote-min')).toHaveTextContent('9.95 USDT'), { timeout: 3000 })
    expect(screen.getByTestId('quote-fee')).toHaveTextContent('0.25%')
    expect(screen.getByTestId('quote-impact')).toHaveTextContent('0.20%')
    expect(screen.getByTestId('quote-rate')).toHaveTextContent('1 BNB = 10 USDT')
    expect(screen.getByText('swapExactETHForTokens')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '1%' }))
    expect(screen.getByTestId('quote-min')).toHaveTextContent('9.9 USDT')
  })

  it('lists ITLX and other wallets, and accepts only a public address', async () => {
    render(<App />)
    fireEvent.click(screen.getByTestId('connect-button'))
    expect(screen.getByTestId('wallet-row-itlx')).toHaveTextContent('ITLX Wallet')
    expect(screen.getByTestId('wallet-row-metamask')).toHaveTextContent('MetaMask')
    expect(screen.getByTestId('wallet-row-trust')).toHaveTextContent('Trust Wallet')
    expect(screen.getByTestId('wallet-row-okx')).toHaveTextContent('OKX Wallet')
    expect(screen.getByTestId('wallet-row-rabby')).toHaveTextContent('Rabby')
    expect(screen.getByTestId('wallet-row-other')).toHaveTextContent('Other BEP20 Wallet')
    expect(screen.getByRole('heading', { name: 'Enter Public Wallet Address (ITLX / BEP20)' })).toBeInTheDocument()
    expect(screen.getAllByText(/never asks for a seed phrase, mnemonic, or private key/i).length).toBeGreaterThan(0)
    expect(document.querySelector('input[type="password"]')).toBeNull()
    expect(screen.queryByLabelText(/seed phrase|mnemonic|private key/i)).toBeNull()

    const watch = screen.getByTestId('watch-input')
    fireEvent.change(watch, { target: { value: `0x${'ab'.repeat(32)}` } })
    expect(watch).toHaveValue('')
    expect(screen.getByText(/looks like a secret/i)).toBeInTheDocument()

    const address = '0x3333333333333333333333333333333333333333'
    fireEvent.change(watch, { target: { value: address } })
    fireEvent.click(screen.getByTestId('watch-submit'))
    await waitFor(() => expect(screen.getByTestId('connect-button')).toHaveTextContent('Watching 0x3333…3333'))
    fireEvent.click(screen.getByTestId('mode-dex'))
    expect(screen.getByTestId('swap-action')).toHaveTextContent('Connect a signing wallet')
    expect(screen.getByTestId('recipient-toggle')).toBeChecked()
    expect(screen.getByTestId('recipient-input')).toHaveValue(address)
    expect(screen.getByLabelText('Recipient wallet (ITLX / other BEP20 address)')).toBeInTheDocument()
  })

  it('connects an announced ITLX provider without asking for a key', async () => {
    render(<App />)
    const provider = {
      async request({ method }: { method: string }) {
        if (method === 'eth_requestAccounts' || method === 'eth_accounts') {
          return ['0x1111111111111111111111111111111111111111']
        }
        if (method === 'eth_chainId') return '0x38'
        return null
      },
    }
    window.dispatchEvent(
      new CustomEvent('eip6963:announceProvider', {
        detail: {
          info: { uuid: 'itlx-test', name: 'ITLX Wallet', rdns: 'io.itlx.wallet', icon: '' },
          provider,
        },
      }),
    )
    fireEvent.click(screen.getByTestId('connect-button'))
    await waitFor(() => expect(screen.getByTestId('wallet-row-itlx')).toHaveTextContent('Detected'))
    fireEvent.click(screen.getByTestId('wallet-row-itlx'))
    await waitFor(() => expect(screen.getByTestId('connect-button')).toHaveTextContent('0x1111…1111'))
    expect(document.querySelector('input[type="password"]')).toBeNull()
  })

  it('shows an honest notice when a custom token has no V2 pool', async () => {
    vi.mocked(readTokenMeta).mockResolvedValue({ symbol: 'ITLG', name: 'Example Token', decimals: 18 })
    render(<App />)
    fireEvent.click(screen.getByTestId('mode-dex'))
    fireEvent.click(screen.getByRole('button', { name: 'BNB' }))
    fireEvent.change(screen.getByTestId('custom-token-input'), {
      target: { value: '0x4444444444444444444444444444444444444444' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Load' }))
    expect(await screen.findByTestId('no-pool-notice')).toHaveTextContent('No PancakeSwap V2 pool was found')
  })

  it('quotes the fixed ITLG USDT desk without showing an owner address', async () => {
    const hiddenOwner = getAddress('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
    const userItlg = getAddress('0x1111111111111111111111111111111111111111')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.includes('/api/public-config')) return json({ rateUsdtPerItlg: '0.50', ready: true, hasItlgContract: false })
        if (url.includes('/api/itlg-receive')) return json({ ready: true })
        if (url.includes('/api/orders') && init?.method === 'POST') {
          const body = JSON.parse(String(init.body)) as { userUsdt: string; direction: string }
          return json({
            order: {
              id: 'ILS-TEST',
              direction: body.direction,
              amountIn: '100.00',
              amountOut: '50.00',
              rateUsdtPerItlg: '0.50',
              paySymbol: 'ITLG',
              receiveSymbol: 'USDT',
              userReceive: body.userUsdt,
              txHash: '',
              status: 'pending',
              createdAt: 1,
            },
          })
        }
        return json({ pairs: [] })
      }),
    )
    render(<App />)
    expect(screen.getByTestId('mode-fixed')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('fixed-rate')).toHaveTextContent('Rate: 1 ITLG = 0.50 USDT (Fixed price)')
    expect(screen.getByTestId('desk-amount')).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('desk-amount'), { target: { value: '100' } })
    expect(screen.getByTestId('desk-amount')).toHaveValue('100')
    expect(screen.getByTestId('desk-receive')).toHaveTextContent('50.00')
    expect(screen.getByTestId('token-pill-ITLG')).toBeInTheDocument()
    expect(screen.getByTestId('token-pill-USDT')).toBeInTheDocument()
    const itlgLogo = screen.getByTestId('token-logo-itlg')
    const usdtLogo = screen.getByTestId('token-logo-usdt')
    expect(itlgLogo.querySelector('path')).toHaveAttribute('d', expect.stringMatching(/^M6\.25/))
    expect(itlgLogo.innerHTML).toContain('#FFE14A')
    expect(usdtLogo.querySelector('rect')).toBeTruthy()
    expect(usdtLogo.innerHTML).toContain('#14D48C')
    expect(screen.getByText(/cannot pull ITLG from your wallet/i)).toBeInTheDocument()
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Connect your InterLink wallet')
    expect(document.body).not.toHaveTextContent('Cek Swap')
    expect(document.body).not.toHaveTextContent('Periksa harga')
    await waitFor(() => expect(screen.getByTestId('desk-action')).toBeEnabled())
    fireEvent.click(screen.getByTestId('desk-action'))
    expect(screen.getByTestId('connect-modal')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(hiddenOwner)
    expect(document.body).not.toHaveTextContent(hiddenOwner.toLowerCase())
    expect(document.body).not.toHaveTextContent('0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')

    await connectItlx(userItlg)
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Send ITLG')
    expect(screen.getByTestId('desk-confirm-send')).toHaveTextContent('Confirm send: you send ITLG from your own InterLink wallet.')
    await waitFor(() => expect(screen.getByTestId('desk-action')).toBeEnabled())
    fireEvent.click(screen.getByTestId('desk-action'))
    const status = await screen.findByTestId('desk-processing')
    expect(status).toHaveTextContent('Swap is being processed')
    expect(status).toHaveTextContent('Processing')
    expect(status).toHaveTextContent('100.00 ITLG')
    expect(status).toHaveTextContent('50.00 USDT')
    expect(status).toHaveTextContent(userItlg)
    expect(screen.queryByTestId('desk-sent')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(hiddenOwner)
    expect(document.body).not.toHaveTextContent('Owner settings')
    expect(document.body).not.toHaveTextContent('/gate/intlink-owner')
    expect(document.querySelector('input[type="password"]')).toBeNull()
    expect(screen.queryByTestId('desk-owner-address')).not.toBeInTheDocument()
  })

  it('shows a USDT quote before connect and labels the send after the wallet connects', async () => {
    const hiddenOwner = getAddress('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
    const walletAddress = getAddress('0x2222222222222222222222222222222222222222')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/public-config')) return json({ rateUsdtPerItlg: '0.50', ready: true, hasItlgContract: false })
        return json({ pairs: [] })
      }),
    )
    render(<App />)
    fireEvent.click(screen.getByTestId('desk-direction-usdt'))
    expect(screen.getByTestId('desk-amount')).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('desk-amount'), { target: { value: '50' } })
    expect(screen.getByTestId('desk-amount')).toHaveValue('50')
    expect(screen.getByTestId('desk-receive')).toHaveTextContent('100.00')
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Connect your wallet')
    await waitFor(() => expect(screen.getByTestId('desk-action')).toBeEnabled())
    fireEvent.click(screen.getByTestId('desk-action'))
    expect(screen.getByTestId('connect-modal')).toBeInTheDocument()
    expect(screen.getByTestId('wallet-row-metamask')).toHaveTextContent('MetaMask')
    expect(document.querySelector('input[type="password"]')).toBeNull()
    expect(screen.queryByLabelText(/seed phrase|mnemonic|private key/i)).toBeNull()

    await connectWallet({
      address: walletAddress,
      uuid: 'metamask-desk',
      name: 'MetaMask',
      rdns: 'io.metamask',
      row: 'wallet-row-metamask',
      short: '0x2222…2222',
    })
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Send USDT')
    expect(screen.getByTestId('desk-confirm-send')).toHaveTextContent('Confirm send: you send USDT from your BEP20 wallet.')
    expect(screen.getByTestId('desk-amount')).toHaveValue('50')
    expect(document.body).not.toHaveTextContent(hiddenOwner)
    expect(document.body).not.toHaveTextContent('Cek Swap')
    expect(document.body).not.toHaveTextContent('Periksa harga')

    fireEvent.click(screen.getByTestId('desk-direction-itlg'))
    expect(screen.getByTestId('desk-amount')).toHaveValue('50')
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Connect your InterLink wallet')
  })

  it('does not open the ITLG swap view when the owner address is missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/public-config')) return json({ rateUsdtPerItlg: '0.50', ready: true, hasItlgContract: false })
        if (url.includes('/api/itlg-receive')) return new Response(JSON.stringify({ error: 'The desk is not ready for ITLG.' }), { status: 409, headers: { 'content-type': 'application/json' } })
        return json({ pairs: [] })
      }),
    )
    render(<App />)
    expect(screen.getByTestId('desk-amount')).toBeInTheDocument()
    expect(await screen.findByTestId('desk-itlg-not-ready')).toHaveTextContent('The desk is not ready for ITLG.')
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Connect your InterLink wallet')
    fireEvent.click(screen.getByTestId('desk-direction-usdt'))
    expect(screen.queryByTestId('desk-itlg-not-ready')).not.toBeInTheDocument()
    expect(screen.getByTestId('desk-amount')).toBeInTheDocument()
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Connect your wallet')
  })

  it('follows a saved language for the desk status', async () => {
    localStorage.setItem('intlinkswap.lang', 'id')
    const userItlg = getAddress('0x1111111111111111111111111111111111111111')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.includes('/api/public-config')) return json({ rateUsdtPerItlg: '0.50', ready: true, hasItlgContract: false })
        if (url.includes('/api/itlg-receive')) return json({ ready: true })
        if (url.includes('/api/orders') && init?.method === 'POST') {
          return json({
            order: {
              id: 'ILS-ID',
              direction: 'itlg-to-usdt',
              amountIn: '1.00',
              amountOut: '0.50',
              rateUsdtPerItlg: '0.50',
              paySymbol: 'ITLG',
              receiveSymbol: 'USDT',
              userReceive: userItlg,
              txHash: '',
              status: 'pending',
              createdAt: 1,
            },
          })
        }
        return json({ pairs: [] })
      }),
    )
    render(<App />)
    expect(screen.getByTestId('fixed-rate')).toHaveTextContent('Harga tetap')
    expect(document.documentElement.lang).toBe('id')
    fireEvent.change(screen.getByTestId('desk-amount'), { target: { value: '1' } })
    expect(screen.getByTestId('desk-receive')).toHaveTextContent('0.50')
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Sambungkan dompet InterLink Anda')
    expect(document.body).not.toHaveTextContent('Cek Swap')
    expect(document.body).not.toHaveTextContent('Periksa harga')
    expect(document.body).not.toHaveTextContent('0xcccccccccccccccccccccccccccccccccccccccc')
    await connectItlx(userItlg)
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Kirim ITLG')
    expect(screen.getByTestId('desk-confirm-send')).toHaveTextContent('Konfirmasi kirim: Anda mengirim ITLG dari dompet InterLink Anda sendiri.')
    await waitFor(() => expect(screen.getByTestId('desk-action')).toBeEnabled())
    fireEvent.click(screen.getByTestId('desk-action'))
    expect(await screen.findByTestId('desk-processing')).toHaveTextContent('Swap sedang diproses')
    expect(screen.queryByTestId('desk-sent')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('desk-direction-usdt'))
    expect(screen.queryByTestId('desk-processing')).not.toBeInTheDocument()
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Kirim USDT')
    expect(screen.getByTestId('desk-confirm-send')).toHaveTextContent('Konfirmasi kirim: Anda mengirim USDT dari dompet BEP20 Anda.')
  })

  it('shows a USDT send as sent and then processing, without the owner address', async () => {
    const hiddenOwner = getAddress('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
    const walletAddress = getAddress('0x2222222222222222222222222222222222222222')
    const txHash = `0x${'cd'.repeat(32)}`
    vi.mocked(sendErc20Transfer).mockResolvedValue(txHash as `0x${string}`)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.includes('/api/public-config')) return json({ rateUsdtPerItlg: '0.50', ready: true, hasItlgContract: false })
        if (url.includes('/api/itlg-receive')) return json({ ready: true })
        if (url.includes('/api/swap-target') && init?.method === 'POST') return json({ to: hiddenOwner, token: USDT })
        if (url.includes('/api/orders') && init?.method === 'POST') {
          const body = JSON.parse(String(init.body)) as { txHash: string; walletAddress: string; direction: string }
          return json({
            order: {
              id: 'ILS-USDT',
              direction: body.direction,
              amountIn: '50.00',
              amountOut: '100.00',
              rateUsdtPerItlg: '0.50',
              paySymbol: 'USDT',
              receiveSymbol: 'ITLG',
              userReceive: body.walletAddress,
              txHash: body.txHash,
              status: 'pending',
              createdAt: 1,
            },
          })
        }
        return json({ pairs: [] })
      }),
    )
    render(<App />)
    fireEvent.click(screen.getByTestId('desk-direction-usdt'))
    await connectWallet({
      address: walletAddress,
      uuid: 'metamask-send',
      name: 'MetaMask',
      rdns: 'io.metamask',
      row: 'wallet-row-metamask',
      short: '0x2222…2222',
    })
    fireEvent.change(screen.getByTestId('desk-amount'), { target: { value: '50' } })
    expect(screen.getByTestId('desk-action')).toHaveTextContent('Send USDT')
    await waitFor(() => expect(screen.getByTestId('desk-action')).toBeEnabled())
    fireEvent.click(screen.getByTestId('desk-action'))
    const status = await screen.findByTestId('desk-processing')
    expect(screen.getByTestId('desk-sent')).toHaveTextContent('USDT was sent.')
    expect(status).toHaveTextContent('Swap is being processed')
    expect(vi.mocked(sendErc20Transfer)).toHaveBeenCalledWith(expect.anything(), walletAddress, USDT, hiddenOwner, 50n * 10n ** 18n)
    expect(screen.getByTestId('desk-amount')).toHaveValue('50')
    expect(document.body).not.toHaveTextContent(hiddenOwner)
    expect(document.body).not.toHaveTextContent('Periksa harga')
  })

  it('states that perp and staking are not connected', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('tab', { name: 'Perp' }))
    const perp = screen.getByTestId('perp-panel')
    expect(perp).toHaveTextContent('Perpetual contracts are not connected.')
    expect(perp).not.toHaveTextContent(/\$\d/)
    fireEvent.click(screen.getByRole('tab', { name: 'Staking' }))
    const staking = screen.getByTestId('staking-panel')
    expect(staking).toHaveTextContent('Staking contracts are not connected.')
    expect(staking).not.toHaveTextContent(/\d+(\.\d+)?%/)
  })
})

async function connectItlx(address: string) {
  await connectWallet({
    address,
    uuid: 'itlx-desk',
    name: 'ITLX Wallet',
    rdns: 'io.itlx.wallet',
    row: 'wallet-row-itlx',
    short: '0x1111…1111',
  })
}

async function connectWallet(options: { address: string; uuid: string; name: string; rdns: string; row: string; short: string }) {
  const requested: string[] = []
  const provider = {
    async request({ method }: { method: string }) {
      requested.push(method)
      if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [options.address]
      if (method === 'eth_chainId') return '0x38'
      return null
    },
  }
  window.dispatchEvent(
    new CustomEvent('eip6963:announceProvider', {
      detail: {
        info: { uuid: options.uuid, name: options.name, rdns: options.rdns, icon: '' },
        provider,
      },
    }),
  )
  if (!screen.queryByTestId('connect-modal')) fireEvent.click(screen.getByTestId('connect-button'))
  await waitFor(() => expect(screen.getByTestId(options.row).textContent ?? '').toMatch(/Detected|Terdeteksi/))
  fireEvent.click(screen.getByTestId(options.row))
  await waitFor(() => expect(screen.getByTestId('connect-button')).toHaveTextContent(options.short))
  expect(requested).toContain('eth_requestAccounts')
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
}
