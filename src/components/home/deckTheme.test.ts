import { describe, expect, it } from 'vitest'
import { DECK_THEMES, DEFAULT_DECK_THEME, PLATES, deckTheme, isDeckThemeAvailable } from './deckTheme'
import { contrastRatio } from '../library/jacketColor'

describe('レコード台のテーマ', () => {
  it('知らない値・欠けた値は既定のテーマで描く', () => {
    expect(deckTheme(undefined).id).toBe(DEFAULT_DECK_THEME)
    expect(deckTheme('no-such-theme').id).toBe(DEFAULT_DECK_THEME)
    expect(deckTheme('walnut', ['walnut']).id).toBe('walnut')
  })

  it('集める台は手に入れるまで選べず、保存されていても既定で描く', () => {
    const c = DECK_THEMES.find(t => t.tier === 'collect')!
    expect(isDeckThemeAvailable(c)).toBe(false)
    expect(deckTheme(c.id).id).toBe(DEFAULT_DECK_THEME)
  })

  it('既定のテーマは誰でも使える', () => {
    expect(isDeckThemeAvailable(deckTheme(DEFAULT_DECK_THEME))).toBe(true)
  })

  it('id は重ならない', () => {
    expect(new Set(DECK_THEMES.map(t => t.id)).size).toBe(DECK_THEMES.length)
  })

  // 銘板は不透明なので、台の模様に関係なくここで読みやすさが決まる（§9 の 4.5:1）。
  // グラデーションの上端・下端の両方で確かめる
  it.each(Object.entries(PLATES))('銘板 %s: 一言と強調が板のどこでも 4.5:1 以上', (_, p) => {
    for (const bg of [p.top, p.bottom]) {
      expect(contrastRatio(p.text, bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(p.accent, bg)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('手に入れた台', () => {
  it('手に入れた台だけ選べ、ほかは既定のまま', () => {
    const oak = DECK_THEMES.find(t => t.id === 'oak')!
    expect(isDeckThemeAvailable(oak, ['oak'])).toBe(true)
    expect(deckTheme('oak', ['oak']).id).toBe('oak')
    expect(deckTheme('marble', ['oak']).id).toBe(DEFAULT_DECK_THEME)
  })
})
