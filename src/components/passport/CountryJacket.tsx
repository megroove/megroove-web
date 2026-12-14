import { useId } from 'react'
import type { Rarity } from '../../db'
import { COFFEE_COUNTRIES } from '../../db'
import { JACKET_SHAPES } from './jacketShapes'
import { RARITY_STYLE } from './rarity'
import { stampGlyph } from './flag'

// 産地パスポートの1か国＝7インチ盤のジャケット（2026-12-14 ユーザー選択 案B）。
// 黒いスリーブに、国の形と英字の国名を**稀少度の金属**（銅・銀・金・プラチナ）で箔押しする。右上に国旗のシール。
// 3つの状態:
//   single … ジャケットが完成（後ろから盤がのぞく。ライブラリの棚と同じ収まり方）
//   blend  … 盤だけがあり、スリーブはまだ破線の枠（シングルで味わえばジャケットが揃う＝次の目標）
//   none   … 空のスリーブに国の形を破線で（どこが残っているか分かるように）
// 色だけで階級を語らない（§9）: ゴールドは細い枠、プラチナは二重の枠で形でも区別し、階級名は呼ぶ側が文字で出す。
// 名前は library/Jacket.tsx と違う名前にしてある（§4 大文字小文字の罠）

export type JacketState = 'single' | 'blend' | 'none'

const EN = new Map(COFFEE_COUNTRIES.map(c => [c.name, c.en]))
const CODE = new Map(COFFEE_COUNTRIES.map(c => [c.name, c.code]))
const SLEEVE = '82%'

// のぞく盤の溝（外周だけ）
const GROOVES = Array.from({ length: 24 }, (_, i) => 30 + i * 0.72)

function PeekDisc() {
  const id = useId()
  return (
    <svg viewBox="0 0 100 100" className="absolute top-0 h-full" style={{ width: SLEEVE, left: `calc(100% - ${SLEEVE})` }} aria-hidden>
      <defs>
        <radialGradient id={`${id}d`} cx="40%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#211b18" />
          <stop offset="60%" stopColor="#110d0b" />
          <stop offset="100%" stopColor="#070504" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="49" fill={`url(#${id}d)`} stroke="#7a5b3a" strokeWidth="0.7" />
      {GROOVES.map(r => (
        <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#2e2723" strokeOpacity={0.4 + 0.3 * Math.sin(r * 3.1) ** 2} strokeWidth="0.3" />
      ))}
      <circle cx="50" cy="50" r="40.5" fill="none" stroke="#3b332e" strokeWidth="0.7" />
      <circle cx="50" cy="50" r="18" fill="#993C1D" />
      <circle cx="50" cy="50" r="1.4" fill="#b8ada3" />
      <path d="M 84.6 15.4 A 49 49 0 0 1 98.2 41" fill="none" stroke="#a89584" strokeOpacity="0.4" strokeWidth="0.6" strokeLinecap="round" />
    </svg>
  )
}

/** 国旗のシール。描けない環境では頭文字（flag.ts が判定する） */
function Seal({ country, className = '', style }: { country: string; className?: string; style?: React.CSSProperties }) {
  const glyph = stampGlyph(country)
  return (
    <span aria-hidden style={style} className={`absolute w-5 h-5 rounded-full bg-[#F7EFE6] flex items-center justify-center shadow-[0_1px_3px_rgba(0,0,0,0.6)] ${className}`}>
      {glyph
        ? <span className="text-[12px] leading-none">{glyph}</span>
        : <span className="text-[8px] font-bold text-[#2E2018]">{country.slice(0, 2)}</span>}
    </span>
  )
}

function Sleeve({ country, rarity }: { country: string; rarity: Rarity }) {
  const id = useId()
  const shape = JACKET_SHAPES[country]
  const [hi, mid, lo] = RARITY_STYLE[rarity].metal
  const en = EN.get(country) ?? ''
  const metal = `url(#${id}m)`
  return (
    <svg viewBox="0 0 100 100" className="block w-full h-full" aria-hidden>
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={lo} />
          <stop offset="42%" stopColor={hi} />
          <stop offset="58%" stopColor={mid} />
          <stop offset="100%" stopColor={lo} />
        </linearGradient>
        <radialGradient id={`${id}b`} cx="35%" cy="25%" r="90%">
          <stop offset="0%" stopColor="#2a221d" />
          <stop offset="100%" stopColor="#0e0b09" />
        </radialGradient>
        {/* 紙の細かなざらつき */}
        <filter id={`${id}n`}>
          <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="3" />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.05 0" />
        </filter>
        {/* 箔押しの影（少し浮いて見せる） */}
        <filter id={`${id}e`} x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="0.6" stdDeviation="0.5" floodColor="#000" floodOpacity="0.7" />
        </filter>
      </defs>
      <rect width="100" height="100" rx="3" fill={`url(#${id}b)`} />
      <rect width="100" height="100" filter={`url(#${id}n)`} />
      {shape && (
        <svg x="12" y="9" width="76" height="64" viewBox={shape.box} preserveAspectRatio="xMidYMid meet">
          <path d={shape.d} fill={metal} filter={`url(#${id}e)`} />
        </svg>
      )}
      {rarity === 'gold' && <rect x="5" y="5" width="90" height="90" rx="2" fill="none" stroke={metal} strokeWidth="0.6" />}
      {rarity === 'platinum' && (
        <>
          <rect x="5" y="5" width="90" height="90" rx="2" fill="none" stroke={metal} strokeWidth="0.5" />
          <rect x="7.5" y="7.5" width="85" height="85" rx="1.5" fill="none" stroke={metal} strokeWidth="0.35" />
        </>
      )}
      {/* 長い国名（PAPUA NEW GUINEA 等）は幅に収める */}
      <text x="8" y="87" fontSize="8.5" fontWeight="800" letterSpacing="0.6" fill={metal} fontFamily="system-ui"
        {...(en.length > 12 ? { textLength: 84, lengthAdjust: 'spacingAndGlyphs' } : {})}>
        {en}
      </text>
      <text x="8" y="94" fontSize="4.2" letterSpacing="0.8" fill="#A8916F" fontFamily="system-ui">
        {rarity === 'bronze' ? '' : `${rarity.toUpperCase()} · `}MGR-{CODE.get(country) ?? 'HI'}
      </text>
    </svg>
  )
}

export default function CountryJacket({ country, rarity, state }: { country: string; rarity: Rarity; state: JacketState }) {
  const shape = JACKET_SHAPES[country]
  return (
    <div className="relative w-full" style={{ aspectRatio: '1 / 0.82' }}>
      {state !== 'none' && <PeekDisc />}
      {state === 'single' ? (
        <div className="absolute top-0 left-0 aspect-square rounded-[3px] shadow-[2px_3px_6px_rgba(0,0,0,0.55)]" style={{ width: SLEEVE }}>
          <Sleeve country={country} rarity={rarity} />
          <Seal country={country} className="-top-1.5 -right-1.5" />
        </div>
      ) : (
        <div
          className="absolute top-0 left-0 aspect-square rounded border-[1.5px] border-dashed border-[#5a4636] flex items-center justify-center"
          style={{ width: SLEEVE }}
        >
          {state === 'none' && shape && (
            <svg viewBox={shape.box} className="w-[70%] h-[70%]" aria-hidden>
              <path d={shape.d} fill="none" stroke="#6b5a4a" strokeWidth={Number(shape.box.split(' ')[2]) / 160}
                strokeDasharray={`${Number(shape.box.split(' ')[2]) / 60} ${Number(shape.box.split(' ')[2]) / 60}`} />
            </svg>
          )}
        </div>
      )}
      {state === 'blend' && <Seal country={country} className="-top-1.5" style={{ left: `calc(${SLEEVE} - 14px)` }} />}
    </div>
  )
}
