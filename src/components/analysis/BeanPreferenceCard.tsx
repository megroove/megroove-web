import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import type { BeanPreference, PrefBucket } from './beanPreference'
import { MIN_COUNT, MIN_TOTAL, MIN_REGIONS_FOR_RADAR } from './beanPreference'
import { stampGlyph } from '../passport/flag'

// 「豆の好み」— 星と豆の情報だけで作る好みの見取り図（カッピング不要）。
// 値はすべて「平均の星」。2杯未満は平均を出さず薄く表示する（母数の小さい値で誤解させない）。
// 色だけで区別しない（§9）: 薄い項目も杯数「(1)」と「—」を文字で出す。

const ROAST_SHORT: Record<string, string> = {
  'light': '浅', 'light-medium': '中浅', 'medium': '中', 'medium-dark': '中深', 'dark': '深',
}

// 星は 1〜5 なので、1 を底にして差を見やすくする（0 を底にすると 3.9 と 4.6 の差がつぶれる）
const ratio = (avg: number | null) => (avg === null ? 0 : Math.max(0, Math.min(1, (avg - 1) / 4)))
const fmt = (avg: number | null) => (avg === null ? '—' : avg.toFixed(1))

function SubHeading({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h4 className="text-xs font-semibold text-[#CE9C68]">{children}</h4>
      {note && <span className="text-[11px] text-[#A8916F]">{note}</span>}
    </div>
  )
}

// ─── 横棒（地域が少ないうち・精製） ─────────────────────────────────────────
function Bars({ items, label }: { items: PrefBucket[]; label?: (k: string) => string }) {
  return (
    <ul className="space-y-1.5">
      {items.map(b => {
        const weak = b.avgRating === null
        return (
          <li key={b.key} className="flex items-center gap-2 text-xs">
            <span className={`w-24 shrink-0 truncate ${weak ? 'text-[#A8916F]' : 'text-[#F7EFE6]'}`}>
              {label ? label(b.key) : b.key}
            </span>
            <span className="flex-1 h-2.5 rounded-full bg-[#1a0a05] overflow-hidden">
              <span
                className="block h-full rounded-full"
                style={{
                  width: weak ? '6%' : `${Math.max(6, ratio(b.avgRating) * 100)}%`,
                  background: weak ? '#5a4632' : '#993C1D',
                }}
              />
            </span>
            <span className={`w-16 shrink-0 text-right tabular-nums ${weak ? 'text-[#A8916F]' : 'text-[#F7EFE6]'}`}>
              {fmt(b.avgRating)} <span className="text-[#A8916F]">({b.count})</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

// ─── 焙煎度の「山」（浅→深。順序のある物差しなのでレーダーにしない） ─────────────
function RoastMountain({ roasts }: { roasts: PrefBucket[] }) {
  const H = 72
  return (
    <div className="grid grid-cols-5 gap-2 items-end">
      {roasts.map(b => {
        const weak = b.avgRating === null
        return (
          <div key={b.key} className="flex flex-col items-center gap-1">
            <div className="w-full flex items-end justify-center" style={{ height: H }}>
              <div
                className="w-7 rounded-t-md"
                style={{
                  height: weak ? 6 : Math.max(8, ratio(b.avgRating) * H),
                  background: weak ? '#5a4632' : '#993C1D',
                }}
              />
            </div>
            <span className={`text-xs ${weak ? 'text-[#A8916F]' : 'text-[#F7EFE6]'}`}>{ROAST_SHORT[b.key]}</span>
            <span className={`text-[11px] tabular-nums ${weak ? 'text-[#A8916F]' : 'text-[#F7EFE6]'}`}>{fmt(b.avgRating)}</span>
            <span className="text-[10px] text-[#A8916F] tabular-nums">({b.count})</span>
          </div>
        )
      })}
    </div>
  )
}

// ─── 地域の6軸レーダー ────────────────────────────────────────────────────
// 既存の 5軸 RadarChart（カッピング用）とは別に持つ。軸の数・ラベル・欠けた軸の扱いが違うため
function RegionRadar({ regions }: { regions: PrefBucket[] }) {
  const n = regions.length
  const CX = 150, CY = 112, R = 70, LR = R + 20
  const pt = (i: number, r: number): [number, number] => {
    const a = (-90 + (360 / n) * i) * (Math.PI / 180)
    return [CX + r * Math.cos(a), CY + r * Math.sin(a)]
  }
  const poly = (f: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => pt(i, f(i)).join(',')).join(' ')

  return (
    // 左右のラベル（「北米・オセアニア」など）が切れないよう、描画範囲を左右に広げておく
    <svg viewBox="-36 0 372 232" className="w-full max-w-[340px] mx-auto block" role="img"
      aria-label={`産地の地域ごとの平均の星: ${regions.map(r => `${r.key} ${fmt(r.avgRating)}`).join('、')}`}>
      {[0.25, 0.5, 0.75, 1].map(l => (
        <polygon key={l} points={poly(() => R * l)} fill="none" stroke="#3e3020" strokeWidth="1" />
      ))}
      {regions.map((_, i) => {
        const [x, y] = pt(i, R)
        return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="#3e3020" strokeWidth="1" />
      })}
      <polygon
        points={poly(i => ratio(regions[i].avgRating) * R)}
        fill="#993C1D" fillOpacity="0.35" stroke="#993C1D" strokeWidth="2" strokeLinejoin="round"
      />
      {regions.map((b, i) => {
        if (b.avgRating === null) return null
        const [x, y] = pt(i, ratio(b.avgRating) * R)
        return <circle key={b.key} cx={x} cy={y} r="3" fill="#F7EFE6" />
      })}
      {regions.map((b, i) => {
        const [x, y] = pt(i, LR)
        const anchor = Math.abs(x - CX) < 4 ? 'middle' : x > CX ? 'start' : 'end'
        const weak = b.avgRating === null
        return (
          <text key={b.key} x={x} y={y} textAnchor={anchor} fontSize="11" fill={weak ? '#A8916F' : '#F7EFE6'}>
            <tspan>{b.key}</tspan>
            <tspan x={x} dy="13" fontSize="10" fill="#A8916F">
              {fmt(b.avgRating)}（{b.count}）
            </tspan>
          </text>
        )
      })}
    </svg>
  )
}

export default function BeanPreferenceCard({ pref }: { pref: BeanPreference }) {
  const navigate = useNavigate()
  // 国旗は描けるかを端末で実測する（描けなければ頭文字。§9 の例外ルール）
  const glyphs = useMemo(
    () => new Map(pref.topCountries.map(c => [c.key, stampGlyph(c.key)])),
    [pref.topCountries],
  )

  const enough = pref.total >= MIN_TOTAL
  const regionsWithAvg = pref.regions.filter(r => r.avgRating !== null).length

  return (
    <section className="bg-[#2E2018] rounded-xl p-5 space-y-5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#CE9C68] tracking-wider">豆の好み</h3>
        {enough && <span className="text-xs text-[#A8916F]">星を付けた{pref.total}杯から</span>}
      </div>

      {!enough ? (
        <p className="text-sm text-[#A8916F] leading-relaxed text-center py-4">
          星を付けた一杯があと{MIN_TOTAL - pref.total}杯たまると、
          <br />
          好きな産地や焙煎度が見えてきます
          <br />
          <span className="text-xs">ホームの「飲んだ感想を残す」からでも数えます</span>
        </p>
      ) : (
        <>
          <p className="text-[11px] text-[#A8916F] leading-relaxed -mt-2">
            数字は平均の星、（ ）は杯数。{MIN_COUNT}杯未満は平均を出さず薄く表示します
          </p>

          {/* 産地の地域 */}
          <div className="space-y-2">
            <SubHeading
              note={pref.regionRadar ? undefined : `あと${MIN_REGIONS_FOR_RADAR - regionsWithAvg}地域でレーダーに`}
            >
              産地の地域
            </SubHeading>
            {pref.regionRadar
              ? <RegionRadar regions={pref.regions} />
              : <Bars items={pref.regions.filter(r => r.count > 0)} />}
            {!pref.regionRadar && pref.regions.every(r => r.count === 0) && (
              <p className="text-xs text-[#A8916F]">産地が登録された豆の記録がまだありません</p>
            )}
          </div>

          {/* 焙煎度 */}
          {pref.roasts.some(r => r.count > 0) && (
            <div className="space-y-2">
              <SubHeading note="浅煎り → 深煎り">焙煎度</SubHeading>
              <RoastMountain roasts={pref.roasts} />
            </div>
          )}

          {/* 精製 */}
          {pref.processes.length > 0 && (
            <div className="space-y-2">
              <SubHeading>精製</SubHeading>
              <Bars items={pref.processes} />
            </div>
          )}

          {/* 好きな国（上位3） */}
          {pref.topCountries.length > 0 && (
            <div className="space-y-2">
              <SubHeading>好きな国</SubHeading>
              <ul className="space-y-1.5">
                {pref.topCountries.map((c, i) => {
                  const g = glyphs.get(c.key)
                  return (
                    <li key={c.key} className="flex items-center gap-2.5 text-sm">
                      <span className="w-4 text-xs text-[#A8916F] tabular-nums">{i + 1}</span>
                      <span
                        className="w-7 h-7 rounded-full bg-[#1a0a05] flex items-center justify-center text-base shrink-0"
                        aria-hidden
                      >
                        {g ?? <span className="text-xs text-[#CE9C68]">{c.key.slice(0, 1)}</span>}
                      </span>
                      <span className="flex-1 text-[#F7EFE6] truncate">{c.key}</span>
                      <span className="text-[#F7EFE6] tabular-nums">{fmt(c.avgRating)}</span>
                      <span className="text-xs text-[#A8916F] tabular-nums w-8 text-right">({c.count})</span>
                    </li>
                  )
                })}
              </ul>
              <button
                type="button"
                onClick={() => navigate('/passport')}
                className="min-h-11 text-xs text-[#CE9C68] active:opacity-70"
              >
                出会った国をすべて見る（産地パスポート） →
              </button>
            </div>
          )}

          {/* 好きな一杯に多い味 */}
          {pref.likedFlavors.length > 0 && (
            <div className="space-y-2">
              <SubHeading note="★4以上の一杯で">好きな一杯に多い味</SubHeading>
              <div className="flex flex-wrap gap-2">
                {pref.likedFlavors.map(f => (
                  <span key={f.flavor} className="px-3 py-1.5 rounded-full bg-[#3e3020] text-sm text-[#F7EFE6]">
                    {f.flavor} <span className="text-xs text-[#A8916F]">×{f.count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
