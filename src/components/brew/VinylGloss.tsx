import { useId } from 'react'

// 盤の光沢。**盤と一緒に回さない**（回すと安っぽく見えるし、実物の照り返しも動かない）ため、
// 回転する要素の外側に重ねて使う。装飾なので操作は一切受けない。
// 2026-12-14 ホームの盤と同じ光にそろえた: 中心を通って向かい合う2本の光の帯（溝の面だけ・ぼかし）と、左上の縁の光。
// 座標は RecordDisk と同じ 120 の箱（中心60・半径57・レーベル22）
const C = 60
const R = 57
const EDGE_HL = `M${C - R * Math.cos(0.35)} ${C - R * Math.sin(0.35)} A${R} ${R} 0 0 1 ${C + R * Math.sin(0.6)} ${C - R * Math.cos(0.6)}`

export default function VinylGloss({ size }: { size: number }) {
  // 同じ画面に複数の盤が出ても衝突しないよう、id は一意にする
  const id = useId()
  const maskId = `${id}-m`
  const blurId = `${id}-b`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="absolute inset-0 pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        {/* 溝のある面だけ（レーベルを除く） */}
        <mask id={maskId}>
          <circle cx={C} cy={C} r={R - 0.5} fill="#fff" />
          <circle cx={C} cy={C} r="23.5" fill="#000" />
        </mask>
        <filter id={blurId} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.3" /></filter>
      </defs>
      <g mask={`url(#${maskId})`} filter={`url(#${blurId})`}>
        <path d={`M${C} ${C} L${C - 19} ${C - R - 5} L${C + 5} ${C - R - 5} Z`} fill="#efe3d4" opacity="0.16" />
        <path d={`M${C} ${C} L${C + 19} ${C + R + 5} L${C - 5} ${C + R + 5} Z`} fill="#efe3d4" opacity="0.11" />
      </g>
      <path d={EDGE_HL} fill="none" stroke="#e9dccb" strokeOpacity="0.35" strokeWidth="0.7" strokeLinecap="round" />
    </svg>
  )
}
