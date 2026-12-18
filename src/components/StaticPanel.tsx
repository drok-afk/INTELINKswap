export function StaticPanel({ kind }: { kind: 'perp' | 'staking' }) {
  const copy =
    kind === 'perp'
      ? {
          title: 'Perpetuals',
          lead: 'Perpetual contracts are not connected.',
          body: 'InterlinkSwap does not route perpetual orders. No positions, margin, funding rates, or open interest are shown because no perp contract is configured for this app.',
        }
      : {
          title: 'Staking',
          lead: 'Staking contracts are not connected.',
          body: 'There is no staking pool wired into this app. No APY, reward rate, or staked balance is shown.',
        }
  return (
    <section data-testid={`${kind}-panel`} className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-black/5">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-500">
        <svg viewBox="0 0 32 32" className="h-8 w-8" fill="none" aria-hidden="true">
          <circle cx="16" cy="8" r="2.2" fill="currentColor" />
          <circle cx="8" cy="22" r="2.2" fill="currentColor" />
          <circle cx="24" cy="22" r="2.2" fill="currentColor" />
          <path d="M16 10.2 9.4 19.6M16 10.2l6.6 9.4M10.6 22h10.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </div>
      <h1 className="mt-4 text-lg font-semibold">{copy.title}</h1>
      <p className="mt-2 font-medium">{copy.lead}</p>
      <p className="mt-2 text-sm leading-6 text-muted">{copy.body}</p>
    </section>
  )
}
