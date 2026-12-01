import type { CafeDrinkSize, CafeDrinkType, CafeEstimate, CafeVisit } from '../../db'
import { ROAST_LEVEL_LABELS, estimateCafeCaffeine, estimateTastingCaffeine } from '../../db'
import { CHAIN_DRINKS, type ChainDrink } from './chainDrinks'

// お店の一杯（店名＋ドリンク名）から豆を推定する。外部には何も送らない。
//
// 順番:
//  1. 同じ店×同じドリンクの**自分の過去記録で、自分で入れた産地**（新しいもの優先）
//  2. 同梱の定番一覧（公式サイトで確認したものだけ）
//  3. どちらも無ければ推定しない
// 推定から推定は作らない（過去記録の estimate は手がかりにしない）＝誤りを増幅させない。

/** 店名・ドリンク名の照合用。全角半角・大小・空白と記号・ひらがな/カタカナの差を無視する */
export function normalizeDrinkName(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[\s・･\-‐ー－_.,、。'’"“”()（）]/g, '')
}

const sameName = (a: string | undefined, b: string | undefined) =>
  Boolean(a && b) && normalizeDrinkName(a!) === normalizeDrinkName(b!)

/** 店名がチェーン名を含むか（「スターバックス 渋谷店」→ スターバックス） */
function isChain(cafeName: string, chain: string): boolean {
  const c = normalizeDrinkName(chain)
  return c.length > 0 && normalizeDrinkName(cafeName).includes(c)
}

export function findChainDrink(
  cafeName: string, drinkName: string, list: ChainDrink[] = CHAIN_DRINKS,
): ChainDrink | undefined {
  return list.find(d =>
    isChain(cafeName, d.cafe) && [d.drink, ...(d.aliases ?? [])].some(n => sameName(n, drinkName)))
}

/** 同じ店×ドリンクの過去記録（新しい順） */
function pastMatches(cafeName: string, drinkName: string, visits: CafeVisit[]): CafeVisit[] {
  return visits
    .filter(v => sameName(v.cafeName, cafeName) && sameName(v.drinkName, drinkName))
    .sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
}

export function estimateCafeDrink(
  cafeName: string, drinkName: string, visits: CafeVisit[], list: ChainDrink[] = CHAIN_DRINKS,
): CafeEstimate | null {
  if (!cafeName.trim() || !drinkName.trim()) return null
  const own = pastMatches(cafeName, drinkName, visits).find(v => v.beanOrigin?.trim())
  if (own) return { origins: [own.beanOrigin!.trim()], source: 'history' }
  const chain = findChainDrink(cafeName, drinkName, list)
  if (chain && chain.origins.length > 0) {
    return { origins: chain.origins, roastLevel: chain.roastLevel, source: 'chain' }
  }
  return null
}

/**
 * お店の一杯のカフェイン（参考値）。前回の同じドリンクの種別とサイズ → 定番一覧の種別 → 1杯の代表量 の順
 */
export function estimateCafeTastingCaffeine(
  cafeName: string, drinkName: string, visits: CafeVisit[], list: ChainDrink[] = CHAIN_DRINKS,
): { caffeine: number; drinkType?: CafeDrinkType; size?: CafeDrinkSize } {
  const prev = pastMatches(cafeName, drinkName, visits).find(v => v.drinkType)
  if (prev) {
    const mg = estimateCafeCaffeine(prev.drinkType, prev.size, prev.decaf)
    if (mg !== undefined) return { caffeine: mg, drinkType: prev.drinkType, size: prev.size }
  }
  const chain = findChainDrink(cafeName, drinkName, list)
  if (chain?.drinkType) {
    const mg = estimateCafeCaffeine(chain.drinkType, undefined)
    if (mg !== undefined) return { caffeine: mg, drinkType: chain.drinkType }
  }
  return { caffeine: estimateTastingCaffeine() }
}

/** 推定の産地（自分で入れた産地があればそちらだけ）。集計で使う */
export function visitOrigins(v: Pick<CafeVisit, 'beanOrigin' | 'estimate'>): string[] {
  if (v.beanOrigin?.trim()) return [v.beanOrigin.trim()]
  return Array.isArray(v.estimate?.origins) ? v.estimate!.origins.filter(o => typeof o === 'string') : []
}

/** 「エチオピア・ブラジルのブレンド・中深煎り」のような一行 */
export function formatEstimate(e: CafeEstimate): string {
  const origins = e.origins.length > 1 ? `${e.origins.join('・')}のブレンド` : e.origins[0] ?? ''
  const roast = e.roastLevel ? ROAST_LEVEL_LABELS[e.roastLevel] : ''
  return [origins, roast].filter(Boolean).join('・')
}

export const ESTIMATE_SOURCE_LABELS: Record<CafeEstimate['source'], string> = {
  history: '前に同じ一杯で入れた産地から',
  chain: 'お店の公式情報（定番一覧）から',
}
