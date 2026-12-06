import type { Cell, Dir } from './types'
import { DIRS, OPPOSITE } from './coords'
import { getRoom } from './catalog'

export type Card =
  | { type: 'path'; exits: Dir[] }
  | { type: 'room'; roomId: string }
  | { type: 'restricted'; roomId: string }

/** CARD-1: the console offers six Room Cards. */
export const MAX_CARDS = 6

export function normalizeExits(exits: readonly Dir[]): Dir[] {
  return DIRS.filter((d) => exits.includes(d))
}

export function exitsCode(exits: readonly Dir[]): string {
  return normalizeExits(exits).join('')
}

/** CARD-4: Path tiles are 2-, 3- or 4-way. */
export function isValidPathShape(exits: readonly Dir[]): boolean {
  return normalizeExits(exits).length >= 2
}

/** All 11 Path shapes in display order: straights, corners, T-junctions, cross. */
export const PATH_SHAPES: readonly (readonly Dir[])[] = [
  ['N', 'S'],
  ['E', 'W'],
  ['N', 'E'],
  ['E', 'S'],
  ['S', 'W'],
  ['N', 'W'],
  ['E', 'S', 'W'],
  ['N', 'S', 'W'],
  ['N', 'E', 'W'],
  ['N', 'E', 'S'],
  ['N', 'E', 'S', 'W'],
]

export type PathShapeKind = 'straight' | 'corner' | 't-junction' | 'cross' | 'invalid'

export function pathShapeKind(exits: readonly Dir[]): PathShapeKind {
  const e = normalizeExits(exits)
  if (e.length === 4) return 'cross'
  if (e.length === 3) return 't-junction'
  if (e.length === 2) return OPPOSITE[e[0]!] === e[1] ? 'straight' : 'corner'
  return 'invalid'
}

const KIND_LABEL: Record<PathShapeKind, string> = {
  straight: 'Straight',
  corner: 'Corner',
  't-junction': 'T-junction',
  cross: 'Cross',
  invalid: 'Invalid',
}

export function pathShapeLabel(exits: readonly Dir[]): string {
  return `${KIND_LABEL[pathShapeKind(exits)]} ${normalizeExits(exits).join('·')}`
}

export function encodeCard(card: Card): string {
  return card.type === 'path' ? `path:${exitsCode(card.exits)}` : card.roomId
}

/**
 * Strict parser: unknown codes return null instead of being mapped to a similar room (test 19).
 * Conversion-only rooms, the Architect's Chamber and Atziri's Chamber are never cards.
 */
export function parseCard(code: string): Card | null {
  if (code.startsWith('path:')) {
    const letters = code.slice(5).split('')
    if (letters.length === 0 || !letters.every((l): l is Dir => (DIRS as readonly string[]).includes(l))) return null
    if (new Set(letters).size !== letters.length || !isValidPathShape(letters)) return null
    return { type: 'path', exits: normalizeExits(letters) }
  }
  const room = getRoom(code)
  if (!room) return null
  if (room.roomClass === 'regular') return { type: 'room', roomId: room.id }
  if (room.roomClass === 'restricted') return { type: 'restricted', roomId: room.id }
  return null
}

/**
 * The Room Card a tile on the grid corresponds to, or null when no card can produce it
 * (Path of unknown shape, conversion results, the Architect's Chamber).
 */
export function cardForCell(cell: Cell): string | null {
  if (cell.kind === 'path') return cell.pathExits && isValidPathShape(cell.pathExits) ? `path:${exitsCode(cell.pathExits)}` : null
  if ((cell.kind === 'room' || cell.kind === 'special') && cell.roomId) return parseCard(cell.roomId) ? cell.roomId : null
  return null
}

export function cardTitle(card: Card): string {
  if (card.type === 'path') return 'Path'
  return getRoom(card.roomId)?.name ?? card.roomId
}

/** Name as printed on the in-game card (CARD-3). */
export function cardInGameName(card: Card): string {
  if (card.type === 'path') return 'Path'
  return getRoom(card.roomId)?.cardName ?? card.roomId
}
