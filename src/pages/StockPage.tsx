import LibrarySwitch from '../components/library/LibrarySwitch'
import { useState } from 'react'
import BeanTab from '../components/stock/BeanTab'
import EquipmentTab from '../components/stock/EquipmentTab'
import RecipeTab from '../components/stock/RecipeTab'

type Tab = 'beans' | 'equipment' | 'recipes'

const TABS: { key: Tab; label: string }[] = [
  { key: 'beans',     label: '豆' },
  { key: 'equipment', label: '器具' },
  { key: 'recipes',   label: 'レシピ' },
]

export default function StockPage() {
  const [tab, setTab] = useState<Tab>('beans')

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* ライブラリの中の「ストック」（2026-12-14 ユーザー選択 A）。見出しはライブラリと同じにし、上の切り替えで記録と行き来する */}
      <div className="px-4 pt-5 pb-3">
        <h2 className="text-xl font-semibold text-[#F7EFE6]">ライブラリ</h2>
      </div>
      <LibrarySwitch current="stock" />

      <div className="flex border-b border-[#2e2018]">
        {TABS.map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            className={`flex-1 min-h-11 py-2.5 text-sm font-medium transition-colors border-b-2 ${
              tab === t.key
                ? 'text-[#CE9C68] border-[#993C1D]'
                : 'text-[#A8916F] border-transparent'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {tab === 'beans'     && <BeanTab />}
        {tab === 'equipment' && <EquipmentTab />}
        {tab === 'recipes'   && <RecipeTab />}
      </div>
    </div>
  )
}
