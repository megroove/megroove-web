import HomeTurntable from './HomeTurntable'
import { deckTheme } from './deckTheme'
import { loadSettings } from '../../db'
import type { CrateRecord } from './crate'
import { CafeIcon, CupIcon, GearIcon, PlayIcon, StockIcon } from '../icons'

interface Props {
  greeting: string
  /** 記録が1件でもあるか。無いうちは「最初の一杯」に寄せ、針も上げたままにする */
  hasRecords: boolean
  /** 盤に乗っているレコード（既定は「前回と同じ」）。条件のある記録が無ければ undefined */
  record?: CrateRecord
  onOpenCrate: () => void
  /** 箱から選んだ直後（盤に「乗せる」演出を走らせる） */
  justSet?: boolean
  /** 「再生」の演出中（針を落とし、盤が回り始める） */
  playing?: boolean
  /** 記録を読み終えたか（読む前は盤の中身を出さない） */
  ready?: boolean
  /** 再生＝準備の画面（Side A）を条件入りで開く */
  onPlay: () => void
  /** この条件ですぐ記録（いつもの一杯のシート） */
  onQuick: () => void
  /** 箱が空のとき: 条件を入れて淹れる（素の /brew） */
  onStartBlank: () => void
  /** カフェの一杯を記録。カフェ記録（サブ機能）がオフなら渡さない＝ボタンを出さない */
  onCafe?: () => void
  /** 飲んだ感想だけを残す（条件を聞かない手軽な入口） */
  onTaste: () => void
  onSettings: () => void
  /** ストック（豆・器具・レシピ）。2026-12-14 に下タブから外し、ここ（歯車の左）から開く */
  onStock: () => void
}

// ホームの主役。盤（ターンテーブル）を大きく置き、盤の下の「再生」を主CTA（コーラル）にする（2026-12-14 コンセプトの絞り込み）。
// 「感想だけ残す」とカフェは一段下の副ボタン。
// 盤は**レコード箱の入口**（2026-12 段階3）: タップで箱を開き、選んだレコードを盤に乗せて「再生」か「すぐ記録」。
// 開いた時点で「前回と同じ」が乗っている（§2 前回値で埋まっている）。ふだんは針を上げて置いておき、
// 「再生」で針を落として回し始めてから準備の画面へ（段階4。約1.5秒・タップで飛ばせる）。
// 「淹れる」ボタンと「いつもの一杯」ピルは盤に吸収した（再生＝淹れる／すぐ記録＝いつもの一杯）。
export default function HomeHero({
  greeting, hasRecords, record, onOpenCrate, justSet = false, playing = false, ready = true, onPlay, onQuick, onStartBlank, onCafe, onTaste, onSettings, onStock,
}: Props) {
  // レコード台の見た目（設定で選ぶ。有料のもの・知らない値は既定で描く）
  const theme = deckTheme(loadSettings().deckTheme)
  return (
    <div className="flex flex-col gap-4">
      {/* 挨拶＋ストック＋設定。アプリ名は盤のレーベルに印字してあるので、ここでは繰り返さない */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-[#F7EFE6] min-w-0">{greeting}</p>
        {/* ストック: 豆を買った日にすぐ開けるよう、文字つきで置く（アイコンだけだと何か分からない） */}
        <button
          type="button"
          onClick={onStock}
          className="min-h-11 flex items-center shrink-0 active:opacity-60"
        >
          <span className="flex items-center gap-1 rounded-full bg-[#2E2018] text-[#CE9C68] text-xs font-medium px-2.5 py-1.5">
            <StockIcon size={15} />
            ストック
          </span>
        </button>
        <button
          type="button"
          onClick={onSettings}
          aria-label="設定"
          className="w-11 h-11 -mr-2 flex items-center justify-center text-[#A8916F] active:opacity-60 rounded-full shrink-0"
        >
          <GearIcon size={22} />
        </button>
      </div>

      {/* 盤（デッキごと1枚の面）。タップでレコード箱 */}
      <div className="space-y-2">
        <HomeTurntable
          theme={theme}
          armLifted={!hasRecords || !!record}
          discKey={record?.key}
          settle={justSet}
          playing={playing}
          ready={ready}
          label={record ? { title: record.title, photoUrl: record.photoUrl } : undefined}
          // 再生中も button のまま（div に替えると盤ごと描き直され「乗せる」がもう一度走る）。再生中のタップは全面の「飛ばす」が受ける
          onTap={onOpenCrate}
          tapLabel="レコード箱を開いて、今日の一杯を選ぶ"
          caption={record ? (
            <span className="flex items-baseline justify-between gap-2">
              {/* レーベルにレコード名が載るので、下は何の一杯か（豆と分量） */}
              <span className="truncate">{record.subtitle}</span>
              <span className="shrink-0" style={{ color: 'var(--plate-accent)' }}>タップで選ぶ</span>
            </span>
          ) : hasRecords ? '盤をタップしてレコード箱を開く' : 'まずは一杯、記録してみましょう'}
        />

        {record ? (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onPlay}
              className="bg-[#993C1D] text-[#F7EFE6] rounded-2xl py-3 min-h-11 flex flex-col items-center justify-center gap-0.5 active:opacity-80"
            >
              <span className="flex items-center gap-1.5">
                <PlayIcon size={15} />
                <span className="text-sm font-semibold">再生</span>
              </span>
              <span className="text-[11px] text-[#F7EFE6]/75">淹れ方まで記録</span>
            </button>
            <button
              type="button"
              onClick={onQuick}
              className="bg-[#4a3828] text-[#F7EFE6] rounded-2xl py-3 min-h-11 flex flex-col items-center justify-center gap-0.5 active:opacity-80"
            >
              <span className="text-sm font-semibold">すぐ記録</span>
              <span className="text-[11px] text-[#F7EFE6]/75">この条件のまま</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onStartBlank}
            className="w-full bg-[#993C1D] text-[#F7EFE6] rounded-2xl py-3 min-h-11 flex items-center justify-center gap-1.5 active:opacity-80"
          >
            <PlayIcon size={15} />
            <span className="text-sm font-semibold">淹れて記録する</span>
          </button>
        )}
      </div>

      {/* 副の入口（2026-12-14 コンセプトの絞り込み）: 感想だけ（条件を持たない記録）とカフェ（サブ機能・オンのときだけ）。
          主の入口は盤の「再生」「すぐ記録」。感想は逃げ道として残すので、押しやすい大きさは保つ */}
      <div className={`grid gap-3 ${onCafe ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button
          type="button"
          onClick={onTaste}
          className="bg-[#2E2018] text-[#CE9C68] rounded-2xl min-h-11 py-2.5 flex flex-col items-center justify-center gap-0.5 active:opacity-80"
        >
          <span className="flex items-center gap-1.5">
            <CupIcon size={16} />
            <span className="text-sm font-semibold">感想だけ残す</span>
          </span>
          <span className="text-[11px] text-[#A8916F]">星と味だけ</span>
        </button>
        {onCafe && (
          <button
            type="button"
            onClick={onCafe}
            className="bg-[#2E2018] text-[#CE9C68] rounded-2xl min-h-11 py-2.5 flex flex-col items-center justify-center gap-0.5 active:opacity-80"
          >
            <span className="flex items-center gap-1.5">
              <CafeIcon size={16} />
              <span className="text-sm font-semibold">カフェの一杯</span>
            </span>
            <span className="text-[11px] text-[#A8916F]">お店で飲んだ</span>
          </button>
        )}
      </div>
    </div>
  )
}
