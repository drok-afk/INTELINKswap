import { describe, expect, it } from 'vitest'
import { buildConnectRows, matchCatalog, type ProviderMeta } from './providers'

function meta(overrides: Partial<ProviderMeta> & Pick<ProviderMeta, 'id' | 'name'>): ProviderMeta {
  return {
    flags: {},
    source: 'eip-6963',
    ...overrides,
  }
}

describe('wallet discovery', () => {
  it('lists ITLX Wallet first, then the other BEP20 wallets', () => {
    const rows = buildConnectRows([])
    expect(rows.map((row) => row.title)).toEqual([
      'ITLX Wallet',
      'MetaMask',
      'Trust Wallet',
      'OKX Wallet',
      'Rabby',
      'Other BEP20 Wallet',
    ])
    expect(rows.every((row) => row.detected === false)).toBe(true)
  })

  it('matches ITLX by rdns, name, or flag and keeps MetaMask from claiming other wallets', () => {
    expect(matchCatalog({ name: 'ITLX Wallet', rdns: 'io.itlx.wallet', flags: {} })).toBe('itlx')
    expect(matchCatalog({ name: 'ITLX', flags: {} })).toBe('itlx')
    expect(matchCatalog({ name: 'Wallet', flags: { isItlx: true } })).toBe('itlx')
    expect(matchCatalog({ name: 'Trust Wallet', flags: { isMetaMask: true, isTrust: true } })).toBe('trust')
    expect(matchCatalog({ rdns: 'com.okex.wallet', name: 'OKX Wallet', flags: { isMetaMask: true } })).toBe('okx')
    expect(matchCatalog({ rdns: 'io.rabby', name: 'Rabby', flags: {} })).toBe('rabby')
    expect(matchCatalog({ name: 'Coinbase Wallet', flags: { isMetaMask: true, isCoinbaseWallet: true } })).toBeNull()
  })

  it('shows detected injected wallets, including ones outside the fixed list', () => {
    const rows = buildConnectRows([
      meta({ id: 'mm', name: 'MetaMask', rdns: 'io.metamask' }),
      meta({ id: 'bg', name: 'Bitget Wallet', rdns: 'com.bitget.web3', flags: { isBitKeep: true } }),
    ])
    expect(rows.find((row) => row.id === 'metamask')).toMatchObject({ detected: true, providerId: 'mm' })
    expect(rows.find((row) => row.id === 'itlx')).toMatchObject({ detected: false })
    expect(rows.some((row) => row.title === 'Bitget Wallet' && row.detected)).toBe(true)
  })
})
