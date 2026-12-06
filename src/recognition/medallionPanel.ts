import { parseCard } from '../domain/cards'
import { UROMOTI, addMedallion } from '../domain/medallions'
import { type IconTemplate, type RgbaImage, circleMask, templateFromValues } from './image'
import type { BoardFit } from './locate'
import { TEMPLATE_K, matchIcon } from './console'
import { COARSE_MIN, type Diamond, coarseFrame, coarseOffsets, frameAt, frameScore, goldPlane } from './frames'

/**
 * The Medallions panel on the right of the Temple Console: up to six medallions, each a gold
 * diamond (half-axes 42.5×35·s) on a pedestal, in two columns × three rows every 112.5·s; the game
 * fills the right column top-down first. Uromoti's Medallion shows the icon of the room it adds,
 * Quipolatl's an upward arrow. Measured on a 2000×1125 capture of PoE2 0.5.5.
 */
export type MedallionGuess =
  /** `key` as stored in TempleState.medallions ("uromoti:garrison", "quipolatl"). */
  | { kind: 'medallion'; key: string; score: number; confidence: number }
  /** A medallion is there but its icon is not one the app knows. */
  | { kind: 'unknown' }
  /** Empty slot (or outside the screenshot). */
  | { kind: 'none' }

export interface MedallionGrid {
  /** Centre of the top slot of the right column. */
  x: number
  y: number
  s: number
}

export const MEDALLION_DIAMOND: Diamond = { halfW: 42.5, halfH: 35 }
const STEP = 112.5
/** Top slot of the right column relative to E5, 16:9 layout, at board scale. */
const FROM_E5: readonly [number, number] = [937.5, 26]
/** Room icons on medallions match at 0.93–0.97; the arrow reaches ~0.66 against room icons. */
const MEDALLION_MIN = 0.8
/** Icon window half-sizes as a fraction of 71·s (room icons on medallions: 0.3). */
const ICON_HALVES = [0.27, 0.3, 0.33]
/** The icon sits ≈ 3.5·s left of and 1·s above the diamond's centre; the icon search looks 8·s up from here. */
const ICON_SHIFT: readonly [number, number] = [-3, 4]

const QUIPOLATL_ID = 'medallion:quipolatl'
/** Quipolatl's arrow, 20×20 luma samples over ±0.3·71 px, cut from an in-game capture (2000×1125, 0.5.5). */
const QUIPOLATL_LUMA_B64 =
  'ERRonGc3OlJQS0RCPDk5SE9ldo0ZiIl0PTlHTEVLTDY+PjlCPjU0VXuWVDQ1REJGTUw8bDhFQkc6KykoekYrLjc7PE1QRH3sikBNTD4rKy1IKygwNTk+UE1h6+rkbkdTPTIxKistMy8yQUhSSdbn3drbU1BJOzUuLy45Oj9DTT7E5NzX0OTBRFJAPDo/OkE+Q009nObU29HH2OWkPU9EOzM3QT9GQXre1snPy8TS0uKBQEg6MDY9Pjde2NjAwsTGwsC71t5jNj0tMjo7MKafbUWRwLy4jkdqlbMsNywvNDMnLzdNQ4mwp62FRE8zNiY3LCkxMTFBRE9Bdp2VmndFUEpDNjMoKC0uMTg7SDZkgoSCZTxMQTkwLTAuLSooLTY9K05jZGVNMD0/MSktLS0wJyMpLTEqPEhMSz0vNTYzISc0Li4pJiQmMCwxOjw7ODM9LS4jJ1w8Mi8iJisxKywzLzc9MzwvLSEpbWBAKiYyKyopLjIrLzUzNjA2IyoiYm1CJzMxLCoxNCcsMTA4MzwwUA=='

let medallionTemplates: IconTemplate[] | null = null

function ownTemplates(): IconTemplate[] {
  if (!medallionTemplates) {
    const values = Float32Array.from(atob(QUIPOLATL_LUMA_B64), (ch) => ch.charCodeAt(0))
    const t = templateFromValues(QUIPOLATL_ID, values, TEMPLATE_K, circleMask(TEMPLATE_K))
    medallionTemplates = t ? [t] : []
  }
  return medallionTemplates
}

/** Slot i: right column rows 0–2, then left column rows 0–2. */
export function slotCentre(g: MedallionGrid, i: number): [number, number] {
  return [g.x - (i < 3 ? 0 : STEP * g.s), g.y + (i % 3) * STEP * g.s]
}

function slotInside(img: RgbaImage, g: MedallionGrid, i: number): boolean {
  const [x, y] = slotCentre(g, i)
  return x - 46 * g.s >= 0 && x + 46 * g.s <= img.width && y - 39 * g.s >= 0 && y + 39 * g.s <= img.height
}

/** Σ frame scores of the slots inside the image / 6: empty slots add ~0, so fuller panels score higher. */
function gridScore(img: RgbaImage, g: MedallionGrid): number {
  let sum = 0
  for (let i = 0; i < 6; i++) {
    if (!slotInside(img, g, i)) continue
    const [x, y] = slotCentre(g, i)
    sum += Math.max(0, frameScore(img, x, y, g.s, MEDALLION_DIAMOND))
  }
  return sum / 6
}

function present(img: RgbaImage, g: MedallionGrid, i: number): boolean {
  if (!slotInside(img, g, i)) return false
  const [x, y] = slotCentre(g, i)
  return frameAt(img, x, y, g.s, MEDALLION_DIAMOND)
}

/** Sub-pixel polish of a grid position at a fixed scale. */
function polish(img: RgbaImage, start: MedallionGrid & { score: number }): MedallionGrid & { score: number } {
  let best = start
  for (let dy = -2; dy <= 2; dy += 0.5) {
    for (let dx = -2; dx <= 2; dx += 0.5) {
      const g = { x: start.x + dx * start.s, y: start.y + dy * start.s, s: start.s }
      if (!slotInside(img, g, 0)) continue
      const score = gridScore(img, g)
      if (score > best.score) best = { ...g, score }
    }
  }
  return best
}

/**
 * The panel where the console layout puts it: next to the found board (16:9 layout) or, without
 * a board, on a full-screen 16:9 capture. It hugs the right screen edge, so the search runs wide.
 */
export function locateMedallions(img: RgbaImage, fit: BoardFit | null): MedallionGrid | null {
  if (!fit && Math.abs(img.width / img.height - 16 / 9) > 0.03) return null
  const s = fit ? fit.s : img.height / 1125
  const gx = (fit ? fit.cx : img.width / 2) + FROM_E5[0] * s
  const gy = (fit ? fit.cy : 545 * s) + FROM_E5[1] * s
  let best: (MedallionGrid & { score: number }) | null = null
  for (let x = gx - 140 * s; x <= gx + 420 * s; x += 2 * s) {
    for (let y = gy - 30 * s; y <= gy + 30 * s; y += 2 * s) {
      const g = { x, y, s }
      if (!slotInside(img, g, 0)) continue
      const score = gridScore(img, g)
      if (!best || score > best.score) best = { ...g, score }
    }
  }
  if (!best) return null
  const g = polish(img, best)
  return [0, 1, 2, 3, 4, 5].some((i) => present(img, g, i)) ? { x: g.x, y: g.y, s: g.s } : null
}

/**
 * A screenshot of just the panel: searched everywhere, at scales from the three rows filling 35 %
 * of the height to one tile filling the image. The top slot of the right column (always filled
 * first) must hold a medallion. Card crops are excluded by the caller.
 */
export function findMedallionGrid(img: RgbaImage): MedallionGrid | null {
  const sMin = (0.35 * img.height) / (2 * STEP + 2 * MEDALLION_DIAMOND.halfH)
  const sMax = Math.min(img.width, img.height) / 100
  type Place = MedallionGrid & { score: number }
  const same = (p: Place, q: Place) => Math.abs(p.s / q.s - 1) < 0.1 && Math.abs(p.x - q.x) < 30 * q.s && Math.abs(p.y - q.y) < 30 * q.s
  const plane = goldPlane(img)
  const W = img.width
  const top: Place[] = []
  for (let s = sMin; s <= sMax; s *= 1.04) {
    const { offs, mx, my } = coarseOffsets(W, s, MEDALLION_DIAMOND)
    const yEnd = img.height - 1 - my
    const step = STEP * s
    for (let y = my; y <= yEnd; y += 4 * s) {
      const yi = Math.round(y)
      for (let x = mx; x <= W - 1 - mx; x += 4 * s) {
        const xi = Math.round(x)
        const f0 = coarseFrame(plane, yi * W + xi, offs)
        if (f0 < COARSE_MIN) continue
        let sum = f0
        for (let i = 1; i < 6; i++) {
          const sx = Math.round(x - (i < 3 ? 0 : step))
          const sy = Math.round(y + (i % 3) * step)
          if (sx >= mx && sy <= yEnd) sum += Math.max(0, coarseFrame(plane, sy * W + sx, offs))
        }
        const p = { x: xi, y: yi, s, score: sum / 6 }
        if (top.length === 6 && p.score <= top[5]!.score) continue
        const k = top.findIndex((q) => same(p, q))
        if (k >= 0 && top[k]!.score >= p.score) continue
        if (k >= 0) top.splice(k, 1)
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
      const g = { x: c.x, y: c.y, s: c.s * ds }
      const p = polish(img, { ...g, score: gridScore(img, g) })
      if (r === c || p.score > r.score) r = p
    }
    const base = r
    for (let k = -5; k <= 5; k++) {
      const g = { x: base.x, y: base.y, s: base.s * (1 + k * 0.004) }
      const p = polish(img, { ...g, score: gridScore(img, g) })
      if (p.score > r.score) r = p
    }
    if (present(img, r, 0) && (!best || r.score > best.score)) best = r
  }
  return best ? { x: best.x, y: best.y, s: best.s } : null
}

/** Reads the six slots: the room of an Uromoti's Medallion by its icon, Quipolatl's by its arrow. */
export function readMedallions(img: RgbaImage, g: MedallionGrid, templates: readonly IconTemplate[]): MedallionGuess[] {
  const pool = [...templates.filter((t) => parseCard(t.id)?.type === 'room'), ...ownTemplates()]
  return Array.from({ length: 6 }, (_, i): MedallionGuess => {
    if (!present(img, g, i)) return { kind: 'none' }
    const [x, y] = slotCentre(g, i)
    const matches = matchIcon(img, x + ICON_SHIFT[0] * g.s, y + ICON_SHIFT[1] * g.s, ICON_HALVES, pool, 71 * g.s)
    const best = matches[0]
    if (!best || best.score < MEDALLION_MIN) return { kind: 'unknown' }
    const margin = best.score - (matches[1]?.score ?? 0)
    const key = best.id === QUIPOLATL_ID ? 'quipolatl' : `${UROMOTI}:${best.id}`
    return { kind: 'medallion', key, score: best.score, confidence: Math.max(0, Math.min(1, Math.min((best.score - MEDALLION_MIN) / 0.12, margin / 0.12))) }
  })
}

/** Medallions read, as stored in TempleState.medallions (unknown ones are left out). */
export function medallionRecord(guesses: readonly MedallionGuess[]): Record<string, number> {
  return guesses.reduce<Record<string, number>>((acc, g) => (g.kind === 'medallion' ? addMedallion(acc, g.key) : acc), {})
}
