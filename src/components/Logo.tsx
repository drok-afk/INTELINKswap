export function Logo({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <img
      src="/intlinkswap-logo.png"
      alt=""
      width={706}
      height={706}
      draggable={false}
      className={`${className} object-contain`}
    />
  )
}
