import { describe, expect, it } from 'vitest'
import type { Brew } from '../../db'
import { toTastingBrew, toTastingVisit } from './tastingRecord'

describe('toTastingBrew', () => {
  it('豆ありの感想: 条件を持たず、代表量のカフェインを入れる', () => {
    const b = toTastingBrew({ rating: 4, flavors: ['フルーティ'], bean: { id: 'b1' } })
    expect(b.entry).toBe('tasting')
    expect(b.beanId).toBe('b1')
    expect(b.rating).toBe(4)
    expect(b.flavors).toEqual(['フルーティ'])
    expect(b.caffeineAmount).toBe(96)
    // 条件は入れない（残量・ベスト条件・前回値に影響させない）
    expect([b.doseG, b.waterG, b.grindSize, b.tempC, b.recipeId]).toEqual([undefined, undefined, undefined, undefined, undefined])
  })

  it('不明: 豆なしで残し、カフェインは数える', () => {
    const b = toTastingBrew({ rating: 3, flavors: [] })
    expect(b.entry).toBe('tasting')
    expect(b.beanId).toBeUndefined()
    expect(b.caffeineAmount).toBe(96)
  })

  it('デカフェ豆は10%', () => {
    expect(toTastingBrew({ rating: 4, flavors: [], bean: { id: 'b1', decaf: true } }).caffeineAmount).toBe(10)
  })

  it('編集: id・日時・メモや写真は保ち、豆を外せば不明になる', () => {
    const existing: Brew = {
      id: 'x', createdAt: '2026-11-01T00:00:00.000Z', brewedAt: '2026-11-01T08:00:00.000Z',
      entry: 'tasting', beanId: 'b1', rating: 2, flavors: ['ナッツ'], cupping: {}, note: 'メモ',
    }
    const b = toTastingBrew({ rating: 5, flavors: [] }, existing)
    expect(b.id).toBe('x')
    expect(b.brewedAt).toBe('2026-11-01T08:00:00.000Z')
    expect(b.note).toBe('メモ')
    expect(b.beanId).toBeUndefined()
    expect(b.rating).toBe(5)
  })
})

describe('toTastingVisit', () => {
  it('お店の一杯: 店名とドリンク名で残し、推定は estimate に分ける（beanOrigin は空）', () => {
    const v = toTastingVisit({
      rating: 4, flavors: ['チョコ'],
      cafe: {
        cafeName: ' ドトール ', drinkName: 'ブレンド', caffeine: 150,
        estimate: { origins: ['ブラジル'], source: 'chain' },
      },
    })
    expect(v.cafeName).toBe('ドトール')
    expect(v.drinkName).toBe('ブレンド')
    expect(v.rating).toBe(4)
    expect(v.beanOrigin).toBeUndefined()
    expect(v.estimate).toEqual({ origins: ['ブラジル'], source: 'chain' })
    expect(v.caffeineAmount).toBe(150)
  })
})
