import { useId } from 'react'
import type { JacketColor } from './jacketColor'

interface Props {
  /** 写真があればジャケットの絵として使う。無ければ色地に文字だけ */
  photoUrl?: string
  color: JacketColor
  /** ジャケットに刷る主題（豆名 or カフェ名） */
  title: string
  /** 同じく副題（産地・ドリンク名など） */
  subtitle?: string
  /** ジャケットの下に置く一行（焙煎度・抽出方法・日付） */
  caption: string
  rating?: number
  /** 評価待ち（まだ針を落としていない） */
  unrated?: boolean
  onClick: () => void
}

// ジャケットの幅（セルに対する割合）。残りは後ろからのぞく盤の取り分になる
const SLEEVE_WIDTH = '82%'

// のぞく盤の溝（外周だけ）と曲の切れ目
const JACKET_GAPS = [34, 40.5, 46]
const JACKET_GROOVES: number[] = []
for (let r = 30; r < 47; r += 0.72) {
  if (!JACKET_GAPS.some(g => Math.abs(r - g) < 0.8)) JACKET_GROOVES.push(Math.round(r * 100) / 100)
}

// 棚に並ぶ1枚。ジャケット（スリーブ）の後ろから盤が右にのぞく、実物の収まり方を写す。
// 文字は色の上に載るので、色は jacketColor() 側でコントラストを担保してある。
export default function Jacket({
  photoUrl, color, title, subtitle, caption, rating, unrated, onClick,
}: Props) {
  const discId = `${useId()}-disc`
  return (
    <button type="button" onClick={onClick} className="w-full text-left active:opacity-80">
      <div className="relative w-full">
        {/* 盤。ジャケットと同じ大きさの円を右にずらし、はみ出した分だけを見せる */}
        <svg
          viewBox="0 0 100 100"
          className="absolute top-0 h-full"
          style={{ width: SLEEVE_WIDTH, left: `calc(100% - ${SLEEVE_WIDTH})` }}
          aria-hidden
        >
          {/* 2026-12-14 ホームの盤と同じ質感に: 光の来る盤面・細かな溝と曲の切れ目・縁の光。
              スリーブから出ているのは外周（半径30より外）だけなので、溝もそこだけ描く */}
          <defs>
            <radialGradient id={discId} cx="40%" cy="32%" r="75%">
              <stop offset="0%" stopColor="#211b18" />
              <stop offset="60%" stopColor="#110d0b" />
              <stop offset="100%" stopColor="#070504" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="49" fill={`url(#${discId})`} stroke="#7a5b3a" strokeWidth="0.7" opacity="0.95" />
          {JACKET_GROOVES.map(r => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#2e2723"
              strokeOpacity={0.4 + 0.3 * Math.sin(r * 3.1) ** 2} strokeWidth="0.3" />
          ))}
          {JACKET_GAPS.map(r => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#3b332e" strokeWidth="0.7" />
          ))}
          <circle cx="50" cy="50" r="47.6" fill="none" stroke="#2a2320" strokeWidth="0.9" />
          {/* 縁の光（右上。回らない） */}
          <path d="M 84.6 15.4 A 49 49 0 0 1 98.2 41" fill="none" stroke="#a89584" strokeOpacity="0.4" strokeWidth="0.6" strokeLinecap="round" />
        </svg>

        {/* ジャケット（盤の手前） */}
        <div
          className="relative aspect-square rounded-lg overflow-hidden flex flex-col justify-between p-2.5"
          style={{ width: SLEEVE_WIDTH, background: color.bg }}
        >
          {photoUrl && (
            <>
              <img src={photoUrl} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
              {/* 写真の上でも文字が読めるよう、上下に暗い膜をかける */}
              <div
                className="absolute inset-0"
                style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0) 38%, rgba(0,0,0,0.64) 100%)' }}
              />
            </>
          )}

          <div className="relative min-w-0">
            <p className="text-[15px] font-bold leading-tight truncate" style={{ color: color.text }}>
              {title}
            </p>
            {subtitle && (
              <p className="text-[11px] leading-tight truncate mt-0.5" style={{ color: color.text, opacity: 0.82 }}>
                {subtitle}
              </p>
            )}
          </div>

          <div className="relative">
            {rating ? (
              <p className="text-[11px] font-semibold tracking-tight" style={{ color: color.text }}>
                {'★'.repeat(rating)}
              </p>
            ) : unrated ? (
              <span
                className="inline-block text-[10px] px-1.5 py-0.5 rounded-full"
                style={{ background: 'rgba(0,0,0,0.38)', color: color.text }}
              >
                評価待ち
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <p className="text-[11px] text-[#A8916F] truncate mt-1.5 px-0.5">{caption}</p>
    </button>
  )
}
