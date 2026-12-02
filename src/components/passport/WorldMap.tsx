import { useEffect, useMemo, useRef, useState } from 'react'
import { COFFEE_COUNTRIES } from '../../db'
import type { PassportStamp } from './passportStats'
import type { MapRecord } from './mapRecords'
import { pickJacket } from './mapRecords'
import { COUNTRY_SHAPES } from './worldMapData'
import {
  BELT, FRAME, LAND_FADE, MAP_VIEWS, aspectOf, clusterPins, fitBox, lerpBox, projector, toMap, type Box,
} from './mapGeometry'
import { RARITY_STYLE } from './rarity'
import { prefersReducedMotion } from '../motion'

// 産地パスポートの「世界地図」。飲んだ国を国の形ごと塗り、ピンの上にその国のベストの一杯をジャケットにして立てる。
//
// - 地図は SVG（viewBox＝度）。ピンとジャケットは HTML で上に重ね、同じ変換（projector）で位置を合わせる
//   ＝寄ってもジャケットの大きさは変わらず、写真も <img> のまま扱える
// - 地域ボタンで滑らかに寄る（viewBox を補間）。近すぎるピンは1つにまとめ、タップでそこへ寄る
// - 塗り分けはパスポートの3状態と同じ: シングル＝濃い／ブレンドだけ＝薄い＋点線／まだの生産国＝ごく薄く
// - 開いたときだけジャケットが順に立ち上がる（タップで飛ばせる・動きを減らす設定では CSS 側で止まる）

const ZOOM_MS = 450

/** 国名 → 生産国の情報（ハワイはアメリカの形の一部なので、形は塗らずピンだけ） */
const COUNTRY_BY_CODE = new Map(COFFEE_COUNTRIES.filter(c => c.code).map(c => [c.code!, c]))
const COUNTRY_BY_NAME = new Map(COFFEE_COUNTRIES.map(c => [c.name, c]))

interface Props {
  stamps: PassportStamp[]
  records: Map<string, MapRecord[]>
  /** ピン（まとまり）をタップ: その国々のシートを開く */
  onOpenCountries: (countries: string[]) => void
}

export default function WorldMap({ stamps, records, onOpenCountries }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [viewKey, setViewKey] = useState('all')
  const [box, setBox] = useState<Box>(MAP_VIEWS[0].box)
  const [intro, setIntro] = useState(true)
  const anim = useRef<number | undefined>(undefined)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    setSize({ w: el.clientWidth, h: el.clientHeight })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // 立ち上がりの演出は開いたときの一度だけ（寄るたびにまとまりが組み替わって、また立ち上がらないように）
  useEffect(() => {
    const t = window.setTimeout(() => setIntro(false), 1600)
    return () => { window.clearTimeout(t); if (anim.current) cancelAnimationFrame(anim.current) }
  }, [])

  const zoomTo = (to: Box, key: string) => {
    setViewKey(key)
    if (anim.current) cancelAnimationFrame(anim.current)
    if (prefersReducedMotion()) { setBox(to); return }
    const from = box
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ZOOM_MS)
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      setBox(lerpBox(from, to, e))
      if (t < 1) anim.current = requestAnimationFrame(step)
    }
    anim.current = requestAnimationFrame(step)
  }

  const stampOf = useMemo(() => new Map(stamps.map(s => [s.country, s])), [stamps])

  // 国の形（寄っている間も作り直さない＝毎フレームの再描画を軽く）
  const shapes = useMemo(() => COUNTRY_SHAPES.map((c, i) => {
    const coffee = c.id ? COUNTRY_BY_CODE.get(c.id) : undefined
    const stamp = coffee ? stampOf.get(coffee.name) : undefined
    // ブレンドだけの国は透かさず淡いコーラルで塗る（海が淡いブルーなので、透かすと白っぽく抜けて見える）
    const fill = stamp ? (stamp.single ? '#993C1D' : '#C8866B') : coffee ? '#3d2b1f' : '#261a13'
    return (
      <path
        key={i}
        d={c.d}
        fill={fill}
        stroke={stamp && !stamp.single ? '#5a2a14' : '#140b06'}
        strokeWidth={stamp && !stamp.single ? 1 : 0.6}
        strokeDasharray={stamp && !stamp.single ? '3 2' : undefined}
        vectorEffect="non-scaling-stroke"
      />
    )
  }), [stampOf])

  // ピン: 杯数の多い順（まとまりの代表になる）
  const { toScreen } = projector(box, size.w || 1, size.h || 1)
  const jacketPx = box.w > 150 ? 28 : 36
  const pins = [...stamps]
    .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country))
    .map(s => {
      const meta = COUNTRY_BY_NAME.get(s.country)!
      const p = toMap(...meta.pin)
      const sp = toScreen(p.x, p.y)
      return { key: s.country, x: sp.x, y: sp.y, map: p }
    })
  // 枠の外にあるピンは描かない（端に寄せると、何も無い所にジャケットが積み上がって見える）
  const visible = pins.filter(p => p.x >= 0 && p.x <= size.w && p.y >= 0 && p.y <= size.h)
  const stemPx = jacketPx > 30 ? 14 : 10
  const clusters = size.w > 0 ? clusterPins(visible, jacketPx + 4, jacketPx + stemPx) : []
  const mapPos = new Map(pins.map(p => [p.key, p.map]))

  const tapCluster = (keys: string[]) => {
    setIntro(false)
    if (keys.length > 1) {
      const target = fitBox(keys.map(k => mapPos.get(k)!))
      // ジャケット（約50px）が上で切れないよう、その分だけ北へずらす
      target.y -= (50 / (size.w / target.w)) * 0.6
      // 寄れば離れて見える国があるときだけ寄る。寄っても重なったまま（ルワンダとブルンジ等）なら、まとめてシートで
      const s2 = size.w / target.w
      const pts = keys.map(k => mapPos.get(k)!)
      const separable = pts.some((a, i) => pts.slice(i + 1).some(b =>
        Math.abs(a.x - b.x) * s2 >= jacketPx + 4 || Math.abs(a.y - b.y) * s2 >= jacketPx + stemPx))
      if (separable && target.w < box.w * 0.8) { zoomTo(target, 'custom'); return }
    }
    onOpenCountries(keys)
  }

  const beltTop = -BELT.north, beltH = BELT.north - BELT.south

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={wrapRef}
        // 画面の端から端まで使う（左右の余白ぶん地図を大きく）
        className="relative isolate -mx-4 w-[calc(100%+2rem)] overflow-hidden border-y border-[#3a2a1e]/60"
        style={{
          // 全体は横長の帯、地域は 16:10。高さは滑らかに変わる（寄るアニメーションと同じ長さ）
          height: size.w ? size.w / aspectOf(viewKey) : undefined,
          aspectRatio: size.w ? undefined : `${aspectOf(viewKey)}`,
          transition: `height ${ZOOM_MS}ms ease-in-out`,
          // 海は淡いブルー（2026-12 ユーザー要望で一段濃く）。陸地の焦げ茶とコーラルが浮き立つ、少しくすんだ水色
          background: 'radial-gradient(120% 90% at 40% 35%, #a6c2ce 0%, #87a8b7 100%)' }}
        onPointerDown={() => setIntro(false)}
      >
        <svg
          viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 w-full h-full"
          aria-hidden
        >
          <defs>
            <clipPath id="passport-map-frame">
              <rect x={FRAME.x} y={FRAME.y} width={FRAME.w} height={FRAME.h} />
            </clipPath>
            {/* 帯の外（北緯・南緯 LAND_FADE 度より極側）の陸地は薄れて背景に溶ける */}
            <linearGradient id="passport-map-fade-g" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={FRAME.y} y2={FRAME.y + FRAME.h}>
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset={(FRAME.h / 2 - LAND_FADE) / FRAME.h} stopColor="#fff" stopOpacity="1" />
              <stop offset={(FRAME.h / 2 + LAND_FADE) / FRAME.h} stopColor="#fff" stopOpacity="1" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <mask id="passport-map-fade" maskUnits="userSpaceOnUse" x={FRAME.x} y={FRAME.y} width={FRAME.w} height={FRAME.h}>
              <rect x={FRAME.x} y={FRAME.y} width={FRAME.w} height={FRAME.h} fill="url(#passport-map-fade-g)" />
            </mask>
          </defs>
          {/* コーヒーベルト（北回帰線〜南回帰線）。豆はこの帯から来ている */}
          <rect x={FRAME.x} y={beltTop} width={FRAME.w} height={beltH} fill="#F7EFE6" fillOpacity="0.28" />
          {[beltTop, beltTop + beltH].map(y => (
            <line key={y} x1={FRAME.x} x2={FRAME.x + FRAME.w} y1={y} y2={y}
              stroke="#4f6670" strokeOpacity="0.55" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          ))}
          <g clipPath="url(#passport-map-frame)" mask="url(#passport-map-fade)">{shapes}</g>
        </svg>

        {/* 帯の名前（全体のときだけ。寄ると邪魔になる） */}
        {viewKey === 'all' && size.w > 0 && (
          <span
            className="absolute text-[9px] font-semibold tracking-[0.2em] text-[#3d4f57] pointer-events-none"
            style={{ left: 8, top: toScreen(0, beltTop + beltH).y + 3 }}
          >
            COFFEE BELT
          </span>
        )}

        {/* ピンとジャケット */}
        {clusters.map((c, i) => {
          const lead = stampOf.get(c.keys[0])!
          const jacket = pickJacket(c.keys.flatMap(k => records.get(k) ?? []))
          const rank = RARITY_STYLE[lead.rarity]
          const blendOnly = c.keys.every(k => !stampOf.get(k)!.single)
          const count = c.keys.reduce((n, k) => n + (stampOf.get(k)?.count ?? 0), 0)
          const label = c.keys.length > 1
            ? `${c.keys.join('・')}（${c.keys.length}か国・${count}杯）`
            : `${lead.country} ${count}杯${blendOnly ? '（ブレンドで出会った）' : ''}`
          // ジャケットは枠の内側に収める（端の国＝ハワイ等）。ピンだけは本来の位置に残す。
          // 上端に当たるときは支柱を縮める（上の余白を詰めたぶん、北の国で起きうる）
          const left = Math.min(Math.max(c.x - jacketPx / 2, 4), size.w - jacketPx - 4)
          const pinX = c.x - left
          const top = Math.max(3, c.y - jacketPx - stemPx)
          const stem = Math.max(4, c.y - top - jacketPx)
          return (
            <button
              key={c.keys[0]}
              type="button"
              aria-label={label}
              onClick={() => tapCluster(c.keys)}
              className={`absolute ${intro ? 'jacket-rise' : ''}`}
              style={{
                left,
                top,
                width: jacketPx,
                height: jacketPx + stem + 4,
                animationDelay: intro ? `${Math.min(i * 70, 900)}ms` : undefined,
                zIndex: 10 + Math.round(c.y),
              }}
            >
              {/* スリーブからのぞく盤（ライブラリの棚と同じ） */}
              <span
                aria-hidden
                className="absolute rounded-full"
                style={{
                  width: jacketPx * 0.86, height: jacketPx * 0.86, top: jacketPx * 0.07, left: jacketPx * 0.38,
                  background: 'radial-gradient(circle, #993C1D 0 26%, #0c0907 28% 100%)',
                  opacity: blendOnly ? 0.6 : 1,
                }}
              />
              {/* ジャケット */}
              <span
                className="absolute left-0 top-0 rounded-[4px] overflow-hidden shadow-[0_3px_8px_rgba(0,0,0,0.55)]"
                style={{
                  width: jacketPx, height: jacketPx,
                  background: jacket?.bg ?? '#3d2b1f',
                  border: blendOnly ? '1px dashed #CE9C68' : `1px solid ${rank.color}`,
                  opacity: blendOnly ? 0.75 : 1,
                }}
              >
                {jacket?.photoUrl && <img src={jacket.photoUrl} alt="" className="w-full h-full object-cover" />}
              </span>
              {/* 杯数（まとまりは国の数） */}
              {(count > 1 || c.keys.length > 1) && (
                <span
                  className="absolute -right-2 -top-2 min-w-[18px] h-[16px] px-1 rounded-full bg-[#1a0a05] border border-[#CE9C68]/60 text-[9px] leading-[14px] text-[#F7EFE6] tabular-nums"
                >
                  {c.keys.length > 1 ? `${c.keys.length}国` : `×${count}`}
                </span>
              )}
              {/* 支柱とピンの頭（頭の色＝稀少度） */}
              <span aria-hidden className="absolute -translate-x-1/2 w-[1.5px] bg-[#CE9C68]/80"
                style={{ left: Math.min(Math.max(pinX, 3), jacketPx - 3), top: jacketPx, height: stem }} />
              <span aria-hidden className="absolute -translate-x-1/2 w-[7px] h-[7px] rounded-full border border-[#1a0a05]"
                style={{ left: pinX, top: jacketPx + stem - 3, background: rank.color }} />
            </button>
          )
        })}

        {stamps.length === 0 && (
          <p className="absolute inset-x-0 top-3 text-center text-xs font-semibold text-[#2E2018] px-4">
            産地を記録すると、その国にジャケットが立ちます
          </p>
        )}
      </div>

      {/* 地域ボタン */}
      <div className="-mx-4 px-4 flex gap-2 overflow-x-auto pb-1">
        {MAP_VIEWS.map(v => (
          <button
            key={v.key}
            type="button"
            aria-pressed={viewKey === v.key}
            onClick={() => { setIntro(false); zoomTo(v.box, v.key) }}
            className={`shrink-0 min-h-11 px-3.5 rounded-full text-xs border active:opacity-70 ${
              viewKey === v.key
                ? 'bg-[#993C1D] border-[#993C1D] text-[#F7EFE6] font-semibold'
                : 'border-[#3e3020] text-[#CE9C68]'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* 凡例（色だけで語らない: 形と言葉を添える §9） */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[#A8916F]">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#993C1D]" />シングルで味わった</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#C8866B] border border-dashed border-[#5a2a14]" />ブレンドで出会った</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#3d2b1f]" />まだの生産国</span>
        <span className="w-full">ピンの頭の色は稀少度。ジャケットはその国でいちばん星の高い一杯です</span>
      </div>
    </div>
  )
}
