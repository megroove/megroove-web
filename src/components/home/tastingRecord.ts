import type { Bean, Brew, CafeEstimate, CafeVisit } from '../../db'
import { estimateTastingCaffeine, newId, nowISO } from '../../db'

/** 「お店で飲んだ」（豆は分からないが、店名とドリンク名は分かる）。カフェ記録として残す */
export interface TastingCafe {
  cafeName: string
  drinkName: string
  /** シートで見せた推定（外したら undefined） */
  estimate?: CafeEstimate
  /** 参考値。前回の同じ一杯の種類とサイズから出すことがあるが、種類とサイズそのものは**保存しない**（推測を事実として残さない） */
  caffeine: number
}

// 「飲んだ感想を残す」シートの入力
export interface TastingInput {
  rating: number
  flavors: string[]
  /** 豆。undefined なら「不明」（何を飲んだか分からない）。名前と焙煎度は保存後の表示に使う */
  bean?: Pick<Bean, 'id' | 'decaf'> & Partial<Pick<Bean, 'name' | 'roastLevel'>>
  /** お店で飲んだ。あれば bean より優先し、Brew ではなく CafeVisit で残す */
  cafe?: TastingCafe
}

/**
 * お店の一杯をカフェ記録で残す。店名・ドリンク名・星・味はもともとカフェ記録の項目なので、新しい種類の記録は作らない。
 * 豆は分からないので beanOrigin は空のまま、推定は estimate に分けて持つ（自分で入れた産地と混ぜない）
 */
export function toTastingVisit(input: TastingInput & { cafe: TastingCafe }): CafeVisit {
  const now = nowISO()
  const { cafe } = input
  return {
    id: newId(),
    createdAt: now,
    visitedAt: now,
    cafeName: cafe.cafeName.trim(),
    drinkName: cafe.drinkName.trim() || undefined,
    rating: input.rating > 0 ? input.rating : undefined,
    flavors: input.flavors,
    caffeineAmount: cafe.caffeine,
    estimate: cafe.estimate,
  }
}

/**
 * 感想だけの記録（Brew）を作る。条件（粉量・湯量・挽き目・レシピ・器具）は**入れない**
 * ＝実際と違う条件を分析に混ぜない・豆の残量も減らさない。
 * カフェインは1杯の代表量で推定する（粉量が無いため）。
 * existing を渡すと編集: id・日時・写真やメモなどシートで扱わない項目はそのまま保つ。
 */
export function toTastingBrew(input: TastingInput, existing?: Brew): Brew {
  const base: Brew = existing ?? {
    id: newId(),
    createdAt: nowISO(),
    brewedAt: nowISO(),
    flavors: [],
    cupping: {},
  }
  return {
    ...base,
    entry: 'tasting',
    beanId: input.bean?.id,
    rating: input.rating > 0 ? input.rating : undefined,
    flavors: input.flavors,
    caffeineAmount: estimateTastingCaffeine(Boolean(input.bean?.decaf)),
  }
}
