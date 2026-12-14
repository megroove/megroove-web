import { describe, expect, it } from 'vitest'
import { COFFEE_COUNTRIES } from '../../db'
import { JACKET_SHAPES } from './jacketShapes'

describe('JACKET_SHAPES', () => {
  it('43か国すべてに形と正方形の枠がある（国を足したら scripts/build-country-shapes.mjs を回す）', () => {
    for (const c of COFFEE_COUNTRIES) {
      const s = JACKET_SHAPES[c.name]
      expect(s, c.name).toBeTruthy()
      expect(s.d.startsWith('M'), c.name).toBe(true)
      const [, , w, h] = s.box.split(' ').map(Number)
      expect(w, c.name).toBeGreaterThan(0)
      expect(w).toBe(h)
    }
  })
  it('ハワイはアメリカ本土を含まない（ピンの近くの輪郭だけ）', () => {
    const [x, , w] = JACKET_SHAPES['ハワイ'].box.split(' ').map(Number)
    expect(x).toBeLessThan(-150)
    expect(w).toBeLessThan(15)
  })
})
