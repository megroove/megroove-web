import HomeTurntable from './HomeTurntable'
import { CafeIcon, CupIcon, GearIcon, PlayIcon } from '../icons'

interface Props {
  greeting: string
  /** 記録が1件でもあるか。無いうちは「最初の一杯」に寄せ、針も上げたままにする */
  hasRecords: boolean
  onBrew: () => void
  onCafe: () => void
  /** 飲んだ感想だけを残す（条件を聞かない手軽な入口） */
  onTaste: () => void
  onSettings: () => void
}

// ホームの主役。盤（ターンテーブル）を大きく置き、「飲んだ感想を残す」を主CTAにする（淹れる・カフェは副）。
// 盤は**回さない**（回るのは抽出中だけ。演出を安売りしない）し、タップもさせない
// ＝操作は下のボタンに一本化して「押せそうで押せない」迷いを作らない。
export default function HomeHero({ greeting, hasRecords, onBrew, onCafe, onTaste, onSettings }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {/* 挨拶＋設定。アプリ名は盤のレーベルに印字してあるので、ここでは繰り返さない */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[#F7EFE6]">{greeting}</p>
        <button
          type="button"
          onClick={onSettings}
          aria-label="設定"
          className="w-11 h-11 -mr-2 flex items-center justify-center text-[#A8916F] active:opacity-60 rounded-full shrink-0"
        >
          <GearIcon size={22} />
        </button>
      </div>

      {/* 盤（デッキごと1枚の面として置く） */}
      <HomeTurntable
        armLifted={!hasRecords}
        caption={hasRecords ? '針を落として、今日の一杯を' : 'まずは一杯、記録してみましょう'}
      />

      {/* 主CTA＝飲んだ感想を残す（2026-12 ホームの整理）。気軽に飲む人がいちばん多く押す入口なので最上位に。
          淹れ方を詰める「淹れる」と「カフェ」は副ボタンとして並べる */}
      <button
        type="button"
        onClick={onTaste}
        className="w-full bg-[#993C1D] text-[#F7EFE6] rounded-2xl py-4 flex flex-col items-center justify-center gap-1 active:opacity-80"
      >
        <span className="flex items-center gap-2">
          <CupIcon size={18} />
          <span className="text-base font-semibold">
            {hasRecords ? '飲んだ感想を残す' : '最初の一杯の感想を残す'}
          </span>
        </span>
        <span className="text-[11px] text-[#F7EFE6]/75">星と味だけ、すぐに</span>
      </button>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onBrew}
          className="bg-[#4a3828] text-[#F7EFE6] rounded-2xl py-3 min-h-11 flex flex-col items-center justify-center gap-0.5 active:opacity-80"
        >
          <span className="flex items-center gap-1.5">
            <PlayIcon size={15} />
            <span className="text-sm font-semibold">淹れる</span>
          </span>
          <span className="text-[11px] text-[#F7EFE6]/75">淹れ方まで記録</span>
        </button>
        <button
          type="button"
          onClick={onCafe}
          className="bg-[#4a3828] text-[#F7EFE6] rounded-2xl py-3 min-h-11 flex flex-col items-center justify-center gap-0.5 active:opacity-80"
        >
          <span className="flex items-center gap-1.5">
            <CafeIcon size={16} />
            <span className="text-sm font-semibold">カフェ</span>
          </span>
          <span className="text-[11px] text-[#F7EFE6]/75">お店の一杯</span>
        </button>
      </div>
    </div>
  )
}
