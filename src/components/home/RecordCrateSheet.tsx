import RecordDisk from '../brew/RecordDisk'
import { useEffect, useRef, useState } from 'react'
import type { Crate, CrateRecord } from './crate'
import { prefersReducedMotion } from '../motion'
import { crateIsEmpty, isFreshRecord } from './crate'
import { jacketColor } from '../library/jacketColor'

// 「レコード箱」— 盤をタップすると開く。いつもの／ベストの一杯／レシピ／過去の名盤 からジャケットで選び、盤に乗せる。
// 選ぶだけでは何も保存しない（再生・すぐ記録は盤の下のボタンで）。
// 選ぶとスリーブから盤が右へ滑り出て（抜く・約0.3秒）、それから箱を閉じる。ホームの盤で「乗せる」が続く。

/** 抜く演出の長さ（index.css ではなくここで transition を持つ） */
const PULL_MS = 320

interface Props {
  crate: Crate
  selectedKey?: string
  onPick: (r: CrateRecord) => void
  onLibrary: () => void
  onStartBlank: () => void
  onClose: () => void
}

function Jacket({ r, selected, pulling, onPick }: {
  r: CrateRecord; selected: boolean; pulling: boolean; onPick: () => void
}) {
  const bean = r.preset.bean
  // 新しいレコードは、まだ何も印刷していない白いスリーブ
  const fresh = isFreshRecord(r)
  const color = fresh ? { bg: '#EDE3D6', text: '#2E2018' } : jacketColor(bean?.origin || bean?.name || r.title, bean?.roastLevel)
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      className="w-28 shrink-0 text-left active:opacity-80 relative"
      // 抜いている盤を隣のジャケットより手前に出す
      style={pulling ? { zIndex: 20 } : undefined}
    >
      <span className="relative block w-28 h-28">
      {/* スリーブの中の盤（ふだんは隠れている）。w-28 の枠の inset-1 ＝ 104px */}
      <span
        aria-hidden
        className="absolute inset-1 rounded-full"
        style={{
          transform: pulling ? 'translateX(48%) rotate(40deg)' : 'translateX(0)',
          transition: `transform ${PULL_MS}ms ease-out`,
        }}
      >
        {/* 2026-12-14 ホームの盤と同じ質感の盤（共通の RecordDisk） */}
        <RecordDisk size={104} />
      </span>
      <span
        className={`absolute inset-0 block rounded-lg overflow-hidden ${selected ? 'ring-2 ring-[#CE9C68] ring-offset-2 ring-offset-[#2E2018]' : ''}`}
        style={{
          background: color.bg,
          transform: pulling ? 'translateX(-6%)' : undefined,
          transition: `transform ${PULL_MS}ms ease-out`,
        }}
      >
        {r.photoUrl && (
          <img src={r.photoUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
        )}
        {fresh && (
          <span aria-hidden className="absolute top-2 left-2 text-[10px] font-semibold tracking-[0.2em] text-[#993C1D]">NEW</span>
        )}
        <span className={`absolute inset-x-0 bottom-0 p-2 ${fresh ? '' : 'bg-gradient-to-t from-black/70 to-transparent'}`}>
          <span className="block text-[13px] font-semibold leading-tight line-clamp-2" style={{ color: color.text }}>
            {r.title}
          </span>
        </span>
        {selected && (
          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#1a0a05]/85 text-[10px] text-[#F7EFE6] font-semibold">
            盤の上
          </span>
        )}
      </span>
      </span>
      <span className="block mt-1.5 text-[11px] text-[#A8916F] leading-snug line-clamp-2">{r.subtitle}</span>
    </button>
  )
}

function Row({ title, note, records, selectedKey, pullingKey, onPick, tail }: {
  title: string
  note?: string
  records: CrateRecord[]
  selectedKey?: string
  pullingKey?: string
  onPick: (r: CrateRecord) => void
  tail?: React.ReactNode
}) {
  if (records.length === 0) return null
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-xs font-semibold text-[#CE9C68]">{title}</h4>
        {note && <span className="text-[11px] text-[#A8916F]">{note}</span>}
      </div>
      <div className="-mx-5 px-5 flex gap-3 overflow-x-auto pb-1">
        {records.map(r => (
          <Jacket key={r.key} r={r} selected={r.key === selectedKey} pulling={r.key === pullingKey} onPick={() => onPick(r)} />
        ))}
        {tail}
      </div>
    </section>
  )
}

export default function RecordCrateSheet({ crate, selectedKey, onPick, onLibrary, onStartBlank, onClose }: Props) {
  const empty = crateIsEmpty(crate)
  const [pullingKey, setPullingKey] = useState<string | undefined>()
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // 抜く → 閉じる。連打しても1枚だけ
  const pick = (r: CrateRecord) => {
    if (pullingKey) return
    if (prefersReducedMotion()) { onPick(r); return }
    setPullingKey(r.key)
    timer.current = window.setTimeout(() => onPick(r), PULL_MS)
  }
  return (
    <div className="fixed inset-0 bg-black/70 flex items-end justify-center z-50" onClick={onClose}>
      <div
        className="bg-[#2E2018] rounded-t-2xl w-full max-w-lg px-5 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[88dvh] overflow-y-auto space-y-5"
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

        <div className="space-y-1">
          <h3 className="text-[#F7EFE6] font-semibold text-lg">レコード箱</h3>
          <p className="text-xs text-[#A8916F]">今日の一杯を選んで、盤に乗せましょう</p>
        </div>

        {empty ? (
          <div className="py-6 text-center space-y-4">
            <p className="text-sm text-[#A8916F] leading-relaxed">
              まだレコードがありません。
              <br />
              淹れ方まで記録すると、ここに並びます
            </p>
            <button
              type="button"
              onClick={onStartBlank}
              className="min-h-11 px-5 rounded-2xl bg-[#4a3828] text-sm font-semibold text-[#F7EFE6] active:opacity-80"
            >
              条件を入れて淹れる
            </button>
          </div>
        ) : (
          <>
            <Row title="新しいレコード" note="条件を入れて、はじめから" records={[crate.fresh]}
              selectedKey={selectedKey} pullingKey={pullingKey} onPick={pick} />
            <Row title="いつもの" records={crate.usual} selectedKey={selectedKey} pullingKey={pullingKey} onPick={pick} />
            <Row title="ベストの一杯" note="いちばん星の高い一杯" records={crate.best ? [crate.best] : []}
              selectedKey={selectedKey} pullingKey={pullingKey} onPick={pick} />
            <Row title="レシピ" records={crate.recipes} selectedKey={selectedKey} pullingKey={pullingKey} onPick={pick} />
            <Row
              title="過去の名盤"
              note="★4以上"
              records={crate.past}
              selectedKey={selectedKey}
              pullingKey={pullingKey}
              onPick={pick}
              tail={(
                <button
                  type="button"
                  onClick={onLibrary}
                  className="w-28 h-28 shrink-0 rounded-lg border border-dashed border-[#CE9C68]/60 text-xs text-[#CE9C68] active:opacity-80"
                >
                  ライブラリで
                  <br />
                  探す →
                </button>
              )}
            />
            {crate.past.length === 0 && (
              <button type="button" onClick={onLibrary} className="min-h-11 text-xs text-[#CE9C68] active:opacity-70">
                ライブラリで探す →
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
