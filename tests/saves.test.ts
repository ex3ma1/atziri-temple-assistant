import { describe, expect, it } from 'vitest'
import { type KeyValueStore, SAVES_KEY, builtCells, defaultSaveName, deleteSave, keepUnrestored, listSaves, saveTemple } from '../src/persistence/saves'
import { CURRENT_KEY, loadCurrentTemple, saveCurrentTemple } from '../src/persistence/storage'
import { createEmptyTemple } from '../src/domain/state'
import { build } from './helpers'

function memory(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

const full = (): KeyValueStore => ({
  getItem: () => null,
  setItem: () => {
    throw new Error('QuotaExceededError')
  },
})

describe('named saves', () => {
  it('saves, lists newest first and overwrites by name (case-insensitive)', () => {
    const store = memory()
    saveTemple('Boss run', createEmptyTemple(), store, new Date('2026-12-06T10:00:00Z'))
    saveTemple('Farm', build({ E1: 'path:NS' }), store, new Date('2026-12-06T11:00:00Z'))
    let saves = listSaves(store)
    expect(saves.map((s) => s.name)).toEqual(['Farm', 'Boss run'])

    const id = saves[1]!.id
    const result = saveTemple('boss RUN', build({ E1: 'path:NS', E2: 'path:NS' }), store, new Date('2026-12-06T12:00:00Z'))
    expect(result.ok).toBe(true)
    saves = result.saves
    expect(saves).toHaveLength(2)
    expect(saves[0]!.id).toBe(id)
    expect(builtCells(saves[0]!.temple!)).toBe(2)
  })

  it('deletes by id', () => {
    const store = memory()
    const [saved] = saveTemple('One', createEmptyTemple(), store).saves
    expect(deleteSave(saved!.id, store)).toHaveLength(0)
    expect(listSaves(store)).toHaveLength(0)
  })

  it('reports a refused write instead of pretending it saved', () => {
    expect(saveTemple('X', createEmptyTemple(), full()).ok).toBe(false)
  })

  it('ignores corrupt storage', () => {
    const store = memory()
    store.setItem(SAVES_KEY, '{not json')
    expect(listSaves(store)).toEqual([])
  })

  it('lists invalid saves with the reason and keeps them on later writes', () => {
    const store = memory()
    const broken = { grid: [] }
    store.setItem(SAVES_KEY, JSON.stringify([{ id: 'old', name: 'From 0.5', savedAt: '2026-12-01T00:00:00Z', temple: broken }]))
    const [old] = listSaves(store)
    expect(old!.temple).toBeNull()
    expect(old!.problem).toMatch(/81 cells/)
    expect(old!.raw).toEqual(broken)

    saveTemple('New', createEmptyTemple(), store)
    expect(listSaves(store).map((s) => s.name)).toEqual(['New', 'From 0.5'])
  })

  it('default names carry the date and time', () => {
    expect(defaultSaveName(new Date(2026, 11, 6, 9, 5))).toBe('Temple 06.12 09:05')
  })
})

describe('autosave', () => {
  it('restores a valid autosave', () => {
    const store = memory()
    saveCurrentTemple(build({ E1: 'path:NS' }), store)
    const r = loadCurrentTemple(store)
    expect(r.problem).toBeUndefined()
    expect(builtCells(r.temple!)).toBe(1)
  })

  it('an autosave that fails validation is moved to saves, not lost (once, even if loaded twice)', () => {
    const store = memory()
    const legacy = { grid: [{ x: 0, y: 0, kind: 'room', roomId: 'removed_in_1_0' }] }
    store.setItem(CURRENT_KEY, JSON.stringify(legacy))
    const r = loadCurrentTemple(store, new Date(2026, 11, 12, 18, 30))
    expect(r.temple).toBeNull()
    expect(r.problem).toMatch(/kept in Temples/)
    loadCurrentTemple(store)
    const saves = listSaves(store)
    expect(saves).toHaveLength(1)
    expect(saves[0]!.name).toBe('Unrestored autosave · 12.12 18:30')
    expect(saves[0]!.raw).toEqual(legacy)
  })

  it('keepUnrestored is idempotent for identical data', () => {
    const store = memory()
    keepUnrestored('A', { x: 1 }, store)
    keepUnrestored('B', { x: 1 }, store)
    expect(listSaves(store)).toHaveLength(1)
  })
})
