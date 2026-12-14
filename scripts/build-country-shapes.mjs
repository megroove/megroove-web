// パスポートのジャケットに刷る「国の形」を、世界地図のデータ（worldMapData.ts）から切り出す。
// 一度だけ実行して src/components/passport/jacketShapes.ts を書き出す（世界地図のデータを変えたら作り直す）。
//   node scripts/build-country-shapes.mjs
//
// 世界地図のデータは約85KBで、地図を開いたときだけ読み込む。スタンプ帳は開いてすぐ出すので、
// 生産国43か国ぶんだけを小さく持つ。
// 国の形は「ピンを含む輪郭」と、その近く（WITHIN 度以内）の輪郭だけを使う。
// 遠い離島・飛び地で国が小さくならないように（アメリカの形から本土を外してハワイ諸島だけ、エクアドルからガラパゴスを外す等）。
import fs from 'node:fs'

const ROOT = new URL('../src/', import.meta.url)
const origins = fs.readFileSync(new URL('db/origins.ts', ROOT), 'utf8')
const shapes = fs.readFileSync(new URL('components/passport/worldMapData.ts', ROOT), 'utf8')
const WITHIN = 6

// ハワイは国コードを持たない（アメリカの形の中のハワイ諸島を使う）
const countries = [...origins.matchAll(/^ {2}\{ name: '([^']+)',[^\n]*pin: \[([-\d.]+), ([-\d.]+)\][^\n]*$/gm)]
  .map(m => ({ name: m[1], code: /code: '(\w\w)'/.exec(m[0])?.[1] ?? 'US', lat: Number(m[2]), lon: Number(m[3]) }))
const shapeOf = new Map([...shapes.matchAll(/\{ id: '(\w\w)', d: '([^']+)' \}/g)].map(m => [m[1], m[2]]))

function polys(d) {
  return d.split('M').filter(Boolean).map(sub => {
    const pts = sub.replace(/Z/g, '').trim().split(/\s+/).map(p => p.split(',').map(Number))
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
    return { sub: 'M' + sub.trim(), pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  })
}
function inside(pts, x, y) {
  let ok = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok
  }
  return ok
}
// ジャケットに刷るのは 70px ほど。枠の 1/120 より細かい点は見分けられないので間引く（ダグラス・ポイカー法）
const DETAIL = 1 / 120
function simplify(pts, tol) {
  if (pts.length < 4) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = pts[a], [bx, by] = pts[b]
    const len = Math.hypot(bx - ax, by - ay) || 1
    let far = -1, dist = tol
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len
      if (d > dist) { dist = d; far = i }
    }
    if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]) }
  }
  return pts.filter((_, i) => keep[i])
}
// 閉じた輪郭は始点＝終点なので、そのままでは全部の点が「線の上」に見えて消える。始点から最も遠い点で2つに分けて間引く
function simplifyRing(pts, tol) {
  const [x0, y0] = pts[0]
  let k = 1
  for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i][0] - x0, pts[i][1] - y0) > Math.hypot(pts[k][0] - x0, pts[k][1] - y0)) k = i
  return [...simplify(pts.slice(0, k + 1), tol).slice(0, -1), ...simplify(pts.slice(k), tol)]
}
const gap = (a, b) => Math.max(0, a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1)

const out = []
for (const c of countries) {
  const all = polys(shapeOf.get(c.code))
  const x = c.lon, y = -c.lat
  const home = all.find(p => inside(p.pts, x, y)) ?? all.reduce((a, b) => ((a.x1 - a.x0) * (a.y1 - a.y0) > (b.x1 - b.x0) * (b.y1 - b.y0) ? a : b))
  const picked = all.filter(p => p === home || gap(p, home) <= WITHIN)
  const x0 = Math.min(...picked.map(p => p.x0)), x1 = Math.max(...picked.map(p => p.x1))
  const y0 = Math.min(...picked.map(p => p.y0)), y1 = Math.max(...picked.map(p => p.y1))
  const s = Math.max(x1 - x0, y1 - y0) * 1.08
  const r = v => Math.round(v * 100) / 100
  // 座標の桁も枠の大きさに合わせる（大きな国は小数1桁、小さな島は2桁）
  const q = s > 12 ? 10 : 100
  const tol = s * DETAIL
  const d = picked
    .map(p => simplifyRing(p.pts, tol))
    .filter(pts => pts.length >= 3)
    .map(pts => 'M' + pts.map(([px, py]) => `${Math.round(px * q) / q},${Math.round(py * q) / q}`).join(' ') + 'Z')
    .join('')
  out.push(`  '${c.name}': { d: '${d}', box: '${r((x0 + x1) / 2 - s / 2)} ${r((y0 + y1) / 2 - s / 2)} ${r(s)} ${r(s)}' },`)
}

fs.writeFileSync(new URL('components/passport/jacketShapes.ts', ROOT), `// 自動生成（scripts/build-country-shapes.mjs）。手で直さないこと。
// 元データ: worldMapData.ts（Natural Earth 1:110m）から、生産国43か国の形だけを切り出したもの。
// x＝経度・y＝−緯度（度）。box はその国を正方形に収める viewBox。
export interface JacketShape { d: string; box: string }

export const JACKET_SHAPES: Record<string, JacketShape> = {
${out.join('\n')}
}
`)
console.log(`${out.length} countries`)
