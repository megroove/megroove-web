import { useId, useMemo } from 'react'
import type { PlinthSpec } from './deckTheme'

// レコード台の面（素材）を描く。親の枠いっぱいに敷く（親は relative＋overflow-hidden）。
// 模様は SVG のノイズ（feTurbulence）で描く＝画像なし・外部送信なし。
// 盤とは別の層にして、盤が回っても台は描き直さない（回るのは HomeTurntable の盤の group だけ）。
// 値の意味は deckTheme.ts の PlinthSpec。2026-12-14 の試作（15種類）をそのまま移した

const FILL = { width: '100%', height: '100%' } as const

/** 左上からの光と四隅の陰（どの素材にも最後に重ねる） */
function Light({ id, hi, lo, cy = '15%' }: { id: string; hi: number; lo: number; cy?: string }) {
  return (
    <>
      <defs>
        <radialGradient id={id} cx="25%" cy={cy} r="95%">
          <stop offset="0%" stopColor="#fff" stopOpacity={hi} />
          <stop offset="58%" stopColor="#fff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity={lo} />
        </radialGradient>
      </defs>
      <rect {...FILL} fill={`url(#${id})`} />
    </>
  )
}

/** 0〜1 の決まった乱数列（同じ seed なら毎回同じ木目になる） */
function seededRandom(seed: number) {
  let s = seed * 9301 + 49297
  return () => (s = (s * 9301 + 49297) % 233280) / 233280
}

function Wood({ spec, p }: { spec: Extract<PlinthSpec, { kind: 'wood' }>; p: string }) {
  // 幅と濃さがばらばらな横縞（筋）。ノイズで波打たせると年輪の揺らぎになる
  const stripes = useMemo(() => {
    const rand = seededRandom(spec.seed)
    const out: { y: number; h: number; dark: boolean; o: number }[] = []
    for (let y = -40; y < 420;) {
      const h = (0.6 + rand() * 3.2) / spec.density
      out.push({ y, h, dark: rand() < 0.55, o: 0.25 + rand() * 0.55 })
      y += h + (0.8 + rand() * 4.5) / spec.density
    }
    return out
  }, [spec.seed, spec.density])
  return (
    <>
      <defs>
        <filter id={`${p}w`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.018" numOctaves={3} seed={spec.seed} result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale={spec.wave} xChannelSelector="R" yChannelSelector="G" />
          <feGaussianBlur stdDeviation="0.35" />
        </filter>
        {/* 道管（木の繊維の細い線） */}
        <filter id={`${p}p`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.006 1.2" numOctaves={2} seed={spec.seed + 2} />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.9 0 0 0 -0.45" />
        </filter>
        {/* 色むら */}
        <filter id={`${p}c`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.004 0.02" numOctaves={2} seed={spec.seed + 5} />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.2 0 0 0 -0.5" />
        </filter>
      </defs>
      <rect {...FILL} fill={spec.base} />
      <g filter={`url(#${p}w)`}>
        {stripes.map((s, i) => (
          <rect key={i} x="-40" y={s.y} width="480" height={s.h} fill={s.dark ? spec.dark : spec.light} opacity={s.o} />
        ))}
      </g>
      <rect {...FILL} filter={`url(#${p}c)`} opacity="0.5" />
      <rect {...FILL} filter={`url(#${p}p)`} opacity="0.6" />
      <Light id={`${p}s`} hi={0.14} lo={0.32} />
    </>
  )
}

function Brushed({ spec, p }: { spec: Extract<PlinthSpec, { kind: 'brushed' }>; p: string }) {
  const a = spec.line * 2
  const b = spec.line * 0.9
  return (
    <>
      <defs>
        <filter id={`${p}h`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0015 1.1" numOctaves={2} seed={5} />
          <feColorMatrix values={`0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  ${a} 0 0 0 -${b}`} />
        </filter>
        <filter id={`${p}k`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0015 1.3" numOctaves={2} seed={9} />
          <feColorMatrix values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${a} 0 0 0 -${b}`} />
        </filter>
        <linearGradient id={`${p}b`} x1="0" y1="0" x2="1" y2="1">
          {spec.bands.map(([o, c, op]) => <stop key={o} offset={`${o}%`} stopColor={c} stopOpacity={op} />)}
        </linearGradient>
        <radialGradient id={`${p}v`} cx="50%" cy="45%" r="80%">
          <stop offset="60%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      <rect {...FILL} fill={spec.base} />
      <rect {...FILL} fill={`url(#${p}b)`} />
      <rect {...FILL} filter={`url(#${p}h)`} opacity="0.55" />
      <rect {...FILL} filter={`url(#${p}k)`} opacity="0.55" />
      <rect {...FILL} fill={`url(#${p}v)`} />
    </>
  )
}

function Material({ spec, p }: { spec: PlinthSpec; p: string }) {
  switch (spec.kind) {
    case 'classic':
      return (
        <>
          <defs>
            <radialGradient id={`${p}g`} cx="35%" cy="30%" r="90%">
              <stop offset="0%" stopColor="#3a2519" />
              <stop offset="45%" stopColor="#2a1911" />
              <stop offset="100%" stopColor="#1f120c" />
            </radialGradient>
          </defs>
          <rect {...FILL} fill={`url(#${p}g)`} />
        </>
      )
    case 'wood':
      return <Wood spec={spec} p={p} />
    case 'brushed':
      return <Brushed spec={spec} p={p} />
    case 'piano':
      // 深い黒に、斜めの柔らかい映り込み
      return (
        <>
          <defs>
            <linearGradient id={`${p}r`} x1="0" y1="0" x2="1" y2="0.6">
              <stop offset="0%" stopColor="#fff" stopOpacity="0" />
              <stop offset="22%" stopColor="#fff" stopOpacity="0.10" />
              <stop offset="30%" stopColor="#fff" stopOpacity="0.02" />
              <stop offset="58%" stopColor="#fff" stopOpacity="0" />
              <stop offset="66%" stopColor="#fff" stopOpacity="0.06" />
              <stop offset="72%" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <radialGradient id={`${p}v`} cx="50%" cy="40%" r="85%">
              <stop offset="0%" stopColor="#1b1b1d" />
              <stop offset="100%" stopColor="#050505" />
            </radialGradient>
          </defs>
          <rect {...FILL} fill={`url(#${p}v)`} />
          <rect {...FILL} fill={`url(#${p}r)`} />
        </>
      )
    case 'marble':
      // 乱流ノイズの細い谷を筋（ベイン）にする
      return (
        <>
          <defs>
            <filter id={`${p}m`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="turbulence" baseFrequency="0.006 0.011" numOctaves={5} seed={11} />
              <feColorMatrix type="luminanceToAlpha" />
              <feComponentTransfer><feFuncA type="table" tableValues="0.9 0.35 0.08 0 0 0 0 0" /></feComponentTransfer>
              <feColorMatrix values="0 0 0 0 0.42  0 0 0 0 0.40  0 0 0 0 0.38  0 0 0 1 0" />
            </filter>
            <filter id={`${p}c`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves={3} seed={4} />
              <feColorMatrix values="0 0 0 0 0.6  0 0 0 0 0.57  0 0 0 0 0.53  0.6 0 0 0 -0.25" />
            </filter>
          </defs>
          <rect {...FILL} fill="#e7e3dd" />
          <rect {...FILL} filter={`url(#${p}c)`} />
          <rect {...FILL} filter={`url(#${p}m)`} />
          <Light id={`${p}s`} hi={0.25} lo={0.18} />
        </>
      )
    case 'terrazzo':
    case 'concrete': {
      // 平らな面に大きなむら＋細かな粒＋点（テラゾーは石の粒がはっきり、コンクリートは小さな気泡がまばら）
      const t = spec.kind === 'terrazzo'
      return (
        <>
          <defs>
            <filter id={`${p}b`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves={4} seed={8} />
              <feColorMatrix values="0 0 0 0 0.30  0 0 0 0 0.30  0 0 0 0 0.29  1.6 0 0 0 -0.62" />
            </filter>
            <filter id={`${p}f`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves={1} seed={2} />
              <feColorMatrix values="0 0 0 0 0.2  0 0 0 0 0.2  0 0 0 0 0.2  1 0 0 0 -0.35" />
            </filter>
            <filter id={`${p}h`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency={t ? '0.25' : '0.6'} numOctaves={1} seed={17} />
              <feColorMatrix values={`0 0 0 0 0.12  0 0 0 0 0.12  0 0 0 0 0.12  9 0 0 0 ${t ? -5.6 : -6.9}`} />
            </filter>
          </defs>
          <rect {...FILL} fill={t ? '#d6d1c8' : '#a3a19c'} />
          <rect {...FILL} filter={`url(#${p}b)`} />
          <rect {...FILL} filter={`url(#${p}f)`} opacity={t ? 0.7 : 0.45} />
          <rect {...FILL} filter={`url(#${p}h)`} />
          <Light id={`${p}s`} hi={0.1} lo={0.22} />
        </>
      )
    }
    case 'leather':
      // 細かなしぼ（浅い凹凸）＋色むら＋柔らかな艶。縁のステッチは HTML 側（DeckPlinth）
      return (
        <>
          <defs>
            <filter id={`${p}a`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves={2} seed={6} result="n" />
              <feDiffuseLighting in="n" surfaceScale="0.9" lightingColor="#fff"><feDistantLight azimuth="225" elevation="62" /></feDiffuseLighting>
              <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1 0 0 0 0.95" />
            </filter>
            <filter id={`${p}u`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.01" numOctaves={3} seed={14} />
              <feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.12  0 0 0 0 0.04  1.4 0 0 0 -0.55" />
            </filter>
          </defs>
          <rect {...FILL} fill="#8a5a32" />
          <rect {...FILL} filter={`url(#${p}u)`} />
          <rect {...FILL} filter={`url(#${p}a)`} opacity="0.55" />
          <Light id={`${p}s`} hi={0.16} lo={0.45} cy="22%" />
        </>
      )
    case 'carbon':
      // 綾織りの小さな模様＋上からの光沢
      return (
        <>
          <defs>
            <linearGradient id={`${p}x`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1a1a1c" /><stop offset="50%" stopColor="#4a4a50" /><stop offset="100%" stopColor="#1a1a1c" />
            </linearGradient>
            <linearGradient id={`${p}y`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#121214" /><stop offset="50%" stopColor="#2c2c30" /><stop offset="100%" stopColor="#121214" />
            </linearGradient>
            <pattern id={`${p}p`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="3" height="3" fill={`url(#${p}x)`} />
              <rect x="3" y="3" width="3" height="3" fill={`url(#${p}x)`} />
              <rect x="3" width="3" height="3" fill={`url(#${p}y)`} />
              <rect y="3" width="3" height="3" fill={`url(#${p}y)`} />
            </pattern>
            <linearGradient id={`${p}g`} x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.14" /><stop offset="40%" stopColor="#fff" stopOpacity="0" /><stop offset="100%" stopColor="#000" stopOpacity="0.4" />
            </linearGradient>
          </defs>
          <rect {...FILL} fill={`url(#${p}p)`} />
          <rect {...FILL} fill={`url(#${p}g)`} />
        </>
      )
    case 'cork':
      // 明るい粒と濃い隙間（しきい値でくっきり）＋細かな斑点＋浅い凹凸
      return (
        <>
          <defs>
            <filter id={`${p}g`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="turbulence" baseFrequency="0.16" numOctaves={2} seed={12} />
              <feColorMatrix values="0 0 0 0 0.36  0 0 0 0 0.21  0 0 0 0 0.09  -4 0 0 0 1.3" />
            </filter>
            <filter id={`${p}b`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves={2} seed={3} />
              <feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.13  0 0 0 0 0.04  4 0 0 0 -2.3" />
            </filter>
            <filter id={`${p}a`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.3" numOctaves={2} seed={7} result="n" />
              <feDiffuseLighting in="n" surfaceScale="1.2" lightingColor="#fff"><feDistantLight azimuth="225" elevation="60" /></feDiffuseLighting>
              <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1 0 0 0 0.95" />
            </filter>
          </defs>
          <rect {...FILL} fill="#c4935c" />
          <rect {...FILL} filter={`url(#${p}g)`} />
          <rect {...FILL} filter={`url(#${p}b)`} />
          <rect {...FILL} filter={`url(#${p}a)`} opacity="0.45" />
          <Light id={`${p}s`} hi={0.12} lo={0.3} />
        </>
      )
  }
}

/** 台の面。親の枠（relative・overflow-hidden・角丸）いっぱいに敷く */
export default function DeckPlinth({ spec, radius = 24 }: { spec: PlinthSpec; radius?: number }) {
  const p = useId().replace(/:/g, '')
  return (
    <>
      <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
        <Material spec={spec} p={p} />
      </svg>
      {/* ピアノブラックの縁の光／レザーのステッチ（SVG だと内側に寄せた矩形が書けないので HTML で描く） */}
      {spec.kind === 'piano' && (
        <span className="absolute inset-px pointer-events-none" style={{ borderRadius: radius - 1, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)' }} />
      )}
      {spec.kind === 'leather' && (
        <span className="absolute pointer-events-none"
          style={{ inset: Math.max(4, radius / 3), borderRadius: Math.max(4, radius - 7), border: '1.3px dashed rgba(240,214,176,0.75)', boxShadow: '0.6px 0.8px 0 rgba(0,0,0,0.35)' }} />
      )}
    </>
  )
}
