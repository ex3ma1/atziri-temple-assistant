import { describe, expect, it } from 'vitest'
import { type Action, type AppState, createInitialState, reducer } from '../src/state/store'
import { getCell } from '../src/domain/state'
import { cardForCell } from '../src/domain/cards'
import type { Cell } from '../src/domain/types'
import { at, build } from './helpers'

const run = (s: AppState, ...actions: Action[]) => actions.reduce(reducer, s)
const cellAt = (s: AppState, label: string) => getCell(s.temple, at(label).x, at(label).y)
const paint = (label: string, brush: Extract<Action, { type: 'cell/paint' }>['brush']): Action => ({ type: 'cell/paint', ...at(label), brush })
const remove = (label: string, toHand: boolean): Action => ({ type: 'cell/remove', ...at(label), toHand })

describe('cardForCell', () => {
  const c = (patch: Partial<Cell>): Cell => ({ x: 0, y: 0, kind: 'empty', confirmedByUser: true, ...patch })
  it('maps tiles back to the Room Card that makes them', () => {
    expect(cardForCell(c({ kind: 'path', pathExits: ['S', 'N'] }))).toBe('path:NS')
    expect(cardForCell(c({ kind: 'room', roomId: 'garrison' }))).toBe('garrison')
    expect(cardForCell(c({ kind: 'special', roomId: 'currency_vault' }))).toBe('currency_vault')
  })
  it('returns null when no card can produce the tile', () => {
    expect(cardForCell(c({ kind: 'path' }))).toBeNull()
    expect(cardForCell(c({ kind: 'room', roomId: 'legion_barracks' }))).toBeNull()
    expect(cardForCell(c({ kind: 'special', roomId: 'architect_chamber' }))).toBeNull()
    expect(cardForCell(c({}))).toBeNull()
  })
})

describe('taking a tile off the grid (Plan mode)', () => {
  it('back to hand: the cell empties, the card returns and is selected; Ctrl+Z restores both', () => {
    const placed = run(createInitialState(), { type: 'card/add', code: 'path:NS' }, { type: 'card/place', index: 0, ...at('E1') })
    const s = reducer(placed, remove('E1', true))
    expect(cellAt(s, 'E1').kind).toBe('empty')
    expect(s.temple.cards).toEqual(['path:NS'])
    expect(s.ui.selectedCard).toBe(0)
    expect(s.ui.message?.text).toMatch(/E1 back in hand/)
    const undone = reducer(s, { type: 'history/undo' })
    expect(cellAt(undone, 'E1').kind).toBe('path')
    expect(undone.temple.cards).toEqual([])
  })

  it('a full hand gets nothing back; the tile is still removed', () => {
    const s0 = createInitialState({ ...build({ E1: 'path:NS' }), cards: ['garrison', 'smithy', 'armoury', 'commander', 'generator', 'path:EW'] })
    const s = reducer(s0, remove('E1', true))
    expect(cellAt(s, 'E1').kind).toBe('empty')
    expect(s.temple.cards).toHaveLength(6)
    expect(s.ui.message?.text).toMatch(/hand is full/)
  })

  it('tiles no card can make (conversion results, unknown Path) are just removed', () => {
    const s = reducer(createInitialState(build({ D2: 'legion_barracks' })), remove('D2', true))
    expect(cellAt(s, 'D2').kind).toBe('empty')
    expect(s.temple.cards).toEqual([])
    expect(s.ui.message?.text).toMatch(/no matching card/)
  })

  it('Remove (without hand) never adds a card', () => {
    const s = reducer(createInitialState(build({ E1: 'path:NS' })), remove('E1', false))
    expect(cellAt(s, 'E1').kind).toBe('empty')
    expect(s.temple.cards).toEqual([])
  })

  it('a restricted room leaves its console-offered slot behind', () => {
    const s = run(createInitialState(), paint('A5', { kind: 'slot' }), paint('A5', { kind: 'room', roomId: 'currency_vault' }), remove('A5', true))
    expect(cellAt(s, 'A5')).toMatchObject({ kind: 'empty', restrictedSlot: true })
    expect(s.temple.cards).toEqual(['currency_vault'])
  })

  it('removing an empty cell changes nothing', () => {
    const s0 = createInitialState()
    expect(reducer(s0, remove('E1', true))).toBe(s0)
  })
})

describe('brush (Edit mode)', () => {
  it('paints Paths and rooms with the right cell kind and selects the cell', () => {
    const s = run(
      createInitialState(),
      paint('E1', { kind: 'path', exits: ['S', 'N'] }),
      paint('E2', { kind: 'path', exits: null }),
      paint('D2', { kind: 'room', roomId: 'garrison' }),
      paint('C2', { kind: 'room', roomId: 'legion_barracks' }),
      paint('G7', { kind: 'room', roomId: 'architect_chamber' }),
    )
    expect(cellAt(s, 'E1')).toMatchObject({ kind: 'path', pathExits: ['N', 'S'], confirmedByUser: true })
    expect(cellAt(s, 'E2').kind).toBe('path')
    expect(cellAt(s, 'E2').pathExits).toBeUndefined()
    expect(cellAt(s, 'D2')).toMatchObject({ kind: 'room', roomId: 'garrison' })
    expect(cellAt(s, 'C2')).toMatchObject({ kind: 'room', roomId: 'legion_barracks' })
    expect(cellAt(s, 'G7')).toMatchObject({ kind: 'special', roomId: 'architect_chamber' })
    expect(s.ui.selectedCell).toEqual(at('G7'))
    expect(s.history.past).toHaveLength(5)
  })

  it('GRID-7: painting the Architect elsewhere moves it', () => {
    const s = run(createInitialState(), paint('G7', { kind: 'room', roomId: 'architect_chamber' }), paint('B3', { kind: 'room', roomId: 'architect_chamber' }))
    expect(cellAt(s, 'G7').kind).toBe('empty')
    expect(s.temple.architect).toMatchObject(at('B3'))
  })

  it('repainting the same content is a no-op and keeps the tier the user entered', () => {
    const s0 = createInitialState(build({ D2: 'garrison@2' }))
    const s = reducer(s0, paint('D2', { kind: 'room', roomId: 'garrison' }))
    expect(s.temple).toBe(s0.temple)
    expect(s.history.past).toHaveLength(0)
    expect(cellAt(s, 'D2').tier).toBe(2)
  })

  it('a different room replaces the content and drops the old tier', () => {
    const s = reducer(createInitialState(build({ D2: 'garrison@2' })), paint('D2', { kind: 'room', roomId: 'smithy' }))
    expect(cellAt(s, 'D2')).toMatchObject({ kind: 'room', roomId: 'smithy' })
    expect(cellAt(s, 'D2').tier).toBeUndefined()
  })

  it('eraser (also right-click) clears content but keeps a Restricted slot; slot brush toggles it', () => {
    let s = run(createInitialState(), paint('H4', { kind: 'slot' }), paint('H4', { kind: 'room', roomId: 'uniques_vault' }))
    expect(cellAt(s, 'H4')).toMatchObject({ kind: 'special', roomId: 'uniques_vault', restrictedSlot: true })
    s = reducer(s, paint('H4', { kind: 'erase' }))
    expect(cellAt(s, 'H4')).toMatchObject({ kind: 'empty', restrictedSlot: true })
    s = reducer(s, paint('H4', { kind: 'slot' }))
    expect(cellAt(s, 'H4').restrictedSlot).toBeFalsy()
    const before = s.history.past.length
    expect(reducer(s, paint('H4', { kind: 'erase' })).history.past).toHaveLength(before)
  })

  it('painting is undoable step by step', () => {
    const s = run(createInitialState(), paint('E1', { kind: 'path', exits: ['N', 'S'] }), paint('E1', { kind: 'room', roomId: 'garrison' }), { type: 'history/undo' })
    expect(cellAt(s, 'E1')).toMatchObject({ kind: 'path', pathExits: ['N', 'S'] })
  })
})
