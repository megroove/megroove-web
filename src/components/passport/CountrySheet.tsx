import type { PassportStamp } from './passportStats'
import type { MapRecord } from './mapRecords'
import { stampGlyph } from './flag'
import { RARITY_STYLE } from './rarity'

// 世界地図のピンをタップしたときのシート。その国（まとまりなら国々）で飲んだ一杯をジャケットで並べ、
// タップで記録の詳細へ。国ごとに 国旗・稀少度・杯数・平均★・地域の内訳を添える。

interface Props {
  stamps: PassportStamp[]
  records: Map<string, MapRecord[]>
  onOpenRecord: (r: MapRecord) => void
  onClose: () => void
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`
}

export default function CountrySheet({ stamps, records, onOpenRecord, onClose }: Props) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-end justify-center z-50" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`${stamps.map(s => s.country).join('・')}の一杯`}
        className="bg-[#2E2018] rounded-t-2xl w-full max-w-lg px-5 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[85dvh] overflow-y-auto space-y-6"
        onClick={e => e.stopPropagation()}
      >
        <button type="button" aria-label="シートを閉じる" onClick={onClose} className="mx-auto w-20 h-5 flex items-center justify-center">
          <span className="w-10 h-1 rounded-full bg-[#5a4632]" />
        </button>

        {stamps.map(s => {
          const rank = RARITY_STYLE[s.rarity]
          const glyph = stampGlyph(s.country)
          const list = records.get(s.country) ?? []
          return (
            <section key={s.country} className="space-y-3">
              <div className="flex items-center gap-3">
                <span
                  className="w-11 h-11 rounded-full flex items-center justify-center border-2 shrink-0 bg-[#1a0a05]"
                  style={{ borderColor: rank.color, borderStyle: s.single ? 'solid' : 'dashed' }}
                >
                  {glyph
                    ? <span className="text-xl leading-none" aria-hidden>{glyph}</span>
                    : <span className="text-sm font-bold text-[#F7EFE6]">{s.country.slice(0, 2)}</span>}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[#F7EFE6] font-semibold text-lg leading-tight">{s.country}</h3>
                  <p className="text-xs text-[#A8916F] mt-0.5">
                    <span className="font-semibold" style={{ color: rank.color }}>{rank.label}</span>
                    {' · '}{s.count}杯{s.avgRating != null && <> · 平均★{s.avgRating}</>}
                    {!s.single && <> · <span className="text-[#CE9C68]">ブレンドで出会った</span></>}
                  </p>
                </div>
              </div>
              {s.regions.length > 0 && (
                <p className="text-[11px] text-[#A8916F] leading-relaxed">{s.regions.join('／')}</p>
              )}
              <div className="grid grid-cols-3 gap-3">
                {list.map(r => (
                  <button key={`${r.kind}:${r.id}`} type="button" onClick={() => onOpenRecord(r)} className="self-start text-left active:opacity-80">
                    <span
                      className="relative block aspect-square rounded-lg overflow-hidden"
                      style={{ background: r.bg, opacity: r.viaBlend ? 0.85 : 1 }}
                    >
                      {r.photoUrl && <img src={r.photoUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />}
                      <span className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/70 to-transparent">
                        <span className="block text-[11px] font-semibold leading-tight line-clamp-2" style={{ color: r.photoUrl ? '#F7EFE6' : r.text }}>
                          {r.title}
                        </span>
                      </span>
                      {r.viaBlend && (
                        <span className="absolute top-1 left-1 px-1 rounded bg-[#1a0a05]/85 text-[9px] text-[#CE9C68]">ブレンド</span>
                      )}
                    </span>
                    <span className="block mt-1 text-[10px] text-[#A8916F] tabular-nums">
                      {r.rating ? <span className="text-[#CE9C68]">{'★'.repeat(r.rating)} </span> : '評価待ち · '}
                      {formatDate(r.at)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
