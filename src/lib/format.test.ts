import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatTokenAmount, formatUsd, parseTokenAmount } from './format'

describe('formatting', () => {
  it('formats token amounts and USD without padding fake precision', () => {
    expect(formatTokenAmount(1_500_000_000_000_000_000n, 18)).toBe('1.5')
    expect(formatTokenAmount(1975n, 0)).toBe('1975')
    expect(parseTokenAmount('1.5', 18)).toBe(1_500_000_000_000_000_000n)
    expect(parseTokenAmount('1.0000000000000000001', 18)).toBeNull()
    expect(formatUsd(111_000_000)).toBe('$111.00M')
    expect(formatUsd(null)).toBe('—')
    expect(formatUsd(0)).toBe('$0.00')
  })

  it('ships Cloudflare Pages routing and security headers', () => {
    const headers = readFileSync(resolve('public/_headers'), 'utf8')
    const redirects = readFileSync(resolve('public/_redirects'), 'utf8')
    expect(headers).toContain('Content-Security-Policy:')
    expect(headers).toContain('X-Content-Type-Options: nosniff')
    expect(headers).toContain('Referrer-Policy: strict-origin-when-cross-origin')
    expect(headers).toContain('X-Frame-Options: DENY')
    expect(headers).toContain('https://bsc-dataseed.binance.org')
    expect(headers).toContain('https://api.dexscreener.com')
    expect(headers).toContain('https://api.llama.fi')
    expect(redirects).toContain('/index.html')
    expect(redirects).toContain('200')
  })
})
