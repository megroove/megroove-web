import type { Bean, Brew, Recipe } from '../../db'
import { currentBagId, getBrewEquipmentIds, isTastingOnly, lastConditionBrew } from '../../db'
import { rankBrews } from '../analysis/stats'
import { buildQuickPresets } from '../brew/quickPresets'
import type { QuickPreset } from '../brew/QuickBrewSheet'

// ホームの「レコード箱」。盤に乗せて「再生」（準備の画面へ）か「すぐ記録」（いつもの一杯のシート）にする。
//
// 箱の中身はすべて**条件を持つ一杯**だけ。感想だけの記録は条件が空なので入れない（§5 lastConditionBrew と同じ理由）。
// 豆は必ず `currentBagId()` で今の袋に付け替える（§5 リピート購入。付け替えないと飲み切った袋に残量が積まれる）。

export type CratePlay = { fromBrewId: string } | { fromRecipeId: string } | { fresh: true }

/** 箱の先頭の「新しいレコード」（2026-12-17 ユーザー要望）。過去の条件を持たない、まっさらな一杯 */
export const FRESH_KEY = 'fresh'

export interface CrateRecord {
  /** 箱の中で一意 */
  key: string
  /** ジャケットとレーベルに出す名前 */
  title: string
  /** 何の一杯か（豆名・粉量/湯量） */
  subtitle: string
  /** 盤のレーベルに印字する豆名と分量（写真が無いとき） */
  beanName: string
  amounts: string
  /** ジャケットとレーベルの写真。ライブラリと同じく**記録時の写真が先**、無ければ豆の写真 */
  photoUrl?: string
  /** 「すぐ記録」に渡すプリセット（豆は今の袋に付け替え済み） */
  preset: QuickPreset
  /** 「再生」の行き先（/brew の state） */
  play: CratePlay
}

export interface Crate {
  /** 新しいレコード＝条件は空、習慣（器具・水・飲み方）だけ前回から。箱が空でも作る（空の箱では出さない） */
  fresh: CrateRecord
  /** 前回と同じ＋よく使うレシピ上位2（いつもの一杯と同じ並び）。先頭が既定で盤に乗る */
  usual: CrateRecord[]
  /** 生涯ベストの一杯（★4以上があるときだけ） */
  best?: CrateRecord
  /** ストックのレシピすべて（最近使った順 → 未使用は名前順） */
  recipes: CrateRecord[]
  /** ★4以上の記録の新しい順（ベストを除く・最大 PAST_LIMIT） */
  past: CrateRecord[]
}

export const PAST_LIMIT = 10

function amounts(b: Pick<Brew, 'doseG' | 'waterG'>): string {
  return b.doseG != null && b.waterG != null ? `${b.doseG}g / ${b.waterG}g` : ''
}

function beanLabel(bean: Bean | undefined, b: Pick<Brew, 'method'>): string {
  return bean?.name ?? (b.method === 'drip_bag' ? '銘柄なし' : 'ホームブリュー')
}

function subtitleOf(bean: Bean | undefined, b: Brew): string {
  return [beanLabel(bean, b), amounts(b)].filter(Boolean).join(' · ')
}

function fromBrew(key: string, title: string, brew: Brew, beans: Bean[]): CrateRecord {
  const beanId = currentBagId(brew.beanId, beans)
  const bean = beanId ? beans.find(b => b.id === beanId) : undefined
  return {
    key, title,
    subtitle: subtitleOf(bean, brew),
    beanName: beanLabel(bean, brew),
    amounts: amounts(brew),
    photoUrl: brew.photoDataUrl ?? bean?.photoDataUrl,
    preset: { id: key, name: title, brew, beanId, bean },
    play: { fromBrewId: brew.id },
  }
}

/**
 * レシピから始める一杯の元。豆・器具・飲み方・水は前回の一杯から、粉量・湯量・挽き目・湯温はレシピの既定値（無ければ前回）。
 * 準備の画面（/brew の fromRecipeId）と同じ組み立てにする
 */
export function recipeBaseBrew(recipe: Recipe, last: Brew | undefined): Brew {
  return {
    id: `recipe:${recipe.id}`,
    createdAt: last?.createdAt ?? recipe.createdAt,
    brewedAt: last?.brewedAt ?? recipe.createdAt,
    method: 'pour_over',
    beanId: last?.beanId,
    recipeId: recipe.id,
    doseG: recipe.defaultDoseG ?? last?.doseG,
    waterG: recipe.defaultWaterG ?? last?.waterG,
    grindSize: recipe.defaultGrindSize ?? last?.grindSize,
    tempC: recipe.defaultTempC ?? last?.tempC,
    equipmentIds: recipe.defaultEquipmentId ? [recipe.defaultEquipmentId] : last ? getBrewEquipmentIds(last) : [],
    drinkStyle: last?.drinkStyle,
    water: last?.water,
    flavors: [],
    cupping: {},
  }
}

/**
 * 新しいレコードの元。豆・レシピ・挽き目・時間・注湯は空（粉量・湯量・湯温は記録画面の初期値）、
 * 習慣の器具・水・飲み方だけ前回から（2026-12-17 ユーザー選択）。/brew の fresh と同じ組み立てにする
 */
export function freshBaseBrew(last: Brew | undefined): Brew {
  const now = new Date().toISOString()
  return {
    id: FRESH_KEY,
    createdAt: now,
    brewedAt: now,
    method: 'pour_over',
    equipmentIds: last ? getBrewEquipmentIds(last) : [],
    drinkStyle: last?.drinkStyle,
    water: last?.water,
    flavors: [],
    cupping: {},
  }
}

export function isFreshRecord(r: Pick<CrateRecord, 'play'> | undefined): boolean {
  return !!r && 'fresh' in r.play
}

export function buildCrate(allBrews: Brew[], recipes: Recipe[], beans: Bean[]): Crate {
  const brews = allBrews.filter(b => !isTastingOnly(b))

  const usual = buildQuickPresets(brews, recipes, beans).map(p => fromBrew(`usual:${p.id}`, p.name, p.brew, beans))

  const top = rankBrews(brews)[0]
  const best = top && (top.rating ?? 0) >= 4 ? fromBrew(`best:${top.id}`, 'ベストの一杯', top, beans) : undefined

  // レシピ: 最近使った順（使った記録の日時）→ 未使用は名前順
  const lastUsed = new Map<string, string>()
  for (const b of brews) if (b.recipeId) {
    const prev = lastUsed.get(b.recipeId)
    if (!prev || b.brewedAt > prev) lastUsed.set(b.recipeId, b.brewedAt)
  }
  const last = lastConditionBrew(brews)
  const recipeRecords = [...recipes]
    .sort((a, b) => {
      const ua = lastUsed.get(a.id) ?? '', ub = lastUsed.get(b.id) ?? ''
      return ub.localeCompare(ua) || a.name.localeCompare(b.name, 'ja')
    })
    .map(r => {
      const base = recipeBaseBrew(r, last)
      const rec = fromBrew(`recipe:${r.id}`, r.name, base, beans)
      return { ...rec, play: { fromRecipeId: r.id } }
    })

  const past = brews
    .filter(b => (b.rating ?? 0) >= 4 && b.id !== top?.id)
    .sort((a, b) => b.brewedAt.localeCompare(a.brewedAt))
    .slice(0, PAST_LIMIT)
    .map(b => {
      const bean = beans.find(x => x.id === currentBagId(b.beanId, beans))
      return fromBrew(`past:${b.id}`, beanLabel(bean, b), b, beans)
    })

  const fresh: CrateRecord = {
    key: FRESH_KEY,
    title: '新しい一杯',
    subtitle: 'まっさらな条件から',
    beanName: '',
    amounts: '',
    preset: { id: FRESH_KEY, name: '新しい一杯', brew: freshBaseBrew(last) },
    play: { fresh: true },
  }

  return { fresh, usual, best, recipes: recipeRecords, past }
}

/** 箱に1枚でもレコードがあるか */
export function crateIsEmpty(c: Crate): boolean {
  return c.usual.length === 0 && !c.best && c.recipes.length === 0 && c.past.length === 0
}
