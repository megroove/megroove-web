// 産地パスポートの世界地図のデータを作る（開発時に一度だけ手で実行する。アプリの実行時には使わない）。
//
// 使い方:
//   1. world-atlas@2.0.2 の countries-110m.json を手元に置く
//      （https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json。ISC。元データは Natural Earth＝パブリックドメイン）
//   2. node scripts/build-world-map.mjs <countries-110m.json のパス>
//   3. src/components/passport/worldMapData.ts が書き換わる
//
// 地図は正距円筒（x＝経度・y＝−緯度、単位は度）。コーヒーの産地が入る帯（下の LAT/LON の範囲）に
// 掛かる国だけを残し、座標は 0.1 度に丸める。日付変更線をまたぐ輪（フィジー等）は横線になるので捨てる。
// 国の識別は ISO 3166-1 alpha-2（生産国だけ。ほかの国は塗り分けないので空）。
import fs from 'node:fs'

const [src] = process.argv.slice(2)
if (!src) { console.error('usage: node scripts/build-world-map.mjs <countries-110m.json>'); process.exit(1) }
const topo = JSON.parse(fs.readFileSync(src, 'utf8'))

// 残す範囲（この外にしか無い輪は捨てる。描くときは mapGeometry.ts の FRAME で切り抜く）
const LAT_MAX = 46, LAT_MIN = -46, LON_MIN = -170, LON_MAX = 166

// 生産国の ISO 数値コード → alpha-2（origins.ts の COFFEE_COUNTRIES と対応。US はハワイ）
const NUMERIC_TO_A2 = {
  231: 'ET', 404: 'KE', 834: 'TZ', 646: 'RW', 108: 'BI', 800: 'UG', 180: 'CD', 454: 'MW', 894: 'ZM', 120: 'CM',
  887: 'YE', 170: 'CO', 76: 'BR', 320: 'GT', 188: 'CR', 591: 'PA', 340: 'HN', 222: 'SV', 558: 'NI', 484: 'MX',
  604: 'PE', 68: 'BO', 218: 'EC', 862: 'VE', 388: 'JM', 192: 'CU', 214: 'DO', 332: 'HT', 630: 'PR', 598: 'PG',
  36: 'AU', 360: 'ID', 704: 'VN', 764: 'TH', 104: 'MM', 418: 'LA', 608: 'PH', 156: 'CN', 158: 'TW', 356: 'IN',
  626: 'TL', 524: 'NP', 840: 'US',
}

// TopoJSON の弧をほどく（量子化＋差分符号化）
const [sx, sy] = topo.transform.scale
const [tx, ty] = topo.transform.translate
const arcs = topo.arcs.map(arc => {
  let x = 0, y = 0
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty] })
})
const arcPoints = i => (i >= 0 ? arcs[i] : [...arcs[~i]].reverse())
const ring = idxs => idxs.flatMap((i, k) => (k === 0 ? arcPoints(i) : arcPoints(i).slice(1)))

const r1 = n => Math.round(n * 10) / 10
const out = []
for (const g of topo.objects.countries.geometries) {
  const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []
  const parts = []
  for (const poly of polys) {
    for (const idxs of poly) {
      const pts = ring(idxs)
      // 日付変更線をまたぐ輪は捨てる
      if (pts.some((p, k) => k > 0 && Math.abs(p[0] - pts[k - 1][0]) > 180)) continue
      if (!pts.some(([lon, lat]) => lat <= LAT_MAX && lat >= LAT_MIN && lon >= LON_MIN && lon <= LON_MAX)) continue
      // 丸めて、続けて同じ点になったものは間引く
      const q = []
      for (const [lon, lat] of pts) {
        const p = `${r1(lon)},${r1(-lat)}`
        if (q[q.length - 1] !== p) q.push(p)
      }
      if (q.length >= 4) parts.push(`M${q.join(' ')}Z`)
    }
  }
  if (parts.length === 0) continue
  out.push({ id: NUMERIC_TO_A2[Number(g.id)] ?? '', d: parts.join('') })
}

const body = out.map(c => `  { id: '${c.id}', d: '${c.d}' },`).join('\n')
const ts = `// 自動生成（scripts/build-world-map.mjs）。手で直さないこと。
// 元データ: Natural Earth 1:110m（パブリックドメイン）を world-atlas@2.0.2（ISC）で TopoJSON にしたもの。
// x＝経度・y＝−緯度（度）。id は生産国だけ ISO 3166-1 alpha-2、ほかは空。
export interface CountryShape { id: string; d: string }

export const COUNTRY_SHAPES: CountryShape[] = [
${body}
]
`
fs.writeFileSync(new URL('../src/components/passport/worldMapData.ts', import.meta.url), ts)
console.log(`countries: ${out.length}, bytes: ${ts.length}, coffee: ${out.filter(c => c.id).length}`)
