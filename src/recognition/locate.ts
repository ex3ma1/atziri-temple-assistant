import type { RgbaImage } from './image'
import { FRAME_VALUES_B64, framePoints } from './frameTemplate'

/**
 * Finds the 9×9 board on a screenshot of any size or crop. The camera is fixed, so the lattice
 * direction and squash are known (one step east = (54, 46)·s, north = (54, −46)·s); only the scale s
 * and the centre of E5 vary. The board's stone frame is static game art, so it is matched as a
 * template (normalised cross-correlation) over scales and positions. Tile borders are too faint
 * on compressed captures to fit a lattice to them.
 */
export interface BoardFit {
  cx: number
  cy: number
  s: number
  /** Correlation with the frame template (−1…1). */
  score: number
}

const POINTS = framePoints()
const TEMPLATE: Float32Array = (() => {
  const bin = atob(FRAME_VALUES_B64)
  const v = Float32Array.from(bin, (ch) => ch.charCodeAt(0))
  let mean = 0
  for (const x of v) mean += x
  mean /= v.length
  let len = 0
  for (let i = 0; i < v.length; i++) {
    v[i] = v[i]! - mean
    len += v[i]! * v[i]!
  }
  len = Math.sqrt(len)
  for (let i = 0; i < v.length; i++) v[i] = v[i]! / len
  return v
})()
/** Every 4th ring point for the coarse search. */
const COARSE = POINTS.map((_, i) => i).filter((i) => i % 4 === 0)
const ALL = POINTS.map((_, i) => i)

interface Lum {
  w: number
  h: number
  /** Screenshot px per sample. */
  k: number
  v: Float32Array
}

function downsample(img: RgbaImage): Lum {
  const k = Math.max(1, Math.round(Math.max(img.width, img.height) / 900))
  const w = Math.floor(img.width / k)
  const h = Math.floor(img.height / k)
  const v = new Float32Array(w * h)
  const d = img.data
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let j = 0; j < k; j++) {
        let o = ((y * k + j) * img.width + x * k) * 4
        for (let i = 0; i < k; i++, o += 4) sum += 0.299 * d[o]! + 0.587 * d[o + 1]! + 0.114 * d[o + 2]!
      }
      v[y * w + x] = sum / (k * k)
    }
  }
  return { w, h, k, v }
}

/** Correlation of the frame template placed at (cx, cy) with scale s; points off the image are skipped. */
function correlate(L: Lum, cx: number, cy: number, s: number, idx: readonly number[]): number {
  const a = (54 * s) / L.k
  const b = (46 * s) / L.k
  const ox = cx / L.k
  const oy = cy / L.k
  let n = 0
  let sum = 0
  let sum2 = 0
  let dot = 0
  let tsum = 0
  let tsum2 = 0
  for (const i of idx) {
    const [u, v] = POINTS[i]!
    const x = ox + a * (u + v)
    const y = oy + b * (u - v)
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    if (x0 < 0 || y0 < 0 || x0 >= L.w - 1 || y0 >= L.h - 1) continue
    const fx = x - x0
    const fy = y - y0
    const o = y0 * L.w + x0
    const p = (L.v[o]! * (1 - fx) + L.v[o + 1]! * fx) * (1 - fy) + (L.v[o + L.w]! * (1 - fx) + L.v[o + L.w + 1]! * fx) * fy
    const t = TEMPLATE[i]!
    n++
    sum += p
    sum2 += p * p
    dot += p * t
    tsum += t
    tsum2 += t * t
  }
  if (n < idx.length * 0.6) return -1
  const pv = sum2 - (sum * sum) / n
  const tv = tsum2 - (tsum * tsum) / n
  if (pv < 1e-6 || tv < 1e-9) return -1
  return (dot - (sum * tsum) / n) / Math.sqrt(pv * tv)
}

/**
 * Best placement of the board frame; null when the image cannot hold a board. `scale`: the UI scale
 * when already known (the Room Cards panel is drawn at the same scale) — only ±3 % is then searched.
 */
export function locateBoard(img: RgbaImage, scale?: number): BoardFit | null {
  const W = img.width
  const H = img.height
  // The tiles span 972·s × 828·s px (the frame a little more); the board is assumed mostly visible and ≥ 30 % of the height.
  const sMax = Math.min((1.05 * H) / 828, (1.05 * W) / 972)
  const sMin = scale ? scale * 0.97 : Math.min(sMax, (0.3 * H) / 828)
  const sTop = scale ? Math.min(sMax, scale * 1.03) : sMax
  if (sMin > sTop * 1.0001) return null
  const L = downsample(img)
  const top: BoardFit[] = []
  for (let s = sMin; s <= sTop * 1.0001; s *= 1.03) {
    const stepX = 0.25 * 54 * s
    const stepY = 0.25 * 46 * s
    for (let cy = 380 * s; cy <= H - 380 * s; cy += stepY) {
      for (let cx = 450 * s; cx <= W - 450 * s; cx += stepX) {
        const score = correlate(L, cx, cy, s, COARSE)
        if (top.length < 5 || score > top[top.length - 1]!.score) {
          top.push({ cx, cy, s, score })
          top.sort((p, q) => q.score - p.score)
          if (top.length > 5) top.pop()
        }
      }
    }
  }
  // Refine the best few: scale ±3 %, centre ±0.3 cell, all ring points.
  let best: BoardFit | null = null
  for (const c of top) {
    for (let ds = -6; ds <= 6; ds++) {
      const s = c.s * (1 + ds * 0.005)
      for (let dy = -6; dy <= 6; dy++) {
        for (let dx = -6; dx <= 6; dx++) {
          const cx = c.cx + dx * 0.05 * 54 * s
          const cy = c.cy + dy * 0.05 * 46 * s
          const score = correlate(L, cx, cy, s, ALL)
          if (!best || score > best.score) best = { cx, cy, s, score }
        }
      }
    }
  }
  return best
}
