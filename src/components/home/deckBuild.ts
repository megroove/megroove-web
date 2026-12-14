import { loadSettings, saveSettings } from '../../db'
import { DECK_THEMES, type DeckThemeId } from './deckTheme'

// パスポートのご褒美「レコード台を組み立てる」（2026-12-14 ユーザー選択）。
// - シングルで味わった国1つ＝部品1つ（ブレンドで出会っただけの国は数えない。これまでの国もさかのぼって数える）
// - 台ごとに 台座 → プラッター → トーンアーム の3つで完成し、その有料の台が使えるようになる
// - 部品の数は**保存しない**（記録から数える＝残量と同じ流儀）。覚えておくのは「組み立て中の台」と「完成した台」だけ
// - 完成した台は取り上げない（記録を消して国の数が減っても使えるまま）
// - 組み立てる台はあとから変えられる。部品は台に紐づかない（余っている部品の数＝届いた数−完成に使った数）ので、変えても進み具合は保たれる

export const DECK_PARTS = ['台座', 'プラッター', 'トーンアーム'] as const
export const PARTS_PER_DECK = DECK_PARTS.length

export interface DeckBuild {
  target?: DeckThemeId
  done: DeckThemeId[]
}

const PRO_IDS = new Set<string>(DECK_THEMES.filter(t => t.tier === 'pro').map(t => t.id))

/** 保存された値を寄せる。有料の台だけ・重複なし・完成済みは組み立て中にしない */
export function toDeckBuild(v: unknown): DeckBuild {
  const o = (v && typeof v === 'object' ? v : {}) as { target?: unknown; done?: unknown }
  const done = Array.isArray(o.done)
    ? [...new Set(o.done.filter((x): x is DeckThemeId => typeof x === 'string' && PRO_IDS.has(x)))]
    : []
  const target = typeof o.target === 'string' && PRO_IDS.has(o.target) && !done.includes(o.target as DeckThemeId)
    ? o.target as DeckThemeId
    : undefined
  return { target, done }
}

/** 届いた部品の数＝シングルで味わった国の数 */
export function earnedParts(stamps: readonly { single: boolean }[]): number {
  return stamps.filter(s => s.single).length
}

/** 余っている部品（完成に使った分を引く）と、組み立て中の台に付いている部品の数（0〜3） */
export function buildProgress(build: DeckBuild, earned: number): { spare: number; parts: number } {
  const spare = Math.max(0, earned - build.done.length * PARTS_PER_DECK)
  return { spare, parts: build.target ? Math.min(PARTS_PER_DECK, spare) : 0 }
}

/** 部品がそろっていれば完成させる。completed＝いま完成した台（無ければ null） */
export function settleBuild(build: DeckBuild, earned: number): { build: DeckBuild; completed: DeckThemeId | null } {
  const { spare } = buildProgress(build, earned)
  if (!build.target || spare < PARTS_PER_DECK) return { build, completed: null }
  return { build: { target: undefined, done: [...build.done, build.target] }, completed: build.target }
}

/**
 * 記録を1つ足して部品が増えたとき、何が届いたか（保存演出の一言に使う）。
 * 組み立て中の台があれば部品の名前、無ければ「部品」。増えていなければ null
 */
export function arrivedPart(build: DeckBuild, before: number, after: number): string | null {
  if (after <= before) return null
  if (!build.target) return '部品'
  const p = buildProgress(build, after).parts
  return p > buildProgress(build, before).parts ? DECK_PARTS[p - 1] : '部品'
}

/** 設定から読む（読むときは必ずここを通す） */
export function loadDeckBuild(): DeckBuild {
  return toDeckBuild(loadSettings().deckBuild)
}

export function saveDeckBuild(build: DeckBuild): void {
  saveSettings({ ...loadSettings(), deckBuild: { target: build.target, done: build.done } })
}

/** 完成した（＝使える）有料の台 */
export function unlockedDecks(): DeckThemeId[] {
  return loadDeckBuild().done
}
