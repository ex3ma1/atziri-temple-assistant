import { describe, expect, it } from 'vitest'
import { LEARNED_KEY, addLearned, forgetLearned, learnFromTemple, learnedCount, learnedTemplates, rememberImport } from '../src/recognition/learned'
import { type Recognition, TEMPLATE_K, consoleGeometry } from '../src/recognition/console'
import { maskedNcc } from '../src/recognition/image'
import type { KeyValueStore } from '../src/persistence/saves'
import { createEmptyTemple, withCell } from '../src/domain/state'
import { at } from './helpers'

function memory(): KeyValueStore {
  const data = new Map<string, string>()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

const N = TEMPLATE_K * TEMPLATE_K
const pattern = (seed: number) => Float32Array.from({ length: N }, (_, i) => (Math.sin(i * 0.7 + seed) * 0.5 + 0.5) * 200 + 20)

function recognition(guesses: Record<string, string | null>): Recognition {
  const cells: Recognition['cells'] = []
  const patches: Float32Array[] = []
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 9; x++) {
      cells.push({ x, y, kind: 'empty', confidence: 1 })
      patches.push(pattern(x * 9 + y))
    }
  }
  for (const [label, id] of Object.entries(guesses)) {
    const p = at(label)
    cells[p.y * 9 + p.x] = id ? { x: p.x, y: p.y, kind: 'room', roomId: id, score: 0.5, runnerUp: null, confidence: 0 } : { x: p.x, y: p.y, kind: 'empty', confidence: 1 }
  }
  return { geometry: consoleGeometry(2000, 1125), cells, features: [], patches, fit: null, ms: 0 }
}

describe('icons learned from corrections', () => {
  it('a stored sample becomes a template that matches the same look', () => {
    const store = memory()
    addLearned('tablets_vault', pattern(1), store)
    const [t] = learnedTemplates(store)
    expect(t!.id).toBe('tablets_vault')
    expect(maskedNcc(pattern(1), t!)).toBeGreaterThan(0.98)
    expect(maskedNcc(pattern(4), t!)).toBeLessThan(0.9)
  })

  it('keeps the newest few samples per room and can be forgotten', () => {
    const store = memory()
    for (let i = 0; i < 9; i++) addLearned('smithy', pattern(i), store)
    expect(learnedCount(store)).toBe(6)
    forgetLearned(store)
    expect(learnedCount(store)).toBe(0)
    expect(store.getItem(LEARNED_KEY)).toBe('[]')
  })

  it('learns when the user changes the room on an imported room cell — once', () => {
    const store = memory()
    rememberImport(recognition({ I9: 'lineage_gems_vault', E1: null }))
    const p = at('I9')
    const corrected = withCell(createEmptyTemple(), { x: p.x, y: p.y, kind: 'special', roomId: 'tablets_vault', confirmedByUser: true })
    expect(learnFromTemple(corrected, store)).toBe(1)
    expect(learnFromTemple(corrected, store)).toBe(0)
    expect(learnedTemplates(store).map((t) => t.id)).toEqual(['tablets_vault'])
  })

  it('does not learn from cards placed on cells that were empty in the screenshot', () => {
    const store = memory()
    rememberImport(recognition({ E1: null }))
    const p = at('E1')
    const planned = withCell(createEmptyTemple(), { x: p.x, y: p.y, kind: 'room', roomId: 'garrison', confirmedByUser: true })
    expect(learnFromTemple(planned, store)).toBe(0)
  })
})
