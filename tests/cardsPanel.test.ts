import { describe, expect, it } from 'vitest'
import { cardCodes, findCardColumn, locateCards, readCards } from '../src/recognition/cards'
import { scanScreenshot } from '../src/recognition/scan'
import type { RgbaImage } from '../src/recognition/image'
import type { Dir } from '../src/domain/types'
import { createInitialState, reducer } from '../src/state/store'

const GOLD = [205, 165, 85]

function canvas(w: number, h: number): RgbaImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) data.set([22, 20, 17, 255], i * 4)
  return { width: w, height: h, data }
}

function paint(img: RgbaImage, inside: (x: number, y: number) => boolean, box: [number, number, number, number]) {
  const [x0, y0, x1, y1] = box.map(Math.round) as [number, number, number, number]
  for (let y = Math.max(0, y0); y <= Math.min(img.height - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(img.width - 1, x1); x++) if (inside(x, y)) img.data.set([...GOLD, 255], (y * img.width + x) * 4)
  }
}

/** A Path card: the gold diamond frame plus a wall across each closed corridor diagonal. */
function drawPathCard(img: RgbaImage, cx: number, cy: number, s: number, closed: Dir[]) {
  const a = 58 * s
  const b = 51 * s
  paint(img, (x, y) => Math.abs(Math.abs(x - cx) / a + Math.abs(y - cy) / b - 1) < 1.6 / b, [cx - a - 2, cy - b - 2, cx + a + 2, cy + b + 2])
  const axes: Record<Dir, [number, number]> = { N: [a / 2, -b / 2], E: [a / 2, b / 2], S: [-a / 2, b / 2], W: [-a / 2, -b / 2] }
  for (const d of closed) {
    const [vx, vy] = axes[d]
    const px = cx + 0.45 * vx
    const py = cy + 0.45 * vy
    const len = Math.hypot(vx, vy)
    const [ux, uy] = [-vy / len, vx / len]
    paint(
      img,
      (x, y) => {
        const along = (x - px) * ux + (y - py) * uy
        const across = (x - px) * (vx / len) + (y - py) * (vy / len)
        return Math.abs(along) <= 15 * s && Math.abs(across) <= 1.3
      },
      [px - 20 * s, py - 20 * s, px + 20 * s, py + 20 * s],
    )
  }
}

describe('Room Cards panel', () => {
  const s = 0.8
  const x = 200
  const y0 = 150
  const img = canvas(1200, 900)
  const closed: Dir[][] = [['W'], [], ['N', 'S'], ['E', 'W'], ['S'], ['N', 'E']]
  closed.forEach((c, i) => drawPathCard(img, x, y0 + i * 112.4 * s, s, c))

  it('finds the card column from the board position (16:9 layout guess, then a wide search)', () => {
    const col = locateCards(img, { cx: x + 705 * s + 60, cy: y0 + 280.5 * s, s, score: 1 })!
    expect(Math.abs(col.x - x)).toBeLessThan(2)
    expect(Math.abs(col.y0 - y0)).toBeLessThan(2)
  })

  it('reads Path shapes: an exit is a corridor diagonal no wall crosses', () => {
    const col = locateCards(img, { cx: x + 705 * s, cy: y0 + 280.5 * s, s, score: 1 })!
    expect(cardCodes(readCards(img, col, []))).toEqual(['path:NES', 'path:NESW', 'path:EW', 'path:NS', 'path:NEW', 'path:SW'])
  })

  it('no frames → no card column', () => {
    expect(locateCards(canvas(1200, 900), { cx: 900, cy: 400, s, score: 1 })).toBeNull()
  })

  it('a screenshot cropped to the card column (no board) is searched at any scale', () => {
    const k = 0.9
    const crop = canvas(Math.round(160 * k + 40), Math.round(5 * 112.4 * k + 140 * k))
    const cx = 75 * k + 15
    const top = 70 * k
    closed.forEach((c, i) => drawPathCard(crop, cx, top + i * 112.4 * k, k, c))
    expect(locateCards(crop, null)).toBeNull()
    const col = findCardColumn(crop)!
    expect(Math.abs(col.s - k)).toBeLessThan(0.02)
    expect(Math.abs(col.x - cx)).toBeLessThan(2.5)
    expect(cardCodes(readCards(crop, col, []))).toEqual(['path:NES', 'path:NESW', 'path:EW', 'path:NS', 'path:NEW', 'path:SW'])
  })

  it('a crop that ends after the fifth card (or a hand of five) reads five cards', () => {
    const k = 1.28
    const crop = canvas(Math.round(160 * k + 40), Math.round(4 * 112.4 * k + 125 * k))
    const cx = 75 * k + 15
    const top = 62 * k
    closed.slice(0, 5).forEach((c, i) => drawPathCard(crop, cx, top + i * 112.4 * k, k, c))
    const scan = scanScreenshot(crop, [], 'cards')
    expect(scan.fit).toBeNull()
    expect(scan.grid).toBe(false)
    const col = scan.hand!.column
    expect(Math.abs(col.s - k)).toBeLessThan(0.03)
    expect(Math.abs(col.y0 - top)).toBeLessThan(3)
    expect(scan.hand!.cards[5]).toEqual({ kind: 'none' })
    expect(cardCodes(scan.hand!.cards)).toEqual(['path:NES', 'path:NESW', 'path:EW', 'path:NS', 'path:NEW'])
    // Pasted with Ctrl+V (temple mode): no board, so the crop is searched for cards after all.
    expect(cardCodes(scanScreenshot(crop, [], 'temple').hand!.cards)).toHaveLength(5)
  })

  it('diamond frames that are not cards in a row (e.g. the Medallions panel) are not a hand', () => {
    const k = 0.9
    const crop = canvas(Math.round(160 * k + 40), Math.round(5 * 112.4 * k + 140 * k))
    const cx = 75 * k + 15
    for (const i of [0, 3]) drawPathCard(crop, cx, 70 * k + i * 112.4 * k, k, [])
    expect(findCardColumn(crop)).toBeNull()
  })
})

describe('replacing the hand', () => {
  it('pieces/set keeps known cards (max 6) and is one undo step', () => {
    const s0 = createInitialState()
    const s1 = reducer(s0, { type: 'pieces/set', cards: ['path:NESW', 'golem_works', 'nope', 'garrison', 'path:NES', 'smithy', 'commander', 'armoury'] })
    expect(s1.temple.cards).toEqual(['path:NESW', 'golem_works', 'garrison', 'path:NES', 'smithy', 'commander'])
    expect(reducer(s1, { type: 'history/undo' }).temple.cards).toEqual([])
  })

  it('pieces/set replaces cards and medallions together in one step; the medallions alone leave the hand', () => {
    const s1 = reducer(createInitialState(), { type: 'pieces/set', cards: ['garrison'], medallions: { 'uromoti:spymaster': 1, quipolatl: 1, nope: 2 } })
    expect(s1.temple.cards).toEqual(['garrison'])
    expect(s1.temple.medallions).toEqual({ 'uromoti:spymaster': 1, quipolatl: 1 })
    expect(reducer(s1, { type: 'history/undo' }).temple).toMatchObject({ cards: [], medallions: {} })
    const s2 = reducer(s1, { type: 'pieces/set', medallions: { 'uromoti:generator': 9 } })
    expect(s2.temple.cards).toEqual(['garrison'])
    expect(s2.temple.medallions).toEqual({ 'uromoti:generator': 6 })
  })
})
