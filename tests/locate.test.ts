import { describe, expect, it } from 'vitest'
import { locateBoard } from '../src/recognition/locate'
import { FRAME_VALUES_B64, framePoints } from '../src/recognition/frameTemplate'
import type { RgbaImage } from '../src/recognition/image'

const values = Uint8Array.from(atob(FRAME_VALUES_B64), (c) => c.charCodeAt(0))
/** Frame value by lattice index (i, j in tenths of a cell, −52…52); −1 = not on the ring. */
const ring = new Int16Array(105 * 105).fill(-1)
framePoints().forEach(([u, v], n) => (ring[(Math.round(u * 10) + 52) * 105 + Math.round(v * 10) + 52] = values[n]!))

/** A synthetic capture: the in-game frame drawn at (cx, cy) with scale s, dark tiles inside, noisy backdrop. */
function capture(w: number, h: number, cx: number, cy: number, s: number): RgbaImage {
  const data = new Uint8ClampedArray(w * h * 4)
  let seed = 7
  const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 30) + 10
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = (x - cx) / (54 * s)
      const b = (y - cy) / (46 * s)
      const i = Math.round(((a + b) / 2) * 10)
      const j = Math.round(((a - b) / 2) * 10)
      const m = Math.max(Math.abs(i), Math.abs(j))
      const r = m <= 52 ? ring[(i + 52) * 105 + j + 52]! : -1
      const v = m < 46 ? 12 : r >= 0 ? r : noise()
      data.set([v, v, v, 255], (y * w + x) * 4)
    }
  }
  return { width: w, height: h, data }
}

describe('locating the board on any screenshot', { timeout: 30_000 }, () => {
  it('full 16:9 capture', () => {
    const fit = locateBoard(capture(2000, 1125, 1000, 545, 1))!
    expect(Math.abs(fit.cx - 1000)).toBeLessThan(4)
    expect(Math.abs(fit.cy - 545)).toBeLessThan(4)
    expect(fit.s).toBeCloseTo(1, 1)
    expect(fit.score).toBeGreaterThan(0.8)
  })

  it('a cropped, smaller capture with the board off-centre', () => {
    const fit = locateBoard(capture(900, 760, 430, 380, 0.75))!
    expect(Math.abs(fit.cx - 430)).toBeLessThan(4)
    expect(Math.abs(fit.cy - 380)).toBeLessThan(4)
    expect(Math.abs(fit.s - 0.75)).toBeLessThan(0.02)
  })
})
