import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseTempleState, serializeTempleState } from '../src/persistence/io'
import { createEmptyTemple, getCell, withCell } from '../src/domain/state'
import { cellLabel } from '../src/domain/coords'

const sample = JSON.parse(
  readFileSync(fileURLToPath(new URL('../Atziri_Temple_Assistant_knowledge/knowledge/sample-temple-state.json', import.meta.url)), 'utf8'),
) as Record<string, unknown>

describe('empty temple', () => {
  it('GRID-1/GRID-3: 81 empty cells, Foyer below (4,8), Atziri above (4,0)', () => {
    const t = createEmptyTemple()
    expect(t.grid).toHaveLength(81)
    expect(t.grid.every((c) => c.kind === 'empty')).toBe(true)
    expect(t.foyer).toEqual({ x: 4, y: 9 })
    expect(t.atziriEndpoint).toEqual({ x: 4, y: -1 })
  })

  it('cell labels count rows from the Foyer side', () => {
    expect(cellLabel(4, 8)).toBe('E1')
    expect(cellLabel(4, 0)).toBe('E9')
    expect(cellLabel(0, 0)).toBe('A9')
  })
})

describe('parseTempleState', () => {
  it('accepts the knowledge sample and mirrors Foyer-on-top layouts (K10)', () => {
    const r = parseTempleState(sample)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.warnings.some((w) => w.includes('mirrored'))).toBe(true)
    expect(r.state.foyer).toEqual({ x: 4, y: 9 })
    expect(r.state.objective).toBe('boss_rush')
  })

  it('mirroring also flips printed Path exits N↔S', () => {
    const raw = structuredClone(sample) as { grid: Array<Record<string, unknown>> }
    const cell = raw.grid.find((c) => c.x === 4 && c.y === 0)!
    cell.kind = 'path'
    cell.pathExits = ['N', 'E']
    const r = parseTempleState(raw)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(getCell(r.state, 4, 8)).toMatchObject({ kind: 'path', pathExits: ['E', 'S'] })
  })

  it('test 19: unknown room ids are errors', () => {
    const t = createEmptyTemple()
    const raw = JSON.parse(serializeTempleState(t)) as { grid: Array<Record<string, unknown>> }
    raw.grid[10] = { ...raw.grid[10], kind: 'room', roomId: 'garison' }
    const r = parseTempleState(raw)
    expect(r.ok).toBe(false)
  })

  it('rejects grids that are not 81 cells', () => {
    const r = parseTempleState({ ...createEmptyTemple(), grid: createEmptyTemple().grid.slice(0, 80) })
    expect(r.ok).toBe(false)
  })

  it('corrects the schema kind of special rooms with a warning', () => {
    const t = createEmptyTemple()
    const raw = JSON.parse(serializeTempleState(t)) as { grid: Array<Record<string, unknown>> }
    raw.grid[0] = { ...raw.grid[0], kind: 'room', roomId: 'royal_access_chamber' }
    const r = parseTempleState(raw)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(getCell(r.state, 0, 0).kind).toBe('special')
    expect(r.state.progression.royalAccessPlaced).toBe(true)
    expect(r.warnings.length).toBeGreaterThan(0)
  })

  it('materialises the schema "architect" field onto the grid', () => {
    const t = createEmptyTemple()
    const r = parseTempleState({ ...JSON.parse(serializeTempleState(t)), architect: { x: 2, y: 3, discovered: true } })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(getCell(r.state, 2, 3).roomId).toBe('architect_chamber')
    expect(r.state.architect).toEqual({ x: 2, y: 3, discovered: true })
  })

  it('test 18: serialise → parse is lossless', () => {
    let t = createEmptyTemple()
    t = withCell(t, { x: 4, y: 8, kind: 'path', pathExits: ['N', 'S'], confirmedByUser: true })
    t = withCell(t, { x: 3, y: 8, kind: 'room', roomId: 'garrison', tier: 2, confirmedByUser: true })
    t = withCell(t, { x: 0, y: 4, kind: 'empty', confirmedByUser: false, restrictedSlot: true })
    t = { ...t, cards: ['path:NES', 'smithy'], templeAreaLevel: 79, atlasNotables: ['transcendent_progress'] }
    const r = parseTempleState(JSON.parse(serializeTempleState(t)))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state).toEqual(t)
  })
})
