// 表示モード（シンプル／こだわり）で使う共通の部品。
// 隠すのは見た目だけで、中身は1か所にだけ書き、開閉の初期値をモードで変える（CLAUDE.md §8）

// 畳んだ見出し。閉じていても中身の要約（summary）を1行で見せる
export function FoldHeader({ open, onToggle, label, summary }: {
  open: boolean; onToggle: () => void; label: string; summary?: string
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="w-full min-h-11 bg-[#2E2018] rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-left active:opacity-80"
    >
      <span className="flex flex-col min-w-0">
        <span className="text-sm text-[#F7EFE6] font-medium">{label}</span>
        {summary && <span className="text-xs text-[#A8916F] mt-0.5 tabular-nums">{summary}</span>}
      </span>
      <span aria-hidden className={`text-[#CE9C68] text-sm transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
    </button>
  )
}

// 画面の末尾に置く切り替え。simpleLabel は「こだわりにすると何が変わるか」を括弧で添える
export function ViewModeLink({ simple, onToggle, simpleLabel }: {
  simple: boolean; onToggle: () => void; simpleLabel: string
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="self-center min-h-11 px-4 text-sm text-[#CE9C68] underline underline-offset-4 decoration-[#CE9C68]/40"
    >
      {simple ? simpleLabel : 'シンプル表示に戻す'}
    </button>
  )
}
