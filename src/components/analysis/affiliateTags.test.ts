import { describe, expect, it } from 'vitest'
import type { Bean, Brew } from '../../db'
import { affiliatePicksFor, affiliateTagsFor } from './affiliateTags'

const NOW = new Date('2026-12-03T09:00:00+09:00')
const bean = (id: string, origin: string, roastLevel?: Bean['roastLevel']): Bean =>
  ({ id, name: id, origin, roastLevel, createdAt: NOW.toISOString() }) as Bean
const brew = (id: string, beanId: string, rating: number, daysAgo = 0): Brew => ({
  id, beanId, rating, flavors: [], cupping: {}, doseG: 15, waterG: 240, createdAt: NOW.toISOString(),
  brewedAt: new Date(NOW.getTime() - daysAgo * 86400000).toISOString(),
}) as Brew

describe('affiliateTagsFor', () => {
  it('カッピングが無くても、星と豆の情報（豆の好み）からタグが出る', () => {
    const beans = [bean('e', 'エチオピア イルガチェフェ', 'light')]
    const brews = [brew('1', 'e', 5, 0), brew('2', 'e', 5, 1), brew('3', 'e', 4, 2)]
    const tags = affiliateTagsFor(brews, [], beans, NOW)
    expect(tags).toContain('roast:light')
    expect(tags).toContain('country:エチオピア')
  })
  it('記録が無ければ空＝枠を出さない', () => {
    expect(affiliateTagsFor([], [], [], NOW)).toEqual([])
    expect(affiliatePicksFor([], [], [], NOW)).toEqual([])
  })
})
