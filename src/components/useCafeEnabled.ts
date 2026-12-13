import { useEffect, useState } from 'react'
import { getCafeVisitCount, loadSettings, resolveCafeEnabled } from '../db'

/**
 * カフェ記録（サブ機能）を見せるか。自分で選んだ値があれば即答し、
 * 未設定ならカフェ記録の件数を数えてから決める（数え終わるまでは null）。
 * すでにカフェ記録を読み込んでいる画面は、この hook ではなく resolveCafeEnabled() に件数を渡す
 */
export function useCafeEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(() => loadSettings().cafeEnabled ?? null)
  useEffect(() => {
    const setting = loadSettings().cafeEnabled
    if (setting !== undefined) return
    let alive = true
    getCafeVisitCount()
      .then(n => { if (alive) setEnabled(resolveCafeEnabled(undefined, n)) })
      .catch(() => { if (alive) setEnabled(false) })
    return () => { alive = false }
  }, [])
  return enabled
}
