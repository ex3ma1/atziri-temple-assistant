import { describe, expect, it } from 'vitest'
import { PATH_SHAPES, encodeCard, exitsCode, isValidPathShape, parseCard, pathShapeKind } from '../src/domain/cards'

describe('CARD-4: Path shapes', () => {
  it('there are exactly 11 distinct 2-, 3- and 4-way shapes', () => {
    const codes = PATH_SHAPES.map(exitsCode)
    expect(new Set(codes).size).toBe(11)
    expect(PATH_SHAPES.every(isValidPathShape)).toBe(true)
  })

  it('kinds: 2 straights, 4 corners, 4 T-junctions, 1 cross', () => {
    const count = (k: string) => PATH_SHAPES.filter((s) => pathShapeKind(s) === k).length
    expect(count('straight')).toBe(2)
    expect(count('corner')).toBe(4)
    expect(count('t-junction')).toBe(4)
    expect(count('cross')).toBe(1)
  })

  it('1-way (dead-end) tiles are not valid shapes', () => {
    expect(isValidPathShape(['N'])).toBe(false)
  })
})

describe('card codes', () => {
  it('parses and normalises path cards', () => {
    expect(parseCard('path:SN')).toEqual({ type: 'path', exits: ['N', 'S'] })
    expect(parseCard('path:NES')).toEqual({ type: 'path', exits: ['N', 'E', 'S'] })
  })

  it.each(['path:N', 'path:NNS', 'path:XY', 'path:'])('rejects invalid path code %s', (code) => {
    expect(parseCard(code)).toBeNull()
  })

  it('regular and restricted rooms', () => {
    expect(parseCard('garrison')).toEqual({ type: 'room', roomId: 'garrison' })
    expect(parseCard('treasure_vault')).toEqual({ type: 'room', roomId: 'treasure_vault' })
    expect(parseCard('royal_access_chamber')).toEqual({ type: 'restricted', roomId: 'royal_access_chamber' })
  })

  it('conversion-only rooms, Architect and Atziri are never cards', () => {
    expect(parseCard('legion_barracks')).toBeNull()
    expect(parseCard('transcendent_barracks')).toBeNull()
    expect(parseCard('architect_chamber')).toBeNull()
    expect(parseCard('atziri_chamber')).toBeNull()
  })

  it('test 19: unknown ids are rejected, not fuzzy-matched', () => {
    expect(parseCard('garison')).toBeNull()
  })

  it('encode/parse round-trip', () => {
    for (const code of ['path:NS', 'path:NESW', 'smithy', 'currency_vault']) {
      expect(encodeCard(parseCard(code)!)).toBe(code)
    }
  })
})
