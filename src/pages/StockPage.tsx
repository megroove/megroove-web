import { useNavigate } from 'react-router-dom'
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
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('beans')

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* 下タブから外した（2026-12-14 段階5）。ホーム右上・設定から開くので「戻る」を置く */}
      <div className="px-4 pt-5 pb-3 flex flex-col gap-2">
        <button type="button" onClick={() => navigate(-1)} className="text-[#CE9C68] text-sm self-start min-h-11 -my-2">
          ← 戻る
        </button>
        <h2 className="text-xl font-semibold text-[#F7EFE6]">ストック</h2>
      </div>

      <div className="flex border-b border-[#2e2018]">
        {TABS.map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors border-b-2 ${
              tab === t.key
                ? 'text-[#CE9C68] border-[#993C1D]'
                : 'text-[#6b5a4a] border-transparent'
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
