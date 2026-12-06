import type { TempleState } from '../domain/types'
import { type KeyValueStore, browserStore } from '../persistence/saves'
import { type IconTemplate, circleMask, templateFromValues } from './image'
import { type Recognition, TEMPLATE_K } from './console'

/**
 * Icons learned from the user's own corrections. When a screenshot import guessed a cell wrong
 * and the user sets the right room, the patch from their screen becomes an extra template:
 * same resolution, same UI scale, and the greyed-out look of inactive rooms.
 */
export const LEARNED_KEY = 'atziri-temple-assistant.learned-icons.v1'
const PER_ROOM = 6
const TOTAL = 240

interface Sample {
  id: string
  /** K×K grey values as base64 bytes. */
  v: string
}

function encode(values: ArrayLike<number>): string {
  let bin = ''
  for (let i = 0; i < values.length; i++) bin += String.fromCharCode(Math.max(0, Math.min(255, Math.round(values[i]!))))
  return btoa(bin)
}

function decode(v: string): Float32Array {
  const bin = atob(v)
  return Float32Array.from(bin, (ch) => ch.charCodeAt(0))
}

function read(store: KeyValueStore | null): Sample[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(LEARNED_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((s): s is Sample => typeof s?.id === 'string' && typeof s?.v === 'string') : []
  } catch {
    return []
  }
}

function write(store: KeyValueStore | null, samples: Sample[]) {
  try {
    store?.setItem(LEARNED_KEY, JSON.stringify(samples))
  } catch {
    // Quota: learning is a bonus, never an error.
  }
}

export function learnedCount(store: KeyValueStore | null = browserStore()): number {
  return read(store).length
}

export function forgetLearned(store: KeyValueStore | null = browserStore()) {
  write(store, [])
}

export function addLearned(id: string, values: ArrayLike<number>, store: KeyValueStore | null = browserStore()) {
  if (values.length !== TEMPLATE_K * TEMPLATE_K) return
  const samples = read(store)
  const mine = samples.filter((s) => s.id === id).slice(-(PER_ROOM - 1))
  write(store, [...samples.filter((s) => s.id !== id), ...mine, { id, v: encode(values) }].slice(-TOTAL))
}

export function learnedTemplates(store: KeyValueStore | null = browserStore()): IconTemplate[] {
  const mask = circleMask(TEMPLATE_K)
  return read(store).flatMap((s) => {
    const t = templateFromValues(s.id, decode(s.v), TEMPLATE_K, mask)
    return t ? [t] : []
  })
}

/**
 * Room cells of the last applied screenshot import: the guess and the patch, by grid index.
 * Only cells where an icon was seen are kept — a card placed later on an empty cell is planning, not a correction.
 */
let lastImport: Map<number, { guess: string; patch: Float32Array }> | null = null

export function rememberImport(r: Recognition) {
  lastImport = new Map(r.cells.flatMap((c, i) => (c.kind === 'room' && r.patches[i] ? [[i, { guess: c.roomId, patch: r.patches[i]! }] as const] : [])))
}

/** Call on every temple change: a room the user set on an imported cell teaches how it looks on their screen. */
export function learnFromTemple(temple: TempleState, store: KeyValueStore | null = browserStore()): number {
  if (!lastImport) return 0
  let learned = 0
  for (const [i, entry] of lastImport) {
    const cell = temple.grid[i]
    if (!cell?.confirmedByUser || (cell.kind !== 'room' && cell.kind !== 'special') || !cell.roomId || cell.roomId === entry.guess) continue
    addLearned(cell.roomId, entry.patch, store)
    entry.guess = cell.roomId
    learned++
  }
  return learned
}
