import type { Bean, Brew, CafeVisit } from '../../db'
import { MONETIZATION, beanPreferenceTags, mergeTags, pickAffiliateItems, preferenceTags, type AffiliatePick } from '../monetization'
import { calcBeanPreference } from './beanPreference'
import { calcPreferenceProfile, collectTasteSamples, currentPreference } from './preferenceProfile'

/**
 * 今の好みのタグ。2つの出どころを合わせる:
 * 好みプロファイル（星＋カッピング）＋豆の好み（星と豆の情報だけ＝感想だけの人にも効く）。
 * 分析タブとストック（次の豆を探す場面）で同じものを使う＝出る商品が場所でぶれない
 */
export function affiliateTagsFor(brews: Brew[], visits: CafeVisit[], beans: Bean[], now: Date): string[] {
  const samples = collectTasteSamples(brews, visits, beans)
  const profile = calcPreferenceProfile(samples, now)
  return mergeTags(
    preferenceTags({ ...profile.favorites, direction: currentPreference(samples, now)?.direction }),
    beanPreferenceTags(calcBeanPreference(brews, visits, beans)),
  )
}

/** 設定で無効なら何も計算せず空 */
export function affiliatePicksFor(brews: Brew[], visits: CafeVisit[], beans: Bean[], now: Date): AffiliatePick[] {
  if (!MONETIZATION.affiliate.enabled) return []
  return pickAffiliateItems(MONETIZATION.affiliate, affiliateTagsFor(brews, visits, beans, now))
}
