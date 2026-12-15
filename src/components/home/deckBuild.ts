import { loadSettings, saveSettings } from '../../db'
import type { Rarity } from '../../db'
import { DECK_THEMES, type DeckThemeId } from './deckTheme'

// パスポートのご褒美「レコード台を組み立てる」（2026-12-14 ユーザー選択・2026-12-15 全部集める形に）。
// - クラシックは誰でも使える。残り14台のうち**1台だけ最初に好きなものを選べる**（starter・選び直せない）
// - それ以外は、シングルで味わった国で届く部品で組み立てる。部品の数は**稀少度で変わる**
//   （ブロンズ・シルバー1つ／ゴールド2つ／プラチナ3つ。珍しい国ほど早く進む＝稀少度の「当たり」の考え方）
// - ブレンドで出会っただけの国は数えない。これまでの国もさかのぼって数える
// - 台ごとに 台座 → プラッター → トーンアーム の3つで完成し、使えるようになる
// - 部品の数は**保存しない**（記録から数える＝残量と同じ流儀）。覚えるのは「最初の1台」「組み立て中の台」「完成した台」だけ
// - 完成した台は取り上げない（記録を消して国の数が減っても使えるまま）
// - 組み立てる台はあとから変えられる。部品は台に紐づかない（余り＝届いた数−完成に使った数）ので、変えても進み具合は保たれる

export const DECK_PARTS = ['台座', 'プラッター', 'トーンアーム'] as const
export const PARTS_PER_DECK = DECK_PARTS.length

/** 国1つで届く部品の数（シングルで味わったとき） */
export const PARTS_BY_RARITY: Record<Rarity, number> = { bronze: 1, silver: 1, gold: 2, platinum: 3 }

export interface DeckBuild {
  /** 最初に選んだ好きな1台（選び直せない） */
  starter?: DeckThemeId
  target?: DeckThemeId
  done: DeckThemeId[]
}

/** 集める台（クラシック以外） */
export const COLLECT_DECKS = DECK_THEMES.filter(t => t.tier === 'collect')
const COLLECT_IDS = new Set<string>(COLLECT_DECKS.map(t => t.id))
const isCollectId = (x: unknown): x is DeckThemeId => typeof x === 'string' && COLLECT_IDS.has(x)

/** 以前（2026-12-14 まで）は無料で選べた台。そのころに選んでいた人は、それを「最初の1台」として取り上げない */
const FORMERLY_FREE: readonly string[] = ['walnut', 'steel']

/** 保存された値を寄せる。集める台だけ・重複なし・手に入れた台は組み立て中にしない */
export function toDeckBuild(v: unknown): DeckBuild {
  const o = (v && typeof v === 'object' ? v : {}) as { starter?: unknown; target?: unknown; done?: unknown }
  const starter = isCollectId(o.starter) ? o.starter : undefined
  const done = Array.isArray(o.done)
    ? [...new Set(o.done.filter(isCollectId))].filter(x => x !== starter)
    : []
  const target = isCollectId(o.target) && !done.includes(o.target) && o.target !== starter ? o.target : undefined
  return { starter, target, done }
}

/** 手に入れた台（最初の1台＋完成した台） */
export function ownedDecks(build: DeckBuild): DeckThemeId[] {
  return build.starter ? [build.starter, ...build.done] : [...build.done]
}

/** まだ手に入れていない台（組み立てる候補・最初の1台の候補） */
export function remainingDecks(build: DeckBuild): DeckThemeId[] {
  const owned = ownedDecks(build)
  return COLLECT_DECKS.map(t => t.id).filter(id => !owned.includes(id))
}

/** 届いた部品の数＝シングルで味わった国の、稀少度ごとの部品の合計 */
export function earnedParts(stamps: readonly { single: boolean; rarity: Rarity }[]): number {
  return stamps.reduce((n, s) => n + (s.single ? PARTS_BY_RARITY[s.rarity] : 0), 0)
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
  return { build: { ...build, target: undefined, done: [...build.done, build.target] }, completed: build.target }
}

/**
 * 記録を1つ足して部品が増えたとき、何が届いたか（保存演出の一言に使う）。
 * 組み立て中の台があれば部品の名前（ゴールド・プラチナで一度に複数届けば「台座・プラッター」）、無ければ「部品2つ」のように数で。
 * 増えていなければ null
 */
export function arrivedPart(build: DeckBuild, before: number, after: number): string | null {
  if (after <= before) return null
  const n = after - before
  const fallback = n === 1 ? '部品' : `部品${n}つ`
  if (!build.target) return fallback
  const from = buildProgress(build, before).parts
  const to = buildProgress(build, after).parts
  return to > from ? DECK_PARTS.slice(from, to).join('・') : fallback
}

/** 最初の1台を決める。まだ選んでいないときだけ・集める台で・まだ手に入れていないもの。組み立て中だったら外す（部品は余りに戻る） */
export function chooseStarter(build: DeckBuild, id: DeckThemeId): DeckBuild {
  if (build.starter || !isCollectId(id) || build.done.includes(id)) return build
  return { ...build, starter: id, target: build.target === id ? undefined : build.target }
}

/**
 * 以前の無料の台（ウォルナット・スチール）を選んでいた人は、それを最初の1台にする（取り上げない）。
 * 最初の1台がまだ無いときだけ
 */
export function migrateStarter(build: DeckBuild, currentTheme: unknown): DeckBuild {
  if (build.starter || typeof currentTheme !== 'string' || !FORMERLY_FREE.includes(currentTheme)) return build
  return chooseStarter(build, currentTheme as DeckThemeId)
}

/** 設定から読む（読むときは必ずここを通す）。以前の無料の台を選んでいた人は、ここで最初の1台に移す */
export function loadDeckBuild(): DeckBuild {
  const settings = loadSettings()
  const raw = toDeckBuild(settings.deckBuild)
  const build = migrateStarter(raw, settings.deckTheme)
  if (build !== raw) saveDeckBuild(build)
  return build
}

export function saveDeckBuild(build: DeckBuild): void {
  saveSettings({ ...loadSettings(), deckBuild: { starter: build.starter, target: build.target, done: build.done } })
}

/** 手に入れた（＝使える）台。クラシックは含めない（誰でも使える） */
export function unlockedDecks(): DeckThemeId[] {
  return ownedDecks(loadDeckBuild())
}
