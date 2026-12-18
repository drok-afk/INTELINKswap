import { tokenBadgeClass } from '../lib/format'
import type { Token } from '../lib/types'

export function TokenIcon({
  token,
  size = 'md',
}: {
  token: Pick<Token, 'symbol' | 'address'>
  size?: 'sm' | 'md'
}) {
  const dim = size === 'sm' ? 'h-6 w-6 text-[10px]' : 'h-8 w-8 text-xs'
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-bold ${dim} ${tokenBadgeClass(token)}`}
      aria-hidden="true"
    >
      {token.symbol.slice(0, 1).toUpperCase()}
    </span>
  )
}
