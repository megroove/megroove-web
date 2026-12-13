import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  getAllBeans, getAllBrews, getAllCafeVisits, loadSettings, resolveCafeEnabled,
  CAFE_DRINK_TYPE_LABELS, ROAST_LEVEL_LABELS, brewDisplayName, formatBrewDateShort,
} from '../../db'
import { CafeIcon, CupIcon } from '../icons'
import { findOnThisDay, type OnThisDay } from './onThisDay'

// ライブラリの先頭に静かに出す「あの日の一杯」（1年前の同日±3日に記録があるときだけ）。
// タブ（ブリュー/カフェ）に関わらず、ブリューとカフェの両方から探す（カフェ記録がオフならブリューだけ）
export default function OnThisDayCard() {
  const navigate = useNavigate()
  const [found, setFound] = useState<OnThisDay | null>(null)

  useEffect(() => {
    Promise.all([getAllBrews(), getAllBeans(), getAllCafeVisits()])
      .then(([brews, beans, visits]) =>
        // カフェ記録（サブ機能）がオフなら、カフェの記録からは探さない
        setFound(findOnThisDay(
          brews, new Map(beans.map(b => [b.id, b])),
          resolveCafeEnabled(loadSettings().cafeEnabled, visits.length) ? visits : [],
          new Date(),
        )))
      .catch(() => {})
  }, [])

  if (!found) return null
  const r = found.record
  const item = r.kind === 'brew'
    ? {
        to: `/library/${r.brew.id}`,
        name: brewDisplayName(r.brew, r.bean),
        sub: r.bean ? ROAST_LEVEL_LABELS[r.bean.roastLevel] : null,
        date: r.brew.brewedAt, rating: r.brew.rating, photo: r.brew.photoDataUrl, Icon: CupIcon,
      }
    : {
        to: `/cafe/${r.visit.id}`,
        name: r.visit.cafeName,
        sub: r.visit.drinkName ?? (r.visit.drinkType ? CAFE_DRINK_TYPE_LABELS[r.visit.drinkType] : null),
        date: r.visit.visitedAt, rating: r.visit.rating, photo: r.visit.photoDataUrl, Icon: CafeIcon,
      }

  return (
    <button
      type="button"
      onClick={() => navigate(item.to)}
      className="mx-4 mb-2 bg-[#2E2018] rounded-xl p-2.5 text-left active:opacity-80 flex items-center gap-3 shrink-0"
    >
      {item.photo ? (
        <img src={item.photo} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0" />
      ) : (
        <span className="w-11 h-11 rounded-lg bg-[#3e3020] flex items-center justify-center text-[#CE9C68] shrink-0">
          <item.Icon size={20} />
        </span>
      )}
      <span className="flex-1 min-w-0">
        <span className="block text-[11px] text-[#CE9C68]">{found.label}</span>
        <span className="block text-sm text-[#F7EFE6] font-medium truncate">{item.name}</span>
        <span className="block text-[11px] text-[#A8916F] truncate">
          {item.sub ? `${item.sub} · ` : ''}{formatBrewDateShort(item.date)}
        </span>
      </span>
      {item.rating ? (
        <span className="text-[#CE9C68] text-xs tracking-tight shrink-0">
          {'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}
        </span>
      ) : null}
    </button>
  )
}
