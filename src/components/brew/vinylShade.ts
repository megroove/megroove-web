// 盤の地色から、光の当たる側・縁の暗がり・曲の切れ目の色を作る（盤の色は7色＋豆に合わせる、で変わるため）。
// 2色を t（0〜1）で混ぜる。t=0 は a、t=1 は b。不正な値は a のまま返す
export function mixHex(a: string, b: string, t: number): string {
  const pa = parse(a)
  const pb = parse(b)
  if (!pa || !pb) return a
  const k = Math.min(1, Math.max(0, t))
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, '0')).join('')
}

function parse(hex: string): number[] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return null
  return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16))
}
