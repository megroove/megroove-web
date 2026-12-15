import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Bean } from '../db'
import {
  getAllBrews, getAllBeans, getAllCafeVisits, putBean, loadSettings, saveSettings,
  withSaveTimeout, saveErrorMessage,
} from '../db'
import type { ContinentProgress, PassportStamp, RarityProgress } from '../components/passport/passportStats'
import { calcPassport, listBeansMissingOrigin } from '../components/passport/passportStats'
import { recordsByCountry, type MapRecord } from '../components/passport/mapRecords'
import CountrySheet from '../components/passport/CountrySheet'
import { WORLD_ASPECT } from '../components/passport/mapGeometry'
import CountryJacket from '../components/passport/CountryJacket'
import { DeckBuildCard, DeckBuildSheet } from '../components/passport/DeckBuildCard'
import { chooseStarter, earnedParts, loadDeckBuild, ownedDecks, saveDeckBuild, settleBuild, type DeckBuild } from '../components/home/deckBuild'
import { DECK_THEMES, deckTheme, type DeckThemeId } from '../components/home/deckTheme'
import { RARITY_STYLE, rarityOf } from '../components/passport/rarity'
import OriginInput from '../components/OriginInput'
import EmptyState from '../components/EmptyState'
import { useToast } from '../components/Toast'
import { GlobeIcon } from '../components/icons'

// 世界地図は地図の形（約85KB）を抱えるので、開いたときだけ読み込む
const WorldMap = lazy(() => import('../components/passport/WorldMap'))

/** 地図を読み込む間の場所取り（全体表示と同じ比率＝出てきたときに下がずれない） */
function MapSkeleton() {
  return <div className="skeleton -mx-4 w-[calc(100%+2rem)] !rounded-none" style={{ aspectRatio: `${WORLD_ASPECT}` }} />
}

type PassportView = 'stamps' | 'map'
const VIEW_KEY = 'megroove-passport-view'
function loadView(): PassportView {
  try { return localStorage.getItem(VIEW_KEY) === 'map' ? 'map' : 'stamps' } catch { return 'stamps' }
}

// 押されたスタンプ＝7インチ盤のジャケット（2026-12-14 ユーザー選択 案B。CountryJacket）。
// シングルで味わった国はジャケットが完成し、ブレンドでしか出会っていない国は盤だけ（スリーブは破線）。
// ブレンドを薄まりではなく「いつかシングルで味わってジャケットを揃える」次の目標にするため。
// 稀少度は箔の金属と枠の形で見せ、階級名は必ず文字でも出す（§9）
function Stamp({ stamp }: { stamp: PassportStamp }) {
  const rank = RARITY_STYLE[stamp.rarity]
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <CountryJacket country={stamp.country} rarity={stamp.rarity} state={stamp.single ? 'single' : 'blend'} />
      <p className="text-[12px] text-[#F7EFE6] font-semibold leading-tight line-clamp-2 mt-0.5">{stamp.country}</p>
      <p className="text-[10px] text-[#A8916F] leading-tight">
        {!stamp.single && <span className="text-[#CE9C68]">ブレンド · </span>}
        {stamp.count}杯{stamp.avgRating != null && <> · ★{stamp.avgRating}</>}
      </p>
      <p className="text-[10px] font-semibold leading-tight" style={{ color: rank.color }}>{rank.label}</p>
    </div>
  )
}

// まだ出会っていない国。空のスリーブに国の形を破線で。押しつけがましくならないよう静かにしつつ、
// **稀少度の名前は出す**（どの当たりが残っているかが見えるほうが追いかけたくなる）
function EmptySlot({ country }: { country: string }) {
  const rarity = rarityOf(country)
  return (
    <div className="flex flex-col gap-1 min-w-0 opacity-80">
      {rarity && <CountryJacket country={country} rarity={rarity} state="none" />}
      <p className="text-[12px] text-[#A8916F] leading-tight line-clamp-2 mt-0.5">{country}</p>
      {rarity && <p className="text-[10px] font-semibold leading-tight" style={{ color: RARITY_STYLE[rarity].color }}>{RARITY_STYLE[rarity].label}</p>}
    </div>
  )
}

// 稀少度ごとの進捗。階級名は必ずテキストで出す（色だけで語らない・§9）
function RarityRow({ progress }: { progress: RarityProgress }) {
  const rank = RARITY_STYLE[progress.rarity]
  const done = progress.visited >= progress.total
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="w-3.5 h-3.5 rounded-full border-2 shrink-0"
        style={{ borderColor: rank.color, boxShadow: rank.shadow, background: done ? rank.color : 'transparent' }}
      />
      <span className="text-xs font-semibold shrink-0" style={{ color: rank.color }}>{rank.label}</span>
      <span className="text-[11px] text-[#A8916F] flex-1 truncate">{rank.hint}</span>
      <span className="text-xs text-[#F7EFE6] tabular-nums shrink-0">
        {progress.visited}<span className="text-[#A8916F]"> / {progress.total}</span>
      </span>
    </div>
  )
}

function ContinentSection({ progress }: { progress: ContinentProgress }) {
  // 未踏は既定で畳む。全部広げると「埋まっていない」ほうが主役になってしまう
  const [showUnvisited, setShowUnvisited] = useState(false)
  const pct = progress.total > 0 ? (progress.visited / progress.total) * 100 : 0

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-[#F7EFE6] font-semibold">{progress.continent}</p>
        <p className="text-xs text-[#A8916F] tabular-nums">
          {progress.visited}<span className="text-[#6b5a4a]"> / {progress.total}</span>
        </p>
      </div>

      {/* 進捗。埋まった分だけコーラルで満ちる */}
      <div className="h-1.5 rounded-full bg-[#2E2018] overflow-hidden">
        <div className="h-full rounded-full bg-[#993C1D]" style={{ width: `${pct}%` }} />
      </div>

      {progress.stamps.length > 0 && (
        <div className="grid grid-cols-3 gap-x-3 gap-y-4">
          {progress.stamps.map(s => <Stamp key={s.country} stamp={s} />)}
        </div>
      )}

      {progress.unvisited.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowUnvisited(v => !v)}
            aria-expanded={showUnvisited}
            className="self-start min-h-11 text-xs text-[#A8916F] active:opacity-70"
          >
            {showUnvisited ? '▲ 閉じる' : `▽ まだ出会っていない ${progress.unvisited.length} か国`}
          </button>
          {showUnvisited && (
            <div className="grid grid-cols-3 gap-x-3 gap-y-4">
              {progress.unvisited.map(c => <EmptySlot key={c} country={c} />)}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function PassportPage() {
  const navigate = useNavigate()
  const showToast = useToast()

  const [brews, setBrews] = useState<Awaited<ReturnType<typeof getAllBrews>>>([])
  const [beans, setBeans] = useState<Bean[]>([])
  const [visits, setVisits] = useState<Awaited<ReturnType<typeof getAllCafeVisits>>>([])
  const [loading, setLoading] = useState(true)
  const [dbError, setDbError] = useState(false)

  // 産地未登録の豆を、この画面で直接埋められるようにする
  const [editingBeanId, setEditingBeanId] = useState<string | null>(null)
  const [originDraft, setOriginDraft] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    Promise.all([getAllBrews(), getAllBeans(), getAllCafeVisits()])
      .then(([bs, bn, vs]) => { setBrews(bs); setBeans(bn); setVisits(vs) })
      .catch(() => setDbError(true))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const passport = useMemo(() => calcPassport(brews, beans, visits), [brews, beans, visits])

  // レコード台の組み立て。部品は記録から数え、そろっていれば開いたときに完成させる（さかのぼって数えた部品でも完成する）
  const [deckBuild, setDeckBuild] = useState<DeckBuild>(loadDeckBuild)
  // 届いた部品＝シングルで味わった国の、稀少度ごとの部品の合計
  const earned = useMemo(() => earnedParts(passport.stamps), [passport.stamps])
  const [deckSheet, setDeckSheet] = useState(false)
  const [justCompleted, setJustCompleted] = useState<DeckThemeId | null>(null)
  const [currentDeck, setCurrentDeck] = useState<DeckThemeId>(() => deckTheme(loadSettings().deckTheme, ownedDecks(loadDeckBuild())).id)
  const applyDeck = useCallback((id: DeckThemeId) => {
    saveSettings({ ...loadSettings(), deckTheme: id })
    setCurrentDeck(id)
    showToast('ホームのレコード台を変えました', { type: 'success' })
  }, [showToast])
  // quiet＝シートの中で完成したとき（シートの先頭で見せるのでトーストは重ねない）
  const settle = useCallback((b: DeckBuild, quiet = false) => {
    const { build, completed } = settleBuild(b, earned)
    saveDeckBuild(build)
    setDeckBuild(build)
    if (completed) {
      setJustCompleted(completed)
      if (quiet) return
      const name = DECK_THEMES.find(t => t.id === completed)?.name
      showToast(`レコード台「${name}」が完成しました`, {
        type: 'success',
        action: { label: 'ホームで使う', onClick: () => applyDeck(completed) },
      })
    }
  }, [earned, showToast, applyDeck])
  useEffect(() => {
    if (!loading) settle(loadDeckBuild())
  }, [loading, settle])
  const pickTarget = (id: DeckThemeId) => settle({ ...deckBuild, target: id }, true)
  // 最初の1台を決めたら、そのままホームの台にする
  const pickStarter = (id: DeckThemeId) => {
    const next = chooseStarter(deckBuild, id)
    saveDeckBuild(next)
    setDeckBuild(next)
    applyDeck(id)
  }
  const mapRecords = useMemo(() => recordsByCountry(brews, beans, visits), [brews, beans, visits])
  const [view, setView] = useState<PassportView>(loadView)
  const changeView = (v: PassportView) => {
    setView(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* 覚えられなくても表示は切り替わる */ }
  }
  const [sheetCountries, setSheetCountries] = useState<string[] | null>(null)
  const openRecord = (r: MapRecord) => navigate(r.kind === 'brew' ? `/library/${r.id}` : `/cafe/${r.id}`)
  const missing = useMemo(() => listBeansMissingOrigin(brews, beans), [brews, beans])
  const recentOrigins = useMemo(
    () => [...new Set(beans.map(b => b.origin).filter((o): o is string => !!o?.trim()))],
    [beans],
  )

  const saveOrigin = async (bean: Bean) => {
    const origin = originDraft.trim()
    if (!origin || saving) return
    setSaving(true)
    try {
      await withSaveTimeout(putBean({ ...bean, origin }))
      setEditingBeanId(null)
      setOriginDraft('')
      load()
      showToast(`${bean.name} の産地を登録しました`, { type: 'success' })
    } catch (e) {
      console.error('[megroove] 産地の保存に失敗しました:', e)
      showToast(saveErrorMessage(e), { type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  // 産地未登録の豆（パスポートが埋まらない最大の原因なので、ここで直せる）
  const missingCard = missing.length > 0 && (
          <div className="bg-[#2E2018] rounded-xl p-4 flex flex-col gap-3">
      <div>
        <p className="text-sm text-[#F7EFE6] font-medium">
          産地が未登録の豆が {missing.length} 件あります
        </p>
        <p className="text-xs text-[#A8916F] mt-1 leading-relaxed">
          登録すると、その杯数ぶんスタンプが増えます。袋の表示や購入ページで確認できます。
          ブレンドの豆は、ストックの豆編集から複数の産地を入れられます。
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {missing.slice(0, 8).map(({ bean, count }) => (
          <div key={bean.id} className="bg-[#1a0a05] rounded-lg p-3 flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-[#F7EFE6] truncate">{bean.name}</p>
              <p className="text-[11px] text-[#A8916F] shrink-0">{count}杯</p>
            </div>

            {editingBeanId === bean.id ? (
              <div className="flex flex-col gap-2">
                <OriginInput
                  value={originDraft}
                  onChange={setOriginDraft}
                  recentOrigins={recentOrigins}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => saveOrigin(bean)}
                    disabled={!originDraft.trim() || saving}
                    className="flex-1 min-h-11 rounded-xl bg-[#993C1D] text-[#F7EFE6] text-sm font-semibold active:opacity-80 disabled:opacity-40"
                  >
                    {saving ? '保存中...' : '登録する'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditingBeanId(null); setOriginDraft('') }}
                    className="min-h-11 px-4 rounded-xl text-sm text-[#A8916F] active:opacity-70"
                  >
                    やめる
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setEditingBeanId(bean.id); setOriginDraft('') }}
                className="self-start min-h-11 px-3 rounded-full border border-[#3e3020] text-xs text-[#CE9C68] active:opacity-70"
              >
                産地を登録する
              </button>
            )}
          </div>
        ))}
        {missing.length > 8 && (
          <p className="text-[11px] text-[#A8916F] text-center">
            ほか {missing.length - 8} 件はストックから登録できます
          </p>
        )}
      </div>
    </div>
  )

  const pct = (passport.visitedCount / passport.totalCountries) * 100

  return (
    <div className="flex flex-col flex-1 overflow-y-auto">
      {/* 下タブの1つ（2026-12-14 段階5）なので「戻る」は置かない。見出しはほかのタブと同じ大きさ */}
      <div className="px-4 pt-5 pb-3 border-b border-[#2e2018]">
        <h2 className="text-xl font-semibold text-[#F7EFE6]">産地パスポート</h2>
      </div>

      <div className="px-4 py-5 flex flex-col gap-6">
        {dbError && (
          <div className="bg-[#3e1a0a] border border-[#993C1D]/40 rounded-xl px-4 py-3 text-sm text-[#CE9C68]">
            データの読み込みに失敗しました。
          </div>
        )}

        {/* スタンプ帳／世界地図。選択は色に加えて太字と下線でも示す（§9） */}
        <div className="grid grid-cols-2 bg-[#2E2018] rounded-xl p-1" role="tablist">
          {([['stamps', 'スタンプ帳'], ['map', '世界地図']] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={view === k}
              onClick={() => changeView(k)}
              className={`min-h-11 rounded-lg text-sm active:opacity-80 ${
                view === k ? 'bg-[#993C1D] text-[#F7EFE6] font-semibold underline underline-offset-4 decoration-[#F7EFE6]/50' : 'text-[#CE9C68]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {view === 'map' && (loading ? <MapSkeleton /> : (
          <Suspense fallback={<MapSkeleton />}>
            <WorldMap
              stamps={passport.stamps}
              records={mapRecords}
              onOpenCountries={setSheetCountries}
            />
          </Suspense>
        ))}

        {/* 全体の進捗。まず「いくつ集めたか」を見せる */}
        <div className="bg-[#2E2018] rounded-xl p-5 flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-[#CE9C68]">出会った産地</p>
              <p className="text-3xl font-bold text-[#F7EFE6] tabular-nums mt-0.5">
                {passport.visitedCount}
                <span className="text-base font-normal text-[#A8916F]"> / {passport.totalCountries}</span>
              </p>
            </div>
            <p className="text-xs text-[#A8916F] tabular-nums">
              {Math.round(pct)}%
            </p>
          </div>
          <div className="h-2 rounded-full bg-[#1a0a05] overflow-hidden">
            <div className="h-full rounded-full bg-[#993C1D]" style={{ width: `${pct}%` }} />
          </div>

          {/* シングルで味わった国は内数で見せる。ブレンドだけの国は「次の目標」として残る */}
          {passport.visitedCount > passport.singleCount ? (
            <p className="text-[11px] text-[#A8916F]">
              シングルで味わった <span className="text-[#F7EFE6] tabular-nums">{passport.singleCount}</span>
              {' · '}ブレンドでだけ{' '}
              <span className="text-[#F7EFE6] tabular-nums">{passport.visitedCount - passport.singleCount}</span>
            </p>
          ) : null}

          {/* 稀少度の内訳。上の階級ほど出会いにくい＝見つけたときの当たりが大きい */}
          <div className="border-t border-[#3e3020] pt-3 flex flex-col gap-2">
            {passport.byRarity.map(r => <RarityRow key={r.rarity} progress={r} />)}
            <p className="text-[10px] text-[#A8916F] leading-relaxed mt-0.5">
              稀少度は日本で豆を入手できる難しさの目安です。43か国はすべて実際にコーヒーを生産しています。
            </p>
          </div>
        </div>

        {/* 組み立て中のレコード台（パスポートのご褒美）。小さく置いてジャケットを押し出さない */}
        {!loading && (
          <DeckBuildCard build={deckBuild} earned={earned} onOpen={() => setDeckSheet(true)} />
        )}
        {deckSheet && (
          <DeckBuildSheet
            build={deckBuild}
            earned={earned}
            current={currentDeck}
            completed={justCompleted}
            onPickTarget={pickTarget}
            onChooseStarter={pickStarter}
            onUse={applyDeck}
            onClose={() => { setDeckSheet(false); setJustCompleted(null) }}
          />
        )}

        {/* 産地未登録の豆: まだ1か国も無い人には、ここが唯一の次の一歩なので上に出す */}
        {passport.visitedCount === 0 && missingCard}

        {view === 'map' ? null : loading ? (
          <p className="text-[#A8916F] text-sm text-center py-12">読み込み中...</p>
        ) : passport.visitedCount === 0 && missing.length === 0 ? (
          <EmptyState
            title="まだスタンプがありません"
            description="豆やカフェ記録に産地を登録すると、ここに押されていきます"
            action={{ label: 'ストックを開く', onClick: () => navigate('/stock') }}
          />
        ) : (
          <div className="flex flex-col gap-6">
            {passport.byContinent.map(p => (
              <ContinentSection key={p.continent} progress={p} />
            ))}
          </div>
        )}

        {sheetCountries && (
          <CountrySheet
            stamps={sheetCountries.map(c => passport.stamps.find(s => s.country === c)!).filter(Boolean)}
            records={mapRecords}
            onOpenRecord={openRecord}
            onClose={() => setSheetCountries(null)}
          />
        )}

        {/* マスターに無い書き方で入力された産地。捨てずに拾って見せる */}
        {passport.unknownOrigins.length > 0 && (
          <div className="bg-[#2E2018] rounded-xl p-4">
            <p className="text-xs text-[#CE9C68] mb-2 flex items-center gap-1.5">
              <GlobeIcon size={13} /> その他の産地
            </p>
            <div className="flex flex-wrap gap-2">
              {passport.unknownOrigins.map(o => (
                <span key={o} className="bg-[#3e3020] text-[#CE9C68] text-xs px-3 py-1 rounded-full">
                  {o}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 産地未登録の豆は一番下（2026-12-14 ユーザー要望）。件数が多いと、ジャケットに辿り着くまでのスクロールが長くなり気づきにくいため */}
        {passport.visitedCount > 0 && missingCard}
      </div>
    </div>
  )
}
