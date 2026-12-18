export const LANGS = ['id', 'en', 'ms', 'vi', 'th', 'zh', 'ja', 'ko', 'es', 'ar', 'pt', 'hi'] as const
export type Lang = (typeof LANGS)[number]

export function matchLang(raw: string | null | undefined): Lang | null {
  if (!raw) return null
  const primary = raw.trim().toLowerCase().replace('_', '-').split('-')[0] ?? ''
  return (LANGS as readonly string[]).includes(primary) ? (primary as Lang) : null
}

/** Pick the first supported language from an Accept-Language header. */
export function languageFromHeader(header: string | undefined): Lang {
  if (!header) return 'en'
  const ranked = header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';')
      const qParam = params.find((item) => item.trim().toLowerCase().startsWith('q='))
      const q = qParam ? Number(qParam.trim().slice(2)) : 1
      return { tag: tag?.trim() ?? '', q: Number.isFinite(q) ? q : 0 }
    })
    .filter((part) => part.tag.length > 0)
    .sort((a, b) => b.q - a.q)
  for (const part of ranked) {
    const match = matchLang(part.tag)
    if (match) return match
  }
  return 'en'
}
