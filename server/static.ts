import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'

export function attachStatic(app: Hono, distDir: string | undefined): void {
  if (!distDir || !existsSync(distDir)) return
  app.use('*', serveStatic({ root: distDir }))
  const indexPath = join(distDir, 'index.html')
  app.get('*', (c) => {
    if (!existsSync(indexPath)) return c.text('Not found', 404)
    const html = readFileSync(indexPath)
    return c.body(html, 200, { 'content-type': 'text/html; charset=utf-8' })
  })
}
