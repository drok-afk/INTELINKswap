import type { Hono } from 'hono'
import { createApi } from './api.ts'
import { KvBackend, type DeskKv } from './kv.ts'
import { WORKER_SCRYPT } from './password.ts'
import { DeskStore, type DeskEnv } from './store.ts'

export interface WorkerEnv extends DeskEnv {
  DESK: DeskKv
  ASSETS: { fetch: (request: Request) => Promise<Response> }
}

const apps = new WeakMap<DeskKv, { store: DeskStore; app: Hono }>()

function appFor(env: WorkerEnv): Hono {
  const existing = apps.get(env.DESK)
  if (existing) {
    existing.store.reload()
    return existing.app
  }
  const store = new DeskStore(new KvBackend(env.DESK), env, WORKER_SCRYPT)
  const app = createApi(store)
  apps.set(env.DESK, { store, app })
  return app
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return appFor(env).fetch(request)
    }
    return env.ASSETS.fetch(request)
  },
}
