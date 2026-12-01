import type { Bean, Brew, CafeVisit } from '../../db'
import {
  CAFE_DRINK_TYPE_LABELS, brewDisplayName, calcResidualCaffeine, calcStreakDays, countsForTaste, isSameLocalDay,
} from '../../db'

// ホームから分析へ移した「今日」と「今月」の数字（2026-12 ホームの整理）。
// 計算はホームにあったものをそのまま移し、UI を持たない純粋関数にしてテストで固定する。

export interface BestDrink { name: string; rating: number; count: number }

/**
 * 今月のベストドリンク: 最高の星のうち、同率なら回数が多いメニュー（豆名 or ドリンク名）。
 * 「不明」（何を飲んだか分からない感想）は入れない。
 */
export function calcBestDrink(
  brews: Brew[], beanMap: Map<string, Bean>, visits: CafeVisit[], now: Date = new Date(),
): BestDrink | null {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const entries: { name: string; rating: number }[] = []

  for (const b of brews) {
    if (!b.rating || !countsForTaste(b) || new Date(b.brewedAt) < monthStart) continue
    entries.push({ name: brewDisplayName(b, b.beanId ? beanMap.get(b.beanId) : undefined), rating: b.rating })
  }
  for (const v of visits) {
    if (!v.rating || new Date(v.visitedAt) < monthStart) continue
    entries.push({ name: v.drinkName ?? (v.drinkType ? CAFE_DRINK_TYPE_LABELS[v.drinkType] : v.cafeName), rating: v.rating })
  }
  if (entries.length === 0) return null

  const maxRating = Math.max(...entries.map(e => e.rating))
  const counts = new Map<string, number>()
  for (const e of entries.filter(e => e.rating === maxRating)) counts.set(e.name, (counts.get(e.name) ?? 0) + 1)

  let bestName = ''
  let bestCount = 0
  for (const [name, count] of counts) {
    if (count > bestCount) { bestName = name; bestCount = count }
  }
  return bestName ? { name: bestName, rating: maxRating, count: bestCount } : null
}

/** 今月よく行くカフェ（来店回数が最多の店） */
export function calcTopCafe(visits: CafeVisit[], now: Date = new Date()): { name: string; count: number } | null {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const counts = new Map<string, number>()
  for (const v of visits) {
    if (new Date(v.visitedAt) < monthStart) continue
    counts.set(v.cafeName, (counts.get(v.cafeName) ?? 0) + 1)
  }
  let top: { name: string; count: number } | null = null
  for (const [name, count] of counts) {
    if (!top || count > top.count) top = { name, count }
  }
  return top
}

export interface TodaySummary { cups: number; residualMg: number; streak: number }

/**
 * 今日の杯数・体内残留（推定）・連続記録日数。
 * 残留はコーヒー以外のカフェイン飲料も合算する（杯数・連続記録には含めない）。
 */
export function calcTodaySummary(
  brews: Brew[], visits: CafeVisit[], others: { caffeineAmount: number; consumedAt: string }[], now: Date = new Date(),
): TodaySummary {
  const cutoff = now.getTime() - 24 * 60 * 60 * 1000
  const intakes = [
    ...brews.filter(b => b.caffeineAmount != null && new Date(b.brewedAt).getTime() > cutoff)
      .map(b => ({ caffeineAmount: b.caffeineAmount!, brewedAt: b.brewedAt })),
    ...visits.filter(v => v.caffeineAmount != null && new Date(v.visitedAt).getTime() > cutoff)
      .map(v => ({ caffeineAmount: v.caffeineAmount!, brewedAt: v.visitedAt })),
    ...others.filter(o => new Date(o.consumedAt).getTime() > cutoff)
      .map(o => ({ caffeineAmount: o.caffeineAmount, brewedAt: o.consumedAt })),
  ]
  return {
    cups: brews.filter(b => isSameLocalDay(b.brewedAt, now)).length
      + visits.filter(v => isSameLocalDay(v.visitedAt, now)).length,
    residualMg: Math.round(calcResidualCaffeine(intakes, now)),
    streak: calcStreakDays([...brews.map(b => b.brewedAt), ...visits.map(v => v.visitedAt)]),
  }
}
