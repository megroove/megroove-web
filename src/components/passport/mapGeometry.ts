// 産地パスポートの世界地図の「幾何」。描画は WorldMap.tsx、地図の形は worldMapData.ts（自動生成）。
//
// 座標は正距円筒のまま度で持つ（x＝経度・y＝−緯度）。SVG の viewBox もこの単位なので、
// ピンの位置と国の形が必ず一致する。地図はコーヒーベルトの外側を少し含めて切り抜く（FRAME）。

export interface Box { x: number; y: number; w: number; h: number }

/**
 * 陸地を描く範囲。ハワイ（西経155度）から PNG（東経150度）まで、北緯46度〜南緯46度。
 * 端の 14 度ぶんは陸地を薄れさせる（LAND_FADE）＝帯の外は背景に溶けて、ベルトが主役になる
 */
export const FRAME: Box = { x: -165, y: -46, w: 325, h: 92 }
/** 陸地が薄れ始める緯度（これより極側で 0 へ） */
export const LAND_FADE = 32

/** コーヒーベルト（北回帰線〜南回帰線）。淡い帯として描く */
export const BELT = { north: 23.4, south: -23.4 }

export function toMap(lat: number, lon: number): { x: number; y: number } {
  return { x: lon, y: -lat }
}

export interface MapView { key: string; label: string; box: Box }

/** 画面の枠の縦横比。全体は横長の帯、地域はこれにそろえる（切り替えで枠の高さが滑らかに変わる） */
export const MAP_ASPECT = 16 / 10
export const WORLD_ASPECT = 322 / 96

// 地域ボタン。枠は画面の比率にそろえ、ジャケットはピンの上に立つので北（上）に余白を取る
export const MAP_VIEWS: MapView[] = [
  // 全体: ハワイ〜PNG を横いっぱいに、北緯56度〜南緯40度。上の空はジャケットが立つぶんだけ
  // （ネパール＝北緯28度のジャケットが収まる高さ。それより上に当たるときは支柱を縮めて収める＝WorldMap）
  { key: 'all', label: '全体', box: { x: -162, y: -56, w: 322, h: 96 } },
  { key: 'central', label: '中米・カリブ', box: { x: -110, y: -28, w: 48, h: 30 } },
  { key: 'south', label: '南米', box: { x: -88, y: -17, w: 60.8, h: 38 } },
  { key: 'africa', label: 'アフリカ・中東', box: { x: 0, y: -25, w: 64, h: 40 } },
  { key: 'asia', label: 'アジア・太平洋', box: { x: 54, y: -42, w: 115.2, h: 72 } },
]

export function aspectOf(viewKey: string): number {
  return viewKey === 'all' ? WORLD_ASPECT : MAP_ASPECT
}

/**
 * viewBox を枠（幅 W × 高さ H の px）に `xMidYMid meet` で収めたときの、地図座標 → 画面座標。
 * SVG の上に重ねる HTML（ピンとジャケット）を同じ位置に置くのに使う
 */
export function projector(box: Box, W: number, H: number) {
  const scale = Math.min(W / box.w, H / box.h)
  const ox = (W - box.w * scale) / 2
  const oy = (H - box.h * scale) / 2
  return {
    scale,
    toScreen: (x: number, y: number) => ({ x: ox + (x - box.x) * scale, y: oy + (y - box.y) * scale }),
  }
}

/** 2つの枠の間（t: 0→1）。寄るアニメーションに使う */
export function lerpBox(a: Box, b: Box, t: number): Box {
  const l = (p: number, q: number) => p + (q - p) * t
  return { x: l(a.x, b.x), y: l(a.y, b.y), w: l(a.w, b.w), h: l(a.h, b.h) }
}

/**
 * いくつかの点がすべて入る枠（縦横比は aspect にそろえ、余白を足す）。
 * まとまったジャケットをタップしたときに、そこへ寄るのに使う。寄りすぎないよう幅の下限を持つ
 */
export function fitBox(points: { x: number; y: number }[], aspect = MAP_ASPECT, minW = 14): Box {
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2
  // ジャケットはピンの上に立つので、上側に多めの余白
  let w = Math.max(minW, (Math.max(...xs) - Math.min(...xs)) * 1.6 + 6)
  let h = Math.max((Math.max(...ys) - Math.min(...ys)) * 1.6 + 8, w / aspect)
  w = Math.max(w, h * aspect)
  h = w / aspect
  return { x: cx - w / 2, y: cy - h / 2 - h * 0.1, w, h }
}

export interface PinInput { key: string; x: number; y: number }
export interface PinCluster { keys: string[]; x: number; y: number }

/**
 * 画面上で重なるピンを1つにまとめる（貪欲法・入力順に核を作る）。
 * ジャケットはピンの**上に立つ**ので、距離ではなく「ジャケットの矩形が重なるか」で判定する
 * （横に w、縦に h 以内なら重なる。縦に並んだ国でも下のジャケットが上のピンを隠さない）。
 * 入力は「見せたい順」（杯数の多い順など）に並べておくこと＝まとまりの代表は先頭の国になる。
 * 位置は代表のピンに置く（平均にすると、どの国でもない海の上に立つことがある）
 */
export function clusterPins(pins: PinInput[], w: number, h: number): PinCluster[] {
  const out: PinCluster[] = []
  for (const p of pins) {
    const hit = out.find(c => Math.abs(c.x - p.x) < w && Math.abs(c.y - p.y) < h)
    if (hit) hit.keys.push(p.key)
    else out.push({ keys: [p.key], x: p.x, y: p.y })
  }
  return out
}
