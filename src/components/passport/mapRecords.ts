import type { Bean, Brew, CafeVisit } from '../../db'
import { beanOrigins, isBlendBean } from '../../db'
import { jacketColor } from '../library/jacketColor'
import { toCountry } from './passportStats'

// 世界地図に立てるジャケットの元。パスポートの集計（calcPassport）と**同じ母集団**にする:
// ブリューは豆の産地（ブレンドは構成国すべて）、カフェ記録は自分で入れた産地だけ。
// 「お店で飲んだ」の推定（CafeVisit.estimate）は使わない＝パスポートと同じく地図にも立てない（§5）。

export interface MapRecord {
  kind: 'brew' | 'cafe'
  id: string
  at: string
  rating?: number
  /** ライブラリと同じ: 記録時の写真 → 豆の写真 */
  photoUrl?: string
  /** ジャケットに刷る名前（豆名 or ドリンク名） */
  title: string
  /** 写真が無いときの地色（ライブラリと同じ導き方） */
  bg: string
  text: string
  /** ブレンドの構成国として出会った一杯か */
  viaBlend: boolean
}

export function recordsByCountry(brews: Brew[], beans: Bean[], visits: CafeVisit[]): Map<string, MapRecord[]> {
  const beanMap = new Map(beans.map(b => [b.id, b]))
  const out = new Map<string, MapRecord[]>()
  const add = (country: string | null, r: MapRecord) => {
    if (!country) return
    const list = out.get(country) ?? []
    // ブレンドで同じ国が2度出てきても、1杯は1枚
    if (!list.some(x => x.kind === r.kind && x.id === r.id)) list.push(r)
    out.set(country, list)
  }

  for (const b of brews) {
    const bean = b.beanId ? beanMap.get(b.beanId) : undefined
    const origins = beanOrigins(bean)
    if (!bean || origins.length === 0) continue
    const color = jacketColor(bean.origin || bean.name, bean.roastLevel)
    const viaBlend = isBlendBean(bean)
    for (const o of origins) {
      add(toCountry(o), {
        kind: 'brew', id: b.id, at: b.brewedAt, rating: b.rating,
        photoUrl: b.photoDataUrl ?? bean.photoDataUrl,
        title: bean.name, bg: color.bg, text: color.text, viaBlend,
      })
    }
  }
  for (const v of visits) {
    const origin = v.beanOrigin?.trim()
    if (!origin) continue
    const color = jacketColor(origin || v.cafeName)
    add(toCountry(origin), {
      kind: 'cafe', id: v.id, at: v.visitedAt, rating: v.rating,
      photoUrl: v.photoDataUrl,
      title: v.drinkName?.trim() || v.cafeName, bg: color.bg, text: color.text, viaBlend: false,
    })
  }
  // 新しい順（シートの並び）
  for (const list of out.values()) list.sort((a, b) => b.at.localeCompare(a.at))
  return out
}

/**
 * その国を代表するジャケット＝いちばん星の高い一杯。
 * 同じ星なら写真のあるほう（地図で映える）、それも同じなら新しいほう。未評価は星0として扱う
 */
export function pickJacket(records: MapRecord[]): MapRecord | undefined {
  return [...records].sort((a, b) =>
    (b.rating ?? 0) - (a.rating ?? 0)
    || Number(!!b.photoUrl) - Number(!!a.photoUrl)
    || b.at.localeCompare(a.at),
  )[0]
}
