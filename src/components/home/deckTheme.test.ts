import { describe, expect, it } from 'vitest'
import { DECK_THEMES, DEFAULT_DECK_THEME, deckTheme } from './deckTheme'
import { contrastRatio } from '../library/jacketColor'

describe('ターンテーブルの台のテーマ', () => {
  it('知らない値・欠けた値は既定のテーマで描く', () => {
    expect(deckTheme(undefined).id).toBe(DEFAULT_DECK_THEME)
    expect(deckTheme('no-such-theme').id).toBe(DEFAULT_DECK_THEME)
    expect(deckTheme('classic').id).toBe('classic')
  })

  it('id は重ならない', () => {
    expect(new Set(DECK_THEMES.map(t => t.id)).size).toBe(DECK_THEMES.length)
  })

  // 木目などの明るい台を足したときに、下の一言が読めなくなるのを防ぐ（§9 の 4.5:1）
  it.each(DECK_THEMES.map(t => [t.id, t] as const))('%s: 下の一言が台のいちばん明るい所でも 4.5:1 以上', (_, t) => {
    expect(contrastRatio(t.caption, t.plinthLightest)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(t.captionAccent, t.plinthLightest)).toBeGreaterThanOrEqual(4.5)
  })
})
