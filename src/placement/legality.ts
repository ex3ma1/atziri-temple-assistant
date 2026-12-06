import type { Cell, Dir, Point, TempleState } from '../domain/types'
import { DIRS, FOYER_ADJACENT, OPPOSITE, cellIndex, cellLabel, inGrid, samePoint, step } from '../domain/coords'
import { getRoom } from '../domain/catalog'
import type { Card } from '../domain/cards'
import { CAPPED_LINKS, interacts } from '../data/interactions'
import type { RuleId } from '../data/rules'
import { type Graph, buildGraph } from '../graph/connections'
import { reachableFromFoyer } from '../graph/reachability'

export interface Violation {
  rule: RuleId
  message: string
}

export interface Anchor {
  at: Point | 'foyer'
  rule: RuleId
}

export interface Verdict {
  legal: boolean
  violations: Violation[]
  anchors: Anchor[]
}

export interface LegalityResult {
  strict: Verdict
  lenient: Verdict
}

/** Precomputed graph data so the optimizer can check all 81 cells cheaply. */
export interface PlacementContext {
  state: TempleState
  graph: Graph
  reachStrict: Set<number>
}

export function placementContext(state: TempleState): PlacementContext {
  const graph = buildGraph(state)
  return { state, graph, reachStrict: reachableFromFoyer(graph, 'strict') }
}

const UNIQUE: Readonly<Record<string, RuleId>> = { sacrificial_chamber: 'PLACE-5', royal_access_chamber: 'PLACE-5' }

type Neighbour = { dir: Dir; kind: 'foyer' } | { dir: Dir; kind: 'cell'; cell: Cell; idx: number }

function neighbours(state: TempleState, x: number, y: number): Neighbour[] {
  const out: Neighbour[] = []
  for (const dir of DIRS) {
    const n = step({ x, y }, dir)
    if (dir === 'S' && samePoint({ x, y }, FOYER_ADJACENT)) out.push({ dir, kind: 'foyer' })
    else if (inGrid(n.x, n.y)) out.push({ dir, kind: 'cell', cell: state.grid[cellIndex(n.x, n.y)]!, idx: cellIndex(n.x, n.y) })
  }
  return out
}

function hasAdjacent(state: TempleState, c: Cell, roomId: string): boolean {
  return DIRS.some((d) => {
    const n = step(c, d)
    return inGrid(n.x, n.y) && state.grid[cellIndex(n.x, n.y)]!.roomId === roomId
  })
}

function countAdjacent(state: TempleState, c: Cell, roomId: string): number {
  return DIRS.filter((d) => {
    const n = step(c, d)
    return inGrid(n.x, n.y) && state.grid[cellIndex(n.x, n.y)]!.roomId === roomId
  }).length
}

/**
 * Checks one placement against PLACE-1..8. The strict verdict only allows what the audited rules
 * confirm; the lenient verdict allows everything that is not known to be forbidden.
 */
export function checkPlacement(ctx: PlacementContext, card: Card, x: number, y: number): LegalityResult {
  const { state, reachStrict } = ctx
  const strict: Violation[] = []
  const lenient: Violation[] = []
  const both = (v: Violation) => {
    strict.push(v)
    lenient.push(v)
  }
  const sAnchors: Anchor[] = []
  const lAnchors: Anchor[] = []
  const done = (): LegalityResult => ({
    strict: { legal: strict.length === 0, violations: strict, anchors: sAnchors },
    lenient: { legal: lenient.length === 0, violations: lenient, anchors: lAnchors },
  })

  if (!inGrid(x, y)) {
    both({ rule: 'PLACE-1', message: 'Outside the 9×9 grid.' })
    return done()
  }
  const target = state.grid[cellIndex(x, y)]!
  if (target.kind !== 'empty') {
    both({ rule: 'PLACE-1', message: `${cellLabel(x, y)} is already occupied.` })
    return done()
  }

  // ---- Restricted rooms: only on console-offered tiles, no adjacency requirement (PLACE-7).
  if (card.type === 'restricted') {
    if (!target.restrictedSlot) both({ rule: 'PLACE-7', message: "Not a tile offered by Xipocado's Console — mark offered tiles as Restricted slots first." })
    const u = UNIQUE[card.roomId]
    if (u && state.grid.some((c) => c.roomId === card.roomId)) both({ rule: u, message: `Only one ${getRoom(card.roomId)?.name} per temple.` })
    if (strict.length === 0) sAnchors.push({ at: { x, y }, rule: 'PLACE-7' })
    if (lenient.length === 0) lAnchors.push({ at: { x, y }, rule: 'PLACE-7' })
    return done()
  }

  if (card.type === 'room') {
    const u = UNIQUE[card.roomId]
    if (u && state.grid.some((c) => c.roomId === card.roomId)) both({ rule: u, message: `Only one ${getRoom(card.roomId)?.name} per temple.` })
    if (card.roomId === 'spymaster') {
      for (const n of neighbours(state, x, y)) {
        if (n.kind === 'cell' && n.cell.roomId === 'garrison' && hasAdjacent(state, n.cell, 'commander')) {
          both({ rule: 'PLACE-6', message: `The Garrison at ${cellLabel(n.cell.x, n.cell.y)} is linked to a Commander; a Spymaster cannot go next to it.` })
        }
      }
    }
  }

  const reachable = (idx: number) => reachStrict.has(idx)
  let unlinkedAnchor = false
  const strictAnchor = (n: Neighbour, rule: RuleId) => {
    if (n.kind === 'foyer') sAnchors.push({ at: 'foyer', rule })
    else if (reachable(n.idx)) sAnchors.push({ at: { x: n.cell.x, y: n.cell.y }, rule })
    else unlinkedAnchor = true
  }
  const lenientAnchor = (n: Neighbour, rule: RuleId) => lAnchors.push({ at: n.kind === 'foyer' ? 'foyer' : { x: n.cell.x, y: n.cell.y }, rule })

  const ns = neighbours(state, x, y)
  let primary: RuleId

  if (card.type === 'path') {
    primary = 'PLACE-2'
    for (const n of ns) {
      if (!card.exits.includes(n.dir)) continue
      if (n.kind === 'foyer' || n.cell.kind === 'path') {
        strictAnchor(n, 'PLACE-2')
        lenientAnchor(n, 'PLACE-2')
      } else if (n.cell.kind !== 'empty') {
        lenientAnchor(n, 'PLACE-2u')
      }
    }
    if (y === 0 && x === 4 && card.exits.includes('N')) lAnchors.push({ at: { x: 4, y: -1 }, rule: 'PLACE-2u' })
  } else if (card.roomId === 'generator') {
    primary = 'PLACE-4'
    for (const n of ns) {
      if (n.kind === 'foyer') {
        lenientAnchor(n, 'PLACE-4u')
        continue
      }
      const c = n.cell
      if (c.kind === 'path') {
        if (c.pathExits?.includes(OPPOSITE[n.dir])) {
          strictAnchor(n, 'PLACE-4')
          lenientAnchor(n, 'PLACE-4')
        } else if (!c.pathExits) {
          lenientAnchor(n, 'PLACE-4u')
        }
      } else if (c.roomId === 'thaumaturge' || c.roomId === 'sacrificial_chamber') {
        lenientAnchor(n, 'PLACE-4u')
      }
    }
  } else {
    primary = 'PLACE-3'
    for (const n of ns) {
      if (n.kind === 'foyer' || n.cell.kind === 'path') {
        strictAnchor(n, 'PLACE-3')
        lenientAnchor(n, 'PLACE-3')
        continue
      }
      const other = n.cell.roomId
      if (!other) continue
      if (other === 'architect_chamber') {
        lenientAnchor(n, 'PLACE-3')
        continue
      }
      if (!interacts(card.roomId, other)) continue
      const pair = new Set([card.roomId, other])
      if (pair.has('commander') && pair.has('legion_barracks')) continue // CONN-6
      const capped = CAPPED_LINKS.find((l) => l.target === other && l.source === card.roomId)
      if (capped && countAdjacent(state, n.cell, card.roomId) >= capped.max) {
        lenientAnchor(n, 'CONN-7')
        continue
      }
      strictAnchor(n, 'PLACE-3')
      lenientAnchor(n, 'PLACE-3')
    }
  }

  if (sAnchors.length === 0) {
    if (unlinkedAnchor) strict.push({ rule: 'PLACE-8', message: 'Its only anchors are not linked to the Foyer (unverified — strict rules refuse it).' })
    else strict.push({ rule: primary, message: anchorMessage(primary) })
  }
  if (lAnchors.length === 0) lenient.push({ rule: primary, message: anchorMessage(primary) })
  return done()
}

function anchorMessage(rule: RuleId): string {
  switch (rule) {
    case 'PLACE-2':
      return 'None of this Path’s exits faces an existing Path or the Foyer.'
    case 'PLACE-4':
      return 'A Generator needs an adjacent Path whose exit faces it.'
    default:
      return 'Needs an adjacent Path/Foyer or a room it interacts with.'
  }
}

/** All cells where the card is legal, split by world. */
export function legalCells(ctx: PlacementContext, card: Card): { strict: Point[]; lenientOnly: Point[] } {
  const strict: Point[] = []
  const lenientOnly: Point[] = []
  for (const c of ctx.state.grid) {
    if (c.kind !== 'empty') continue
    const r = checkPlacement(ctx, card, c.x, c.y)
    if (r.strict.legal) strict.push({ x: c.x, y: c.y })
    else if (r.lenient.legal) lenientOnly.push({ x: c.x, y: c.y })
  }
  return { strict, lenientOnly }
}
