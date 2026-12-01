import { describe, expect, it } from 'vitest'
import type { Bean, Brew, CafeVisit } from '../../db'
import { calcBeanPreference, toProcessPreset } from './beanPreference'

const bean = (id: string, origin: string, roastLevel: Bean['roastLevel'] = 'light', extra: Partial<Bean> = {}): Bean => ({
  id, name: id, origin, roastLevel, createdAt: '2026-01-01T00:00:00.000Z', ...extra,
})

let seq = 0
const brew = (beanId: string | undefined, rating: number | undefined, extra: Partial<Brew> = {}): Brew => ({
  id: `x${++seq}`, beanId, rating,
  brewedAt: '2026-11-01T00:00:00.000Z', createdAt: '2026-11-01T00:00:00.000Z',
  flavors: [], cupping: {}, ...extra,
})

const visit = (beanOrigin: string | undefined, rating: number, flavors: string[] = []): CafeVisit => ({
  id: `v${++seq}`, cafeName: 'カフェ', beanOrigin, rating, flavors,
  visitedAt: '2026-11-01T00:00:00.000Z', createdAt: '2026-11-01T00:00:00.000Z',
})

const region = (p: ReturnType<typeof calcBeanPreference>, key: string) => p.regions.find(r => r.key === key)!
const roast = (p: ReturnType<typeof calcBeanPreference>, key: string) => p.roasts.find(r => r.key === key)!

describe('calcBeanPreference', () => {
  const eth = bean('eth', 'エチオピア イルガチェフェ', 'light', { process: 'ウォッシュト' })
  const bra = bean('bra', 'ブラジル', 'medium-dark', { process: 'ナチュラル（パルプド）' })

  it('地域・焙煎度・精製・国ごとに平均の星を出す。2杯未満は平均を出さない', () => {
    const p = calcBeanPreference(
      [brew('eth', 5), brew('eth', 4), brew('bra', 3)],
      [], [eth, bra],
    )
    expect(p.total).toBe(3)
    expect(region(p, 'アフリカ')).toEqual({ key: 'アフリカ', count: 2, avgRating: 4.5 })
    expect(region(p, '中南米')).toEqual({ key: '中南米', count: 1, avgRating: null })
    expect(region(p, 'アジア')).toEqual({ key: 'アジア', count: 0, avgRating: null })
    expect(roast(p, 'light').avgRating).toBe(4.5)
    expect(roast(p, 'medium-dark').count).toBe(1)
    expect(p.processes.map(b => b.key)).toEqual(['ウォッシュト', 'ナチュラル'])
    // 「エチオピア イルガチェフェ」も国にまとめる
    expect(p.topCountries).toEqual([{ key: 'エチオピア', count: 2, avgRating: 4.5 }])
  })

  it('未評価と「不明」は数えない', () => {
    const p = calcBeanPreference(
      [brew('eth', undefined), brew(undefined, 5, { entry: 'tasting' }), brew('eth', 4)],
      [], [eth],
    )
    expect(p.total).toBe(1)
  })

  it('感想だけの記録（豆あり・カッピングなし）も数える', () => {
    const p = calcBeanPreference([brew('eth', 5, { entry: 'tasting' }), brew('eth', 3, { entry: 'tasting' })], [], [eth])
    expect(region(p, 'アフリカ').avgRating).toBe(4)
  })

  it('カフェ記録は地域と国だけに数える', () => {
    const p = calcBeanPreference([], [visit('ケニア', 4), visit('ケニア', 5), visit(undefined, 3)], [])
    expect(p.total).toBe(3)
    expect(region(p, 'アフリカ').avgRating).toBe(4.5)
    expect(p.roasts.every(r => r.count === 0)).toBe(true)
    expect(p.topCountries[0].key).toBe('ケニア')
  })

  it('カフェ記録は産地が無ければ推定を使い、推定の焙煎度も数える。自分で入れた産地が優先', () => {
    const est = { origins: ['ブラジル', 'コロンビア'], roastLevel: 'dark' as const, source: 'chain' as const }
    const v1 = { ...visit(undefined, 4), estimate: est }
    const v2 = { ...visit(undefined, 2), estimate: est }
    const v3 = { ...visit('ケニア', 5), estimate: est }
    const p = calcBeanPreference([], [v1, v2, v3], [])
    expect(region(p, '中南米')).toEqual({ key: '中南米', count: 2, avgRating: 3 })
    expect(roast(p, 'dark').count).toBe(2)
    expect(region(p, 'アフリカ').count).toBe(1)
  })

  it('ブレンドは構成するすべての国に数え、同じ地域は1杯につき1回', () => {
    const blend = bean('blend', 'エチオピア', 'medium', { origins: ['エチオピア', 'ケニア', 'ブラジル'] })
    const p = calcBeanPreference([brew('blend', 4), brew('blend', 2)], [], [blend])
    expect(region(p, 'アフリカ').count).toBe(2)
    expect(region(p, '中南米').count).toBe(2)
    expect(p.countryCount).toBe(3)
  })

  it('ドリップバッグの銘柄は焙煎度・精製に数えない', () => {
    const p = calcBeanPreference([brew('eth', 4, { method: 'drip_bag' })], [], [eth])
    expect(roast(p, 'light').count).toBe(0)
    expect(p.processes).toEqual([])
    expect(region(p, 'アフリカ').count).toBe(1)
  })

  it('国は平均の星 → 杯数の順で上位3つ', () => {
    const beans = ['エチオピア', 'ケニア', 'ブラジル', 'コロンビア'].map(o => bean(o, o))
    const p = calcBeanPreference([
      brew('エチオピア', 4), brew('エチオピア', 4),
      brew('ケニア', 5), brew('ケニア', 5),
      brew('ブラジル', 4), brew('ブラジル', 4), brew('ブラジル', 4),
      brew('コロンビア', 3), brew('コロンビア', 3),
    ], [], beans)
    expect(p.topCountries.map(c => c.key)).toEqual(['ケニア', 'ブラジル', 'エチオピア'])
    expect(p.countryCount).toBe(4)
  })

  it('好きな一杯（★4以上）に2回以上出た味を、多い順に', () => {
    const p = calcBeanPreference([
      brew('eth', 5, { flavors: ['フルーティ', 'シトラス'] }),
      brew('eth', 4, { flavors: ['フルーティ'] }),
      brew('eth', 2, { flavors: ['シトラス', 'スモーキー'] }),
    ], [visit('ケニア', 4, ['シトラス'])], [eth])
    expect(p.likedFlavors).toEqual([{ flavor: 'シトラス', count: 2 }, { flavor: 'フルーティ', count: 2 }])
  })

  it('平均を出せる地域が3つそろうまではレーダーにしない', () => {
    const beans = [bean('a', 'エチオピア'), bean('b', 'ブラジル'), bean('c', 'インドネシア')]
    const two = calcBeanPreference([brew('a', 4), brew('a', 4), brew('b', 3), brew('b', 3), brew('c', 5)], [], beans)
    expect(two.regionRadar).toBe(false)
    const three = calcBeanPreference([brew('a', 4), brew('a', 4), brew('b', 3), brew('b', 3), brew('c', 5), brew('c', 5)], [], beans)
    expect(three.regionRadar).toBe(true)
  })
})

describe('toProcessPreset', () => {
  it('プリセットの表記を含むものだけ拾い、アナエロビックを優先する', () => {
    expect(toProcessPreset('ウォッシュト')).toBe('ウォッシュト')
    expect(toProcessPreset('アナエロビック ナチュラル')).toBe('アナエロビック')
    expect(toProcessPreset('セミウォッシュト')).toBe('ウォッシュト')
    expect(toProcessPreset('スマトラ式')).toBeNull()
    expect(toProcessPreset(undefined)).toBeNull()
  })
})
