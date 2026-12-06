import { describe, expect, it } from 'vitest'
import type { RgbaImage } from '../src/recognition/image'
import { findCardColumn } from '../src/recognition/cards'
import { findMedallionGrid, medallionRecord, readMedallions, slotCentre } from '../src/recognition/medallionPanel'
import { scanScreenshot } from '../src/recognition/scan'

const GOLD = [205, 165, 85]

function canvas(w: number, h: number): RgbaImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) data.set([22, 20, 17, 255], i * 4)
  return { width: w, height: h, data }
}

/** A gold diamond outline with half-axes a × b. */
function diamond(img: RgbaImage, cx: number, cy: number, a: number, b: number) {
  for (let y = Math.max(0, Math.floor(cy - b - 2)); y <= Math.min(img.height - 1, Math.ceil(cy + b + 2)); y++) {
    for (let x = Math.max(0, Math.floor(cx - a - 2)); x <= Math.min(img.width - 1, Math.ceil(cx + a + 2)); x++) {
      if (Math.abs(Math.abs(x - cx) / a + Math.abs(y - cy) / b - 1) < 1.6 / b) img.data.set([...GOLD, 255], (y * img.width + x) * 4)
    }
  }
}

/** Grey icon from 20×20 values over ±half around (cx, cy), drawn round (inside the diamond, as in game). */
function icon(img: RgbaImage, cx: number, cy: number, half: number, values: ArrayLike<number>) {
  for (let y = Math.floor(cy - half); y < cy + half; y++) {
    for (let x = Math.floor(cx - half); x < cx + half; x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > 0.9 * half) continue
      const i = Math.min(19, Math.max(0, Math.floor(((x + 0.5 - (cx - half)) / (2 * half)) * 20)))
      const j = Math.min(19, Math.max(0, Math.floor(((y + 0.5 - (cy - half)) / (2 * half)) * 20)))
      const v = values[j * 20 + i]!
      img.data.set([v, v, v, 255], (y * img.width + x) * 4)
    }
  }
}

/** The arrow of Quipolatl's Medallion as shipped (see medallionPanel.ts). */
const ARROW = Uint8Array.from(
  atob(
    'ERRonGc3OlJQS0RCPDk5SE9ldo0ZiIl0PTlHTEVLTDY+PjlCPjU0VXuWVDQ1REJGTUw8bDhFQkc6KykoekYrLjc7PE1QRH3sikBNTD4rKy1IKygwNTk+UE1h6+rkbkdTPTIxKistMy8yQUhSSdbn3drbU1BJOzUuLy45Oj9DTT7E5NzX0OTBRFJAPDo/OkE+Q009nObU29HH2OWkPU9EOzM3QT9GQXre1snPy8TS0uKBQEg6MDY9Pjde2NjAwsTGwsC71t5jNj0tMjo7MKafbUWRwLy4jkdqlbMsNywvNDMnLzdNQ4mwp62FRE8zNiY3LCkxMTFBRE9Bdp2VmndFUEpDNjMoKC0uMTg7SDZkgoSCZTxMQTkwLTAuLSooLTY9K05jZGVNMD0/MSktLS0wJyMpLTEqPEhMSz0vNTYzISc0Li4pJiQmMCwxOjw7ODM9LS4jJ1w8Mi8iJisxKywzLzc9MzwvLSEpbWBAKiYyKyopLjIrLzUzNjA2IyoiYm1CJzMxLCoxNCcsMTA4MzwwUA==',
  ),
  (ch) => ch.charCodeAt(0),
)

/** A crop of the panel: medallion diamonds in the slots given (0–2 right column, 3–5 left), top-right slot at (x, y). */
function panel(k: number, slots: number[]) {
  const img = canvas(Math.round(260 * k), Math.round(400 * k))
  const g = { x: 190 * k, y: 70 * k, s: k }
  for (const i of slots) {
    const [cx, cy] = slotCentre(g, i)
    diamond(img, cx, cy, 42.5 * k, 35 * k)
  }
  return { img, g }
}

describe('Medallions panel', () => {
  it('a crop of the panel: the grid is found at its scale; filled slots read, empty ones are none', () => {
    const k = 1.28
    const { img, g } = panel(k, [0, 1, 2, 3])
    const found = findMedallionGrid(img)!
    expect(Math.abs(found.s - k)).toBeLessThan(0.03)
    expect(Math.abs(found.x - g.x)).toBeLessThan(3)
    expect(Math.abs(found.y - g.y)).toBeLessThan(3)
    const read = readMedallions(img, found, [])
    expect(read.map((m) => m.kind)).toEqual(['unknown', 'unknown', 'unknown', 'unknown', 'none', 'none'])
    expect(medallionRecord(read)).toEqual({})
  })

  it("Quipolatl's arrow is recognised by its shipped template", () => {
    const k = 1
    const { img, g } = panel(k, [0])
    const [cx, cy] = slotCentre(g, 0)
    icon(img, cx - 3.5 * k, cy - 1 * k, 0.3 * 71 * k, ARROW)
    const read = readMedallions(img, findMedallionGrid(img)!, [])
    expect(read[0]).toMatchObject({ kind: 'medallion', key: 'quipolatl' })
    expect(medallionRecord(read)).toEqual({ quipolatl: 1 })
  })

  it('opened from the Medallions panel: the crop is read; it is not taken for Room Cards', () => {
    const { img } = panel(1.1, [0, 1])
    expect(findCardColumn(img)).toBeNull()
    const scan = scanScreenshot(img, [], 'medallions')
    expect(scan.hand).toBeNull()
    expect(scan.fit).toBeNull()
    expect(scan.medallions?.slots.filter((m) => m.kind !== 'none')).toHaveLength(2)
  })

  it('a crop of the card column holds no medallions, even when the medallions were asked for', () => {
    const k = 0.9
    const img = canvas(Math.round(160 * k + 40), Math.round(5 * 112.4 * k + 140 * k))
    for (let i = 0; i < 6; i++) diamond(img, 75 * k + 15, 70 * k + i * 112.4 * k, 58 * k, 51 * k)
    const scan = scanScreenshot(img, [], 'medallions')
    expect(scan.hand).not.toBeNull()
    expect(scan.medallions).toBeNull()
  })
})
