import { describe, expect, it } from 'vitest'
import { checkPlacement, legalCells, placementContext } from '../src/placement/legality'
import { applyPlacement } from '../src/placement/apply'
import { createEmptyTemple, getCell } from '../src/domain/state'
import { parseCard } from '../src/domain/cards'
import { at, build } from './helpers'

function check(spec: Record<string, string>, code: string, label: string) {
  const p = at(label)
  return checkPlacement(placementContext(build(spec)), parseCard(code)!, p.x, p.y)
}

describe('PLACE-1/PLACE-2: Paths', () => {
  it('test 1: on an empty grid a Path with an exit toward the Foyer is legal at E1', () => {
    const r = check({}, 'path:NS', 'E1')
    expect(r.strict.legal).toBe(true)
    expect(r.strict.anchors[0]!.at).toBe('foyer')
  })

  it('a Path without an exit facing the Foyer cannot start the temple', () => {
    const r = check({}, 'path:EW', 'E1')
    expect(r.strict.legal).toBe(false)
    expect(r.lenient.legal).toBe(false)
    expect(r.strict.violations[0]!.rule).toBe('PLACE-2')
  })

  it('test 2 (redefined): only the NEW tile needs an exit toward the Path; the neighbour’s exits are irrelevant', () => {
    // E1 has no W exit, yet a Path at D1 with an E exit may attach to it.
    expect(check({ E1: 'path:NS' }, 'path:EW', 'D1').strict.legal).toBe(true)
    // F1 with N·W: the W exit faces E1 → legal although E1 has no E exit.
    expect(check({ E1: 'path:NS' }, 'path:NW', 'F1').strict.legal).toBe(true)
    // F1 with N·E: every exit points away from E1 → refused even though E1 is adjacent.
    expect(check({ E1: 'path:NS' }, 'path:NE', 'F1').strict.legal).toBe(false)
  })

  it('PLACE-2u: an exit facing only a room is unverified (lenient only)', () => {
    // D2's S exit faces the Garrison at D1; no Path is faced.
    const r = check({ E1: 'path:NS', D1: 'garrison' }, 'path:NS', 'D2')
    expect(r.strict.legal).toBe(false)
    expect(r.lenient.legal).toBe(true)
    expect(r.lenient.anchors[0]!.rule).toBe('PLACE-2u')
  })

  it('PLACE-1: occupied cells are refused', () => {
    expect(check({ E1: 'path:NS' }, 'path:NS', 'E1').lenient.legal).toBe(false)
  })
})

describe('PLACE-3/PLACE-4: rooms and Generators', () => {
  it('a room next to a linked Path is legal; next to nothing it is not', () => {
    expect(check({ E1: 'path:NS' }, 'smithy', 'D1').strict.legal).toBe(true)
    expect(check({ E1: 'path:NS' }, 'smithy', 'C1').strict.legal).toBe(false)
  })

  it('a room may attach to a room it interacts with, not to an unrelated one', () => {
    expect(check({ E1: 'path:NS', D1: 'garrison' }, 'commander', 'C1').strict.legal).toBe(true)
    expect(check({ E1: 'path:NS', D1: 'garrison' }, 'smithy', 'C1').strict.legal).toBe(false)
  })

  it('PLACE-4: a Generator needs a Path exit facing it', () => {
    expect(check({ E1: 'path:NE' }, 'generator', 'F1').strict.legal).toBe(true)
    expect(check({ E1: 'path:NS' }, 'generator', 'F1').lenient.legal).toBe(false)
    expect(check({ E1: 'path:?' }, 'generator', 'F1').strict.legal).toBe(false)
    expect(check({ E1: 'path:?' }, 'generator', 'F1').lenient.legal).toBe(true)
  })

  it('PLACE-4u: Generator next to a Thaumaturge only is unverified', () => {
    const r = check({ E1: 'path:NS', D1: 'thaumaturge' }, 'generator', 'C1')
    expect(r.strict.legal).toBe(false)
    expect(r.lenient.legal).toBe(true)
  })

  it('PLACE-5: only one Sacrificial Chamber', () => {
    expect(check({ E1: 'path:NS', D1: 'sacrificial_chamber' }, 'sacrificial_chamber', 'F1').lenient.legal).toBe(false)
  })

  it('PLACE-6: no Spymaster next to a Garrison linked to a Commander', () => {
    const r = check({ E1: 'path:NS', D1: 'garrison', C1: 'commander', E2: 'path:NS' }, 'spymaster', 'D2')
    expect(r.lenient.legal).toBe(false)
    expect(r.strict.violations.map((v) => v.rule)).toContain('PLACE-6')
  })

  it('CONN-6: a Commander cannot anchor on a Legion Barracks', () => {
    expect(check({ E1: 'path:NS', D1: 'legion_barracks' }, 'commander', 'C1').lenient.legal).toBe(false)
  })

  it('PLACE-8: strict refuses anchors that are not linked to the Foyer', () => {
    const r = check({ B5: 'path:NS' }, 'smithy', 'C5')
    expect(r.strict.legal).toBe(false)
    expect(r.strict.violations[0]!.rule).toBe('PLACE-8')
    expect(r.lenient.legal).toBe(true)
  })
})

describe('PLACE-7: Restricted rooms', () => {
  it('test 14: Royal Access Chamber only on a console-offered tile', () => {
    expect(check({ E1: 'path:NS' }, 'royal_access_chamber', 'A5').lenient.legal).toBe(false)
    expect(check({ E1: 'path:NS', A5: 'slot' }, 'royal_access_chamber', 'A5').strict.legal).toBe(true)
  })

  it('only one Royal Access Chamber', () => {
    expect(check({ A5: 'royal_access_chamber', A6: 'slot' }, 'royal_access_chamber', 'A6').lenient.legal).toBe(false)
  })
})

describe('test 22: legal cells are legal placements, not merely empty cells', () => {
  it('first move: only E1 accepts a straight N–S Path', () => {
    const cells = legalCells(placementContext(createEmptyTemple()), parseCard('path:NS')!)
    expect(cells.strict).toEqual([at('E1')])
  })
})

describe('conversions (CONV-*)', () => {
  it('test 5: Garrison next to a Synthflesh Lab becomes Transcendent Barracks', () => {
    const s = build({ E1: 'path:NS', D1: 'synthflesh_lab' })
    const r = applyPlacement(s, parseCard('garrison')!, 4, 7)
    expect(getCell(r.state, 4, 7).roomId).toBe('garrison') // E2 is not adjacent to D1
    const r2 = applyPlacement(s, parseCard('garrison')!, at('C1').x, at('C1').y)
    expect(getCell(r2.state, at('C1').x, at('C1').y).roomId).toBe('transcendent_barracks')
    expect(r2.events.some((e) => e.rule === 'CONV-2')).toBe(true)
  })

  it('test 6: placing a Spymaster converts adjacent Garrisons into Legion Barracks', () => {
    const s = build({ E1: 'path:NS', D1: 'garrison@1' })
    const p = at('D2')
    const r = applyPlacement(s, parseCard('spymaster')!, p.x, p.y)
    const g = getCell(r.state, at('D1').x, at('D1').y)
    expect(g.roomId).toBe('legion_barracks')
    expect(g.tier).toBeUndefined()
  })

  it('CONV-3: Synthflesh Lab turns a Legion Barracks into Transcendent Barracks', () => {
    const s = build({ E1: 'path:NS', D1: 'legion_barracks' })
    const p = at('C1')
    const r = applyPlacement(s, parseCard('synthflesh_lab')!, p.x, p.y)
    expect(getCell(r.state, at('D1').x, at('D1').y).roomId).toBe('transcendent_barracks')
  })

  it('CONV-4: converting a Garrison already linked to an Armoury is flagged as uncertain', () => {
    const s = build({ E1: 'path:NS', D1: 'garrison', D2: 'armoury' })
    const p = at('C1')
    const r = applyPlacement(s, parseCard('synthflesh_lab')!, p.x, p.y)
    expect(r.events.some((e) => e.kind === 'uncertain' && e.rule === 'CONV-4')).toBe(true)
  })
})
