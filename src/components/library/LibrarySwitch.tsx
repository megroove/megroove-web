import { useNavigate } from 'react-router-dom'
import { DiscIcon, StockIcon } from '../icons'

// ライブラリの「記録｜ストック」（2026-12-14 ユーザー選択 A）。
// 飲んだ記録＝聴いた盤の棚／手元の豆と道具＝これから聴く盤の箱、を1つの場所にそろえる。
// 住所は /library と /stock のまま（ほかの画面からの導線を壊さない）。切り替えは履歴を積まない（戻るで行き来しない）。
// 下の段（ブリュー/カフェ・豆/器具/レシピ）は細い下線のタブなので、ここは大きな2択にして見分ける。選択は色＋太字＋下線（§9）
export default function LibrarySwitch({ current }: { current: 'records' | 'stock' }) {
  const navigate = useNavigate()
  const items = [
    { key: 'records', label: '記録', to: '/library', Icon: DiscIcon },
    { key: 'stock', label: 'ストック', to: '/stock', Icon: StockIcon },
  ] as const
  return (
    <div className="mx-4 mb-3 grid grid-cols-2 bg-[#2E2018] rounded-xl p-1 shrink-0" role="tablist">
      {items.map(({ key, label, to, Icon }) => {
        const on = current === key
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => { if (!on) navigate(to, { replace: true }) }}
            className={`min-h-11 rounded-lg text-sm flex items-center justify-center gap-1.5 active:opacity-80 ${
              on ? 'bg-[#993C1D] text-[#F7EFE6] font-semibold' : 'text-[#CE9C68]'
            }`}
          >
            <Icon size={15} />
            <span className={on ? 'underline underline-offset-4 decoration-[#F7EFE6]/50' : undefined}>{label}</span>
          </button>
        )
      })}
    </div>
  )
}
