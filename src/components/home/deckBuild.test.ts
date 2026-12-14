import { describe, expect, it } from 'vitest'
import { arrivedPart, buildProgress, earnedParts, settleBuild, toDeckBuild } from './deckBuild'

describe('toDeckBuild', () => {
  it('壊れた値・無料の台・知らない台は捨てる。重複は1つに。完成済みは組み立て中にしない', () => {
    expect(toDeckBuild(null)).toEqual({ target: undefined, done: [] })
    expect(toDeckBuild({ target: 'classic', done: ['oak', 'oak', 'walnut', 'xxx', 3] })).toEqual({ target: undefined, done: ['oak'] })
    expect(toDeckBuild({ target: 'oak', done: ['oak'] })).toEqual({ target: undefined, done: ['oak'] })
    expect(toDeckBuild({ target: 'marble', done: [] })).toEqual({ target: 'marble', done: [] })
  })
})

describe('earnedParts', () => {
  it('シングルで味わった国だけ数える（ブレンドだけの国は数えない）', () => {
    expect(earnedParts([{ single: true }, { single: false }, { single: true }])).toBe(2)
  })
})

describe('buildProgress / settleBuild', () => {
  it('部品は完成に使った分を引いて数え、組み立て中の台には最大3つ', () => {
    expect(buildProgress({ target: 'oak', done: [] }, 2)).toEqual({ spare: 2, parts: 2 })
    expect(buildProgress({ target: 'oak', done: ['marble'] }, 4)).toEqual({ spare: 1, parts: 1 })
    expect(buildProgress({ done: [] }, 5)).toEqual({ spare: 5, parts: 0 })
  })
  it('3つそろうと完成し、組み立て中は空になる（さかのぼって数えた部品でもすぐ完成する）', () => {
    expect(settleBuild({ target: 'oak', done: [] }, 3)).toEqual({ build: { target: undefined, done: ['oak'] }, completed: 'oak' })
    expect(settleBuild({ target: 'oak', done: [] }, 2).completed).toBeNull()
    expect(settleBuild({ done: [] }, 9).completed).toBeNull()
  })
  it('記録を消して国の数が減っても、完成した台は取り上げない', () => {
    expect(buildProgress({ target: 'cork', done: ['oak'] }, 1)).toEqual({ spare: 0, parts: 0 })
    expect(settleBuild({ target: 'cork', done: ['oak'] }, 1).build.done).toEqual(['oak'])
  })
})

describe('arrivedPart', () => {
  it('組み立て中の台があれば届いた部品の名前、無ければ「部品」、増えていなければ null', () => {
    expect(arrivedPart({ target: 'oak', done: [] }, 0, 1)).toBe('台座')
    expect(arrivedPart({ target: 'oak', done: [] }, 1, 2)).toBe('プラッター')
    expect(arrivedPart({ target: 'oak', done: [] }, 2, 3)).toBe('トーンアーム')
    expect(arrivedPart({ done: [] }, 2, 3)).toBe('部品')
    expect(arrivedPart({ target: 'oak', done: [] }, 3, 3)).toBeNull()
  })
})
