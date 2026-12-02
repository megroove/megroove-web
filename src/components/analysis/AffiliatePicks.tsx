import { affiliateReason, affiliateShopName, type AffiliatePick } from '../monetization'

// アフィリエイト枠（分析の「豆の好み」の下と、ストックの次の豆を探す場面だけ。ROADMAP のアンチゴールの例外条件）。広告であることを必ず先に示す（ステマ規制）。
// 文字のリンクだけ＝画像やタグを読み込まない。
//
// 楽天アフィリエイトの規約: 生成された a タグに属性を足す・消す・変えることは禁止。
// なので a タグは楽天の「テキストのみ」が出した属性（href / target / rel / style）だけを**そのまま**出し、class などは付けない。
// rel は生成されたものを設定に写してそのまま出す（2026-12 時点は "nofollow sponsored noopener"。勝手に noreferrer 等を足さない）。
// 見た目と押せる広さは外側の枠の CSS で整える。
// リンクの文字は商品名だけ。説明（好みとの重なり）とリンク先の名前はリンクの外に出す。
//
// 既定は単独のカード。inset はカードの中に区切り線付きで置く（ストックの「次の豆」カード）。heading: 見出しを場所に合わせて変える（ストックは「次の豆を探すなら」）。「PR」と「広告を含みます」は常に付ける
export default function AffiliatePicks({ picks, heading, inset = false }: { picks: AffiliatePick[]; heading?: string; inset?: boolean }) {
  if (picks.length === 0) return null
  // 好みに重なる商品が無いときの飲み比べ枠（fallback）は、「好みに合いそう」とは言わない
  const title = heading
    ?? (picks.every(p => p.item.fallback) ? 'いろいろ飲み比べたいときの豆' : 'あなたの好みに合いそうな豆')
  return (
    <div className={`w-full flex flex-col gap-2.5 ${inset ? 'border-t border-[#3e3020] pt-4' : 'bg-[#2E2018] rounded-xl p-5'}`}>
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-semibold text-[#F7EFE6] border border-[#A8916F] rounded px-1.5 py-0.5">PR</span>
        <p className="text-xs text-[#A8916F]">{title}（広告・アフィリエイトを含みます）</p>
      </div>
      {picks.map(({ item, matched }) => {
        const shop = affiliateShopName(item.url)
        const reason = affiliateReason(matched)
        return (
          <div
            key={item.id}
            className="bg-[#1a0a05] rounded-xl px-4 pb-3 text-sm text-[#F7EFE6] [&_a]:block [&_a]:pt-3 [&_a]:pb-1 [&_a]:min-h-11 [&_a]:underline [&_a]:underline-offset-4 [&_a]:decoration-[#A8916F] [&_a:active]:opacity-80"
          >
            <a href={item.url} target="_blank" rel={item.rel} style={{ wordWrap: 'break-word' }}>{item.linkText}</a>
            <p className="text-xs text-[#A8916F]">
              {shop && <span className="text-[#F7EFE6]">{shop}の商品ページへ ↗</span>}
              {shop && reason && ' ・ '}
              {reason}
            </p>
          </div>
        )
      })}
    </div>
  )
}
