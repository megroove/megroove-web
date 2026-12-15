import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import DataTab from '../components/stock/DataTab'
import type { VinylColorId, ViewMode } from '../db'
import { loadSettings, saveSettings } from '../db'
import VinylPicker from '../components/brew/VinylPicker'
import DeckThemePicker from '../components/home/DeckThemePicker'
import { deckTheme, type DeckThemeId } from '../components/home/deckTheme'
import { chooseStarter, loadDeckBuild, ownedDecks, saveDeckBuild, type DeckBuild } from '../components/home/deckBuild'
import { MoonIcon, CafeIcon } from '../components/icons'
import { useCafeEnabled } from '../components/useCafeEnabled'
import { MONETIZATION } from '../components/monetization'

export default function SettingsPage() {
  const navigate = useNavigate()
  const [sleepOn, setSleepOn] = useState(() => loadSettings().sleepTrackingEnabled)
  const [vinylColor, setVinylColor] = useState<VinylColorId>(() => loadSettings().vinylColor)
  const [viewMode, setViewMode] = useState<ViewMode>(() => loadSettings().viewMode)
  // カフェ記録（サブ機能）。未設定なら記録の有無で決まった値を出し、押したら自分の選択として保存する
  const resolvedCafe = useCafeEnabled()
  const [cafeChoice, setCafeChoice] = useState<boolean | null>(null)
  const cafeOn = cafeChoice ?? resolvedCafe

  const pickViewMode = (m: ViewMode) => {
    saveSettings({ ...loadSettings(), viewMode: m })
    setViewMode(m)
  }

  // レコード台（ホームの盤の台）。読むときは deckTheme() を通す＝手に入れていない・知らない値は既定
  const [deckBuild, setDeckBuild] = useState<DeckBuild>(loadDeckBuild)
  const [deck, setDeck] = useState<DeckThemeId>(() => deckTheme(loadSettings().deckTheme, ownedDecks(loadDeckBuild())).id)
  // 最初の1台を決めたら、そのままホームの台にする（選んだ楽しさをすぐ見せる）
  const pickStarter = (id: DeckThemeId) => {
    const next = chooseStarter(deckBuild, id)
    saveDeckBuild(next)
    setDeckBuild(next)
    pickDeck(id)
  }
  const pickDeck = (id: DeckThemeId) => {
    saveSettings({ ...loadSettings(), deckTheme: id })
    setDeck(id)
  }

  const pickVinyl = (id: VinylColorId) => {
    saveSettings({ ...loadSettings(), vinylColor: id })
    setVinylColor(id)
  }

  const toggleSleep = () => {
    const next = { ...loadSettings(), sleepTrackingEnabled: !sleepOn }
    saveSettings(next)
    setSleepOn(next.sleepTrackingEnabled)
  }

  const toggleCafe = () => {
    if (cafeOn === null) return
    saveSettings({ ...loadSettings(), cafeEnabled: !cafeOn })
    setCafeChoice(!cafeOn)
  }

  return (
    <div className="flex flex-col flex-1 px-4 py-5 gap-6 overflow-y-auto">
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => navigate(-1)} className="text-[#CE9C68] text-sm self-start">
          ← 戻る
        </button>
        <h2 className="text-xl font-semibold text-[#F7EFE6]">設定</h2>
      </div>

      {/* メニュー */}
      <section className="flex flex-col gap-2">
        {/* ストックの本来の場所はライブラリの「ストック」（2026-12-14）。設定からも探せるよう1行残す */}
        <button
          type="button"
          onClick={() => navigate('/stock')}
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between active:opacity-80"
        >
          <div className="text-left">
            <p className="text-sm text-[#F7EFE6]">ストック</p>
            <p className="text-xs text-[#A8916F] mt-0.5">豆・器具・レシピの管理</p>
          </div>
          <span className="text-[#A8916F] text-sm ml-3">→</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/settings/brew-layout')}
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between active:opacity-80"
        >
          <div className="text-left">
            <p className="text-sm text-[#F7EFE6]">記録画面のカスタマイズ</p>
            <p className="text-xs text-[#6b5a4a] mt-0.5">表示項目の並び順・メイン／詳細の振り分け</p>
          </div>
          <span className="text-[#6b5a4a] text-sm ml-3">→</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/settings/data-provision')}
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between active:opacity-80"
        >
          <div className="text-left">
            <p className="text-sm text-[#F7EFE6]">データ提供の準備 <span className="text-[10px] text-[#993C1D] font-semibold ml-1">PREVIEW</span></p>
            <p className="text-xs text-[#6b5a4a] mt-0.5">提供パッケージの内容確認・ダウンロード（送信はしません）</p>
          </div>
          <span className="text-[#6b5a4a] text-sm ml-3">→</span>
        </button>
      </section>

      {/* 機能 */}
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">機能</h3>
        {/* 表示の詳しさ（分析画面の末尾からも切り替えられる） */}
        <div className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex flex-col gap-3">
          <div>
            <p className="text-sm text-[#F7EFE6]">表示</p>
            <p className="text-xs text-[#A8916F] mt-0.5 leading-relaxed">
              シンプルは要点だけ。こだわりは分析などを全部表示します。記録や集計は変わりません。
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1 bg-[#1a0a05] rounded-xl p-1" role="radiogroup" aria-label="表示">
            {([['simple', 'シンプル'], ['detailed', 'こだわり']] as const).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={viewMode === m}
                onClick={() => pickViewMode(m)}
                className={`min-h-11 rounded-lg text-sm transition-colors ${
                  viewMode === m ? 'bg-[#993C1D] text-[#F7EFE6] font-semibold' : 'text-[#CE9C68]'
                }`}
              >
                {viewMode === m ? `● ${label}` : label}
              </button>
            ))}
          </div>
        </div>
        {/* 盤の色（抽出中の画面と保存演出に反映される） */}
        <div className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex flex-col gap-3">
          <div>
            <p className="text-sm text-[#F7EFE6]">レコードの色</p>
            <p className="text-xs text-[#6b5a4a] mt-0.5 leading-relaxed">
              抽出中の画面と、保存したときの演出で回る盤の色です。抽出中の画面からも変えられます。
            </p>
          </div>
          <VinylPicker value={vinylColor} onChange={pickVinyl} />
        </div>

        {/* レコード台（ホームの盤を置いている台の素材） */}
        <div className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex flex-col gap-3">
          <div>
            <p className="text-sm text-[#F7EFE6]">レコード台</p>
            <p className="text-xs text-[#A8916F] mt-0.5 leading-relaxed">
              ホームの盤を置いている台の素材です。
            </p>
          </div>
          <DeckThemePicker value={deck} onChange={pickDeck} build={deckBuild} onChooseStarter={pickStarter} />
        </div>

        <div className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between">
          <div className="text-left pr-3">
            <p className="text-sm text-[#F7EFE6] flex items-center gap-1.5"><MoonIcon size={15} /> 睡眠の記録（任意）</p>
            <p className="text-xs text-[#6b5a4a] mt-0.5 leading-relaxed">
              朝にワンタップで眠りを記録し、カフェインとの傾向を数値で確認できます。オフにしても記録は残ります。
            </p>
          </div>
          <button type="button" onClick={toggleSleep}
            className={`shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
              sleepOn ? 'bg-[#993C1D] text-[#F7EFE6]' : 'bg-[#3e3020] text-[#CE9C68]'
            }`}
          >
            {sleepOn ? 'オン' : 'オフ'}
          </button>
        </div>

        <div className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between">
          <div className="text-left pr-3">
            <p className="text-sm text-[#F7EFE6] flex items-center gap-1.5"><CafeIcon size={15} /> カフェの記録（任意）</p>
            <p className="text-xs text-[#6b5a4a] mt-0.5 leading-relaxed">
              お店で飲んだ一杯も記録できるようにします。オフにしても記録は残り、産地のスタンプやカフェインにも数えたままです。
            </p>
          </div>
          <button type="button" onClick={toggleCafe} disabled={cafeOn === null} aria-pressed={cafeOn === true}
            className={`shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
              cafeOn ? 'bg-[#993C1D] text-[#F7EFE6]' : 'bg-[#3e3020] text-[#CE9C68]'
            }`}
          >
            {cafeOn ? 'オン' : 'オフ'}
          </button>
        </div>
      </section>

      {/* データ管理 */}
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">
          データ管理
        </h3>
        <DataTab />
      </section>

      {/* このアプリについて */}
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-[#CE9C68] uppercase tracking-wider">
          このアプリについて
        </h3>
        <a
          href="https://megroove.github.io/megroove-legal/manual/"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between active:opacity-80"
        >
          <div className="text-left">
            <p className="text-sm text-[#F7EFE6]">取扱説明書</p>
            <p className="text-xs text-[#6b5a4a] mt-0.5">使い方ガイド（別ページで開きます）</p>
          </div>
          <span className="text-[#6b5a4a] text-sm ml-3">↗</span>
        </a>
        <button
          type="button"
          onClick={() => navigate('/settings/privacy')}
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between active:opacity-80"
        >
          <p className="text-sm text-[#F7EFE6]">プライバシーポリシー</p>
          <span className="text-[#6b5a4a] text-sm ml-3">→</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/settings/terms')}
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between active:opacity-80"
        >
          <p className="text-sm text-[#F7EFE6]">利用規約</p>
          <span className="text-[#6b5a4a] text-sm ml-3">→</span>
        </button>
        {/* 応援の入口。URL が設定されているときだけ出す。お願いやポップアップは出さない */}
        {MONETIZATION.support.url && (
          <a
            href={MONETIZATION.support.url}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between active:opacity-80"
          >
            <div className="text-left">
              <p className="text-sm text-[#F7EFE6]">Megroove を応援する</p>
              <p className="text-xs text-[#A8916F] mt-0.5">
                {MONETIZATION.support.service ? `${MONETIZATION.support.service} で` : ''}応援できます（任意・機能は同じです）
              </p>
            </div>
            <span className="text-[#A8916F] text-sm ml-3">↗</span>
          </a>
        )}
        <a
          href="mailto:megroove.app@gmail.com"
          className="w-full bg-[#2E2018] rounded-xl px-4 py-4 flex items-center justify-between active:opacity-80"
        >
          <div className="text-left">
            <p className="text-sm text-[#F7EFE6]">お問い合わせ</p>
            <p className="text-xs text-[#6b5a4a] mt-0.5">megroove.app@gmail.com</p>
          </div>
          <span className="text-[#6b5a4a] text-sm ml-3">→</span>
        </a>
      </section>
    </div>
  )
}
