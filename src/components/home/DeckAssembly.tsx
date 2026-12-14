import { useId } from 'react'
import { METALS, type DeckTheme } from './deckTheme'
import DeckPlinth from './DeckPlinth'

// 「組み立て中のレコード台」（パスポートのご褒美・2026-12-14 ユーザー選択）。
// シングルで味わった国が1つ増えるごとに部品が1つ届き、台ごとに **台座 → プラッター → トーンアーム** の順で組み上がる。
// まだ届いていない部品は「設計図の線」（破線）で描き、何が足りないかを絵で見せる。3つそろうと盤が乗って完成。
// ホームの盤（HomeTurntable）と同じ配置・同じ質感の作り方だが、こちらは組み立ての途中を描く専用の絵（共通化しない §11）。


const CX = 148
const CY = 126
const R = 122
const PIVOT_X = 306
const PIVOT_Y = 52
const HEAD_X = 219
const HEAD_Y = 195
const ARM_LEN = Math.hypot(HEAD_X - PIVOT_X, HEAD_Y - PIVOT_Y)
const ARM_END_X = HEAD_X - ((HEAD_X - PIVOT_X) / ARM_LEN) * 14
const ARM_END_Y = HEAD_Y - ((HEAD_Y - PIVOT_Y) / ARM_LEN) * 14
const WEIGHT_X = PIVOT_X + ((PIVOT_X - HEAD_X) / ARM_LEN) * 30
const WEIGHT_Y = PIVOT_Y + ((PIVOT_Y - HEAD_Y) / ARM_LEN) * 30
const ARM_DEG = (Math.atan2(HEAD_Y - PIVOT_Y, HEAD_X - PIVOT_X) * 180) / Math.PI + 90
const STROBE = Array.from({ length: 72 }, (_, i) => {
  const a = (i / 72) * Math.PI * 2
  return { x: CX + Math.cos(a) * (R + 3.6), y: CY + Math.sin(a) * (R + 3.6), deg: (a * 180) / Math.PI + 90 }
})
const GROOVES = Array.from({ length: 40 }, (_, i) => 60 + i * 1.5)

// 設計図の線: どの台の上でも見えるよう、暗い下線＋明るい破線の2本で引く
function Ghost({ children }: { children: (props: { stroke: string; strokeWidth: number; strokeDasharray?: string; strokeOpacity?: number }) => React.ReactNode }) {
  return (
    <>
      {children({ stroke: '#000', strokeWidth: 3, strokeOpacity: 0.35 })}
      {children({ stroke: '#F7EFE6', strokeWidth: 1.3, strokeDasharray: '5 4', strokeOpacity: 0.75 })}
    </>
  )
}

export default function DeckAssembly({ theme, parts }: { theme: DeckTheme; parts: number }) {
  const id = useId()
  const t = METALS[theme.metal]
  const hasBase = parts >= 1
  const hasPlatter = parts >= 2
  const hasArm = parts >= 3
  return (
    <div
      className={`relative overflow-hidden rounded-2xl ${hasBase ? 'border' : 'border-[1.5px] border-dashed border-[#5a4636]'}`}
      style={hasBase ? { borderColor: theme.border } : { background: 'repeating-linear-gradient(0deg, transparent 0 15px, rgba(206,156,104,0.07) 15px 16px), repeating-linear-gradient(90deg, transparent 0 15px, rgba(206,156,104,0.07) 15px 16px)' }}
    >
      {hasBase && <DeckPlinth spec={theme.plinth} radius={16} />}
      <svg viewBox="0 -10 360 270" className="relative w-full block" aria-hidden>
        <defs>
          <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="1">
            {t.platter.map((c, i) => <stop key={i} offset={`${[0, 35, 65, 100][i]}%`} stopColor={c} />)}
          </linearGradient>
          <radialGradient id={`${id}m`} cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor={t.metal[0]} />
            <stop offset="60%" stopColor={t.metal[1]} />
            <stop offset="100%" stopColor={t.metal[2]} />
          </radialGradient>
          <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="0">
            {t.arm.map((c, i) => <stop key={i} offset={`${i * 50}%`} stopColor={c} />)}
          </linearGradient>
          <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="0">
            {t.head.map((c, i) => <stop key={i} offset={`${i * 50}%`} stopColor={c} />)}
          </linearGradient>
          <radialGradient id={`${id}d`} cx="40%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#211b18" />
            <stop offset="60%" stopColor="#110d0b" />
            <stop offset="100%" stopColor="#070504" />
          </radialGradient>
          <filter id={`${id}s`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" /></filter>
        </defs>

        {/* 台座がまだ: 台の輪郭を設計図の線で */}
        {!hasBase && (
          <Ghost>{p => <rect x="-4" y="-6" width="368" height="262" rx="18" fill="none" {...p} />}</Ghost>
        )}

        {/* プラッター */}
        {hasPlatter ? (
          <>
            <circle cx={CX + 2} cy={CY + 5} r={R + 7} fill="#000" opacity="0.45" filter={`url(#${id}s)`} />
            <circle cx={CX} cy={CY} r={R + 6} fill={`url(#${id}p)`} />
            {STROBE.map((d, i) => (
              <rect key={i} x={d.x - 0.7} y={d.y - 1.2} width="1.4" height="2.4" fill={t.dot} opacity="0.55" transform={`rotate(${d.deg} ${d.x} ${d.y})`} />
            ))}
            <circle cx={CX} cy={CY} r={R - 4} fill="#000" opacity="0.18" />
            <circle cx={CX} cy={CY} r={5} fill={`url(#${id}m)`} />
          </>
        ) : (
          <Ghost>{p => <circle cx={CX} cy={CY} r={R + 6} fill="none" {...p} />}</Ghost>
        )}

        {/* 完成すると盤が乗る */}
        {hasArm && hasPlatter && (
          <>
            <circle cx={CX} cy={CY} r={R} fill={`url(#${id}d)`} />
            {GROOVES.map(r => <circle key={r} cx={CX} cy={CY} r={r} fill="none" stroke="#2e2723" strokeOpacity={0.45 + 0.25 * Math.sin(r * 1.7) ** 2} strokeWidth="0.7" />)}
            <circle cx={CX} cy={CY} r={54} fill="#993C1D" />
            <text x={CX} y={CY + 26} textAnchor="middle" fill="#F7EFE6" fontSize="15" fontWeight="700" fontFamily="system-ui">{theme.name}</text>
            <circle cx={CX} cy={CY} r={4.2} fill={`url(#${id}m)`} />
          </>
        )}

        {/* トーンアーム */}
        {hasArm ? (
          <g>
            <line x1={PIVOT_X} y1={PIVOT_Y} x2={ARM_END_X} y2={ARM_END_Y} stroke="#000" strokeOpacity="0.45" strokeWidth="6" strokeLinecap="round" filter={`url(#${id}s)`} transform="translate(10 9)" />
            <line x1={PIVOT_X} y1={PIVOT_Y} x2={WEIGHT_X} y2={WEIGHT_Y} stroke={`url(#${id}a)`} strokeWidth="4" />
            <circle cx={WEIGHT_X} cy={WEIGHT_Y} r={9} fill={`url(#${id}m)`} />
            <line x1={PIVOT_X} y1={PIVOT_Y} x2={ARM_END_X} y2={ARM_END_Y} stroke={`url(#${id}a)`} strokeWidth="4.5" strokeLinecap="round" />
            <g transform={`rotate(${ARM_DEG} ${HEAD_X} ${HEAD_Y})`}>
              <rect x={HEAD_X - 10} y={HEAD_Y - 14} width="20" height="28" rx="4" fill={`url(#${id}h)`} stroke={t.arm[2]} strokeWidth="0.8" />
              <rect x={HEAD_X - 6} y={HEAD_Y + 2} width="12" height="11" rx="1.5" fill="#1a1512" />
            </g>
            <circle cx={PIVOT_X} cy={PIVOT_Y} r={22} fill={t.pivotBase} stroke={t.pivotRim} strokeWidth="1.5" />
            <circle cx={PIVOT_X} cy={PIVOT_Y} r={13} fill={`url(#${id}m)`} opacity="0.85" />
            <circle cx={PIVOT_X} cy={PIVOT_Y} r={5} fill="#1a1512" />
          </g>
        ) : (
          <Ghost>{p => (
            <g fill="none" {...p}>
              <circle cx={PIVOT_X} cy={PIVOT_Y} r={22} />
              <line x1={PIVOT_X} y1={PIVOT_Y} x2={ARM_END_X} y2={ARM_END_Y} />
              <line x1={PIVOT_X} y1={PIVOT_Y} x2={WEIGHT_X} y2={WEIGHT_Y} />
              <rect x={HEAD_X - 10} y={HEAD_Y - 14} width="20" height="28" rx="4" transform={`rotate(${ARM_DEG} ${HEAD_X} ${HEAD_Y})`} />
            </g>
          )}</Ghost>
        )}
      </svg>
    </div>
  )
}
