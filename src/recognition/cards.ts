import type { Dir } from '../domain/types'
import { DIRS } from '../domain/coords'
import { parseCard } from '../domain/cards'
import { type IconTemplate, type RgbaImage, sample } from './image'
import type { BoardFit } from './locate'
import { ROOM_MIN, matchIcon } from './console'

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

function gold(img: RgbaImage, x: number, y: number): number {
  return (sample(img, x, y, 0) + sample(img, x, y, 1)) / 2 - sample(img, x, y, 2)
}

function frameScore(img: RgbaImage, cx: number, cy: number, s: number): number {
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
  const n = 24
  for (let k = 0; k < n; k++) {
    const t = (k / n) * 4
    const e = Math.floor(t)
    const f = t - e
    const [x0, y0] = corners[e]!
    const [x1, y1] = corners[(e + 1) % 4]!
    const px = x0 + (x1 - x0) * f
    const py = y0 + (y1 - y0) * f
    on += gold(img, cx + px, cy + py)
    off += gold(img, cx + px * 0.86, cy + py * 0.86) + gold(img, cx + px * 1.14, cy + py * 1.14)
  }
  return on / n - off / (2 * n)
}

function columnScore(img: RgbaImage, x: number, y0: number, s: number): number {
  let sum = 0
  for (let i = 0; i < 6; i++) sum += frameScore(img, x, y0 + i * STEP * s, s)
  return sum / 6
}

/**
 * Finds the card column. The start point comes from the board (16:9 layout: 705·s left and
 * 280.5·s above E5) or, without a board, from a full-screen capture; the panel hugs the left
 * screen edge, so the search runs wide horizontally.
 */
export function locateCards(img: RgbaImage, fit: BoardFit | null): CardColumn | null {
  const s = fit ? fit.s : img.height / 1125
  const gx = fit ? fit.cx - 705 * s : 295 * s
  const gy = fit ? fit.cy - 280.5 * s : 264.5 * s
  const fits = (x: number, y: number) => x - 62 * s >= 0 && x + 62 * s <= img.width && y - 56 * s >= 0 && y + 5 * STEP * s + 56 * s <= img.height
  let best: { x: number; y: number; score: number } | null = null
  for (let x = gx - 420 * s; x <= gx + 140 * s; x += 2 * s) {
    for (let y = gy - 30 * s; y <= gy + 30 * s; y += 2 * s) {
      if (!fits(x, y)) continue
      const score = columnScore(img, x, y, s)
      if (!best || score > best.score) best = { x, y, score }
    }
  }
  if (!best) return null
  const coarse = best
  for (let dy = -2; dy <= 2; dy += 0.5) {
    for (let dx = -2; dx <= 2; dx += 0.5) {
      const x = coarse.x + dx * s
      const y = coarse.y + dy * s
      if (!fits(x, y)) continue
      const score = columnScore(img, x, y, s)
      if (score > best.score) best = { x, y, score }
    }
  }
  return best.score >= CARD_FRAME_MIN ? { x: best.x, y0: best.y, step: STEP * s, s } : null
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
    if (best && best.score >= ROOM_MIN) {
      const margin = best.score - (matches[1]?.score ?? 0)
      out.push({ kind: 'room', roomId: best.id, score: best.score, confidence: Math.max(0, Math.min(1, Math.min((best.score - ROOM_MIN) / 0.15, margin / 0.12))) })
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
