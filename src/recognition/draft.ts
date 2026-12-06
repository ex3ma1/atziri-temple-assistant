import type { TempleState } from '../domain/types'
import { cellLabel } from '../domain/coords'
import { type ImportResult, parseTempleState } from '../persistence/io'
import type { CellGuess, Recognition } from './console'

/** Guesses below this confidence are listed for the user to check (MVP test 17). */
export const CHECK_BELOW = 0.5

export interface Draft {
  result: ImportResult
  /** Cells to compare with the game, as app labels ("D7"). */
  check: string[]
}

/**
 * Turns a recognition into a TempleState draft. It goes through parseTempleState like any
 * import, so a screenshot and manual input produce the same schema (MVP test 18).
 * Recognised cells are stored as not confirmed by the user.
 */
export function draftTemple(
  r: Recognition,
  base: TempleState,
  cards: readonly string[] | null = null,
  medallions: Readonly<Record<string, number>> | null = null,
): Draft {
  // GRID-7: one Architect's Chamber. Keep the strongest match; others fall back to their runner-up.
  const architects = r.cells.filter((c) => c.kind === 'room' && c.roomId === 'architect_chamber') as Array<Extract<CellGuess, { kind: 'room' }>>
  const keep = architects.sort((a, b) => b.score - a.score)[0]
  const cells: CellGuess[] = r.cells.map((c) => {
    if (c.kind !== 'room' || c.roomId !== 'architect_chamber' || c === keep) return c
    return c.runnerUp ? { ...c, roomId: c.runnerUp, confidence: 0 } : { x: c.x, y: c.y, kind: 'empty', confidence: 0 }
  })
  const grid = cells.map((c) => {
    if (c.kind === 'room') return { x: c.x, y: c.y, kind: 'room', roomId: c.roomId, confirmedByUser: false }
    if (c.kind === 'path') return { x: c.x, y: c.y, kind: 'path', ...(c.exits ? { pathExits: c.exits } : {}), confirmedByUser: false }
    return { x: c.x, y: c.y, kind: 'empty', confirmedByUser: false }
  })
  // Cards and medallions read from their panels replace the entered ones; without them those stay.
  const result = parseTempleState({
    ...base,
    grid,
    cards: cards && cards.length > 0 ? [...cards] : base.cards,
    medallions: medallions && Object.keys(medallions).length > 0 ? { ...medallions } : base.medallions,
    architect: null,
  })
  return {
    result,
    check: cells.filter((c) => c.confidence < CHECK_BELOW).map((c) => cellLabel(c.x, c.y)),
  }
}
