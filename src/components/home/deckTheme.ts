// ホームのターンテーブルの「台」の見た目（色と質感）。
// 2026-12-14: 将来、木目・スチールなどを選べるようにする前提で、見た目の値をここに集める。
// HomeTurntable は色を直に持たず、必ずここのテーマから描く（新しいテーマは配列に足すだけで描ける）。
// 盤（レコード）とレーベルの色はテーマに含めない＝§9 の固定（黒い盤・コーラルのレーベル）を守る。

export type DeckThemeId = 'classic'

export interface DeckTheme {
  id: DeckThemeId
  /** 選ぶ画面に出す名前 */
  name: string
  /** 台（カードの面）。CSS の background にそのまま渡す。木目などの模様もここで表す */
  plinth: string
  /** 台の縁取り */
  plinthBorder: string
  /** 台のいちばん明るいあたりの色。下の一言とのコントラストの判定に使う（模様の中で最も不利な色を選ぶ） */
  plinthLightest: string
  /** 下の一言の文字色（豆と分量）。plinthLightest に対して 4.5:1 以上 */
  caption: string
  /** 下の一言の強調（「タップで選ぶ」）。plinthLightest に対して 4.5:1 以上 */
  captionAccent: string
  /** 盤の奥から差す光 */
  glow: string
  /** プラッター（盤を載せる金属の台）の縁。左上→右下の4色 */
  platter: [string, string, string, string]
  /** プラッターの縁の目盛り（ストロボの点） */
  platterDot: string
  /** トーンアームの腕（明→暗の3色） */
  arm: [string, string, string]
  /** ヘッドシェル（暗→明→暗の3色） */
  head: [string, string, string]
  /** 支点の台座 */
  pivotBase: string
  pivotRim: string
  /** カウンターウェイト・スピンドルの金属（明→中→暗） */
  metal: [string, string, string]
}

export const DECK_THEMES: DeckTheme[] = [
  {
    id: 'classic',
    name: 'クラシック',
    plinth: 'radial-gradient(120% 90% at 35% 30%, #3a2519 0%, #2a1911 45%, #1f120c 100%)',
    plinthBorder: 'rgba(58, 42, 30, 0.6)',
    plinthLightest: '#3a2519',
    caption: '#A8916F',
    captionAccent: '#CE9C68',
    glow: '#8a5a34',
    platter: ['#8d8378', '#4a433d', '#2a2420', '#6b6159'],
    platterDot: '#1d1916',
    arm: ['#e9dccb', '#b9a185', '#7d6851'],
    head: ['#3a3029', '#5a4b3f', '#2a221d'],
    pivotBase: '#2b211b',
    pivotRim: '#4d3a2c',
    metal: ['#cfc6bc', '#6d655e', '#2e2925'],
  },
]

export const DEFAULT_DECK_THEME: DeckThemeId = 'classic'

/** 保存された値をテーマに寄せる。知らない値・欠けた値は既定（壊れた設定でも描ける） */
export function deckTheme(id: unknown): DeckTheme {
  return DECK_THEMES.find(t => t.id === id) ?? DECK_THEMES.find(t => t.id === DEFAULT_DECK_THEME)!
}
