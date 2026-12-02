import { describe, expect, it } from 'vitest'
import type { Bean, Brew, CafeVisit } from '../../db'
import { pickJacket, recordsByCountry, type MapRecord } from './mapRecords'

const bean = (id: string, extra: Partial<Bean> = {}): Bean => ({ id, name: id, roastLevel: 'medium', createdAt: '2026-01-01T00:00:00.000Z', ...extra })
let seq = 0
const brew = (beanId: string | undefined, day: number, extra: Partial<Brew> = {}): Brew => {
  const at = new Date(Date.UTC(2026, 10, day)).toISOString()
  return { id: `b${++seq}`, beanId, brewedAt: at, createdAt: at, flavors: [], cupping: {}, ...extra }
}
const visit = (extra: Partial<CafeVisit>): CafeVisit => ({
  id: `v${++seq}`, cafeName: 'カフェ', flavors: [], visitedAt: '2026-11-05T00:00:00.000Z', createdAt: '2026-11-05T00:00:00.000Z', ...extra,
})

describe('recordsByCountry', () => {
  it('ブレンドは構成国ぶんに立つ。地域入りの産地も国にまとまる', () => {
    const beans = [
      bean('blend', { origin: 'ブラジル', origins: ['ブラジル', 'エチオピア イルガチェフェ'] }),
      bean('ke', { origin: 'ケニア ニエリ' }),
    ]
    const m = recordsByCountry([brew('blend', 1), brew('ke', 2)], beans, [])
    expect([...m.keys()].sort()).toEqual(['エチオピア', 'ケニア', 'ブラジル'])
    expect(m.get('エチオピア')![0].viaBlend).toBe(true)
    expect(m.get('ケニア')![0].viaBlend).toBe(false)
  })

  it('カフェは自分で入れた産地だけ。推定・産地なし・豆なしは立てない', () => {
    const m = recordsByCountry(
      [brew(undefined, 1, { entry: 'tasting' }), brew('noorigin', 2)],
      [bean('noorigin')],
      [
        visit({ beanOrigin: 'グアテマラ', drinkName: 'ハウスブレンド' }),
        visit({ estimate: { origins: ['ケニア'], source: 'history' } }),
      ],
    )
    expect([...m.keys()]).toEqual(['グアテマラ'])
    expect(m.get('グアテマラ')![0].title).toBe('ハウスブレンド')
  })

  it('写真は記録時 → 豆の順', () => {
    const beans = [bean('e', { origin: 'エチオピア', photoDataUrl: 'data:bean' })]
    const m = recordsByCountry([brew('e', 1, { photoDataUrl: 'data:brew' }), brew('e', 2)], beans, [])
    expect(m.get('エチオピア')!.map(r => r.photoUrl)).toEqual(['data:bean', 'data:brew'])
  })
})

describe('pickJacket', () => {
  const r = (id: string, rating: number | undefined, at: string, photoUrl?: string): MapRecord => ({
    kind: 'brew', id, rating, at, photoUrl, title: id, bg: '#000', text: '#fff', viaBlend: false,
  })
  it('星 → 写真あり → 新しい順', () => {
    expect(pickJacket([r('a', 4, '2026-11-02'), r('b', 5, '2026-01-01')])?.id).toBe('b')
    expect(pickJacket([r('a', 5, '2026-11-02'), r('b', 5, '2026-01-01', 'data:x')])?.id).toBe('b')
    expect(pickJacket([r('a', undefined, '2026-11-02'), r('b', undefined, '2026-11-03')])?.id).toBe('b')
    expect(pickJacket([])).toBeUndefined()
  })
})
