import { describe, expect, it } from 'vitest'
import type { CafeVisit } from '../../db'
import type { ChainDrink } from './chainDrinks'
import {
  estimateCafeDrink, estimateCafeTastingCaffeine, findChainDrink, formatEstimate,
  normalizeDrinkName, visitOrigins,
} from './drinkEstimate'

let seq = 0
const visit = (extra: Partial<CafeVisit>): CafeVisit => ({
  id: `v${++seq}`, cafeName: 'カフェ', flavors: [],
  visitedAt: '2026-11-01T00:00:00.000Z', createdAt: '2026-11-01T00:00:00.000Z', ...extra,
})

const LIST: ChainDrink[] = [{
  cafe: 'ドトール', drink: 'ブレンドコーヒー', aliases: ['ブレンド'],
  origins: ['ブラジル', 'コロンビア'], roastLevel: 'medium-dark', drinkType: 'filter',
  sourceUrl: 'https://example.com', checkedAt: '2026-12',
}]

describe('normalizeDrinkName', () => {
  it('全角半角・ひらがな・空白・記号の差を無視する', () => {
    expect(normalizeDrinkName('ｶﾌｪ ラテ')).toBe(normalizeDrinkName('かふぇ・らて'))
    expect(normalizeDrinkName('Blue Bottle')).toBe('bluebottle')
  })
})

describe('estimateCafeDrink', () => {
  it('同じ店×ドリンクの、自分で入れた産地を新しい順に使う', () => {
    const visits = [
      visit({ cafeName: '近所の店', drinkName: 'ハウスブレンド', beanOrigin: 'ケニア', visitedAt: '2026-10-01T00:00:00.000Z' }),
      visit({ cafeName: '近所の店', drinkName: 'ハウス ブレンド', beanOrigin: 'グアテマラ', visitedAt: '2026-11-01T00:00:00.000Z' }),
      visit({ cafeName: '近所の店', drinkName: 'ハウスブレンド', visitedAt: '2026-11-20T00:00:00.000Z' }),
    ]
    expect(estimateCafeDrink('近所の店', 'はうすぶれんど', visits, LIST))
      .toEqual({ origins: ['グアテマラ'], source: 'history' })
  })

  it('過去記録の推定は手がかりにしない（推定から推定を作らない）', () => {
    const visits = [visit({ cafeName: '近所の店', drinkName: 'ブレンド', estimate: { origins: ['ケニア'], source: 'chain' } })]
    expect(estimateCafeDrink('近所の店', 'ブレンド', visits, LIST)).toBeNull()
  })

  it('過去記録が無ければ定番一覧（店名は支店名付きでも当てる・表記ゆれも）', () => {
    expect(estimateCafeDrink('ドトールコーヒーショップ 新宿店', 'ブレンド', [], LIST))
      .toEqual({ origins: ['ブラジル', 'コロンビア'], roastLevel: 'medium-dark', source: 'chain' })
  })

  it('自分の過去記録が定番一覧より優先', () => {
    const visits = [visit({ cafeName: 'ドトール', drinkName: 'ブレンドコーヒー', beanOrigin: 'エチオピア' })]
    expect(estimateCafeDrink('ドトール', 'ブレンドコーヒー', visits, LIST)?.source).toBe('history')
  })

  it('どちらにも無い・名前が空なら推定しない', () => {
    expect(estimateCafeDrink('ドトール', 'カフェラテ', [], LIST)).toBeNull()
    expect(estimateCafeDrink('', 'ブレンド', [], LIST)).toBeNull()
    expect(estimateCafeDrink('ドトール', ' ', [], LIST)).toBeNull()
  })

  it('チェーン名を含まない店では一覧を当てない', () => {
    expect(findChainDrink('喫茶ドトリ', 'ブレンド', LIST)).toBeUndefined()
  })
})

describe('estimateCafeTastingCaffeine', () => {
  it('前回の同じドリンクの種別とサイズ → 一覧の種別 → 1杯の代表量', () => {
    const visits = [visit({ cafeName: '近所の店', drinkName: 'ラテ', drinkType: 'latte', size: 'S' })]
    expect(estimateCafeTastingCaffeine('近所の店', 'ラテ', visits, LIST).caffeine).toBe(63)
    expect(estimateCafeTastingCaffeine('ドトール', 'ブレンド', [], LIST).caffeine).toBe(150)
    expect(estimateCafeTastingCaffeine('近所の店', '水出し', [], LIST).caffeine).toBe(96)
  })
})

describe('visitOrigins / formatEstimate', () => {
  it('自分で入れた産地があれば推定は使わない', () => {
    expect(visitOrigins({ beanOrigin: 'ケニア', estimate: { origins: ['ブラジル'], source: 'chain' } })).toEqual(['ケニア'])
    expect(visitOrigins({ estimate: { origins: ['ブラジル', 'コロンビア'], source: 'chain' } })).toEqual(['ブラジル', 'コロンビア'])
    expect(visitOrigins({})).toEqual([])
  })

  it('一行の表記', () => {
    expect(formatEstimate({ origins: ['ブラジル', 'コロンビア'], roastLevel: 'medium-dark', source: 'chain' }))
      .toBe('ブラジル・コロンビアのブレンド・中〜深煎り')
    expect(formatEstimate({ origins: ['ケニア'], source: 'history' })).toBe('ケニア')
  })
})
