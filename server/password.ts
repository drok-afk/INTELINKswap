import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export type ScryptParams = { N: number; r: number; p: number; keylen: number }

/** Node and Render have no 10 ms CPU cap, so the desk keeps the stronger cost. */
export const NODE_SCRYPT: ScryptParams = { N: 16384, r: 8, p: 1, keylen: 32 }

/**
 * Workers Free stops a request after 10 ms of CPU.
 * N=16384 measured about 33 ms in Node and would be killed.
 * N=4096, r=8 measured about 8 ms and still uses scrypt's memory-hard design.
 */
export const WORKER_SCRYPT: ScryptParams = { N: 4096, r: 8, p: 1, keylen: 32 }

export type AccessRecord = { salt: string; hash: string; N: number; r: number; p: number; keylen: number }

const MAXMEM = 64 * 1024 * 1024

export function hashPassword(password: string, params: ScryptParams): AccessRecord {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, params.keylen, { N: params.N, r: params.r, p: params.p, maxmem: MAXMEM })
  return {
    salt: salt.toString('base64'),
    hash: hash.toString('base64'),
    N: params.N,
    r: params.r,
    p: params.p,
    keylen: params.keylen,
  }
}

export function verifyPassword(password: string, record: AccessRecord): boolean {
  const salt = Buffer.from(record.salt, 'base64')
  const expected = Buffer.from(record.hash, 'base64')
  if (salt.length === 0 || expected.length === 0) return false
  const got = scryptSync(password, salt, record.keylen, { N: record.N, r: record.r, p: record.p, maxmem: MAXMEM })
  if (got.length !== expected.length) return false
  return timingSafeEqual(got, expected)
}

export function deriveEnvRecord(password: string, sessionSecret: string, params: ScryptParams): AccessRecord {
  const salt = createHash('sha256').update(`intlinkswap-env-salt:${sessionSecret}`).digest()
  const hash = scryptSync(password, salt, params.keylen, { N: params.N, r: params.r, p: params.p, maxmem: MAXMEM })
  return {
    salt: salt.toString('base64'),
    hash: hash.toString('base64'),
    N: params.N,
    r: params.r,
    p: params.p,
    keylen: params.keylen,
  }
}

export function parseAccessHash(raw: string | undefined): AccessRecord | null {
  if (!raw) return null
  const parts = raw.split(':')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return null
  const N = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  const salt = parts[4] ?? ''
  const hash = parts[5] ?? ''
  if (!Number.isInteger(N) || N < 1024 || !Number.isInteger(r) || r < 1 || !Number.isInteger(p) || p < 1) return null
  if (!salt || !hash) return null
  return { salt, hash, N, r, p, keylen: 32 }
}
