import { useId } from 'react'
import { DECK_THEMES, isDeckThemeAvailable, METALS, type DeckTheme, type DeckThemeId } from './deckTheme'
import DeckPlinth from './DeckPlinth'

// 設定画面の「レコード台」。素材の見本を並べて選ぶ。
// 有料のものは購入の仕組みができるまで「有料（準備中）」として見本だけ見せ、選べない（ユーザー選択 A 案）。
// 選択中は枠の色だけでなく、✓ と太字でも示す（§9 色だけで示さない）

// 見本の盤の溝（レーベルの外〜縁）
const SWATCH_GROOVES: number[] = []
for (let r = 9.5; r < 22; r += 0.55) {
  if (Math.abs(r - 13.5) > 0.6 && Math.abs(r - 17.5) > 0.6) SWATCH_GROOVES.push(Math.round(r * 100) / 100)
}

export function Swatch({ theme, selected, onPick, available = isDeckThemeAvailable(theme), note }: {
  theme: DeckTheme; selected: boolean; onPick: () => void
  /** 選べるか（既定は無料のものだけ）。パスポートで完成させた台は呼ぶ側が true を渡す */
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
      aria-label={available ? theme.name : `${theme.name}（有料・準備中）`}
      className={`flex flex-col gap-1.5 text-left ${available ? 'active:opacity-80' : 'cursor-default'}`}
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

export default function DeckThemePicker({ value, onChange, unlocked = [] }: {
  value: DeckThemeId; onChange: (id: DeckThemeId) => void
  /** パスポートで完成させた有料の台（選べる） */
  unlocked?: readonly string[]
}) {
  const free = DECK_THEMES.filter(t => t.tier === 'free')
  const built = DECK_THEMES.filter(t => t.tier === 'pro' && unlocked.includes(t.id))
  const pro = DECK_THEMES.filter(t => t.tier === 'pro' && !unlocked.includes(t.id))
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        {free.map(t => <Swatch key={t.id} theme={t} selected={t.id === value} onPick={() => onChange(t.id)} />)}
        {built.map(t => <Swatch key={t.id} theme={t} selected={t.id === value} onPick={() => onChange(t.id)} available note="組み立てた台" />)}
      </div>
      {pro.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-[#CE9C68]">
            有料<span className="text-[#A8916F]"> — パスポートで国を集めると届く部品で組み立てられます（購入の仕組みは準備中）</span>
          </p>
          <div className="grid grid-cols-3 gap-3 opacity-90">
            {pro.map(t => <Swatch key={t.id} theme={t} selected={false} onPick={() => {}} />)}
          </div>
        </div>
      )}
    </div>
  )
}
