import { describe, expect, it } from 'vitest'
import { type AppState, createInitialState, reducer } from '../src/state/store'
import { getCell } from '../src/domain/state'
import { medallionCard, medallionList, parseMedallion } from '../src/domain/medallions'
import { parseTempleState } from '../src/persistence/io'
import { decodeShare, encodeShare } from '../src/persistence/share'
import { recommendCard, recommendMedallions } from '../src/optimizer/recommend'

function run(state: AppState, ...actions: Parameters<typeof reducer>[1][]): AppState {
  return actions.reduce(reducer, state)
}

describe('medallion keys', () => {
  it("Uromoti's Medallion carries a regular room; other medallions go by id; anything else is unknown", () => {
    expect(parseMedallion('uromoti:garrison')).toEqual({ type: 'room', roomId: 'garrison' })
    expect(parseMedallion('quipolatl')).toMatchObject({ type: 'other', def: { id: 'quipolatl' } })
    for (const bad of ['uromoti', 'uromoti:nope', 'uromoti:royal_access_chamber', 'uromoti:architect_chamber', 'uromoti:legion_barracks', 'nope']) {
      expect(parseMedallion(bad)).toBeNull()
    }
    expect(medallionCard('uromoti:spymaster')).toBe('spymaster')
    expect(medallionCard('quipolatl')).toBeNull()
  })
})

describe('medallions in the store', () => {
  it('adding: a room medallion is selected right away; at most six; unknown ones refused', () => {
    let s = run(createInitialState(), { type: 'card/add', code: 'path:NS' }, { type: 'medallion/add', key: 'uromoti:garrison' })
    expect(s.temple.medallions).toEqual({ 'uromoti:garrison': 1 })
    expect(s.ui.selectedMedallion).toBe('uromoti:garrison')
    expect(s.ui.selectedCard).toBeNull()
    s = run(s, { type: 'medallion/add', key: 'quipolatl' })
    expect(s.ui.selectedMedallion).toBe('uromoti:garrison')
    for (let i = 0; i < 5; i++) s = reducer(s, { type: 'medallion/add', key: 'uromoti:generator' })
    expect(medallionList(s.temple.medallions)).toHaveLength(6)
    expect(s.ui.message?.kind).toBe('warn')
    const bad = reducer(createInitialState(), { type: 'medallion/add', key: 'uromoti:nope' })
    expect(bad.temple.medallions).toEqual({})
    expect(bad.ui.message?.kind).toBe('error')
  })

  it('a card and a medallion are never selected together', () => {
    let s = run(createInitialState(), { type: 'card/add', code: 'path:NS' }, { type: 'medallion/add', key: 'uromoti:garrison' })
    s = reducer(s, { type: 'ui/selectCard', index: 0 })
    expect([s.ui.selectedCard, s.ui.selectedMedallion]).toEqual([0, null])
    s = reducer(s, { type: 'ui/selectMedallion', key: 'uromoti:garrison' })
    expect([s.ui.selectedCard, s.ui.selectedMedallion]).toEqual([null, 'uromoti:garrison'])
    // Only medallions that place a room can be selected.
    s = run(s, { type: 'medallion/add', key: 'quipolatl' }, { type: 'ui/selectMedallion', key: 'quipolatl' })
    expect(s.ui.selectedMedallion).toBeNull()
  })

  it('MED-1: placing puts the room on the grid like its Room Card and uses the medallion up — one undo step', () => {
    const before = run(createInitialState(), { type: 'medallion/add', key: 'uromoti:garrison' }, { type: 'medallion/add', key: 'uromoti:garrison' })
    const s = reducer(before, { type: 'medallion/place', key: 'uromoti:garrison', x: 4, y: 8 })
    expect(getCell(s.temple, 4, 8)).toMatchObject({ kind: 'room', roomId: 'garrison', confirmedByUser: true })
    expect(s.temple.medallions).toEqual({ 'uromoti:garrison': 1 })
    expect(s.ui.selectedMedallion).toBeNull()
    expect(s.ui.message?.text).toContain("Uromoti's Medallion: Guardhouse placed at")
    const undone = reducer(s, { type: 'history/undo' })
    expect(undone.temple.medallions).toEqual({ 'uromoti:garrison': 2 })
    expect(getCell(undone.temple, 4, 8).kind).toBe('empty')
  })

  it('an illegal cell is refused with the rule id and the medallion is kept', () => {
    const s = run(createInitialState(), { type: 'medallion/add', key: 'uromoti:garrison' }, { type: 'medallion/place', key: 'uromoti:garrison', x: 0, y: 0 })
    expect(getCell(s.temple, 0, 0).kind).toBe('empty')
    expect(s.temple.medallions).toEqual({ 'uromoti:garrison': 1 })
    expect(s.ui.message?.kind).toBe('error')
    expect(s.ui.message?.text).toMatch(/PLACE-\d/)
    // A medallion that is not held places nothing.
    const none = reducer(createInitialState(), { type: 'medallion/place', key: 'uromoti:garrison', x: 4, y: 8 })
    expect(getCell(none.temple, 4, 8).kind).toBe('empty')
  })

  it('removing one; a new temple keeps the medallions (they carry over in game), loading takes the loaded ones', () => {
    let s = run(createInitialState(), { type: 'medallion/add', key: 'uromoti:spymaster' }, { type: 'medallion/add', key: 'quipolatl' }, { type: 'medallion/remove', key: 'uromoti:spymaster' })
    expect(s.temple.medallions).toEqual({ quipolatl: 1 })
    expect(s.ui.selectedMedallion).toBeNull()
    s = reducer(s, { type: 'temple/reset' })
    expect(s.temple.medallions).toEqual({ quipolatl: 1 })
    s = reducer(s, { type: 'temple/load', temple: createInitialState().temple })
    expect(s.temple.medallions).toEqual({})
  })
})

describe('medallions saved and shared', () => {
  it('import keeps known medallions, skips unknown ones and caps the total at six', () => {
    const r = parseTempleState({ ...createInitialState().temple, medallions: { 'uromoti:garrison': 2, nope: 1, quipolatl: 1.5, 'uromoti:generator': 9 } })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.medallions).toEqual({ 'uromoti:garrison': 2, 'uromoti:generator': 4 })
    expect(r.warnings.join(' ')).toMatch(/Unknown medallion "nope"/)
    expect(r.warnings.join(' ')).toMatch(/whole number/)
    expect(r.warnings.join(' ')).toMatch(/At most 6/)
  })

  it('share links carry them', () => {
    const s = run(createInitialState(), { type: 'medallion/add', key: 'uromoti:spymaster' }, { type: 'medallion/add', key: 'quipolatl' })
    const back = decodeShare(encodeShare(s.temple))
    expect(back.ok && back.state.medallions).toEqual({ 'uromoti:spymaster': 1, quipolatl: 1 })
  })
})

describe('medallions in recommendations', () => {
  it('each kind of room medallion gets its best cell; a weak one may be kept for later', () => {
    const s = run(createInitialState(), { type: 'medallion/add', key: 'uromoti:garrison' }, { type: 'medallion/add', key: 'quipolatl' })
    const hints = recommendMedallions(s.temple)
    expect([...hints.keys()]).toEqual(['uromoti:garrison'])
    expect(hints.get('uromoti:garrison')?.cell).toMatch(/^[A-I][1-9]$/)
    const rec = recommendCard(s.temple, 'garrison', 'medallion')!
    if (rec.best && !rec.best.beneficial) expect(rec.advice.join(' ')).toContain('keep the medallion')
    expect(rec.advice.join(' ')).not.toContain('Unused cards are discarded')
  })
})
