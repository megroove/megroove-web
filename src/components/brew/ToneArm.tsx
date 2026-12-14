import { useId } from 'react'
import { loadSettings } from '../../db'
import { deckTheme, METALS } from '../home/deckTheme'
import { unlockedDecks } from '../home/deckBuild'

// 抽出中の盤と保存演出のトーンアーム（64×88 の箱・支点は (44,12)）。
// 2026-12-14 ホームの盤と同じ金属の腕にそろえた（カウンターウェイト・ヘッドシェルとカートリッジ・指かけ・腕の影）。
// 金属の色はホームのレコード台と同じテーマから取る（銀・クローム・金・黒）。ホームの部品とは共通化しない（§11）ので、絵の作り方だけそろえる。
// 支点や回し方は呼ぶ側が持つ（抽出中は経過で回り込み、保存演出は着地するだけ）。箱の外にはみ出すので svg は overflow: visible で使う
const PX = 44
const PY = 12
// 腕の向き（支点→ヘッド）
const UX = -21 / Math.hypot(21, 50)
const UY = 50 / Math.hypot(21, 50)
const at = (len: number) => [PX + UX * len, PY + UY * len] as const
const [EX, EY] = at(52)
const [HX, HY] = at(58)
const [WX, WY] = at(-6.5)
const HEAD_DEG = (Math.atan2(UY, UX) * 180) / Math.PI + 90

export default function ToneArm() {
  const id = useId()
  const t = METALS[deckTheme(loadSettings().deckTheme, unlockedDecks()).metal]
  const armId = `${id}-a`
  const metalId = `${id}-m`
  const headId = `${id}-h`
  const shadowId = `${id}-s`
  return (
    <>
      <defs>
        <linearGradient id={armId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={t.arm[0]} />
          <stop offset="50%" stopColor={t.arm[1]} />
          <stop offset="100%" stopColor={t.arm[2]} />
        </linearGradient>
        <radialGradient id={metalId} cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor={t.metal[0]} />
          <stop offset="60%" stopColor={t.metal[1]} />
          <stop offset="100%" stopColor={t.metal[2]} />
        </radialGradient>
        <linearGradient id={headId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={t.head[0]} />
          <stop offset="50%" stopColor={t.head[1]} />
          <stop offset="100%" stopColor={t.head[2]} />
        </linearGradient>
        <filter id={shadowId} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.4" /></filter>
      </defs>
      {/* 腕の影 */}
      <line x1={PX} y1={PY} x2={EX} y2={EY} stroke="#000" strokeOpacity="0.45" strokeWidth="2.6" strokeLinecap="round"
        filter={`url(#${shadowId})`} transform="translate(3.5 3)" />
      {/* カウンターウェイト（支点の後ろ） */}
      <line x1={PX} y1={PY} x2={WX} y2={WY} stroke={`url(#${armId})`} strokeWidth="1.8" />
      <circle cx={WX} cy={WY} r="3.2" fill={`url(#${metalId})`} />
      {/* 腕と、その上の細い光 */}
      <line x1={PX} y1={PY} x2={EX} y2={EY} stroke={`url(#${armId})`} strokeWidth="2" strokeLinecap="round" />
      <line x1={PX} y1={PY} x2={EX} y2={EY} stroke="#fff" strokeOpacity="0.35" strokeWidth="0.45" strokeLinecap="round"
        transform="translate(-0.45 -0.3)" />
      {/* ヘッドシェル（腕と同じ向き）とカートリッジ・指かけ */}
      <g transform={`rotate(${HEAD_DEG} ${HX} ${HY})`}>
        <rect x={HX - 4} y={HY - 5.5} width="8" height="11" rx="1.6" fill={`url(#${headId})`} stroke={t.arm[2]} strokeWidth="0.4" />
        <rect x={HX - 2.5} y={HY + 0.8} width="5" height="4" rx="0.6" fill="#1a1512" />
        <line x1={HX + 4} y1={HY - 3} x2={HX + 7.5} y2={HY - 5} stroke={`url(#${armId})`} strokeWidth="1.1" strokeLinecap="round" />
      </g>
      {/* 支点 */}
      <circle cx={PX} cy={PY} r="8" fill={t.pivotBase} stroke={t.pivotRim} strokeWidth="0.8" />
      <circle cx={PX} cy={PY} r="4.8" fill={`url(#${metalId})`} opacity="0.9" />
      <circle cx={PX} cy={PY} r="1.8" fill="#1a1512" />
    </>
  )
}
