import { tokenBadgeClass } from '../lib/format'

/** Gold InterLink mark used for ITLG on the reference swap. */
const ITLG_MARK =
  'M6.25 9.53L5.94 9.94L5.77 10.42L5.68 12.00L5.88 13.67L6.12 14.25L6.47 14.74L7.33 15.53L8.83 16.54L11.50 17.87L12.08 18.06L12.58 18.11L13.06 18.02L13.41 17.80L13.71 17.40L13.87 16.83L13.90 14.67L13.65 13.50L13.09 12.61L12.49 12.07L11.58 11.49L7.67 9.44L6.92 9.26L6.53 9.35ZM1.54 7.09L1.15 7.53L0.95 8.25L1.02 9.08L1.32 9.71L1.93 10.29L2.67 10.68L3.33 10.76L3.96 10.52L4.41 9.99L4.61 9.25L4.54 8.42L4.20 7.69L3.65 7.18L3.00 6.92L2.17 6.88ZM13.58 1.02L12.67 1.20L10.67 2.05L7.92 3.65L7.05 4.37L6.41 5.17L6.11 5.83L6.16 6.36L6.61 6.77L8.33 7.24L10.42 8.36L18.17 13.05L20.58 14.82L22.40 16.50L23.56 18.00L24.43 19.92L24.73 21.50L24.73 23.00L24.61 24.00L23.94 26.75L23.52 27.83L22.73 29.30L22.34 29.71L21.66 29.89L20.50 29.76L18.00 28.92L17.33 28.62L16.33 27.87L15.33 26.83L14.54 25.67L14.12 24.75L13.90 23.83L13.64 21.92L13.36 21.00L12.78 20.00L11.99 19.16L9.08 17.27L8.17 16.88L7.42 16.73L6.75 16.74L6.19 16.95L5.71 17.37L5.41 18.00L5.27 19.00L5.25 23.25L5.33 24.58L5.50 25.67L6.03 27.67L6.97 29.58L7.61 30.50L8.51 31.48L9.50 32.33L10.42 32.91L12.08 33.58L12.92 33.81L13.83 33.91L15.50 33.90L16.92 33.64L19.25 32.69L22.75 30.23L25.42 28.94L27.42 27.71L29.33 26.22L31.10 24.33L31.90 23.17L32.54 22.00L32.88 21.08L33.28 19.25L33.40 17.50L32.95 14.83L32.53 13.67L31.19 11.42L30.48 10.59L29.58 9.76L27.58 8.40L16.58 1.95L14.92 1.18L14.25 1.04Z'

const SIZES = { sm: 26, md: 32 } as const

export function TokenIcon({
  token,
  size = 'md',
}: {
  token: { symbol: string; address: string }
  size?: 'sm' | 'md'
}) {
  const px = SIZES[size]
  const symbol = token.symbol.toUpperCase()
  if (symbol === 'ITLG') return <ItlgMark size={px} />
  if (symbol === 'USDT') return <UsdtMark size={px} />
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-bold ${size === 'sm' ? 'h-6 w-6 text-[10px]' : 'h-8 w-8 text-xs'} ${tokenBadgeClass(token)}`}
      aria-hidden="true"
    >
      {token.symbol.slice(0, 1).toUpperCase()}
    </span>
  )
}

function ItlgMark({ size }: { size: number }) {
  const inner = Math.round(size * 0.72)
  return (
    <span
      data-testid="token-logo-itlg"
      className="grid shrink-0 place-items-center rounded-full border border-line bg-white"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg width={inner} height={inner} viewBox="0.6 0.6 33.4 33.8">
        <path fill="#D4A017" fillRule="evenodd" d={ITLG_MARK} />
      </svg>
    </span>
  )
}

function UsdtMark({ size }: { size: number }) {
  return (
    <svg data-testid="token-logo-usdt" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <circle cx="16" cy="16" r="16" fill="#26A17B" />
      <rect x="8.5" y="8" width="15" height="3.4" rx="1" fill="#fff" />
      <rect x="14.3" y="11" width="3.4" height="13.5" fill="#fff" />
      <ellipse cx="16" cy="15.6" rx="8" ry="2.3" fill="none" stroke="#fff" strokeWidth="1.8" />
    </svg>
  )
}
