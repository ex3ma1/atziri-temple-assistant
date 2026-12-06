import { describe, expect, it } from 'vitest'
import { ATZIRI_NODE, FOYER_NODE, buildGraph, edgeKey, linkState } from '../src/graph/connections'
import { reachableFromFoyer } from '../src/graph/reachability'
import { deriveTemple } from '../src/engine/derive'
import { build, idx } from './helpers'

const link = (spec: Record<string, string>, a: string, b: string) => linkState(buildGraph(build(spec)), idx(a), idx(b))

describe('links (CONN-*)', () => {
  it('CONN-1: adjacent Paths link even when their printed exits do not face each other', () => {
    expect(link({ E1: 'path:NS', F1: 'path:NS' }, 'E1', 'F1')).toBe('strict')
  })

  it('CONN-2: a Path links to an adjacent room regardless of its exits', () => {
    expect(link({ E1: 'path:NS', D1: 'garrison' }, 'E1', 'D1')).toBe('strict')
  })

  it('CONN-3: a Path links to a Generator only if its exit faces it; unknown shape is unverified', () => {
    expect(link({ E1: 'path:NE', F1: 'generator' }, 'E1', 'F1')).toBe('strict')
    expect(link({ E1: 'path:NS', F1: 'generator' }, 'E1', 'F1')).toBeNull()
    expect(link({ E1: 'path:?', F1: 'generator' }, 'E1', 'F1')).toBe('lenient')
  })

  it('CONN-4: rooms link only when they interact', () => {
    expect(link({ D1: 'garrison', D2: 'commander' }, 'D1', 'D2')).toBe('strict')
    expect(link({ D1: 'garrison', D2: 'smithy' }, 'D1', 'D2')).toBeNull()
    expect(link({ D1: 'thaumaturge', D2: 'alchemy_lab' }, 'D1', 'D2')).toBe('strict')
  })

  it('CONN-5: a Generator links to its upgraders only', () => {
    expect(link({ D1: 'generator', D2: 'thaumaturge' }, 'D1', 'D2')).toBe('strict')
    expect(link({ D1: 'generator', D2: 'smithy' }, 'D1', 'D2')).toBeNull()
  })

  it('CONN-6: Legion Barracks never links to a Commander', () => {
    expect(link({ D1: 'legion_barracks', D2: 'commander' }, 'D1', 'D2')).toBeNull()
  })

  it('CONN-7: two Armouries on one Garrison — which one links is order-dependent', () => {
    const g = buildGraph(build({ D2: 'garrison', C2: 'armoury', E2: 'armoury' }))
    expect(linkState(g, idx('D2'), idx('C2'))).toBe('lenient')
    expect(g.byKey.get(edgeKey(idx('D2'), idx('E2')))?.rule).toBe('CONN-7')
  })

  it('CONN-8: vaults link only through Paths', () => {
    expect(link({ D1: 'treasure_vault', D2: 'smithy' }, 'D1', 'D2')).toBeNull()
    expect(link({ A5: 'currency_vault', B5: 'path:EW' }, 'A5', 'B5')).toBe('strict')
  })

  it('GRID-8: the Architect links to adjacent rooms', () => {
    expect(link({ G7: 'architect_chamber', G6: 'garrison' }, 'G7', 'G6')).toBe('strict')
  })

  it('GRID-5/GRID-6: Foyer links to E1, Atziri to E9', () => {
    const g = buildGraph(build({ E1: 'path:NS', E9: 'path:NS' }))
    expect(linkState(g, FOYER_NODE, idx('E1'))).toBe('strict')
    expect(linkState(g, ATZIRI_NODE, idx('E9'))).toBe('strict')
  })
})

describe('reachability (CONN-9)', () => {
  const corridor = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`E${i + 1}`, 'path:NS']))

  it('a full central corridor links Atziri to the Foyer', () => {
    const d = deriveTemple(build(corridor))
    expect(d.atziri).toEqual({ strict: true, lenient: true })
  })

  it('test 3: a room not linked to the Foyer is inactive', () => {
    const d = deriveTemple(build({ E1: 'path:NS', B5: 'smithy' }))
    expect(d.cells[idx('B5')]!.status).toBe('disconnected')
    expect(d.cells[idx('E1')]!.status).toBe('connected')
  })

  it('test 12: removing a critical Path cuts everything downstream', () => {
    const { E5: _cut, ...broken } = corridor
    const d = deriveTemple(build({ ...broken, F7: 'smithy' }))
    expect(d.cells[idx('E4')]!.status).toBe('connected')
    expect(d.cells[idx('E6')]!.status).toBe('disconnected')
    expect(d.cells[idx('F7')]!.status).toBe('disconnected')
    expect(d.atziri.strict).toBe(false)
  })

  it('rooms are traversable (CONN-10): Foyer → Path → room → Path', () => {
    const g = buildGraph(build({ E1: 'path:NS', E2: 'garrison', E3: 'path:NS' }))
    expect(reachableFromFoyer(g, 'strict').has(idx('E3'))).toBe(true)
  })

  it('a link that exists only in the lenient world marks the room as uncertain', () => {
    const d = deriveTemple(build({ E1: 'path:?', F1: 'generator' }))
    expect(d.cells[idx('F1')]!.status).toBe('uncertain')
  })
})
