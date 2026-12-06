import type { Cell, Point, TempleState } from '../domain/types'
import { TRANSCENDENT_PROGRESS } from '../domain/types'
import { cellIndex, cellLabel, gridNeighbours } from '../domain/coords'
import { getRoom, maxDefinedTier } from '../domain/catalog'
import { SPECIAL_TIERS, upgradesOf } from '../data/interactions'
import type { RuleId } from '../data/rules'
import { type Graph, linkState } from '../graph/connections'
import type { GeneratorTier, PowerResult } from '../power/power'

export interface TierPart {
  label: string
  amount: number
  rule: RuleId
  /** Counted only in the lenient world. */
  lenientOnly: boolean
  from?: Point
}

export interface TierInfo {
  roomId: string
  strict: number
  lenient: number
  cap: number
  parts: TierPart[]
  manual: boolean
  observed?: number
  /** The tier the user observed in game is outside [strict, lenient]. */
  mismatch: boolean
}

export function tierCapFor(state: TempleState): number {
  return state.atlasNotables.includes(TRANSCENDENT_PROGRESS) ? 4 : 3
}

function name(id: string): string {
  return getRoom(id)?.name ?? id
}

interface Linked {
  cell: Cell
  idx: number
  link: 'strict' | 'lenient'
}

function linkedNeighbours(state: TempleState, graph: Graph, cell: Cell): Linked[] {
  const me = cellIndex(cell.x, cell.y)
  const out: Linked[] = []
  for (const n of gridNeighbours(cell.x, cell.y)) {
    const idx = cellIndex(n.x, n.y)
    const link = linkState(graph, me, idx)
    if (link) out.push({ cell: state.grid[idx]!, idx, link })
  }
  return out
}

function finish(cell: Cell, roomId: string, cap: number, strict: number, lenient: number, parts: TierPart[], manual: boolean): TierInfo {
  const roomCap = Math.min(cap, maxDefinedTier(getRoom(roomId)!))
  const s = Math.max(1, Math.min(strict, roomCap))
  const l = Math.max(s, Math.min(lenient, roomCap))
  const observed = cell.tier
  return {
    roomId,
    strict: s,
    lenient: l,
    cap: roomCap,
    parts,
    manual,
    observed,
    mismatch: !manual && observed !== undefined && (observed < s || observed > l),
  }
}

function medallion(cell: Cell, parts: TierPart[]): number {
  if (cell.medallion !== 'quipolatl') return 0
  parts.push({ label: "Quipolatl's Medallion", amount: 1, rule: 'TIER-14', lenientOnly: false })
  return 1
}

/** TIER-3/4/10/11/12: base + Σ per-type capped upgrades + power + medallion. */
function standardTier(state: TempleState, graph: Graph, cell: Cell, cap: number, power: PowerResult | null): TierInfo {
  const roomId = cell.roomId!
  const room = getRoom(roomId)!
  const parts: TierPart[] = []
  let strict = room.startsAtTier
  let lenient = room.startsAtTier
  if (room.startsAtTier > 1) parts.push({ label: `Starts at tier ${room.startsAtTier}`, amount: 0, rule: 'TIER-2', lenientOnly: false })
  const neighbours = linkedNeighbours(state, graph, cell)

  for (const u of upgradesOf(roomId)) {
    const sources = neighbours.filter((n) => n.cell.roomId === u.source)
    const strictSources = sources.filter((n) => n.link === 'strict' || graph.byKey.get(edgeId(cell, n))?.rule === 'CONN-7')
    const sAdd = u.strict ? Math.min(strictSources.length, u.maxCount) : 0
    const lAdd = Math.min(sources.length, u.maxCount)
    if (lAdd > 0) {
      parts.push({
        label: `${name(u.source)}${lAdd > 1 ? ` ×${lAdd}` : ''}${u.maxCount > 1 ? ` (max ${u.maxCount})` : ''}`,
        amount: lAdd,
        rule: u.rule,
        lenientOnly: sAdd === 0,
        from: sources[0] ? { x: sources[0].cell.x, y: sources[0].cell.y } : undefined,
      })
    }
    strict += sAdd
    lenient += lAdd
  }

  if (power && room.powerTiers > 0) {
    const idx = cellIndex(cell.x, cell.y)
    const sGen = Math.min(power.strict.get(idx)?.size ?? 0, room.powerTiers)
    const lGen = Math.min(power.lenient.get(idx)?.size ?? 0, room.powerTiers)
    if (lGen > 0) parts.push({ label: `Power ×${lGen} (max ${room.powerTiers})`, amount: lGen, rule: 'POWER-2', lenientOnly: sGen === 0 })
    strict += sGen
    lenient += lGen
  }

  const m = medallion(cell, parts)
  return finish(cell, roomId, cap, strict + m, lenient + m, parts, false)
}

function edgeId(cell: Cell, n: Linked): string {
  const a = cellIndex(cell.x, cell.y)
  return a < n.idx ? `${a}-${n.idx}` : `${n.idx}-${a}`
}

/** Generator tiers are needed before power can be computed (they depend only on adjacency). */
export function computeGeneratorTiers(state: TempleState, graph: Graph): Map<number, GeneratorTier> {
  const cap = tierCapFor(state)
  const out = new Map<number, GeneratorTier>()
  state.grid.forEach((c, i) => {
    if (c.roomId === 'generator') {
      const t = standardTier(state, graph, c, cap, null)
      out.set(i, { strict: t.strict, lenient: t.lenient })
    }
  })
  return out
}

export function computeTiers(state: TempleState, graph: Graph, power: PowerResult): Map<number, TierInfo> {
  const cap = tierCapFor(state)
  const out = new Map<number, TierInfo>()
  const deferred: Array<[number, Cell]> = []

  state.grid.forEach((cell, i) => {
    if ((cell.kind !== 'room' && cell.kind !== 'special') || !cell.roomId) return
    const room = getRoom(cell.roomId)
    if (!room || room.roomClass === 'restricted' || room.roomClass === 'architect') return
    const special = SPECIAL_TIERS[room.id]

    if (!special) {
      out.set(i, standardTier(state, graph, cell, cap, power))
      return
    }
    if (special.kind === 'manual') {
      const t = cell.tier ?? 1
      out.set(i, finish(cell, room.id, cap, t, t, [{ label: 'Entered manually', amount: 0, rule: special.rule, lenientOnly: false }], true))
      return
    }
    if (special.kind === 'count') {
      const parts: TierPart[] = []
      const linked = linkedNeighbours(state, graph, cell).filter((n) => special.sources.includes(n.cell.roomId ?? ''))
      const sCount = linked.filter((n) => n.link === 'strict').length
      const lCount = linked.length
      if (lCount > 0) {
        parts.push({ label: `${lCount} linked ${special.sources.map(name).join(' / ')}`, amount: Math.min(lCount, special.max) - 1, rule: special.rule, lenientOnly: sCount === 0 })
      }
      const m = medallion(cell, parts)
      out.set(i, finish(cell, room.id, cap, Math.max(1, Math.min(sCount, special.max)) + m, Math.max(1, Math.min(lCount, special.max)) + m, parts, false))
      return
    }
    deferred.push([i, cell])
  })

  // Neighbour-tier rooms (TIER-6/7) read tiers computed above.
  for (const [i, cell] of deferred) {
    const special = SPECIAL_TIERS[cell.roomId!]
    if (!special || special.kind !== 'neighbourTier') continue
    const parts: TierPart[] = []
    let sBest = 1
    let lBest = 1
    for (const n of linkedNeighbours(state, graph, cell)) {
      if (n.cell.roomId !== special.source) continue
      const t = out.get(n.idx)
      if (!t) continue
      if (n.link === 'strict') sBest = Math.max(sBest, t.strict)
      lBest = Math.max(lBest, t.lenient)
      parts.push({ label: `${name(special.source)} at ${cellLabel(n.cell.x, n.cell.y)} is tier ${t.strict === t.lenient ? t.strict : `${t.strict}–${t.lenient}`}`, amount: 0, rule: special.rule, lenientOnly: n.link !== 'strict' })
    }
    const m = medallion(cell, parts)
    out.set(i, finish(cell, cell.roomId!, cap, sBest + m, lBest + m, parts, false))
  }
  return out
}
