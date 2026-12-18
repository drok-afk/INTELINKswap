import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import puppeteer from 'puppeteer-core'

const chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome'
const outDir = process.env.SHOT_DIR || '/opt/cursor/artifacts'
const port = 4173
const base = `http://127.0.0.1:${port}`

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(base)
      if (response.ok) return
    } catch {
      // Preview is still booting.
    }
    await sleep(250)
  }
  throw new Error('vite preview did not start')
}

const preview = spawn('npm', ['run', 'preview', '--', '--port', String(port), '--strictPort'], {
  stdio: 'inherit',
  env: process.env,
})

try {
  await waitForServer()
  await mkdir(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
  })
  try {
    const page = await browser.newPage()
    async function shoot(name, width, height, { fullPage = false, connect = false } = {}) {
      await page.setViewport({ width, height, deviceScaleFactor: 1 })
      await page.goto(base, { waitUntil: 'networkidle0', timeout: 30000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForFunction(() => {
        const status = document.querySelector('[data-testid="markets-status"]')
        return status && status.getAttribute('data-status') !== 'loading'
      }, { timeout: 20000 })
      if (connect) {
        await page.click('[data-testid="connect-button"]')
        await page.waitForSelector('[data-testid="connect-modal"]')
      }
      await page.screenshot({ path: `${outDir}/${name}.png`, fullPage })
    }
    await shoot('intlinkswap-swap-mobile-390x844', 390, 844, { fullPage: true })
    await shoot('intlinkswap-swap-desktop-1280x800', 1280, 800, { fullPage: false })
    await shoot('intlinkswap-connect-mobile-390x844', 390, 844, { fullPage: false, connect: true })
  } finally {
    await browser.close()
  }
} finally {
  preview.kill('SIGTERM')
}
