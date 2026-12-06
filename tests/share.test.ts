import { describe, expect, it } from 'vitest'
import { decodeShare, encodeShare, shareCodeFromHash, shareUrl } from '../src/persistence/share'
import type { Cell, TempleState } from '../src/domain/types'
import { build } from './helpers'

const content = (c: Cell) => [c.kind, c.roomId ?? '', c.pathExits?.join('') ?? '', c.tier ?? '', c.medallion ?? '', c.completed ? 1 : 0, c.restrictedSlot ? 1 : 0].join('|')

function rich(): TempleState {
  const s = build({
    E1: 'path:NS',
    E2: 'path:?',
    D2: 'garrison@2+q',
    G7: 'architect_chamber',
    A5: 'slot',
    A6: 'royal_access_chamber',
    C3: 'sacrificial_chamber@3',
  })
  const grid = s.grid.map((c) => (c.roomId === 'royal_access_chamber' ? { ...c, completed: true, restrictedSlot: true } : c))
  return {
    ...s,
    grid,
    cards: ['path:NESW', 'smithy', 'currency_vault'],
    progression: { royalAccessUnlocked: true, royalAccessPlaced: true, royalAccessCompleted: true, atziriUnlocked: false },
    objective: 'farming',
    farmingTarget: 'crafting',
    templeAreaLevel: 79,
    atlasNotables: ['transcendent_progress'],
    gameVersion: '1.0',
  }
}

describe('share links', () => {
  it('round-trips every cell, the hand, progression and settings', () => {
    const original = rich()
    const r = decodeShare(encodeShare(original))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.warnings).toEqual([])
    expect(r.state.grid.map(content)).toEqual(original.grid.map(content))
    expect(r.state.cards).toEqual(original.cards)
    expect(r.state.progression).toEqual(original.progression)
    expect(r.state.objective).toBe('farming')
    expect(r.state.farmingTarget).toBe('crafting')
    expect(r.state.templeAreaLevel).toBe(79)
    expect(r.state.atlasNotables).toEqual(['transcendent_progress'])
    expect(r.state.gameVersion).toBe('1.0')
    expect(r.state.architect).toEqual({ x: 6, y: 2, discovered: true })
  })

  it('stays short enough for a link even for a busy temple', () => {
    const busy = build(Object.fromEntries('ABCDEFGHI'.split('').flatMap((col) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((row) => [`${col}${row}`, row % 2 ? 'path:NESW' : 'garrison@2']))))
    expect(shareUrl(busy, { origin: 'https://ex3ma1.github.io', pathname: '/atziri-temple-assistant/' }).length).toBeLessThan(2000)
  })

  it('rejects damaged codes and unknown rooms (test 19)', () => {
    expect(decodeShare('%%%').ok).toBe(false)
    expect(decodeShare(btoa(JSON.stringify({ v: 1, c: ['10:garison'] }))).ok).toBe(false)
    expect(decodeShare(btoa(JSON.stringify({ v: 2, c: [] }))).ok).toBe(false)
  })

  it('reads the code from a URL hash', () => {
    expect(shareCodeFromHash('#t=abc_DEF-123')).toBe('abc_DEF-123')
    expect(shareCodeFromHash('#other')).toBeNull()
  })
})
