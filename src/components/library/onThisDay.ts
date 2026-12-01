import type { Bean, Brew, CafeVisit } from '../../db'
import { isSameLocalDay } from '../../db'

// 「あの日の一杯」＝1年前の同日±3日の記録（ホームからライブラリへ移した。2026-12 ホームの整理）

export type OnThisDayRecord =
  | { kind: 'brew'; brew: Brew; bean?: Bean }
  | { kind: 'cafe'; visit: CafeVisit }

export interface OnThisDay { record: OnThisDayRecord; label: string }

export function findOnThisDay(
  brews: Brew[], beanMap: Map<string, Bean>, visits: CafeVisit[], now: Date,
): OnThisDay | null {
  // 当日を最優先に、近い順で±3日まで探す
  for (const offset of [0, -1, 1, -2, 2, -3, 3]) {
    const target = new Date(now)
    target.setFullYear(target.getFullYear() - 1)
    target.setDate(target.getDate() + offset)

    const candidates: OnThisDayRecord[] = [
      ...brews.filter(b => isSameLocalDay(b.brewedAt, target))
        .map(b => ({ kind: 'brew' as const, brew: b, bean: b.beanId ? beanMap.get(b.beanId) : undefined })),
      ...visits.filter(v => isSameLocalDay(v.visitedAt, target))
        .map(v => ({ kind: 'cafe' as const, visit: v })),
    ]
    if (candidates.length === 0) continue

    // 同日に複数あればランキングと同じ3段ソート（星 → cuppingAverage → 日時）でベストを選ぶ
    candidates.sort((a, b) => {
      const ra = a.kind === 'brew' ? a.brew : a.visit
      const rb = b.kind === 'brew' ? b.brew : b.visit
      const da = a.kind === 'brew' ? a.brew.brewedAt : a.visit.visitedAt
      const db = b.kind === 'brew' ? b.brew.brewedAt : b.visit.visitedAt
      return (rb.rating ?? 0) - (ra.rating ?? 0)
        || (rb.cuppingAverage ?? 0) - (ra.cuppingAverage ?? 0)
        || db.localeCompare(da)
    })
    return { record: candidates[0], label: offset === 0 ? '1年前の今日' : '1年前のいまごろ' }
  }
  return null
}
