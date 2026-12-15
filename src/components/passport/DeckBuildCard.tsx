import { useState } from 'react'
import { DECK_THEMES, type DeckThemeId } from '../home/deckTheme'
import DeckAssembly from '../home/DeckAssembly'
import { StarterPicker, Swatch } from '../home/DeckThemePicker'
import { COLLECT_DECKS, DECK_PARTS, PARTS_PER_DECK, buildProgress, ownedDecks, remainingDecks, type DeckBuild } from '../home/deckBuild'

// パスポートの「組み立て中のレコード台」（2026-12-14 ユーザー選択 案2）。
// 小さな横並びのカードを全体の進捗のすぐ下に置き、タップで大きな画面（シート）を開く。
// カードを小さくするのは、ジャケットまでのスクロールを増やさないため（未登録の豆を下へ移したのと同じ理由）。

const themeOf = (id: DeckThemeId) => DECK_THEMES.find(t => t.id === id)!
// 組み立てを始める前の見本（設計図だけ）に使う台
const BLUEPRINT = COLLECT_DECKS[0]

function PartBars({ parts }: { parts: number }) {
  return (
    <div className="flex gap-1" aria-hidden>
      {DECK_PARTS.map((name, i) => (
        <span key={name} className={'h-1.5 flex-1 rounded-full ' + (i < parts ? 'bg-[#CE9C68]' : 'border border-dashed border-[#5a4636]')} />
      ))}
    </div>
  )
}

export function DeckBuildCard({ build, earned, onOpen }: { build: DeckBuild; earned: number; onOpen: () => void }) {
  const { spare, parts } = buildProgress(build, earned)
  const allDone = remainingDecks(build).length === 0
  const target = build.target ? themeOf(build.target) : null
  return (
    <button type="button" onClick={onOpen}
      className="w-full bg-[#2E2018] rounded-xl p-3 flex items-center gap-3 text-left active:opacity-80">
      <div className="w-[44%] shrink-0">
        <DeckAssembly theme={target ?? BLUEPRINT} parts={target ? parts : 0} />
      </div>
      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
        <p className="text-[11px] text-[#A8916F]">
          組み立て中のレコード台{build.done.length > 0 && <>・完成 {build.done.length}台</>}
        </p>
        {allDone ? (
          <p className="text-sm text-[#F7EFE6] font-semibold">すべての台が完成しました</p>
        ) : target ? (
          <>
            <p className="text-sm text-[#F7EFE6] font-semibold">{target.name}</p>
            <PartBars parts={parts} />
            <p className="text-[11px] text-[#A8916F] leading-snug">
              次は<span className="text-[#F7EFE6] font-semibold">{DECK_PARTS[parts]}</span>
              （あと部品{PARTS_PER_DECK - parts}つ）
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-[#F7EFE6] font-semibold">組み立てる台を選ぶ</p>
            <p className="text-[11px] text-[#A8916F] leading-snug">
              {spare > 0
                ? <>部品が<span className="text-[#F7EFE6] font-semibold">{spare}つ</span>届いています</>
                : 'シングルで味わった国で、部品が届きます'}
            </p>
          </>
        )}
      </div>
      <span className="text-[#A8916F] text-sm shrink-0" aria-hidden>→</span>
    </button>
  )
}

export function DeckBuildSheet({ build, earned, current, completed, onPickTarget, onChooseStarter, onUse, onClose }: {
  build: DeckBuild
  /** いま完成した台（シートの先頭で見せる） */
  completed?: DeckThemeId | null
  earned: number
  /** ホームでいま使っている台 */
  current: DeckThemeId
  onPickTarget: (id: DeckThemeId) => void
  /** 最初の1台を決める（まだ選んでいない人だけ） */
  onChooseStarter: (id: DeckThemeId) => void
  onUse: (id: DeckThemeId) => void
  onClose: () => void
}) {
  const { spare, parts } = buildProgress(build, earned)
  const target = build.target ? themeOf(build.target) : null
  const [choosing, setChoosing] = useState(!target)
  const choices = remainingDecks(build).map(themeOf)
  const owned = ownedDecks(build).map(themeOf)

  return (
    <div className="fixed inset-0 bg-black/70 flex items-end justify-center z-50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="レコード台を組み立てる"
        className="bg-[#2E2018] rounded-t-2xl w-full max-w-lg px-5 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[88dvh] overflow-y-auto flex flex-col gap-4"
        onClick={e => e.stopPropagation()}
      >
        <button type="button" aria-label="シートを閉じる" onClick={onClose} className="mx-auto w-20 h-5 flex items-center justify-center">
          <span className="w-10 h-1 rounded-full bg-[#5a4636]" />
        </button>
        <div>
          <h3 className="text-base font-semibold text-[#F7EFE6]">レコード台を組み立てる</h3>
          <p className="text-xs text-[#A8916F] mt-1 leading-relaxed">
            シングルで味わった国が増えるごとに部品が届きます（ブロンズ・シルバー1つ、ゴールド2つ、プラチナ3つ）。台座・プラッター・トーンアームの3つで完成し、ホームで使えるようになります。
          </p>
        </div>

        {!build.starter && choices.length > 0 && (
          <div className="flex flex-col gap-2 rounded-xl border border-[#CE9C68]/60 p-3">
            <p className="text-sm text-[#F7EFE6] font-medium">まず、好きな1台を選べます</p>
            <p className="text-xs text-[#A8916F]">1台だけ、部品なしですぐに使えます（選び直しはできません）。</p>
            <StarterPicker build={build} onChoose={onChooseStarter} />
          </div>
        )}

        {completed && (
          <div className="flex flex-col gap-3 rounded-xl border border-[#CE9C68] p-3">
            <DeckAssembly theme={themeOf(completed)} parts={PARTS_PER_DECK} />
            <p className="text-sm text-[#F7EFE6] font-semibold text-center">
              レコード台「{themeOf(completed).name}」が完成しました
            </p>
            {completed === current ? (
              <p className="text-xs text-[#A8916F] text-center">ホームの台になっています</p>
            ) : (
              <button type="button" onClick={() => onUse(completed)}
                className="min-h-11 rounded-xl bg-[#993C1D] text-sm text-[#F7EFE6] font-semibold active:opacity-80">
                ホームで使う
              </button>
            )}
          </div>
        )}

        {target && !choosing && (
          <div className="flex flex-col gap-3">
            <DeckAssembly theme={target} parts={parts} />
            <div className="grid grid-cols-3 gap-2">
              {DECK_PARTS.map((name, i) => (
                <div key={name}
                  className={'rounded-lg px-2 py-1.5 text-center text-[11px] border ' + (i < parts ? 'border-[#CE9C68] text-[#F7EFE6] font-semibold' : 'border-dashed border-[#5a4636] text-[#A8916F]')}>
                  {i < parts ? '✓ ' : ''}{name}
                </div>
              ))}
            </div>
            <p className="text-xs text-[#A8916F]">
              <span className="text-[#F7EFE6] font-semibold">{target.name}</span>　あと
              部品<span className="text-[#F7EFE6] font-semibold">{PARTS_PER_DECK - parts}つ</span>で完成します
            </p>
            <button type="button" onClick={() => setChoosing(true)}
              className="min-h-11 rounded-xl border border-[#3e3020] text-sm text-[#CE9C68] active:opacity-80">
              組み立てる台を変える
            </button>
          </div>
        )}

        {(choosing || !target) && choices.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-[#F7EFE6] font-medium">組み立てる台を選ぶ</p>
            <p className="text-xs text-[#A8916F]">
              {spare > 0 ? `いま部品が${spare}つ届いています。` : ''}あとから変えても、届いた部品はそのまま使えます。
            </p>
            <div className="grid grid-cols-3 gap-3">
              {choices.map(t => (
                <Swatch key={t.id} theme={t} available selected={t.id === build.target}
                  onPick={() => { onPickTarget(t.id); setChoosing(false) }} />
              ))}
            </div>
          </div>
        )}

        {owned.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-[#F7EFE6] font-medium">手に入れた台</p>
            <p className="text-xs text-[#A8916F]">選ぶとホームの台になります（設定の「レコード台」からも選べます）。</p>
            <div className="grid grid-cols-3 gap-3">
              {owned.map(t => (
                <Swatch key={t.id} theme={t} available selected={t.id === current}
                  note={t.id === current ? '使用中' : 'ホームで使う'} onPick={() => onUse(t.id)} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
