import { useEffect, useState } from 'react'

type GateLang = 'id' | 'en'
type Status = { setupRequired: boolean; authenticated: boolean }
type Settings = { rateUsdtPerItlg: string; usdtAddress: string; itlgAddress: string; itlgContract: string }
type Order = {
  id: string
  direction: string
  amountIn: string
  amountOut: string
  rateUsdtPerItlg: string
  paySymbol: string
  receiveSymbol: string
  userReceive: string
  userItlg: string
  userUsdt: string
  txHash: string
  status: 'pending' | 'done' | 'cancelled'
  createdAt: number
}

const COPY = {
  id: {
    title: 'Panel Pemilik',
    setupLead: 'Buat kata sandi untuk panel ini. Kata sandi disimpan hanya sebagai hash scrypt. Penyiapan ini hanya sekali.',
    loginLead: 'Masuk untuk mengubah harga, alamat penerimaan, dan status pesanan.',
    password: 'Kata sandi',
    create: 'Simpan kata sandi',
    signIn: 'Masuk',
    signOut: 'Keluar',
    rate: 'Harga tetap: 1 ITLG =',
    usdt: 'Alamat Terima USDT (BEP20)',
    itlg: 'Alamat Terima ITLG (opsional)',
    contract: 'Kontrak token ITLG BEP20 (opsional)',
    contractHelp: 'Kosongkan kontrak ITLG karena ITLG tidak punya kontrak token. Simpan alamat terima ITLG agar meja ITLG siap. Alamat ITLG dan alamat USDT tidak ditampilkan di halaman pelanggan. Meja USDT tetap dibuka setelah harga dan alamat USDT disimpan.',
    save: 'Simpan',
    saved: 'Tersimpan. Harga baru berlaku untuk pengunjung berikutnya.',
    orders: 'Pesanan masuk',
    empty: 'Belum ada pesanan.',
    pending: 'Sedang diproses',
    done: 'Selesai',
    cancelled: 'Dibatalkan',
    markDone: 'Selesai',
    markCancelled: 'Dibatalkan',
    unavailable: 'Layanan pemilik tidak dapat dihubungi.',
    customer: 'Dompet penerima pelanggan',
    other: 'English',
  },
  en: {
    title: 'Owner panel',
    setupLead: 'Create a password for this panel. It is stored only as a scrypt hash. This setup can be done once.',
    loginLead: 'Sign in to change the rate, the receiving addresses, and order status.',
    password: 'Password',
    create: 'Save password',
    signIn: 'Sign in',
    signOut: 'Sign out',
    rate: 'Fixed price: 1 ITLG =',
    usdt: 'USDT (BEP20) receiving address',
    itlg: 'ITLG receiving address (optional)',
    contract: 'ITLG BEP20 token contract (optional)',
    contractHelp: 'Leave the ITLG contract blank because ITLG has no token contract. Save the ITLG receiving address so the ITLG desk is ready. The ITLG address and the USDT address are not shown on the customer page. The USDT desk still opens after the rate and the USDT address are saved.',
    save: 'Save',
    saved: 'Saved. The new rate applies to the next visitor.',
    orders: 'Incoming orders',
    empty: 'No orders yet.',
    pending: 'Processing',
    done: 'Done',
    cancelled: 'Cancelled',
    markDone: 'Done',
    markCancelled: 'Cancelled',
    unavailable: 'The owner service is not reachable.',
    customer: 'Customer receiving wallet',
    other: 'Indonesia',
  },
} as const

export function OwnerGate() {
  const [lang, setLang] = useState<GateLang>('id')
  const copy = COPY[lang]
  const [status, setStatus] = useState<Status | null>(null)
  const [offline, setOffline] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [settings, setSettings] = useState<Settings>({ rateUsdtPerItlg: '0.50', usdtAddress: '', itlgAddress: '', itlgContract: '' })
  const [orders, setOrders] = useState<Order[]>([])

  async function refresh() {
    try {
      const response = await fetch('/api/auth/status', { credentials: 'same-origin' })
      if (!response.ok) throw new Error('status')
      const body = (await response.json()) as Status
      setStatus(body)
      setOffline(false)
      if (body.authenticated) {
        const [settingsResponse, ordersResponse] = await Promise.all([
          fetch('/api/owner/settings', { credentials: 'same-origin' }),
          fetch('/api/owner/orders', { credentials: 'same-origin' }),
        ])
        if (settingsResponse.ok) setSettings((await settingsResponse.json()) as Settings)
        if (ordersResponse.ok) {
          const payload = (await ordersResponse.json()) as { orders: Order[] }
          setOrders(payload.orders)
        }
      }
    } catch {
      setOffline(true)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  async function submitAuth(path: '/api/auth/setup' | '/api/auth/login') {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      if (!response.ok) {
        setError(body?.error || copy.unavailable)
        return
      }
      setPassword('')
      await refresh()
    } catch {
      setError(copy.unavailable)
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch('/api/owner/settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const body = (await response.json().catch(() => null)) as Settings & { error?: string }
      if (!response.ok) {
        setError(body?.error || copy.unavailable)
        return
      }
      setSettings(body)
      setNotice(copy.saved)
    } catch {
      setError(copy.unavailable)
    } finally {
      setBusy(false)
    }
  }

  async function mark(id: string, next: 'done' | 'cancelled') {
    setError(null)
    const response = await fetch(`/api/owner/orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: next }),
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      setError(body?.error || copy.unavailable)
      return
    }
    await refresh()
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
    setStatus({ setupRequired: false, authenticated: false })
    setOrders([])
  }

  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-8" data-testid="owner-gate" lang={lang}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{copy.title}</h1>
        <button type="button" className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold ring-1 ring-line" onClick={() => setLang(lang === 'id' ? 'en' : 'id')}>
          {copy.other}
        </button>
      </div>
      {offline && <p className="rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{copy.unavailable}</p>}
      {status?.setupRequired && (
        <form
          data-testid="owner-setup"
          className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5"
          onSubmit={(event) => {
            event.preventDefault()
            void submitAuth('/api/auth/setup')
          }}
        >
          <p className="text-sm leading-6 text-muted">{copy.setupLead}</p>
          <Password label={copy.password} value={password} onChange={setPassword} autoComplete="new-password" />
          {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
          <button type="submit" disabled={busy} className="mt-4 h-11 w-full rounded-2xl bg-brand-500 text-sm font-semibold text-white disabled:opacity-60">
            {copy.create}
          </button>
        </form>
      )}
      {status && !status.setupRequired && !status.authenticated && (
        <form
          data-testid="owner-login"
          className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5"
          onSubmit={(event) => {
            event.preventDefault()
            void submitAuth('/api/auth/login')
          }}
        >
          <p className="text-sm leading-6 text-muted">{copy.loginLead}</p>
          <Password label={copy.password} value={password} onChange={setPassword} autoComplete="current-password" />
          {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
          <button type="submit" disabled={busy} className="mt-4 h-11 w-full rounded-2xl bg-brand-500 text-sm font-semibold text-white disabled:opacity-60">
            {copy.signIn}
          </button>
        </form>
      )}
      {status?.authenticated && (
        <div className="space-y-4">
          <section className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5">
            <label className="block text-sm font-semibold">
              {copy.rate}
              <input
                data-testid="owner-rate"
                value={settings.rateUsdtPerItlg}
                onChange={(event) => setSettings((current) => ({ ...current, rateUsdtPerItlg: event.target.value }))}
                inputMode="decimal"
                className="mt-1 w-full rounded-2xl border border-line px-3 py-2 font-mono text-base outline-none"
              />
              <span className="mt-1 block text-xs font-normal text-muted">USDT</span>
            </label>
            <TextField label={copy.usdt} testId="owner-usdt" value={settings.usdtAddress} onChange={(usdtAddress) => setSettings((current) => ({ ...current, usdtAddress }))} />
            <TextField label={copy.itlg} testId="owner-itlg" value={settings.itlgAddress} onChange={(itlgAddress) => setSettings((current) => ({ ...current, itlgAddress }))} />
            <TextField label={copy.contract} testId="owner-contract" value={settings.itlgContract} onChange={(itlgContract) => setSettings((current) => ({ ...current, itlgContract }))} />
            <p className="mt-2 text-xs leading-5 text-muted">{copy.contractHelp}</p>
            {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
            {notice && <p className="mt-3 text-sm text-emerald-700">{notice}</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" disabled={busy} onClick={() => void save()} className="h-11 flex-1 rounded-2xl bg-brand-500 text-sm font-semibold text-white disabled:opacity-60">
                {copy.save}
              </button>
              <button type="button" onClick={() => void logout()} className="h-11 rounded-2xl bg-white px-4 text-sm font-semibold ring-1 ring-line">
                {copy.signOut}
              </button>
            </div>
          </section>
          <section data-testid="owner-orders" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-black/5">
            <h2 className="text-sm font-semibold">{copy.orders}</h2>
            {orders.length === 0 && <p className="mt-2 text-sm text-muted">{copy.empty}</p>}
            <ul className="mt-3 space-y-3">
              {orders.map((order) => (
                <li key={order.id} className="rounded-2xl bg-mist px-3 py-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{order.id}</span>
                    <span className="text-xs font-semibold">{copy[order.status]}</span>
                  </div>
                  <p className="mt-1">
                    {order.paySymbol} → {order.receiveSymbol} · {order.amountIn} → {order.amountOut}
                  </p>
                  <p className="text-xs text-muted">1 ITLG = {order.rateUsdtPerItlg} USDT</p>
                  <p className="mt-1 break-all text-xs">
                    {copy.customer}: {order.userReceive}
                  </p>
                  {order.txHash && <p className="break-all text-xs">{order.txHash}</p>}
                  <p className="text-xs text-muted">{new Date(order.createdAt).toISOString()}</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="rounded-full bg-white px-3 py-1 text-xs font-semibold ring-1 ring-line" onClick={() => void mark(order.id, 'done')}>
                      {copy.markDone}
                    </button>
                    <button type="button" className="rounded-full bg-white px-3 py-1 text-xs font-semibold ring-1 ring-line" onClick={() => void mark(order.id, 'cancelled')}>
                      {copy.markCancelled}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </main>
  )
}

function Password({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
}) {
  return (
    <label className="mt-3 block text-sm font-semibold">
      {label}
      <input
        type="password"
        value={value}
        autoComplete={autoComplete}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-2xl border border-line px-3 py-2 font-normal outline-none"
      />
    </label>
  )
}

function TextField({ label, value, onChange, testId }: { label: string; value: string; onChange: (value: string) => void; testId: string }) {
  return (
    <label className="mt-3 block text-sm font-semibold">
      {label}
      <input
        data-testid={testId}
        value={value}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-2xl border border-line px-3 py-2 font-mono text-xs font-normal outline-none"
      />
    </label>
  )
}
