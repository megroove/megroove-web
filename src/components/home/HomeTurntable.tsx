import { useId } from 'react'

// ホームの主役となるターンテーブル。
// 抽出中画面の `Turntable` とは役割が違う（あちらは計測中に回る実用UI、こちらは静止した「置かれた盤」）ため、
// 共通化せず専用に描く。**回すのは「再生」の演出の間だけ**（段階4）。ふだんは針を上げて盤を置いておく。
// タップすると「レコード箱」が開く（2026-12 段階3）。乗っているレコードの名前はレーベルに印字する。
//
// 盤の色は Megroove 既定の黒で固定する。色を選べるのは抽出中と保存演出だけ（CLAUDE.md §9）。

/** レーベルに収まる長さ（全角で約9文字）に詰める */
function fitLabel(s: string): string {
  return s.length > 9 ? `${s.slice(0, 8)}…` : s
}

// 盤は枠の高さを増やさずに一回り大きくする（余っていた右下・左右の余白を盤に回す）
const DISC_CX = 148
const DISC_CY = 126
const DISC_R = 122

// トーンアーム: 支点は盤の右上。実機のプレーヤーと同じく、腕は立て気味にして
// 右上から盤へ差し渡す形にする（寝かせると盤の上に横たわって見える）
const PIVOT_X = 306
const PIVOT_Y = 52
const HEAD_X = 219
const HEAD_Y = 195
// 支点→ヘッドシェルの傾き（ヘッドシェルを腕と同じ向きに倒すのに使う）
const ARM_DEG = (Math.atan2(HEAD_Y - PIVOT_Y, HEAD_X - PIVOT_X) * 180) / Math.PI + 90
// 線はヘッドシェルに少し食い込ませて止める（継ぎ目を見せない）
const ARM_LEN = Math.hypot(HEAD_X - PIVOT_X, HEAD_Y - PIVOT_Y)
const ARM_END_X = HEAD_X - ((HEAD_X - PIVOT_X) / ARM_LEN) * 14
const ARM_END_Y = HEAD_Y - ((HEAD_Y - PIVOT_Y) / ARM_LEN) * 14

interface Props {
  /** 針を上げた状態にする（まだ1件も記録が無いとき） */
  armLifted?: boolean
  /** 盤の下に置く一言 */
  caption?: React.ReactNode
  /** 盤に乗っているレコードのレーベル。写真があれば写真、無ければ豆名と分量を印字。無ければアプリ名 */
  label?: { title: string; photoUrl?: string }
  /** 渡すと盤がボタンになる（レコード箱を開く） */
  onTap?: () => void
  tapLabel?: string
  /** 盤に乗っているレコードの識別子。変わると盤を描き直す（settle のときは「乗せる」演出が走る） */
  discKey?: string
  /** 箱から選んだ直後だけ true:「乗せる」演出（少し上から降りて止まる） */
  settle?: boolean
  /** 「再生」の演出中: 針が盤に降り、盤が回り始める（回すのはこの間だけ） */
  playing?: boolean
  /** false の間は盤と一言を出さない（枠だけ置いて場所は取る）。読み終えたらそっと出す */
  ready?: boolean
}

// 盤の中心・アームの支点を軸に回す（SVG の要素は既定だと左上が原点になるため）
const DISC_ORIGIN: React.CSSProperties = { transformBox: 'view-box', transformOrigin: `${DISC_CX}px ${DISC_CY}px` }
const ARM_ORIGIN: React.CSSProperties = { transformBox: 'view-box', transformOrigin: `${PIVOT_X}px ${PIVOT_Y}px` }

// 読み終えるまでは透明にして置き、読み終えたらそっと出す（中身の差し替えを見せない）
const READY_STYLE = (ready: boolean): React.CSSProperties => ({ opacity: ready ? 1 : 0, transition: 'opacity 0.25s ease-out' })

export default function HomeTurntable({
  armLifted = false, caption, label, onTap, tapLabel, discKey, settle = false, playing = false, ready = true,
}: Props) {
  const id = useId()
  const grooveMaskId = `${id}-groove`
  const glowId = `${id}-glow`
  const discId = `${id}-disc`

  const Frame = onTap ? 'button' : 'div'
  return (
    <Frame
      {...(onTap ? { type: 'button' as const, onClick: onTap, 'aria-label': tapLabel } : {})}
      className={`block w-full text-left rounded-3xl px-3 pt-3 pb-2 border border-[#3a2a1e]/60 ${onTap ? 'active:opacity-90' : ''}`}
      style={{
        background:
          'radial-gradient(120% 90% at 35% 30%, #3a2519 0%, #2a1911 45%, #1f120c 100%)',
      }}
    >
      {/* data-disc-*: 盤の中心の位置（枠に対する割合）。「再生」の締めで、ここから盤の中へ入る */}
      <svg viewBox="0 0 360 252" className="w-full block" style={READY_STYLE(ready)} aria-hidden data-disc-x={DISC_CX / 360} data-disc-y={DISC_CY / 252}>
        <defs>
          {/* 盤の奥から差す淡い光。世界観の落ち着きを崩さない程度に弱く */}
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8a5a34" stopOpacity="0.30" />
            <stop offset="70%" stopColor="#8a5a34" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#8a5a34" stopOpacity="0" />
          </radialGradient>
          {/* 盤面。真っ黒ではなく、わずかに温かみのある黒に */}
          <radialGradient id={discId} cx="42%" cy="34%" r="72%">
            <stop offset="0%" stopColor="#1c1714" />
            <stop offset="100%" stopColor="#0c0907" />
          </radialGradient>
        </defs>

        <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R + 34} fill={`url(#${glowId})`} />

        {/* 盤（乗せる演出はこの単位で。盤面の光は回さない＝回るのは写真・溝・レーベルだけ §9） */}
        <g key={discKey} className={settle ? 'record-settle' : undefined} style={DISC_ORIGIN}>
        <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R} fill={`url(#${discId})`} />
        <g className={playing ? 'record-spin' : undefined} style={DISC_ORIGIN}>

        {/* 写真のレコード: 溝のある面（レーベルの外〜縁）に記録時の写真（無ければ豆の写真）を敷き、
            暗い膜で盤らしい落ち着きを足してから、溝を薄く重ねる。レーベルは色も文字も変えない（§9 のコントラスト） */}
        {label?.photoUrl && (
          <>
            <mask id={grooveMaskId}>
              <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R} fill="#fff" />
              <circle cx={DISC_CX} cy={DISC_CY} r={54} fill="#000" />
            </mask>
            <g mask={`url(#${grooveMaskId})`}>
              <image
                href={label.photoUrl}
                x={DISC_CX - DISC_R}
                y={DISC_CY - DISC_R}
                width={DISC_R * 2}
                height={DISC_R * 2}
                preserveAspectRatio="xMidYMid slice"
              />
              <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R} fill="#0c0907" opacity="0.38" />
            </g>
          </>
        )}

        {/* 溝。外周ほど間隔を詰めて、レコードらしい密度を出す（写真の上では薄く重ねる） */}
        {[116, 110, 104, 98, 92, 85, 78, 70, 62, 54].map(r => (
          <circle
            key={r}
            cx={DISC_CX}
            cy={DISC_CY}
            r={r}
            fill="none"
            stroke={label?.photoUrl ? '#0c0907' : '#2b2320'}
            strokeOpacity={label?.photoUrl ? 0.45 : 1}
            strokeWidth={r > 90 ? 1.6 : 1.2}
          />
        ))}
        {label?.photoUrl && (
          <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R} fill="none" stroke="#0c0907" strokeWidth="3" />
        )}

        {/* 中央レーベル。アプリ名はここに印字する（実際のレコードのレーベルと同じ考え方）。
            ヘッダーに見出しを置かなくて済むぶん、盤が上がり、下の情報が見えるようになる */}
        <circle cx={DISC_CX} cy={DISC_CY} r={54} fill="#9E4023" />
        <circle cx={DISC_CX} cy={DISC_CY} r={54} fill="none" stroke="#B0522F" strokeWidth="1" />
        {label ? (
          <>
            <text x={DISC_CX} y={DISC_CY - 22} textAnchor="middle" fill="#F7EFE6" fontSize="8"
              fontFamily="system-ui" fontWeight="700" opacity="0.8" letterSpacing="0.6">
              Megroove
            </text>
            <text x={DISC_CX} y={DISC_CY + 2} textAnchor="middle" fill="#F7EFE6" fontSize="13"
              fontFamily="system-ui" fontWeight="700">
              {fitLabel(label.title)}
            </text>
            <text x={DISC_CX} y={DISC_CY + 16} textAnchor="middle" fill="#F7EFE6" fontSize="6.5"
              fontFamily="system-ui" opacity="0.72" letterSpacing="1.6">
              SIDE A
            </text>
          </>
        ) : (
          <>
            <text
              x={DISC_CX}
              y={DISC_CY - 4}
              textAnchor="middle"
              fill="#F7EFE6"
              fontSize="17"
              fontFamily="system-ui"
              fontWeight="700"
              letterSpacing="0.3"
            >
              Megroove
            </text>
            <text
              x={DISC_CX}
              y={DISC_CY + 12}
              textAnchor="middle"
              fill="#F7EFE6"
              fontSize="7"
              fontFamily="system-ui"
              opacity="0.72"
              letterSpacing="1.6"
            >
              COFFEE RECORDS
            </text>
          </>
        )}
        {/* スピンドル穴 */}
        <circle cx={DISC_CX} cy={DISC_CY + 30} r={4} fill="#140b07" />
        </g>
        </g>

        {/* トーンアーム。針を上げているときは支点を軸に外へ逃がす。再生の演出では外から盤へ降ろす */}
        <g
          transform={!playing && armLifted ? `rotate(-15 ${PIVOT_X} ${PIVOT_Y})` : undefined}
          className={playing ? 'arm-lower' : undefined}
          style={playing ? ARM_ORIGIN : undefined}
        >
          <line
            x1={PIVOT_X}
            y1={PIVOT_Y}
            x2={ARM_END_X}
            y2={ARM_END_Y}
            stroke="#C9A47A"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* ヘッドシェル（腕と同じ向きに倒す） */}
          <rect
            x={HEAD_X - 11}
            y={HEAD_Y - 14}
            width="22"
            height="30"
            rx="5"
            fill="#C9A47A"
            transform={`rotate(${ARM_DEG} ${HEAD_X} ${HEAD_Y})`}
          />
          {/* 支点 */}
          <circle cx={PIVOT_X} cy={PIVOT_Y} r={22} fill="#3a2b22" stroke="#4d3a2c" strokeWidth="1.5" />
          <circle cx={PIVOT_X} cy={PIVOT_Y} r={7} fill="#C9A47A" opacity="0.35" />
        </g>
      </svg>

      {caption && <div className="text-xs text-[#A8916F] mt-0.5 px-1" style={READY_STYLE(ready)}>{caption}</div>}
    </Frame>
  )
}
