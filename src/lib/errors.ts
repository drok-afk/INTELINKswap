export function shortError(error: unknown): string {
  if (typeof error === 'string') return error.replace(/\s+/g, ' ').slice(0, 180)
  if (error && typeof error === 'object') {
    const record = error as { code?: number | string; shortMessage?: string; message?: string }
    if (record.code === 4001 || record.code === 'ACTION_REJECTED') return 'Request rejected in the wallet.'
    const message = record.shortMessage || record.message || 'Request failed'
    return message.replace(/\s+/g, ' ').slice(0, 180)
  }
  return 'Request failed'
}
