import { describe, expect, it } from 'vitest'
import { mixHex } from './vinylShade'

describe('mixHex', () => {
  it('両端はそれぞれの色', () => {
    expect(mixHex('#102030', '#ffffff', 0)).toBe('#102030')
    expect(mixHex('#102030', '#ffffff', 1)).toBe('#ffffff')
  })
  it('中間を混ぜる', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
  it('範囲外の t は丸める・不正な色はそのまま返す', () => {
    expect(mixHex('#000000', '#ffffff', 2)).toBe('#ffffff')
    expect(mixHex('#000000', '#ffffff', -1)).toBe('#000000')
    expect(mixHex('red', '#ffffff', 0.5)).toBe('red')
  })
})
