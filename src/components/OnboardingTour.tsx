import { useState, type ReactNode } from 'react'
import RecordDisk from './brew/RecordDisk'
import VinylGloss from './brew/VinylGloss'
import { loadSettings, saveSettings } from '../db'
import { Swatch } from './home/DeckThemePicker'
import { DECK_THEMES, type DeckThemeId } from './home/deckTheme'
import { COLLECT_DECKS, chooseStarter, loadDeckBuild, saveDeckBuild } from './home/deckBuild'
import { CupIcon, CafeIcon, AnalysisIcon, DownloadIcon, GlobeIcon, CaffeineIcon } from './icons'

const ONBOARDING_KEY = 'megroove-onboarded'

export function hasCompletedOnboarding(): boolean {
  return localStorage.getItem(ONBOARDING_KEY) === '1'
}

function markOnboarded() {
  localStorage.setItem(ONBOARDING_KEY, '1')
}

const ALL_STEPS: { visual: ReactNode; title: string; body: string; cafeOnly?: boolean; starter?: boolean }[] = [
  {
    visual: <span className="relative block"><RecordDisk size={88} /><VinylGloss size={88} /></span>,
    title: 'Megroove へようこそ',
    body: 'こだわりの一杯を、ずっと記録しよう。\nコーヒーとレコードの世界観で、あなただけのログを残せます。',
  },
  {
    visual: <span className="text-[#CE9C68]"><CupIcon size={64} strokeWidth={1.4} /></span>,
    // 2026-12-14 コンセプトの絞り込み（段階6）: 主は淹れる記録と再現。感想だけは逃げ道として最後に添える
    title: '淹れた一杯を、もう一度',
    body: 'ホームの盤には、前回と同じ一杯が乗っています。「再生」で条件の入った淹れる画面へ、「すぐ記録」ならそのまま数タップで。盤をタップすれば、レシピや過去の名盤をレコード箱から選べます。淹れ方を残さない日は「感想だけ残す」で、星と味だけでも。',
  },
  {
    visual: <span className="text-[#CE9C68]"><CafeIcon size={64} strokeWidth={1.4} /></span>,
    title: 'カフェの一杯も記録できる',
    // カフェ記録はサブ機能（設定でオンにした人だけ）。ツアーは初めての人に出すので、ふだんは出さない
    cafeOnly: true,
    body: 'お気に入りのカフェで飲んだドリンクも同じように記録。フレーバーや評価を残せます。',
  },
  {
    visual: <span className="text-[#CE9C68]"><GlobeIcon size={64} strokeWidth={1.4} /></span>,
    title: '豆を巡って、ジャケットを集める',
    body: '飲んだ産地の国が、国の形を箔押ししたジャケットになって並んでいきます。シングルで味わった国ではレコード台の部品が届き、3つそろうと新しい台が組み上がります。下のタブの「パスポート」から。',
  },
  {
    visual: <span className="text-[#CE9C68]"><CaffeineIcon size={64} strokeWidth={1.4} /></span>,
    title: 'カフェインを見守る',
    // §12: 断定しない・目安であることを添える
    body: '淹れた一杯は自動で数え、体に残っている量の目安と、就寝時の予測を出します。お店のコーヒーや紅茶なども足せます。数値は一般的なモデルによる推定です。',
  },
  {
    visual: <span className="text-[#CE9C68]"><AnalysisIcon size={64} strokeWidth={1.4} /></span>,
    title: '記録が積み重なるほど深まる',
    body: '分析画面では、好きな産地や焙煎度、味の傾向が見えてきます。今日と今月の記録やランキングもここで確認できます。',
  },
  {
    visual: <span className="text-[#CE9C68]"><DownloadIcon size={64} strokeWidth={1.4} /></span>,
    title: '記録はこの端末の中だけに',
    body: 'Megroove はサーバーを持たず、記録はこの端末のブラウザ内にだけ保存されます。設定の「データ管理」から、いつでもJSONファイルにバックアップできます。',
  },
  {
    // 最後に最初のレコード台を選ぶ（2026-12-15 ユーザー決定）。中身は下で描く（選べる見本の列）
    visual: null,
    title: '最初のレコード台を選ぶ',
    body: 'ホームの盤を置く台を、好きなものから1つ選べます。ほかの台はパスポートで集められます。あとで設定から選んでも大丈夫です。',
    starter: true,
  },
]

export default function OnboardingTour({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0)
  // 最初の1台をもう持っている人（バックアップを読み込んだ等）には、選ぶページを出さない
  const [steps] = useState(() => ALL_STEPS.filter(s =>
    (!s.cafeOnly || loadSettings().cafeEnabled === true) && (!s.starter || !loadDeckBuild().starter)))
  const [starter, setStarter] = useState<DeckThemeId | null>(null)

  const finish = () => {
    if (starter) {
      saveDeckBuild(chooseStarter(loadDeckBuild(), starter))
      saveSettings({ ...loadSettings(), deckTheme: starter })
    }
    markOnboarded()
    onDone()
  }

  const next = () => {
    if (step < steps.length - 1) {
      setStep(s => s + 1)
    } else {
      finish()
    }
  }

  const current = steps[step]
  const isLast = step === steps.length - 1

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 px-5">
      <div className="bg-[#2E2018] rounded-2xl w-full max-w-sm flex flex-col overflow-hidden shadow-2xl">

        {/* スキップボタン */}
        <div className="flex justify-end px-4 pt-4">
          <button
            type="button"
            onClick={finish}
            className="text-xs text-[#6b5a4a] px-3 py-1 rounded-full active:opacity-60"
          >
            スキップ
          </button>
        </div>

        {/* コンテンツ */}
        <div className="flex flex-col items-center px-6 pt-4 pb-6 gap-6 text-center min-h-[280px] justify-center">
          {current.starter ? (
            // 見本を横に並べて選ぶ（カードの高さを変えないよう、14台は横にスクロール）
            <div className="w-[calc(100%+3rem)] -mx-6 overflow-x-auto">
              <div className="flex gap-3 px-6 pb-1">
                {COLLECT_DECKS.map(t => (
                  <div key={t.id} className="w-24 shrink-0">
                    <Swatch theme={t} available selected={t.id === starter}
                      onPick={() => setStarter(s => (s === t.id ? null : t.id))} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-24">
              {current.visual}
            </div>
          )}
          <div className="flex flex-col gap-3">
            <h2 className="text-[#F7EFE6] text-lg font-semibold leading-snug">
              {current.title}
            </h2>
            <p className="text-[#CE9C68] text-sm leading-relaxed whitespace-pre-line">
              {current.body}
            </p>
          </div>
        </div>

        {/* フッター */}
        <div className="flex flex-col items-center gap-4 px-6 pb-7">
          {/* ドット */}
          <div className="flex gap-1.5">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`rounded-full transition-all duration-200 ${
                  i === step
                    ? 'w-5 h-1.5 bg-[#993C1D]'
                    : 'w-1.5 h-1.5 bg-[#3e3020]'
                }`}
              />
            ))}
          </div>

          {/* 次へ / 始めるボタン */}
          <button
            type="button"
            onClick={next}
            className="w-full py-3.5 rounded-xl bg-[#993C1D] text-[#F7EFE6] font-semibold text-sm active:opacity-80"
          >
            {!isLast ? '次へ'
              : current.starter && starter ? `「${DECK_THEMES.find(t => t.id === starter)?.name}」で始める`
              : current.starter ? 'あとで選ぶ' : 'さっそく始める'}
          </button>
        </div>
      </div>
    </div>
  )
}
