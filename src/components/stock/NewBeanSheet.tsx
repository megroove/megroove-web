import { useEffect, useState } from 'react'
import type { Bean } from '../../db'
import { getAllBeans } from '../../db'
import { BeanForm } from './BeanTab'
import { ModalSheet } from './FormHelpers'
import { clearBeanDraft } from './beanDraft'

interface Props {
  onSaved: (bean: Bean) => void
  onCancel: () => void
}

// ストックの「豆を追加」と同じフォーム（袋の写真の AI 読み取り・下書きの退避つき）を、
// ストックの外から開くための薄い入れ物。フォームそのものは複製しない（入力項目が食い違わないように）
export default function NewBeanSheet({ onSaved, onCancel }: Props) {
  const [beans, setBeans] = useState<Bean[]>([])
  const [formKey, setFormKey] = useState(0)

  useEffect(() => { getAllBeans().then(setBeans).catch(() => {}) }, [])

  // 産地・農園・品種・ロースターの履歴（新しく登録した豆を優先）。ストックと同じ導き方
  const newestFirst = [...beans].reverse()
  const pick = (get: (b: Bean) => string | undefined) =>
    newestFirst.map(get).filter((v): v is string => Boolean(v))

  return (
    <ModalSheet open>
      <BeanForm
        key={formKey}
        recentOrigins={pick(b => b.origin)}
        recentFarms={pick(b => b.farm)}
        recentVarieties={pick(b => b.variety)}
        recentRoasters={pick(b => b.roaster)}
        onSave={bean => onSaved(bean)}
        onDiscardDraft={() => { clearBeanDraft(); setFormKey(k => k + 1) }}
        onCancel={onCancel}
      />
    </ModalSheet>
  )
}
