import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DICT, I18nProvider, LANGS, detectLanguage, useI18n } from './i18n'
import { languageFromHeader, matchLang } from './langs'

describe('language detection', () => {
  afterEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
    document.documentElement.lang = 'en'
    document.documentElement.dir = 'ltr'
  })

  it('maps browser and Accept-Language tags onto the supported set', () => {
    expect(matchLang('zh-CN')).toBe('zh')
    expect(matchLang('pt-BR')).toBe('pt')
    expect(matchLang('id-ID')).toBe('id')
    expect(matchLang('fr')).toBeNull()
    expect(languageFromHeader('id-ID,en;q=0.8')).toBe('id')
    expect(languageFromHeader('fr,en;q=0.9')).toBe('en')
    expect(languageFromHeader('zh-TW,zh;q=0.4')).toBe('zh')
    expect(languageFromHeader(undefined)).toBe('en')
    for (const lang of LANGS) {
      expect(DICT[lang]['desk.processing'].length).toBeGreaterThan(3)
      expect(DICT[lang]['modal.title'].length).toBeGreaterThan(3)
    }
  })

  it('prefers a saved choice, then navigator.languages, then English', () => {
    localStorage.clear()
    vi.stubGlobal('navigator', { language: 'fr-FR', languages: ['fr', 'vi-VN'] })
    expect(detectLanguage()).toBe('vi')
    localStorage.setItem('intlinkswap.lang', 'ja')
    expect(detectLanguage()).toBe('ja')
  })

  it('sets Arabic as right to left', () => {
    localStorage.setItem('intlinkswap.lang', 'en')
    function Probe() {
      const { setLang, t } = useI18n()
      return <button onClick={() => setLang('ar')}>{t('desk.processing')}</button>
    }
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    )
    expect(document.documentElement.dir).toBe('ltr')
    fireEvent.click(screen.getByRole('button'))
    expect(document.documentElement.lang).toBe('ar')
    expect(document.documentElement.dir).toBe('rtl')
    expect(screen.getByRole('button')).toHaveTextContent('جارٍ معالجة المبادلة')
  })
})