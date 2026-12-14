import { DECK_THEMES, isDeckThemeAvailable, METALS, type DeckTheme, type DeckThemeId } from './deckTheme'
import DeckPlinth from './DeckPlinth'

// 設定画面の「レコード台」。素材の見本を並べて選ぶ。
// 有料のものは購入の仕組みができるまで「有料（準備中）」として見本だけ見せ、選べない（ユーザー選択 A 案）。
// 選択中は枠の色だけでなく、✓ と太字でも示す（§9 色だけで示さない）

function Swatch({ theme, selected, onPick }: { theme: DeckTheme; selected: boolean; onPick: () => void }) {
  const available = isDeckThemeAvailable(theme)
  const platter = METALS[theme.metal].platter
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
        {/* 小さな盤（プラッターの縁＋黒い盤＋コーラルのレーベル） */}
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[62%] aspect-square rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
          style={{ background: `linear-gradient(135deg, ${platter[0]}, ${platter[2]} 65%, ${platter[3]})`, padding: '4%' }}>
          <span className="block w-full h-full rounded-full"
            style={{ background: 'repeating-radial-gradient(circle, #15110f 0 1.5px, #221c19 1.5px 3px)' }}>
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[36%] aspect-square rounded-full bg-[#993C1D]" />
          </span>
        </span>
        {selected && (
          <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#993C1D] text-[#F7EFE6] text-[11px] font-bold flex items-center justify-center">✓</span>
        )}
      </span>
      <span className={`text-[11px] leading-tight ${selected ? 'text-[#F7EFE6] font-semibold' : 'text-[#CE9C68]'}`}>
        {theme.name}
      </span>
    </button>
  )
}

export default function DeckThemePicker({ value, onChange }: { value: DeckThemeId; onChange: (id: DeckThemeId) => void }) {
  const free = DECK_THEMES.filter(isDeckThemeAvailable)
  const pro = DECK_THEMES.filter(t => !isDeckThemeAvailable(t))
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        {free.map(t => <Swatch key={t.id} theme={t} selected={t.id === value} onPick={() => onChange(t.id)} />)}
      </div>
      {pro.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-[#CE9C68]">
            有料（準備中）<span className="text-[#A8916F]"> — 購入の仕組みを準備しています。いまは見本だけご覧いただけます</span>
          </p>
          <div className="grid grid-cols-3 gap-3 opacity-90">
            {pro.map(t => <Swatch key={t.id} theme={t} selected={false} onPick={() => {}} />)}
          </div>
        </div>
      )}
    </div>
  )
}
