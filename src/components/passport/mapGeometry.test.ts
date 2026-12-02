import { describe, expect, it } from 'vitest'
import { COFFEE_COUNTRIES } from '../../db'
import { COUNTRY_SHAPES } from './worldMapData'
import { FRAME, MAP_VIEWS, clusterPins, fitBox, projector, toMap, type Box } from './mapGeometry'

// 形（"Mx,y x,y …Z" の繰り返し）を輪の配列に戻す
function rings(d: string): number[][][] {
  return d.split('M').filter(Boolean).map(part =>
    part.replace('Z', '').trim().split(' ').map(p => p.split(',').map(Number)))
}

// 偶奇規則の内外判定（輪をまたぐたびに反転＝穴も正しく扱える）
function inside(x: number, y: number, d: string): boolean {
  let hit = false
  for (const r of rings(d)) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j]
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
    }
  }
  return hit
}

const inBox = (p: { x: number; y: number }, b: Box) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h

describe('ピンの位置', () => {
  it('43か国すべてに形があり、ピンはその国の形の内側に立つ（ハワイはアメリカの形＝ハワイ諸島）', () => {
    const misses: string[] = []
    for (const c of COFFEE_COUNTRIES) {
      const shape = COUNTRY_SHAPES.find(s => s.id === (c.code ?? 'US'))
      expect(shape, c.name).toBeDefined()
      const p = toMap(...c.pin)
      if (!inside(p.x, p.y, shape!.d)) misses.push(c.name)
    }
    expect(misses).toEqual([])
  })

  it('ピンはすべて地図の枠の中。ハワイ以外は地域ボタンのどれかで寄れる', () => {
    const regions = MAP_VIEWS.filter(v => v.key !== 'all')
    for (const c of COFFEE_COUNTRIES) {
      const p = toMap(...c.pin)
      expect(inBox(p, FRAME), c.name).toBe(true)
      expect(inBox(p, MAP_VIEWS[0].box), `${c.name}（全体）`).toBe(true)
      if (c.name !== 'ハワイ') expect(regions.some(v => inBox(p, v.box)), c.name).toBe(true)
    }
  })
})

describe('projector', () => {
  it('枠に収めたとき、枠の四隅が画面の端に来る（横長は上下に余白）', () => {
    const { toScreen } = projector({ x: 0, y: 0, w: 40, h: 10 }, 400, 200)
    expect(toScreen(0, 0)).toEqual({ x: 0, y: 50 })
    expect(toScreen(40, 10)).toEqual({ x: 400, y: 150 })
  })
})

describe('clusterPins', () => {
  it('ジャケットが重なるピンは先頭（見せたい順）の位置にまとまる', () => {
    const c = clusterPins([
      { key: 'a', x: 0, y: 0 }, { key: 'b', x: 10, y: 0 }, { key: 'c', x: 100, y: 0 },
    ], 30, 50)
    expect(c).toEqual([{ keys: ['a', 'b'], x: 0, y: 0 }, { keys: ['c'], x: 100, y: 0 }])
  })

  it('縦に並ぶピンは、ジャケットの高さぶん離れていなければまとまる（横は幅で判定）', () => {
    const c = clusterPins([{ key: 'a', x: 0, y: 100 }, { key: 'b', x: 20, y: 60 }, { key: 'c', x: 35, y: 100 }], 30, 50)
    expect(c.map(x => x.keys)).toEqual([['a', 'b'], ['c']])
  })
})

describe('fitBox', () => {
  it('点をすべて含み、縦横比をそろえ、寄りすぎない', () => {
    const pts = [{ x: 29.9, y: 2 }, { x: 29.9, y: 3.4 }]
    const b = fitBox(pts, 1.6, 14)
    for (const p of pts) expect(inBox(p, b)).toBe(true)
    expect(b.w).toBeGreaterThanOrEqual(14)
    expect(b.w / b.h).toBeCloseTo(1.6)
  })
})
