import type { RgbaImage } from './image'

/**
 * Gold diamond frames of the console UI (Room Cards, medallions): found by the "gold-ness" of
 * their outline, (R+G)/2 − B, against just inside and just outside it.
 */
export interface Diamond {
  /** Half-width and half-height at UI scale 1 (2000×1125 capture). */
  halfW: number
  halfH: number
}

/** Mean over the outline (real frames: 40–69). */
export const FRAME_MEAN_MIN = 12
/** Weakest of the four edges: real frames 40–58; half of a bigger diamond has two edges at ~0. */
export const FRAME_EDGE_MIN = 15
/** Coarse score (8 points, nearest pixels, up to 2 px off): real frames still ≥ 13, background ~0. */
export const COARSE_MIN = 6

/** Gold-ness plane per image, computed once: frame searches sample it a lot. */
const goldPlanes = new WeakMap<RgbaImage, Float32Array>()

export function goldPlane(img: RgbaImage): Float32Array {
  let p = goldPlanes.get(img)
  if (!p) {
    p = new Float32Array(img.width * img.height)
    const d = img.data
    for (let i = 0; i < p.length; i++) p[i] = (d[i * 4]! + d[i * 4 + 1]!) / 2 - d[i * 4 + 2]!
    goldPlanes.set(img, p)
  }
  return p
}

export function gold(img: RgbaImage, x: number, y: number, p = goldPlane(img)): number {
  const w = img.width
  const x0 = Math.min(Math.max(Math.floor(x), 0), w - 2)
  const y0 = Math.min(Math.max(Math.floor(y), 0), img.height - 2)
  const fx = Math.min(Math.max(x - x0, 0), 1)
  const fy = Math.min(Math.max(y - y0, 0), 1)
  const o = y0 * w + x0
  return (p[o]! * (1 - fx) + p[o + 1]! * fx) * (1 - fy) + (p[o + w]! * (1 - fx) + p[o + w + 1]! * fx) * fy
}

/**
 * Gold on the diamond outline minus just inside/outside it: the mean over the outline, and the
 * weakest of the four edges (a real frame is gold all round; half of a bigger diamond is not).
 */
export function frameParts(img: RgbaImage, cx: number, cy: number, s: number, shape: Diamond, n = 24): { mean: number; minEdge: number } {
  const p = goldPlane(img)
  const a = shape.halfW * s
  const b = shape.halfH * s
  const corners: Array<[number, number]> = [
    [a, 0],
    [0, b],
    [-a, 0],
    [0, -b],
  ]
  const edges = [0, 0, 0, 0]
  for (let k = 0; k < n; k++) {
    const t = (k / n) * 4
    const e = Math.floor(t)
    const f = t - e
    const [x0, y0] = corners[e]!
    const [x1, y1] = corners[(e + 1) % 4]!
    const px = x0 + (x1 - x0) * f
    const py = y0 + (y1 - y0) * f
    // The frame is a ~2 px line: take the best of three radii so a slightly-off position still finds it.
    const on = Math.max(gold(img, cx + px * 0.96, cy + py * 0.96, p), gold(img, cx + px, cy + py, p), gold(img, cx + px * 1.04, cy + py * 1.04, p))
    const off = (gold(img, cx + px * 0.82, cy + py * 0.82, p) + gold(img, cx + px * 1.18, cy + py * 1.18, p)) / 2
    edges[e]! += on - off
  }
  return { mean: (edges[0]! + edges[1]! + edges[2]! + edges[3]!) / n, minEdge: (Math.min(...edges) * 4) / n }
}

export function frameScore(img: RgbaImage, cx: number, cy: number, s: number, shape: Diamond): number {
  return frameParts(img, cx, cy, s, shape).mean
}

/** Is there a frame of this shape at this point? */
export function frameAt(img: RgbaImage, cx: number, cy: number, s: number, shape: Diamond): boolean {
  const p = frameParts(img, cx, cy, s, shape)
  return p.mean >= FRAME_MEAN_MIN && p.minEdge >= FRAME_EDGE_MIN
}

/** Coarse outline points: the corners and edge midpoints, in half-axes. */
const COARSE_POINTS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0.5, 0.5],
  [0, 1],
  [-0.5, 0.5],
  [-1, 0],
  [-0.5, -0.5],
  [0, -1],
  [0.5, -0.5],
]
/** Per point: three radii on the line, then just inside and just outside it. */
const COARSE_RADII = [0.96, 1, 1.04, 0.82, 1.18]

/**
 * The coarse search samples nearest pixels at offsets fixed per scale, so each is one array read:
 * offsets into the gold plane of a frame centred at a pixel at least (mx, my) from the edges.
 */
export function coarseOffsets(width: number, s: number, shape: Diamond): { offs: Int32Array; mx: number; my: number } {
  const offs = new Int32Array(COARSE_POINTS.length * COARSE_RADII.length)
  let k = 0
  for (const [u, v] of COARSE_POINTS) for (const r of COARSE_RADII) offs[k++] = Math.round(v * shape.halfH * s * r) * width + Math.round(u * shape.halfW * s * r)
  return { offs, mx: Math.ceil(1.18 * shape.halfW * s) + 1, my: Math.ceil(1.18 * shape.halfH * s) + 1 }
}

/** Cheap frame score for the coarse search (8 points, nearest pixels); same scale as `frameParts().mean`. */
export function coarseFrame(p: Float32Array, base: number, offs: Int32Array): number {
  let sum = 0
  for (let k = 0; k < offs.length; k += 5) {
    const a = p[base + offs[k]!]!
    const b = p[base + offs[k + 1]!]!
    const c = p[base + offs[k + 2]!]!
    const on = a > b ? (a > c ? a : c) : b > c ? b : c
    sum += on - (p[base + offs[k + 3]!]! + p[base + offs[k + 4]!]!) * 0.5
  }
  return sum / COARSE_POINTS.length
}
