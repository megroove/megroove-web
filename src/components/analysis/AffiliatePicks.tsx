import { affiliateReason, affiliateShopName, type AffiliatePick } from '../monetization'

// 好みプロファイルの下に置くアフィリエイト枠。広告であることを必ず先に示す（ステマ規制）。
// 文字のリンクだけ＝画像やタグを読み込まない。
//
// 楽天アフィリエイトの規約: 生成された a タグに属性を足す・消す・変えることは禁止。
// なので a タグは楽天の「テキストのみ」と同じ href / target / style だけで出し、rel も class も付けない
// （rel="noreferrer" はリファラを隠す行為にも当たる）。見た目と押せる広さは外側の枠の CSS で整える。
// リンクの文字は商品名だけ。説明（好みとの重なり）とリンク先の名前はリンクの外に出す。
export default function AffiliatePicks({ picks }: { picks: AffiliatePick[] }) {
  if (picks.length === 0) return null
  return (
    <div className="w-full border-t border-[#3e3020] pt-4 flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-semibold text-[#F7EFE6] border border-[#A8916F] rounded px-1.5 py-0.5">PR</span>
        <p className="text-xs text-[#A8916F]">あなたの好みに合いそうな豆・道具（広告・アフィリエイトを含みます）</p>
      </div>
      {picks.map(({ item, matched }) => {
        const shop = affiliateShopName(item.url)
        const reason = affiliateReason(matched)
        return (
          <div
            key={item.id}
            className="bg-[#1a0a05] rounded-xl px-4 pb-3 text-sm text-[#F7EFE6] [&_a]:block [&_a]:pt-3 [&_a]:pb-1 [&_a]:min-h-11 [&_a]:underline [&_a]:underline-offset-4 [&_a]:decoration-[#A8916F] [&_a:active]:opacity-80"
          >
            <a href={item.url} target="_blank" style={{ wordWrap: 'break-word' }}>{item.linkText}</a>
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
