import { describe, expect, it } from 'vitest'
import type { Bean, Brew, Recipe } from '../../db'
import { buildCrate, crateIsEmpty, freshBaseBrew, isFreshRecord, PAST_LIMIT } from './crate'

const bean = (id: string, extra: Partial<Bean> = {}): Bean => ({
  id, name: id, origin: 'エチオピア', roastLevel: 'light', createdAt: '2026-01-01T00:00:00.000Z', ...extra,
})

let seq = 0
const brew = (day: number, extra: Partial<Brew> = {}): Brew => {
  const at = new Date(Date.UTC(2026, 10, day)).toISOString()
  return {
    id: `b${++seq}`, beanId: 'old', brewedAt: at, createdAt: at,
    doseG: 15, waterG: 240, grindSize: 5, tempC: 90, flavors: [], cupping: {}, ...extra,
  }
}

const recipe = (id: string, name: string, extra: Partial<Recipe> = {}): Recipe => ({
  id, name, createdAt: '2026-01-01T00:00:00.000Z', ...extra,
})

// 1袋目は飲み切り、2袋目を開けている
const beans = [
  bean('old', { lineageId: 'L', finishedAt: '2026-11-10T00:00:00.000Z', purchasedAt: '2026-10-01' }),
  bean('new', { lineageId: 'L', purchasedAt: '2026-11-10' }),
]

describe('buildCrate', () => {
  it('記録が無ければ空', () => {
    expect(crateIsEmpty(buildCrate([], [], []))).toBe(true)
  })

  it('いつもの＝前回と同じが先頭。感想だけの記録は使わない', () => {
    const c = buildCrate([brew(1), brew(2, { entry: 'tasting', doseG: undefined })], [], beans)
    expect(c.usual[0].title).toBe('前回と同じ')
    expect(c.usual[0].preset.brew.doseG).toBe(15)
    expect(c.usual[0].play).toEqual({ fromBrewId: c.usual[0].preset.brew.id })
  })

  it('豆は今の袋に付け替える（いつもの・ベスト・過去の名盤・レシピのすべて）', () => {
    const c = buildCrate([brew(1, { rating: 5 }), brew(2, { rating: 4 })], [recipe('r', '朝')], beans)
    const all = [...c.usual, c.best!, ...c.past, ...c.recipes]
    expect(all.length).toBeGreaterThan(3)
    for (const r of all) expect(r.preset.beanId).toBe('new')
  })

  it('ベストは★4以上のときだけ。過去の名盤はベストを除いた★4以上の新しい順', () => {
    const a = brew(1, { rating: 5 })
    const b = brew(2, { rating: 4 })
    const low = brew(3, { rating: 3 })
    const c = buildCrate([a, b, low], [], beans)
    expect(c.best?.play).toEqual({ fromBrewId: a.id })
    expect(c.past.map(p => p.play)).toEqual([{ fromBrewId: b.id }])
    expect(buildCrate([low], [], beans).best).toBeUndefined()
  })

  it(`過去の名盤は最大${PAST_LIMIT}件`, () => {
    const many = Array.from({ length: 15 }, (_, i) => brew(i + 1, { rating: 4 }))
    expect(buildCrate(many, [], beans).past).toHaveLength(PAST_LIMIT)
  })

  it('レシピは未使用も入れる。値はレシピの既定、無い項目と豆・器具は前回から', () => {
    const last = brew(1, { equipmentIds: ['dripper'], drinkStyle: ['ブラック'] })
    const c = buildCrate([last], [recipe('r', '濃いめ', { defaultDoseG: 18, defaultWaterG: 250 })], beans)
    const r = c.recipes[0]
    expect(r.play).toEqual({ fromRecipeId: 'r' })
    expect(r.preset.brew).toMatchObject({
      recipeId: 'r', doseG: 18, waterG: 250, grindSize: 5, tempC: 90,
      equipmentIds: ['dripper'], drinkStyle: ['ブラック'], method: 'pour_over',
    })
  })

  it('写真は記録時の写真が先、無ければ豆の写真（レシピは豆の写真）', () => {
    const withPhoto = [bean('old', { photoDataUrl: 'data:bean' })]
    const c = buildCrate(
      [brew(1, { rating: 5, photoDataUrl: 'data:brew' }), brew(2, { rating: 4 })],
      [recipe('r', '朝')], withPhoto,
    )
    expect(c.best?.photoUrl).toBe('data:brew')
    expect(c.usual[0].photoUrl).toBe('data:bean')
    expect(c.recipes[0].photoUrl).toBe('data:bean')
    expect(c.usual[0].beanName).toBe('old')
    expect(c.usual[0].amounts).toBe('15g / 240g')
  })

  it('レシピは最近使った順 → 未使用は名前順', () => {
    const c = buildCrate(
      [brew(1, { recipeId: 'b' }), brew(2, { recipeId: 'c' })],
      [recipe('a', 'あ'), recipe('b', 'い'), recipe('c', 'う'), recipe('z', 'え')],
      beans,
    )
    expect(c.recipes.map(r => r.play)).toEqual([
      { fromRecipeId: 'c' }, { fromRecipeId: 'b' }, { fromRecipeId: 'a' }, { fromRecipeId: 'z' },
    ])
  })
})

describe('新しいレコード', () => {
  it('条件は空、習慣（器具・水・飲み方）だけ前回から。感想だけの記録は前回にしない', () => {
    const c = buildCrate([
      brew(1, { equipmentIds: ['e1'], water: '軟水', drinkStyle: ['black'], recipeId: 'r1' }),
      brew(2, { entry: 'tasting', doseG: undefined, water: '水道水' }),
    ], [], beans)
    const b = c.fresh.preset.brew
    expect(isFreshRecord(c.fresh)).toBe(true)
    expect(c.fresh.play).toEqual({ fresh: true })
    expect([b.beanId, b.recipeId, b.doseG, b.waterG, b.grindSize, b.tempC, b.totalTimeSec, b.rating]).toEqual(Array(8).fill(undefined))
    expect([b.equipmentIds, b.water, b.drinkStyle]).toEqual([['e1'], '軟水', ['black']])
  })
  it('記録が無くても作れ、空の箱の判定には数えない', () => {
    const c = buildCrate([], [], [])
    expect(crateIsEmpty(c)).toBe(true)
    expect(freshBaseBrew(undefined).equipmentIds).toEqual([])
    expect(isFreshRecord(c.usual[0])).toBe(false)
  })
})
