import type { TempleState } from '../domain/types'
import { parseTempleState, serializeTempleState } from './io'
import { type KeyValueStore, browserStore, defaultSaveName, keepUnrestored } from './saves'

export const CURRENT_KEY = 'atziri-temple-assistant.current.v1'

export interface Restored {
  temple: TempleState | null
  /** Set when an autosave existed but could not be restored. */
  problem?: string
}

/**
 * Loads the autosaved temple; invalid data is never half-loaded. An autosave that fails
 * validation (e.g. after a game-data update) is moved to the saves list first, so the
 * next autosave cannot overwrite the only copy.
 */
export function loadCurrentTemple(store: KeyValueStore | null = browserStore(), now: Date = new Date()): Restored {
  const raw = store?.getItem(CURRENT_KEY)
  if (!raw) return { temple: null }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { temple: null, problem: 'Autosave was damaged and could not be read.' }
  }
  const result = parseTempleState(parsed)
  if (result.ok) return { temple: result.state }
  const kept = keepUnrestored(`Unrestored autosave · ${defaultSaveName(now).replace('Temple ', '')}`, parsed, store, now)
  return {
    temple: null,
    problem: kept ? 'Autosave could not be restored — it was kept in Temples.' : 'Autosave could not be restored.',
  }
}

export function saveCurrentTemple(state: TempleState, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(CURRENT_KEY, serializeTempleState(state))
  } catch {
    // Quota or privacy-mode errors: autosave is best-effort.
  }
}
