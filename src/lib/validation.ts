import { getAddress, isAddress, zeroAddress, type Address } from 'viem'

export const SECRET_ERROR =
  'That looks like a secret. Paste only a public 0x address. The value was discarded and was not stored.'

export function looksLikeSecret(input: string): boolean {
  const value = input.trim()
  if (!value) return false
  if (/^(0x)?[a-fA-F0-9]{64}$/.test(value)) return true
  if (/^(0x)?[a-fA-F0-9]{128}$/.test(value)) return true
  const words = value.toLowerCase().split(/[\s,]+/).filter(Boolean)
  if (words.length >= 12 && words.length <= 24 && words.every((word) => /^[a-z]+$/.test(word))) return true
  if (/ciphertext/i.test(value) && /kdf/i.test(value)) return true
  return false
}

export function classifyAddressInput(
  input: string,
): { ok: true; address: Address } | { ok: false; reason: 'empty' | 'secret' | 'invalid' } {
  const value = input.trim()
  if (!value) return { ok: false, reason: 'empty' }
  if (looksLikeSecret(value)) return { ok: false, reason: 'secret' }
  if (!isAddress(value, { strict: false })) return { ok: false, reason: 'invalid' }
  const address = getAddress(value)
  if (address === zeroAddress) return { ok: false, reason: 'invalid' }
  return { ok: true, address }
}

export function isSupportedDecimals(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 24
}

export function sanitizeLabel(value: string, max: number, fallback: string): string {
  const cleaned = Array.from(value)
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0
      return code >= 32 && code !== 127
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
  return cleaned || fallback
}

export function resolveRecipient(args: {
  enabled: boolean
  input: string
  signer: Address | null
}): { ok: true; to: Address | null } | { ok: false; error: string } {
  if (!args.enabled) return { ok: true, to: args.signer }
  if (args.input.trim() === '') {
    return { ok: false, error: 'Enter a recipient address, or turn this option off.' }
  }
  const parsed = classifyAddressInput(args.input)
  if (!parsed.ok) {
    return {
      ok: false,
      error:
        parsed.reason === 'secret'
          ? SECRET_ERROR
          : 'Enter a valid public address: 0x followed by 40 hex characters.',
    }
  }
  return { ok: true, to: parsed.address }
}
