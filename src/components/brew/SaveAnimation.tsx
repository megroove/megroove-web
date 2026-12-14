import { useEffect, useMemo } from 'react'
import type { RoastLevel, Rarity } from '../../db'
import { loadSettings, resolveVinyl, RARITIES } from '../../db'
import RecordDisk from './RecordDisk'
import VinylGloss from './VinylGloss'
import ToneArm from './ToneArm'
import { RARITY_STYLE, rarityOf } from '../passport/rarity'

const MILESTONES = new Set([1, 10, 30, 50, 100, 200, 365, 500, 1000])

interface Props {
  brewCount: number
  onDone: () => void
  /** 評価あり＝針を落とすフル演出。false＝盤をそっと置くだけの静かな演出（未評価保存） */
  rated?: boolean
  /** 完了時の一言（フル演出のみ）。後から評価を足したときは「針を落としました」等に差し替える */
  message?: string
  /** 「豆に合わせる」で盤の色を導くための焙煎度 */
  roastLevel?: RoastLevel
  /** はじめて記録した産地（国）。あれば演出に一言添える。時間は延ばさない。
   *  ブレンドは1杯で複数の国が同時に初めてになりうるので配列で受ける */
  newCountries?: string[]
  /** パスポートのご褒美: 部品が届いた／台が完成したときの一言（2026-12-14） */
  partLine?: string | null
}

function Confetti() {
  const COLORS = ['#993C1D', '#CE9C68', '#F7EFE6', '#FFD700', '#c0753d']
  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        color: COLORS[i % COLORS.length],
        left: `${5 + (i / 27) * 90}%`,
        delay: `${(Math.sin(i) * 0.5 + 0.5) * 0.5}s`,
        duration: `${1.5 + (Math.cos(i) * 0.5 + 0.5) * 0.8}s`,
        isCircle: i % 3 !== 0,
        size: 8 + (i % 3) * 4,
      })),
    []
  )

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-[60]">
      {pieces.map(p => (
        <div
          key={p.id}
          className="absolute"
          style={{
            left: p.left,
            top: '-20px',
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
            borderRadius: p.isCircle ? '50%' : '2px',
            animation: `confetti-fall ${p.duration} ${p.delay} ease-in forwards`,
          }}
        />
      ))}
    </div>
  )
}

// はじめての産地の一言。ゴールド/プラチナのときだけ階級を添える
// （どの産地でも階級を出すと、ブロンズが「はずれ」に見えてしまう）
function NewCountryLine({ countries, className, style }: {
  countries: string[]
  className?: string
  style?: React.CSSProperties
}) {
  // 3か国以上を並べると演出が文字だらけになるので、そこからは数で言う
  const label = countries.length <= 2 ? countries.join('・') : `${countries.length}か国`
  // 階級は一番上のものを代表に出す（ブレンドで複数の国に同時に出会ったとき）
  const rarity = countries
    .map(rarityOf)
    .reduce<Rarity | null>((top, r) => {
      if (!r) return top
      if (!top) return r
      return RARITIES.indexOf(r) > RARITIES.indexOf(top) ? r : top
    }, null)
  const rank = rarity ? RARITY_STYLE[rarity] : null
  const notable = rarity === 'gold' || rarity === 'platinum'
  return (
    <div className={`flex flex-col items-center gap-1.5 ${className ?? ''}`} style={style}>
      <p className="text-[#CE9C68] text-sm">はじめての{label}</p>
      {notable && rank && (
        <span
          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border"
          style={{ color: rank.color, borderColor: rank.color + '80', boxShadow: rank.shadow }}
        >
          {rank.label}の産地
        </span>
      )}
    </div>
  )
}

export default function SaveAnimation({
  brewCount, onDone, rated = true, message = '一杯を記録しました', roastLevel, newCountries = [], partLine,
}: Props) {
  const isMilestone = MILESTONES.has(brewCount)
  // 盤の色はユーザーの設定に従う（抽出中の画面と同じ値）
  const vinyl = useMemo(() => resolveVinyl(loadSettings().vinylColor, roastLevel), [roastLevel])

  useEffect(() => {
    if (isMilestone) {
      if (navigator.vibrate) navigator.vibrate([30, 50, 30])
      return
    }
    if (rated) {
      // フル演出: 保存直後のコトッ＋針の着地（約0.9s後）にもう一度、の2段パターン。
      // 針の着地後に盤が回る余韻を少し長めに取る（着地=0.9s は不変、尾だけ延ばす）。
      // 急ぐ人はタップで即スキップできるので「待たされ感」は出さない。
      if (navigator.vibrate) navigator.vibrate([15, 750, 20])
      const t = setTimeout(onDone, 2000)
      return () => clearTimeout(t)
    }
    // 静かな演出: 盤をそっと置くだけ。触感も控えめに一度だけ。
    // 文言を読めるよう表示時間は長めに取り、急ぐ人はタップで即スキップできる。
    if (navigator.vibrate) navigator.vibrate(15)
    const t = setTimeout(onDone, 2400)
    return () => clearTimeout(t)
  }, [isMilestone, rated, onDone])

  // 節目（杯数の祝福）は評価の有無に依らず紙吹雪で祝う
  if (isMilestone) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center gap-6"
        onClick={onDone}
      >
        <Confetti />
        <div style={{ animation: 'milestone-pop 0.5s ease-out forwards' }}>
          <p className="text-7xl font-bold text-[#F7EFE6] text-center tabular-nums">{brewCount}</p>
          <p className="text-2xl text-[#CE9C68] text-center mt-2 font-semibold">杯目！</p>
        </div>
        <p className="text-xs text-[#6b5a4a] mt-4">タップして続ける</p>
      </div>
    )
  }

  // 未評価保存: 針は落とさず、盤を棚にそっと置くだけの静かな演出。タップで即スキップ可。
  if (!rated) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/80 flex flex-col items-center justify-center gap-6"
        onClick={onDone}
      >
        <div className="relative" style={{ animation: 'disk-in 0.55s ease-out both' }}>
          <RecordDisk size={120} vinyl={vinyl} />
          <VinylGloss size={120} />
        </div>
        <div className="text-center" style={{ animation: 'disk-in 0.45s 0.3s ease-out both' }}>
          <p className="text-[#F7EFE6] text-base font-medium">棚にそっと置きました</p>
          {newCountries.length > 0 ? (
            <NewCountryLine countries={newCountries} className="mt-1" />
          ) : (
            <p className="text-[#A8916F] text-xs mt-1">味の評価は、飲んでからでも</p>
          )}
          {partLine && <p className="text-[#F7EFE6] text-xs mt-1.5">{partLine}</p>}
        </div>
        <p
          className="absolute bottom-16 text-xs text-[#6b5a4a]"
          style={{ animation: 'disk-in 0.5s 1.3s ease-out both' }}
        >
          タップで進む
        </p>
      </div>
    )
  }

  // フル演出: 波紋 → 盤フェードイン → トーンアーム着地 → 回転（余韻）。タップで即スキップ可。
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex flex-col items-center justify-center gap-6"
      onClick={onDone}
    >
      {[0, 1, 2].map(i => (
        <div
          key={i}
          className="absolute rounded-full border-2 border-[#CE9C68]"
          style={{
            width: '80px',
            height: '80px',
            animation: `ripple-out 1.1s ease-out ${i * 0.22}s forwards`,
          }}
        />
      ))}
      <div className="relative" style={{ animation: 'disk-in 0.55s 0.15s ease-out both' }}>
        {/* 針の着地(0.9s)と同時に盤が回り始める */}
        <div style={{ animation: 'disk-spin 1.8s linear 0.9s infinite' }}>
          <RecordDisk size={120} vinyl={vinyl} />
        </div>
        {/* 光沢は回さない */}
        <VinylGloss size={120} />
        {/* トーンアーム: 支点(44,12)を軸に持ち上がった状態から盤へ着地 */}
        <svg
          width="64"
          height="88"
          viewBox="0 0 64 88"
          className="absolute -top-3 -right-8"
          style={{ animation: 'arm-drop 0.35s 0.55s ease-in both', transformOrigin: '44px 12px', overflow: 'visible' }}
        >
          <ToneArm />
        </svg>
      </div>
      <p
        className="text-[#F7EFE6] text-base font-medium"
        style={{ animation: 'disk-in 0.45s 0.6s ease-out both' }}
      >
        {message}
      </p>
      {newCountries.length > 0 && (
        <NewCountryLine
          countries={newCountries}
          style={{ animation: 'disk-in 0.45s 0.9s ease-out both' }}
        />
      )}
      {partLine && (
        <p className="text-[#F7EFE6] text-xs" style={{ animation: 'disk-in 0.45s 1.05s ease-out both' }}>{partLine}</p>
      )}
      {/* 余韻を延ばした分、急ぐ人向けに「タップで進む」を遅れて淡く表示 */}
      <p
        className="absolute bottom-16 text-xs text-[#6b5a4a]"
        style={{ animation: 'disk-in 0.5s 1.1s ease-out both' }}
      >
        タップで進む
      </p>
    </div>
  )
}
