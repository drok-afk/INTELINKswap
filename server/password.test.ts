// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { NODE_SCRYPT, WORKER_SCRYPT, hashPassword, verifyPassword } from './password.ts'

describe('password cost', () => {
  it('keeps the stronger scrypt cost on Node and a Workers-sized cost', () => {
    expect(NODE_SCRYPT.N).toBe(16384)
    expect(WORKER_SCRYPT.N).toBe(4096)
    expect(WORKER_SCRYPT.r).toBe(8)
    const started = performance.now()
    const record = hashPassword('worker-unit-access', WORKER_SCRYPT)
    const elapsed = performance.now() - started
    expect(verifyPassword('worker-unit-access', record)).toBe(true)
    expect(verifyPassword('other-pass', record)).toBe(false)
    expect(elapsed).toBeLessThan(15)
  })
})
