import LibrarySwitch from '../components/library/LibrarySwitch'
import { useState, useEffect, useMemo, useCallback } from 'react'
import EmptyState from '../components/EmptyState'
import { useNavigate, useLocation } from 'react-router-dom'
import type { Brew, Bean, CafeVisit } from '../db'
import {
  getAllBrews, getAllBeans, getAllCafeVisits,
  calcRatio, ROAST_LEVEL_LABELS, CAFE_DRINK_TYPE_LABELS,
  formatBrewDateShort, isUnknownCoffee, countsForTaste,
  loadSettings, saveSettings,
} from '../db'
import { ViewModeLink } from '../components/ViewModeParts'
import { DATA_RESTORED_EVENT } from '../components/Toast'
import { CupIcon, CafeIcon, ListIcon, GridIcon, SearchIcon } from '../components/icons'
import { useCafeEnabled } from '../components/useCafeEnabled'
import Jacket from '../components/library/Jacket'
import MonthAlbum from '../components/library/MonthAlbum'
import OnThisDayCard from '../components/library/OnThisDayCard'
import { jacketColor } from '../components/library/jacketColor'
import { calcMonthAlbums } from '../components/library/monthAlbumStats'
import type { MonthAlbumSource } from '../components/library/monthAlbumStats'

// ─── 表示モード ────────────────────────────────────────────────────────────────

// 棚（ジャケット）を既定にする。丸い「レコード表示」は廃止し、盤はホームと抽出中に役割を譲る
type DisplayMode = 'jacket' | 'list'
const DISPLAY_MODE_KEY = 'megroove-library-view'

function loadDisplayMode(): DisplayMode {
  // 'list' を選んでいた人はそのまま。旧 'card'（写真グリッド）と 'record'（丸い盤）は
  // どちらもグリッド系なので、後継であるジャケットに寄せる
  return localStorage.getItem(DISPLAY_MODE_KEY) === 'list' ? 'list' : 'jacket'
}

// 一度に描く枚数。記録が増えても開いた瞬間が重くならないよう、続きは「もっと見る」で足す
const PAGE_SIZE = 60

// ─── 共通コンポーネント ────────────────────────────────────────────────────────

// 新しい順に並んだ記録を月ごとのセクションにまとめる
function groupByMonth<T>(items: T[], getISO: (item: T) => string): { label: string; items: T[] }[] {
  const groups: { label: string; items: T[] }[] = []
  for (const item of items) {
    const d = new Date(getISO(item))
    const label = `${d.getFullYear()}年${d.getMonth() + 1}月`
    const last = groups.at(-1)
    if (last && last.label === label) last.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
}

// filter を渡すと検索欄の右に「絞り込み」ボタンを出す（シンプル表示）。
// 選択中は色だけでなく数字でも示す（§9）
function SearchBox({ value, onChange, placeholder, filter }: {
  value: string; onChange: (v: string) => void; placeholder: string
  filter?: { count: number; open: boolean; onToggle: () => void }
}) {
  return (
    <div className="px-4 pb-2 flex gap-2">
      <div className="flex-1 min-w-0 flex items-center gap-2 bg-[#2E2018] rounded-xl px-3.5 py-2.5">
        <SearchIcon size={16} className="text-[#6b5a4a] shrink-0" />
        <input
          type="search"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 bg-transparent text-sm text-[#F7EFE6] outline-none placeholder-[#4a3a2a]"
        />
        {value && (
          <button type="button" onClick={() => onChange('')} aria-label="検索をクリア"
            className="text-[#6b5a4a] text-sm px-1"
          >
            ✕
          </button>
        )}
      </div>
      {filter && (
        <button type="button" onClick={filter.onToggle} aria-expanded={filter.open}
          className={`shrink-0 min-h-11 px-3 rounded-xl text-sm flex items-center gap-1.5 transition-colors ${
            filter.count > 0 || filter.open ? 'bg-[#3e3020] text-[#F7EFE6]' : 'bg-[#2E2018] text-[#CE9C68]'
          }`}
        >
          絞り込み
          {filter.count > 0 && (
            <span className="min-w-5 h-5 px-1 rounded-full bg-[#993C1D] text-[#F7EFE6] text-xs font-semibold flex items-center justify-center tabular-nums">
              {filter.count}
            </span>
          )}
        </button>
      )}
    </div>
  )
}

// 絞り込みをしまっている間も、一覧が絞られていることを1行で示す（✕ で解除）
function ActiveFilters({ labels, onClear }: { labels: string[]; onClear: () => void }) {
  if (labels.length === 0) return null
  return (
    <div className="px-4 pb-2">
      <button type="button" onClick={onClear} aria-label="絞り込みを解除"
        className="min-h-11 max-w-full px-3 rounded-full bg-[#3e3020] text-sm text-[#F7EFE6] flex items-center gap-2"
      >
        <span className="truncate">{labels.join('・')}</span>
        <span className="text-[#CE9C68] shrink-0">✕</span>
      </button>
    </div>
  )
}

type TabProps = { displayMode: DisplayMode; simple: boolean; onChangeMode: () => void }

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-3 pt-1">
      <div className="skeleton h-28" />
      <div className="skeleton h-28" />
      <div className="skeleton h-28" />
    </div>
  )
}

function StarDisplay({ rating }: { rating?: number }) {
  if (!rating) return null
  return (
    <span className="text-[#CE9C68] text-sm tracking-tight">
      {'★'.repeat(rating)}{'☆'.repeat(5 - rating)}
    </span>
  )
}

// カードグリッド（写真トップ・縦長長方形）
// ─── ブリューカード（リスト） ──────────────────────────────────────────────────

function BrewCard({ brew, bean, onClick }: { brew: Brew; bean?: Bean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full bg-[#2E2018] rounded-xl p-4 text-left active:opacity-80"
    >
      <div className="flex items-start justify-between mb-1">
        <span className="text-xs text-[#6b5a4a]">{formatBrewDateShort(brew.brewedAt)}</span>
        <StarDisplay rating={brew.rating} />
      </div>
      <p className="text-[#F7EFE6] font-medium mb-1">
        {bean?.name ?? <span className="text-[#A8916F]">{isUnknownCoffee(brew) ? '銘柄不明' : brew.method === 'drip_bag' ? '銘柄なし' : '豆の記録なし'}</span>}
      </p>
      <p className="text-xs text-[#CE9C68] mb-2">
        {bean ? ROAST_LEVEL_LABELS[bean.roastLevel] : ''}
        {brew.doseG && brew.waterG ? ` · ${calcRatio(brew.doseG, brew.waterG)}` : ''}
        {brew.tempC ? ` · ${brew.tempC}°C` : ''}
        {brew.grindSize !== undefined ? ` · 挽き目${brew.grindSize}` : ''}
      </p>
      {brew.flavors.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {brew.flavors.slice(0, 3).map(f => (
            <span key={f} className="text-xs bg-[#3e3020] text-[#CE9C68] px-2 py-0.5 rounded-full">{f}</span>
          ))}
          {brew.flavors.length > 3 && (
            <span className="text-xs text-[#6b5a4a] py-0.5">+{brew.flavors.length - 3}</span>
          )}
        </div>
      )}
    </button>
  )
}

// ─── カフェカード（リスト） ────────────────────────────────────────────────────

function CafeCard({ visit, onClick }: { visit: CafeVisit; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full bg-[#2E2018] rounded-xl p-4 text-left active:opacity-80"
    >
      <div className="flex items-start justify-between mb-1">
        <span className="text-xs text-[#6b5a4a]">{formatBrewDateShort(visit.visitedAt)}</span>
        <StarDisplay rating={visit.rating} />
      </div>
      <p className="text-[#F7EFE6] font-medium mb-1">{visit.cafeName}</p>
      {(visit.drinkName || visit.drinkType) && (
        <p className="text-xs text-[#CE9C68] mb-2">
          {visit.drinkName ?? ''}
          {visit.drinkType ? ` · ${CAFE_DRINK_TYPE_LABELS[visit.drinkType]}` : ''}
          {visit.beanOrigin ? ` · ${visit.beanOrigin}` : ''}
        </p>
      )}
      {visit.flavors.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {visit.flavors.slice(0, 3).map(f => (
            <span key={f} className="text-xs bg-[#3e3020] text-[#CE9C68] px-2 py-0.5 rounded-full">{f}</span>
          ))}
          {visit.flavors.length > 3 && (
            <span className="text-xs text-[#6b5a4a] py-0.5">+{visit.flavors.length - 3}</span>
          )}
        </div>
      )}
    </button>
  )
}

// ─── フィルタータイプ ──────────────────────────────────────────────────────────

type RatingFilter = 'all' | '3+' | '4+' | '5' | 'pending'
const RATING_FILTER_LABELS: Record<RatingFilter, string> = {
  all: 'すべて', '3+': '★3以上', '4+': '★4以上', '5': '★5のみ', pending: '評価待ち',
}
// 「評価待ち」はブリューのみ（味の評価を後から足す動線）。カフェタブは従来の4つ
const BREW_RATING_FILTERS: RatingFilter[] = ['all', '3+', '4+', '5', 'pending']
const CAFE_RATING_FILTERS: RatingFilter[] = ['all', '3+', '4+', '5']

// ─── ブリュータブ ──────────────────────────────────────────────────────────────

function BrewTab({ displayMode, simple, onChangeMode }: TabProps) {
  const navigate = useNavigate()
  const [filterOpen, setFilterOpen] = useState(false)
  const [brews, setBrews] = useState<Brew[]>([])
  const [beanMap, setBeanMap] = useState<Map<string, Bean>>(new Map())
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>('all')
  const [beanFilter, setBeanFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [dbError, setDbError] = useState(false)

  const load = useCallback(() => {
    Promise.all([getAllBrews(), getAllBeans()]).then(([bs, beans]) => {
      setBrews([...bs].reverse())
      setBeanMap(new Map(beans.map(b => [b.id, b])))
      setLoading(false)
    }).catch(() => { setDbError(true); setLoading(false) })
  }, [])

  useEffect(() => {
    load()
    // 削除アンドゥで復元されたら一覧を再読込
    window.addEventListener(DATA_RESTORED_EVENT, load)
    return () => window.removeEventListener(DATA_RESTORED_EVENT, load)
  }, [load])

  const usedBeans = useMemo(() => {
    const ids = new Set(brews.map(b => b.beanId).filter(Boolean) as string[])
    return [...ids].map(id => beanMap.get(id)).filter(Boolean) as Bean[]
  }, [brews, beanMap])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return brews.filter(b => {
      if (ratingFilter === '3+' && (b.rating ?? 0) < 3) return false
      if (ratingFilter === '4+' && (b.rating ?? 0) < 4) return false
      if (ratingFilter === '5'  && b.rating !== 5)       return false
      if (ratingFilter === 'pending' && b.rating)        return false // 未評価のみ
      if (beanFilter !== 'all' && b.beanId !== beanFilter) return false
      if (q) {
        const bean = b.beanId ? beanMap.get(b.beanId) : undefined
        const haystack = [
          bean?.name, bean?.origin, b.note, b.musicTitle, b.musicArtist, ...b.flavors,
        ].filter(Boolean).join(' ').toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [brews, ratingFilter, beanFilter, search, beanMap])

  // 一度に全件描かない。絞り込みを変えたら先頭から数え直す
  const [shown, setShown] = useState(PAGE_SIZE)
  useEffect(() => { setShown(PAGE_SIZE) }, [ratingFilter, beanFilter, search])

  const visible = useMemo(() => filtered.slice(0, shown), [filtered, shown])
  const groups = useMemo(() => groupByMonth(visible, b => b.brewedAt), [visible])
  const remaining = filtered.length - visible.length

  // 月の要約は**表示中のぶんではなく絞り込み後の全件**から作る
  // （段階読み込みで60件を超えると、枚数が「いま表示している数」になってしまうため）
  const albums = useMemo(() => calcMonthAlbums(
    filtered.map((b): MonthAlbumSource => {
      const bean = b.beanId ? beanMap.get(b.beanId) : undefined
      return {
        id: b.id,
        at: b.brewedAt,
        // 不明（何を飲んだか分からない感想）は月の平均とベストに入れない。枚数には数える
        rating: countsForTaste(b) ? b.rating : undefined,
        photoDataUrl: b.photoDataUrl,
        seed: bean?.origin || bean?.name,
        roastLevel: bean?.roastLevel,
      }
    }),
  ), [filtered, beanMap])

  // 絞り込み0件からの復帰。検索・評価・豆のすべてを初期状態に戻す
  const clearFilters = () => {
    setSearch('')
    setRatingFilter('all')
    setBeanFilter('all')
  }

  // 検索は欄に見えているので、ここでは評価と豆だけを数える
  const filterLabels = [
    ...(ratingFilter !== 'all' ? [RATING_FILTER_LABELS[ratingFilter]] : []),
    ...(beanFilter !== 'all' ? [beanMap.get(beanFilter)?.name ?? '豆'] : []),
  ]
  const showChips = !simple || filterOpen

  return (
    <>
      {dbError && (
        <div className="mx-4 mt-3 bg-[#3e1a0a] border border-[#993C1D]/40 rounded-xl px-4 py-3 text-sm text-[#CE9C68]">
          データの読み込みに失敗しました。ブラウザを再読み込みしてください。
        </div>
      )}
      {/* 検索 */}
      <SearchBox value={search} onChange={setSearch} placeholder="豆名・産地・メモ・フレーバーで検索"
        filter={simple ? { count: filterLabels.length, open: filterOpen, onToggle: () => setFilterOpen(o => !o) } : undefined} />
      {simple && !filterOpen && (
        <ActiveFilters labels={filterLabels} onClear={() => { setRatingFilter('all'); setBeanFilter('all') }} />
      )}

      {/* 評価フィルタ（シンプル表示では「絞り込み」を押したときだけ） */}
      {showChips && <div className="px-4 pb-2 flex gap-2 overflow-x-auto no-scrollbar">
        {BREW_RATING_FILTERS.map(key => (
          <button key={key} type="button" onClick={() => setRatingFilter(key)}
            className={`flex-shrink-0 min-h-11 px-4 rounded-full text-sm transition-colors ${
              ratingFilter === key ? 'bg-[#993C1D] text-[#F7EFE6]' : 'bg-[#2E2018] text-[#CE9C68]'
            }`}
          >
            {RATING_FILTER_LABELS[key]}
          </button>
        ))}
      </div>}

      {/* 豆フィルタ */}
      {showChips && usedBeans.length >= 2 && (
        <div className="px-4 pb-3 flex gap-2 overflow-x-auto no-scrollbar">
          <button type="button" onClick={() => setBeanFilter('all')}
            className={`flex-shrink-0 min-h-11 px-3 rounded-full text-xs transition-colors ${
              beanFilter === 'all' ? 'bg-[#3e3020] text-[#F7EFE6]' : 'bg-transparent text-[#A8916F]'
            }`}
          >
            すべての豆
          </button>
          {usedBeans.map(bean => (
            <button key={bean.id} type="button"
              onClick={() => setBeanFilter(bean.id === beanFilter ? 'all' : bean.id)}
              className={`flex-shrink-0 min-h-11 px-3 rounded-full text-xs transition-colors ${
                beanFilter === bean.id ? 'bg-[#3e3020] text-[#F7EFE6]' : 'bg-transparent text-[#A8916F]'
              }`}
            >
              {bean.name}
            </button>
          ))}
        </div>
      )}

      {/* 一覧（月ごとのセクション） */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {loading ? (
          <LoadingSkeleton />
        ) : brews.length === 0 ? (
          <EmptyState
            title="まだ棚が空です"
            description="淹れた一杯を記録すると、ここに1枚ずつ並びます"
            action={{ label: '最初の一杯を記録する', onClick: () => navigate('/brew') }}
          />
        ) : filtered.length === 0 ? (
          // 行き止まりにしない: 1タップで絞り込みを解除して一覧に戻れるようにする
          <EmptyState
            title="この条件に合う記録はありません"
            action={{ label: '絞り込みを解除', onClick: clearFilters }}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map(group => (
              <div key={group.label} className="flex flex-col gap-3">
                <MonthAlbum album={albums.get(group.label) ?? { label: group.label, count: group.items.length, avgRating: null }} />
                {displayMode === 'list' ? (
                  <div className="flex flex-col gap-3">
                    {group.items.map(brew => (
                      <BrewCard key={brew.id} brew={brew}
                        bean={brew.beanId ? beanMap.get(brew.beanId) : undefined}
                        onClick={() => navigate(`/library/${brew.id}`)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {group.items.map(brew => {
                      const bean = brew.beanId ? beanMap.get(brew.beanId) : undefined
                      const fallback = isUnknownCoffee(brew) ? '銘柄不明' : brew.method === 'drip_bag' ? '銘柄なし' : '豆なし'
                      // 色は産地から。産地が無ければ豆名で代用する（どちらも無ければ既定色）
                      return (
                        <Jacket
                          key={brew.id}
                          photoUrl={brew.photoDataUrl}
                          color={jacketColor(bean?.origin || bean?.name, bean?.roastLevel)}
                          // 上＝豆名（大）／下＝産地。記録詳細・リスト表示と同じく豆名を主にそろえる
                          title={bean?.name ?? bean?.origin ?? fallback}
                          subtitle={bean?.name ? bean.origin : undefined}
                          caption={`${bean ? ROAST_LEVEL_LABELS[bean.roastLevel] + ' · ' : ''}${formatBrewDateShort(brew.brewedAt)}`}
                          rating={brew.rating}
                          unrated={!brew.rating}
                          onClick={() => navigate(`/library/${brew.id}`)}
                        />
                      )
                    })}
                  </div>
                )}
              </div>
            ))}

            {remaining > 0 && (
              <button
                type="button"
                onClick={() => setShown(n => n + PAGE_SIZE)}
                className="w-full min-h-11 rounded-xl border border-[#3e3020] text-sm text-[#CE9C68] active:opacity-70"
              >
                もっと見る（あと{remaining}件）
              </button>
            )}
          </div>
        )}
        {!loading && (
          <div className="flex justify-center mt-4">
            <ViewModeLink simple={simple} onToggle={onChangeMode} simpleLabel="こだわり表示にする（絞り込みを常に出す）" />
          </div>
        )}
      </div>
    </>
  )
}

// ─── カフェタブ ────────────────────────────────────────────────────────────────

function CafeTab({ displayMode, simple, onChangeMode }: TabProps) {
  const navigate = useNavigate()
  const [filterOpen, setFilterOpen] = useState(false)
  const [visits, setVisits] = useState<CafeVisit[]>([])
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    getAllCafeVisits()
      .then(vs => { setVisits([...vs].reverse()); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
    window.addEventListener(DATA_RESTORED_EVENT, load)
    return () => window.removeEventListener(DATA_RESTORED_EVENT, load)
  }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return visits.filter(v => {
      if (ratingFilter === '3+' && (v.rating ?? 0) < 3) return false
      if (ratingFilter === '4+' && (v.rating ?? 0) < 4) return false
      if (ratingFilter === '5'  && v.rating !== 5)       return false
      if (q) {
        const haystack = [
          v.cafeName, v.drinkName, v.beanOrigin, v.note, ...v.flavors,
        ].filter(Boolean).join(' ').toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [visits, ratingFilter, search])

  const [shown, setShown] = useState(PAGE_SIZE)
  useEffect(() => { setShown(PAGE_SIZE) }, [ratingFilter, search])

  const visible = useMemo(() => filtered.slice(0, shown), [filtered, shown])
  const groups = useMemo(() => groupByMonth(visible, v => v.visitedAt), [visible])
  const remaining = filtered.length - visible.length

  const albums = useMemo(() => calcMonthAlbums(
    filtered.map((v): MonthAlbumSource => ({
      id: v.id,
      at: v.visitedAt,
      rating: v.rating,
      photoDataUrl: v.photoDataUrl,
      seed: v.beanOrigin || v.cafeName,
    })),
  ), [filtered])

  // 絞り込み0件からの復帰（カフェタブは検索と評価の2つ）
  const clearFilters = () => {
    setSearch('')
    setRatingFilter('all')
  }

  const filterLabels = ratingFilter !== 'all' ? [RATING_FILTER_LABELS[ratingFilter]] : []

  return (
    <>
      <SearchBox value={search} onChange={setSearch} placeholder="カフェ名・ドリンク・メモで検索"
        filter={simple ? { count: filterLabels.length, open: filterOpen, onToggle: () => setFilterOpen(o => !o) } : undefined} />
      {simple && !filterOpen && <ActiveFilters labels={filterLabels} onClear={() => setRatingFilter('all')} />}
      {(!simple || filterOpen) && <div className="px-4 pb-2 flex gap-2 overflow-x-auto no-scrollbar">
        {CAFE_RATING_FILTERS.map(key => (
          <button key={key} type="button" onClick={() => setRatingFilter(key)}
            className={`flex-shrink-0 min-h-11 px-4 rounded-full text-sm transition-colors ${
              ratingFilter === key ? 'bg-[#993C1D] text-[#F7EFE6]' : 'bg-[#2E2018] text-[#CE9C68]'
            }`}
          >
            {RATING_FILTER_LABELS[key]}
          </button>
        ))}
      </div>}

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {loading ? (
          <LoadingSkeleton />
        ) : visits.length === 0 ? (
          <EmptyState
            title="カフェの記録はまだありません"
            description="お店で飲んだ一杯も、同じ棚に残せます"
            action={{ label: 'カフェの一杯を記録する', onClick: () => navigate('/cafe') }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="この条件に合う記録はありません"
            action={{ label: '絞り込みを解除', onClick: clearFilters }}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map(group => (
              <div key={group.label} className="flex flex-col gap-3">
                <MonthAlbum album={albums.get(group.label) ?? { label: group.label, count: group.items.length, avgRating: null }} />
                {displayMode === 'list' ? (
                  <div className="flex flex-col gap-3">
                    {group.items.map(visit => (
                      <CafeCard key={visit.id} visit={visit}
                        onClick={() => navigate(`/cafe/${visit.id}`)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {group.items.map(visit => {
                      const sub = visit.drinkName
                        ?? (visit.drinkType ? CAFE_DRINK_TYPE_LABELS[visit.drinkType] : undefined)
                      // カフェ記録は焙煎度を持たないので、色は産地かカフェ名から（濃さは一定）
                      return (
                        <Jacket
                          key={visit.id}
                          photoUrl={visit.photoDataUrl}
                          color={jacketColor(visit.beanOrigin || visit.cafeName)}
                          title={visit.cafeName}
                          subtitle={sub}
                          caption={formatBrewDateShort(visit.visitedAt)}
                          rating={visit.rating}
                          onClick={() => navigate(`/cafe/${visit.id}`)}
                        />
                      )
                    })}
                  </div>
                )}
              </div>
            ))}

            {remaining > 0 && (
              <button
                type="button"
                onClick={() => setShown(n => n + PAGE_SIZE)}
                className="w-full min-h-11 rounded-xl border border-[#3e3020] text-sm text-[#CE9C68] active:opacity-70"
              >
                もっと見る（あと{remaining}件）
              </button>
            )}
          </div>
        )}
        {!loading && (
          <div className="flex justify-center mt-4">
            <ViewModeLink simple={simple} onToggle={onChangeMode} simpleLabel="こだわり表示にする（絞り込みを常に出す）" />
          </div>
        )}
      </div>
    </>
  )
}

// ─── LibraryPage ──────────────────────────────────────────────────────────────

type LibTab = 'brew' | 'cafe'

export default function LibraryPage() {
  const location = useLocation()
  const initTab: LibTab = (location.state as { tab?: LibTab } | null)?.tab ?? 'brew'
  const [tab, setTab] = useState<LibTab>(initTab)
  // カフェ記録（サブ機能）がオフなら、タブを出さずブリューだけにする（数え終わるまでも出さない）
  const cafeOn = useCafeEnabled()
  const activeTab: LibTab = cafeOn ? tab : 'brew'
  const [displayMode, setDisplayMode] = useState<DisplayMode>(loadDisplayMode)

  const [viewMode, setViewMode] = useState(() => loadSettings().viewMode)
  const toggleViewMode = () => {
    const next = viewMode === 'simple' ? 'detailed' : 'simple'
    setViewMode(next)
    saveSettings({ ...loadSettings(), viewMode: next })
  }

  const changeMode = (m: DisplayMode) => {
    setDisplayMode(m)
    localStorage.setItem(DISPLAY_MODE_KEY, m)
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* ヘッダー */}
      <div className="px-4 pt-5 pb-3 flex items-center justify-between">
        <h2 className="text-xl font-semibold text-[#F7EFE6]">ライブラリ</h2>
        {/* 表示モード切り替え */}
        <div className="flex gap-0.5 bg-[#2e2018] rounded-xl p-1">
          {(['jacket', 'list'] as DisplayMode[]).map(m => (
            <button
              key={m}
              type="button"
              onClick={() => changeMode(m)}
              aria-pressed={displayMode === m}
              className={`w-10 h-9 flex items-center justify-center rounded-lg transition-colors ${
                displayMode === m ? 'bg-[#993C1D] text-[#F7EFE6]' : 'text-[#A8916F]'
              }`}
              aria-label={m === 'jacket' ? '棚（ジャケット）表示' : 'リスト表示'}
            >
              {m === 'jacket' ? <GridIcon size={16} /> : <ListIcon size={16} />}
            </button>
          ))}
        </div>
      </div>

      {/* 記録｜ストック（2026-12-14 ストックをライブラリに組み込んだ） */}
      <LibrarySwitch current="records" />

      {/* あの日の一杯（1年前の同日±3日に記録があるときだけ。ホームから移した） */}
      <OnThisDayCard />

      {/* タブバー（カフェ記録がオンのときだけ） */}
      {cafeOn && <div className="flex border-b border-[#2e2018] mb-1">
        {(['brew', 'cafe'] as LibTab[]).map(t => (
          <button key={t} type="button" onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={`w-1/2 min-h-11 py-2.5 text-sm font-medium transition-colors border-b-2 flex items-center justify-center gap-1.5 ${
              tab === t
                ? 'text-[#CE9C68] border-[#993C1D]'
                : 'text-[#A8916F] border-transparent'
            }`}
          >
            {t === 'brew' ? <CupIcon size={15} /> : <CafeIcon size={15} />}
            {t === 'brew' ? 'ブリュー' : 'カフェ'}
            {/* A面/B面 は世界観の小さな符牒。選択中にだけ静かに添え、
                「何のタブか」は「ブリュー」「カフェ」の語が受け持つ（読めない人の邪魔をしない） */}
            {tab === t && (
              <span className="text-[10px] text-[#A8916F] font-normal">
                {t === 'brew' ? 'A面' : 'B面'}
              </span>
            )}
          </button>
        ))}
      </div>}

      {activeTab === 'brew'
        ? <BrewTab displayMode={displayMode} simple={viewMode === 'simple'} onChangeMode={toggleViewMode} />
        : <CafeTab displayMode={displayMode} simple={viewMode === 'simple'} onChangeMode={toggleViewMode} />
      }
    </div>
  )
}
