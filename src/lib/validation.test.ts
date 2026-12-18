import { describe, expect, it } from 'vitest'
import { USDT } from './constants'
import { classifyAddressInput, looksLikeSecret, resolveRecipient, sanitizeLabel } from './validation'

const PUBLIC = '0x1111111111111111111111111111111111111111'
const PRIVATE_KEY = `0x${'ab'.repeat(32)}`
const TEST_MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'

describe('public address validation', () => {
  it('accepts a public address and checksums it', () => {
    expect(classifyAddressInput(PUBLIC)).toEqual({ ok: true, address: PUBLIC })
    expect(classifyAddressInput(`  ${USDT.toLowerCase()}  `)).toEqual({ ok: true, address: USDT })
  })

  it('rejects empty, zero, and malformed addresses', () => {
    expect(classifyAddressInput('')).toEqual({ ok: false, reason: 'empty' })
    expect(classifyAddressInput('0x1234')).toEqual({ ok: false, reason: 'invalid' })
    expect(classifyAddressInput('0x0000000000000000000000000000000000000000')).toEqual({ ok: false, reason: 'invalid' })
    expect(classifyAddressInput('not an address')).toEqual({ ok: false, reason: 'invalid' })
  })

  it('rejects secrets and does not treat them as addresses', () => {
    expect(looksLikeSecret(PRIVATE_KEY)).toBe(true)
    expect(looksLikeSecret(TEST_MNEMONIC)).toBe(true)
    expect(looksLikeSecret('{"crypto":{"kdf":"scrypt","ciphertext":"abcd"}}')).toBe(true)
    expect(classifyAddressInput(PRIVATE_KEY)).toEqual({ ok: false, reason: 'secret' })
    expect(classifyAddressInput(TEST_MNEMONIC)).toEqual({ ok: false, reason: 'secret' })
    expect(looksLikeSecret(PUBLIC)).toBe(false)
  })

  it('resolves the swap recipient from a public address only', () => {
    expect(resolveRecipient({ enabled: false, input: '', signer: PUBLIC })).toEqual({ ok: true, to: PUBLIC })
    expect(resolveRecipient({ enabled: true, input: '', signer: PUBLIC }).ok).toBe(false)
    expect(resolveRecipient({ enabled: true, input: PRIVATE_KEY, signer: PUBLIC }).ok).toBe(false)
    const valid = resolveRecipient({ enabled: true, input: '0x2222222222222222222222222222222222222222', signer: PUBLIC })
    expect(valid).toEqual({ ok: true, to: '0x2222222222222222222222222222222222222222' })
  })

  it('sanitizes token labels from chain data', () => {
    expect(sanitizeLabel(' Bad\u0000 Name ', 20, 'Token')).toBe('Bad Name')
    expect(sanitizeLabel('   ', 20, 'TOKEN')).toBe('TOKEN')
    expect(sanitizeLabel('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 4, 'TOKEN')).toBe('ABCD')
  })
})
