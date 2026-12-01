// 動きを減らす設定（OS のアクセシビリティ）を尊重する。CSS の演出は index.css の media query で止まるが、
// 演出の終わりを待つ JS のタイマー（画面遷移の遅延など）はこれで飛ばす
export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}
