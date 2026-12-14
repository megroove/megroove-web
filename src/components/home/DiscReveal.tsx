import { useEffect, useRef } from 'react'
import { REVEAL_MS } from '../motion'

// 「再生」の締め: 回っている盤の中心から、盤の黒（溝つき）が画面いっぱいに広がる＝盤の中へ入っていく。
// 広がり切ったところで準備の画面へ移り、そちらは App の `disc-enter` で中から浮かび上がる。
// 溝は広がりながら薄れていき、最後は背景色（#1a0a05）だけになる＝画面が替わっても継ぎ目が見えない。

export default function DiscReveal({ x, y }: { x: number; y: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const grooves = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    // 盤の中心から一番遠い画面の角までを半径にする
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 8
    const easing = 'cubic-bezier(0.65, 0, 0.35, 1)'
    el.animate(
      [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }],
      { duration: REVEAL_MS, easing, fill: 'forwards' },
    )
    grooves.current?.animate(
      [{ opacity: 1 }, { opacity: 0.9, offset: 0.5 }, { opacity: 0 }],
      { duration: REVEAL_MS, easing: 'ease-in', fill: 'forwards' },
    )
  }, [x, y])

  return (
    <div
      ref={ref}
      aria-hidden
      className="fixed inset-0 z-50 pointer-events-none"
      style={{ background: '#1a0a05', clipPath: `circle(0px at ${x}px ${y}px)` }}
    >
      <div
        ref={grooves}
        className="absolute inset-0"
        style={{
          // 2026-12-14 ホームの盤と同じ細かな溝に（1.4px ごとの溝＋ときどき曲の切れ目の明るい帯）
          background: [
            `repeating-radial-gradient(circle at ${x}px ${y}px, transparent 0 46px, rgba(59,51,46,0.9) 46px 47.6px, transparent 47.6px 62px)`,
            `repeating-radial-gradient(circle at ${x}px ${y}px, #0c0907 0 0.8px, #231c18 0.8px 1.4px)`,
          ].join(', '),
        }}
      />
    </div>
  )
}
