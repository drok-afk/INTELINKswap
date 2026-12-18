import { NODE_SCRYPT, type ScryptParams } from './password.ts'
import { createApi } from './api.ts'
import { FileBackend } from './file.ts'
import { attachStatic } from './static.ts'
import { DeskStore, type DeskEnv } from './store.ts'

export type AppEnv = DeskEnv

export function createApp(options: { dataPath: string; distDir?: string; env?: AppEnv; scrypt?: ScryptParams }) {
  const store = new DeskStore(new FileBackend(options.dataPath), options.env ?? {}, options.scrypt ?? NODE_SCRYPT)
  const app = createApi(store)
  attachStatic(app, options.distDir)
  return app
}
