import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import RecordDisk from '../components/brew/RecordDisk'
import StarRating from '../components/brew/StarRating'
import CuppingSliders from '../components/brew/CuppingSliders'
import FlavorChips from '../components/brew/FlavorChips'
import SaveAnimation from '../components/brew/SaveAnimation'
import QuickBrewSheet from '../components/brew/QuickBrewSheet'
import TastingSheet from '../components/home/TastingSheet'
import RecordCrateSheet from '../components/home/RecordCrateSheet'
import { prefersReducedMotion, REVEAL_MS } from '../components/motion'
import DiscReveal from '../components/home/DiscReveal'
import { buildCrate, type Crate, type CrateRecord, type CratePlay } from '../components/home/crate'
import { toTastingBrew, toTastingVisit, type TastingInput } from '../components/home/tastingRecord'
import HomeHero from '../components/home/HomeHero'
import RecentJackets from '../components/home/RecentJackets'
import type { RecentJacketItem } from '../components/home/RecentJackets'
import { jacketColor } from '../components/library/jacketColor'
import type { QuickSaveInput } from '../components/brew/QuickBrewSheet'
import { useToast } from '../components/Toast'
import { getAllBrews, getAllBeans, getAllCafeVisits, getAllCaffeineIntakes, getAllRecipes, putBrew, deleteBrew, putCafeVisit, deleteCafeVisit, getBrewCount, getSleepLog, putSleepLog, putBean } from '../db'
import type { Brew, Bean, CafeVisit, CuppingScores, RoastLevel } from '../db'
import {
  formatBrewDateShort, getBrewEquipmentIds,
  getBackupReminder, snoozeBackupReminder, countUnbackedRecords,
  hasSeenBackupIntro, markBackupIntroSeen, loadLastExportAt, exportBackup,
  calcCuppingAverage, calcFrequentFlavors,
  newId, nowISO, estimateCaffeine, calcRatio, loadSettings, resolveCafeEnabled, localDateKey,
  DRIP_BAG_DOSE_G,
  withSaveTimeout, saveErrorMessage, crossedEmpty,
  brewDisplayName, isTastingOnly, currentBagId,
} from '../db'
import { DownloadIcon, MoonIcon } from '../components/icons'

// ─── 型定義 ──────────────────────────────────────────────────────────────────

type RecentItem =
  | { kind: 'brew'; brew: Brew; bean?: Bean }
  | { kind: 'cafe'; visit: CafeVisit }

// ─── localStorage ────────────────────────────────────────────────────────────
// 推し豆・お気に入り（megroove-featured-*）は 2026-12 のホームの整理でホームから外した。
// 値は消さずに残してある（戻す可能性があるため。読み書きのコードは git の履歴にある）

const SLEEP_PROMPT_KEY = 'megroove-sleep-prompt-date' // 朝ポップアップを当日出したか
const SLEEP_SNOOZE_KEY = 'megroove-sleep-snooze-date' // ポップアップで「あとで」を選んだ日（その日はカードを残す）
const SLEEP_CHOICES = [{ v: 3, l: 'よく眠れた' }, { v: 2, l: 'ふつう' }, { v: 1, l: 'あまり' }]

// ─── 挨拶 ────────────────────────────────────────────────────────────────────

function greetingByHour(hour: number): string {
  if (hour >= 5 && hour < 11) return 'おはようございます。今日の一杯を記録しよう'
  if (hour >= 11 && hour < 17) return 'こんにちは。午後の一杯を記録しよう'
  return 'こんばんは。今日の一杯を振り返ろう'
}

// ─── ページ本体 ───────────────────────────────────────────────────────────────

export default function HomePage() {
  const navigate = useNavigate()

  const [recent, setRecent] = useState<RecentItem[]>([])
  const [beans, setBeans] = useState<Bean[]>([])
  const [dbError, setDbError] = useState(false)
  const [hasRecords, setHasRecords] = useState(true) // 初期は true（新規CTAの一瞬のちらつき防止）。読込後に確定
  // 記録を読み終えたか。読む前の盤は描かない（既定の盤→乗っているレコード、針の下→上 が起動直後に一瞬動いて見えるため）
  const [loaded, setLoaded] = useState(false)
  const [backupReminder, setBackupReminder] = useState<string | null>(null)
  const [showBackupIntro, setShowBackupIntro] = useState(false)
  const [quickExporting, setQuickExporting] = useState(false)

  // 「前回と同じ一杯」クイック記録
  const showToast = useToast()
  const [showQuickSheet, setShowQuickSheet] = useState(false)
  // レコード箱と盤に乗っているレコード（既定は「前回と同じ」）。保存後に読み直しても選んだものを保つ
  const [crate, setCrate] = useState<Crate>({ usual: [], recipes: [], past: [] })
  const [recordKey, setRecordKey] = useState<string | undefined>()
  const [showCrate, setShowCrate] = useState(false)
  // 段階4の演出: 箱から選んだ直後（乗せる）／再生中（針を落とす→準備の画面へ）
  const [justSet, setJustSet] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [reveal, setReveal] = useState<{ x: number; y: number } | undefined>()
  const playRef = useRef<{ timers: number[]; target?: CratePlay }>({ timers: [] })
  useEffect(() => () => playRef.current.timers.forEach(t => window.clearTimeout(t)), [])
  const [quickSaving, setQuickSaving] = useState(false)
  const [showQuickAnim, setShowQuickAnim] = useState(false)
  const [quickSavedRated, setQuickSavedRated] = useState(true) // 演出の出し分け（星ありはフル）
  // 直前に保存した1件（トーストの「取り消す」対象）。取り消し済みの id は二重実行しない
  const [lastQuickSaved, setLastQuickSaved] = useState<
    { id: string; label: string; roastLevel?: RoastLevel; emptiedBean?: Bean; kind?: 'cafe' } | null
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
  // カフェ記録（サブ機能）を見せるか。オフなら入口と「最近の一枚」から外す（集計・カフェインには数えたまま）
  const [cafeOn, setCafeOn] = useState(false)

  // 睡眠の朝プロンプト。ポップアップ（午前・1日1回）＋「あとで」後のホームカード（その日は残す）
  const [showSleepModal, setShowSleepModal] = useState(false)
  const [showSleepCard, setShowSleepCard] = useState(false)

  const loadHome = useCallback(() => {
    Promise.all([getAllBrews(), getAllBeans(), getAllCafeVisits(), getAllCaffeineIntakes(), getAllRecipes()]).then(
      ([brews, beansList, visits, otherIntakes, recipesList]) => {
        setBeans(beansList)
        const showCafe = resolveCafeEnabled(loadSettings().cafeEnabled, visits.length)
        setCafeOn(showCafe)

        const beanMap = new Map(beansList.map(b => [b.id, b]))

        // 感想シートの初期の豆: 直近で豆のある記録（感想だけの記録も含む）を、今の袋に付け替えて使う
        const lastWithBean = [...brews].reverse().find(b => b.beanId)
        setTastingDefaultBeanId(currentBagId(lastWithBean?.beanId, beansList))

        // レコード箱（いつもの＝前回と同じ＋よく使うレシピ上位2、ベスト、レシピ、過去の名盤）。感想だけの記録は入れない
        setCrate(buildCrate(brews, recipesList, beansList))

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
        const cafeItems: RecentItem[] = (showCafe ? [...visits] : []).reverse().slice(0, 5).map(v => ({
          kind: 'cafe' as const,
          visit: v,
        }))
        const merged = [...brewItems, ...cafeItems].sort((a, b) => {
          const ta = a.kind === 'brew' ? a.brew.brewedAt : a.visit.visitedAt
          const tb = b.kind === 'brew' ? b.brew.brewedAt : b.visit.visitedAt
          return tb.localeCompare(ta)
        })
        setRecent(merged.slice(0, 5))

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

        // 直近24時間のカフェイン（いつもの一杯の就寝時予測に使う）。今日の数値そのものは分析へ移した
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
        setHasRecords(brews.length > 0 || visits.length > 0)
        setLoaded(true)
      },
    ).catch(() => { setDbError(true); setLoaded(true) })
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
      // お店で飲んだ一杯はカフェ記録で残す（節目はブリューの杯数なので演出は通常の針を落とすだけ）
      if (input.cafe) {
        const visit = toTastingVisit({ ...input, cafe: input.cafe })
        await withSaveTimeout(putCafeVisit(visit))
        setLastQuickSaved({
          id: visit.id,
          label: [visit.cafeName, visit.drinkName].filter(Boolean).join(' · '),
          kind: 'cafe',
        })
        setSavedBrewCount(0)
        setQuickSavedRated(true)
        setTastingSaving(false)
        setShowTastingSheet(false)
        setShowQuickAnim(true)
        return
      }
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
  const handleQuickUndo = useCallback(async (id: string, kind?: 'cafe') => {
    if (undoneRef.current.has(id)) return
    undoneRef.current.add(id)
    try {
      if (kind === 'cafe') await deleteCafeVisit(id)
      else await deleteBrew(id)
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
    const { id, label, emptiedBean, kind } = lastQuickSaved
    showToast(`記録しました · ${label}`, {
      type: 'success',
      action: { label: '取り消す', onClick: () => { void handleQuickUndo(id, kind) } },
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

  // 盤に乗っているレコード。選んだものが箱から消えたら（削除など）「前回と同じ」に戻す
  const allRecords = [...crate.usual, ...(crate.best ? [crate.best] : []), ...crate.recipes, ...crate.past]
  const record = allRecords.find(r => r.key === recordKey) ?? crate.usual[0]
  const play = (p: CratePlay, enter?: 'disc') => navigate('/brew', { state: enter ? { ...p, enter } : p })
  // 再生: 針を落とし（約0.5秒）、回り始めた盤の中へ入って（最後の0.45秒）、約1.5秒で準備の画面へ。
  // タップで飛ばせる・動きを減らす設定なら即座に
  const PLAY_MS = 1500
  const startPlay = () => {
    if (!record || playing) return
    if (prefersReducedMotion()) { play(record.play); return }
    playRef.current.target = record.play
    setJustSet(false) // 「乗せる」は済んでいる。再生で盤を描き直しても繰り返さない
    setPlaying(true)
    const target = record.play
    playRef.current.timers = [
      window.setTimeout(() => {
        // 盤の中心（画面上の位置）から広げる。盤が見つからなければ画面の中央
        const svg = document.querySelector<SVGSVGElement>('svg[data-disc-x]')
        const r = svg?.getBoundingClientRect()
        setReveal(r
          ? { x: r.left + r.width * Number(svg!.dataset.discX), y: r.top + r.height * Number(svg!.dataset.discY) }
          : { x: window.innerWidth / 2, y: window.innerHeight / 2 })
      }, PLAY_MS - REVEAL_MS),
      window.setTimeout(() => play(target, 'disc'), PLAY_MS),
    ]
  }
  const skipPlay = () => {
    const target = playRef.current.target
    if (!target) return
    playRef.current.timers.forEach(t => window.clearTimeout(t))
    playRef.current.target = undefined
    play(target)
  }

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
        ready={loaded}
        record={record}
        onOpenCrate={() => setShowCrate(true)}
        justSet={justSet}
        playing={playing}
        onPlay={startPlay}
        onQuick={() => setShowQuickSheet(true)}
        onStartBlank={() => navigate('/brew')}
        onCafe={cafeOn ? () => navigate('/cafe') : undefined}
        onTaste={() => setShowTastingSheet(true)}
        onSettings={() => navigate('/settings')}
        onStock={() => navigate('/stock')}
      />

      {/* 針を落とす一杯（評価待ちがあるときだけ）。「また、あのカフェの一杯」はカフェ記録の「過去の記録から始める」に任せる */}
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
          className="w-full min-h-11 bg-[#2E2018] rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 active:opacity-80"
        >
          <span className="text-sm text-[#CE9C68] font-medium shrink-0">針を落とす一杯</span>
          <span className="text-xs text-[#A8916F] truncate">
            {brewDisplayName(latestPending.brew, latestPending.bean)} · {formatBrewDateShort(latestPending.brew.brewedAt)}
          </span>
        </button>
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

      {/* ─── 飲んだ感想を残す ─── */}
      {showTastingSheet && (
        <TastingSheet
          defaultBean={beans.find(b => b.id === tastingDefaultBeanId)}
          beans={beans}
          frequentFlavors={frequentFlavors}
          allowCafe={cafeOn}
          saving={tastingSaving}
          onSave={handleTastingSave}
          onClose={() => setShowTastingSheet(false)}
        />
      )}

      {/* ─── クイック記録シート（いつもの一杯） ─── */}
      {showQuickSheet && record && (
        <QuickBrewSheet
          presets={[record.preset]}
          recentIntakes={recentIntakes}
          saving={quickSaving}
          onSave={handleQuickSave}
          onDetail={() => { setShowQuickSheet(false); play(record.play) }}
          onClose={() => setShowQuickSheet(false)}
        />
      )}

      {reveal && <DiscReveal x={reveal.x} y={reveal.y} />}

      {/* 再生の演出中は全面をタップで飛ばせる（待たせない） */}
      {playing && (
        <button
          type="button"
          aria-label="演出を飛ばして準備の画面へ"
          onClick={skipPlay}
          className="fixed inset-0 z-40 cursor-default"
          style={{ transform: 'none' }}
        />
      )}

      {/* ─── レコード箱 ─── */}
      {showCrate && (
        <RecordCrateSheet
          crate={crate}
          selectedKey={record?.key}
          onPick={(r: CrateRecord) => { setRecordKey(r.key); setJustSet(true); setShowCrate(false) }}
          onLibrary={() => { setShowCrate(false); navigate('/library') }}
          onStartBlank={() => { setShowCrate(false); navigate('/brew') }}
          onClose={() => setShowCrate(false)}
        />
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
    </div>
  )
}
