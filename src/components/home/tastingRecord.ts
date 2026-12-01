import type { Bean, Brew } from '../../db'
import { estimateTastingCaffeine, newId, nowISO } from '../../db'

// 「飲んだ感想を残す」シートの入力
export interface TastingInput {
  rating: number
  flavors: string[]
  /** 豆。undefined なら「不明」（何を飲んだか分からない）。名前と焙煎度は保存後の表示に使う */
  bean?: Pick<Bean, 'id' | 'decaf'> & Partial<Pick<Bean, 'name' | 'roastLevel'>>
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
