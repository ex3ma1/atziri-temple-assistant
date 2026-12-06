import type { Cell, Dir, Point, TempleState } from '../src/domain/types'
import { createEmptyTemple, kindForRoom, withCell } from '../src/domain/state'
import { cellIndex } from '../src/domain/coords'

/** "E1" → {x: 4, y: 8}: columns A–I, rows 1–9 counted from the Foyer side. */
export function at(label: string): Point {
  const x = 'ABCDEFGHI'.indexOf(label[0]!)
  const row = Number(label.slice(1))
  if (x < 0 || !(row >= 1 && row <= 9)) throw new Error(`bad label ${label}`)
  return { x, y: 9 - row }
}

/**
 * Builds a temple from a compact spec:
 *   'path:NS'   Path with printed exits N and S
 *   'path:?'    Path with unknown shape
 *   'garrison'  room; 'garrison@2' with observed/manual tier 2; 'smithy+q' with Quipolatl's Medallion
 *   'slot'      empty Restricted slot
 */
export function build(spec: Record<string, string>, base: TempleState = createEmptyTemple()): TempleState {
  let s = base
  for (const [label, value] of Object.entries(spec)) {
    const { x, y } = at(label)
    let cell: Cell
    if (value === 'slot') cell = { x, y, kind: 'empty', confirmedByUser: true, restrictedSlot: true }
    else if (value.startsWith('path:')) {
      const ex = value.slice(5)
      cell = ex === '?' ? { x, y, kind: 'path', confirmedByUser: true } : { x, y, kind: 'path', pathExits: ex.split('') as Dir[], confirmedByUser: true }
    } else {
      const m = /^([a-z_]+)(?:@(\d))?(\+q)?$/.exec(value)
      if (!m) throw new Error(`bad spec ${value}`)
      const kind = kindForRoom(m[1]!)
      if (!kind) throw new Error(`not a grid room ${m[1]}`)
      cell = { x, y, kind, roomId: m[1]!, confirmedByUser: true }
      if (m[2]) cell.tier = Number(m[2])
      if (m[3]) cell.medallion = 'quipolatl'
    }
    s = withCell(s, cell)
  }
  return s
}

export const idx = (label: string) => {
  const p = at(label)
  return cellIndex(p.x, p.y)
}
