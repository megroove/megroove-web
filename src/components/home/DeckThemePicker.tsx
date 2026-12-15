import { useEffect, useId, useRef, useState } from 'react'
import { DECK_THEMES, isDeckThemeAvailable, METALS, type DeckTheme, type DeckThemeId } from './deckTheme'
import DeckPlinth from './DeckPlinth'
import { ownedDecks, remainingDecks, type DeckBuild } from './deckBuild'

// 設定画面の「レコード台」。素材の見本を並べて選ぶ。
// クラシックは誰でも使える。残り14台は「最初の1台」かパスポートの部品で手に入れる（手に入れるまでは見本だけ・選べない）。
// 選択中は枠の色だけでなく、✓ と太字でも示す（§9 色だけで示さない）

// 見本の盤の溝（レーベルの外〜縁）
const SWATCH_GROOVES: number[] = []
for (let r = 9.5; r < 22; r += 0.55) {
  if (Math.abs(r - 13.5) > 0.6 && Math.abs(r - 17.5) > 0.6) SWATCH_GROOVES.push(Math.round(r * 100) / 100)
}

export function Swatch({ theme, selected, onPick, available = isDeckThemeAvailable(theme), note }: {
  theme: DeckTheme; selected: boolean; onPick: () => void
  /** 選べるか（既定はクラシックだけ）。手に入れた台は呼ぶ側が true を渡す */
  available?: boolean
  /** 名前の下に添える一言（「完成」など） */
  note?: string
}) {
  const platter = METALS[theme.metal].platter
  const gid = useId().replace(/:/g, '')
  return (
    <button
      type="button"
      onClick={available ? onPick : undefined}
      aria-pressed={available ? selected : undefined}
      aria-disabled={!available}
      aria-label={available ? theme.name : `${theme.name}（パスポートで集める）`}
      className={`w-full flex flex-col gap-1.5 text-left ${available ? 'active:opacity-80' : 'cursor-default'}`}
    >
      <span
        className={`relative block w-full aspect-[4/3] rounded-xl overflow-hidden border ${
          selected ? 'ring-2 ring-[#CE9C68] ring-offset-2 ring-offset-[#2E2018]' : ''
        }`}
        style={{ borderColor: theme.border }}
      >
        <DeckPlinth spec={theme.plinth} radius={12} />
        {/* 小さな盤（プラッターの縁＋黒い盤＋溝＋コーラルのレーベル）。SVG で描く＝縦横の比が保たれ、どの幅でも必ず円になる
            （CSS の aspect-ratio を絶対配置で使うと、ブラウザによって楕円に伸びた） */}
        <svg viewBox="0 0 100 75" className="absolute inset-0 w-full h-full" aria-hidden>
          <defs>
            <linearGradient id={`${gid}p`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={platter[0]} />
              <stop offset="65%" stopColor={platter[2]} />
              <stop offset="100%" stopColor={platter[3]} />
            </linearGradient>
            <filter id={`${gid}s`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6" /></filter>
            <filter id={`${gid}b`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.1" /></filter>
            <radialGradient id={`${gid}d`} cx="40%" cy="32%" r="75%">
              <stop offset="0%" stopColor="#211b18" />
              <stop offset="60%" stopColor="#110d0b" />
              <stop offset="100%" stopColor="#070504" />
            </radialGradient>
            <mask id={`${gid}m`}>
              <circle cx="50" cy="37.5" r="22" fill="#fff" />
              <circle cx="50" cy="37.5" r="9.5" fill="#000" />
            </mask>
          </defs>
          <circle cx="51" cy="39.5" r="25" fill="#000" opacity="0.55" filter={`url(#${gid}s)`} />
          <circle cx="50" cy="37.5" r="25" fill={`url(#${gid}p)`} />
          {/* 盤（ホームの盤と同じ質感: 光の来る盤面・細かな溝と曲の切れ目・回らない光の筋） */}
          <circle cx="50" cy="37.5" r="22.5" fill={`url(#${gid}d)`} />
          {SWATCH_GROOVES.map(r => (
            <circle key={r} cx="50" cy="37.5" r={r} fill="none" stroke="#2e2723"
              strokeOpacity={0.45 + 0.3 * Math.sin(r * 4) ** 2} strokeWidth="0.25" />
          ))}
          {[13.5, 17.5].map(r => (
            <circle key={r} cx="50" cy="37.5" r={r} fill="none" stroke="#3b332e" strokeWidth="0.55" />
          ))}
          <circle cx="50" cy="37.5" r="8.5" fill="#993C1D" />
          <circle cx="50" cy="37.5" r="1" fill="#b8ada3" />
          <path d="M50 37.5 L43 14 L52 14 Z M50 37.5 L57 61 L48 61 Z" fill="#efe3d4" opacity="0.12"
            mask={`url(#${gid}m)`} filter={`url(#${gid}b)`} />
        </svg>
        {selected && (
          <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#993C1D] text-[#F7EFE6] text-[11px] font-bold flex items-center justify-center">✓</span>
        )}
      </span>
      <span className={`text-[11px] leading-tight ${selected ? 'text-[#F7EFE6] font-semibold' : 'text-[#CE9C68]'}`}>
        {theme.name}
        {note && <span className="block text-[10px] text-[#A8916F] font-normal">{note}</span>}
      </span>
    </button>
  )
}

/**
 * 最初の1台を選ぶ（集める14台から好きなものを1つ・選び直せない）。
 * 見本をタップ→その下で「この台にする」を確かめてから決める（1回きりなので、うっかり決まらないように）
 */
export function StarterPicker({ build, onChoose, cols = 3 }: {
  build: DeckBuild
  onChoose: (id: DeckThemeId) => void
  cols?: 3 | 4
}) {
  const [pending, setPending] = useState<DeckThemeId | null>(null)
  const choices = remainingDecks(build).map(id => DECK_THEMES.find(t => t.id === id)!)
  const picked = pending ? DECK_THEMES.find(t => t.id === pending)! : null
  // 確かめる欄は見本の下に出る。下のほうの台を選んだときに画面の外にならないよう、そこまで寄せる
  const confirmRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (pending) confirmRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [pending])
  return (
    <div className="flex flex-col gap-3">
      <div className={`grid ${cols === 4 ? 'grid-cols-4 gap-2' : 'grid-cols-3 gap-3'}`}>
        {choices.map(t => (
          <Swatch key={t.id} theme={t} available selected={t.id === pending} onPick={() => setPending(t.id)} />
        ))}
      </div>
      {picked && (
        <div ref={confirmRef} className="flex flex-col gap-2 rounded-xl bg-[#3e3020] p-3">
          <p className="text-xs text-[#F7EFE6] leading-relaxed">
            「{picked.name}」を最初の1台にしますか？<span className="text-[#A8916F]">あとから選び直すことはできません。</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setPending(null)}
              className="min-h-11 rounded-xl border border-[#5a4636] text-sm text-[#CE9C68] active:opacity-80">やめる</button>
            <button type="button" onClick={() => { onChoose(picked.id); setPending(null) }}
              className="min-h-11 rounded-xl bg-[#993C1D] text-sm text-[#F7EFE6] font-semibold active:opacity-80">この台にする</button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function DeckThemePicker({ value, onChange, build, onChooseStarter }: {
  value: DeckThemeId; onChange: (id: DeckThemeId) => void
  /** パスポートの組み立て（最初の1台・完成した台） */
  build: DeckBuild
  onChooseStarter: (id: DeckThemeId) => void
}) {
  const fixed = DECK_THEMES.filter(t => t.tier === 'fixed')
  const owned = ownedDecks(build).map(id => DECK_THEMES.find(t => t.id === id)!)
  const rest = remainingDecks(build).map(id => DECK_THEMES.find(t => t.id === id)!)
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        {fixed.map(t => <Swatch key={t.id} theme={t} selected={t.id === value} onPick={() => onChange(t.id)} />)}
        {owned.map(t => (
          <Swatch key={t.id} theme={t} selected={t.id === value} onPick={() => onChange(t.id)} available
            note={t.id === build.starter ? '最初の1台' : '組み立てた台'} />
        ))}
      </div>
      {!build.starter && (
        <div className="flex flex-col gap-2 rounded-xl border border-[#CE9C68]/60 p-3">
          <p className="text-sm text-[#F7EFE6] font-medium">好きな1台を選べます</p>
          <p className="text-xs text-[#A8916F]">1台だけ、すぐに使えます（選び直しはできません）。ほかの台はパスポートで集めます。</p>
          <StarterPicker build={build} onChoose={onChooseStarter} />
        </div>
      )}
      {build.starter && rest.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-[#CE9C68]">
            パスポートで集める<span className="text-[#A8916F]"> — シングルで味わった国で届く部品で組み立てられます（パスポートの「組み立て中のレコード台」から）</span>
          </p>
          <div className="grid grid-cols-3 gap-3 opacity-90">
            {rest.map(t => <Swatch key={t.id} theme={t} selected={false} onPick={() => {}} />)}
          </div>
        </div>
      )}
    </div>
  )
}
