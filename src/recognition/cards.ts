import type { Dir } from '../domain/types'
import { DIRS } from '../domain/coords'
import { parseCard } from '../domain/cards'
import type { IconTemplate, RgbaImage } from './image'
import type { BoardFit } from './locate'
import { matchIcon } from './console'

/**
 * The six Room Cards on the left of the Temple Console. Each card is a gold diamond frame
 * (half-width 58·s, half-height 51·s, one below the other every 112.4·s). Room cards show
 * the room icon; Path cards show the corridors as gold wall lines, so an exit is a diagonal
 * from the centre that no wall crosses. Measured on a 2000×1125 capture of PoE2 0.5.5.
 */
export type CardGuess =
  | { kind: 'room'; roomId: string; score: number; confidence: number }
  | { kind: 'path'; exits: Dir[]; confidence: number }
  | { kind: 'unknown' }

export interface CardColumn {
  x: number
  y0: number
  step: number
  s: number
}

const HALF_W = 58
const HALF_H = 51
const STEP = 112.4
/** Mean gold on the frame outline minus just inside/outside it, per card. */
export const CARD_FRAME_MIN = 12
/** A gold wall crossing a corridor diagonal (open corridors measure 6–10, walls 40–48). */
const WALL_GOLD = 24
const CARD_HALVES = [0.28, 0.33, 0.38, 0.43, 0.48]
/** Room cards match at 0.83–0.91; the bare corridor drawing of a Path card can reach ~0.6 against some icon. */
const CARD_ROOM_MIN = 0.7

/** Gold-ness plane ((R+G)/2 − B) per image, computed once: frame searches sample it a lot. */
const goldPlanes = new WeakMap<RgbaImage, Float32Array>()

function gold(img: RgbaImage, x: number, y: number): number {
  let p = goldPlanes.get(img)
  if (!p) {
    p = new Float32Array(img.width * img.height)
    const d = img.data
    for (let i = 0; i < p.length; i++) p[i] = (d[i * 4]! + d[i * 4 + 1]!) / 2 - d[i * 4 + 2]!
    goldPlanes.set(img, p)
  }
  const w = img.width
  const x0 = Math.min(Math.max(Math.floor(x), 0), w - 2)
  const y0 = Math.min(Math.max(Math.floor(y), 0), img.height - 2)
  const fx = Math.min(Math.max(x - x0, 0), 1)
  const fy = Math.min(Math.max(y - y0, 0), 1)
  const o = y0 * w + x0
  return (p[o]! * (1 - fx) + p[o + 1]! * fx) * (1 - fy) + (p[o + w]! * (1 - fx) + p[o + w + 1]! * fx) * fy
}

function frameScore(img: RgbaImage, cx: number, cy: number, s: number, n = 24): number {
  const a = HALF_W * s
  const b = HALF_H * s
  const corners: Array<[number, number]> = [
    [a, 0],
    [0, b],
    [-a, 0],
    [0, -b],
  ]
  let on = 0
  let off = 0
  for (let k = 0; k < n; k++) {
    const t = (k / n) * 4
    const e = Math.floor(t)
    const f = t - e
    const [x0, y0] = corners[e]!
    const [x1, y1] = corners[(e + 1) % 4]!
    const px = x0 + (x1 - x0) * f
    const py = y0 + (y1 - y0) * f
    // The frame is a ~2 px line: take the best of three radii so a slightly-off position still finds it.
    on += Math.max(gold(img, cx + px * 0.96, cy + py * 0.96), gold(img, cx + px, cy + py), gold(img, cx + px * 1.04, cy + py * 1.04))
    off += gold(img, cx + px * 0.82, cy + py * 0.82) + gold(img, cx + px * 1.18, cy + py * 1.18)
  }
  return on / n - off / (2 * n)
}

function columnScore(img: RgbaImage, x: number, y0: number, s: number, n = 24, cards: readonly number[] = [0, 1, 2, 3, 4, 5]): number {
  let sum = 0
  for (const i of cards) sum += frameScore(img, x, y0 + i * STEP * s, s, n)
  return sum / cards.length
}

function fitsColumn(img: RgbaImage, x: number, y: number, s: number): boolean {
  return x - 62 * s >= 0 && x + 62 * s <= img.width && y - 56 * s >= 0 && y + 5 * STEP * s + 56 * s <= img.height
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
 * Screenshot without a board (e.g. cropped to the card panel): the column is searched everywhere,
 * at scales where it fills at least ~45 % of the image height (a deliberate crop of the panel).
 */
function searchAnywhere(img: RgbaImage): CardColumn | null {
  const span = 5 * STEP + 2 * 51
  const sMax = img.height / span
  // Coarse: three cards, few outline points; the best few are then scored in full and polished.
  const top: Array<{ x: number; y: number; s: number; score: number }> = []
  for (let s = 0.45 * sMax; s <= sMax; s *= 1.04) {
    for (let y = 56 * s; y + 5 * STEP * s + 56 * s <= img.height; y += 4 * s) {
      for (let x = 62 * s; x + 62 * s <= img.width; x += 4 * s) {
        const score = columnScore(img, x, y, s, 8, [0, 2, 5])
        if (top.length < 6 || score > top[top.length - 1]!.score) {
          top.push({ x, y, s, score })
          top.sort((p, q) => q.score - p.score)
          if (top.length > 6) top.pop()
        }
      }
    }
  }
  let best: { x: number; y: number; s: number; score: number } | null = null
  for (const c of top) {
    for (const ds of [0.98, 1, 1.02]) {
      const s = c.s * ds
      const p = polish(img, { x: c.x, y: c.y, score: columnScore(img, c.x, c.y, s) }, s)
      if (!best || p.score > best.score) best = { ...p, s }
    }
  }
  // Fine scale: an error of 1 % already shifts the sixth card by ~5 px.
  if (best) {
    const base = best
    for (let k = -5; k <= 5; k++) {
      const s = base.s * (1 + k * 0.004)
      const p = polish(img, { x: base.x, y: base.y, score: columnScore(img, base.x, base.y, s) }, s)
      if (p.score > best.score) best = { ...p, s }
    }
  }
  return best && best.score >= CARD_FRAME_MIN ? { x: best.x, y0: best.y, step: STEP * best.s, s: best.s } : null
}

/**
 * Finds the card column. The start point comes from the board (16:9 layout: 705·s left and
 * 280.5·s above E5) or, without a board, from a full-screen capture; the panel hugs the left
 * screen edge, so the search runs wide horizontally.
 */
export function locateCards(img: RgbaImage, fit: BoardFit | null): CardColumn | null {
  // Without a board, the full-screen layout only makes sense on a full-screen (16:9) capture.
  if (!fit && Math.abs(img.width / img.height - 16 / 9) > 0.03) return searchAnywhere(img)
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
  if (best) {
    best = polish(img, best, s)
    if (best.score >= CARD_FRAME_MIN) return { x: best.x, y0: best.y, step: STEP * s, s }
  }
  // With a board on the screenshot the panel is simply not there; without one, it may be a crop of the panel.
  return fit ? null : searchAnywhere(img)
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

/** Reads the six cards; slots whose frame is missing (fewer cards offered) come back as unknown. */
export function readCards(img: RgbaImage, col: CardColumn, templates: readonly IconTemplate[]): CardGuess[] {
  const unit = 71 * col.s
  const out: CardGuess[] = []
  for (let i = 0; i < 6; i++) {
    const cx = col.x
    const cy = col.y0 + i * col.step
    if (frameScore(img, cx, cy, col.s) < CARD_FRAME_MIN) {
      out.push({ kind: 'unknown' })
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
