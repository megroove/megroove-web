import { useEffect, useMemo, useState } from 'react'
import type { Bean, Brew, CafeVisit } from '../../db'
import { ROAST_LEVEL_LABELS, beanBagNumber, getAllCafeVisits } from '../../db'
import { CAFE_CHAINS } from '../../db/cafes'
import OriginInput from '../OriginInput'
import { CafeIcon } from '../icons'
import { CHAIN_DRINKS } from '../cafe/chainDrinks'
import {
  ESTIMATE_SOURCE_LABELS, estimateCafeDrink, estimateCafeTastingCaffeine, formatEstimate, normalizeDrinkName,
} from '../cafe/drinkEstimate'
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
//  - 豆は分からないが、お店で飲んだ → 店名＋ドリンク名でカフェ記録として残す。豆は過去の記録→定番一覧から推定（印付き）
//  - 分からない → 「不明」で残す（記録としては残るが、味の傾向・ランキングには入れない）

type Choice = { kind: 'bean'; bean: Bean } | { kind: 'cafe' } | { kind: 'unknown' } | null

interface Props {
  /** 最初に選んでおく豆（前回の豆＝今の袋に付け替え済み）。編集時は無視 */
  defaultBean?: Bean
  /** 編集する記録（感想だけの記録）。渡すと中身を復元する */
  editing?: { brew: Brew; bean?: Bean }
  beans: Bean[]
  frequentFlavors: string[]
  /** 「お店で飲んだ」を出すか（カフェ記録＝サブ機能がオンのときだけ） */
  allowCafe?: boolean
  saving: boolean
  onSave: (input: TastingInput) => void
  onClose: () => void
}

/** 表記ゆれ（ひらがな/カタカナ・空白など）を同じ名前として1つにまとめる */
function uniqueByName(seen: Set<string>, name: string): boolean {
  const k = normalizeDrinkName(name)
  if (seen.has(k)) return false
  seen.add(k)
  return true
}

// 星の一言（いつもの一杯と同じ文言）
const STAR_LABELS = ['', 'いまひとつ', 'ふつう', 'おいしい', 'また飲みたい', '今年のベスト級']

function initialChoice(editing: Props['editing'], defaultBean?: Bean): Choice {
  if (editing) return editing.bean ? { kind: 'bean', bean: editing.bean } : { kind: 'unknown' }
  return defaultBean ? { kind: 'bean', bean: defaultBean } : null
}

export default function TastingSheet({
  defaultBean, editing, beans, frequentFlavors, allowCafe = false, saving, onSave, onClose,
}: Props) {
  const [rating, setRating] = useState(editing?.brew.rating ?? 0)
  const [flavors, setFlavors] = useState<string[]>(editing?.brew.flavors ?? [])
  const [choice, setChoice] = useState<Choice>(() => initialChoice(editing, defaultBean))
  const [showPicker, setShowPicker] = useState(false)
  const [showNewBean, setShowNewBean] = useState(false)
  // お店で飲んだ
  const [cafeName, setCafeName] = useState('')
  const [drinkName, setDrinkName] = useState('')
  const [useEstimate, setUseEstimate] = useState(true)
  const [visits, setVisits] = useState<CafeVisit[]>([])

  // 店名・ドリンク名の候補と推定に使う（シートを開いたときに一度だけ読む）
  useEffect(() => {
    let alive = true
    getAllCafeVisits().then(v => { if (alive) setVisits(v) }).catch(() => {})
    return () => { alive = false }
  }, [])

  const recentCafes = useMemo(() => {
    const seen = new Set<string>()
    return [...visits]
      .sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
      .map(v => v.cafeName)
      .filter(n => n && uniqueByName(seen, n))
  }, [visits])

  // ドリンク名の候補: その店の過去のドリンク（新しい順）＋定番一覧のその店のドリンク
  const drinkCandidates = useMemo(() => {
    const cafe = normalizeDrinkName(cafeName)
    if (!cafe) return { recent: [] as string[], master: [] as string[] }
    const seen = new Set<string>()
    const recent = [...visits]
      .filter(v => normalizeDrinkName(v.cafeName) === cafe && v.drinkName)
      .sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
      .map(v => v.drinkName!)
      .filter(n => uniqueByName(seen, n))
    const master = CHAIN_DRINKS
      .filter(d => cafe.includes(normalizeDrinkName(d.cafe)))
      .map(d => d.drink)
      .filter(n => uniqueByName(seen, n))
    // 入力中の名前と表記ゆれだけ違う候補は出さない（「はうすぶれんど」と「ハウスブレンド」を並べない）
    const typed = normalizeDrinkName(drinkName)
    const notTyped = (n: string) => normalizeDrinkName(n) !== typed
    return { recent: recent.filter(notTyped), master: master.filter(notTyped) }
  }, [cafeName, drinkName, visits])

  const estimate = useMemo(
    () => (choice?.kind === 'cafe' ? estimateCafeDrink(cafeName, drinkName, visits) : null),
    [choice, cafeName, drinkName, visits],
  )

  const cafeReady = cafeName.trim() !== '' && drinkName.trim() !== ''
  const canSave = rating > 0 && choice !== null && (choice.kind !== 'cafe' || cafeReady) && !saving
  const selectedBean = choice?.kind === 'bean' ? choice.bean : undefined
  const aiEnabled = isLabelScanEnabled()

  const handleSave = () => {
    if (!canSave) return
    if (choice?.kind === 'cafe') {
      const c = estimateCafeTastingCaffeine(cafeName, drinkName, visits)
      onSave({
        rating, flavors,
        cafe: {
          cafeName, drinkName,
          estimate: useEstimate && estimate ? estimate : undefined,
          caffeine: c.caffeine,
        },
      })
      return
    }
    onSave({ rating, flavors, bean: selectedBean })
  }

  const choiceButton = (kind: 'cafe' | 'unknown', label: string) => {
    const on = choice?.kind === kind
    return (
      <button
        type="button"
        onClick={() => setChoice({ kind })}
        aria-pressed={on}
        className={`min-h-11 rounded-xl px-3 py-2 text-xs font-medium border active:opacity-80 ${
          on
            ? 'bg-[#3e3020] border-[#CE9C68] text-[#F7EFE6] font-semibold'
            : 'bg-[#1a0a05] border-[#3e3020] text-[#CE9C68]'
        }`}
      >
        {on ? `✓ ${label}` : label}
      </button>
    )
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
                  choice?.kind === 'unknown' || choice?.kind === 'cafe'
                    ? 'bg-[#1a0a05] border-[#3e3020] text-[#A8916F]'
                    : 'bg-[#1a0a05] border-dashed border-[#CE9C68]/60 text-[#CE9C68]'
                }`}
              >
                ストックから豆を選ぶ
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNewBean(true)}
              className="w-full min-h-11 rounded-xl px-3 py-2 text-xs font-medium border border-dashed border-[#993C1D]/70 text-[#CE9C68] active:opacity-80"
            >
              {aiEnabled ? '＋ 新しい豆（袋の写真で読み取り）' : '＋ 新しい豆を追加'}
            </button>

            <p className="text-[11px] text-[#A8916F] pt-1">豆が分からないとき</p>
            {/* 感想だけの記録（Brew）を直すときは、カフェ記録には変えられないので出さない */}
            <div className={`grid gap-2 ${editing || !allowCafe ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {!editing && allowCafe && choiceButton('cafe', 'お店で飲んだ')}
              {choiceButton('unknown', '分からない')}
            </div>

            {choice?.kind === 'cafe' && (
              <div className="bg-[#1a0a05] rounded-xl p-3 space-y-3">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#A8916F]">お店の名前</span>
                  <OriginInput
                    value={cafeName}
                    onChange={setCafeName}
                    placeholder="例: ドトール"
                    recentOrigins={recentCafes}
                    master={CAFE_CHAINS}
                    suggestionIcon={<CafeIcon size={13} />}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#A8916F]">ドリンクの名前</span>
                  <OriginInput
                    value={drinkName}
                    onChange={setDrinkName}
                    placeholder="例: ブレンドコーヒー"
                    recentOrigins={drinkCandidates.recent}
                    master={drinkCandidates.master}
                    suggestionIcon={<CafeIcon size={13} />}
                  />
                </label>
                {cafeReady && (estimate ? (
                  <div className="rounded-lg border border-dashed border-[#CE9C68]/60 p-3 space-y-1.5">
                    <p className="text-xs text-[#F7EFE6]">
                      <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-[#3e3020] text-[10px] text-[#CE9C68] font-semibold">推定</span>
                      {formatEstimate(estimate)}
                    </p>
                    <p className="text-[11px] text-[#A8916F]">{ESTIMATE_SOURCE_LABELS[estimate.source]}。あとで記録の編集から直せます</p>
                    <label className="flex items-center gap-2 min-h-11 text-xs text-[#CE9C68]">
                      <input
                        type="checkbox"
                        checked={useEstimate}
                        onChange={e => setUseEstimate(e.target.checked)}
                        className="w-4 h-4 accent-[#993C1D]"
                      />
                      この推定を好みの傾向に使う
                    </label>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#A8916F] leading-relaxed">
                    豆の手がかりがないので、お店と一杯の記録として残します（産地はあとで記録の編集から入れられます）。
                  </p>
                ))}
              </div>
            )}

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
            {choice?.kind === 'cafe'
              ? 'カフェインは前回の同じ一杯の種類とサイズか、1杯ぶんの目安（約96mg）で数えます（参考値）。'
              : 'カフェインは1杯ぶんの目安（約96mg・参考値）として数えます。'}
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
                {rating === 0
                  ? '星を選ぶと残せます'
                  : choice?.kind === 'cafe'
                    ? 'お店とドリンクの名前を入れてください'
                    : '何を飲んだか（分からなければ「分からない」）を選んでください'}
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
