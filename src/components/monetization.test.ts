import { describe, expect, it } from 'vitest'
import {
  MONETIZATION, affiliateReason, affiliateShopName, isAcceptableAffiliateUrl, parseMonetizationConfig,
  pickAffiliateItems, preferenceTags, type AffiliateItem,
} from './monetization'

const item = (id: string, tags: string[]): AffiliateItem => ({ id, linkText: id, url: `https://example.com/${id}`, tags })

describe('parseMonetizationConfig', () => {
  it('出荷時の設定: 応援は https の URL だけ、アフィリエイトは出さない', () => {
    expect(MONETIZATION.support.url).toMatch(/^(https:\/\/.+)?$/)
    expect(MONETIZATION.affiliate.enabled).toBe(false)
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
    expect(affiliateReason(['roast:light', 'country:エチオピア', 'taste:acidity'])).toBe('あなたの最近の好み（浅煎り・エチオピア・酸味）に重なります')
    expect(affiliateReason(['process:ナチュラル'])).toBe('あなたの最近の好み（ナチュラル）に重なります')
    expect(affiliateReason(['unknown:x', 'roast:'])).toBe('')
  })
})
