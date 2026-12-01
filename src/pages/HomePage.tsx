import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import RecordDisk from '../components/brew/RecordDisk'
import StarRating from '../components/brew/StarRating'
import CuppingSliders from '../components/brew/CuppingSliders'
import FlavorChips from '../components/brew/FlavorChips'
import SaveAnimation from '../components/brew/SaveAnimation'
import QuickBrewSheet from '../components/brew/QuickBrewSheet'
import TastingSheet from '../components/home/TastingSheet'
import { toTastingBrew, type TastingInput } from '../components/home/tastingRecord'
import EmptyState from '../components/EmptyState'
import HomeHero from '../components/home/HomeHero'
import TodayStats from '../components/home/TodayStats'
import RecentJackets from '../components/home/RecentJackets'
import type { RecentJacketItem } from '../components/home/RecentJackets'
import { jacketColor } from '../components/library/jacketColor'
import { calcPassport } from '../components/passport/passportStats'
import type { QuickPreset, QuickSaveInput } from '../components/brew/QuickBrewSheet'
import { buildQuickPresets } from '../components/brew/quickPresets'
import { useToast } from '../components/Toast'
import { getAllBrews, getAllBeans, getAllCafeVisits, getAllEquipment, getAllCaffeineIntakes, getAllRecipes, putBrew, putCafeVisit, deleteBrew, getBrewCount, getSleepLog, putSleepLog, putBean } from '../db'
import type { Brew, Bean, CafeVisit, Equipment, CuppingScores, RoastLevel } from '../db'
import {
  formatBrewDateShort, ROAST_LEVEL_LABELS, CAFE_DRINK_TYPE_LABELS, CAFE_DRINK_SIZE_LABELS,
  EQUIPMENT_TYPE_LABELS, daysSinceRoast, getBrewEquipmentIds,
  getBackupReminder, snoozeBackupReminder, countUnbackedRecords,
  hasSeenBackupIntro, markBackupIntroSeen, loadLastExportAt, exportBackup,
  calcResidualCaffeine, calcStreakDays, isSameLocalDay, calcCuppingAverage, calcFrequentFlavors,
  newId, nowISO, estimateCaffeine, estimateCafeCaffeine, calcRatio, loadSettings, localDateKey,
  predictBedtimeResidual, DRIP_BAG_DOSE_G,
  withSaveTimeout, saveErrorMessage, crossedEmpty,
  lastConditionBrew, countsForTaste, brewDisplayName, isTastingOnly, currentBagId,
} from '../db'
import {
  CupIcon, CafeIcon, TrophyIcon, CameraIcon, DownloadIcon, MoonIcon,
} from '../components/icons'

// ─── 型定義 ──────────────────────────────────────────────────────────────────

type RecentItem =
  | { kind: 'brew'; brew: Brew; bean?: Bean }
  | { kind: 'cafe'; visit: CafeVisit }

type FeaturedItem =
  | { type: 'equipment'; id: string }
  | { type: 'photo'; dataUrl: string; caption: string }

// ─── ランキング計算 ───────────────────────────────────────────────────────────

function calcBestDrink(
  brews: Brew[],
  beanMap: Map<string, Bean>,
  visits: CafeVisit[],
): { name: string; rating: number; count: number } | null {
  const monthStart = new Date()
  monthStart.setDate(1)
  monthStart.setHours(0, 0, 0, 0)

  const entries: { name: string; rating: number }[] = []

  for (const b of brews) {
    // 不明（何を飲んだか分からない感想）はベストに入れない
    if (!b.rating || !countsForTaste(b) || new Date(b.brewedAt) < monthStart) continue
    const name = brewDisplayName(b, b.beanId ? beanMap.get(b.beanId) : undefined)
    entries.push({ name, rating: b.rating })
  }

  for (const v of visits) {
    if (!v.rating || new Date(v.visitedAt) < monthStart) continue
    const name = v.drinkName
      ?? (v.drinkType ? CAFE_DRINK_TYPE_LABELS[v.drinkType] : v.cafeName)
    entries.push({ name, rating: v.rating })
  }

  if (entries.length === 0) return null

  const maxRating = Math.max(...entries.map(e => e.rating))
  const counts = new Map<string, number>()
  for (const e of entries.filter(e => e.rating === maxRating)) {
    counts.set(e.name, (counts.get(e.name) ?? 0) + 1)
  }

  let bestName = ''
  let bestCount = 0
  for (const [name, count] of counts) {
    if (count > bestCount) { bestName = name; bestCount = count }
  }

  return bestName ? { name: bestName, rating: maxRating, count: bestCount } : null
}

function calcTopCafe(
  visits: CafeVisit[],
): { name: string; count: number } | null {
  const monthStart = new Date()
  monthStart.setDate(1)
  monthStart.setHours(0, 0, 0, 0)

  const counts = new Map<string, number>()
  for (const v of visits) {
    if (new Date(v.visitedAt) < monthStart) continue
    counts.set(v.cafeName, (counts.get(v.cafeName) ?? 0) + 1)
  }

  let topName = ''
  let topCount = 0
  for (const [name, count] of counts) {
    if (count > topCount) { topName = name; topCount = count }
  }

  return topName ? { name: topName, count: topCount } : null
}

// ─── あの日の一杯（1年前の同日±3日） ─────────────────────────────────────────

type OnThisDayItem = { item: RecentItem; label: string }

function findOnThisDay(
  brews: Brew[],
  beanMap: Map<string, Bean>,
  visits: CafeVisit[],
  now: Date,
): OnThisDayItem | null {
  // 当日を最優先に、近い順で±3日まで探す
  for (const offset of [0, -1, 1, -2, 2, -3, 3]) {
    const target = new Date(now)
    target.setFullYear(target.getFullYear() - 1)
    target.setDate(target.getDate() + offset)

    const candidates: RecentItem[] = [
      ...brews
        .filter(b => isSameLocalDay(b.brewedAt, target))
        .map(b => ({
          kind: 'brew' as const,
          brew: b,
          bean: b.beanId ? beanMap.get(b.beanId) : undefined,
        })),
      ...visits
        .filter(v => isSameLocalDay(v.visitedAt, target))
        .map(v => ({ kind: 'cafe' as const, visit: v })),
    ]
    if (candidates.length === 0) continue

    // 同日に複数あればランキングと同じ3段ソート（星 → cuppingAverage → 日時）でベストを選ぶ
    candidates.sort((a, b) => {
      const ra = a.kind === 'brew' ? a.brew : a.visit
      const rb = b.kind === 'brew' ? b.brew : b.visit
      const da = a.kind === 'brew' ? a.brew.brewedAt : a.visit.visitedAt
      const db = b.kind === 'brew' ? b.brew.brewedAt : b.visit.visitedAt
      return (rb.rating ?? 0) - (ra.rating ?? 0)
        || (rb.cuppingAverage ?? 0) - (ra.cuppingAverage ?? 0)
        || db.localeCompare(da)
    })
    return {
      item: candidates[0],
      label: offset === 0 ? '1年前の今日' : '1年前のいまごろ',
    }
  }
  return null
}

// ─── 画像リサイズ ─────────────────────────────────────────────────────────────

async function resizeImage(file: File, maxPx = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.75))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('読み込み失敗')) }
    img.src = url
  })
}

// ─── localStorage ────────────────────────────────────────────────────────────

const FEATURED_BEAN_KEY = 'megroove-featured-bean-id'
const FEATURED_ITEM_KEY = 'megroove-featured-item'
const SLEEP_PROMPT_KEY = 'megroove-sleep-prompt-date' // 朝ポップアップを当日出したか
const SLEEP_SNOOZE_KEY = 'megroove-sleep-snooze-date' // ポップアップで「あとで」を選んだ日（その日はカードを残す）
const SLEEP_CHOICES = [{ v: 3, l: 'よく眠れた' }, { v: 2, l: 'ふつう' }, { v: 1, l: 'あまり' }]

function loadFeaturedBeanId(): string | null {
  return localStorage.getItem(FEATURED_BEAN_KEY)
}
function saveFeaturedBeanIdToLS(id: string | null) {
  if (id) localStorage.setItem(FEATURED_BEAN_KEY, id)
  else localStorage.removeItem(FEATURED_BEAN_KEY)
}
function loadFeaturedItem(): FeaturedItem | null {
  try {
    const raw = localStorage.getItem(FEATURED_ITEM_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}
function saveFeaturedItemToLS(item: FeaturedItem | null) {
  if (item) localStorage.setItem(FEATURED_ITEM_KEY, JSON.stringify(item))
  else localStorage.removeItem(FEATURED_ITEM_KEY)
}

// ─── 挨拶 ────────────────────────────────────────────────────────────────────

function greetingByHour(hour: number): string {
  if (hour >= 5 && hour < 11) return 'おはようございます。今日の一杯を記録しよう'
  if (hour >= 11 && hour < 17) return 'こんにちは。午後の一杯を記録しよう'
  return 'こんばんは。今日の一杯を振り返ろう'
}

// ─── サブコンポーネント ───────────────────────────────────────────────────────

function StarDisplay({ rating }: { rating?: number }) {
  if (!rating) return null
  return (
    <span className="text-[#CE9C68] text-xs tracking-tight">
      {'★'.repeat(rating)}{'☆'.repeat(5 - rating)}
    </span>
  )
}

// ─── ページ本体 ───────────────────────────────────────────────────────────────

export default function HomePage() {
  const navigate = useNavigate()

  const [recent, setRecent] = useState<RecentItem[]>([])
  const [beans, setBeans] = useState<Bean[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [bestDrink, setBestDrink] = useState<{ name: string; rating: number; count: number } | null>(null)
  const [topCafe, setTopCafe] = useState<{ name: string; count: number } | null>(null)
  const [dbError, setDbError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [hasRecords, setHasRecords] = useState(true) // 初期は true（新規CTAの一瞬のちらつき防止）。読込後に確定
  const [backupReminder, setBackupReminder] = useState<string | null>(null)
  const [showBackupIntro, setShowBackupIntro] = useState(false)
  const [quickExporting, setQuickExporting] = useState(false)
  const [todayStats, setTodayStats] = useState<{ cups: number; residualMg: number; streak: number } | null>(null)
  // 産地パスポートの進捗。ホームには1行だけ出す（「あと少し」が目に入ることが狙い）
  const [passportProgress, setPassportProgress] = useState<{ visited: number; total: number } | null>(null)
  const [onThisDay, setOnThisDay] = useState<OnThisDayItem | null>(null)

  // 「前回と同じ一杯」クイック記録
  const showToast = useToast()
  const [lastBrew, setLastBrew] = useState<{ brew: Brew; bean?: Bean } | null>(null)
  const [showQuickSheet, setShowQuickSheet] = useState(false)
  const [quickPresets, setQuickPresets] = useState<QuickPreset[]>([])
  const [quickSaving, setQuickSaving] = useState(false)
  const [showQuickAnim, setShowQuickAnim] = useState(false)
  const [quickSavedRated, setQuickSavedRated] = useState(true) // 演出の出し分け（星ありはフル）
  // 直前に保存した1件（トーストの「取り消す」対象）。取り消し済みの id は二重実行しない
  const [lastQuickSaved, setLastQuickSaved] = useState<
    { id: string; label: string; roastLevel?: RoastLevel; emptiedBean?: Bean } | null
  >(null)
  const undoneRef = useRef<Set<string>>(new Set())
  const [savedBrewCount, setSavedBrewCount] = useState(0)
  const [recentIntakes, setRecentIntakes] = useState<{ caffeineAmount: number; brewedAt: string }[]>([])

  // 「飲んだ感想を残す」（条件を持たない記録）。豆は直近の記録の豆（今の袋）を最初から選んでおく
  const [showTastingSheet, setShowTastingSheet] = useState(false)
  const [tastingSaving, setTastingSaving] = useState(false)
  const [tastingDefaultBeanId, setTastingDefaultBeanId] = useState<string | undefined>()

  // 「針を落とす一杯」= 評価待ち（未評価のブリュー）に後から星をつける
  const [pendingBrews, setPendingBrews] = useState<{ brew: Brew; bean?: Bean }[]>([])
  const [showRateSheet, setShowRateSheet] = useState(false)
  const [rateValue, setRateValue] = useState(0)
  const [rateSaving, setRateSaving] = useState(false)
  const [showRateAnim, setShowRateAnim] = useState(false)
  // 星だけでさっと付けたい人のため、フレーバー・カッピングは折りたたみ（既定は閉じ）
  const [showRateDetail, setShowRateDetail] = useState(false)
  const [rateFlavors, setRateFlavors] = useState<string[]>([])
  const [rateCupping, setRateCupping] = useState<CuppingScores>({})
  const [frequentFlavors, setFrequentFlavors] = useState<string[]>([])

  // 睡眠の朝プロンプト。ポップアップ（午前・1日1回）＋「あとで」後のホームカード（その日は残す）
  const [showSleepModal, setShowSleepModal] = useState(false)
  const [showSleepCard, setShowSleepCard] = useState(false)

  // 「また、あのカフェの一杯」クイック記録（カフェ版）
  const [lastVisit, setLastVisit] = useState<CafeVisit | null>(null)
  const [showCafeQuickSheet, setShowCafeQuickSheet] = useState(false)
  const [cafeQuickRating, setCafeQuickRating] = useState(0)
  const [cafeQuickSaving, setCafeQuickSaving] = useState(false)

  // Featured 選択（localStorage から復元）
  const [featuredBeanId, setFeaturedBeanId] = useState<string | null>(loadFeaturedBeanId)
  const [featuredItem, setFeaturedItem] = useState<FeaturedItem | null>(loadFeaturedItem)

  // モーダル状態
  const [showBeanPicker, setShowBeanPicker] = useState(false)
  const [showItemPicker, setShowItemPicker] = useState(false)
  const [itemPickerTab, setItemPickerTab] = useState<'equipment' | 'photo'>('equipment')
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [photoCaption, setPhotoCaption] = useState('')
  const photoInputRef = useRef<HTMLInputElement>(null)

  const updateFeaturedBeanId = (id: string | null) => {
    saveFeaturedBeanIdToLS(id)
    setFeaturedBeanId(id)
  }

  const updateFeaturedItem = (item: FeaturedItem | null) => {
    saveFeaturedItemToLS(item)
    setFeaturedItem(item)
  }

  const loadHome = useCallback(() => {
    Promise.all([getAllBrews(), getAllBeans(), getAllCafeVisits(), getAllEquipment(), getAllCaffeineIntakes(), getAllRecipes()]).then(
      ([brews, beansList, visits, eqs, otherIntakes, recipesList]) => {
        setBeans(beansList)
        setEquipment(eqs)

        const beanMap = new Map(beansList.map(b => [b.id, b]))

        // クイック記録用の前回ブリュー（感想だけの記録は条件が無いので飛ばす）
        const last = lastConditionBrew(brews)
        setLastBrew(last
          ? { brew: last, bean: last.beanId ? beanMap.get(last.beanId) : undefined }
          : null)

        // 感想シートの初期の豆: 直近で豆のある記録（感想だけの記録も含む）を、今の袋に付け替えて使う
        const lastWithBean = [...brews].reverse().find(b => b.beanId)
        setTastingDefaultBeanId(currentBagId(lastWithBean?.beanId, beansList))

        // 産地パスポートの進捗（出会った国がゼロのうちは出さない）
        const passport = calcPassport(brews, beansList, visits)
        setPassportProgress(
          passport.visitedCount > 0
            ? { visited: passport.visitedCount, total: passport.totalCountries }
            : null,
        )

        // クイック記録のプリセット（前回と同じ ＋ よく使うレシピ上位2）
        setQuickPresets(buildQuickPresets(brews, recipesList, beansList))

        // カフェ版クイック記録用の前回来店（ブリュー版と同じ「最後の1件」）
        setLastVisit(visits.at(-1) ?? null)

        // 評価待ち（未評価）のブリュー。新しい順。針を落とすと集計へ自動反映（未評価は元々除外済み）
        setPendingBrews(
          [...brews].reverse()
            .filter(b => !b.rating && !isTastingOnly(b))
            .map(b => ({ brew: b, bean: b.beanId ? beanMap.get(b.beanId) : undefined })),
        )
        // 後付け評価のフレーバー候補（記録画面と同じ頻度順の「よく使う」行）
        setFrequentFlavors(calcFrequentFlavors([...brews, ...visits]))

        // 最近の記録（ブリュー＋カフェ混合、新しい順5件）
        const brewItems: RecentItem[] = [...brews].reverse().slice(0, 5).map(b => ({
          kind: 'brew' as const,
          brew: b,
          bean: b.beanId ? beanMap.get(b.beanId) : undefined,
        }))
        const cafeItems: RecentItem[] = [...visits].reverse().slice(0, 5).map(v => ({
          kind: 'cafe' as const,
          visit: v,
        }))
        const merged = [...brewItems, ...cafeItems].sort((a, b) => {
          const ta = a.kind === 'brew' ? a.brew.brewedAt : a.visit.visitedAt
          const tb = b.kind === 'brew' ? b.brew.brewedAt : b.visit.visitedAt
          return tb.localeCompare(ta)
        })
        setRecent(merged.slice(0, 5))

        // ランキング計算
        setBestDrink(calcBestDrink(brews, beanMap, visits))
        setTopCafe(calcTopCafe(visits))

        // あの日の一杯
        setOnThisDay(findOnThisDay(brews, beanMap, visits, new Date()))

        // バックアップリマインダー（記録10件以上・未エクスポート or 30日超過 or 未バックアップ20件以上）
        const totalCount = brews.length + visits.length
        const unbacked = countUnbackedRecords([...brews, ...visits])
        const reminder = getBackupReminder(totalCount, unbacked)
        setBackupReminder(reminder)

        // バックアップの仕組み周知カード（最初の記録〜9件の間に一度だけ。
        // リマインダーが出るときは重ねない。エクスポート済みの人は仕組みを知っている）
        setShowBackupIntro(
          !reminder && totalCount >= 1 && totalCount < 10 &&
          !loadLastExportAt() && !hasSeenBackupIntro()
        )

        // 今日のサマリ（杯数・カフェイン残留量・連続記録日数）
        const now = new Date()
        const cutoff = now.getTime() - 24 * 60 * 60 * 1000
        const intakes = [
          ...brews
            .filter(b => b.caffeineAmount != null && new Date(b.brewedAt).getTime() > cutoff)
            .map(b => ({ caffeineAmount: b.caffeineAmount!, brewedAt: b.brewedAt })),
          ...visits
            .filter(v => v.caffeineAmount != null && new Date(v.visitedAt).getTime() > cutoff)
            .map(v => ({ caffeineAmount: v.caffeineAmount!, brewedAt: v.visitedAt })),
          // コーヒー以外のカフェイン飲料も残留量・就寝時予測に合算（杯数・連続記録には含めない）
          ...otherIntakes
            .filter(o => new Date(o.consumedAt).getTime() > cutoff)
            .map(o => ({ caffeineAmount: o.caffeineAmount, brewedAt: o.consumedAt })),
        ]
        setRecentIntakes(intakes)
        setTodayStats({
          cups:
            brews.filter(b => isSameLocalDay(b.brewedAt, now)).length +
            visits.filter(v => isSameLocalDay(v.visitedAt, now)).length,
          residualMg: Math.round(calcResidualCaffeine(intakes, now)),
          streak: calcStreakDays([
            ...brews.map(b => b.brewedAt),
            ...visits.map(v => v.visitedAt),
          ]),
        })
        setHasRecords(brews.length > 0 || visits.length > 0)
        setLoading(false)
      },
    ).catch(() => { setDbError(true); setLoading(false) })
  }, [])

  useEffect(() => { loadHome() }, [loadHome])

  // 睡眠の朝プロンプト。機能ON・今朝未記録が前提。
  //  - 「あとで」を選んだ日は、その日ホームに静かなカードを残す（時間帯問わず・リロードでも表示）。
  //  - それ以外は、午前中(5〜11時台) × 当日ポップアップ未表示 のとき1回だけポップアップを出す。
  useEffect(() => {
    const s = loadSettings()
    if (!s.sleepTrackingEnabled) return
    const nowD = new Date()
    const today = localDateKey(nowD)
    getSleepLog(today).then(existing => {
      if (existing) return // 今朝は記録済み → 何も出さない
      if (localStorage.getItem(SLEEP_SNOOZE_KEY) === today) {
        setShowSleepCard(true) // 「あとで」済み → その日はカードで受ける
        return
      }
      const hour = nowD.getHours()
      if (hour < 5 || hour >= 12) return          // ポップアップは午前中のみ
      if (localStorage.getItem(SLEEP_PROMPT_KEY) === today) return // 1日1回（2回目起動では出さない）
      setShowSleepModal(true)
      localStorage.setItem(SLEEP_PROMPT_KEY, today)
    }).catch(() => {})
  }, [])

  const handleSleepRate = async (rating: number) => {
    try {
      await withSaveTimeout(putSleepLog({ date: localDateKey(new Date()), rating, createdAt: nowISO() }))
      setShowSleepModal(false)
      setShowSleepCard(false)
      showToast('睡眠を記録しました', { type: 'success' })
    } catch (e) {
      console.error('[megroove] 睡眠の記録に失敗しました:', e)
      showToast(saveErrorMessage(e), { type: 'error' })
    }
  }

  // ポップアップで「あとで」: ポップアップは閉じ、その日はホームにカードを残す
  const handleSleepLater = () => {
    localStorage.setItem(SLEEP_SNOOZE_KEY, localDateKey(new Date()))
    setShowSleepModal(false)
    setShowSleepCard(true)
  }

  // クイック記録の保存: プリセット（= 過去の記録）の条件をコピーし、
  // 「今日だけ変えたところ」だけ差し替える。評価は任意（未入力なら評価待ちに入る）
  const handleQuickSave = async (input: QuickSaveInput) => {
    if (quickSaving) return
    setQuickSaving(true)
    try {
      const b = input.preset.brew
      // 豆は付け替え済みの beanId を使う（コピー元が飲み切った袋を指していることがある）
      const beanId = input.preset.beanId
      const bean = input.preset.bean
      const isDripBag = b.method === 'drip_bag'
      // 不正値を保存しない: シート側でクランプ済みの値だけを採用する
      const doseG  = isDripBag ? undefined : input.doseG
      const grind  = isDripBag ? undefined : input.grindSize
      // カフェインは変更後の粉量で推定し直す（ドリップバッグは代表量）
      const caffeineAmount = isDripBag
        ? estimateCaffeine(DRIP_BAG_DOSE_G, bean?.decaf)
        : doseG != null
          ? estimateCaffeine(doseG, bean?.decaf)
          : b.caffeineAmount
      const count = await getBrewCount()
      // この一杯で残量が尽きるか（保存前の記録で判定する）。尽きたら演出のあと飲み切りを提案する
      const emptied = bean && !isDripBag && crossedEmpty(bean, await getAllBrews(), doseG) ? bean : undefined
      const id = newId()
      await withSaveTimeout(putBrew({
        id,
        createdAt: nowISO(),
        brewedAt: nowISO(),
        method: b.method,
        beanId,
        recipeId: b.recipeId,
        doseG,
        waterG: input.waterG,
        grindSize: grind,
        tempC: input.tempC,
        equipmentIds: getBrewEquipmentIds(b),
        totalTimeSec: b.totalTimeSec,
        pourCount: b.pourCount,
        rating: input.rating || undefined,
        flavors: b.flavors,
        drinkStyle: b.drinkStyle,
        water: b.water,
        cupping: {},
        caffeineAmount,
      }))
      const amounts = [doseG != null ? `${doseG}g` : null, input.waterG != null ? `${input.waterG}g` : null]
        .filter(Boolean).join('／')
      setLastQuickSaved({
        id,
        label: [bean?.name ?? (isDripBag ? '銘柄なし' : 'ホームブリュー'), amounts].filter(Boolean).join('、'),
        roastLevel: bean?.roastLevel,
        emptiedBean: emptied,
      })
      setSavedBrewCount(count + 1)
      setQuickSavedRated(input.rating > 0)
      setQuickSaving(false)
      setShowQuickSheet(false)
      setShowQuickAnim(true)
    } catch (e) {
      console.error('[megroove] クイック記録の保存に失敗しました:', e)
      setQuickSaving(false)
      showToast(saveErrorMessage(e), { type: 'error' })
    }
  }

  // 感想だけの記録を保存する。演出・取り消し付きトーストはクイック記録と共通の流れに乗せる
  const handleTastingSave = async (input: TastingInput) => {
    if (tastingSaving) return
    setTastingSaving(true)
    try {
      const count = await getBrewCount()
      const brew = toTastingBrew(input)
      await withSaveTimeout(putBrew(brew))
      // シートで新しく足した豆はホームの一覧にまだ無いので、入力に載ってきた名前を使う
      setLastQuickSaved({
        id: brew.id,
        label: brewDisplayName(brew, input.bean?.name ? { name: input.bean.name } : undefined),
        roastLevel: input.bean?.roastLevel,
      })
      setSavedBrewCount(count + 1)
      setQuickSavedRated(true)
      setTastingSaving(false)
      setShowTastingSheet(false)
      setShowQuickAnim(true)
    } catch (e) {
      console.error('[megroove] 感想の保存に失敗しました:', e)
      setTastingSaving(false)
      showToast(saveErrorMessage(e), { type: 'error' })
    }
  }

  // 直前のクイック記録を取り消す。自分が保存した1件だけを対象にし、二重実行しない
  const handleQuickUndo = useCallback(async (id: string) => {
    if (undoneRef.current.has(id)) return
    undoneRef.current.add(id)
    try {
      await deleteBrew(id)
      setLastQuickSaved(null)
      loadHome()
      showToast('記録を取り消しました', { type: 'info' })
    } catch {
      undoneRef.current.delete(id)
      showToast('取り消しに失敗しました', { type: 'error' })
    }
  }, [loadHome, showToast])

  // 演出が終わってから「記録しました・取り消す」を出す（演出と重ねて騒がしくしない）
  const handleQuickAnimDone = useCallback(() => {
    setShowQuickAnim(false)
    loadHome()
    if (!lastQuickSaved) return
    const { id, label, emptiedBean } = lastQuickSaved
    showToast(`記録しました · ${label}`, {
      type: 'success',
      action: { label: '取り消す', onClick: () => { void handleQuickUndo(id) } },
    })
    if (emptiedBean) {
      showToast(`「${emptiedBean.name}」の残量が0になりました`, {
        durationMs: 8000,
        action: {
          label: '飲み切りにする',
          onClick: () => {
            putBean({ ...emptiedBean, finishedAt: nowISO() })
              .then(() => { loadHome(); showToast('飲み切りにしました。ストックから戻せます', { type: 'success' }) })
              .catch(e => showToast(saveErrorMessage(e), { type: 'error' }))
          },
        },
      })
    }
  }, [loadHome, lastQuickSaved, showToast, handleQuickUndo])

  // 針を落とす: 評価待ちの一杯（最新）に星をつけて再生する
  const latestPending = pendingBrews[0]

  const handleRateSave = async () => {
    if (!latestPending || !rateValue || rateSaving) return
    setRateSaving(true)
    try {
      await withSaveTimeout(putBrew({
        ...latestPending.brew,
        rating: rateValue,
        flavors: rateFlavors,
        cupping: rateCupping,
        cuppingAverage: calcCuppingAverage(rateCupping),
      }))
      setRateSaving(false)
      setShowRateSheet(false)
      setShowRateAnim(true) // 針を落とすフル演出
    } catch (e) {
      console.error('[megroove] 評価の保存に失敗しました:', e)
      setRateSaving(false)
      showToast(saveErrorMessage(e), { type: 'error' })
    }
  }

  const handleRateAnimDone = useCallback(() => {
    setShowRateAnim(false)
    loadHome()
  }, [loadHome])

  // カフェ版クイック保存: 「過去の記録から始める」（fillFromVisit）と同じ範囲をコピーする
  // （評価・カッピング・メモ・シーン・写真はこの一杯固有のためコピーしない）
  const handleCafeQuickSave = async () => {
    if (!lastVisit || cafeQuickSaving) return
    setCafeQuickSaving(true)
    try {
      const v = lastVisit
      await withSaveTimeout(putCafeVisit({
        id: newId(),
        createdAt: nowISO(),
        visitedAt: nowISO(),
        cafeName: v.cafeName,
        drinkName: v.drinkName,
        drinkType: v.drinkType,
        size: v.size,
        beanOrigin: v.beanOrigin,
        rating: cafeQuickRating || undefined,
        flavors: v.flavors,
        decaf: v.decaf,
        drinkStyle: v.drinkStyle,
        cupping: {},
        caffeineAmount: estimateCafeCaffeine(v.drinkType, v.size, v.decaf),
        price: v.price,
      }))
      setCafeQuickSaving(false)
      setShowCafeQuickSheet(false)
      showToast('カフェの一杯を記録しました', { type: 'success' })
      loadHome()
    } catch (e) {
      console.error('[megroove] カフェのクイック記録に失敗しました:', e)
      setCafeQuickSaving(false)
      showToast(saveErrorMessage(e), { type: 'error' })
    }
  }

  // カフェ版の就寝時予測（ドリンク種別×サイズの推定カフェインで計算）。
  // ブリューのクイック記録側はシート内で同じ関数を使う（計算を重複させない）
  const cafeQuickPrediction = useMemo(() => {
    if (!showCafeQuickSheet || !lastVisit) return null
    const mg0 = estimateCafeCaffeine(lastVisit.drinkType, lastVisit.size, lastVisit.decaf)
    return predictBedtimeResidual(recentIntakes, mg0 ?? null, loadSettings())
  }, [showCafeQuickSheet, lastVisit, recentIntakes])

  const featuredBean = beans.find(b => b.id === featuredBeanId)
  const featuredEquipment =
    featuredItem?.type === 'equipment' ? equipment.find(e => e.id === featuredItem.id) : null

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    try {
      const dataUrl = await resizeImage(file)
      setPhotoPreview(dataUrl)
    } catch { /* ignore */ }
  }

  const handleSavePhoto = () => {
    if (!photoPreview) return
    updateFeaturedItem({ type: 'photo', dataUrl: photoPreview, caption: photoCaption.trim() })
    setShowItemPicker(false)
    setPhotoPreview(null)
    setPhotoCaption('')
  }

  const openItemPicker = () => {
    setItemPickerTab('equipment')
    setPhotoPreview(null)
    setPhotoCaption(featuredItem?.type === 'photo' ? featuredItem.caption : '')
    setShowItemPicker(true)
  }

  const hasRanking = bestDrink !== null || topCafe !== null

  // 年末年始（12〜1月）だけ「1年を振り返る」導線を出す。ふだんは分析タブから入る
  const showYearBanner = (() => {
    const m = new Date().getMonth() // 0=1月
    return hasRecords && (m === 11 || m === 0)
  })()
  // 1月は「前の年」のまとめを見たいはず
  const yearToLookBack = new Date().getMonth() === 0
    ? new Date().getFullYear() - 1
    : new Date().getFullYear()

  // 「最近の一枚」用。棚（ライブラリ）と同じ色の導き方をそのまま使う
  const recentJackets: RecentJacketItem[] = recent.slice(0, 4).map(item =>
    item.kind === 'brew'
      ? {
          id: item.brew.id,
          photoUrl: item.brew.photoDataUrl,
          color: jacketColor(item.bean?.origin || item.bean?.name, item.bean?.roastLevel),
          rating: item.brew.rating,
          dateLabel: formatBrewDateShort(item.brew.brewedAt),
          onClick: () => navigate(`/library/${item.brew.id}`),
        }
      : {
          id: item.visit.id,
          photoUrl: item.visit.photoDataUrl,
          color: jacketColor(item.visit.beanOrigin || item.visit.cafeName),
          rating: item.visit.rating,
          dateLabel: formatBrewDateShort(item.visit.visitedAt),
          onClick: () => navigate(`/cafe/${item.visit.id}`),
        },
  )

  return (
    <div className="flex flex-col flex-1 px-4 py-5 gap-4 overflow-y-auto">

      {dbError && (
        <div className="bg-[#3e1a0a] border border-[#993C1D]/40 rounded-xl px-4 py-3 text-sm text-[#CE9C68]">
          データの読み込みに失敗しました。ブラウザを再読み込みしてください。
        </div>
      )}

      <HomeHero
        greeting={greetingByHour(new Date().getHours())}
        hasRecords={hasRecords}
        onBrew={() => navigate('/brew')}
        onCafe={() => navigate('/cafe')}
        onTaste={() => setShowTastingSheet(true)}
        onSettings={() => navigate('/settings')}
      />

      {/* いつもの一杯（クイック記録） */}
      {quickPresets.length > 0 && lastBrew && (
        <button
          type="button"
          onClick={() => setShowQuickSheet(true)}
          className="w-full min-h-11 bg-[#2E2018] rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 active:opacity-80"
        >
          <span className="text-sm text-[#CE9C68] font-medium shrink-0">いつもの一杯</span>
          <span className="text-xs text-[#A8916F] truncate">
            {lastBrew.bean?.name ?? 'ホームブリュー'}
            {lastBrew.brew.doseG != null && lastBrew.brew.waterG != null
              ? ` · ${lastBrew.brew.doseG}g / ${lastBrew.brew.waterG}g`
              : ''}
          </span>
        </button>
      )}

      {/* 「また、あのカフェの一杯」と「針を落とす一杯」は条件付きの補助動線。
          縦に積むと主動線（いつもの一杯）が押し下がるので、1行に並べて高さを半分にする */}
      {(lastVisit || latestPending) && (
        <div className="grid grid-cols-2 gap-2">
          {lastVisit && (
            <button
              type="button"
              onClick={() => { setCafeQuickRating(0); setShowCafeQuickSheet(true) }}
              className={`${latestPending ? '' : 'col-span-2'} min-h-11 bg-[#2E2018] rounded-xl px-3 py-2 flex flex-col items-start justify-center gap-0.5 active:opacity-80`}
            >
              <span className="text-xs text-[#CE9C68] font-medium">また、あのカフェの一杯</span>
              <span className="text-[11px] text-[#A8916F] truncate max-w-full">
                {lastVisit.cafeName}
                {lastVisit.drinkName
                  ? ` · ${lastVisit.drinkName}`
                  : lastVisit.drinkType
                    ? ` · ${CAFE_DRINK_TYPE_LABELS[lastVisit.drinkType]}`
                    : ''}
              </span>
            </button>
          )}

          {latestPending && (
            <button
              type="button"
              onClick={() => {
                // 既存値（条件のみ保存なら空）を引き継いで開く。フォールドは既定で閉じる
                setRateValue(0)
                setShowRateDetail(false)
                setRateFlavors(latestPending.brew.flavors ?? [])
                setRateCupping(latestPending.brew.cupping ?? {})
                setShowRateSheet(true)
              }}
              className={`${lastVisit ? '' : 'col-span-2'} min-h-11 bg-[#2E2018] rounded-xl px-3 py-2 flex flex-col items-start justify-center gap-0.5 active:opacity-80`}
            >
              <span className="text-xs text-[#CE9C68] font-medium">針を落とす一杯</span>
              <span className="text-[11px] text-[#A8916F] truncate max-w-full">
                {latestPending.bean?.name ?? 'ホームブリュー'} · {formatBrewDateShort(latestPending.brew.brewedAt)}
              </span>
            </button>
          )}
        </div>
      )}

      {/* 睡眠の朝カード（ポップアップで「あとで」を選んだ日の受け皿。その日ホームに残る・静かな見せ方） */}
      {showSleepCard && (
        <div className="bg-[#2E2018] rounded-xl p-4 flex flex-col gap-3">
          <p className="text-sm text-[#CE9C68] font-medium flex items-center gap-1.5">
            <MoonIcon size={15} /> 昨夜の眠りは？
          </p>
          <div className="flex gap-2">
            {SLEEP_CHOICES.map(({ v, l }) => (
              <button key={v} type="button" onClick={() => handleSleepRate(v)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-[#3e3020] text-[#CE9C68] active:opacity-80"
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 睡眠の朝ポップアップ（アプリ内ダイアログ。午前1回・「あとで」で閉じてカードに委ねる） */}
      {showSleepModal && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-6"
          onClick={handleSleepLater}
        >
          <div
            className="bg-[#2E2018] rounded-2xl w-full max-w-sm p-6 flex flex-col gap-5"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex flex-col items-center gap-2 text-center">
              <span className="text-[#CE9C68]"><MoonIcon size={32} strokeWidth={1.4} /></span>
              <p className="text-[#F7EFE6] text-lg font-semibold">昨夜の眠りは？</p>
              <p className="text-xs text-[#6b5a4a]">朝のワンタップで、カフェインとの傾向を見られます</p>
            </div>
            <div className="flex flex-col gap-2">
              {SLEEP_CHOICES.map(({ v, l }) => (
                <button key={v} type="button" onClick={() => handleSleepRate(v)}
                  className="w-full py-3 rounded-xl text-sm font-medium bg-[#3e3020] text-[#F7EFE6] active:opacity-80"
                >
                  {l}
                </button>
              ))}
            </div>
            <button type="button" onClick={handleSleepLater}
              className="text-sm text-[#6b5a4a] text-center active:opacity-70"
            >
              あとで
            </button>
          </div>
        </div>
      )}

      {/* 今日のサマリ（3枚のカードではなく1枚に3分割して余白を詰める） */}
      {loading ? (
        <div className="skeleton h-[72px]" />
      ) : todayStats && (
        <TodayStats
          cups={todayStats.cups}
          residualMg={todayStats.residualMg}
          streak={todayStats.streak}
          onCaffeine={() => navigate('/caffeine')}
        />
      )}

      {/* 1年の振り返り（年末年始だけ・静かに） */}
      {showYearBanner && (
        <button
          type="button"
          onClick={() => navigate('/year')}
          className="w-full bg-[#2E2018] rounded-xl px-4 py-3 flex items-center justify-between gap-3 active:opacity-80 text-left"
        >
          <div className="min-w-0">
            <p className="text-sm text-[#CE9C68] font-medium">{yearToLookBack}年のまとめ</p>
            <p className="text-xs text-[#A8916F] mt-0.5 truncate">1年の記録を1枚にまとめました</p>
          </div>
          <span className="text-[#CE9C68] text-sm shrink-0">→</span>
        </button>
      )}

      {/* 最近の一枚（ジャケットが増える楽しさを、棚を開く前に見せる） */}
      {hasRecords && (
        <RecentJackets items={recentJackets} onSeeAll={() => navigate('/library')} />
      )}

      {/* 産地パスポートの進捗（1行だけ。集めている実感を目に入れる） */}
      {passportProgress && (
        <button
          type="button"
          onClick={() => navigate('/passport')}
          className="w-full min-h-11 bg-[#2E2018] rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 active:opacity-80"
        >
          <span className="text-sm text-[#CE9C68] font-medium shrink-0">産地パスポート</span>
          <span className="flex items-center gap-2 min-w-0">
            <span className="w-20 h-1.5 rounded-full bg-[#1a0a05] overflow-hidden shrink-0">
              <span
                className="block h-full rounded-full bg-[#993C1D]"
                style={{ width: `${(passportProgress.visited / passportProgress.total) * 100}%` }}
              />
            </span>
            <span className="text-xs text-[#A8916F] tabular-nums shrink-0">
              {passportProgress.visited} / {passportProgress.total}
            </span>
          </span>
        </button>
      )}

      {/* バックアップリマインダー */}
      {backupReminder && (
        <div className="bg-[#2E2018] border border-[#CE9C68]/30 rounded-xl p-4 flex flex-col gap-3">
          <p className="text-sm text-[#CE9C68] leading-relaxed flex items-start gap-2">
            <DownloadIcon size={16} className="shrink-0 mt-0.5" />
            <span>{backupReminder}</span>
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={quickExporting}
              onClick={async () => {
                // その場で即エクスポート（設定へ遷移しない。バックアップを1タップで完了させる）
                setQuickExporting(true)
                try {
                  await exportBackup()
                  setBackupReminder(null)
                  showToast('バックアップを書き出しました', { type: 'success' })
                } catch {
                  showToast('エクスポートに失敗しました', { type: 'error' })
                } finally {
                  setQuickExporting(false)
                }
              }}
              className="flex-1 py-2 rounded-xl bg-[#993C1D] text-[#F7EFE6] text-sm font-semibold active:opacity-80 disabled:opacity-40"
            >
              {quickExporting ? '書き出し中...' : 'エクスポートする'}
            </button>
            <button
              type="button"
              onClick={() => { snoozeBackupReminder(); setBackupReminder(null) }}
              className="flex-1 py-2 rounded-xl bg-[#3e3020] text-[#6b5a4a] text-sm active:opacity-80"
            >
              あとで（7日間非表示）
            </button>
          </div>
        </div>
      )}

      {/* バックアップの仕組み周知（最初の記録後に一度だけ。「わかった」で二度と出ない） */}
      {showBackupIntro && (
        <div className="bg-[#2E2018] rounded-xl p-4 flex flex-col gap-2">
          <p className="text-sm text-[#CE9C68] leading-relaxed flex items-start gap-2">
            <DownloadIcon size={16} className="shrink-0 mt-0.5" />
            <span>記録はこの端末のブラウザ内だけに保存されます</span>
          </p>
          <p className="text-xs text-[#6b5a4a] leading-relaxed">
            ブラウザのデータ消去や端末の変更で記録が失われることがあります。
            設定の「データ管理」から、いつでもJSONファイルにバックアップできます。
          </p>
          <button
            type="button"
            onClick={() => { markBackupIntroSeen(); setShowBackupIntro(false) }}
            className="self-end px-4 py-1.5 rounded-xl bg-[#3e3020] text-[#CE9C68] text-sm active:opacity-80"
          >
            わかった
          </button>
        </div>
      )}

      {/* あの日の一杯（1年前の同日±3日に記録があるときだけ表示） */}
      {onThisDay && (() => {
        const it = onThisDay.item
        const record = it.kind === 'brew'
          ? {
              id: it.brew.id,
              to: `/library/${it.brew.id}`,
              name: brewDisplayName(it.brew, it.bean),
              sub: it.bean ? ROAST_LEVEL_LABELS[it.bean.roastLevel] : null,
              date: it.brew.brewedAt,
              rating: it.brew.rating,
              photo: it.brew.photoDataUrl,
              Icon: CupIcon,
            }
          : {
              id: it.visit.id,
              to: `/cafe/${it.visit.id}`,
              name: it.visit.cafeName,
              sub: it.visit.drinkName
                ?? (it.visit.drinkType ? CAFE_DRINK_TYPE_LABELS[it.visit.drinkType] : null),
              date: it.visit.visitedAt,
              rating: it.visit.rating,
              photo: it.visit.photoDataUrl,
              Icon: CafeIcon,
            }
        return (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#CE9C68] uppercase tracking-wider">{onThisDay.label}</p>
            <button
              type="button"
              onClick={() => navigate(record.to)}
              className="w-full bg-[#2E2018] rounded-xl p-3 text-left active:opacity-80 flex items-center gap-3"
            >
              {record.photo ? (
                <img src={record.photo} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-[#3e3020] flex items-center justify-center text-[#CE9C68] shrink-0">
                  <record.Icon size={22} />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[#F7EFE6] text-sm font-medium truncate">{record.name}</p>
                <p className="text-xs text-[#6b5a4a] mt-0.5 flex items-center gap-1">
                  <record.Icon size={12} className="shrink-0" />
                  {record.sub ? `${record.sub} · ` : ''}
                  {formatBrewDateShort(record.date)}
                </p>
              </div>
              <StarDisplay rating={record.rating} />
            </button>
          </div>
        )
      })()}

      {/* 今月のランキング */}
      {hasRanking && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-[#CE9C68] uppercase tracking-wider">今月のランキング</p>
          <div className="grid grid-cols-2 gap-3">
            {bestDrink && (
              <div className="bg-[#2E2018] rounded-xl p-3 flex flex-col">
                <p className="text-[10px] text-[#CE9C68] mb-1.5 flex items-center gap-1">
                  <TrophyIcon size={12} /> ベストドリンク
                </p>
                <p className="text-sm text-[#F7EFE6] font-semibold leading-snug line-clamp-2 flex-1">
                  {bestDrink.name}
                </p>
                <div className="mt-2">
                  <p className="text-xs text-[#CE9C68] tracking-tight">{'★'.repeat(bestDrink.rating)}</p>
                  {bestDrink.count > 1 && (
                    <p className="text-[10px] text-[#6b5a4a] mt-0.5">{bestDrink.count}回記録</p>
                  )}
                </div>
              </div>
            )}
            {topCafe && (
              <div className="bg-[#2E2018] rounded-xl p-3 flex flex-col">
                <p className="text-[10px] text-[#CE9C68] mb-1.5 flex items-center gap-1">
                  <CafeIcon size={12} /> よく行くカフェ
                </p>
                <p className="text-sm text-[#F7EFE6] font-semibold leading-snug line-clamp-2 flex-1">
                  {topCafe.name}
                </p>
                <p className="text-[10px] text-[#6b5a4a] mt-2">今月{topCafe.count}回</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 推しの豆（記録があるか、推しを設定済みのときだけ表示。初回は畳む） */}
      {(hasRecords || featuredBean) && (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-xs text-[#CE9C68] uppercase tracking-wider">推しの豆</p>
          {featuredBean && (
            <button type="button" onClick={() => setShowBeanPicker(true)}
              className="text-xs text-[#6b5a4a] active:opacity-60"
            >
              変更
            </button>
          )}
        </div>
        {featuredBean ? (
          <div className="bg-[#2E2018] rounded-xl p-4 flex gap-3 items-center">
            {featuredBean.photoDataUrl && (
              <img src={featuredBean.photoDataUrl} alt="" className="w-20 h-20 rounded-lg object-cover shrink-0 border border-[#3e3020] shadow-md" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[#F7EFE6] font-semibold truncate">{featuredBean.name}</p>
              <p className="text-xs text-[#CE9C68] mt-1">
                {ROAST_LEVEL_LABELS[featuredBean.roastLevel]}
                {featuredBean.origin ? ` · ${featuredBean.origin}` : ''}
                {featuredBean.farm ? ` / ${featuredBean.farm}` : ''}
              </p>
              {featuredBean.roastedAt && (
                <p className="text-xs text-[#6b5a4a] mt-0.5">
                  焙煎から {daysSinceRoast(featuredBean.roastedAt)} 日
                </p>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowBeanPicker(true)}
            className="w-full border border-dashed border-[#3e3020] rounded-xl p-5 flex flex-col items-center gap-1.5 text-[#4a3a2a] active:opacity-70"
          >
            <span className="text-2xl leading-none">＋</span>
            <span className="text-sm">推しの豆を飾る</span>
          </button>
        )}
      </div>
      )}

      {/* お気に入り（記録があるか、お気に入りを設定済みのときだけ表示。初回は畳む） */}
      {(hasRecords || featuredItem) && (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-xs text-[#CE9C68] uppercase tracking-wider">お気に入り</p>
          {featuredItem && (
            <button type="button" onClick={openItemPicker}
              className="text-xs text-[#6b5a4a] active:opacity-60"
            >
              変更
            </button>
          )}
        </div>
        {featuredItem?.type === 'photo' ? (
          <div className="rounded-xl overflow-hidden relative">
            <img
              src={featuredItem.dataUrl}
              alt="お気に入り"
              className="w-full object-cover"
              style={{ maxHeight: '200px' }}
            />
            {featuredItem.caption && (
              <div className="absolute bottom-0 left-0 right-0 bg-black/50 px-3 py-2">
                <p className="text-xs text-[#F7EFE6]">{featuredItem.caption}</p>
              </div>
            )}
          </div>
        ) : featuredItem?.type === 'equipment' && featuredEquipment ? (
          <div className="bg-[#2E2018] rounded-xl p-4 flex gap-3 items-center">
            {featuredEquipment.photoDataUrl && (
              <img src={featuredEquipment.photoDataUrl} alt="" className="w-20 h-20 rounded-lg object-cover shrink-0 border border-[#3e3020] shadow-md" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[#F7EFE6] font-semibold truncate">{featuredEquipment.name}</p>
              <p className="text-xs text-[#CE9C68] mt-1">
                {EQUIPMENT_TYPE_LABELS[featuredEquipment.type]}
                {featuredEquipment.maker ? ` · ${featuredEquipment.maker}` : ''}
              </p>
              {featuredEquipment.sizeNote && (
                <p className="text-xs text-[#6b5a4a] mt-0.5">{featuredEquipment.sizeNote}</p>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={openItemPicker}
            className="w-full border border-dashed border-[#3e3020] rounded-xl p-5 flex flex-col items-center gap-1.5 text-[#4a3a2a] active:opacity-70"
          >
            <span className="text-2xl leading-none">＋</span>
            <span className="text-sm">お気に入りの器具・写真を飾る</span>
          </button>
        )}
      </div>
      )}

      {/* ─── 飲んだ感想を残す ─── */}
      {showTastingSheet && (
        <TastingSheet
          defaultBean={beans.find(b => b.id === tastingDefaultBeanId)}
          beans={beans}
          frequentFlavors={frequentFlavors}
          saving={tastingSaving}
          onSave={handleTastingSave}
          onClose={() => setShowTastingSheet(false)}
        />
      )}

      {/* ─── クイック記録シート（いつもの一杯） ─── */}
      {showQuickSheet && quickPresets.length > 0 && (
        <QuickBrewSheet
          presets={quickPresets}
          recentIntakes={recentIntakes}
          saving={quickSaving}
          onSave={handleQuickSave}
          onDetail={() => { setShowQuickSheet(false); navigate('/brew') }}
          onClose={() => setShowQuickSheet(false)}
        />
      )}

      {/* ─── カフェ版クイック記録シート ─── */}
      {showCafeQuickSheet && lastVisit && (
        <div
          className="fixed inset-0 bg-black/70 flex items-end justify-center z-50"
          onClick={() => setShowCafeQuickSheet(false)}
        >
          <div
            className="bg-[#2E2018] rounded-t-2xl w-full max-w-lg p-5 pb-8 flex flex-col gap-4"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-[#F7EFE6] font-semibold">また、あのカフェの一杯</h3>

            {/* 前回の一杯のサマリ（読み取り専用） */}
            <div className="bg-[#3e3020] rounded-xl p-4 flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm text-[#F7EFE6] font-medium truncate">{lastVisit.cafeName}</p>
                {lastVisit.decaf && (
                  <span className="text-[10px] text-[#CE9C68] shrink-0">デカフェ</span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#CE9C68]">
                {(lastVisit.drinkName || lastVisit.drinkType) && (
                  <span>
                    {lastVisit.drinkName ?? CAFE_DRINK_TYPE_LABELS[lastVisit.drinkType!]}
                    {lastVisit.size ? `（${CAFE_DRINK_SIZE_LABELS[lastVisit.size]}）` : ''}
                  </span>
                )}
                {lastVisit.price != null && <span>¥{lastVisit.price.toLocaleString()}</span>}
              </div>
            </div>

            {cafeQuickPrediction && cafeQuickPrediction.mg >= 5 && (
              <p className="text-[11px] text-[#A8916F] text-center">
                いま飲むと、就寝時（{cafeQuickPrediction.hour.toString().padStart(2, '0')}:{cafeQuickPrediction.minute.toString().padStart(2, '0')}）の推定残留量は約{Math.round(cafeQuickPrediction.mg)}mg（個人差があります）
              </p>
            )}

            <div className="flex flex-col items-center gap-2">
              <p className="text-xs text-[#CE9C68]">今日の一杯はどうでしたか？</p>
              <StarRating value={cafeQuickRating} onChange={setCafeQuickRating} />
            </div>

            <button
              type="button"
              onClick={handleCafeQuickSave}
              disabled={cafeQuickRating === 0 || cafeQuickSaving}
              className="w-full bg-[#993C1D] text-[#F7EFE6] py-3.5 rounded-2xl text-base font-semibold active:opacity-80 disabled:opacity-40"
            >
              {cafeQuickSaving ? '保存中...' : 'この一杯を記録する'}
            </button>
            <button
              type="button"
              onClick={() => { setShowCafeQuickSheet(false); navigate('/cafe') }}
              className="text-sm text-[#CE9C68] text-center active:opacity-70"
            >
              詳しく記録する →
            </button>
          </div>
        </div>
      )}

      {/* ─── 針を落とす（評価待ち）シート ─── */}
      {showRateSheet && latestPending && (
        <div
          className="fixed inset-0 bg-black/70 flex items-end justify-center z-50"
          onClick={() => setShowRateSheet(false)}
        >
          <div
            className="bg-[#2E2018] rounded-t-2xl w-full max-w-lg p-5 pb-8 flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-[#F7EFE6] font-semibold flex items-center gap-2">
              <RecordDisk size={22} /> 針を落とす一杯
            </h3>

            {/* 評価待ちの条件サマリ（読み取り専用） */}
            <div className="bg-[#3e3020] rounded-xl p-4 flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm text-[#F7EFE6] font-medium truncate">
                  {latestPending.bean?.name ?? 'ホームブリュー'}
                </p>
                <span className="text-[10px] text-[#6b5a4a] shrink-0">
                  {formatBrewDateShort(latestPending.brew.brewedAt)}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#CE9C68]">
                {latestPending.brew.doseG != null && latestPending.brew.waterG != null && (
                  <span>
                    {latestPending.brew.doseG}g / {latestPending.brew.waterG}g
                    （{calcRatio(latestPending.brew.doseG, latestPending.brew.waterG)}）
                  </span>
                )}
                {latestPending.brew.tempC != null && <span>{latestPending.brew.tempC}°C</span>}
              </div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <p className="text-xs text-[#CE9C68]">飲んでみて、どうでしたか？</p>
              <StarRating value={rateValue} onChange={setRateValue} />
            </div>

            {/* 詳しく評価する（フレーバー＋カッピング）。既定は閉じ＝星だけでも完了できる */}
            <button
              type="button"
              onClick={() => setShowRateDetail(v => !v)}
              className="flex items-center justify-between w-full text-[#CE9C68] py-1"
            >
              <span className="text-sm">詳しく評価する</span>
              <span className="text-xs">{showRateDetail ? '▲ 閉じる' : '▽ 開く'}</span>
            </button>
            {showRateDetail && (
              <div className="w-full flex flex-col gap-5">
                <div>
                  <p className="text-xs text-[#CE9C68] mb-3">フレーバー</p>
                  <FlavorChips selected={rateFlavors} onChange={setRateFlavors} frequent={frequentFlavors} />
                </div>
                <div>
                  <p className="text-xs text-[#CE9C68] mb-4">カッピング</p>
                  <CuppingSliders value={rateCupping} onChange={setRateCupping} />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleRateSave}
              disabled={rateValue === 0 || rateSaving}
              className="w-full bg-[#993C1D] text-[#F7EFE6] py-3.5 rounded-2xl text-base font-semibold active:opacity-80 disabled:opacity-40"
            >
              {rateSaving ? '保存中...' : '評価する'}
            </button>
            <button
              type="button"
              onClick={() => { setShowRateSheet(false); navigate(`/library/${latestPending.brew.id}`) }}
              className="text-sm text-[#CE9C68] text-center active:opacity-70"
            >
              詳しく見る →
            </button>
          </div>
        </div>
      )}

      {/* クイック記録の保存アニメーション（節目演出も共通） */}
      {showQuickAnim && (
        <SaveAnimation
          brewCount={savedBrewCount}
          rated={quickSavedRated}
          roastLevel={lastQuickSaved?.roastLevel}
          onDone={handleQuickAnimDone}
        />
      )}

      {/* 針を落とすフル演出（後から評価を足したとき） */}
      {showRateAnim && (
        <SaveAnimation
          brewCount={0}
          rated
          message="針を落としました"
          roastLevel={latestPending?.bean?.roastLevel}
          onDone={handleRateAnimDone}
        />
      )}

      {/* ─── 豆ピッカーモーダル ─── */}
      {showBeanPicker && (
        <div className="fixed inset-0 bg-black/70 flex items-end justify-center z-50 px-0">
          <div className="bg-[#2E2018] rounded-t-2xl w-full max-w-lg max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-4 border-b border-[#3e3020] shrink-0">
              <p className="text-[#F7EFE6] font-semibold">推しの豆を選ぶ</p>
              <button type="button" onClick={() => setShowBeanPicker(false)}
                className="text-[#6b5a4a] text-xl w-8 h-8 flex items-center justify-center"
              >
                ✕
              </button>
            </div>
            <div className="overflow-y-auto p-4 flex flex-col gap-2">
              {beans.length === 0 ? (
                <EmptyState
                  title="登録した豆がありません"
                  description="ストックに豆を登録すると、ここから推しの一袋を選べます"
                  action={{ label: 'ストックを開く', onClick: () => navigate('/stock') }}
                />
              ) : (
                beans.map(bean => (
                  <button
                    key={bean.id}
                    type="button"
                    onClick={() => { updateFeaturedBeanId(bean.id); setShowBeanPicker(false) }}
                    className={`w-full text-left p-4 rounded-xl active:opacity-80 ${
                      bean.id === featuredBeanId ? 'bg-[#993C1D]' : 'bg-[#3e3020]'
                    }`}
                  >
                    <p className="text-[#F7EFE6] font-medium">{bean.name}</p>
                    <p className="text-xs text-[#CE9C68] mt-0.5">
                      {ROAST_LEVEL_LABELS[bean.roastLevel]}
                      {bean.origin ? ` · ${bean.origin}` : ''}
                    </p>
                  </button>
                ))
              )}
              {featuredBeanId && (
                <button
                  type="button"
                  onClick={() => { updateFeaturedBeanId(null); setShowBeanPicker(false) }}
                  className="text-xs text-[#6b5a4a] py-3 text-center"
                >
                  選択を解除する
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── お気に入りピッカーモーダル ─── */}
      {showItemPicker && (
        <div className="fixed inset-0 bg-black/70 flex items-end justify-center z-50 px-0">
          <div className="bg-[#2E2018] rounded-t-2xl w-full max-w-lg max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-4 border-b border-[#3e3020] shrink-0">
              <p className="text-[#F7EFE6] font-semibold">お気に入りを選ぶ</p>
              <button type="button"
                onClick={() => { setShowItemPicker(false); setPhotoPreview(null) }}
                className="text-[#6b5a4a] text-xl w-8 h-8 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            {/* タブ */}
            <div className="flex border-b border-[#3e3020] shrink-0">
              {(['equipment', 'photo'] as const).map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => { setItemPickerTab(tab); setPhotoPreview(null) }}
                  className={`flex-1 py-2.5 text-sm font-medium transition-colors border-b-2 ${
                    itemPickerTab === tab
                      ? 'text-[#CE9C68] border-[#993C1D]'
                      : 'text-[#6b5a4a] border-transparent'
                  }`}
                >
                  {tab === 'equipment' ? '器具' : '写真'}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto p-4 flex flex-col gap-3">
              {itemPickerTab === 'equipment' ? (
                equipment.length === 0 ? (
                  <EmptyState
                    title="登録した器具がありません"
                    description="ストックに器具を登録すると、ここからお気に入りを選べます"
                    action={{ label: 'ストックを開く', onClick: () => navigate('/stock') }}
                  />
                ) : (
                  <>
                    {equipment.map(eq => (
                      <button
                        key={eq.id}
                        type="button"
                        onClick={() => {
                          updateFeaturedItem({ type: 'equipment', id: eq.id })
                          setShowItemPicker(false)
                        }}
                        className={`w-full text-left p-4 rounded-xl active:opacity-80 ${
                          featuredItem?.type === 'equipment' && featuredItem.id === eq.id
                            ? 'bg-[#993C1D]'
                            : 'bg-[#3e3020]'
                        }`}
                      >
                        <p className="text-[#F7EFE6] font-medium">{eq.name}</p>
                        <p className="text-xs text-[#CE9C68] mt-0.5">
                          {EQUIPMENT_TYPE_LABELS[eq.type]}
                          {eq.maker ? ` · ${eq.maker}` : ''}
                        </p>
                      </button>
                    ))}
                    {featuredItem && (
                      <button
                        type="button"
                        onClick={() => { updateFeaturedItem(null); setShowItemPicker(false) }}
                        className="text-xs text-[#6b5a4a] py-2 text-center"
                      >
                        選択を解除する
                      </button>
                    )}
                  </>
                )
              ) : (
                /* 写真タブ */
                photoPreview ? (
                  <div className="flex flex-col gap-4">
                    <img src={photoPreview} alt="プレビュー"
                      className="w-full rounded-xl object-cover"
                      style={{ maxHeight: '200px' }}
                    />
                    <input
                      type="text"
                      value={photoCaption}
                      onChange={e => setPhotoCaption(e.target.value)}
                      placeholder="キャプション（任意）"
                      className="w-full bg-[#3e3020] text-[#F7EFE6] rounded-xl px-4 py-3 text-sm outline-none placeholder-[#4a3a2a]"
                    />
                    <div className="flex gap-3">
                      <button type="button" onClick={() => setPhotoPreview(null)}
                        className="flex-1 py-3 rounded-xl bg-[#3e3020] text-[#CE9C68] text-sm"
                      >
                        やり直す
                      </button>
                      <button type="button" onClick={handleSavePhoto}
                        className="flex-1 py-3 rounded-xl bg-[#993C1D] text-[#F7EFE6] text-sm font-semibold"
                      >
                        この写真を飾る
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="w-full border border-dashed border-[#3e3020] rounded-xl p-8 flex flex-col items-center gap-2 text-[#4a3a2a] active:opacity-70"
                    >
                      <CameraIcon size={32} />
                      <span className="text-sm">写真を選ぶ</span>
                      <span className="text-xs">器具・カップ・淹れている風景など</span>
                    </button>
                    {featuredItem && (
                      <button
                        type="button"
                        onClick={() => { updateFeaturedItem(null); setShowItemPicker(false) }}
                        className="text-xs text-[#6b5a4a] py-2 text-center"
                      >
                        選択を解除する
                      </button>
                    )}
                  </div>
                )
              )}

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFile}
                className="hidden"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
