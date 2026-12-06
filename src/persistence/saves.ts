import type { TempleState } from '../domain/types'
import { parseTempleState } from './io'

/** A named temple kept in LocalStorage. */
export interface SavedTemple {
  id: string
  name: string
  /** ISO timestamp. */
  savedAt: string
  /**
   * null when the stored data no longer passes validation (e.g. after a game-data update).
   * Such saves are kept and listed with `problem`, never dropped silently.
   */
  temple: TempleState | null
  problem?: string
  /** The stored value as-is, so a save that cannot be loaded can still be downloaded. */
  raw: unknown
}

/** Minimal storage interface so the logic is testable without a browser. */
export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const SAVES_KEY = 'atziri-temple-assistant.saves.v1'

interface StoredEntry {
  id: string
  name: string
  savedAt: string
  temple: unknown
}

export function browserStore(): KeyValueStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function readEntries(store: KeyValueStore | null): StoredEntry[] {
  const raw = store?.getItem(SAVES_KEY)
  if (!raw) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  return parsed.filter(
    (e): e is StoredEntry =>
      typeof e === 'object' && e !== null && typeof e.id === 'string' && typeof e.name === 'string' && typeof e.savedAt === 'string' && 'temple' in e,
  )
}

/** Returns false when the browser refused the write (quota, privacy mode). */
function writeEntries(store: KeyValueStore | null, entries: StoredEntry[]): boolean {
  if (!store) return false
  try {
    store.setItem(SAVES_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

/** All saves, newest first. Entries that fail validation are listed with `problem` instead of being hidden. */
export function listSaves(store: KeyValueStore | null = browserStore()): SavedTemple[] {
  return readEntries(store)
    .map((e): SavedTemple => {
      const result = parseTempleState(e.temple)
      return result.ok
        ? { id: e.id, name: e.name, savedAt: e.savedAt, temple: result.state, raw: e.temple }
        : { id: e.id, name: e.name, savedAt: e.savedAt, temple: null, problem: result.errors[0], raw: e.temple }
    })
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

export interface SaveResult {
  ok: boolean
  saves: SavedTemple[]
}

/** Saves under a name; an existing save with the same name (case-insensitive) is overwritten. */
export function saveTemple(name: string, temple: TempleState, store: KeyValueStore | null = browserStore(), now: Date = new Date()): SaveResult {
  const clean = name.trim() || defaultSaveName(now)
  const entries = readEntries(store)
  const existing = entries.find((e) => e.name.toLowerCase() === clean.toLowerCase())
  const entry: StoredEntry = { id: existing?.id ?? newId(), name: clean, savedAt: now.toISOString(), temple }
  const ok = writeEntries(store, [entry, ...entries.filter((e) => e !== existing)])
  return { ok, saves: listSaves(store) }
}

/**
 * Keeps data that could not be restored (e.g. an autosave from an older data version) as a save,
 * so the next autosave does not overwrite the only copy. Idempotent for identical data.
 */
export function keepUnrestored(name: string, raw: unknown, store: KeyValueStore | null = browserStore(), now: Date = new Date()): boolean {
  const entries = readEntries(store)
  const json = JSON.stringify(raw)
  if (entries.some((e) => JSON.stringify(e.temple) === json)) return true
  return writeEntries(store, [{ id: newId(), name, savedAt: now.toISOString(), temple: raw }, ...entries])
}

export function deleteSave(id: string, store: KeyValueStore | null = browserStore()): SavedTemple[] {
  writeEntries(
    store,
    readEntries(store).filter((e) => e.id !== id),
  )
  return listSaves(store)
}

export function defaultSaveName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `Temple ${pad(now.getDate())}.${pad(now.getMonth() + 1)} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

/** Number of built cells — shown next to each save. */
export function builtCells(temple: TempleState): number {
  return temple.grid.filter((c) => c.kind !== 'empty').length
}
