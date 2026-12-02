import config from '../config/monetization.json'
import type { RoastLevel } from '../db'
import { ROAST_LEVEL_LABELS } from '../db/helpers'
import type { RadarScores } from './analysis/RadarChart'
import { SCORE_KEYS, SCORE_LABELS, type ScoreKey } from './analysis/stats'

// 収益化の土台（応援の入口とアフィリエイト枠）。中身は src/config/monetization.json で管理し、コードは変えない。
// - 応援: URL が空なら入口を出さない。ポップアップやお願いは出さず、設定画面に1行だけ置く
// - アフィリエイト: enabled が false なら何も出さない。出すときは必ず「PR」を添え、文字のリンクだけにする
//   （画像やタグを読み込まない＝開いただけで外部に何も送らない・CSP も変えない）
// - 楽天アフィリエイトの規約: 生成された a タグの属性を足さない・消さない・変えない／リンク先 URL を変えない／
//   リンクの文字は「テキストのみ」のときだけ編集でき、商品名を必ず残す／リンク先が楽天市場だと分かるようにする。
//   説明はリンクの外に、好みとの重なりから自動で作る（商品についての主張をしない＝誇張になりようがない）

export interface AffiliateItem {
  id: string
  /** リンクの文字。楽天の「テキストのみ」で作った文字を、商品名を残したまま短くしたもの（元にない情報は足さない） */
  linkText: string
  /** 楽天が生成した href をそのまま（書き換え禁止） */
  url: string
  /**
   * 楽天が生成した a タグの rel をそのまま（足す・消す・変えるのは禁止）。
   * 2026-12 時点の「テキストのみ」は `nofollow sponsored noopener` を付けて出してくる。生成された HTML に無ければ空
   */
  rel?: string
  /**
   * 好みと照らし合わせるタグ。書式:
   *   roast:light|light-medium|medium|medium-dark|dark ／ country:エチオピア ／ process:ナチュラル ／
   *   taste:acidity|sweetness|bitterness|body|aftertaste（最近 ★4 以上で強まっている味）
   */
  tags: string[]
}

export interface MonetizationConfig {
  support: { url: string; service: string }
  affiliate: { enabled: boolean; items: AffiliateItem[] }
}

const isHttps = (u: unknown): u is string => {
  if (typeof u !== 'string') return false
  try { return new URL(u).protocol === 'https:' } catch { return false }
}

const RAKUTEN_AFFILIATE_HOST = 'hb.afl.rakuten.co.jp'

/**
 * アフィリエイトのリンクとして受け付けるか。https は可。楽天の生成リンクに限り http も受け付ける
 * （URL の書き換えは規約で禁止なので、生成されたまま使うしかない。ページの遷移なので混在コンテンツにも当たらない）
 */
export function isAcceptableAffiliateUrl(u: unknown): u is string {
  if (typeof u !== 'string') return false
  try {
    const url = new URL(u)
    return url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === RAKUTEN_AFFILIATE_HOST)
  } catch { return false }
}

/** リンク先がどこか（楽天の規約: リンク先が楽天市場だと分かるようにする） */
export function affiliateShopName(u: string): string {
  try {
    const host = new URL(u).hostname
    return host === RAKUTEN_AFFILIATE_HOST || host.endsWith('.rakuten.co.jp') ? '楽天市場' : host
  } catch { return '' }
}

/** 設定の形を締める（http のリンクや欠けた項目は捨てる） */
export function parseMonetizationConfig(raw: unknown): MonetizationConfig {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const support = (o.support ?? {}) as Record<string, unknown>
  const affiliate = (o.affiliate ?? {}) as Record<string, unknown>
  const items = Array.isArray(affiliate.items) ? affiliate.items : []
  return {
    support: {
      url: isHttps(support.url) ? support.url : '',
      service: typeof support.service === 'string' ? support.service : '',
    },
    affiliate: {
      enabled: affiliate.enabled === true,
      items: items.flatMap((it): AffiliateItem[] => {
        const x = (typeof it === 'object' && it !== null ? it : {}) as Record<string, unknown>
        if (typeof x.id !== 'string' || typeof x.linkText !== 'string' || !x.linkText.trim()
          || !isAcceptableAffiliateUrl(x.url)) return []
        return [{
          id: x.id,
          linkText: x.linkText,
          url: x.url,
          ...(typeof x.rel === 'string' && x.rel.trim() ? { rel: x.rel } : {}),
          tags: Array.isArray(x.tags) ? x.tags.filter((t): t is string => typeof t === 'string') : [],
        }]
      }),
    },
  }
}

export const MONETIZATION = parseMonetizationConfig(config)

// ─── アフィリエイトの選び方（純粋関数） ─────────────────────────────────────────

export interface PreferenceTagsInput {
  roastLevel?: RoastLevel
  country?: string
  process?: string
  /** currentPreference().direction（★4 以上の平均 − 全体の平均） */
  direction?: RadarScores
}

const TASTE_MIN = 0.2 // これ未満の差は「好みの傾向」とみなさない

/** 今の好みをタグにする */
export function preferenceTags(p: PreferenceTagsInput): string[] {
  const tags: string[] = []
  if (p.roastLevel) tags.push(`roast:${p.roastLevel}`)
  if (p.country) tags.push(`country:${p.country}`)
  if (p.process) tags.push(`process:${p.process}`)
  if (p.direction) {
    const top = SCORE_KEYS
      .map(k => [k, p.direction![k]] as [ScoreKey, number | undefined])
      .filter((e): e is [ScoreKey, number] => e[1] !== undefined && e[1] >= TASTE_MIN)
      .sort((a, b) => b[1] - a[1])[0]
    if (top) tags.push(`taste:${top[0]}`)
  }
  return tags
}

export interface AffiliatePick {
  item: AffiliateItem
  /** 好みと重なった目印（好みの側の順） */
  matched: string[]
}

/** タグが1つ以上重なるものを、重なりの多い順（同点は設定の順）に最大 limit 件。無効なら空 */
export function pickAffiliateItems(cfg: MonetizationConfig['affiliate'], tags: string[], limit = 2): AffiliatePick[] {
  if (!cfg.enabled || tags.length === 0) return []
  return cfg.items
    .map((item, i) => ({ item, i, matched: tags.filter(t => item.tags.includes(t)) }))
    .filter(e => e.matched.length > 0)
    .sort((a, b) => b.matched.length - a.matched.length || a.i - b.i)
    .slice(0, limit)
    .map(({ item, matched }) => ({ item, matched }))
}

function tagLabel(tag: string): string | undefined {
  const i = tag.indexOf(':')
  if (i < 0) return undefined
  const kind = tag.slice(0, i)
  const value = tag.slice(i + 1)
  if (!value) return undefined
  if (kind === 'roast') return ROAST_LEVEL_LABELS[value]
  if (kind === 'taste') return SCORE_LABELS[value as ScoreKey]
  if (kind === 'country' || kind === 'process') return value
  return undefined
}

/** リンクの外に添える一文。重なった目印だけから作る（商品の良さは語らない） */
export function affiliateReason(matched: string[]): string {
  const labels = matched.map(tagLabel).filter((l): l is string => !!l)
  return labels.length > 0 ? `あなたの最近の好み（${labels.join('・')}）に重なります` : ''
}
