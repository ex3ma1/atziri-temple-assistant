import { describe, expect, it } from 'vitest'
import { type AppState, createInitialState, reducer } from '../src/state/store'
import { getCell } from '../src/domain/state'

function run(state: AppState, ...actions: Parameters<typeof reducer>[1][]): AppState {
  return actions.reduce(reducer, state)
}

describe('cards', () => {
  it('CARD-1: at most six cards', () => {
    let s = createInitialState()
    for (let i = 0; i < 7; i++) s = reducer(s, { type: 'card/add', code: 'path:NS' })
    expect(s.temple.cards).toHaveLength(6)
    expect(s.ui.message?.kind).toBe('warn')
  })

  it('rejects unknown cards', () => {
    const s = reducer(createInitialState(), { type: 'card/add', code: 'nope' })
    expect(s.temple.cards).toHaveLength(0)
    expect(s.ui.message?.kind).toBe('error')
  })

  it('replace and remove keep the selection consistent', () => {
    let s = run(
      createInitialState(),
      { type: 'card/add', code: 'garrison' },
      { type: 'card/add', code: 'smithy' },
      { type: 'card/add', code: 'path:NE' },
      { type: 'ui/selectCard', index: 2 },
      { type: 'card/replace', index: 0, code: 'commander' },
    )
    expect(s.temple.cards).toEqual(['commander', 'smithy', 'path:NE'])
    s = run(s, { type: 'ui/selectCard', index: 2 }, { type: 'card/remove', index: 0 })
    expect(s.temple.cards).toEqual(['smithy', 'path:NE'])
    expect(s.ui.selectedCard).toBe(1)
  })
})

describe('placing a card', () => {
  it('moves the card from the hand onto an empty cell', () => {
    const s = run(createInitialState(), { type: 'card/add', code: 'path:NS' }, { type: 'card/place', index: 0, x: 4, y: 8 })
    expect(getCell(s.temple, 4, 8)).toMatchObject({ kind: 'path', pathExits: ['N', 'S'], confirmedByUser: true })
    expect(s.temple.cards).toHaveLength(0)
    expect(s.ui.selectedCard).toBeNull()
  })

  it('PLACE-1: an occupied cell is refused with the rule id', () => {
    const s = run(
      createInitialState(),
      { type: 'card/add', code: 'path:NS' },
      { type: 'card/add', code: 'garrison' },
      { type: 'card/place', index: 0, x: 4, y: 8 },
      { type: 'card/place', index: 0, x: 4, y: 8 },
    )
    expect(getCell(s.temple, 4, 8).kind).toBe('path')
    expect(s.temple.cards).toEqual(['garrison'])
    expect(s.ui.message?.kind).toBe('error')
    expect(s.ui.message?.text).toContain('PLACE-1')
  })

  it('PLACE-2: a Path that faces nothing is refused and stays in the hand', () => {
    const s = run(createInitialState(), { type: 'card/add', code: 'path:EW' }, { type: 'card/place', index: 0, x: 4, y: 8 })
    expect(getCell(s.temple, 4, 8).kind).toBe('empty')
    expect(s.temple.cards).toEqual(['path:EW'])
  })

  it('PLACE-7: restricted cards need a console-offered slot; then they sync royalAccessPlaced', () => {
    let s = run(createInitialState(), { type: 'card/add', code: 'royal_access_chamber' }, { type: 'card/place', index: 0, x: 0, y: 4 })
    expect(getCell(s.temple, 0, 4).kind).toBe('empty')
    s = run(s, { type: 'cell/toggleRestrictedSlot', x: 0, y: 4 }, { type: 'card/place', index: 0, x: 0, y: 4 })
    expect(getCell(s.temple, 0, 4)).toMatchObject({ kind: 'special', roomId: 'royal_access_chamber', restrictedSlot: true })
    expect(s.temple.progression.royalAccessPlaced).toBe(true)
  })

  it('CONV-1 through the reducer: a Spymaster converts the adjacent Garrison', () => {
    const s = run(
      createInitialState(),
      { type: 'cell/set', cell: { x: 4, y: 8, kind: 'path', pathExits: ['N', 'S'], confirmedByUser: true } },
      { type: 'cell/set', cell: { x: 3, y: 8, kind: 'room', roomId: 'garrison', confirmedByUser: true } },
      { type: 'card/add', code: 'spymaster' },
      { type: 'card/place', index: 0, x: 3, y: 7 },
    )
    expect(getCell(s.temple, 3, 7).roomId).toBe('spymaster')
    expect(getCell(s.temple, 3, 8).roomId).toBe('legion_barracks')
  })
})

describe('editor', () => {
  it("GRID-7: the Architect's Chamber is unique — setting it again moves it", () => {
    const s = run(
      createInitialState(),
      { type: 'cell/set', cell: { x: 2, y: 2, kind: 'special', roomId: 'architect_chamber', confirmedByUser: true } },
      { type: 'cell/set', cell: { x: 6, y: 1, kind: 'special', roomId: 'architect_chamber', confirmedByUser: true } },
    )
    expect(s.temple.grid.filter((c) => c.roomId === 'architect_chamber')).toHaveLength(1)
    expect(s.temple.architect).toEqual({ x: 6, y: 1, discovered: true })
  })

  it('clearing a cell keeps its restricted-slot marker', () => {
    const s = run(
      createInitialState(),
      { type: 'cell/toggleRestrictedSlot', x: 0, y: 3 },
      { type: 'cell/set', cell: { x: 0, y: 3, kind: 'special', roomId: 'currency_vault', confirmedByUser: true, restrictedSlot: true } },
      { type: 'cell/clear', x: 0, y: 3 },
    )
    expect(getCell(s.temple, 0, 3)).toMatchObject({ kind: 'empty', restrictedSlot: true })
  })

  it('TIER-1: Transcendent Progress toggles the atlas notable', () => {
    let s = reducer(createInitialState(), { type: 'temple/settings', transcendentProgress: true })
    expect(s.temple.atlasNotables).toEqual(['transcendent_progress'])
    s = reducer(s, { type: 'temple/settings', transcendentProgress: false })
    expect(s.temple.atlasNotables).toEqual([])
  })

  it('reset keeps player settings but clears the grid and hand', () => {
    const s = run(
      createInitialState(),
      { type: 'temple/settings', templeAreaLevel: 79, gameVersion: '0.5.5' },
      { type: 'card/add', code: 'smithy' },
      { type: 'cell/set', cell: { x: 4, y: 8, kind: 'path', pathExits: ['N', 'S'], confirmedByUser: true } },
      { type: 'temple/reset' },
    )
    expect(s.temple.cards).toEqual([])
    expect(getCell(s.temple, 4, 8).kind).toBe('empty')
    expect(s.temple.templeAreaLevel).toBe(79)
  })
})
