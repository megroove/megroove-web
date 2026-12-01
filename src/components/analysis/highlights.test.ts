import { describe, expect, it } from 'vitest'
import type { Bean, Brew, CafeVisit } from '../../db'
import { calcBestDrink, calcTodaySummary, calcTopCafe } from './highlights'

const now = new Date(2026, 11, 15, 12, 0, 0)
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString()
const bean: Bean = { id: 'eth', name: 'イルガチェフェ', roastLevel: 'light', createdAt: at(1) }
const beanMap = new Map([[bean.id, bean]])

const brew = (rating: number | undefined, day: number, extra: Partial<Brew> = {}): Brew => ({
  id: `${day}-${rating}-${Math.random()}`, beanId: 'eth', rating, brewedAt: at(day), createdAt: at(day),
  flavors: [], cupping: {}, ...extra,
})
const visit = (cafeName: string, day: number, rating?: number, drinkName?: string): CafeVisit => ({
  id: `${cafeName}-${day}-${Math.random()}`, cafeName, drinkName, rating, flavors: [], visitedAt: at(day), createdAt: at(day),
})

describe('calcBestDrink', () => {
  it('最高の星のうち回数が多いものを今月から選ぶ', () => {
    const r = calcBestDrink([brew(5, 2), brew(5, 3), brew(4, 4)], beanMap, [visit('A', 5, 5, 'ラテ')], now)
    expect(r).toEqual({ name: 'イルガチェフェ', rating: 5, count: 2 })
  })
  it('先月の記録と「不明」は入れない', () => {
    const lastMonth = { ...brew(5, 1), brewedAt: new Date(2026, 10, 30).toISOString() }
    const unknown = brew(5, 3, { beanId: undefined, entry: 'tasting' })
    expect(calcBestDrink([lastMonth, unknown, brew(3, 4)], beanMap, [], now)).toEqual({ name: 'イルガチェフェ', rating: 3, count: 1 })
  })
  it('記録が無ければ null', () => {
    expect(calcBestDrink([], beanMap, [], now)).toBeNull()
  })
})

describe('calcTopCafe', () => {
  it('今月いちばん多く行った店', () => {
    expect(calcTopCafe([visit('A', 2), visit('B', 3), visit('B', 4)], now)).toEqual({ name: 'B', count: 2 })
    expect(calcTopCafe([], now)).toBeNull()
  })
})

describe('calcTodaySummary', () => {
  it('今日の杯数と、24時間以内のカフェイン（他の飲料も合算）', () => {
    const s = calcTodaySummary(
      [brew(4, 15, { caffeineAmount: 96 }), brew(4, 14, { caffeineAmount: 96 })],
      [visit('A', 15)],
      [{ caffeineAmount: 50, consumedAt: at(15, 10) }],
      now,
    )
    expect(s.cups).toBe(2)
    expect(s.residualMg).toBeGreaterThan(96)
  })
})
