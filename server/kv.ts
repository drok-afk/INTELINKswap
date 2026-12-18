import type { DeskBackend } from './store.ts'

export type DeskKv = {
  get(key: string, type: 'json'): Promise<unknown>
  put(key: string, value: string): Promise<void>
}

const KEY = 'desk'

/** Durable desk state for Cloudflare Workers. One key holds the whole desk. */
export class KvBackend implements DeskBackend {
  private kv: DeskKv

  constructor(kv: DeskKv) {
    this.kv = kv
  }

  async load(): Promise<unknown> {
    return this.kv.get(KEY, 'json')
  }

  async save(state: unknown): Promise<void> {
    await this.kv.put(KEY, JSON.stringify(state))
  }
}

export function memoryKv(): DeskKv {
  const values = new Map<string, string>()
  return {
    async get(key) {
      const raw = values.get(key)
      return raw ? (JSON.parse(raw) as unknown) : null
    },
    async put(key, value) {
      values.set(key, value)
    },
  }
}
