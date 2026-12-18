import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { createApp } from './app.ts'

const port = Number(process.env.PORT || 4173)
const hostname = process.env.HOST || '127.0.0.1'
const dataPath = process.env.DATA_PATH || fileURLToPath(new URL('../data/desk.json', import.meta.url))
const distDir = fileURLToPath(new URL('../dist/', import.meta.url))

const app = createApp({
  dataPath,
  distDir,
  env: {
    OWNER_ACCESS_CODE: process.env.OWNER_ACCESS_CODE,
    OWNER_ACCESS_CODE_HASH: process.env.OWNER_ACCESS_CODE_HASH,
    SESSION_SECRET: process.env.SESSION_SECRET,
  },
})

serve({ fetch: app.fetch, port, hostname }, (info) => {
  console.log(`InterlinkSwap listening on http://${info.address}:${info.port}`)
})
