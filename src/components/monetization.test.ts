import { describe, expect, it } from 'vitest'
import {
  MONETIZATION, affiliateReason, affiliateShopName, isAcceptableAffiliateUrl, parseMonetizationConfig,
  beanPreferenceTags, mergeTags, pickAffiliateItems, preferenceTags, type AffiliateItem,
} from './monetization'

const item = (id: string, tags: string[]): AffiliateItem => ({ id, linkText: id, url: `https://example.com/${id}`, tags })

describe('parseMonetizationConfig', () => {
  it('出荷時の設定: 応援は https の URL だけ、アフィリエイトは楽天の生成リンクを rel 付きのまま', () => {
    expect(MONETIZATION.support.url).toMatch(/^(https:\/\/.+)?$/)
    for (const it of MONETIZATION.affiliate.items) {
      expect(new URL(it.url).hostname).toBe('hb.afl.rakuten.co.jp')
      expect(it.rel).toBe('nofollow sponsored noopener')
      // 当たらないタグを入れない（好みの側が作る種類だけ）
      for (const t of it.tags) expect(t).toMatch(/^(roast|country|process|taste):./)
      // 飲み比べ枠はタグを持たない
      if (it.fallback) expect(it.tags).toEqual([])
    }
    expect(MONETIZATION.affiliate.items.filter(i => i.fallback)).toHaveLength(1)
  })
  it('https 以外のリンクと欠けた項目は捨てる', () => {
    const c = parseMonetizationConfig({
      support: { url: 'http://ko-fi.com/x' },
      affiliate: { enabled: true, items: [
        { id: 'a', linkText: 'A', url: 'https://example.com/a', tags: ['roast:light', 3] },
        { id: 'b', linkText: 'B', url: 'javascript:alert(1)', tags: [] },
        { linkText: 'C', url: 'https://example.com/c' },
        { id: 'd', linkText: '  ', url: 'https://example.com/d', tags: [] },
        { id: 'e', linkText: 'E', url: 'http://example.com/e', tags: [] },
        { id: 'f', linkText: 'F', url: 'http://hb.afl.rakuten.co.jp/ichiba/x/?pc=y', tags: ['roast:dark'] },
        { id: 'g', linkText: 'G', url: 'https://hb.afl.rakuten.co.jp/ichiba/g/?pc=z', rel: 'nofollow sponsored noopener', tags: [] },
      ] },
    })
    expect(c.support.url).toBe('')
    expect(c.affiliate.items).toEqual([
      { id: 'a', linkText: 'A', url: 'https://example.com/a', tags: ['roast:light'] },
      { id: 'f', linkText: 'F', url: 'http://hb.afl.rakuten.co.jp/ichiba/x/?pc=y', tags: ['roast:dark'] },
      // rel は生成されたまま残す（規約: 属性を消さない・変えない）
      { id: 'g', linkText: 'G', url: 'https://hb.afl.rakuten.co.jp/ichiba/g/?pc=z', rel: 'nofollow sponsored noopener', tags: [] },
    ])
  })
  it('壊れた設定でも落ちない', () => {
    expect(parseMonetizationConfig(null)).toEqual({ support: { url: '', service: '' }, affiliate: { enabled: false, items: [] } })
  })
})

describe('preferenceTags', () => {
  it('焙煎度・国・精製と、最も強まっている味を1つ', () => {
    expect(preferenceTags({
      roastLevel: 'light', country: 'エチオピア', process: 'ナチュラル',
      direction: { acidity: 0.6, sweetness: 0.3, bitterness: -0.4 },
    })).toEqual(['roast:light', 'country:エチオピア', 'process:ナチュラル', 'taste:acidity'])
  })
  it('小さな差は味の傾向にしない', () => {
    expect(preferenceTags({ direction: { acidity: 0.1 } })).toEqual([])
  })
})

describe('pickAffiliateItems', () => {
  const items = [item('a', ['roast:dark']), item('b', ['roast:light']), item('c', ['roast:light', 'country:エチオピア']), item('d', ['taste:acidity'])]
  it('重なりの多い順・同点は設定の順に最大2件', () => {
    const picked = pickAffiliateItems({ enabled: true, items }, ['roast:light', 'country:エチオピア', 'taste:acidity'])
    expect(picked.map(p => p.item.id)).toEqual(['c', 'b'])
    expect(picked[0].matched).toEqual(['roast:light', 'country:エチオピア'])
  })
  it('無効・好みが無い・重ならないときは出さない', () => {
    expect(pickAffiliateItems({ enabled: false, items }, ['roast:light'])).toEqual([])
    expect(pickAffiliateItems({ enabled: true, items }, [])).toEqual([])
    expect(pickAffiliateItems({ enabled: true, items }, ['process:ハニー'])).toEqual([])
  })
  it('飲み比べ枠は、好みはあるのに何も重ならないときだけ1件', () => {
    const withFb = [...items, { ...item('fb', []), fallback: true }]
    expect(pickAffiliateItems({ enabled: true, items: withFb }, ['process:ハニー'])).toEqual([{ item: withFb[4], matched: [] }])
    expect(pickAffiliateItems({ enabled: true, items: withFb }, ['roast:dark']).map(p => p.item.id)).toEqual(['a'])
    expect(pickAffiliateItems({ enabled: true, items: withFb }, [])).toEqual([])
    expect(pickAffiliateItems({ enabled: false, items: withFb }, ['process:ハニー'])).toEqual([])
  })
})

describe('beanPreferenceTags', () => {
  const b = (key: string, count: number, avgRating: number | null) => ({ key, count, avgRating })
  it('焙煎度・国・精製それぞれ平均の星が最も高いもの（同点は杯数・平均の無いものは使わない）', () => {
    expect(beanPreferenceTags({
      total: 10, regions: [], regionRadar: false, countryCount: 2, likedFlavors: [],
      roasts: [b('light', 1, null), b('medium', 3, 4.2), b('dark', 5, 4.2)],
      topCountries: [b('エチオピア', 3, 4.5), b('ブラジル', 2, 4)],
      processes: [b('ナチュラル', 1, null)],
    })).toEqual(['roast:dark', 'country:エチオピア'])
  })
  it('まだ平均を出せなければ空', () => {
    expect(beanPreferenceTags({
      total: 1, regions: [], regionRadar: false, countryCount: 0, likedFlavors: [],
      roasts: [b('light', 1, null)], topCountries: [], processes: [],
    })).toEqual([])
  })
  it('好みプロファイルのタグと重複なく合わせる', () => {
    expect(mergeTags(['roast:light', 'taste:acidity'], ['roast:light', 'country:エチオピア']))
      .toEqual(['roast:light', 'taste:acidity', 'country:エチオピア'])
  })
})

describe('楽天の規約に関わる判定', () => {
  it('楽天の生成リンクだけは http も受け付ける（URL の書き換えは禁止のため）', () => {
    expect(isAcceptableAffiliateUrl('https://hb.afl.rakuten.co.jp/ichiba/a/?pc=b')).toBe(true)
    expect(isAcceptableAffiliateUrl('http://hb.afl.rakuten.co.jp/hgc/a/?pc=b')).toBe(true)
    expect(isAcceptableAffiliateUrl('http://hb.afl.rakuten.co.jp.evil.example/x')).toBe(false)
    expect(isAcceptableAffiliateUrl('http://example.com/x')).toBe(false)
    expect(isAcceptableAffiliateUrl('javascript:alert(1)')).toBe(false)
  })
  it('リンク先が楽天市場だと示す', () => {
    expect(affiliateShopName('https://hb.afl.rakuten.co.jp/ichiba/a/')).toBe('楽天市場')
    expect(affiliateShopName('https://item.rakuten.co.jp/shop/x/')).toBe('楽天市場')
    expect(affiliateShopName('https://example.com/x')).toBe('example.com')
  })
  it('説明は重なった好みだけから作り、商品の良さは語らない', () => {
    expect(affiliateReason(['roast:light', 'country:エチオピア', 'taste:acidity'])).toBe('あなたの好み（浅煎り・エチオピア・酸味）に重なります')
    expect(affiliateReason(['process:ナチュラル'])).toBe('あなたの好み（ナチュラル）に重なります')
    expect(affiliateReason(['unknown:x', 'roast:'])).toBe('')
  })
})
