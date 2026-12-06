import type { Cell, Dir, TempleState } from '../domain/types'
import { DIRS, OPPOSITE, cellIndex, inGrid, step } from '../domain/coords'
import { getRoom } from '../domain/catalog'

/**
 * Generator power (POWER-1..8) computed in two worlds:
 *  strict  — range T1 3 / T2 4 / T3 5 / T4 5, the powered room itself counts as a step,
 *            propagation only along printed exits facing each other, generator must be linked to the Foyer;
 *  lenient — range 2 + tier Path cells plus the adjacent room, propagation along any adjacency,
 *            unknown Path shapes allowed.
 * Power travels only through Path cells (POWER-5) and the first Path must face the Generator (POWER-6).
 */

export const STRICT_RANGE: Readonly<Record<number, number>> = { 1: 3, 2: 4, 3: 5, 4: 5 }
export const lenientPathCells = (tier: number) => 2 + tier

export interface GeneratorTier {
  strict: number
  lenient: number
}

export interface PowerResult {
  /** room cell index → indices of Generators powering it */
  strict: Map<number, Set<number>>
  lenient: Map<number, Set<number>>
  pathsStrict: Set<number>
  pathsLenient: Set<number>
}

export function isPowerable(roomId: string | undefined): boolean {
  return (getRoom(roomId)?.powerTiers ?? 0) > 0
}

function exitsKnown(c: Cell): c is Cell & { pathExits: Dir[] } {
  return c.kind === 'path' && c.pathExits !== undefined
}

function addPower(map: Map<number, Set<number>>, room: number, gen: number) {
  let s = map.get(room)
  if (!s) map.set(room, (s = new Set()))
  s.add(gen)
}

function spread(
  state: TempleState,
  gen: Cell,
  genIdx: number,
  maxPathDist: number,
  maxRoomDist: number,
  strict: boolean,
  out: Map<number, Set<number>>,
  paths: Set<number>,
) {
  const at = (x: number, y: number) => state.grid[cellIndex(x, y)]!
  const dist = new Map<number, number>()
  const queue: Cell[] = []

  for (const d of DIRS) {
    const p = step(gen, d)
    if (!inGrid(p.x, p.y)) continue
    const c = at(p.x, p.y)
    if (c.kind !== 'path') continue
    const facing = exitsKnown(c) ? c.pathExits.includes(OPPOSITE[d]) : !strict
    if (!facing || maxPathDist < 1) continue
    dist.set(cellIndex(c.x, c.y), 1)
    queue.push(c)
  }

  while (queue.length > 0) {
    const p = queue.shift()!
    const pi = cellIndex(p.x, p.y)
    const d = dist.get(pi)!
    paths.add(pi)
    const dirs: readonly Dir[] = strict ? (exitsKnown(p) ? p.pathExits : []) : DIRS
    for (const dir of dirs) {
      const n = step(p, dir)
      if (!inGrid(n.x, n.y)) continue
      const c = at(n.x, n.y)
      const ni = cellIndex(n.x, n.y)
      if (c.kind === 'path') {
        if (strict && !(exitsKnown(c) && c.pathExits.includes(OPPOSITE[dir]))) continue
        if (d + 1 <= maxPathDist && !dist.has(ni)) {
          dist.set(ni, d + 1)
          queue.push(c)
        }
      } else if (c.kind === 'room' && isPowerable(c.roomId) && d + 1 <= maxRoomDist) {
        addPower(out, ni, genIdx)
      }
    }
  }
}

export function computePower(
  state: TempleState,
  generatorTiers: ReadonlyMap<number, GeneratorTier>,
  reachStrict: ReadonlySet<number>,
): PowerResult {
  const result: PowerResult = { strict: new Map(), lenient: new Map(), pathsStrict: new Set(), pathsLenient: new Set() }
  for (const [gi, tier] of generatorTiers) {
    const gen = state.grid[gi]!
    if (reachStrict.has(gi)) {
      const range = STRICT_RANGE[tier.strict] ?? STRICT_RANGE[1]!
      spread(state, gen, gi, range - 1, range, true, result.strict, result.pathsStrict)
    }
    const cells = lenientPathCells(tier.lenient)
    spread(state, gen, gi, cells, cells + 1, false, result.lenient, result.pathsLenient)
  }
  return result
}
