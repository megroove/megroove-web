import type { CafeDrinkType, RoastLevel } from '../../db'

// 大手チェーンの定番ドリンクと、その豆（産地・焙煎度）の一覧。
// ホームの「飲んだ感想を残す」→「お店で飲んだ」で、自分の過去記録に手がかりが無いときの推定に使う。
//
// 載せる条件（守ること）:
//  - **公式サイトで確認できたものだけ**。sourceUrl と checkedAt（確認した年月）を必ず添える
//  - 産地は**国の表記**（`toCountry()` で拾える書き方）。地域名（「中南米」など）だけしか公表されていなければ載せない
//  - 季節限定・日替わり（「本日のコーヒー」など）は豆が変わるので載せない
//  - 公式の構成が変わったら直す（推定は印付き・後から直せるが、誤りを配らない）
// ロゴ・商標画像は使わずテキストのみ（cafes.ts と同じ方針）。

export interface ChainDrink {
  /** `CAFE_CHAINS`（src/db/cafes.ts）と同じ表記 */
  cafe: string
  /** 代表表記 */
  drink: string
  /** 表記ゆれ（「ブレンド」「ブレンドコーヒー」など） */
  aliases?: string[]
  origins: string[]
  roastLevel?: RoastLevel
  /** カフェインの推定に使う（無ければ1杯の代表量） */
  drinkType?: CafeDrinkType
  sourceUrl: string
  /** 'YYYY-MM' */
  checkedAt: string
}

export const CHAIN_DRINKS: ChainDrink[] = []
