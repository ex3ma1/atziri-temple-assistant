import { MEDALLIONS, getRoom, type MedallionDef } from './catalog'
import { parseCard } from './cards'

/**
 * Medallions the player holds (`TempleState.medallions`: key → count). Uromoti's Medallion adds
 * the room shown on it (its icon in game), so it is keyed with that room: "uromoti:garrison".
 * Other medallions are keyed by their id ("quipolatl").
 */
export type Medallion = { type: 'room'; roomId: string } | { type: 'other'; def: MedallionDef }

/** The console holds at most six ("Medallions (4/6)" in game). */
export const MAX_MEDALLIONS = 6
export const UROMOTI = 'uromoti'

const BY_ID = new Map(MEDALLIONS.map((m) => [m.id, m]))

/** Strict parser: unknown medallions and rooms that are never Room Cards return null. */
export function parseMedallion(key: string): Medallion | null {
  if (key.startsWith(`${UROMOTI}:`)) {
    const roomId = key.slice(UROMOTI.length + 1)
    return parseCard(roomId)?.type === 'room' ? { type: 'room', roomId } : null
  }
  const def = BY_ID.get(key)
  return def && def.id !== UROMOTI ? { type: 'other', def } : null
}

export function medallionName(m: Medallion): string {
  return m.type === 'room' ? (BY_ID.get(UROMOTI)?.name ?? "Uromoti's Medallion") : m.def.name
}

/** The room a medallion places like a Room Card (MED-1), as a card code; null for other medallions. */
export function medallionCard(key: string): string | null {
  const m = parseMedallion(key)
  return m?.type === 'room' ? m.roomId : null
}

export function medallionTotal(medallions: Readonly<Record<string, number>>): number {
  return Object.values(medallions).reduce((n, c) => n + c, 0)
}

/** One entry per medallion held, in the order they were added. */
export function medallionList(medallions: Readonly<Record<string, number>>): string[] {
  return Object.entries(medallions).flatMap(([key, n]) => Array.from({ length: n }, () => key))
}

export function addMedallion(medallions: Readonly<Record<string, number>>, key: string): Record<string, number> {
  return { ...medallions, [key]: (medallions[key] ?? 0) + 1 }
}

export function takeMedallion(medallions: Readonly<Record<string, number>>, key: string): Record<string, number> {
  const next = { ...medallions }
  const left = (next[key] ?? 0) - 1
  if (left > 0) next[key] = left
  else delete next[key]
  return next
}

/** Short label: the room's card name for Uromoti, the deity's name otherwise. */
export function medallionLabel(m: Medallion): string {
  return m.type === 'room' ? (getRoom(m.roomId)?.cardName ?? m.roomId) : m.def.name.replace(/'s Medallion$/, '')
}
