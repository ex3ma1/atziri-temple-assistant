import type { Point, TempleState } from '../domain/types'
import { cellIndex, cellLabel, gridNeighbours } from '../domain/coords'
import { getRoom } from '../domain/catalog'
import type { RuleId } from '../data/rules'
import { ATZIRI_NODE, type Graph, buildGraph } from '../graph/connections'
import { reachableFromFoyer } from '../graph/reachability'
import { type PowerResult, computePower, isPowerable } from '../power/power'
import { type TierInfo, computeGeneratorTiers, computeTiers, tierCapFor } from '../upgrades/tiers'

export type CellStatus = 'empty' | 'connected' | 'uncertain' | 'disconnected'

export interface DerivedCell {
  x: number
  y: number
  status: CellStatus
  tier?: TierInfo
  power?: { strict: number; lenient: number; cap: number }
}

export interface EngineWarning {
  severity: 'info' | 'warn'
  message: string
  rule?: RuleId
  at?: Point
}

export interface DerivedTemple {
  graph: Graph
  reachStrict: Set<number>
  reachLenient: Set<number>
  power: PowerResult
  cells: DerivedCell[]
  atziri: { strict: boolean; lenient: boolean }
  tierCap: number
  warnings: EngineWarning[]
}

/** Runs the full rules pipeline (docs/architecture.md §6.1). Pure function of the state. */
export function deriveTemple(state: TempleState): DerivedTemple {
  const graph = buildGraph(state)
  const reachStrict = reachableFromFoyer(graph, 'strict')
  const reachLenient = reachableFromFoyer(graph, 'lenient')
  const genTiers = computeGeneratorTiers(state, graph)
  const power = computePower(state, genTiers, reachStrict)
  const tiers = computeTiers(state, graph, power)
  const warnings: EngineWarning[] = []

  const cells: DerivedCell[] = state.grid.map((c, i) => {
    const status: CellStatus = c.kind === 'empty' ? 'empty' : reachStrict.has(i) ? 'connected' : reachLenient.has(i) ? 'uncertain' : 'disconnected'
    const d: DerivedCell = { x: c.x, y: c.y, status }
    const t = tiers.get(i)
    if (t) d.tier = t
    if (c.kind === 'room' && isPowerable(c.roomId)) {
      d.power = { strict: power.strict.get(i)?.size ?? 0, lenient: power.lenient.get(i)?.size ?? 0, cap: getRoom(c.roomId)!.powerTiers }
    }
    return d
  })

  // ---- warnings: impossible or unverifiable inputs
  for (const [i, t] of tiers) {
    const c = state.grid[i]!
    if (t.mismatch) {
      warnings.push({
        severity: 'warn',
        at: { x: c.x, y: c.y },
        message: `${getRoom(c.roomId)?.name} at ${cellLabel(c.x, c.y)}: you entered tier ${t.observed}, rules give ${t.strict === t.lenient ? t.strict : `${t.strict}–${t.lenient}`}. Check the input — or the rules may be incomplete.`,
      })
    }
  }
  for (const [id, rule] of [
    ['sacrificial_chamber', 'PLACE-5'],
    ['royal_access_chamber', 'PLACE-5'],
  ] as const) {
    const n = state.grid.filter((c) => c.roomId === id).length
    if (n > 1) warnings.push({ severity: 'warn', rule, message: `${n} × ${getRoom(id)?.name} on the grid; the game allows only one.` })
  }
  for (const c of state.grid) {
    if (c.roomId === 'spymaster') {
      for (const n of gridNeighbours(c.x, c.y)) {
        const g = state.grid[cellIndex(n.x, n.y)]!
        if (g.roomId === 'garrison' && gridNeighbours(g.x, g.y).some((m) => state.grid[cellIndex(m.x, m.y)]!.roomId === 'commander')) {
          warnings.push({ severity: 'warn', rule: 'PLACE-6', at: { x: c.x, y: c.y }, message: `Spymaster at ${cellLabel(c.x, c.y)} touches a Garrison linked to a Commander — the game should not allow this layout.` })
        }
      }
    }
    if (c.roomId === 'generator') {
      const unknown = gridNeighbours(c.x, c.y).filter((n) => {
        const p = state.grid[cellIndex(n.x, n.y)]!
        return p.kind === 'path' && !p.pathExits
      })
      if (unknown.length > 0) {
        warnings.push({ severity: 'info', rule: 'POWER-6', at: { x: c.x, y: c.y }, message: `Generator at ${cellLabel(c.x, c.y)}: set the shape of the adjacent Path(s) to confirm power (${unknown.map((u) => cellLabel(u.x, u.y)).join(', ')}).` })
      }
    }
  }
  const unlinked = cells.filter((d) => d.status === 'disconnected' && state.grid[cellIndex(d.x, d.y)]!.kind !== 'path')
  const lost = unlinked.filter((d) => state.grid[cellIndex(d.x, d.y)]!.roomId !== 'architect_chamber').length
  if (lost > 0) warnings.push({ severity: 'info', rule: 'CONN-9', message: `${lost} room(s) are not linked to the Foyer and are inactive.` })
  const arch = unlinked.find((d) => state.grid[cellIndex(d.x, d.y)]!.roomId === 'architect_chamber')
  if (arch) warnings.push({ severity: 'info', rule: 'CONN-9', at: { x: arch.x, y: arch.y }, message: `The Architect's Chamber at ${cellLabel(arch.x, arch.y)} is not reached yet.` })

  return {
    graph,
    reachStrict,
    reachLenient,
    power,
    cells,
    atziri: { strict: reachStrict.has(ATZIRI_NODE), lenient: reachLenient.has(ATZIRI_NODE) },
    tierCap: tierCapFor(state),
    warnings,
  }
}
