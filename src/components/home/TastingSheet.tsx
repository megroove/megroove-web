import { useState } from 'react'
import type { Bean, Brew } from '../../db'
import { ROAST_LEVEL_LABELS, beanBagNumber } from '../../db'
import StarRating from '../brew/StarRating'
import FlavorChips from '../brew/FlavorChips'
import BeanPickerModal from '../brew/BeanPickerModal'
import NewBeanSheet from '../stock/NewBeanSheet'
import { isLabelScanEnabled } from '../stock/labelScanClient'
import { jacketColor } from '../library/jacketColor'
import type { TastingInput } from './tastingRecord'

// 「飲んだ感想を残す」シート。感想（星・味）が先で、何を飲んだかは分かる範囲で答える。
// 条件（粉量・湯量…）は聞かない＝淹れ方を詰めない人でも 2〜3 タップで残せることが目的（§2 手軽さ）。
//
// 何を飲んだか:
//  - 豆が分かる → ストックから（前回の豆が最初から選ばれている）／新しい豆はストックと同じフォーム（AI 読み取り付き）
//  - 分からない → 「不明」で残す（記録としては残るが、味の傾向・ランキングには入れない）

type Choice = { kind: 'bean'; bean: Bean } | { kind: 'unknown' } | null

interface Props {
  /** 最初に選んでおく豆（前回の豆＝今の袋に付け替え済み）。編集時は無視 */
  defaultBean?: Bean
  /** 編集する記録（感想だけの記録）。渡すと中身を復元する */
  editing?: { brew: Brew; bean?: Bean }
  beans: Bean[]
  frequentFlavors: string[]
  saving: boolean
  onSave: (input: TastingInput) => void
  onClose: () => void
}

// 星の一言（いつもの一杯と同じ文言）
const STAR_LABELS = ['', 'いまひとつ', 'ふつう', 'おいしい', 'また飲みたい', '今年のベスト級']

function initialChoice(editing: Props['editing'], defaultBean?: Bean): Choice {
  if (editing) return editing.bean ? { kind: 'bean', bean: editing.bean } : { kind: 'unknown' }
  return defaultBean ? { kind: 'bean', bean: defaultBean } : null
}

export default function TastingSheet({
  defaultBean, editing, beans, frequentFlavors, saving, onSave, onClose,
}: Props) {
  const [rating, setRating] = useState(editing?.brew.rating ?? 0)
  const [flavors, setFlavors] = useState<string[]>(editing?.brew.flavors ?? [])
  const [choice, setChoice] = useState<Choice>(() => initialChoice(editing, defaultBean))
  const [showPicker, setShowPicker] = useState(false)
  const [showNewBean, setShowNewBean] = useState(false)

  const canSave = rating > 0 && choice !== null && !saving
  const selectedBean = choice?.kind === 'bean' ? choice.bean : undefined
  const aiEnabled = isLabelScanEnabled()

  const handleSave = () => {
    if (!canSave) return
    onSave({ rating, flavors, bean: selectedBean })
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/70 flex items-end justify-center z-50" onClick={onClose}>
        <div
          className="bg-[#2E2018] rounded-t-2xl w-full max-w-lg px-5 pt-2 pb-0 max-h-[88dvh] overflow-y-auto space-y-5"
          onClick={e => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="シートを閉じる"
            onClick={onClose}
            className="mx-auto w-20 h-5 flex items-center justify-center"
          >
            <span className="w-10 h-1 rounded-full bg-[#5a4632]" />
          </button>

          <h3 className="text-[#F7EFE6] font-semibold text-lg">
            {editing ? '感想を直す' : '飲んだ感想を残す'}
          </h3>

          {/* 感想（星）が先 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-[#CE9C68]">どうでしたか？</p>
              <p className="text-xs text-[#A8916F]">{STAR_LABELS[rating]}</p>
            </div>
            <StarRating value={rating} onChange={setRating} />
          </div>

          {/* 何を飲んだか */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#CE9C68]">何を飲みましたか？</p>

            {selectedBean ? (
              <button
                type="button"
                onClick={() => setShowPicker(true)}
                className="w-full min-h-11 bg-[#1a0a05] border border-[#CE9C68] rounded-xl p-3 flex items-center gap-3 text-left active:opacity-80"
              >
                {selectedBean.photoDataUrl ? (
                  <img src={selectedBean.photoDataUrl} alt="" className="w-10 h-10 rounded object-cover shrink-0" />
                ) : (
                  <span
                    className="w-10 h-10 rounded shrink-0"
                    style={{ background: jacketColor(selectedBean.origin || selectedBean.name, selectedBean.roastLevel).bg }}
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#F7EFE6] truncate">{selectedBean.name}</span>
                  <span className="block text-[11px] text-[#A8916F] truncate">
                    {ROAST_LEVEL_LABELS[selectedBean.roastLevel]}
                    {selectedBean.origin ? ` · ${selectedBean.origin}` : ''}
                    {beanBagNumber(selectedBean, beans) >= 2 ? ` · ${beanBagNumber(selectedBean, beans)}袋目` : ''}
                  </span>
                </span>
                <span className="text-xs text-[#CE9C68] shrink-0">変える</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowPicker(true)}
                className={`w-full min-h-11 rounded-xl p-3 text-sm text-left active:opacity-80 border ${
                  choice?.kind === 'unknown'
                    ? 'bg-[#1a0a05] border-[#3e3020] text-[#A8916F]'
                    : 'bg-[#1a0a05] border-dashed border-[#CE9C68]/60 text-[#CE9C68]'
                }`}
              >
                ストックから豆を選ぶ
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowNewBean(true)}
                className="min-h-11 rounded-xl px-3 py-2 text-xs font-medium border border-dashed border-[#993C1D]/70 text-[#CE9C68] active:opacity-80"
              >
                {aiEnabled ? '＋ 新しい豆（写真で読み取り）' : '＋ 新しい豆を追加'}
              </button>
              <button
                type="button"
                onClick={() => setChoice({ kind: 'unknown' })}
                aria-pressed={choice?.kind === 'unknown'}
                className={`min-h-11 rounded-xl px-3 py-2 text-xs font-medium border active:opacity-80 ${
                  choice?.kind === 'unknown'
                    ? 'bg-[#3e3020] border-[#CE9C68] text-[#F7EFE6] font-semibold'
                    : 'bg-[#1a0a05] border-[#3e3020] text-[#CE9C68]'
                }`}
              >
                {choice?.kind === 'unknown' ? '✓ 分からない' : '分からない'}
              </button>
            </div>

            {choice?.kind === 'unknown' && (
              <p className="text-[11px] text-[#A8916F] leading-relaxed">
                「銘柄不明」として残します。杯数には数えますが、好みの傾向やランキングには入れません。
              </p>
            )}
          </div>

          {/* 味（任意） */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#CE9C68]">感じた味（任意）</p>
            <FlavorChips selected={flavors} onChange={setFlavors} frequent={frequentFlavors} />
          </div>

          <p className="text-[11px] text-[#A8916F] leading-relaxed">
            カフェインは1杯ぶんの目安（約96mg・参考値）として数えます。
          </p>

          {/* 保存は常に見える位置に（味のチップが長くても、星を付けてすぐ残せるように） */}
          <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-[#2E2018] border-t border-[#3e3020] space-y-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className="w-full bg-[#993C1D] text-[#F7EFE6] py-3.5 rounded-2xl text-base font-semibold active:opacity-80 disabled:opacity-40"
            >
              {saving ? '保存中...' : editing ? 'この内容で直す' : 'この一杯を残す'}
            </button>
            {!canSave && !saving && (
              <p className="text-[11px] text-[#A8916F] text-center">
                {rating === 0 ? '星を選ぶと残せます' : '何を飲んだか（分からなければ「分からない」）を選んでください'}
              </p>
            )}
          </div>
        </div>
      </div>

      {showPicker && (
        <BeanPickerModal
          currentBeanId={selectedBean?.id}
          onSelect={bean => setChoice({ kind: 'bean', bean })}
          onClose={() => setShowPicker(false)}
        />
      )}

      {showNewBean && (
        <NewBeanSheet
          onSaved={bean => { setChoice({ kind: 'bean', bean }); setShowNewBean(false) }}
          onCancel={() => setShowNewBean(false)}
        />
      )}
    </>
  )
}
