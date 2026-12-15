// ホームのターンテーブルの「台」（レコード台）の見た目＝素材・金属・銘板。
// 2026-12-14: 15種類。木目3・金属4・その他。
// 2026-12-15（ユーザー決定）: **有料はやめ、全部パスポートで集める**。クラシック（fixed）は誰でも使え、
// 残り14（collect）は「最初に好きな1台」を選べるほかは、パスポートの部品で組み立てて手に入れる（deckBuild.ts）。
// 今後足す新しい台は、ミッションか有料のどちらかで手に入れる予定（その tier はそのときに足す）。
// HomeTurntable と設定の見本は色を直に持たず、必ずここから描く（新しい素材は配列に足すだけで描ける）。
// 盤（レコード）とレーベルの色はテーマに含めない＝§9 の固定（黒い盤・コーラルのレーベル）を守る。
// 台の模様は SVG のノイズで描く（画像なし・外部送信なし）。描き方は DeckPlinth.tsx。

export type DeckThemeId =
  | 'classic' | 'walnut' | 'oak' | 'maple'
  | 'steel' | 'aluminum' | 'brass' | 'gunmetal'
  | 'piano' | 'marble' | 'terrazzo' | 'concrete' | 'leather' | 'carbon' | 'cork'

/** fixed＝誰でも使える／collect＝最初の1台かパスポートの部品で手に入れる */
export type DeckTier = 'fixed' | 'collect'

/** 台の素材の設計図。kind ごとに DeckPlinth が描く */
export type PlinthSpec =
  | { kind: 'classic' }
  /** 木目: 幅と濃さがばらばらな横縞を、低い周波数のノイズで波打たせる。density は筋の細かさ */
  | { kind: 'wood'; base: string; dark: string; light: string; seed: number; wave: number; density: number }
  /** ヘアライン加工の金属: 横一直線の細かいノイズと光の帯。bands は [位置%, 色, 不透明度] */
  | { kind: 'brushed'; base: string; bands: [number, string, number][]; line: number }
  | { kind: 'piano' } | { kind: 'marble' } | { kind: 'terrazzo' } | { kind: 'concrete' }
  | { kind: 'leather' } | { kind: 'carbon' } | { kind: 'cork' }

export type MetalId = 'silver' | 'chrome' | 'gold' | 'black'

/** プラッター・アーム・重り・スピンドルの金属 */
export interface MetalFinish {
  /** プラッターの縁（左上→右下の4色） */
  platter: [string, string, string, string]
  /** 縁の目盛り（ストロボの点） */
  dot: string
  /** 腕（明→暗） */
  arm: [string, string, string]
  /** 重り・スピンドル・支点の金属（明→中→暗） */
  metal: [string, string, string]
  /** ヘッドシェル（暗→明→暗） */
  head: [string, string, string]
  /** 支点の台座と縁 */
  pivotBase: string
  pivotRim: string
}

export const METALS: Record<MetalId, MetalFinish> = {
  silver: {
    platter: ['#8d8378', '#4a433d', '#2a2420', '#6b6159'], dot: '#1d1916',
    arm: ['#e9dccb', '#b9a185', '#7d6851'], metal: ['#cfc6bc', '#6d655e', '#2e2925'],
    head: ['#3a3029', '#5a4b3f', '#2a221d'], pivotBase: '#2b211b', pivotRim: '#4d3a2c',
  },
  chrome: {
    platter: ['#e4e7ea', '#8c9296', '#4b5054', '#b5babe'], dot: '#2a2d30',
    arm: ['#f4f6f8', '#b8bec3', '#6c7277'], metal: ['#ffffff', '#9aa0a5', '#3e4347'],
    head: ['#2a2d30', '#4a4f53', '#1d2023'], pivotBase: '#24272a', pivotRim: '#6c7277',
  },
  gold: {
    platter: ['#f0d58c', '#b58d3c', '#6e5220', '#d3ac5c'], dot: '#4a3410',
    arm: ['#fbe7a8', '#d1a74f', '#8a6623'], metal: ['#fff2c4', '#c19a45', '#5e4518'],
    head: ['#3a2d14', '#6b5226', '#2a200e'], pivotBase: '#3a2d14', pivotRim: '#8a6623',
  },
  black: {
    platter: ['#4a4a4c', '#1f1f21', '#0e0e0f', '#333335'], dot: '#000000',
    arm: ['#5a5a5c', '#2c2c2e', '#111112'], metal: ['#8a8a8c', '#3a3a3c', '#111111'],
    head: ['#111111', '#2a2a2b', '#0a0a0a'], pivotBase: '#111111', pivotRim: '#3a3a3c',
  },
}

export type PlateId = 'dark' | 'light' | 'brass'

/**
 * 銘板（実物のプレーヤーの型番プレートのような薄い板）。台の下の一言を載せる。
 * 不透明なので、台の模様に左右されずに文字のコントラストが決まる（テストで 4.5:1 を固定）
 */
export interface Plate {
  /** 上→下のグラデーション */
  top: string
  bottom: string
  /** 上端の光 */
  edge: string
  /** 一言（豆と分量） */
  text: string
  /** 強調（「タップで選ぶ」） */
  accent: string
  /** ねじ */
  screw: string
}

export const PLATES: Record<PlateId, Plate> = {
  dark:  { top: '#2a221d', bottom: '#17110d', edge: 'rgba(255,255,255,0.14)', text: '#D9C6AC', accent: '#F0D6B0', screw: '#6b6159' },
  light: { top: '#f6f2ec', bottom: '#e3ddd4', edge: 'rgba(255,255,255,0.7)', text: '#3a2c22', accent: '#7a3216', screw: '#a8a198' },
  brass: { top: '#e6c578', bottom: '#b8913f', edge: 'rgba(255,248,220,0.7)', text: '#2a1c06', accent: '#2a1c06', screw: '#7a5c22' },
}

export interface DeckTheme {
  id: DeckThemeId
  /** 選ぶ画面に出す名前 */
  name: string
  /** 選ぶ画面の見出し（木目・金属・素材） */
  group: '定番' | '木目' | '金属' | '素材'
  tier: DeckTier
  plinth: PlinthSpec
  metal: MetalId
  plate: PlateId
  /** 台の縁取り */
  border: string
  /** 盤の奥から差す光（明るい台では弱める） */
  glow: { color: string; opacity: number }
}

const WARM_GLOW = { color: '#8a5a34', opacity: 0.22 }
const NO_GLOW = { color: '#000000', opacity: 0 }

// 並び順＝選ぶ画面の並び。誰でも使えるクラシックを先に置く
export const DECK_THEMES: DeckTheme[] = [
  { id: 'classic', name: 'クラシック', group: '定番', tier: 'fixed', plinth: { kind: 'classic' }, metal: 'silver', plate: 'dark', border: 'rgba(58,42,30,0.6)', glow: WARM_GLOW },
  { id: 'walnut', name: 'ウォルナット', group: '木目', tier: 'collect',
    plinth: { kind: 'wood', base: '#4b2f1e', dark: '#1f120a', light: '#7d5439', seed: 3, wave: 42, density: 1 },
    metal: 'silver', plate: 'dark', border: 'rgba(0,0,0,0.35)', glow: WARM_GLOW },
  { id: 'steel', name: 'ブラッシュドスチール', group: '金属', tier: 'collect',
    plinth: { kind: 'brushed', base: '#5c6166', line: 0.5, bands: [[0, '#ffffff', 0.12], [30, '#ffffff', 0.02], [48, '#ffffff', 0.16], [62, '#000000', 0.1], [100, '#000000', 0.25]] },
    metal: 'chrome', plate: 'dark', border: 'rgba(0,0,0,0.35)', glow: NO_GLOW },
  { id: 'oak', name: 'オーク', group: '木目', tier: 'collect',
    plinth: { kind: 'wood', base: '#9a7044', dark: '#5a3c1e', light: '#c79d6a', seed: 21, wave: 30, density: 0.8 },
    metal: 'silver', plate: 'dark', border: 'rgba(0,0,0,0.35)', glow: NO_GLOW },
  { id: 'maple', name: 'メープル', group: '木目', tier: 'collect',
    plinth: { kind: 'wood', base: '#dcbc8e', dark: '#b38a58', light: '#f2dcb8', seed: 8, wave: 50, density: 1.3 },
    metal: 'chrome', plate: 'light', border: 'rgba(0,0,0,0.25)', glow: NO_GLOW },
  { id: 'aluminum', name: 'アルミ', group: '金属', tier: 'collect',
    plinth: { kind: 'brushed', base: '#b4b9be', line: 0.35, bands: [[0, '#ffffff', 0.35], [35, '#ffffff', 0.05], [52, '#ffffff', 0.3], [70, '#000000', 0.08], [100, '#000000', 0.18]] },
    metal: 'chrome', plate: 'light', border: 'rgba(0,0,0,0.25)', glow: NO_GLOW },
  { id: 'brass', name: '真鍮', group: '金属', tier: 'collect',
    plinth: { kind: 'brushed', base: '#9a7430', line: 0.4, bands: [[0, '#fff3c4', 0.35], [30, '#ffffff', 0.02], [50, '#ffe7a0', 0.3], [68, '#000000', 0.12], [100, '#000000', 0.3]] },
    metal: 'gold', plate: 'brass', border: 'rgba(0,0,0,0.3)', glow: NO_GLOW },
  { id: 'gunmetal', name: 'ガンメタル', group: '金属', tier: 'collect',
    plinth: { kind: 'brushed', base: '#33373d', line: 0.45, bands: [[0, '#cfd8e3', 0.12], [40, '#ffffff', 0.02], [55, '#cfd8e3', 0.12], [100, '#000000', 0.3]] },
    metal: 'black', plate: 'dark', border: 'rgba(0,0,0,0.4)', glow: NO_GLOW },
  { id: 'piano', name: 'ピアノブラック', group: '素材', tier: 'collect', plinth: { kind: 'piano' }, metal: 'chrome', plate: 'dark', border: 'rgba(255,255,255,0.12)', glow: NO_GLOW },
  { id: 'marble', name: '大理石', group: '素材', tier: 'collect', plinth: { kind: 'marble' }, metal: 'gold', plate: 'light', border: 'rgba(0,0,0,0.2)', glow: NO_GLOW },
  { id: 'terrazzo', name: 'テラゾー', group: '素材', tier: 'collect', plinth: { kind: 'terrazzo' }, metal: 'chrome', plate: 'light', border: 'rgba(0,0,0,0.2)', glow: NO_GLOW },
  { id: 'concrete', name: 'コンクリート', group: '素材', tier: 'collect', plinth: { kind: 'concrete' }, metal: 'black', plate: 'dark', border: 'rgba(0,0,0,0.3)', glow: NO_GLOW },
  { id: 'leather', name: 'レザー', group: '素材', tier: 'collect', plinth: { kind: 'leather' }, metal: 'gold', plate: 'dark', border: 'rgba(0,0,0,0.4)', glow: NO_GLOW },
  { id: 'carbon', name: 'カーボン', group: '素材', tier: 'collect', plinth: { kind: 'carbon' }, metal: 'black', plate: 'dark', border: 'rgba(255,255,255,0.08)', glow: NO_GLOW },
  { id: 'cork', name: 'コルク', group: '素材', tier: 'collect', plinth: { kind: 'cork' }, metal: 'black', plate: 'dark', border: 'rgba(0,0,0,0.3)', glow: NO_GLOW },
]

export const DEFAULT_DECK_THEME: DeckThemeId = 'classic'

const DEFAULT = DECK_THEMES.find(t => t.id === DEFAULT_DECK_THEME)!

/**
 * いま選べるか。誰でも使える台＋手に入れた台（最初の1台とパスポートで完成させた台＝deckBuild.ts の unlockedDecks()）
 */
export function isDeckThemeAvailable(t: DeckTheme, unlocked: readonly string[] = []): boolean {
  return t.tier === 'fixed' || unlocked.includes(t.id)
}

/**
 * 保存された値を描くテーマに寄せる。知らない値・欠けた値・まだ手に入れていないテーマは既定で描く
 * （設定が壊れていても、手に入れていないものが紛れ込んでも、ホームは必ず描ける）
 */
export function deckTheme(id: unknown, unlocked: readonly string[] = []): DeckTheme {
  const t = DECK_THEMES.find(x => x.id === id)
  return t && isDeckThemeAvailable(t, unlocked) ? t : DEFAULT
}
