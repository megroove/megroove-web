import { useId } from 'react'
import type { VinylPalette } from '../../db'
import { mixHex } from './vinylShade'

// Megroove 既定の盤（アイコンと同じ色）。色を選べるのは抽出中と保存演出だけで、
// それ以外の画面（ツアーなど）はこの既定のまま。
const CLASSIC: VinylPalette = {
  disk: '#1a0a05',
  groove: '#2a1808',
  rim: '#3a2410',
  label: '#993C1D',
  labelText: '#F7EFE6',
  labelSub: '#CE9C68',
}

// 2026-12-14 ホームの盤（HomeTurntable）と同じ質感にそろえた: 左上から光の来る盤面・細かな溝と曲の切れ目・
// 紙らしいレーベル・中央の金属のスピンドル。光の筋は回さないので VinylGloss（別の層）が持つ。
// 小さいとき（DETAIL_MIN 未満＝アイコンとして使う大きさ）は細かな溝が潰れて灰色の染みになるので、溝を間引く。
const C = 60
const R = 57
const LABEL_R = 22
const DETAIL_MIN = 48
// 曲の切れ目（ホームの盤と同じ比率）
const GROOVE_GAPS = [31, 37, 43.5, 49.5]
const GROOVES: number[] = []
for (let r = LABEL_R + 2.5; r < R - 1.2; r += 0.66) {
  if (!GROOVE_GAPS.some(g => Math.abs(r - g) < 0.8)) GROOVES.push(Math.round(r * 100) / 100)
}

interface Props {
  size?: number
  /** 盤の色。省略時は Megroove 既定 */
  vinyl?: VinylPalette
}

export default function RecordDisk({ size = 120, vinyl = CLASSIC }: Props) {
  const id = useId()
  const discId = `${id}-disc`
  const labelId = `${id}-label`
  const metalId = `${id}-metal`
  const detail = size >= DETAIL_MIN
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <defs>
        {/* 盤面: 左上から光が来る。地色は盤の色のまま、明るい側と縁の暗がりだけ足す */}
        <radialGradient id={discId} cx="40%" cy="32%" r="75%">
          <stop offset="0%" stopColor={mixHex(vinyl.disk, '#ffffff', 0.07)} />
          <stop offset="60%" stopColor={vinyl.disk} />
          <stop offset="100%" stopColor={mixHex(vinyl.disk, '#000000', 0.45)} />
        </radialGradient>
        {/* レーベルの紙: 中央が少し明るい（色は §9 の固定のまま） */}
        <radialGradient id={labelId} cx="45%" cy="40%" r="65%">
          <stop offset="0%" stopColor={mixHex(vinyl.label, '#ffffff', 0.08)} />
          <stop offset="100%" stopColor={mixHex(vinyl.label, '#000000', 0.08)} />
        </radialGradient>
        <radialGradient id={metalId} cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#cfc6bc" />
          <stop offset="60%" stopColor="#6d655e" />
          <stop offset="100%" stopColor="#2e2925" />
        </radialGradient>
      </defs>

      {/* 縁取り: 背景（#1a0a05）と同系色の盤でも輪郭が分かるようにする */}
      <circle cx={C} cy={C} r={R} fill={`url(#${discId})`} stroke={vinyl.rim} strokeWidth="1.5" />

      {detail ? (
        <>
          {/* 細かな溝（濃淡を少しずつ変えて、実物のような細かな縞にする）と曲の切れ目 */}
          {GROOVES.map(r => (
            <circle key={r} cx={C} cy={C} r={r} fill="none" stroke={vinyl.groove}
              strokeOpacity={0.45 + 0.35 * Math.sin(r * 3.6) ** 2} strokeWidth="0.33" />
          ))}
          {GROOVE_GAPS.map(r => (
            <circle key={`gap-${r}`} cx={C} cy={C} r={r} fill="none"
              stroke={mixHex(vinyl.disk, '#ffffff', 0.14)} strokeOpacity="0.8" strokeWidth="0.75" />
          ))}
          {/* 外周の平らな帯（リードイン） */}
          <circle cx={C} cy={C} r={R - 1.3} fill="none" stroke={mixHex(vinyl.disk, '#000000', 0.2)} strokeWidth="1" />
        </>
      ) : (
        [50, 43, 36, 29].map(r => (
          <circle key={r} cx={C} cy={C} r={r} fill="none" stroke={vinyl.groove} strokeWidth="1.5" />
        ))
      )}

      {/* レーベルは全色ともコーラル固定。明るい盤でも文字のコントラストを保つため */}
      <circle cx={C} cy={C} r={LABEL_R} fill={`url(#${labelId})`} stroke={vinyl.rim} strokeWidth="0.75" />
      {detail && (
        <circle cx={C} cy={C} r={LABEL_R - 1.5} fill="none" stroke={vinyl.labelText} strokeOpacity="0.18" strokeWidth="0.35" />
      )}
      <text x={C} y="56" textAnchor="middle" fill={vinyl.labelText} fontSize="11" fontFamily="system-ui" fontWeight="bold">M</text>
      <text x={C} y="70" textAnchor="middle" fill={vinyl.labelSub} fontSize="4.6" fontFamily="system-ui" letterSpacing="0.5">MEGROOVE</text>
      {/* スピンドル（中央の金属の軸）。小さいときは穴だけ */}
      {detail ? (
        <>
          <circle cx={C} cy={C} r="2.1" fill={`url(#${metalId})`} />
          <circle cx={C} cy={C} r="2.1" fill="none" stroke="#2a221d" strokeWidth="0.3" />
        </>
      ) : (
        <circle cx={C} cy={C} r="3.5" fill="#0d0502" />
      )}
    </svg>
  )
}
