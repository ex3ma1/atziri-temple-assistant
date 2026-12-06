import type { TempleState } from '../domain/types'
import { parseTempleState, serializeTempleState } from './io'

const CURRENT_KEY = 'atziri-temple-assistant.current.v1'

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Loads the autosaved temple; corrupt or invalid data is ignored (returns null) rather than half-loaded. */
export function loadCurrentTemple(): TempleState | null {
  const raw = storage()?.getItem(CURRENT_KEY)
  if (!raw) return null
  try {
    const result = parseTempleState(JSON.parse(raw))
    return result.ok ? result.state : null
  } catch {
    return null
  }
}

export function saveCurrentTemple(state: TempleState): void {
  try {
    storage()?.setItem(CURRENT_KEY, serializeTempleState(state))
  } catch {
    // Quota or privacy-mode errors: autosave is best-effort.
  }
}
