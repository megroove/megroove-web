import { describe, expect, it } from 'vitest'
import {
  COLLECT_DECKS, arrivedPart, buildProgress, chooseStarter, earnedParts, migrateStarter,
  ownedDecks, remainingDecks, settleBuild, toDeckBuild,
} from './deckBuild'

describe('toDeckBuild', () => {
  it('壊れた値・クラシック・知らない台は捨てる。重複は1つに。手に入れた台は組み立て中にしない', () => {
    expect(toDeckBuild(null)).toEqual({ starter: undefined, target: undefined, done: [] })
    expect(toDeckBuild({ target: 'classic', done: ['oak', 'oak', 'xxx', 3] })).toEqual({ starter: undefined, target: undefined, done: ['oak'] })
    expect(toDeckBuild({ target: 'oak', done: ['oak'] }).target).toBeUndefined()
    expect(toDeckBuild({ starter: 'marble', target: 'marble', done: ['marble', 'cork'] })).toEqual({ starter: 'marble', target: undefined, done: ['cork'] })
  })
})

describe('earnedParts（稀少度で部品が変わる）', () => {
  it('ブロンズ・シルバー1つ／ゴールド2つ／プラチナ3つ。ブレンドだけの国は数えない', () => {
    expect(earnedParts([
      { single: true, rarity: 'bronze' },
      { single: true, rarity: 'silver' },
      { single: true, rarity: 'gold' },
      { single: true, rarity: 'platinum' },
      { single: false, rarity: 'platinum' },
    ])).toBe(7)
  })
})

describe('buildProgress / settleBuild', () => {
  it('部品は完成に使った分を引いて数え、組み立て中の台には最大3つ', () => {
    expect(buildProgress({ target: 'oak', done: [] }, 2)).toEqual({ spare: 2, parts: 2 })
    expect(buildProgress({ target: 'oak', done: ['marble'] }, 4)).toEqual({ spare: 1, parts: 1 })
    expect(buildProgress({ done: [] }, 5)).toEqual({ spare: 5, parts: 0 })
  })
  it('最初の1台は部品を使わない', () => {
    expect(buildProgress({ starter: 'cork', target: 'oak', done: [] }, 2)).toEqual({ spare: 2, parts: 2 })
  })
  it('3つそろうと完成し、組み立て中は空になる（さかのぼって数えた部品でもすぐ完成する）', () => {
    expect(settleBuild({ target: 'oak', done: [] }, 3)).toEqual({ build: { target: undefined, done: ['oak'] }, completed: 'oak' })
    expect(settleBuild({ starter: 'cork', target: 'oak', done: [] }, 3).build.starter).toBe('cork')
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
  it('ゴールド・プラチナで一度に複数届くと、まとめて言う', () => {
    expect(arrivedPart({ target: 'oak', done: [] }, 0, 2)).toBe('台座・プラッター')
    expect(arrivedPart({ target: 'oak', done: [] }, 1, 4)).toBe('プラッター・トーンアーム')
    expect(arrivedPart({ done: [] }, 1, 4)).toBe('部品3つ')
  })
})

describe('最初の1台', () => {
  it('まだ選んでいないときだけ・集める台だけ選べる。組み立て中の台を選んだら組み立て中から外す', () => {
    expect(chooseStarter({ done: [] }, 'oak').starter).toBe('oak')
    expect(chooseStarter({ starter: 'cork', done: [] }, 'oak').starter).toBe('cork')
    expect(chooseStarter({ done: [] }, 'classic').starter).toBeUndefined()
    expect(chooseStarter({ target: 'oak', done: [] }, 'oak')).toEqual({ starter: 'oak', target: undefined, done: [] })
  })
  it('以前の無料の台を選んでいた人は、それが最初の1台になる（取り上げない）', () => {
    expect(migrateStarter({ done: [] }, 'walnut').starter).toBe('walnut')
    expect(migrateStarter({ done: [] }, 'steel').starter).toBe('steel')
    expect(migrateStarter({ done: [] }, 'classic').starter).toBeUndefined()
    expect(migrateStarter({ starter: 'cork', done: [] }, 'walnut').starter).toBe('cork')
  })
  it('手に入れた台と残りの台で、集める14台がちょうど分かれる', () => {
    const b = { starter: 'cork' as const, done: ['oak' as const] }
    expect(ownedDecks(b)).toEqual(['cork', 'oak'])
    expect(remainingDecks(b).length + ownedDecks(b).length).toBe(COLLECT_DECKS.length)
    expect(COLLECT_DECKS.length).toBe(14)
  })
})
