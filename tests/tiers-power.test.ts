import { describe, expect, it } from 'vitest'
import { deriveTemple } from '../src/engine/derive'
import { TRANSCENDENT_PROGRESS } from '../src/domain/types'
import { build, idx } from './helpers'

const tier = (spec: Record<string, string>, label: string, tp = false) => {
  let s = build(spec)
  if (tp) s = { ...s, atlasNotables: [TRANSCENDENT_PROGRESS] }
  return deriveTemple(s).cells[idx(label)]!.tier!
}

describe('tiers', () => {
  it('TIER-10: Garrison + Commander + Armoury → tier 3', () => {
    const t = tier({ D2: 'garrison', C2: 'commander', E2: 'armoury' }, 'D2')
    expect([t.strict, t.lenient]).toEqual([3, 3])
  })

  it('TIER-3: two upgraders of the same type count once', () => {
    const t = tier({ D2: 'garrison', C2: 'armoury', E2: 'armoury' }, 'D2')
    expect(t.strict).toBe(2)
  })

  it('test 7: default cap 3, cap 4 with Transcendent Progress', () => {
    const spec = { D2: 'garrison+q', C2: 'commander', E2: 'armoury' }
    expect(tier(spec, 'D2').strict).toBe(3)
    expect(tier(spec, 'D2', true).strict).toBe(4)
  })

  it('test 8 (redefined, TIER-4): Alchemy Lab — one Thaumaturge → 2, two → 3', () => {
    expect(tier({ D2: 'alchemy_lab', C2: 'thaumaturge' }, 'D2').strict).toBe(2)
    expect(tier({ D2: 'alchemy_lab', C2: 'thaumaturge', E2: 'thaumaturge' }, 'D2').strict).toBe(3)
  })

  it('TIER-5: Commander tier = linked Garrisons (1 → I, 2 → II, 3+ → III)', () => {
    expect(tier({ D2: 'commander', C2: 'garrison' }, 'D2').strict).toBe(1)
    expect(tier({ D2: 'commander', C2: 'garrison', E2: 'transcendent_barracks' }, 'D2').strict).toBe(2)
    expect(tier({ D2: 'commander', C2: 'garrison', E2: 'garrison', D3: 'garrison', D1: 'garrison' }, 'D2', true).strict).toBe(3)
  })

  it('TIER-5/CONN-6: Legion Barracks does not count for a Commander', () => {
    expect(tier({ D2: 'commander', C2: 'garrison', E2: 'legion_barracks' }, 'D2').strict).toBe(1)
  })

  it('TIER-6: Thaumaturge tier equals the adjacent Sacrificial Chamber tier', () => {
    expect(tier({ D2: 'thaumaturge', C2: 'sacrificial_chamber@1' }, 'D2').strict).toBe(1)
    expect(tier({ D2: 'thaumaturge', C2: 'sacrificial_chamber@3' }, 'D2').strict).toBe(3)
  })

  it('test 9 (TIER-7): Flesh Surgeon follows the highest adjacent Synthflesh Lab tier', () => {
    // Synthflesh Lab D2: base 1 + Flesh Surgeon = 2  →  Flesh Surgeon C2 = 2
    expect(tier({ D2: 'synthflesh_lab', C2: 'flesh_surgeon' }, 'C2').strict).toBe(2)
  })

  it('TIER-11/11u: Legion Barracks = 2 + Armoury; the Spymaster bonus is only "possible"', () => {
    const t = tier({ D2: 'legion_barracks', C2: 'armoury', E2: 'spymaster' }, 'D2', true)
    expect([t.strict, t.lenient]).toEqual([3, 4])
    expect(t.parts.find((p) => p.rule === 'TIER-11u')?.lenientOnly).toBe(true)
  })

  it('TIER-12u: Transcendent Barracks next to its Synthflesh Lab is 2 (strict) – 3 (lenient)', () => {
    const t = tier({ D2: 'transcendent_barracks', C2: 'synthflesh_lab' }, 'D2')
    expect([t.strict, t.lenient]).toEqual([2, 3])
  })

  it('manual tiers (TIER-8/9) are taken from the input', () => {
    const t = tier({ D2: 'sacrificial_chamber@2' }, 'D2')
    expect(t.manual).toBe(true)
    expect(t.strict).toBe(2)
  })

  it('an observed tier outside the computed range is reported as a mismatch', () => {
    const s = build({ D2: 'garrison@3', C2: 'commander' })
    const d = deriveTemple(s)
    expect(d.cells[idx('D2')]!.tier!.mismatch).toBe(true)
    expect(d.warnings.some((w) => w.message.includes('you entered tier 3'))).toBe(true)
  })
})

describe('power (POWER-*)', () => {
  // Foyer → E1 (N S) → E2 (N S) …; Generator at F1 faced by E1's E exit.
  const base = { E1: 'path:NES', F1: 'generator' }

  it('POWER-1/6: a Generator powers a Smithy two Path cells away (both worlds)', () => {
    // E2 needs a printed W exit toward the Smithy for the strict world (POWER-7).
    const d = deriveTemple(build({ ...base, E2: 'path:NSW', D2: 'smithy' }))
    expect(d.cells[idx('D2')]!.power).toMatchObject({ strict: 1, lenient: 1 })
    expect(d.cells[idx('D2')]!.tier!.strict).toBe(2)
  })

  it('test 10: strict range for a tier-1 Generator is 3 steps; the lenient world reaches one further', () => {
    // E1 (1) → E2 (2) → E3 (3) → room at D3 is step 4: lenient only.
    const d = deriveTemple(build({ ...base, E2: 'path:NS', E3: 'path:NS', D3: 'smithy' }))
    expect(d.cells[idx('D3')]!.power).toMatchObject({ strict: 0, lenient: 1 })
  })

  it('POWER-6: a Path that does not face the Generator does not carry its power', () => {
    const d = deriveTemple(build({ E1: 'path:NS', F1: 'generator', D1: 'smithy' }))
    expect(d.cells[idx('D1')]!.power).toMatchObject({ strict: 0, lenient: 0 })
  })

  it('POWER-5: power does not travel through rooms', () => {
    const d = deriveTemple(build({ ...base, E2: 'garrison', E3: 'path:NS', D3: 'smithy' }))
    expect(d.cells[idx('D3')]!.power!.lenient).toBe(0)
  })

  it('POWER-7: strict propagation needs printed exits facing each other', () => {
    // E2 has no S exit, so in the strict world E1 → E2 is not a power link.
    const d = deriveTemple(build({ ...base, E2: 'path:NE', D2: 'smithy' }))
    expect(d.cells[idx('D2')]!.power).toMatchObject({ strict: 0, lenient: 1 })
  })

  it('test 11: Golem Works gains +1 per Generator, at most 2', () => {
    // Two Generators (D1, F1) both feed E1; their power runs E1 → E2 → E3 → Golem Works at D3.
    const d = deriveTemple(
      build({ E1: 'path:NESW', F1: 'generator', D1: 'generator', E2: 'path:NS', E3: 'path:NSW', D3: 'golem_works' }),
    )
    const gw = d.cells[idx('D3')]!
    expect(gw.power!.cap).toBe(2)
    expect(gw.power!.lenient).toBe(2)
    expect(gw.tier!.lenient).toBe(3)
  })
})
