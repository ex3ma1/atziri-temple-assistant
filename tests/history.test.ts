import { describe, expect, it } from 'vitest'
import { type Action, type AppState, HISTORY_LIMIT, createInitialState, reducer } from '../src/state/store'
import { getCell } from '../src/domain/state'

const run = (s: AppState, ...actions: Action[]) => actions.reduce(reducer, s)
const withHand = () => run(createInitialState(), { type: 'card/add', code: 'path:NS' }, { type: 'card/add', code: 'garrison' })

describe('undo / redo', () => {
  it('undo restores the grid and the card; redo re-applies the placement', () => {
    const placed = run(withHand(), { type: 'card/place', index: 0, x: 4, y: 8 })
    expect(getCell(placed.temple, 4, 8).kind).toBe('path')
    const undone = reducer(placed, { type: 'history/undo' })
    expect(getCell(undone.temple, 4, 8).kind).toBe('empty')
    expect(undone.temple.cards).toEqual(['path:NS', 'garrison'])
    const redone = reducer(undone, { type: 'history/redo' })
    expect(getCell(redone.temple, 4, 8).kind).toBe('path')
    expect(redone.temple.cards).toEqual(['garrison'])
  })

  it('refused placements and UI actions are not recorded', () => {
    const s = withHand()
    const before = s.history.past.length
    const after = run(s, { type: 'card/place', index: 0, x: 0, y: 0 }, { type: 'ui/selectCard', index: 1 }, { type: 'ui/view', view: 'square' })
    expect(after.history.past.length).toBe(before)
  })

  it('preferences survive undo (objective, profile, area level)', () => {
    const s = run(
      withHand(),
      { type: 'card/place', index: 0, x: 4, y: 8 },
      { type: 'temple/objective', objective: 'farming' },
      { type: 'temple/settings', templeAreaLevel: 80 },
      { type: 'history/undo' },
    )
    expect(getCell(s.temple, 4, 8).kind).toBe('empty')
    expect(s.temple.objective).toBe('farming')
    expect(s.temple.templeAreaLevel).toBe(80)
  })

  it('a new change after undo clears the redo stack', () => {
    const s = run(withHand(), { type: 'card/place', index: 0, x: 4, y: 8 }, { type: 'history/undo' }, { type: 'card/remove', index: 1 })
    expect(s.history.future).toHaveLength(0)
    expect(reducer(s, { type: 'history/redo' })).toBe(s)
  })

  it('loading and resetting a temple are undoable', () => {
    const placed = run(withHand(), { type: 'card/place', index: 0, x: 4, y: 8 })
    const reset = reducer(placed, { type: 'temple/reset' })
    expect(getCell(reset.temple, 4, 8).kind).toBe('empty')
    expect(getCell(reducer(reset, { type: 'history/undo' }).temple, 4, 8).kind).toBe('path')
  })

  it(`history is capped at ${HISTORY_LIMIT} steps`, () => {
    let s = createInitialState()
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) s = reducer(s, { type: 'cell/toggleRestrictedSlot', x: i % 9, y: Math.floor(i / 9) % 9 })
    expect(s.history.past).toHaveLength(HISTORY_LIMIT)
  })
})
