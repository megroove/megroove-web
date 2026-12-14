import { useId } from 'react'
import { deckTheme, METALS, PLATES, type DeckTheme } from './deckTheme'
import DeckPlinth from './DeckPlinth'

// ホームの主役となるターンテーブル。
// 抽出中画面の `Turntable` とは役割が違う（あちらは計測中に回る実用UI、こちらは静止した「置かれた盤」）ため、
// 共通化せず専用に描く。**回すのは「再生」の演出の間だけ**（段階4）。ふだんは針を上げて盤を置いておく。
// タップすると「レコード箱」が開く（2026-12 段階3）。乗っているレコードの名前はレーベルに印字する。
//
// 盤の色は Megroove 既定の黒で固定する。色を選べるのは抽出中と保存演出だけ（CLAUDE.md §9）。
// 2026-12-14 質感を上げた（細かな溝と曲間・回らない光の筋・縁の光・金属のプラッターと目盛り・盤の影・
// 中央のスピンドル・金属のアームと重り・アームの影）。**台の色と質感は deckTheme.ts のテーマから描く**
// （木目・スチールなどを選べるようにする前提。盤とレーベルはテーマに含めない）。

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
// カウンターウェイト: 支点から腕と反対側へ
const WEIGHT_X = PIVOT_X + ((PIVOT_X - HEAD_X) / ARM_LEN) * 30
const WEIGHT_Y = PIVOT_Y + ((PIVOT_Y - HEAD_Y) / ARM_LEN) * 30

// 描く範囲。プラッターの縁・カウンターウェイトが切れないよう、上下に少し余白を取る
const VB_Y = -10
const VB_H = 270

const LABEL_R = 54

// 細かな溝（1.4px ごと）。曲の切れ目（溝の無い帯）では線を抜き、少し艶のある線にする
const GROOVE_GAPS = [66, 79, 93, 106]
const GROOVES: number[] = []
for (let r = LABEL_R + 4; r < DISC_R - 2; r += 1.4) {
  if (!GROOVE_GAPS.some(g => Math.abs(r - g) < 1.6)) GROOVES.push(Math.round(r * 10) / 10)
}

// プラッターの縁の目盛り（実機のストロボの点）
const STROBE_DOTS = Array.from({ length: 72 }, (_, i) => {
  const a = (i / 72) * Math.PI * 2
  return { x: DISC_CX + Math.cos(a) * (DISC_R + 3.6), y: DISC_CY + Math.sin(a) * (DISC_R + 3.6), deg: (a * 180) / Math.PI + 90 }
})

// 縁の光（左上だけ）
const EDGE_HL = `M${DISC_CX - DISC_R * Math.cos(0.35)} ${DISC_CY - DISC_R * Math.sin(0.35)} A${DISC_R} ${DISC_R} 0 0 1 ${DISC_CX + DISC_R * Math.sin(0.6)} ${DISC_CY - DISC_R * Math.cos(0.6)}`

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
  /** 台の見た目（色と質感）。省略時は既定のテーマ */
  theme?: DeckTheme
}

// 盤の中心・アームの支点を軸に回す（SVG の要素は既定だと左上が原点になるため）
const DISC_ORIGIN: React.CSSProperties = { transformBox: 'view-box', transformOrigin: `${DISC_CX}px ${DISC_CY}px` }
const ARM_ORIGIN: React.CSSProperties = { transformBox: 'view-box', transformOrigin: `${PIVOT_X}px ${PIVOT_Y}px` }

// 読み終えるまでは透明にして置き、読み終えたらそっと出す（中身の差し替えを見せない）
const READY_STYLE = (ready: boolean): React.CSSProperties => ({ opacity: ready ? 1 : 0, transition: 'opacity 0.25s ease-out' })

export default function HomeTurntable({
  armLifted = false, caption, label, onTap, tapLabel, discKey, settle = false, playing = false, ready = true,
  theme = deckTheme(undefined),
}: Props) {
  const id = useId()
  const grooveMaskId = `${id}-groove`
  const glowId = `${id}-glow`
  const discId = `${id}-disc`
  const platterId = `${id}-platter`
  const labelId = `${id}-label`
  const metalId = `${id}-metal`
  const armId = `${id}-arm`
  const headId = `${id}-head`
  const blurId = `${id}-blur`
  const shadowId = `${id}-shadow`
  const photo = label?.photoUrl
  // 金属（プラッター・アーム・重り）と銘板はテーマが選ぶ。盤とレーベルはテーマに関係なく固定（§9）
  const t = METALS[theme.metal]
  const plate = PLATES[theme.plate]

  const Frame = onTap ? 'button' : 'div'
  return (
    <Frame
      {...(onTap ? { type: 'button' as const, onClick: onTap, 'aria-label': tapLabel } : {})}
      className={`relative overflow-hidden block w-full text-left rounded-3xl px-3 pt-3 pb-2.5 border ${onTap ? 'active:opacity-90' : ''}`}
      style={{ borderColor: theme.border }}
    >
      {/* 台の面（素材）。盤とは別の層＝盤が回っても描き直さない */}
      <DeckPlinth spec={theme.plinth} />
      {/* data-disc-*: 盤の中心の位置（枠に対する割合）。「再生」の締めで、ここから盤の中へ入る */}
      <svg viewBox={`0 ${VB_Y} 360 ${VB_H}`} className="relative w-full block" style={READY_STYLE(ready)} aria-hidden
        data-disc-x={DISC_CX / 360} data-disc-y={(DISC_CY - VB_Y) / VB_H}>
        <defs>
          {/* 盤の奥から差す淡い光。世界観の落ち着きを崩さない程度に弱く */}
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={theme.glow.color} stopOpacity={theme.glow.opacity} />
            <stop offset="100%" stopColor={theme.glow.color} stopOpacity="0" />
          </radialGradient>
          {/* 盤面。真っ黒ではなく、わずかに温かみのある黒。左上から光が来る */}
          <radialGradient id={discId} cx="40%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#211b18" />
            <stop offset="60%" stopColor="#110d0b" />
            <stop offset="100%" stopColor="#070504" />
          </radialGradient>
          <linearGradient id={platterId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={t.platter[0]} />
            <stop offset="35%" stopColor={t.platter[1]} />
            <stop offset="65%" stopColor={t.platter[2]} />
            <stop offset="100%" stopColor={t.platter[3]} />
          </linearGradient>
          {/* レーベルの紙: 中央が少し明るい（色は §9 の固定のまま） */}
          <radialGradient id={labelId} cx="45%" cy="40%" r="65%">
            <stop offset="0%" stopColor="#A84626" />
            <stop offset="100%" stopColor="#8E391E" />
          </radialGradient>
          <radialGradient id={metalId} cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor={t.metal[0]} />
            <stop offset="60%" stopColor={t.metal[1]} />
            <stop offset="100%" stopColor={t.metal[2]} />
          </radialGradient>
          <linearGradient id={armId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={t.arm[0]} />
            <stop offset="50%" stopColor={t.arm[1]} />
            <stop offset="100%" stopColor={t.arm[2]} />
          </linearGradient>
          <linearGradient id={headId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={t.head[0]} />
            <stop offset="50%" stopColor={t.head[1]} />
            <stop offset="100%" stopColor={t.head[2]} />
          </linearGradient>
          <filter id={blurId} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter>
          <filter id={shadowId} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" /></filter>
          {/* 溝のある面だけ（レーベルを除く）。写真と光の筋に使う */}
          <mask id={grooveMaskId}>
            <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R - 1} fill="#fff" />
            <circle cx={DISC_CX} cy={DISC_CY} r={LABEL_R + 3} fill="#000" />
          </mask>
        </defs>

        <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R + 34} fill={`url(#${glowId})`} />

        {/* プラッター（盤を載せる金属の台）と縁の目盛り。盤より一回り大きく、盤を乗せ替えても動かない */}
        <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R + 6} fill={`url(#${platterId})`} />
        {STROBE_DOTS.map((d, i) => (
          <rect key={i} x={d.x - 0.7} y={d.y - 1.2} width="1.4" height="2.4" fill={t.dot} opacity="0.55"
            transform={`rotate(${d.deg} ${d.x} ${d.y})`} />
        ))}

        {/* 盤（乗せる演出はこの単位で。影も盤と一緒に降りる。光の筋は回さない＝回るのは写真・溝・レーベルだけ §9） */}
        <g key={discKey} className={settle ? 'record-settle' : undefined} style={DISC_ORIGIN}>
        <circle cx={DISC_CX + 2} cy={DISC_CY + 5} r={DISC_R + 2} fill="#000" opacity="0.55" filter={`url(#${shadowId})`} />
        <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R} fill={`url(#${discId})`} />
        <g className={playing ? 'record-spin' : undefined} style={DISC_ORIGIN}>

        {/* 写真のレコード: 溝のある面（レーベルの外〜縁）に記録時の写真（無ければ豆の写真）を敷き、
            暗い膜で盤らしい落ち着きを足してから、溝を薄く重ねる。レーベルは色も文字も変えない（§9 のコントラスト） */}
        {photo && (
          <g mask={`url(#${grooveMaskId})`}>
            <image
              href={photo}
              x={DISC_CX - DISC_R}
              y={DISC_CY - DISC_R}
              width={DISC_R * 2}
              height={DISC_R * 2}
              preserveAspectRatio="xMidYMid slice"
            />
            <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R} fill="#0c0907" opacity="0.42" />
          </g>
        )}

        {/* 細かな溝と曲の切れ目（写真の上では薄く重ねる） */}
        {GROOVES.map(r => (
          <circle key={r} cx={DISC_CX} cy={DISC_CY} r={r} fill="none"
            stroke={photo ? '#000' : '#2e2723'}
            strokeOpacity={photo ? 0.22 : 0.35 + 0.25 * Math.sin(r * 1.7) ** 2}
            strokeWidth="0.7" />
        ))}
        {GROOVE_GAPS.map(r => (
          <circle key={`gap-${r}`} cx={DISC_CX} cy={DISC_CY} r={r} fill="none" stroke="#3b332e"
            strokeOpacity={photo ? 0.5 : 0.9} strokeWidth="1.6" />
        ))}
        {/* 外周の平らな帯（リードイン）と縁 */}
        <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R - 1} fill="none" stroke="#2a2320" strokeWidth="2" />
        <circle cx={DISC_CX} cy={DISC_CY} r={DISC_R} fill="none" stroke="#3d3430" strokeWidth="0.8" />

        {/* 中央レーベル。アプリ名はここに印字する（実際のレコードのレーベルと同じ考え方）。
            中央に金属のスピンドルが立つので、文字はその上下に分ける */}
        <circle cx={DISC_CX} cy={DISC_CY} r={LABEL_R} fill={`url(#${labelId})`} />
        <circle cx={DISC_CX} cy={DISC_CY} r={LABEL_R - 3} fill="none" stroke="#F7EFE6" strokeOpacity="0.18" strokeWidth="0.6" />
        <circle cx={DISC_CX} cy={DISC_CY} r={LABEL_R} fill="none" stroke="#5e2310" strokeOpacity="0.6" strokeWidth="1" />
        {label ? (
          <>
            <text x={DISC_CX} y={DISC_CY - 26} textAnchor="middle" fill="#F7EFE6" fontSize="8"
              fontFamily="system-ui" fontWeight="700" opacity="0.82" letterSpacing="0.6">
              Megroove
            </text>
            <text x={DISC_CX} y={DISC_CY + 21} textAnchor="middle" fill="#F7EFE6" fontSize="13"
              fontFamily="system-ui" fontWeight="700">
              {fitLabel(label.title)}
            </text>
            <text x={DISC_CX} y={DISC_CY + 34} textAnchor="middle" fill="#F7EFE6" fontSize="6.5"
              fontFamily="system-ui" opacity="0.72" letterSpacing="1.6">
              SIDE A · 33⅓
            </text>
          </>
        ) : (
          <>
            <text x={DISC_CX} y={DISC_CY - 15} textAnchor="middle" fill="#F7EFE6" fontSize="17"
              fontFamily="system-ui" fontWeight="700" letterSpacing="0.3">
              Megroove
            </text>
            <text x={DISC_CX} y={DISC_CY + 24} textAnchor="middle" fill="#F7EFE6" fontSize="7"
              fontFamily="system-ui" opacity="0.72" letterSpacing="1.6">
              COFFEE RECORDS
            </text>
          </>
        )}
        {/* スピンドル（中央の金属の軸） */}
        <circle cx={DISC_CX} cy={DISC_CY} r={4.2} fill={`url(#${metalId})`} />
        <circle cx={DISC_CX} cy={DISC_CY} r={4.2} fill="none" stroke="#2a221d" strokeWidth="0.6" />
        </g>
        </g>

        {/* 光の筋（中心を通って向かい合う2本の帯）。回さない＝盤が回っても光は同じ場所に留まる */}
        <g mask={`url(#${grooveMaskId})`} filter={`url(#${blurId})`}>
          <path d={`M${DISC_CX} ${DISC_CY} L${DISC_CX - 40} ${DISC_CY - DISC_R - 10} L${DISC_CX + 10} ${DISC_CY - DISC_R - 10} Z`}
            fill="#efe3d4" opacity={photo ? 0.1 : 0.13} />
          <path d={`M${DISC_CX} ${DISC_CY} L${DISC_CX + 40} ${DISC_CY + DISC_R + 10} L${DISC_CX - 10} ${DISC_CY + DISC_R + 10} Z`}
            fill="#efe3d4" opacity={photo ? 0.07 : 0.09} />
        </g>
        {/* 縁の光（左上だけ） */}
        <path d={EDGE_HL} fill="none" stroke="#a89584" strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" />

        {/* アームレスト（針を上げた腕を休ませる支柱） */}
        <rect x={PIVOT_X - 52} y={PIVOT_Y + 118} width="9" height="16" rx="3" fill={t.pivotBase} stroke={t.pivotRim} strokeWidth="1" />

        {/* トーンアーム。針を上げているときは支点を軸に外へ逃がす。再生の演出では外から盤へ降ろす */}
        <g
          transform={!playing && armLifted ? `rotate(-15 ${PIVOT_X} ${PIVOT_Y})` : undefined}
          className={playing ? 'arm-lower' : undefined}
          style={playing ? ARM_ORIGIN : undefined}
        >
          {/* 腕が台に落とす影 */}
          <line x1={PIVOT_X} y1={PIVOT_Y} x2={ARM_END_X} y2={ARM_END_Y} stroke="#000" strokeOpacity="0.45"
            strokeWidth="6" strokeLinecap="round" filter={`url(#${shadowId})`} transform="translate(10 9)" />
          {/* カウンターウェイト（支点の後ろ） */}
          <line x1={PIVOT_X} y1={PIVOT_Y} x2={WEIGHT_X} y2={WEIGHT_Y} stroke={`url(#${armId})`} strokeWidth="4" />
          <circle cx={WEIGHT_X} cy={WEIGHT_Y} r={9} fill={`url(#${metalId})`} />
          {/* 腕（金属）と、その上の細い光 */}
          <line x1={PIVOT_X} y1={PIVOT_Y} x2={ARM_END_X} y2={ARM_END_Y} stroke={`url(#${armId})`} strokeWidth="4.5" strokeLinecap="round" />
          <line x1={PIVOT_X} y1={PIVOT_Y} x2={ARM_END_X} y2={ARM_END_Y} stroke="#fff" strokeOpacity="0.35" strokeWidth="1"
            strokeLinecap="round" transform="translate(-1 -0.6)" />
          {/* ヘッドシェル（腕と同じ向きに倒す）とカートリッジ・指かけ */}
          <g transform={`rotate(${ARM_DEG} ${HEAD_X} ${HEAD_Y})`}>
            <rect x={HEAD_X - 10} y={HEAD_Y - 14} width="20" height="28" rx="4" fill={`url(#${headId})`} stroke={t.arm[2]} strokeWidth="0.8" />
            <rect x={HEAD_X - 6} y={HEAD_Y + 2} width="12" height="11" rx="1.5" fill="#1a1512" />
            <line x1={HEAD_X + 10} y1={HEAD_Y - 8} x2={HEAD_X + 19} y2={HEAD_Y - 13} stroke={`url(#${armId})`} strokeWidth="2.4" strokeLinecap="round" />
          </g>
          {/* 支点 */}
          <circle cx={PIVOT_X} cy={PIVOT_Y} r={22} fill={t.pivotBase} stroke={t.pivotRim} strokeWidth="1.5" />
          <circle cx={PIVOT_X} cy={PIVOT_Y} r={13} fill={`url(#${metalId})`} opacity="0.85" />
          <circle cx={PIVOT_X} cy={PIVOT_Y} r={5} fill="#1a1512" />
        </g>
      </svg>

      {/* 銘板（実物の型番プレートのような薄い板）。不透明なので台の模様に関係なく読める（4.5:1 はテストで固定） */}
      {caption && (
        <div
          className="relative text-xs mt-0.5 py-1.5 px-4 rounded-lg"
          style={{
            ...READY_STYLE(ready),
            color: plate.text,
            background: `linear-gradient(180deg, ${plate.top} 0%, ${plate.bottom} 100%)`,
            boxShadow: `0 1px 2px rgba(0,0,0,0.45), inset 0 1px 0 ${plate.edge}`,
            ['--plate-accent' as string]: plate.accent,
          }}
        >
          {/* ねじ（左右） */}
          {[6, null].map((left, i) => (
            <span key={i} aria-hidden className="absolute top-1/2 -mt-0.5 w-1 h-1 rounded-full"
              style={{ ...(left !== null ? { left } : { right: 6 }), background: `radial-gradient(circle at 35% 35%, #fff 0%, ${plate.screw} 60%)` }} />
          ))}
          {caption}
        </div>
      )}
    </Frame>
  )
}
