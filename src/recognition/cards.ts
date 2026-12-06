import type { Dir } from '../domain/types'
import { DIRS } from '../domain/coords'
import { parseCard } from '../domain/cards'
import type { IconTemplate, RgbaImage } from './image'
import type { BoardFit } from './locate'
import { matchIcon } from './console'

/**
 * The Room Cards (up to six) on the left of the Temple Console. Each card is a gold diamond frame
 * (half-width 58·s, half-height 51·s, one below the other every 112.4·s). Room cards show
 * the room icon; Path cards show the corridors as gold wall lines, so an exit is a diagonal
 * from the centre that no wall crosses. Measured on a 2000×1125 capture of PoE2 0.5.5.
 */
export type CardGuess =
  | { kind: 'room'; roomId: string; score: number; confidence: number }
  | { kind: 'path'; exits: Dir[]; confidence: number }
  /** A card is there but could not be read. */
  | { kind: 'unknown' }
  /** No card in this slot (fewer than six offered, or outside the screenshot). */
  | { kind: 'none' }

export interface CardColumn {
  x: number
  y0: number
  step: number
  s: number
}

const HALF_W = 58
const HALF_H = 51
const STEP = 112.4
/** Mean gold on the frame outline minus just inside/outside it, per card (real cards: 43–54). */
export const CARD_FRAME_MIN = 12
/** Coarse search (8 outline points, up to 2 px off): real cards still score ≥ 13, background ~0. */
const COARSE_MIN = 6
/** Weakest edge of a frame: real cards 40–48; half of a bigger diamond has two edges at ~0. */
const EDGE_MIN = 15
/** A gold wall crossing a corridor diagonal (open corridors measure 6–10, walls 40–48). */
const WALL_GOLD = 24
const CARD_HALVES = [0.28, 0.33, 0.38, 0.43, 0.48]
/** Room cards match at 0.83–0.91; the bare corridor drawing of a Path card can reach ~0.6 against some icon. */
const CARD_ROOM_MIN = 0.7

/** Gold-ness plane ((R+G)/2 − B) per image, computed once: frame searches sample it a lot. */
const goldPlanes = new WeakMap<RgbaImage, Float32Array>()

function goldPlane(img: RgbaImage): Float32Array {
  let p = goldPlanes.get(img)
  if (!p) {
    p = new Float32Array(img.width * img.height)
    const d = img.data
    for (let i = 0; i < p.length; i++) p[i] = (d[i * 4]! + d[i * 4 + 1]!) / 2 - d[i * 4 + 2]!
    goldPlanes.set(img, p)
  }
  return p
}

function gold(img: RgbaImage, x: number, y: number, p = goldPlane(img)): number {
  const w = img.width
  const x0 = Math.min(Math.max(Math.floor(x), 0), w - 2)
  const y0 = Math.min(Math.max(Math.floor(y), 0), img.height - 2)
  const fx = Math.min(Math.max(x - x0, 0), 1)
  const fy = Math.min(Math.max(y - y0, 0), 1)
  const o = y0 * w + x0
  return (p[o]! * (1 - fx) + p[o + 1]! * fx) * (1 - fy) + (p[o + w]! * (1 - fx) + p[o + w + 1]! * fx) * fy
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
function coarseOffsets(width: number, s: number): { offs: Int32Array; mx: number; my: number } {
  const offs = new Int32Array(COARSE_POINTS.length * COARSE_RADII.length)
  let k = 0
  for (const [u, v] of COARSE_POINTS) for (const r of COARSE_RADII) offs[k++] = Math.round(v * HALF_H * s * r) * width + Math.round(u * HALF_W * s * r)
  return { offs, mx: Math.ceil(1.18 * HALF_W * s) + 1, my: Math.ceil(1.18 * HALF_H * s) + 1 }
}

/** Cheap frame score for the coarse search (8 points, nearest pixels); same scale as `frameParts().mean`. */
function coarseFrame(p: Float32Array, base: number, offs: Int32Array): number {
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

/**
 * Gold on the diamond outline minus just inside/outside it: the mean over the outline, and the
 * weakest of the four edges (a real frame is gold all round; half of a bigger diamond is not).
 */
export function frameParts(img: RgbaImage, cx: number, cy: number, s: number, n = 24): { mean: number; minEdge: number } {
  const p = goldPlane(img)
  const a = HALF_W * s
  const b = HALF_H * s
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

function frameScore(img: RgbaImage, cx: number, cy: number, s: number): number {
  return frameParts(img, cx, cy, s).mean
}

/** Is there a card frame at this slot? */
function frameAt(img: RgbaImage, cx: number, cy: number, s: number): boolean {
  const p = frameParts(img, cx, cy, s)
  return p.mean >= CARD_FRAME_MIN && p.minEdge >= EDGE_MIN
}

/** Does card slot i of a column at (x, y0) lie inside the image? */
function slotInside(img: RgbaImage, x: number, y0: number, s: number, i: number): boolean {
  const y = y0 + i * STEP * s
  return x - 62 * s >= 0 && x + 62 * s <= img.width && y - 56 * s >= 0 && y + 56 * s <= img.height
}

/**
 * Column score = Σ frame scores of the slots inside the image / number of slots checked. The console
 * may offer fewer than six cards and a crop may end after the last one: missing frames add ~0.
 */
function columnScore(img: RgbaImage, x: number, y0: number, s: number): number {
  let sum = 0
  for (let i = 0; i < 6; i++) if (slotInside(img, x, y0, s, i)) sum += Math.max(0, frameScore(img, x, y0 + i * STEP * s, s))
  return sum / 6
}

/** The first card must be on the image; the rest may be cut off. */
function fitsColumn(img: RgbaImage, x: number, y: number, s: number): boolean {
  return slotInside(img, x, y, s, 0)
}

/**
 * Cards in a row from the first slot, up to the first missing frame. The panel lists the cards one
 * below the other without gaps; other diamond frames (the Medallions panel) do not line up like that.
 */
function cardsInARow(img: RgbaImage, col: { x: number; y: number; s: number }): number {
  let k = 0
  while (k < 6 && slotInside(img, col.x, col.y, col.s, k) && frameAt(img, col.x, col.y + k * STEP * col.s, col.s)) k++
  return k
}

/** Sub-pixel polish of a coarse column position. */
function polish(img: RgbaImage, start: { x: number; y: number; score: number }, s: number) {
  let best = start
  for (let dy = -2; dy <= 2; dy += 0.5) {
    for (let dx = -2; dx <= 2; dx += 0.5) {
      const x = start.x + dx * s
      const y = start.y + dy * s
      if (!fitsColumn(img, x, y, s)) continue
      const score = columnScore(img, x, y, s)
      if (score > best.score) best = { x, y, score }
    }
  }
  return best
}

/**
 * A screenshot without a known layout (e.g. cropped to the card panel): the column is searched
 * everywhere, at scales where it fills at least ~45 % of the image height (a deliberate crop of the
 * panel). At least two cards in a row are required, so a lone diamond frame is not taken for a hand.
 */
export function findCardColumn(img: RgbaImage): CardColumn | null {
  // From six cards filling 45 % of the height to three cards filling all of it.
  const sMin = (0.45 * img.height) / (5 * STEP + 2 * 51)
  const sMax = img.height / (2 * STEP + 2 * 51)
  type Place = { x: number; y: number; s: number; score: number }
  const same = (p: Place, q: Place) => Math.abs(p.s / q.s - 1) < 0.1 && Math.abs(p.x - q.x) < 30 * q.s && Math.abs(p.y - q.y) < 30 * q.s
  // Coarse: three cards, few outline points; the best few distinct places are then scored in full.
  const plane = goldPlane(img)
  const W = img.width
  const top: Place[] = []
  for (let s = sMin; s <= sMax; s *= 1.04) {
    const { offs, mx, my } = coarseOffsets(W, s)
    const yEnd = img.height - 1 - my
    for (let y = my; y <= yEnd; y += 4 * s) {
      const yi = Math.round(y)
      for (let x = mx; x <= W - 1 - mx; x += 4 * s) {
        const xi = Math.round(x)
        // Most positions are background: the first card's frame decides whether the rest is scored.
        const f0 = coarseFrame(plane, yi * W + xi, offs)
        if (f0 < COARSE_MIN) continue
        let sum = f0
        for (let i = 1; i <= 2; i++) {
          const yc = Math.round(y + i * STEP * s)
          if (yc <= yEnd) sum += Math.max(0, coarseFrame(plane, yc * W + xi, offs))
        }
        const p = { x: xi, y: yi, s, score: sum / 3 }
        if (top.length === 6 && p.score <= top[5]!.score) continue
        const i = top.findIndex((q) => same(p, q))
        if (i >= 0 && top[i]!.score >= p.score) continue
        if (i >= 0) top.splice(i, 1)
        top.push(p)
        top.sort((a, b) => b.score - a.score)
        if (top.length > 6) top.pop()
      }
    }
  }
  let best: Place | null = null
  for (const c of top) {
    let r: Place = c
    for (const ds of [0.98, 1, 1.02]) {
      const s = c.s * ds
      const p = polish(img, { x: c.x, y: c.y, score: columnScore(img, c.x, c.y, s) }, s)
      if (r === c || p.score > r.score) r = { ...p, s }
    }
    // Fine scale: an error of 1 % already shifts the sixth card by ~5 px.
    const base = r
    for (let k = -5; k <= 5; k++) {
      const s = base.s * (1 + k * 0.004)
      const p = polish(img, { x: base.x, y: base.y, score: columnScore(img, base.x, base.y, s) }, s)
      if (p.score > r.score) r = { ...p, s }
    }
    if (cardsInARow(img, r) >= 2 && (!best || r.score > best.score)) best = r
  }
  return best ? { x: best.x, y0: best.y, step: STEP * best.s, s: best.s } : null
}

/**
 * Finds the card column where the console layout puts it: next to the found board (16:9 layout:
 * 705·s left and 280.5·s above E5) or, without a board, on a full-screen 16:9 capture. The panel
 * hugs the left screen edge, so the search runs wide horizontally. Other crops: `findCardColumn`.
 */
export function locateCards(img: RgbaImage, fit: BoardFit | null): CardColumn | null {
  if (!fit && Math.abs(img.width / img.height - 16 / 9) > 0.03) return null
  const s = fit ? fit.s : img.height / 1125
  const gx = fit ? fit.cx - 705 * s : 295 * s
  const gy = fit ? fit.cy - 280.5 * s : 264.5 * s
  let best: { x: number; y: number; score: number } | null = null
  for (let x = gx - 420 * s; x <= gx + 140 * s; x += 2 * s) {
    for (let y = gy - 30 * s; y <= gy + 30 * s; y += 2 * s) {
      if (!fitsColumn(img, x, y, s)) continue
      const score = columnScore(img, x, y, s)
      if (!best || score > best.score) best = { x, y, score }
    }
  }
  if (!best) return null
  best = polish(img, best, s)
  return cardsInARow(img, { ...best, s }) >= 1 ? { x: best.x, y0: best.y, step: STEP * s, s } : null
}

/** Exits of a Path card: diagonals from the centre to the edge midpoints that no gold wall crosses. */
function pathExits(img: RgbaImage, cx: number, cy: number, s: number): { exits: Dir[]; margin: number } {
  const axes: Record<Dir, [number, number]> = {
    N: [HALF_W / 2, -HALF_H / 2],
    E: [HALF_W / 2, HALF_H / 2],
    S: [-HALF_W / 2, HALF_H / 2],
    W: [-HALF_W / 2, -HALF_H / 2],
  }
  const exits: Dir[] = []
  let margin = Infinity
  for (const d of DIRS) {
    const [vx, vy] = axes[d]
    let wall = 0
    for (let f = 0.2; f <= 0.86; f += 0.04) {
      for (const o of [-1.5, 0, 1.5]) {
        // Offset across the diagonal to catch thin lines.
        const g = gold(img, cx + (f * vx + o * 0.7) * s, cy + (f * vy + o * 0.7) * s)
        if (g > wall) wall = g
      }
    }
    if (wall < WALL_GOLD) exits.push(d)
    margin = Math.min(margin, Math.abs(wall - WALL_GOLD))
  }
  return { exits, margin }
}

/** Reads the six slots; a slot without a frame (fewer cards, or cut off the screenshot) comes back as 'none'. */
export function readCards(img: RgbaImage, col: CardColumn, templates: readonly IconTemplate[]): CardGuess[] {
  const unit = 71 * col.s
  const out: CardGuess[] = []
  for (let i = 0; i < 6; i++) {
    const cx = col.x
    const cy = col.y0 + i * col.step
    if (!slotInside(img, col.x, col.y0, col.s, i) || !frameAt(img, cx, cy, col.s)) {
      out.push({ kind: 'none' })
      continue
    }
    // Only templates that can be a card (regular and restricted rooms).
    const matches = matchIcon(img, cx, cy, CARD_HALVES, templates.filter((t) => parseCard(t.id) !== null), unit)
    const best = matches[0]
    if (best && best.score >= CARD_ROOM_MIN) {
      const margin = best.score - (matches[1]?.score ?? 0)
      out.push({ kind: 'room', roomId: best.id, score: best.score, confidence: Math.max(0, Math.min(1, Math.min((best.score - CARD_ROOM_MIN) / 0.12, margin / 0.12))) })
      continue
    }
    const { exits, margin } = pathExits(img, cx, cy, col.s)
    out.push(exits.length >= 2 ? { kind: 'path', exits, confidence: Math.max(0, Math.min(1, margin / 12)) } : { kind: 'unknown' })
  }
  return out
}

/** Card codes for the hand (unknown slots are left out). */
export function cardCodes(cards: readonly CardGuess[]): string[] {
  return cards.flatMap((c) => (c.kind === 'room' ? [c.roomId] : c.kind === 'path' ? [`path:${c.exits.join('')}`] : []))
}
