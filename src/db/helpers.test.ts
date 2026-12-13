import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BrewBlockId } from './helpers'
import {
  BREW_BLOCK_LABELS,
  BREW_BLOCK_SIDE,
  SaveTimeoutError,
  brewGuideHasNumbers,
  crossedEmpty,
  formatBrewGuide,
  splitNotes,
  beanOrigins,
  calcFrequentRecipes,
  calcRecentMusic,
  calcRecentWater,
  isBlendBean,
  isTastingOnly,
  isUnknownCoffee,
  countsForTaste,
  lastConditionBrew,
  brewDisplayName,
  estimateTastingCaffeine,
  calcResidualCaffeine,
  loadBrewLayout,
  clampTweakValue,
  estimateCaffeine,
  estimateOtherCaffeine,
  predictBedtimeResidual,
  resolvePourCount,
  resolveVinyl,
  saveErrorMessage,
  toVinylColorId, toViewMode, toCafeSetting, resolveCafeEnabled,
  VINYL_COLORS,
} from './helpers'

// クイック記録（ホームのシート）で使う純粋なロジックのテスト。
// UI ではなく「不正値を保存しない」「同じ計算を使い回す」ことを守るためのもの。

describe('clampTweakValue', () => {
  it('範囲内の値はそのまま返す', () => {
    expect(clampTweakValue('doseG', 15.5, 15)).toBe(15.5)
    expect(clampTweakValue('tempC', 92, 90)).toBe(92)
  })

  it('下限・上限を超える値は丸める', () => {
    expect(clampTweakValue('doseG', 0, 15)).toBe(1)        // min 1g
    expect(clampTweakValue('doseG', 1000, 15)).toBe(100)   // max 100g
    expect(clampTweakValue('waterG', 5, 240)).toBe(10)     // min 10g
    expect(clampTweakValue('tempC', 120, 90)).toBe(100)    // max 100°C
    expect(clampTweakValue('grindSize', 0, 22)).toBe(1)
  })

  it('NaN・非有限値は基準値へ戻す（不正値を保存しない）', () => {
    expect(clampTweakValue('doseG', NaN, 15)).toBe(15)
    expect(clampTweakValue('waterG', Infinity, 240)).toBe(240)
    expect(clampTweakValue('tempC', -Infinity, 90)).toBe(90)
  })

  it('0.5 刻みの粉量で浮動小数の誤差を残さない', () => {
    expect(clampTweakValue('doseG', 15 + 0.5, 15)).toBe(15.5)
    expect(clampTweakValue('doseG', 15.5 - 0.5, 15.5)).toBe(15)
  })
})

describe('calcFrequentRecipes', () => {
  const brew = (recipeId: string | undefined, brewedAt: string) => ({ recipeId, brewedAt })

  it('使用回数の多い順に返す', () => {
    const result = calcFrequentRecipes([
      brew('a', '2026-09-01T09:00:00.000Z'),
      brew('a', '2026-09-02T09:00:00.000Z'),
      brew('b', '2026-09-03T09:00:00.000Z'),
      brew('b', '2026-09-04T09:00:00.000Z'),
      brew('b', '2026-09-05T09:00:00.000Z'),
    ])
    expect(result).toEqual([
      { recipeId: 'b', count: 3 },
      { recipeId: 'a', count: 2 },
    ])
  })

  it('1回しか使っていないレシピは「よく使う」に含めない', () => {
    const result = calcFrequentRecipes([
      brew('a', '2026-09-01T09:00:00.000Z'),
      brew('b', '2026-09-02T09:00:00.000Z'),
      brew('b', '2026-09-03T09:00:00.000Z'),
    ])
    expect(result).toEqual([{ recipeId: 'b', count: 2 }])
  })

  it('同数なら直近に使ったレシピを優先する', () => {
    const result = calcFrequentRecipes([
      brew('old', '2026-08-01T09:00:00.000Z'),
      brew('old', '2026-08-02T09:00:00.000Z'),
      brew('new', '2026-09-01T09:00:00.000Z'),
      brew('new', '2026-09-02T09:00:00.000Z'),
    ])
    expect(result.map(r => r.recipeId)).toEqual(['new', 'old'])
  })

  it('レシピ未設定の記録は無視し、最大件数で切る', () => {
    const result = calcFrequentRecipes([
      brew(undefined, '2026-09-01T09:00:00.000Z'),
      brew(undefined, '2026-09-02T09:00:00.000Z'),
      brew('a', '2026-09-03T09:00:00.000Z'),
      brew('a', '2026-09-04T09:00:00.000Z'),
      brew('b', '2026-09-05T09:00:00.000Z'),
      brew('b', '2026-09-06T09:00:00.000Z'),
      brew('c', '2026-09-07T09:00:00.000Z'),
      brew('c', '2026-09-08T09:00:00.000Z'),
    ], 2)
    expect(result).toHaveLength(2)
    expect(result.every(r => r.recipeId !== undefined)).toBe(true)
  })

  it('記録が無ければ空配列', () => {
    expect(calcFrequentRecipes([])).toEqual([])
  })
})

describe('predictBedtimeResidual', () => {
  const settings = { bedtimeHour: 23, bedtimeMinute: 0 }

  it('これから飲む一杯が無ければ予測しない', () => {
    expect(predictBedtimeResidual([], null, settings, new Date('2026-09-18T12:00:00'))).toBeNull()
  })

  it('半減期5.5時間で就寝時刻まで減衰させる', () => {
    // 17:30 に 100mg → 23:00（5.5時間後）はちょうど半分
    const now = new Date('2026-09-18T17:30:00')
    const p = predictBedtimeResidual([], 100, settings, now)
    expect(p).not.toBeNull()
    expect(p!.mg).toBeCloseTo(50, 5)
    expect(p!.hour).toBe(23)
    expect(p!.minute).toBe(0)
  })

  it('既存の摂取分を合算する', () => {
    const now = new Date('2026-09-18T17:30:00')
    const past = [{ caffeineAmount: 100, brewedAt: new Date('2026-09-18T12:00:00').toISOString() }]
    const p = predictBedtimeResidual(past, 100, settings, now)
    // 12:00 の 100mg は 23:00（11時間後）に 25mg、17:30 の 100mg は 50mg
    expect(p!.mg).toBeCloseTo(75, 5)
  })

  it('就寝時刻を過ぎていれば翌日の就寝時刻で計算する', () => {
    const now = new Date('2026-09-18T23:30:00')
    const p = predictBedtimeResidual([], 100, settings, now)
    // 23:30 → 翌23:00（23.5時間後）はほぼ残らない
    expect(p!.mg).toBeLessThan(6)
  })
})

describe('estimateCaffeine', () => {
  it('粉量1gあたり約12mgで推定する', () => {
    expect(estimateCaffeine(15)).toBe(180)
  })

  it('デカフェは10%で推定する', () => {
    expect(estimateCaffeine(15, true)).toBe(18)
  })
})

describe('calcResidualCaffeine', () => {
  it('未来の摂取は加算しない', () => {
    const at = new Date('2026-09-18T12:00:00')
    const total = calcResidualCaffeine(
      [{ caffeineAmount: 100, brewedAt: new Date('2026-09-18T18:00:00').toISOString() }],
      at,
    )
    expect(total).toBe(0)
  })
})

describe('saveErrorMessage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  // 安全なコンテキストかどうかを差し替える（既定の jsdom/node 環境に依存させない）
  const withSecureContext = (secure: boolean) => {
    vi.stubGlobal('window', { isSecureContext: secure })
  }

  it('タイムアウトは他のタブ／PWA を閉じる案内にする', () => {
    withSecureContext(true)
    expect(saveErrorMessage(new SaveTimeoutError())).toContain('他に開いている Megroove')
  })

  it('容量不足はバックアップと整理の案内にする', () => {
    withSecureContext(true)
    const e = new DOMException('quota', 'QuotaExceededError')
    expect(saveErrorMessage(e)).toContain('ストレージの空き容量')
  })

  it('安全でないコンテキスト（http）では、その原因を名指しで案内する', () => {
    withSecureContext(false)
    // crypto.randomUUID が無いために起きる TypeError を想定
    const e = new TypeError('crypto.randomUUID is not a function')
    expect(saveErrorMessage(e)).toContain('この接続（http）では保存できません')
  })

  it('安全なコンテキストでの想定外エラーは汎用の案内にする', () => {
    withSecureContext(true)
    expect(saveErrorMessage(new TypeError('boom'))).toBe(
      '保存に失敗しました。ページを再読み込みしてからお試しください',
    )
  })

  it('タイムアウト・容量不足は、安全でないコンテキストでも本来の案内を優先する', () => {
    withSecureContext(false)
    expect(saveErrorMessage(new SaveTimeoutError())).toContain('他に開いている Megroove')
    expect(saveErrorMessage(new DOMException('quota', 'QuotaExceededError')))
      .toContain('ストレージの空き容量')
  })
})

describe('toViewMode', () => {
  it('こだわり表示だけを認め、欠けた値・知らない値はシンプル（既存の設定もシンプルから始まる）', () => {
    expect(toViewMode('detailed')).toBe('detailed')
    expect(toViewMode('simple')).toBe('simple')
    expect(toViewMode(undefined)).toBe('simple')
    expect(toViewMode('full')).toBe('simple')
    expect(toViewMode(1)).toBe('simple')
  })
})

describe('カフェ記録の表示（サブ機能）', () => {
  it('自分で選んでいなければ、カフェ記録が1件以上あるときだけ見せる（新しい人は隠れ、使っている人からは消えない）', () => {
    expect(resolveCafeEnabled(undefined, 0)).toBe(false)
    expect(resolveCafeEnabled(undefined, 1)).toBe(true)
  })
  it('自分で選んだ値は記録の有無より優先する', () => {
    expect(resolveCafeEnabled(false, 12)).toBe(false)
    expect(resolveCafeEnabled(true, 0)).toBe(true)
  })
  it('保存値は true/false だけを認め、それ以外は未設定（自動）に戻す', () => {
    expect(toCafeSetting(true)).toBe(true)
    expect(toCafeSetting(false)).toBe(false)
    expect(toCafeSetting(undefined)).toBeUndefined()
    expect(toCafeSetting('on')).toBeUndefined()
    expect(toCafeSetting(1)).toBeUndefined()
  })
})

describe('toVinylColorId', () => {
  it('既知の色はそのまま通す', () => {
    expect(toVinylColorId('mint')).toBe('mint')
    expect(toVinylColorId('bean')).toBe('bean')
  })

  it('未知の値・壊れた値は既定（豆に合わせる）に落とす', () => {
    expect(toVinylColorId('rainbow')).toBe('bean')
    expect(toVinylColorId(undefined)).toBe('bean')
    expect(toVinylColorId(null)).toBe('bean')
    expect(toVinylColorId(42)).toBe('bean')
    expect(toVinylColorId({ id: 'mint' })).toBe('bean')
  })
})

describe('resolveVinyl', () => {
  it('固定色は焙煎度に影響されない', () => {
    expect(resolveVinyl('cobalt', 'light')).toEqual(resolveVinyl('cobalt', 'dark'))
  })

  it('「豆に合わせる」は焙煎度で色が変わる', () => {
    expect(resolveVinyl('bean', 'light').disk).not.toBe(resolveVinyl('bean', 'dark').disk)
  })

  it('焙煎度が不明なら中煎り相当にする', () => {
    expect(resolveVinyl('bean')).toEqual(resolveVinyl('bean', 'medium'))
  })

  it('レーベルは全色ともコーラル固定（明るい盤でも文字のコントラストを保つ）', () => {
    for (const { id } of VINYL_COLORS) {
      const p = resolveVinyl(id)
      expect(p.label).toBe('#993C1D')
      expect(p.labelText).toBe('#F7EFE6')
    }
  })

  it('どの色も縁取りを持つ（背景と区別をつけるため）', () => {
    for (const { id } of VINYL_COLORS) {
      expect(resolveVinyl(id).rim).toMatch(/^#[0-9A-Fa-f]{6}$/)
    }
  })
})

describe('calcRecentMusic', () => {
  const b = (brewedAt: string, musicTitle?: string, musicArtist?: string) =>
    ({ brewedAt, musicTitle, musicArtist })

  it('新しい順に返し、重複はまとめる', () => {
    const r = calcRecentMusic([
      b('2026-09-01T09:00:00.000Z', 'Take Five', 'Brubeck'),
      b('2026-09-03T09:00:00.000Z', 'So What', 'Miles Davis'),
      b('2026-09-02T09:00:00.000Z', 'Take Five', 'Brubeck'),
    ])
    expect(r.titles).toEqual(['So What', 'Take Five'])
    expect(r.artists).toEqual(['Miles Davis', 'Brubeck'])
  })

  it('未入力・空白だけの値は候補にしない', () => {
    const r = calcRecentMusic([
      b('2026-09-01T09:00:00.000Z', undefined, 'Brubeck'),
      b('2026-09-02T09:00:00.000Z', '   ', '  '),
      b('2026-09-03T09:00:00.000Z', 'So What'),
    ])
    expect(r.titles).toEqual(['So What'])
    expect(r.artists).toEqual(['Brubeck'])
  })

  it('前後の空白は落として比べる', () => {
    const r = calcRecentMusic([
      b('2026-09-01T09:00:00.000Z', 'So What'),
      b('2026-09-02T09:00:00.000Z', '  So What  '),
    ])
    expect(r.titles).toEqual(['So What'])
  })

  it('件数の上限で切る', () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      b(`2026-09-${String(i + 1).padStart(2, '0')}T09:00:00.000Z`, `曲${i}`))
    expect(calcRecentMusic(many, 5).titles).toHaveLength(5)
  })

  it('記録が無ければ空', () => {
    expect(calcRecentMusic([])).toEqual({ titles: [], artists: [] })
  })
})

describe('loadBrewLayout', () => {
  it('既定でもすべてのブロックがどこかのゾーンに入る', () => {
    // 既定値に載せ忘れたブロックがあると、新規ユーザーには一生表示されず
    // カスタマイズ画面にも出てこない（scene が実際にこの穴に落ちていた）
    const layout = loadBrewLayout()
    const present = new Set([...layout.main, ...layout.detail, ...layout.hidden])
    for (const id of Object.keys(BREW_BLOCK_LABELS) as BrewBlockId[]) {
      expect(present.has(id)).toBe(true)
    }
  })

  it('すべてのブロックに面（Side A / B）が割り当たっている', () => {
    for (const id of Object.keys(BREW_BLOCK_LABELS) as BrewBlockId[]) {
      expect(['A', 'B']).toContain(BREW_BLOCK_SIDE[id])
    }
  })
})

describe('loadBrewLayout（保存済み設定がある既存ユーザー）', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  const stub = (stored: unknown) => {
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify(stored),
      setItem: () => {},
    })
  }

  it('保存済み設定に無い新ブロックは detail に補完される', () => {
    // music を追加する前の世代の設定（scene も無い）
    stub({
      main:   ['recipe', 'dose_water', 'grind_temp', 'rating', 'flavors'],
      detail: ['cupping', 'equipment', 'extraction', 'note', 'photo'],
      hidden: [],
    })
    const layout = loadBrewLayout()
    expect(layout.detail).toContain('music')
    expect(layout.detail).toContain('scene')
    // 既存の並びは壊さない
    expect(layout.main).toEqual(['recipe', 'dose_water', 'grind_temp', 'rating', 'flavors'])
  })

  it('利用者が非表示にしたブロックは掘り返さない', () => {
    stub({
      main:   ['recipe'],
      detail: ['note'],
      hidden: ['photo'],
    })
    const layout = loadBrewLayout()
    expect(layout.hidden).toEqual(['photo'])
    expect(layout.detail).not.toContain('photo')
  })
})

describe('beanOrigins / isBlendBean', () => {
  it('シングルは産地1件を返す', () => {
    expect(beanOrigins({ origin: 'ケニア ニエリ' })).toEqual(['ケニア ニエリ'])
    expect(isBlendBean({ origins: undefined })).toBe(false)
  })

  it('ブレンドは構成産地を返す', () => {
    const b = { origin: 'ブラジル', origins: ['ブラジル', 'コロンビア'] }
    expect(beanOrigins(b)).toEqual(['ブラジル', 'コロンビア'])
    expect(isBlendBean(b)).toBe(true)
  })

  it('構成産地が1件ならブレンド扱いしない', () => {
    expect(isBlendBean({ origins: ['ペルー'] })).toBe(false)
    expect(beanOrigins({ origin: 'ペルー', origins: ['ペルー'] })).toEqual(['ペルー'])
  })

  it('空文字や空白だけの産地は落とす', () => {
    expect(beanOrigins({ origin: '   ' })).toEqual([])
    expect(beanOrigins({ origin: 'ブラジル', origins: ['ブラジル', '  ', ''] })).toEqual(['ブラジル'])
    expect(isBlendBean({ origins: ['ブラジル', ' '] })).toBe(false)
  })

  it('産地が無ければ空', () => {
    expect(beanOrigins(undefined)).toEqual([])
    expect(beanOrigins({})).toEqual([])
  })
})

describe('resolvePourCount（抽出中に数えた注湯回数の反映）', () => {
  it('数えた回数があれば、それで上書きする', () => {
    expect(resolvePourCount(3, undefined)).toBe(3)
    expect(resolvePourCount(4, 3)).toBe(4)
  })

  // 抽出中画面を「時間の計測だけ」に使う人の値を消さないための規則
  it('一度も数えていなければ、いまの値をそのまま残す', () => {
    expect(resolvePourCount(0, 3)).toBe(3)
    expect(resolvePourCount(0, undefined)).toBeUndefined()
  })

  it('壊れた値は数えなかった扱いにする', () => {
    expect(resolvePourCount(NaN, 3)).toBe(3)
    expect(resolvePourCount(-1, 3)).toBe(3)
  })

  it('整数に丸める', () => {
    expect(resolvePourCount(2.7, undefined)).toBe(2)
  })
})

describe('crossedEmpty', () => {
  const bean = { id: 'b', name: 'X', roastLevel: 'medium' as const, initialAmountG: 30, createdAt: '' }
  const brew = (doseG: number) => ({
    id: Math.random().toString(), beanId: 'b', doseG, flavors: [], cupping: {},
    brewedAt: '2026-11-01T00:00:00.000Z', createdAt: '',
  })

  it('この一杯で残量が0をまたいだら true', () => {
    expect(crossedEmpty(bean, [brew(15)], 15)).toBe(true)
    expect(crossedEmpty(bean, [brew(15)], 20)).toBe(true)
  })

  it('まだ残るなら false', () => {
    expect(crossedEmpty(bean, [brew(10)], 15)).toBe(false)
  })

  it('すでに0だった豆は毎回聞かない', () => {
    expect(crossedEmpty(bean, [brew(15), brew(15)], 15)).toBe(false)
  })

  it('内容量が無い・飲み切り済み・粉量なしは対象外', () => {
    expect(crossedEmpty({ ...bean, initialAmountG: undefined }, [], 15)).toBe(false)
    expect(crossedEmpty({ ...bean, finishedAt: '2026-11-01' }, [brew(15)], 15)).toBe(false)
    expect(crossedEmpty(bean, [brew(15)], undefined)).toBe(false)
  })
})

describe('splitNotes', () => {
  it('読点・カンマ・スラッシュ・改行で区切り、空を捨てる', () => {
    expect(splitNotes('ジャスミン、ベルガモット, 桃 / ハチミツ\nカカオ、 ')).toEqual(
      ['ジャスミン', 'ベルガモット', '桃', 'ハチミツ', 'カカオ'],
    )
  })
})

describe('formatBrewGuide / brewGuideHasNumbers', () => {
  it('書いてあるままのテキストを優先する', () => {
    expect(formatBrewGuide({ text: '15g / 220ml / 90℃', doseG: 15 })).toBe('15g / 220ml / 90℃')
  })

  it('テキストが無ければ数値から組み立てる', () => {
    expect(formatBrewGuide({ doseG: 15, tempC: 90 })).toBe('15g / 90℃')
  })

  it('何も無ければ null', () => {
    expect(formatBrewGuide({ text: '  ' })).toBeNull()
    expect(formatBrewGuide(undefined)).toBeNull()
  })

  it('数値が1つでもあればレシピを作れる', () => {
    expect(brewGuideHasNumbers({ text: '中細挽き' })).toBe(false)
    expect(brewGuideHasNumbers({ waterG: 220 })).toBe(true)
  })
})

describe('calcRecentWater', () => {
  it('定番チップ以外の水を新しい順に重複なしで返す', () => {
    const brews = [
      { water: '◯◯の天然水', brewedAt: '2026-11-01' },
      { water: '水道水', brewedAt: '2026-11-03' },
      { water: '△△ウォーター', brewedAt: '2026-11-02' },
      { water: '◯◯の天然水 ', brewedAt: '2026-11-04' },
      { brewedAt: '2026-11-05' },
    ]
    expect(calcRecentWater(brews)).toEqual(['◯◯の天然水', '△△ウォーター'])
  })
})

// ─── 感想だけの記録（ホームの「飲んだ感想を残す」） ───────────────────────────
describe('感想だけの記録', () => {
  it('感想だけ・不明・分析に入れるかを判定する', () => {
    const normal = { beanId: 'b1' }
    const tasting = { entry: 'tasting' as const, beanId: 'b1' }
    const unknown = { entry: 'tasting' as const }
    expect([isTastingOnly(normal), isTastingOnly(tasting), isTastingOnly(unknown)]).toEqual([false, true, true])
    expect([isUnknownCoffee(normal), isUnknownCoffee(tasting), isUnknownCoffee(unknown)]).toEqual([false, false, true])
    // 豆が分かる感想は傾向に入れ、不明だけを外す
    expect([countsForTaste(normal), countsForTaste(tasting), countsForTaste(unknown)]).toEqual([true, true, false])
    // ドリップバッグの銘柄なし（条件はある記録）は不明ではない
    expect(isUnknownCoffee({ beanId: undefined })).toBe(false)
  })

  // 本題: 直近が感想だけだと、次に淹れるとき条件が空で始まってしまう
  it('前回値は感想だけの記録を飛ばして選ぶ', () => {
    const a = { id: 'a', beanId: 'b1' }
    const t = { id: 't', entry: 'tasting' as const, beanId: 'b1' }
    const u = { id: 'u', entry: 'tasting' as const }
    expect(lastConditionBrew([a, t, u])?.id).toBe('a')
    expect(lastConditionBrew([t, u])).toBeUndefined()
    expect(lastConditionBrew([])).toBeUndefined()
  })

  it('表示名: 豆名 → 銘柄不明 → 銘柄なし → ホームブリュー', () => {
    expect(brewDisplayName({ entry: 'tasting' }, { name: 'イルガチェフェ' })).toBe('イルガチェフェ')
    expect(brewDisplayName({ entry: 'tasting' }, undefined)).toBe('銘柄不明')
    expect(brewDisplayName({ method: 'drip_bag' }, undefined)).toBe('銘柄なし')
    expect(brewDisplayName({}, undefined)).toBe('ホームブリュー')
  })

  it('カフェインは1杯の代表量（8g×12mg）、デカフェは10%', () => {
    expect(estimateTastingCaffeine()).toBe(96)
    expect(estimateTastingCaffeine(true)).toBe(10)
  })
})

describe('お店のコーヒー（その他の飲み物）', () => {
  it('1杯150mL の参考値（コーヒー浸出液 60mg/100mL）で数え、杯数を掛ける', () => {
    expect(estimateOtherCaffeine('cafe_coffee', 1)).toBe(90)
    expect(estimateOtherCaffeine('cafe_coffee', 2)).toBe(180)
  })
})
