import type { Bean, Brew, BrewGuide, CuppingScores, BrewMethod, RoastLevel } from './types'

export function newId(): string {
  return crypto.randomUUID()
}

export function nowISO(): string {
  return new Date().toISOString()
}

// ─── 保存の安全網 ──────────────────────────────────────────────────────────────
// 正常な IndexedDB 書き込みは数十ms。これを大きく超えて返らない場合は、DB接続の異常
// （別タブ／別PWAによるアップグレードのブロック等）で無言のハングに陥っている可能性が高い。
// 保存処理をこれで包むと、固まったまま待ち続けず、ユーザーにフィードバックを返せる。
export class SaveTimeoutError extends Error {
  constructor() {
    super('保存がタイムアウトしました')
    this.name = 'SaveTimeoutError'
  }
}

export function withSaveTimeout<T>(p: Promise<T>, ms = 8000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new SaveTimeoutError()), ms)
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer)) as Promise<T>
}

// 保存失敗時に表示する、原因に応じた案内文
export function saveErrorMessage(e: unknown): string {
  if (e instanceof SaveTimeoutError) {
    return '保存が完了しませんでした。ページを再読み込みし、他に開いている Megroove のタブ／PWA を閉じてからお試しください'
  }
  if (e instanceof DOMException && e.name === 'QuotaExceededError') {
    return 'ストレージの空き容量が不足しています。設定からバックアップ後、不要な写真つき記録を整理してください'
  }
  // http で開いた LAN IP 等は「安全なコンテキスト」ではなく、ブラウザが crypto.randomUUID() を
  // 提供しないため ID 生成の時点で失敗する。原因が分からないまま詰まらないよう名指しで案内する
  // （本番＝GitHub Pages は https のため、通常のユーザーには出ない）
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'この接続（http）では保存できません。https のアドレスで開き直してください'
  }
  return '保存に失敗しました。ページを再読み込みしてからお試しください'
}

export function calcCuppingAverage(cupping: CuppingScores): number | undefined {
  const vals = [
    cupping.acidity,
    cupping.sweetness,
    cupping.bitterness,
    cupping.body,
    cupping.aftertaste,
  ].filter((v): v is number => v !== undefined)

  if (vals.length === 0) return undefined
  return vals.reduce((a, b) => a + b, 0) / vals.length
}

export function calcRatio(doseG: number, waterG: number): string {
  if (doseG === 0) return '—'
  const ratio = waterG / doseG
  return `1:${ratio.toFixed(1)}`
}

// 記録に紐づく器具ID一覧。新 equipmentIds を優先し、旧 equipmentId（単一）も吸収する
export function getBrewEquipmentIds(brew: { equipmentIds?: string[]; equipmentId?: string }): string[] {
  if (brew.equipmentIds && brew.equipmentIds.length > 0) return brew.equipmentIds
  return brew.equipmentId ? [brew.equipmentId] : []
}

export function daysSinceRoast(roastedAt: string): number {
  const roasted = new Date(roastedAt)
  const now = new Date()
  return Math.floor((now.getTime() - roasted.getTime()) / (1000 * 60 * 60 * 24))
}

// ドリップバッグ（1杯分の粉が入ったパック）の代表的な粉量。粉量を自分で決めないため、
// カフェイン推定にだけ用いる参考値（既存の 12mg/g モデルに乗る。免責はカフェイン画面に既存）
export const DRIP_BAG_DOSE_G = 8

// ─── 感想だけの記録（ホームの「飲んだ感想を残す」） ─────────────────────────────
// 条件（粉量・湯量・挽き目…）を持たない記録。豆が分かれば好みの傾向に効き、
// 豆が無ければ「不明」＝記録としては残るが、味の傾向・ランキングには入れない
// （杯数・連続日数・カフェインには入れる。評価待ちと同じ「飲んだ事実は数える」考え方）。

type EntryLike = { entry?: Brew['entry']; beanId?: string }

/** 条件を持たない「感想だけ」の記録か */
export function isTastingOnly(b: EntryLike): boolean {
  return b.entry === 'tasting'
}

/** 何を飲んだか分からない記録か（感想だけ＋豆なし） */
export function isUnknownCoffee(b: EntryLike): boolean {
  return isTastingOnly(b) && !b.beanId
}

/** 味の傾向・ランキング・ベストに入れてよい記録か（不明だけを外す） */
export function countsForTaste(b: EntryLike): boolean {
  return !isUnknownCoffee(b)
}

/**
 * 「前回値」として条件を引き継いでよい直近の記録（/brew の初期値・いつもの一杯の「前回と同じ」）。
 * 感想だけの記録は条件が空なので、ここで飛ばさないと次に淹れるとき粉量・湯量が空で始まる
 * （袋の付け替え漏れと同じく、使っていても気づきにくい壊れ方）。brews は古い順を前提とする。
 */
export function lastConditionBrew<T extends EntryLike>(brews: T[]): T | undefined {
  for (let i = brews.length - 1; i >= 0; i--) {
    if (!isTastingOnly(brews[i])) return brews[i]
  }
  return undefined
}

/** 一覧などに出す名前。不明は「銘柄不明」、ドリップバッグの銘柄なしは「銘柄なし」 */
export function brewDisplayName(
  b: EntryLike & { method?: Brew['method'] },
  bean: Pick<Bean, 'name'> | undefined,
): string {
  if (bean?.name) return bean.name
  if (isUnknownCoffee(b)) return '銘柄不明'
  return b.method === 'drip_bag' ? '銘柄なし' : 'ホームブリュー'
}

export const BREW_METHOD_LABELS: Record<string, string> = {
  pour_over: 'ドリップ',
  drip_bag:  'ドリップバッグ',
}

// 淹れた時点の焙煎日齢（飲み頃分析用）。daysSinceRoast と違い「今」ではなく brewedAt 基準
export function roastAgeAtBrew(roastedAt: string, brewedAt: string): number {
  const roasted = new Date(roastedAt).getTime()
  const brewed = new Date(brewedAt).getTime()
  return Math.floor((brewed - roasted) / (1000 * 60 * 60 * 24))
}

export const ROAST_LEVEL_LABELS: Record<string, string> = {
  light: '浅煎り',
  'light-medium': '浅〜中煎り',
  medium: '中煎り',
  'medium-dark': '中〜深煎り',
  dark: '深煎り',
}

export const CAFE_DRINK_SIZE_LABELS: Record<string, string> = {
  S: 'S',
  M: 'M',
  L: 'L',
}

// ドリンク種別×サイズのカフェイン推定値 (mg)
const CAFE_CAFFEINE_TABLE: Record<string, Record<string, number>> = {
  espresso:   { S: 63,  M: 126, L: 189 },  // ~63mg/shot
  latte:      { S: 63,  M: 126, L: 126 },
  cappuccino: { S: 63,  M: 126, L: 126 },
  flat_white: { S: 130, M: 130, L: 195 },  // ristretto 2shots
  americano:  { S: 63,  M: 126, L: 189 },
  filter:     { S: 95,  M: 150, L: 220 },
  cold_brew:  { S: 150, M: 200, L: 285 },  // 濃縮抽出のため高め
  other:      { S: 80,  M: 120, L: 160 },
}

export function estimateCafeCaffeine(
  drinkType: string | undefined,
  size: string | undefined,
  decaf = false,
): number | undefined {
  if (!drinkType) return undefined
  const table = CAFE_CAFFEINE_TABLE[drinkType]
  if (!table) return undefined
  const mg = table[size ?? 'M'] ?? table['M']
  return decaf ? Math.round(mg * DECAF_FACTOR) : mg
}

export const CAFE_DRINK_TYPE_LABELS: Record<string, string> = {
  espresso:   'エスプレッソ',
  latte:      'ラテ',
  cappuccino: 'カプチーノ',
  flat_white: 'フラットホワイト',
  americano:  'アメリカーノ',
  filter:     'フィルター',
  cold_brew:  'コールドブリュー',
  other:      'その他',
}

export const EQUIPMENT_TYPE_LABELS: Record<string, string> = {
  dripper: 'ドリッパー',
  server: 'サーバー',
  grinder: 'グラインダー',
  kettle: 'ケトル',
  scale: 'スケール',
  other: 'その他',
}

// ─── コーヒー以外のカフェイン飲料（参考値） ───────────────────────────────────
// 出典: 食品安全委員会「食品中のカフェイン」ファクトシート（浸出液100mLあたり
// コーヒー≒60 / 紅茶≒30 / せん茶≒20 / ウーロン茶≒20mg。1杯=150mL 前提で算出）。
// お店のコーヒーはサイズ・種類で2〜3倍変わるため、1杯150mL の控えめな値に留め、調整できることを UI に書く。
// エナジードリンクは製品により約36〜150mg/本と幅が大きいため、控えめの代表値に留める。
// コーラは公的表に個別掲載がないため一般的な参考値（350mL缶相当）。
// いずれも商品・淹れ方・サイズで変動する「一般的な目安・参考値」。断定しない（§12）。

export const CAFFEINE_CATEGORY_LABELS: Record<string, string> = {
  cafe_coffee: 'お店のコーヒー',
  energy:     'エナジードリンク',
  black_tea:  '紅茶',
  green_tea:  '緑茶',
  oolong_tea: 'ウーロン茶',
  cola:       'コーラ',
  other:      'その他',
}

// 1杯/1本あたりの代表カフェイン量 (mg)。参考値。
const CAFFEINE_CATEGORY_MG: Record<string, number> = {
  cafe_coffee: 90, // 60mg/100mL × 150mL
  energy:     80,  // 控えめの代表値（製品により約36〜150mg/本）
  black_tea:  45,  // 30mg/100mL × 150mL
  green_tea:  30,  // 20mg/100mL × 150mL
  oolong_tea: 30,  // 20mg/100mL × 150mL
  cola:       35,  // 350mL缶相当の一般的な参考値
  other:      50,  // おおまかな目安
}

// 1杯/1本あたりの参考量（UI の目安表示用）
export const CAFFEINE_CATEGORY_UNIT_MG = CAFFEINE_CATEGORY_MG

export function estimateOtherCaffeine(category: string, quantity: number): number {
  const per = CAFFEINE_CATEGORY_MG[category] ?? CAFFEINE_CATEGORY_MG.other
  return Math.round(per * Math.max(1, quantity))
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

export function formatBrewDate(isoString: string): string {
  const d = new Date(isoString)
  const month = d.getMonth() + 1
  const day = d.getDate()
  const weekday = WEEKDAYS[d.getDay()]
  const hh = d.getHours().toString().padStart(2, '0')
  const mm = d.getMinutes().toString().padStart(2, '0')
  return `${month}月${day}日（${weekday}） ${hh}:${mm}`
}

export function formatBrewDateShort(isoString: string): string {
  const d = new Date(isoString)
  const month = d.getMonth() + 1
  const day = d.getDate()
  const weekday = WEEKDAYS[d.getDay()]
  return `${month}/${day}（${weekday}）`
}

// ISO datetime → <input type="datetime-local"> 用のローカル時刻文字列
export function toDatetimeLocal(iso: string): string {
  const d = new Date(iso)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-') + 'T' + [
    String(d.getHours()).padStart(2, '0'),
    String(d.getMinutes()).padStart(2, '0'),
  ].join(':')
}

// datetime-local の値 → ISO datetime。不正値は現在時刻にフォールバック
export function fromDatetimeLocal(value: string): string {
  const t = new Date(value).getTime()
  return Number.isNaN(t) ? nowISO() : new Date(t).toISOString()
}

export function formatSecToMmSs(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

/**
 * 抽出中に数えた注湯回数を、記録の値に反映するかを決める。
 *
 * **一度も数えていない（0回）なら、いまの値をそのまま残す。** 抽出中画面を
 * 時間の計測だけに使った人の、前回値コピーや手入力を消さないため
 * （総抽出時間は必ず実測が入るのに対し、注湯は「数えない」選択がありうる）。
 */
export function resolvePourCount(tapped: number, current?: number): number | undefined {
  return Number.isFinite(tapped) && tapped > 0 ? Math.floor(tapped) : current
}

// ─── Bean remaining ──────────────────────────────────────────────────────────

// 内容量が未入力の豆は null（残量管理の対象外）
// ─── リピート購入（同じ商品の袋を束ねる） ─────────────────────────────────
// 「何袋目か」は保存せず、系統の中の並び順から都度計算する（残量と同じ流儀）。

/** 同じ商品の袋をまとめる系統ID。未設定なら自分の id が系統ID */
export function beanLineageId(bean: Pick<Bean, 'id' | 'lineageId'>): string {
  return bean.lineageId ?? bean.id
}

/** 並び順の鍵。購入日（無ければ登録日）→ 登録日 の順。日付の桁を揃えてから比べる */
function bagOrderKey(b: Bean): string {
  return `${b.purchasedAt || b.createdAt.slice(0, 10)}\u0000${b.createdAt}`
}

/** 同じ商品の袋を、買った順に並べて返す（自分を含む） */
export function beanBagsOf(bean: Bean, beans: Bean[]): Bean[] {
  const lineage = beanLineageId(bean)
  return beans
    .filter(b => beanLineageId(b) === lineage)
    .sort((a, b) => bagOrderKey(a).localeCompare(bagOrderKey(b)))
}

/** 何袋目か（1始まり）。1袋しかなければ 1 */
export function beanBagNumber(bean: Bean, beans: Bean[]): number {
  const i = beanBagsOf(bean, beans).findIndex(b => b.id === bean.id)
  return i >= 0 ? i + 1 : 1
}

/**
 * その豆の「今の袋」。**記録された袋が飲み切りで、開いている袋が他にあれば**最新の開封袋に付け替える。
 *
 * 「前回と同じ」や再現で古い袋のまま新しい記録を作ると、残量がその袋に積まれ、
 * 「焙煎から◯日」も前の袋の日付で出てしまう。まだ開いている袋ならそのまま返す
 * （二袋並行しているときに勝手に乗り換えないため）。
 */
export function currentBagId(beanId: string | undefined, beans: Bean[]): string | undefined {
  if (!beanId) return beanId
  const bean = beans.find(b => b.id === beanId)
  if (!bean?.finishedAt) return beanId
  const open = beanBagsOf(bean, beans).filter(b => !b.finishedAt)
  return open.length > 0 ? open[open.length - 1].id : beanId
}

/**
 * 豆の産地をすべて返す。ブレンドなら構成産地、シングルなら1件、未登録なら空。
 * `origin`（代表産地）と `origins`（構成産地）の二重管理を1か所に閉じるための入口。
 */
export function beanOrigins(bean: Pick<Bean, 'origin' | 'origins'> | undefined): string[] {
  const list = bean?.origins?.map(o => o.trim()).filter(Boolean)
  if (list?.length) return list
  const single = bean?.origin?.trim()
  return single ? [single] : []
}

/** ブレンド（構成産地が2件以上）かどうか */
export function isBlendBean(bean: Pick<Bean, 'origins'> | undefined): boolean {
  return (bean?.origins?.filter(o => o.trim()).length ?? 0) >= 2
}

export function calcBeanRemainingG(bean: Bean, brews: Brew[]): number | null {
  if (bean.initialAmountG === undefined) return null
  const used = brews.reduce(
    (sum, b) => (b.beanId === bean.id ? sum + (b.doseG ?? 0) : sum),
    0,
  )
  return Math.max(0, Math.round((bean.initialAmountG - used) * 10) / 10)
}

/**
 * この一杯で豆の残量が尽きたか（保存前の記録 brewsBefore に対して doseG を足したとき、0 をまたいだか）。
 * すでに 0 だった豆は対象外 ― 内容量の入力が実際より少ないだけなので、毎回聞くとうるさい。
 */
export function crossedEmpty(bean: Bean, brewsBefore: Brew[], doseG: number | undefined): boolean {
  if (bean.finishedAt || !doseG) return false
  const before = calcBeanRemainingG(bean, brewsBefore)
  if (before === null || before <= 0) return false
  return before - doseG <= 0
}

// 「1, 2、3」「ジャスミン / ベルガモット」などを配列にする（袋のフレーバーノート入力用）
export function splitNotes(text: string): string[] {
  return text.split(/[,、，/／\n]+/).map(s => s.trim()).filter(Boolean)
}

// おすすめの淹れ方を1行で（書いてあるままのテキストを優先し、無ければ数値から組み立てる）
export function formatBrewGuide(g: BrewGuide | undefined): string | null {
  if (!g) return null
  if (g.text?.trim()) return g.text.trim()
  const parts = [
    g.doseG !== undefined ? `${g.doseG}g` : null,
    g.waterG !== undefined ? `${g.waterG}g` : null,
    g.tempC !== undefined ? `${g.tempC}℃` : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' / ') : null
}

/** 粉量・湯量・湯温のどれかが数値で入っていればレシピを作れる */
export function brewGuideHasNumbers(g: BrewGuide | undefined): boolean {
  return g?.doseG !== undefined || g?.waterG !== undefined || g?.tempC !== undefined
}

// 残量から「あと約何杯か」を推定（その豆の平均粉量、なければ15g）
export function estimateRemainingCups(remainingG: number, bean: Bean, brews: Brew[]): number {
  const doses = brews.filter(b => b.beanId === bean.id && b.doseG).map(b => b.doseG!)
  const avgDose = doses.length > 0 ? doses.reduce((a, b) => a + b, 0) / doses.length : 15
  return Math.floor(remainingG / avgDose)
}

export function formatBeanRemaining(bean: Bean, brews: Brew[]): string | null {
  const remaining = calcBeanRemainingG(bean, brews)
  if (remaining === null) return null
  if (remaining <= 0) return '残りわずか'
  const cups = estimateRemainingCups(remaining, bean, brews)
  return cups > 0 ? `残り約${remaining}g（約${cups}杯）` : `残り約${remaining}g`
}

// ─── Streak ──────────────────────────────────────────────────────────────────

function toLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

// 連続記録日数。今日が未記録でも昨日まで続いていればその日数を返す（0時リセットにしない）
export function calcStreakDays(recordISOs: string[]): number {
  const days = new Set(recordISOs.map(iso => toLocalDateKey(new Date(iso))))
  if (days.size === 0) return 0

  const cursor = new Date()
  if (!days.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1)
    if (!days.has(toLocalDateKey(cursor))) return 0
  }

  let streak = 0
  while (days.has(toLocalDateKey(cursor))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function isSameLocalDay(iso: string, base: Date = new Date()): boolean {
  return toLocalDateKey(new Date(iso)) === toLocalDateKey(base)
}

// ─── Backup reminder (localStorage) ──────────────────────────────────────────

const LAST_EXPORT_KEY   = 'megroove-last-export'
const BACKUP_SNOOZE_KEY = 'megroove-backup-snooze'

export function loadLastExportAt(): string | null {
  return localStorage.getItem(LAST_EXPORT_KEY)
}

export function saveLastExportAt(): void {
  localStorage.setItem(LAST_EXPORT_KEY, new Date().toISOString())
}

export function daysSinceLastExport(): number | null {
  const last = loadLastExportAt()
  if (!last) return null
  return Math.floor((Date.now() - new Date(last).getTime()) / (1000 * 60 * 60 * 24))
}

// リマインダーを7日間非表示にする
export function snoozeBackupReminder(): void {
  const until = new Date()
  until.setDate(until.getDate() + 7)
  localStorage.setItem(BACKUP_SNOOZE_KEY, until.toISOString())
}

// ─── 記録画面の下書き（入力途中の自動退避） ──────────────────────────────────
// 新規記録の入力途中を localStorage に保存し、画面遷移で失われないようにする。

const BREW_DRAFT_KEY = 'megroove-brew-draft'

export interface BrewDraft {
  brewedAtLocal: string
  method: BrewMethod
  beanId?: string
  recipeId?: string
  doseG: number
  waterG: number
  grindSize?: number
  tempC: number
  rating: number
  flavors: string[]
  scene: string
  drinkStyle: string[]
  cupping: CuppingScores
  equipmentIds: string[]
  totalTimeSec?: number
  pourCount?: number
  note: string
  photoDataUrl?: string
  musicTitle?: string
  musicArtist?: string
  water?: string
  showDetail: boolean
  side?: BrewSide   // 後から追加（任意）。古い下書きは Side A から再開する
}

export function saveBrewDraft(draft: BrewDraft): void {
  try {
    localStorage.setItem(BREW_DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // 容量超過（写真が大きい等）のときは写真を除いて退避する
    try {
      localStorage.setItem(BREW_DRAFT_KEY, JSON.stringify({ ...draft, photoDataUrl: undefined }))
    } catch {
      // それでも失敗したら下書き保存は諦める（記録本体には影響しない）
    }
  }
}

export function loadBrewDraft(): BrewDraft | null {
  const raw = localStorage.getItem(BREW_DRAFT_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as BrewDraft
  } catch {
    return null
  }
}

export function clearBrewDraft(): void {
  localStorage.removeItem(BREW_DRAFT_KEY)
}

// 前回エクスポート以降に増えた記録数（未エクスポートなら全件）。
// createdAt 基準 = 「バックアップに含まれていない記録」の数
export function countUnbackedRecords(records: { createdAt: string }[]): number {
  const last = loadLastExportAt()
  if (!last) return records.length
  return records.filter(r => r.createdAt > last).length
}

// 記録が10件以上あり、未エクスポート or 30日超過 or 未バックアップ20件以上ならリマインド文言を返す。
// 発火条件に応じた文言にする（何が失われ得るかが具体的に伝わるように。急かす表現はしない）
export function getBackupReminder(recordCount: number, unbackedCount: number): string | null {
  if (recordCount < 10) return null
  const snooze = localStorage.getItem(BACKUP_SNOOZE_KEY)
  if (snooze && new Date(snooze).getTime() > Date.now()) return null
  const days = daysSinceLastExport()
  if (days === null) return 'まだバックアップがありません。ブラウザのデータ消去に備えてエクスポートを推奨します。'
  if (unbackedCount === 0) return null // 前回から記録が増えていなければ促す意味がない
  if (unbackedCount >= 20) return `バックアップされていない記録が${unbackedCount}件あります。エクスポートを推奨します。`
  if (days > 30) return `最後のバックアップから${days}日経過しています（未バックアップ${unbackedCount}件）。エクスポートを推奨します。`
  return null
}

// ─── Backup intro card（初回の仕組み周知。一度閉じたら二度と出さない） ────────────

const BACKUP_INTRO_KEY = 'megroove-backup-intro'

export function hasSeenBackupIntro(): boolean {
  return localStorage.getItem(BACKUP_INTRO_KEY) === '1'
}

export function markBackupIntroSeen(): void {
  localStorage.setItem(BACKUP_INTRO_KEY, '1')
}

// ─── Caffeine ────────────────────────────────────────────────────────────────

// コーヒー粉 1g あたり約12mg (ドリップの一般的な推定値)
// デカフェは「カフェイン90%以上除去」の表示基準に基づき、控えめな上限として10%で推定
const DECAF_FACTOR = 0.1

export function estimateCaffeine(doseG: number, decaf = false): number {
  return Math.round(doseG * 12 * (decaf ? DECAF_FACTOR : 1))
}

// 感想だけの記録は粉量を持たないので、1杯の代表量（ドリップバッグと同じ 8g ＝約96mg）で推定する。
// 参考値であることはカフェイン画面の免責と注記で補う（§12）
export function estimateTastingCaffeine(decaf = false): number {
  return estimateCaffeine(DRIP_BAG_DOSE_G, decaf)
}

// 半減期モデル: 5.5時間で半分になる
export function calcResidualCaffeine(
  intakes: { caffeineAmount: number; brewedAt: string }[],
  atTime: Date = new Date(),
): number {
  return intakes.reduce((total, { caffeineAmount, brewedAt }) => {
    const hoursElapsed = (atTime.getTime() - new Date(brewedAt).getTime()) / (1000 * 60 * 60)
    if (hoursElapsed < 0) return total
    return total + caffeineAmount * Math.pow(0.5, hoursElapsed / 5.5)
  }, 0)
}

// ─── 盤（レコード）の色 ───────────────────────────────────────────────────────
// 抽出中と保存演出で使う。世界観の基調（ダークブラウン）から浮かないよう彩度は抑えめにし、
// レーベルは全色ともコーラルで固定する（明るい盤でも文字のコントラストを確保するため）。

export type VinylColorId = 'bean' | 'black' | 'pink' | 'mint' | 'turquoise' | 'cobalt' | 'lemon'

export interface VinylPalette {
  disk: string       // 盤の地色
  groove: string     // 溝
  rim: string        // 縁取り（背景と区別をつける）
  label: string      // 中央レーベル
  labelText: string  // レーベルの文字
  labelSub: string   // レーベルの小さな文字
}

const LABEL = { label: '#993C1D', labelText: '#F7EFE6', labelSub: '#CE9C68' }

// 「豆に合わせる」= 焙煎度から導く（浅いほど明るい茶、深いほど暗い茶）
const ROAST_VINYL: Record<RoastLevel, Pick<VinylPalette, 'disk' | 'groove' | 'rim'>> = {
  'light':        { disk: '#C98A54', groove: '#A96F3E', rim: '#E3A873' },
  'light-medium': { disk: '#BE7A42', groove: '#9E6232', rim: '#DB9A63' },
  'medium':       { disk: '#C2703D', groove: '#A95F31', rim: '#E08A52' },
  'medium-dark':  { disk: '#8F4F28', groove: '#78411F', rim: '#B36C3E' },
  'dark':         { disk: '#5E351B', groove: '#4A2915', rim: '#875030' },
}

const FIXED_VINYL: Record<Exclude<VinylColorId, 'bean'>, Pick<VinylPalette, 'disk' | 'groove' | 'rim'>> = {
  black:     { disk: '#151515', groove: '#2C2C2C', rim: '#6B5A4A' },
  pink:      { disk: '#F4C6CF', groove: '#E3AAB7', rim: '#FBE1E6' },
  mint:      { disk: '#BFE8D4', groove: '#A3D6BE', rim: '#DDF5EA' },
  turquoise: { disk: '#2E9AA6', groove: '#247F89', rim: '#5CC0CB' },
  cobalt:    { disk: '#2447B8', groove: '#1B3794', rim: '#4F6FD6' },
  lemon:     { disk: '#F3E46A', groove: '#DCCB4C', rim: '#FAF0A0' },
}

export const VINYL_COLORS: { id: VinylColorId; name: string }[] = [
  { id: 'bean',      name: '豆に合わせる' },
  { id: 'black',     name: 'クラシック黒' },
  { id: 'pink',      name: 'クリアピンク' },
  { id: 'mint',      name: 'ミント' },
  { id: 'turquoise', name: 'ターコイズ' },
  { id: 'cobalt',    name: 'コバルト' },
  { id: 'lemon',     name: 'レモン' },
]

export const DEFAULT_VINYL_COLOR: VinylColorId = 'bean'

// localStorage は壊れたり手で書き換えられたりしうるので、必ずホワイトリストに通す
export function toVinylColorId(value: unknown): VinylColorId {
  return VINYL_COLORS.some(v => v.id === value) ? value as VinylColorId : DEFAULT_VINYL_COLOR
}

export function resolveVinyl(id: VinylColorId, roastLevel?: RoastLevel): VinylPalette {
  const base = id === 'bean'
    ? ROAST_VINYL[roastLevel ?? 'medium']
    : FIXED_VINYL[id]
  return { ...base, ...LABEL }
}

// ─── Settings (localStorage) ─────────────────────────────────────────────────

export interface AppSettings {
  bedtimeHour: number
  bedtimeMinute: number
  bedtimeTargetMg: number  // 就寝時に残したいカフェイン量の上限 (mg)
  sleepTrackingEnabled: boolean  // 睡眠の主観評価（補助機能）。既定 false＝オプトイン
  vinylColor: VinylColorId       // 抽出中・保存演出で使う盤の色。既定は豆に合わせる
  /**
   * 表示の詳しさ。simple＝要点だけ（既定）／detailed＝こだわり表示（分析などを全部出す）。
   * 隠すのは見た目だけで、データと集計は変わらない
   */
  viewMode: ViewMode
  /**
   * カフェ記録を見せるか（サブ機能）。未設定＝自動（カフェ記録が1件以上あればオン）。
   * 隠すのは入口と一覧だけで、データ・集計（スタンプ・カフェイン・杯数）は変わらない。判定は resolveCafeEnabled() を通す
   */
  cafeEnabled?: boolean
  /**
   * ホームのレコード台の見た目（components/home/deckTheme.ts の id）。未設定＝既定。
   * 読むときは必ず deckTheme() を通す（知らない値・まだ選べない有料のものは既定で描く）
   */
  deckTheme?: string
  /**
   * パスポートのご褒美で組み立てるレコード台（2026-12-14）。target＝組み立て中の台、done＝完成した台（取り上げない）。
   * 部品の数は保存せず記録から数える（シングルで味わった国の数）。読むときは必ず home/deckBuild.ts の toDeckBuild() を通す
   */
  deckBuild?: { starter?: string; target?: string; done?: string[] }
}

/** 保存された値をカフェ記録の設定に寄せる。true/false 以外は未設定（自動） */
export function toCafeSetting(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined
}

/**
 * カフェ記録を見せるか。自分で選んだ値があればそれ、無ければカフェ記録が1件以上あるときだけ見せる
 * （新しい人は隠れて始まり、すでに使っている人からは急に消えない。バックアップを読み込めば自然にオンになる）
 */
export function resolveCafeEnabled(setting: boolean | undefined, cafeVisitCount: number): boolean {
  return setting ?? cafeVisitCount > 0
}

export type ViewMode = 'simple' | 'detailed'

/** 保存された値を表示モードに寄せる。知らない値・欠けた値はシンプル（既存の人もシンプルから始まる） */
export function toViewMode(v: unknown): ViewMode {
  return v === 'detailed' ? 'detailed' : 'simple'
}

const SETTINGS_KEY = 'megroove-settings'
const DEFAULT_SETTINGS: AppSettings = {
  bedtimeHour: 23, bedtimeMinute: 0, bedtimeTargetMg: 50,
  sleepTrackingEnabled: false, vinylColor: DEFAULT_VINYL_COLOR, viewMode: 'simple',
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) {
      const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
      // 保存された値が壊れていても既定に落として動き続ける
      return {
        ...merged,
        vinylColor: toVinylColorId(merged.vinylColor),
        viewMode: toViewMode(merged.viewMode),
        cafeEnabled: toCafeSetting(merged.cafeEnabled),
        deckTheme: typeof merged.deckTheme === 'string' ? merged.deckTheme : undefined,
      }
    }
  } catch { /* ignore */ }
  return { ...DEFAULT_SETTINGS }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

// 睡眠の主観評価（3段階）のラベル。値は 1..3
export const SLEEP_RATING_LABELS: Record<number, string> = {
  1: 'あまり眠れなかった',
  2: 'ふつう',
  3: 'よく眠れた',
}
// ボタン等に使う短いラベル
export const SLEEP_RATING_SHORT: Record<number, string> = {
  1: 'あまり',
  2: 'ふつう',
  3: 'よく眠れた',
}

// ローカルタイムの 'YYYY-MM-DD'（SleepLog の日付キー・日単位の集計に使う）
export function localDateKey(d: Date): string {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}

// ─── Flavors ─────────────────────────────────────────────────────────────────

export const DEFAULT_FLAVORS = [
  'フルーティ', 'チョコレート', 'ナッツ', 'キャラメル', 'フローラル',
  'シトラス', 'ベリー', 'アップル', 'スパイシー', 'アーシー',
  'スモーキー', 'クリーン', 'ワイニー', 'ハーブ', 'バニラ',
]

// 次の就寝時刻（今日の就寝時刻を過ぎていれば翌日）
export function getBedtimeDate(hour: number, minute: number, now: Date): Date {
  const bt = new Date(now)
  bt.setHours(hour, minute, 0, 0)
  if (bt <= now) bt.setDate(bt.getDate() + 1)
  return bt
}

// 「よく使う」フレーバー候補: 3回以上使ったチップを頻度順に最大5件
export function calcFrequentFlavors(
  records: { flavors: string[] }[],
  minCount = 3,
  max = 5,
): string[] {
  const counts = new Map<string, number>()
  for (const r of records) {
    for (const f of r.flavors) counts.set(f, (counts.get(f) ?? 0) + 1)
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= minCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([f]) => f)
}

// 就寝時の推定残留量。記録画面・クイック記録・カフェ記録で同じ計算を共有する（重複させない）。
// addMg = これから記録する一杯の推定カフェイン量。null のときは予測しない。
// 医学的助言ではなく、一般的なモデル（半減期5.5時間）による推定（CLAUDE.md §12）。
export interface BedtimePrediction {
  mg: number
  hour: number
  minute: number
}

export function predictBedtimeResidual(
  intakes: { caffeineAmount: number; brewedAt: string }[],
  addMg: number | null,
  settings: Pick<AppSettings, 'bedtimeHour' | 'bedtimeMinute'>,
  now: Date = new Date(),
): BedtimePrediction | null {
  if (addMg == null) return null
  const bedtime = getBedtimeDate(settings.bedtimeHour, settings.bedtimeMinute, now)
  const mg = calcResidualCaffeine(
    [...intakes, { caffeineAmount: addMg, brewedAt: now.toISOString() }],
    bedtime,
  )
  return { mg, hour: settings.bedtimeHour, minute: settings.bedtimeMinute }
}

// ─── クイック記録（ホームのシート） ───────────────────────────────────────────

// 「よく使うレシピ」: ブリューでの使用回数が多い順。同数なら直近に使ったものを優先する。
// 1回しか使っていないレシピは「よく使う」とは言えないので minCount で足切りする。
export function calcFrequentRecipes(
  brews: { recipeId?: string; brewedAt: string }[],
  max = 2,
  minCount = 2,
): { recipeId: string; count: number }[] {
  const map = new Map<string, { count: number; lastUsedAt: string }>()
  for (const b of brews) {
    if (!b.recipeId) continue
    const cur = map.get(b.recipeId)
    if (cur) {
      cur.count += 1
      if (b.brewedAt > cur.lastUsedAt) cur.lastUsedAt = b.brewedAt
    } else {
      map.set(b.recipeId, { count: 1, lastUsedAt: b.brewedAt })
    }
  }
  return [...map.entries()]
    .filter(([, v]) => v.count >= minCount)
    .sort((a, b) => b[1].count - a[1].count || b[1].lastUsedAt.localeCompare(a[1].lastUsedAt))
    .slice(0, max)
    .map(([recipeId, v]) => ({ recipeId, count: v.count }))
}

// クイック記録で「今日だけ変える」項目。刻みは記録画面の Stepper と揃える
export const QUICK_TWEAK_LIMITS = {
  doseG:     { label: '粉量',   unit: 'g',  step: 0.5, min: 1,  max: 100 },
  waterG:    { label: '湯量',   unit: 'g',  step: 5,   min: 10, max: 2000 },
  tempC:     { label: '湯温',   unit: '°C', step: 1,   min: 70, max: 100 },
  grindSize: { label: '挽き目', unit: '',   step: 1,   min: 1,  max: 50 },
} as const

export type QuickTweakKey = keyof typeof QUICK_TWEAK_LIMITS

// チップの値を範囲内に収める。NaN・非有限値・型違いは基準値へ戻す（不正値を保存しない）
export function clampTweakValue(key: QuickTweakKey, value: number, fallback: number): number {
  const { min, max } = QUICK_TWEAK_LIMITS[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return +Math.min(max, Math.max(min, value)).toFixed(1)
}

// 聴いていた曲の入力候補: 過去に入力した曲名・アーティストを新しい順に返す。
// 産地やカフェ名と同じく「2回目からはタップで入る」ようにするためのもの。
export function calcRecentMusic(
  brews: { musicTitle?: string; musicArtist?: string; brewedAt: string }[],
  max = 20,
): { titles: string[]; artists: string[] } {
  const sorted = [...brews].sort((a, b) => b.brewedAt.localeCompare(a.brewedAt))
  const pick = (get: (b: typeof sorted[number]) => string | undefined) => {
    const seen = new Set<string>()
    for (const b of sorted) {
      const v = get(b)?.trim()
      if (v) seen.add(v)
      if (seen.size >= max) break
    }
    return [...seen]
  }
  return {
    titles:  pick(b => b.musicTitle),
    artists: pick(b => b.musicArtist),
  }
}

// 水の入力候補: 過去に入力した水（定番チップ以外）を新しい順に返す。銘柄名を2回目からタップで入れるため
export function calcRecentWater(brews: { water?: string; brewedAt: string }[], max = 10): string[] {
  const seen = new Set<string>()
  for (const b of [...brews].sort((a, c) => c.brewedAt.localeCompare(a.brewedAt))) {
    const v = b.water?.trim()
    if (v && !WATER_OPTIONS.includes(v)) seen.add(v)
    if (seen.size >= max) break
  }
  return [...seen]
}

// ─── Brew Layout Settings (localStorage) ─────────────────────────────────────

export type BrewBlockId =
  | 'recipe'
  | 'dose_water'
  | 'grind_temp'
  | 'rating'
  | 'flavors'
  | 'scene'
  | 'cupping'
  | 'equipment'
  | 'extraction'
  | 'note'
  | 'photo'
  | 'music'
  | 'water'

export const BREW_BLOCK_LABELS: Record<BrewBlockId, string> = {
  recipe:     'レシピ',
  dose_water: '粉量 / 湯量',
  grind_temp: '挽き目 / 湯温',
  rating:     '評価（星）',
  flavors:    'フレーバー',
  scene:      'シーン・飲み方',
  cupping:    'カッピング',
  equipment:  '器具',
  extraction: '抽出',
  note:       'メモ',
  photo:      '写真',
  music:      '聴いていた曲',
  water:      '水',
}

// シーン（単一選択）と飲み方（複数選択）の定番チップ
export const SCENE_OPTIONS = ['朝の一杯', '仕事のおとも', '食後', 'リラックス', '来客', '外で']
export const DRINK_STYLE_OPTIONS = ['ブラック', 'ミルク', '砂糖', 'アイス']
// 水の定番チップ（銘柄などは自由入力）
export const WATER_OPTIONS = ['水道水', '浄水', '軟水', '硬水', 'RO水']

// 記録画面の2面構成。準備系＝Side A、評価系＝Side B に固定分類する。
// ゾーン（main/detail/hidden）は各面の中の見せ方として従来どおり効く（CLAUDE.md §7）。
export type BrewSide = 'A' | 'B'

export const BREW_SIDE_LABELS: Record<BrewSide, string> = { A: 'Side A', B: 'Side B' }
export const BREW_SIDE_SUBTITLES: Record<BrewSide, string> = { A: '準備と抽出', B: '味わいと評価' }

export const BREW_BLOCK_SIDE: Record<BrewBlockId, BrewSide> = {
  recipe:     'A',
  dose_water: 'A',
  grind_temp: 'A',
  equipment:  'A',
  extraction: 'A',
  water:      'A',
  rating:     'B',
  flavors:    'B',
  scene:      'B',
  cupping:    'B',
  note:       'B',
  photo:      'B',
  music:      'B',
}

export interface BrewLayoutSettings {
  main:          BrewBlockId[]
  detail:        BrewBlockId[]
  hidden:        BrewBlockId[]
  bloomTimeSec?: number  // 蒸らしタイマーのカスタム時間（秒）
}

export const DEFAULT_BREW_LAYOUT: BrewLayoutSettings = {
  main:   ['recipe', 'dose_water', 'grind_temp', 'rating', 'flavors'],
  detail: ['cupping', 'equipment', 'extraction', 'note', 'photo'],
  hidden: [],
}

const ALL_BREW_BLOCKS: BrewBlockId[] = [
  'recipe', 'dose_water', 'grind_temp', 'rating', 'flavors', 'scene',
  'cupping', 'equipment', 'extraction', 'note', 'photo', 'music', 'water',
]

const BREW_LAYOUT_KEY = 'megroove-brew-layout'

// どのゾーンにも無いブロックを detail に足して補完する（前方互換）。
// 保存済みの設定だけでなく**既定値にも適用する**: 既定に載せ忘れたブロックがあると、
// 新規ユーザーにはその項目が一生表示されず、カスタマイズ画面にも出てこないため
// （実際に `scene`（シーン・飲み方）がこの穴に落ちていた）。
function withMissingBlocks(layout: BrewLayoutSettings): BrewLayoutSettings {
  const present = new Set([...layout.main, ...layout.detail, ...layout.hidden])
  const missing = ALL_BREW_BLOCKS.filter(id => !present.has(id))
  return missing.length > 0 ? { ...layout, detail: [...layout.detail, ...missing] } : layout
}

export function loadBrewLayout(): BrewLayoutSettings {
  try {
    const raw = localStorage.getItem(BREW_LAYOUT_KEY)
    if (raw) return withMissingBlocks(JSON.parse(raw) as BrewLayoutSettings)
  } catch { /* ignore */ }
  return withMissingBlocks({
    main:   [...DEFAULT_BREW_LAYOUT.main],
    detail: [...DEFAULT_BREW_LAYOUT.detail],
    hidden: [],
  })
}

export function saveBrewLayout(layout: BrewLayoutSettings): void {
  localStorage.setItem(BREW_LAYOUT_KEY, JSON.stringify(layout))
}

// ─── Image resize ─────────────────────────────────────────────────────────────

const MAX_PHOTO_FILE_SIZE = 20 * 1024 * 1024 // 20MB

// format='webp' は WebP で書き出し、書き出せない環境（canvas が WebP を返さない）では JPEG に戻す
export function resizeImage(file: File, maxPx = 800, format: 'jpeg' | 'webp' = 'jpeg'): Promise<string> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('画像ファイルを選択してください'))
  }
  if (file.size > MAX_PHOTO_FILE_SIZE) {
    return Promise.reject(new Error('ファイルサイズが大きすぎます（最大20MB）'))
  }
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height))
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
      if (format === 'webp') {
        const webp = canvas.toDataURL('image/webp', 0.82)
        if (webp.startsWith('data:image/webp')) { resolve(webp); return }
      }
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('画像の読み込みに失敗しました')) }
    img.src = url
  })
}
