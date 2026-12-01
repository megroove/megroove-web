import type { Bean, Brew, CafeVisit, RoastLevel } from '../../db'
import { COFFEE_COUNTRIES, CONTINENTS, beanOrigins, countsForTaste } from '../../db'
import { toCountry } from '../passport/passportStats'
import { visitOrigins } from '../cafe/drinkEstimate'

// 「豆の好み」＝星と豆の情報だけで作る好みの集計（カッピング不要）。
//
// 既存の好みプロファイル（5軸レーダー）は「星＋カッピング」がそろった記録しか数えないため、
// ホームの「飲んだ感想を残す」（星と味だけ）では傾向が見えなかった。ここではカッピングを要求せず、
// 産地の地域・焙煎度・精製・国ごとの**平均の星**を出す。
//
// 方針:
//  - 対象は星のある記録だけ。「不明」（何を飲んだか分からない感想）は入れない（countsForTaste）
//  - カフェ記録は産地しか持たないので、地域と国だけに数える。産地が無ければ「お店の一杯」の推定（estimate）を使い、
//    推定に焙煎度があれば焙煎度にも数える（自分で入れた産地があれば推定は使わない）
//  - ブレンドは構成するすべての国に数える（産地パスポートと同じ扱い。同じ記録で同じ地域を二重に数えない）
//  - ドリップバッグの「銘柄」は焙煎度・精製を実質持たない（追加フォームの既定値が入るだけ）ので、地域と国だけに数える
//  - 母数の小さい平均は誤解を招くので、MIN_COUNT 杯未満の項目は平均を出さない（null）

export const MIN_COUNT = 2
/** 欄そのものを出すのに必要な、星のある記録の数（既存のレーダーと同じ） */
export const MIN_TOTAL = 3
/** 地域をレーダーで描くのに必要な、平均を出せる地域の数。それまでは棒で出す */
export const MIN_REGIONS_FOR_RADAR = 3
/** 「好きな一杯」とみなす星 */
const LIKED_RATING = 4

export const ROAST_ORDER: RoastLevel[] = ['light', 'light-medium', 'medium', 'medium-dark', 'dark']

/** 精製は自由入力なので、この表記を含むものだけを拾う。先に当たったものを採る（「アナエロビック ナチュラル」→アナエロビック） */
export const PROCESS_PRESETS = ['アナエロビック', 'ハニー', 'ナチュラル', 'ウォッシュト'] as const
/** 表示の並び（一般的な順） */
const PROCESS_DISPLAY_ORDER = ['ウォッシュト', 'ナチュラル', 'ハニー', 'アナエロビック']

export interface PrefBucket {
  key: string
  count: number
  /** 平均の星。MIN_COUNT 杯未満なら null（薄く表示する） */
  avgRating: number | null
}

export interface BeanPreference {
  /** 集計に使った、星のある記録の数 */
  total: number
  /** 6地域すべて（CONTINENTS の順） */
  regions: PrefBucket[]
  /** 5段階すべて（浅→深） */
  roasts: PrefBucket[]
  /** 1杯以上ある精製だけ（一般的な順） */
  processes: PrefBucket[]
  /** 平均を出せる国の上位3（平均の星 → 杯数の順） */
  topCountries: PrefBucket[]
  /** 平均を出せる国の数（「すべて見る」の判断に使う） */
  countryCount: number
  /** ★4以上の記録によく出る味（2回以上・多い順に5つ） */
  likedFlavors: { flavor: string; count: number }[]
  /** 地域をレーダーで描けるか（平均を出せる地域が3つ以上） */
  regionRadar: boolean
}

const continentOf = new Map(COFFEE_COUNTRIES.map(c => [c.name, c.continent]))

class Acc {
  private map = new Map<string, number[]>()
  add(key: string, rating: number) {
    const list = this.map.get(key)
    if (list) list.push(rating)
    else this.map.set(key, [rating])
  }
  bucket(key: string): PrefBucket {
    const list = this.map.get(key) ?? []
    const avg = list.length >= MIN_COUNT
      ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10
      : null
    return { key, count: list.length, avgRating: avg }
  }
  keys(): string[] { return [...this.map.keys()] }
}

/** 自由入力の精製から、プリセットの表記を取り出す（当たらなければ null） */
export function toProcessPreset(process: string | undefined): string | null {
  if (!process) return null
  return PROCESS_PRESETS.find(p => process.includes(p)) ?? null
}

export function calcBeanPreference(brews: Brew[], visits: CafeVisit[], beans: Bean[]): BeanPreference {
  const beanById = new Map(beans.map(b => [b.id, b]))
  const regions = new Acc()
  const countries = new Acc()
  const roasts = new Acc()
  const processes = new Acc()
  const flavorCounts = new Map<string, number>()
  let total = 0

  const addOrigins = (origins: string[], rating: number) => {
    const cs = new Set(origins.map(toCountry).filter((c): c is string => c !== null))
    const rs = new Set([...cs].map(c => continentOf.get(c)).filter(Boolean) as string[])
    for (const c of cs) countries.add(c, rating)
    for (const r of rs) regions.add(r, rating)
  }
  const addFlavors = (flavors: string[] | undefined, rating: number) => {
    if (rating < LIKED_RATING) return
    for (const f of new Set(flavors ?? [])) flavorCounts.set(f, (flavorCounts.get(f) ?? 0) + 1)
  }

  for (const b of brews) {
    const rating = b.rating ?? 0
    if (rating <= 0 || !countsForTaste(b)) continue
    total++
    const bean = b.beanId ? beanById.get(b.beanId) : undefined
    addOrigins(beanOrigins(bean), rating)
    if (bean && b.method !== 'drip_bag') {
      roasts.add(bean.roastLevel, rating)
      const p = toProcessPreset(bean.process)
      if (p) processes.add(p, rating)
    }
    addFlavors(b.flavors, rating)
  }

  for (const v of visits) {
    const rating = v.rating ?? 0
    if (rating <= 0) continue
    total++
    addOrigins(visitOrigins(v), rating)
    const estRoast = !v.beanOrigin?.trim() ? v.estimate?.roastLevel : undefined
    if (estRoast && ROAST_ORDER.includes(estRoast)) roasts.add(estRoast, rating)
    addFlavors(v.flavors, rating)
  }

  const regionBuckets = CONTINENTS.map(c => regions.bucket(c))
  const countryBuckets = countries.keys()
    .map(k => countries.bucket(k))
    .filter(b => b.avgRating !== null)
    .sort((a, b) => (b.avgRating! - a.avgRating!) || (b.count - a.count) || a.key.localeCompare(b.key))

  return {
    total,
    regions: regionBuckets,
    roasts: ROAST_ORDER.map(r => roasts.bucket(r)),
    processes: PROCESS_DISPLAY_ORDER.map(p => processes.bucket(p)).filter(b => b.count > 0),
    topCountries: countryBuckets.slice(0, 3),
    countryCount: countryBuckets.length,
    likedFlavors: [...flavorCounts.entries()]
      .filter(([, n]) => n >= MIN_COUNT)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([flavor, count]) => ({ flavor, count })),
    regionRadar: regionBuckets.filter(b => b.avgRating !== null).length >= MIN_REGIONS_FOR_RADAR,
  }
}
