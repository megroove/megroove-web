import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Brew, Bean, CafeVisit } from '../db'
import type { ViewMode } from '../db'
import {
  getAllBrews, getAllBeans, getAllCafeVisits, getAllCaffeineIntakes,
  formatBrewDateShort, formatSecToMmSs, ROAST_LEVEL_LABELS, beanOrigins, isTastingOnly,
  loadSettings, saveSettings, resolveCafeEnabled,
} from '../db'
import BeanPreferenceCard from '../components/analysis/BeanPreferenceCard'
import { calcBeanPreference } from '../components/analysis/beanPreference'
import RadarChart from '../components/analysis/RadarChart'
import AffiliatePicks from '../components/analysis/AffiliatePicks'
import { affiliatePicksFor } from '../components/analysis/affiliateTags'
import { calcRepeatBeans } from '../components/analysis/repeatBeans'
import { jacketColor } from '../components/library/jacketColor'
import TrendChart from '../components/analysis/TrendChart'
import AgingWindowCard from '../components/analysis/AgingWindowCard'
import {
  calcPreferenceProfile, changeMessage, collectTasteSamples, PREFERENCE_DEFAULTS,
} from '../components/analysis/preferenceProfile'
import {
  generateInsight, rankBrews,
  calcMonthlyTrend, calcBestConditions, calcBeanStats, calcAgingWindow,
} from '../components/analysis/stats'
import { RankBadge, GlobeIcon, CupIcon, TrophyIcon, CafeIcon, DiscIcon } from '../components/icons'
import TodayStats from '../components/home/TodayStats'
import { calcBestDrink, calcTodaySummary, calcTopCafe, type TodaySummary } from '../components/analysis/highlights'
import { calcPassport } from '../components/passport/passportStats'
import { cafeCostAverage, homeCostAverage, type CostAverage } from '../components/analysis/brewCost'

function isThisMonth(brew: Brew): boolean {
  const d = new Date(brew.brewedAt), now = new Date()
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
}

function isThisYear(brew: Brew): boolean {
  return new Date(brew.brewedAt).getFullYear() === new Date().getFullYear()
}

// ─── RankCard ────────────────────────────────────────────────────────────────

function RankCard({
  rank, brew, bean,
}: {
  rank: number
  brew: Brew
  bean?: Bean
}) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => navigate(`/library/${brew.id}`)}
      className="w-full flex items-center gap-3 bg-[#2E2018] rounded-xl p-4 text-left active:opacity-80"
    >
      <RankBadge rank={rank} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[#F7EFE6] font-medium truncate">
            {bean?.name ?? (brew.method === 'drip_bag' ? '銘柄なし' : '豆の記録なし')}
          </p>
          {brew.rating !== undefined && (
            <span className="text-[#CE9C68] text-sm flex-shrink-0">
              {'★'.repeat(brew.rating)}{'☆'.repeat(5 - brew.rating)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-xs text-[#6b5a4a]">{formatBrewDateShort(brew.brewedAt)}</span>
          {bean && (
            <span className="text-xs text-[#6b5a4a]">
              · {ROAST_LEVEL_LABELS[bean.roastLevel]}
            </span>
          )}
          {brew.cuppingAverage !== undefined && (
            <span className="text-xs text-[#CE9C68]">
              · カッピング {brew.cuppingAverage.toFixed(2)}
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

// ─── RankingSection ──────────────────────────────────────────────────────────

function RankingSection({
  title, brews, beanMap, emptyMessage,
}: {
  title: string
  brews: Brew[]
  beanMap: Map<string, Bean>
  emptyMessage: string
}) {
  const top3 = useMemo(() => rankBrews(brews).slice(0, 3), [brews])
  // 記録はあるが、すべて評価待ちのとき。「記録がありません」だと理由が伝わらない
  const onlyPending = top3.length === 0 && brews.length > 0

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">{title}</h3>
      {top3.length === 0 ? (
        <div className="bg-[#2E2018] rounded-xl p-5 text-center text-[#6b5a4a] text-sm">
          {onlyPending ? '評価待ちの一杯だけです。星をつけるとここに並びます' : emptyMessage}
        </div>
      ) : (
        top3.map((brew, i) => (
          <RankCard
            key={brew.id}
            rank={i + 1}
            brew={brew}
            bean={brew.beanId ? beanMap.get(brew.beanId) : undefined}
          />
        ))
      )}
    </section>
  )
}

// ─── 表示の範囲 ──────────────────────────────────────────────────────────────
// 分析の各セクションは1か所に書き、「どの範囲で見せるか」だけを変える（2つの画面で中身がずれないように）。
//   simple   … シンプル表示の /analysis（要点だけ。残りは「詳しい分析」へ）
//   detailed … こだわり表示の /analysis（今までどおり全部）
//   detail   … /analysis/detail（シンプル表示で畳んだぶん）

type Scope = 'simple' | 'detailed' | 'detail'
type SectionKey =
  | 'beanPref' | 'radar' | 'golden' | 'aging' | 'trend' | 'beanStats' | 'today'
  | 'monthRank' | 'yearRank' | 'year' | 'repeats' | 'totals' | 'passport' | 'more' | 'links'

/** 「詳しい分析」に移すもの（シンプル表示では出さない） */
const DETAIL_SECTIONS: SectionKey[] = ['radar', 'golden', 'aging', 'trend', 'beanStats', 'yearRank', 'repeats', 'totals']
const SCOPE_SECTIONS: Record<Scope, SectionKey[]> = {
  simple: ['beanPref', 'today', 'monthRank', 'more', 'links'],
  detailed: [
    'beanPref', 'radar', 'golden', 'aging', 'trend', 'beanStats', 'today',
    'monthRank', 'yearRank', 'year', 'repeats', 'totals', 'passport',
  ],
  detail: DETAIL_SECTIONS,
}

// ─── AnalysisPage ────────────────────────────────────────────────────────────

/** /analysis。表示モード（設定）でシンプル／こだわりを切り替える */
export default function AnalysisPage() {
  const [mode, setMode] = useState<ViewMode>(() => loadSettings().viewMode)
  const changeMode = (next: ViewMode) => {
    saveSettings({ ...loadSettings(), viewMode: next })
    setMode(next)
  }
  return <AnalysisView scope={mode} onChangeMode={changeMode} />
}

/** /analysis/detail。シンプル表示で畳んだ分析 */
export function AnalysisDetailPage() {
  return <AnalysisView scope="detail" />
}

function AnalysisView({ scope, onChangeMode }: { scope: Scope; onChangeMode?: (m: ViewMode) => void }) {
  const show = (key: SectionKey) => SCOPE_SECTIONS[scope].includes(key)
  const navigate = useNavigate()
  const [brews, setBrews]     = useState<Brew[]>([])
  const [visits, setVisits]   = useState<CafeVisit[]>([])
  const [beanMap, setBeanMap] = useState<Map<string, Bean>>(new Map())
  const [trendMonths, setTrendMonths] = useState<6 | 12>(6)
  const [dbError, setDbError] = useState(false)
  // 今日の数値（ホームから移した）。残留量はコーヒー以外のカフェイン飲料も合算する
  const [today, setToday] = useState<TodaySummary | null>(null)

  useEffect(() => {
    Promise.all([getAllBrews(), getAllBeans(), getAllCafeVisits(), getAllCaffeineIntakes()]).then(([bs, beans, vs, others]) => {
      setBrews(bs)
      setVisits(vs)
      setBeanMap(new Map(beans.map(b => [b.id, b])))
      setToday(calcTodaySummary(bs, vs, others))
    }).catch(() => setDbError(true))
  }, [])

  // 好みプロファイル（抽出＋カフェのうち星とカッピングがそろった記録）。
  // 3杯未満は空の状態、以前・最近がそれぞれ最低件数に届くまでは全期間の1枚、届いたら重ねて見せる
  const samples = useMemo(
    () => collectTasteSamples(brews, visits, [...beanMap.values()]),
    [brews, visits, beanMap],
  )
  const profile = useMemo(() => calcPreferenceProfile(samples, new Date()), [samples])
  const count         = profile.total
  const hasEnoughData = count >= 3
  const canCompare    = profile.before.count >= PREFERENCE_DEFAULTS.minCount
    && profile.recent.count >= PREFERENCE_DEFAULTS.minCount
  const mainScores    = canCompare ? profile.recent.scores : profile.all.scores
  const profileText   = useMemo(
    () => (profile.leading ? changeMessage(profile.leading) : generateInsight(mainScores)),
    [profile.leading, mainScores],
  )
  const favoriteText = [
    profile.favorites.roastLevel && ROAST_LEVEL_LABELS[profile.favorites.roastLevel],
    profile.favorites.country,
    profile.favorites.process,
  ].filter(Boolean).join(' / ')

  const bestConditions = useMemo(() => calcBestConditions(brews), [brews])
  // ゴールデンレシピ = 生涯ベストの一杯（★4以上が3杯以上あるときのみ）
  // bestConditions ≠ null なら ★4以上が3杯以上あるので、rankBrews の先頭は必ず ★4以上
  // 感想だけの記録は条件を持たないので、レシピの候補から外す（calcBestConditions と同じ母集団にそろえる）
  const goldenBrew = useMemo(
    () => (bestConditions ? rankBrews(brews.filter(b => !isTastingOnly(b)))[0] : null),
    [brews, bestConditions],
  )
  const highRatedCount = useMemo(
    () => brews.filter(b => (b.rating ?? 0) >= 4 && !isTastingOnly(b)).length,
    [brews],
  )
  // 今月のベストドリンク・よく行くカフェ（ホームから移した）
  const bestDrink = useMemo(() => calcBestDrink(brews, beanMap, visits), [brews, beanMap, visits])
  // カフェ記録（サブ機能）がオフなら、カフェだけの数字（よく行くカフェ・支出・一杯の平均）は出さない。
  // 集計（ベスト・パスポート・好み・杯数）には数えたまま
  const cafeOn = resolveCafeEnabled(loadSettings().cafeEnabled, visits.length)
  const topCafe = useMemo(() => (cafeOn ? calcTopCafe(visits) : null), [visits, cafeOn])
  const passport = useMemo(() => calcPassport(brews, [...beanMap.values()], visits), [brews, beanMap, visits])
  // 豆の好み（星と豆の情報だけ。カッピング不要）
  const beanPref = useMemo(
    () => calcBeanPreference(brews, visits, [...beanMap.values()]),
    [brews, visits, beanMap],
  )
  // アフィリエイト枠（設定で無効なら空＝何も出ない）。今の好みのタグと重なるものだけ（affiliateTags.ts）
  const affiliatePicks = useMemo(
    () => affiliatePicksFor(brews, visits, [...beanMap.values()], new Date()),
    [brews, visits, beanMap],
  )
  const trend          = useMemo(() => calcMonthlyTrend(brews, visits, trendMonths), [brews, visits, trendMonths])
  const hasTrendData   = useMemo(() => trend.some(m => m.cups > 0), [trend])
  const beanStats      = useMemo(() => calcBeanStats(brews).slice(0, 5), [brews])
  const agingWindow    = useMemo(() => calcAgingWindow(brews, [...beanMap.values()]), [brews, beanMap])

  const monthlyBrews = useMemo(() => brews.filter(isThisMonth), [brews])
  const yearlyBrews  = useMemo(() => brews.filter(isThisYear),  [brews])

  // リピートしている豆（2袋以上買った豆）。星より正直な「本当に好きな豆」の指標
  const repeats = useMemo(
    () => calcRepeatBeans([...beanMap.values()], brews),
    [beanMap, brews],
  )

  // 累計統計
  const totals = useMemo(() => {
    const doseSum = brews.reduce((s, b) => s + (b.doseG ?? 0), 0)
    const spend   = visits.reduce((s, v) => s + (v.price ?? 0), 0)
    const origins = new Set<string>()
    for (const b of brews) {
      // ブレンドは構成産地ぶんを数える（代表産地だけだと取りこぼす）
      for (const o of beanOrigins(b.beanId ? beanMap.get(b.beanId) : undefined)) origins.add(o)
    }
    for (const v of visits) {
      if (v.beanOrigin) origins.add(v.beanOrigin)
    }
    return {
      cups: brews.length + visits.length,
      doseSum,
      spend,
      originCount: origins.size,
    }
  }, [brews, visits, beanMap])

  // 1杯のコスト（自宅＝豆代を都度計算／カフェ＝入れた価格）。どちらかがあれば2枚並べて比べられるようにする
  const costs = useMemo(() => ({
    home: homeCostAverage(brews, id => beanMap.get(id)),
    cafe: cafeCostAverage(visits),
  }), [brews, visits, beanMap])

  const now          = new Date()
  const monthLabel   = `${now.getMonth() + 1}月のトップ3`
  const yearLabel    = `${now.getFullYear()}年のトップ3`

  return (
    <div className="flex flex-col flex-1 px-4 py-5 gap-6 overflow-y-auto">
      {scope === 'detail' ? (
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => navigate(-1)} className="text-[#CE9C68] text-sm self-start min-h-11">
            ← 分析に戻る
          </button>
          <h2 className="text-xl font-semibold text-[#F7EFE6]">詳しい分析</h2>
        </div>
      ) : (
        <h2 className="text-xl font-semibold text-[#F7EFE6]">分析</h2>
      )}

      {dbError && (
        <div className="bg-[#3e1a0a] border border-[#993C1D]/40 rounded-xl px-4 py-3 text-sm text-[#CE9C68]">
          データの読み込みに失敗しました。ブラウザを再読み込みしてください。
        </div>
      )}

      {/* 豆の好み（星と豆の情報だけで作る。感想だけ記録する人にも最初に結果が見えるよう先頭に置く） */}
      {show('beanPref') && <BeanPreferenceCard pref={beanPref} />}
      {/* アフィリエイト（PR）。好みの集計のすぐ下＝「この好みだから、この豆」と読める位置（ROADMAP のアンチゴールの例外条件①）。
          豆の好みと必ず一緒に出す＝詳しい分析には出ない */}
      {show('beanPref') && <AffiliatePicks picks={affiliatePicks} />}

      {/* 好みのレーダーチャート（好みプロファイル）。以前＝A面（点線）／最近＝B面（実線） */}
      {show('radar') && <section className="bg-[#2E2018] rounded-xl p-5 flex flex-col items-center gap-4">
        <div className="w-full flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">
            好みのレーダーチャート
          </h3>
          {hasEnoughData && (
            <span className="text-xs text-[#A8916F]">
              {canCompare ? `最近${profile.recent.count}杯・以前${profile.before.count}杯` : `${count}杯の平均`}
            </span>
          )}
        </div>

        {hasEnoughData ? (
          <>
            <RadarChart scores={mainScores} compare={canCompare ? profile.before.scores : undefined} />
            {canCompare && (
              <div className="flex items-center justify-center gap-5 text-xs text-[#A8916F]">
                <span className="flex items-center gap-1.5">
                  <svg width="22" height="6" aria-hidden="true">
                    <line x1="1" y1="3" x2="21" y2="3" stroke="#A8916F" strokeWidth="1.5" strokeDasharray="4 3" />
                  </svg>
                  <span><span className="text-[#F7EFE6]">A面</span> 以前</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <svg width="22" height="6" aria-hidden="true">
                    <line x1="1" y1="3" x2="21" y2="3" stroke="#993C1D" strokeWidth="2.5" />
                  </svg>
                  <span><span className="text-[#F7EFE6]">B面</span> 最近（直近{PREFERENCE_DEFAULTS.recentDays}日）</span>
                </span>
              </div>
            )}
            {profileText && (
              <p className="text-sm text-[#CE9C68] text-center leading-relaxed px-2">
                {profileText}
              </p>
            )}
            {favoriteText && (
              <p className="text-xs text-[#A8916F] text-center">
                最近のお気に入り：<span className="text-[#F7EFE6]">{favoriteText}</span>
              </p>
            )}
            {!canCompare && (
              <p className="text-xs text-[#A8916F] text-center leading-relaxed px-2">
                以前と最近（直近{PREFERENCE_DEFAULTS.recentDays}日）にそれぞれ{PREFERENCE_DEFAULTS.minCount}杯たまると、
                好みの移り変わりを重ねて表示します
              </p>
            )}
          </>
        ) : (
          <div className="py-8 flex flex-col items-center gap-2 text-center">
            {/* 仮のグレーアウト五角形 */}
            <svg width="140" height="140" viewBox="0 0 240 240" className="opacity-20">
              {[1, 2, 3, 4, 5].map(lvl => (
                <polygon
                  key={lvl}
                  points={[0,1,2,3,4].map(i => {
                    const a = (-Math.PI / 2) + (2 * Math.PI * i) / 5
                    const r = (lvl / 5) * 78
                    return `${120 + r * Math.cos(a)},${118 + r * Math.sin(a)}`
                  }).join(' ')}
                  fill="none"
                  stroke="#CE9C68"
                  strokeWidth="1.5"
                />
              ))}
            </svg>
            <p className="text-sm text-[#A8916F] leading-relaxed">
              もう少し記録すると傾向がわかります
              <br />
              <span className="text-xs">
                星評価＋カッピング入りの一杯（カフェも含む）が
                <br />
                3杯以上で表示されます
              </span>
            </p>
            {count > 0 && (
              <p className="text-xs text-[#A8916F]">現在 {count} 杯</p>
            )}
          </div>
        )}
      </section>}

      {/* あなたのゴールデンレシピ（生涯ベストの一杯 + ★4以上の傾向） */}
      {!show('golden') ? null : goldenBrew && bestConditions ? (
        <section className="bg-[#2E2018] rounded-xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">
              あなたのゴールデンレシピ
            </h3>
            <span className="text-xs text-[#6b5a4a]">{formatBrewDateShort(goldenBrew.brewedAt)}</span>
          </div>

          {/* 生涯ベストの一杯 */}
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-base text-[#F7EFE6] font-semibold truncate">
              {(goldenBrew.beanId && beanMap.get(goldenBrew.beanId)?.name) ?? 'ホームブリュー'}
            </p>
            <span className="text-sm text-[#CE9C68] tracking-tight shrink-0">
              {'★'.repeat(goldenBrew.rating ?? 0)}
              {goldenBrew.doseG != null && goldenBrew.waterG != null && (
                <span className="text-xs text-[#6b5a4a] ml-2">{goldenBrew.doseG}g / {goldenBrew.waterG}g</span>
              )}
            </span>
          </div>

          {/* その一杯の実条件（未記録の項目は出さない） */}
          <div className="grid grid-cols-2 gap-3">
            {goldenBrew.doseG != null && goldenBrew.waterG != null && goldenBrew.doseG > 0 && (
              <div className="bg-[#3e3020] rounded-xl p-3 text-center">
                <p className="text-lg font-bold text-[#F7EFE6] tabular-nums">
                  1:{(goldenBrew.waterG / goldenBrew.doseG).toFixed(1)}
                </p>
                <p className="text-[10px] text-[#6b5a4a] mt-0.5">比率</p>
              </div>
            )}
            {goldenBrew.tempC != null && (
              <div className="bg-[#3e3020] rounded-xl p-3 text-center">
                <p className="text-lg font-bold text-[#F7EFE6] tabular-nums">{goldenBrew.tempC}°C</p>
                <p className="text-[10px] text-[#6b5a4a] mt-0.5">湯温</p>
              </div>
            )}
            {goldenBrew.grindSize != null && (
              <div className="bg-[#3e3020] rounded-xl p-3 text-center">
                <p className="text-lg font-bold text-[#F7EFE6] tabular-nums">{goldenBrew.grindSize}</p>
                <p className="text-[10px] text-[#6b5a4a] mt-0.5">挽き目</p>
              </div>
            )}
            {goldenBrew.totalTimeSec != null && (
              <div className="bg-[#3e3020] rounded-xl p-3 text-center">
                <p className="text-lg font-bold text-[#F7EFE6] tabular-nums">
                  {formatSecToMmSs(goldenBrew.totalTimeSec)}
                </p>
                <p className="text-[10px] text-[#6b5a4a] mt-0.5">抽出時間</p>
              </div>
            )}
          </div>

          {/* ★4以上の傾向（集計平均。副次表示） */}
          <p className="text-xs text-[#6b5a4a] leading-relaxed">
            ★4以上 {bestConditions.count}杯の傾向 —{' '}
            {[
              bestConditions.ratio !== undefined && `1:${bestConditions.ratio.toFixed(1)}`,
              bestConditions.tempC !== undefined && `${Math.round(bestConditions.tempC)}°C`,
              bestConditions.grindSize !== undefined && `挽き目 ${bestConditions.grindSize.toFixed(1)}`,
              bestConditions.timeSec !== undefined && formatSecToMmSs(Math.round(bestConditions.timeSec)),
            ].filter(Boolean).join('・')}
          </p>

          <button
            type="button"
            onClick={() => navigate('/brew', { state: { fromBrewId: goldenBrew.id } })}
            className="w-full bg-[#993C1D] text-[#F7EFE6] py-3.5 rounded-xl font-semibold text-sm active:opacity-80 flex items-center justify-center gap-2"
          >
            <CupIcon size={18} />
            この条件で淹れる
          </button>
        </section>
      ) : brews.length > 0 ? (
        // 空状態: 記録はあるが ★4以上が3杯未満
        <section className="bg-[#2E2018] rounded-xl p-5 flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">
            あなたのゴールデンレシピ
          </h3>
          <p className="text-sm text-[#6b5a4a] leading-relaxed">
            ★4以上の記録が3杯たまると、あなたのゴールデンレシピが現れます（いま {highRatedCount}杯）
          </p>
        </section>
      ) : null}

      {/* 飲み頃の傾向（焙煎日齢 × 評価） */}
      {show('aging') && brews.length > 0 && <AgingWindowCard result={agingWindow} context="global" />}

      {/* トレンド */}
      {show('trend') && hasTrendData && (
        <section className="bg-[#2E2018] rounded-xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">トレンド</h3>
            <div className="flex gap-0.5 bg-[#1a0a05] rounded-lg p-0.5">
              {([6, 12] as const).map(m => (
                <button key={m} type="button" onClick={() => setTrendMonths(m)}
                  className={`px-2.5 py-1 rounded-md text-xs transition-colors ${
                    trendMonths === m ? 'bg-[#993C1D] text-[#F7EFE6]' : 'text-[#6b5a4a]'
                  }`}
                >
                  {m}ヶ月
                </button>
              ))}
            </div>
          </div>
          <TrendChart months={trend} />
        </section>
      )}

      {/* 豆ごとの分析 */}
      {show('beanStats') && beanStats.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">豆ごとの分析</h3>
          {beanStats.map(stat => {
            const bean = beanMap.get(stat.beanId)
            if (!bean) return null
            return (
              <button
                key={stat.beanId}
                type="button"
                onClick={() => navigate(`/analysis/bean/${stat.beanId}`)}
                className="w-full bg-[#2E2018] rounded-xl p-4 flex items-center justify-between active:opacity-80"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[#CE9C68]"><CupIcon size={18} /></span>
                  <div className="text-left min-w-0">
                    <p className="text-[#F7EFE6] text-sm font-medium truncate">{bean.name}</p>
                    <p className="text-xs text-[#6b5a4a] mt-0.5">
                      {stat.count}杯
                      {stat.avgRating !== undefined ? ` · 平均★${stat.avgRating.toFixed(1)}` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-[#6b5a4a] text-sm shrink-0 ml-2">→</span>
              </button>
            )
          })}
        </section>
      )}

      {/* 今日と今月（ホームの整理で移した数字）。記録が1件でもあるときだけ */}
      {show('today') && (brews.length > 0 || visits.length > 0) && (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-[#CE9C68]">今日と今月</h3>
          {today && (
            <TodayStats
              cups={today.cups}
              residualMg={today.residualMg}
              streak={today.streak}
              onCaffeine={() => navigate('/caffeine')}
            />
          )}
          {(bestDrink || topCafe) && (
            <div className="grid grid-cols-2 gap-3">
              {bestDrink && (
                <div className={`bg-[#2E2018] rounded-xl p-3 flex flex-col ${topCafe ? '' : 'col-span-2'}`}>
                  <p className="text-[11px] text-[#CE9C68] mb-1.5 flex items-center gap-1">
                    <TrophyIcon size={12} /> 今月のベスト
                  </p>
                  <p className="text-sm text-[#F7EFE6] font-semibold leading-snug line-clamp-2 flex-1">{bestDrink.name}</p>
                  <p className="text-xs text-[#CE9C68] tracking-tight mt-2">{'★'.repeat(bestDrink.rating)}</p>
                  {bestDrink.count > 1 && <p className="text-[11px] text-[#A8916F] mt-0.5">{bestDrink.count}回記録</p>}
                </div>
              )}
              {topCafe && (
                <div className={`bg-[#2E2018] rounded-xl p-3 flex flex-col ${bestDrink ? '' : 'col-span-2'}`}>
                  <p className="text-[11px] text-[#CE9C68] mb-1.5 flex items-center gap-1">
                    <CafeIcon size={12} /> よく行くカフェ
                  </p>
                  <p className="text-sm text-[#F7EFE6] font-semibold leading-snug line-clamp-2 flex-1">{topCafe.name}</p>
                  <p className="text-[11px] text-[#A8916F] mt-2">今月{topCafe.count}回</p>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 月間ランキング */}
      {show('monthRank') && (
        <RankingSection
          title={monthLabel}
          brews={monthlyBrews}
          beanMap={beanMap}
          emptyMessage="今月の記録がありません"
        />
      )}

      {/* 年間ランキング */}
      {show('yearRank') && (
        <RankingSection
          title={yearLabel}
          brews={yearlyBrews}
          beanMap={beanMap}
          emptyMessage="今年の記録がありません"
        />
      )}

      {/* シンプル表示: 畳んだ分析への入口。何が入っているかを1行で添える（開かないと分からない、にしない） */}
      {show('more') && (
        <button
          type="button"
          onClick={() => navigate('/analysis/detail')}
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between gap-3 active:opacity-80 text-left"
        >
          <div className="min-w-0">
            <p className="text-sm text-[#F7EFE6] font-semibold">もっと詳しく</p>
            <p className="text-xs text-[#A8916F] mt-0.5 leading-relaxed">
              レーダーチャート・ゴールデンレシピ・トレンド・豆ごとの分析 など
            </p>
          </div>
          <span className="text-[#CE9C68] text-sm shrink-0">→</span>
        </button>
      )}

      {/* シンプル表示: 産地パスポートと Year in Coffee は小さな入口を横に並べる */}
      {show('links') && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => navigate('/passport')}
            className="bg-[#2E2018] rounded-xl px-3 py-3 min-h-11 flex items-center gap-2 active:opacity-80 text-left"
          >
            <span className="text-[#CE9C68] shrink-0"><GlobeIcon size={18} /></span>
            <span className="min-w-0">
              <span className="block text-sm text-[#F7EFE6]">産地パスポート</span>
              {passport.visitedCount > 0 && (
                <span className="block text-[11px] text-[#A8916F] tabular-nums">
                  {passport.visitedCount} / {passport.totalCountries}か国
                </span>
              )}
            </span>
          </button>
          {totals.cups > 0 && (
            <button
              type="button"
              onClick={() => navigate('/year')}
              className="bg-[#2E2018] rounded-xl px-3 py-3 min-h-11 flex items-center gap-2 active:opacity-80 text-left"
            >
              <span className="text-[#CE9C68] shrink-0"><DiscIcon size={18} /></span>
              <span className="block text-sm text-[#F7EFE6]">Year in Coffee</span>
            </button>
          )}
        </div>
      )}

      {/* Year in Coffee への入口（記録がある年だけ） */}
      {show('year') && totals.cups > 0 && (
        <button
          type="button"
          onClick={() => navigate('/year')}
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between gap-3 active:opacity-80 text-left"
        >
          <div className="min-w-0">
            <p className="text-sm text-[#F7EFE6] font-medium">Year in Coffee</p>
            <p className="text-xs text-[#A8916F] mt-0.5">1年の記録を1枚にまとめて保存できます</p>
          </div>
          <span className="text-[#CE9C68] text-sm shrink-0">→</span>
        </button>
      )}

      {/* リピートしている豆 */}
      {show('repeats') && repeats.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">
            何度も買っている豆
          </h3>
          <div className="flex flex-col gap-2">
            {repeats.slice(0, 5).map(r => (
              <button
                key={r.bean.id}
                type="button"
                onClick={() => navigate(`/analysis/bean/${r.bean.id}`)}
                className="bg-[#2E2018] rounded-xl p-4 flex items-center gap-3 text-left active:opacity-80"
              >
                {r.bean.photoDataUrl ? (
                  <img
                    src={r.bean.photoDataUrl}
                    alt=""
                    className="w-11 h-11 rounded-lg object-cover shrink-0 border border-[#3e3020]"
                  />
                ) : (
                  <div
                    className="w-11 h-11 rounded-lg shrink-0"
                    style={{ background: jacketColor(r.bean.origin || r.bean.name, r.bean.roastLevel).bg }}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[#F7EFE6] font-medium truncate">{r.bean.name}</p>
                  <p className="text-xs text-[#A8916F] mt-0.5">
                    {r.cups}杯{r.avgRating != null && ` · ★${r.avgRating}`}
                  </p>
                </div>
                <span className="text-xs text-[#CE9C68] border border-[#CE9C68]/40 rounded-full px-2 py-0.5 shrink-0">
                  {r.bags}袋
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 累計 */}
      {show('totals') && totals.cups > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">これまでの記録</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#2E2018] rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-[#F7EFE6] tabular-nums">{totals.cups}</p>
              <p className="text-xs text-[#CE9C68] mt-0.5">総杯数</p>
            </div>
            <div className="bg-[#2E2018] rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-[#F7EFE6] tabular-nums">
                {totals.doseSum >= 1000 ? `${(totals.doseSum / 1000).toFixed(1)}kg` : `${Math.round(totals.doseSum)}g`}
              </p>
              <p className="text-xs text-[#CE9C68] mt-0.5">豆の消費量</p>
            </div>
            {cafeOn && <div className="bg-[#2E2018] rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-[#F7EFE6] tabular-nums">¥{totals.spend.toLocaleString()}</p>
              <p className="text-xs text-[#CE9C68] mt-0.5">カフェ支出</p>
            </div>}
            <div className="bg-[#2E2018] rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-[#F7EFE6] tabular-nums">{totals.originCount}</p>
              <p className="text-xs text-[#CE9C68] mt-0.5">出会った産地</p>
            </div>
            {cafeOn ? (costs.home.avgYen !== null || costs.cafe.avgYen !== null) && (
              <>
                <CostTile label="自宅の一杯 平均" avg={costs.home} hint="豆の値段を入れると出ます" />
                <CostTile label="カフェの一杯 平均" avg={costs.cafe} hint="カフェ記録に価格を入れると出ます" />
              </>
            ) : costs.home.avgYen !== null && (
              <CostTile label="自宅の一杯 平均" avg={costs.home} hint="豆の値段を入れると出ます" />
            )}
          </div>
        </section>
      )}

      {/* 産地パスポートへ */}
      {show('passport') && <button
        type="button"
        onClick={() => navigate('/passport')}
        className="w-full bg-[#2E2018] rounded-xl p-4 flex items-center justify-between active:opacity-80"
      >
        <div className="flex items-center gap-3">
          <span className="text-[#CE9C68]"><GlobeIcon size={24} /></span>
          <div className="text-left">
            <p className="text-[#F7EFE6] text-sm font-semibold">産地パスポート</p>
            {passport.visitedCount > 0 ? (
              // 進捗（ホームの1行から移した）。「あと少し」が目に入ることが狙い
              <span className="mt-1 flex items-center gap-2">
                <span className="w-24 h-1.5 rounded-full bg-[#1a0a05] overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-[#993C1D]"
                    style={{ width: `${(passport.visitedCount / passport.totalCountries) * 100}%` }}
                  />
                </span>
                <span className="text-xs text-[#A8916F] tabular-nums">
                  {passport.visitedCount} / {passport.totalCountries}か国
                </span>
              </span>
            ) : (
              <p className="text-xs text-[#A8916F] mt-0.5">記録した豆の産地を一覧で確認</p>
            )}
          </div>
        </div>
        <span className="text-[#A8916F] text-sm">→</span>
      </button>}

      {/* 表示の切り替え（設定画面と同じもの）。末尾に静かに置く */}
      {onChangeMode && (
        <button
          type="button"
          onClick={() => onChangeMode(scope === 'simple' ? 'detailed' : 'simple')}
          className="self-center min-h-11 px-4 text-sm text-[#CE9C68] underline underline-offset-4 decoration-[#CE9C68]/40"
        >
          {scope === 'simple' ? 'こだわり表示にする（分析を全部ここに並べる）' : 'シンプル表示に戻す'}
        </button>
      )}
    </div>
  )
}

function CostTile({ label, avg, hint }: { label: string; avg: CostAverage; hint: string }) {
  return (
    <div className="bg-[#2E2018] rounded-xl p-4 text-center">
      {avg.avgYen !== null ? (
        <>
          <p className="text-2xl font-bold text-[#F7EFE6] tabular-nums">¥{avg.avgYen.toLocaleString()}</p>
          <p className="text-xs text-[#CE9C68] mt-0.5">{label}</p>
          <p className="text-[10px] text-[#A8916F] mt-0.5">{avg.count}杯から</p>
        </>
      ) : (
        <>
          <p className="text-2xl font-bold text-[#A8916F]">—</p>
          <p className="text-xs text-[#CE9C68] mt-0.5">{label}</p>
          <p className="text-[10px] text-[#A8916F] mt-0.5">{hint}</p>
        </>
      )}
    </div>
  )
}
