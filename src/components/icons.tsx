// レコード×コーヒーの世界観に合わせた自前ラインアイコン。
// OS依存の絵文字を使わず、全環境で同じ見た目・currentColor で着色できるようにする。

interface IconProps {
  size?: number
  className?: string
  strokeWidth?: number
}

function Svg({ size = 24, className, strokeWidth = 1.8, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {children}
    </svg>
  )
}

export function HomeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 11 12 4l8 7" />
      <path d="M6.5 10.5V20h11v-9.5" />
    </Svg>
  )
}

// レコード盤（ライブラリ / 表示モード）
export function DiscIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.8" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function StockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="4.5" width="17" height="4" rx="1" />
      <path d="M5 8.5V18a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18V8.5" />
      <path d="M10 12.5h4" />
    </Svg>
  )
}

export function AnalysisIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 20h16" />
      <path d="M7 20v-6" />
      <path d="M12 20V9" />
      <path d="M17 20v-9" />
    </Svg>
  )
}

export function CaffeineIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M13 2.5 5.5 13H11l-1 8.5L17.5 11H12l1-8.5z" />
    </Svg>
  )
}

export function MoonIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </Svg>
  )
}

// コーヒーカップ（真上から見た液面＋取っ手。アプリアイコンと同じモチーフ）
export function CupIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="12" r="7" />
      <circle cx="11" cy="12" r="3.2" />
      <path d="M18 9.5a3.2 3.2 0 0 1 0 5" />
    </Svg>
  )
}

// コーヒー以外のカフェイン飲料（缶・ボトル）
export function DrinkIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 3.5h8" />
      <path d="M7.5 6.5c0-1.5.8-3 4.5-3s4.5 1.5 4.5 3v12a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2Z" />
      <path d="M7.5 10h9" />
    </Svg>
  )
}

export function CafeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 8.5 6 4h12l1 4.5" />
      <path d="M3.5 8.5h17" />
      <path d="M5 8.5V20h14V8.5" />
      <path d="M9.5 20v-5.5h5V20" />
    </Svg>
  )
}

export function GearIcon(props: IconProps) {
  return (
    <Svg {...props}>
      {/* 8枚の歯を持つ歯車の輪郭（放射状の線だけだと太陽に見えるため、歯を台形で描いて輪にする） */}
      <path strokeLinejoin="round" d="M10.17 4.62 L10.56 1.90 L13.44 1.90 L13.83 4.62 L15.92 5.49 L18.12 3.84 L20.16 5.88 L18.51 8.08 L19.38 10.17 L22.10 10.56 L22.10 13.44 L19.38 13.83 L18.51 15.92 L20.16 18.12 L18.12 20.16 L15.92 18.51 L13.83 19.38 L13.44 22.10 L10.56 22.10 L10.17 19.38 L8.08 18.51 L5.88 20.16 L3.84 18.12 L5.49 15.92 L4.62 13.83 L1.90 13.44 L1.90 10.56 L4.62 10.17 L5.49 8.08 L3.84 5.88 L5.88 3.84 L8.08 5.49 Z" />
      <circle cx="12" cy="12" r="3.2" />
    </Svg>
  )
}

// 再生（針を落とす＝淹れる の主CTA）。塗りの三角で「始まる」感じを出す
export function PlayIcon({ size = 24, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path d="M8 5.5v13l11-6.5z" />
    </svg>
  )
}

// 音符（聴いていた曲）。盤と同じく「回っているもの」の仲間として細いラインで描く
export function MusicIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 18V6.5l10-2V16" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </Svg>
  )
}

export function CameraIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7.5 7.5 9 5h6l1.5 2.5H20A1.5 1.5 0 0 1 21.5 9v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5h3.5z" />
      <circle cx="12" cy="13" r="3.4" />
    </Svg>
  )
}

export function ClockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Svg>
  )
}

export function GlobeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      <path d="M12 3.5c2.8 2.6 2.8 14.4 0 17-2.8-2.6-2.8-14.4 0-17z" />
    </Svg>
  )
}

export function TrophyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 4h8v5a4 4 0 0 1-8 0V4z" />
      <path d="M8 5.5H4.5c.2 2.8 1.6 4.3 3.5 4.6" />
      <path d="M16 5.5h3.5c-.2 2.8-1.6 4.3-3.5 4.6" />
      <path d="M12 13v3.5" />
      <path d="M8.5 20c.5-2.3 1.8-3.5 3.5-3.5s3 1.2 3.5 3.5h-7z" />
    </Svg>
  )
}

export function ListIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 6.5h15M4.5 12h15M4.5 17.5h15" />
    </Svg>
  )
}

export function GridIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="7" height="7" rx="1.2" />
      <rect x="13" y="4" width="7" height="7" rx="1.2" />
      <rect x="4" y="13" width="7" height="7" rx="1.2" />
      <rect x="13" y="13" width="7" height="7" rx="1.2" />
    </Svg>
  )
}

export function SearchIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m15.8 15.8 4.2 4.2" />
    </Svg>
  )
}

export function DownloadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5V14" />
      <path d="m7.5 10 4.5 4.5L16.5 10" />
      <path d="M4 16.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-2.5" />
    </Svg>
  )
}

// 分析ランキング用の順位バッジ（🥇🥈🥉 の置き換え）
const RANK_COLORS = ['#d4a94e', '#a8a29e', '#b0764a']

export function RankBadge({ rank }: { rank: number }) {
  const color = RANK_COLORS[rank - 1] ?? '#6b5a4a'
  return (
    <span
      className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
      style={{ border: `2px solid ${color}`, color }}
      aria-label={`${rank}位`}
    >
      {rank}
    </span>
  )
}
