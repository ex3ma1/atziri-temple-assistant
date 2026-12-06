import type { Cell, Point, TempleState } from '../domain/types'
import { DIRS, cellIndex, cellLabel, inGrid, step } from '../domain/coords'
import { getRoom } from '../domain/catalog'
import type { Card } from '../domain/cards'
import { withCell } from '../domain/state'
import type { RuleId } from '../data/rules'

export interface PlacementEvent {
  kind: 'placed' | 'converted' | 'uncertain'
  message: string
  rule?: RuleId
  at?: Point
}

function adjacent(state: TempleState, c: Point): Cell[] {
  return DIRS.map((d) => step(c, d))
    .filter((p) => inGrid(p.x, p.y))
    .map((p) => state.grid[cellIndex(p.x, p.y)]!)
}

function convert(state: TempleState, cell: Cell, to: string): TempleState {
  const next: Cell = { ...cell, roomId: to, confirmedByUser: true }
  delete next.tier // the observed tier belonged to the old room
  return withCell(state, next)
}

/**
 * Pure application of a card (no legality check — call checkPlacement first).
 * Applies conversions CONV-1..3 and reports order-dependent cases (CONV-4) as uncertain.
 */
export function applyPlacement(state: TempleState, card: Card, x: number, y: number): { state: TempleState; events: PlacementEvent[] } {
  const events: PlacementEvent[] = []
  const at = { x, y }
  const base = state.grid[cellIndex(x, y)]!
  const keep = base.restrictedSlot ? { restrictedSlot: true as const } : {}
  let next = state

  if (card.type === 'path') {
    next = withCell(next, { x, y, kind: 'path', pathExits: [...card.exits], confirmedByUser: true, ...keep })
    events.push({ kind: 'placed', at, message: `Path placed at ${cellLabel(x, y)}.` })
    return { state: next, events }
  }
  if (card.type === 'restricted') {
    next = withCell(next, { x, y, kind: 'special', roomId: card.roomId, confirmedByUser: true, ...keep })
    events.push({ kind: 'placed', at, message: `${getRoom(card.roomId)?.name} placed at ${cellLabel(x, y)}.` })
    return { state: next, events }
  }

  let roomId = card.roomId
  const around = adjacent(state, at)
  if (roomId === 'garrison') {
    const synth = around.some((c) => c.roomId === 'synthflesh_lab')
    const spy = around.some((c) => c.roomId === 'spymaster')
    if (synth) {
      roomId = 'transcendent_barracks'
      events.push({ kind: 'converted', at, rule: 'CONV-2', message: `The Garrison becomes a Transcendent Barracks (adjacent Synthflesh Lab).` })
      if (around.some((c) => c.roomId === 'armoury')) {
        events.push({ kind: 'uncertain', at, rule: 'CONV-4', message: 'It also touches an Armoury — conversion order effects are unverified; check the game.' })
      }
    } else if (spy) {
      roomId = 'legion_barracks'
      events.push({ kind: 'converted', at, rule: 'CONV-1', message: `The Garrison becomes a Legion Barracks (adjacent Spymaster).` })
      if (around.some((c) => c.roomId === 'commander')) {
        events.push({ kind: 'uncertain', at, rule: 'CONV-4', message: 'It also touches a Commander, which cannot link to a Legion Barracks (CONN-6).' })
      }
    }
  }
  next = withCell(next, { x, y, kind: 'room', roomId, confirmedByUser: true, ...keep })
  events.unshift({ kind: 'placed', at, message: `${getRoom(card.roomId)?.name} placed at ${cellLabel(x, y)}.` })

  if (card.roomId === 'spymaster' || card.roomId === 'synthflesh_lab') {
    for (const c of around) {
      if (c.roomId === 'garrison') {
        const to = card.roomId === 'spymaster' ? 'legion_barracks' : 'transcendent_barracks'
        const rule: RuleId = card.roomId === 'spymaster' ? 'CONV-1' : 'CONV-2'
        next = convert(next, c, to)
        events.push({ kind: 'converted', at: { x: c.x, y: c.y }, rule, message: `Garrison at ${cellLabel(c.x, c.y)} becomes a ${getRoom(to)?.name}.` })
        const conflict = card.roomId === 'synthflesh_lab' ? 'armoury' : 'commander'
        if (adjacent(state, c).some((n) => n.roomId === conflict)) {
          events.push({ kind: 'uncertain', at: { x: c.x, y: c.y }, rule: 'CONV-4', message: `That Garrison was already linked to a ${getRoom(conflict)?.name}; the game may refuse the conversion — verify.` })
        }
      } else if (c.roomId === 'legion_barracks' && card.roomId === 'synthflesh_lab') {
        next = convert(next, c, 'transcendent_barracks')
        events.push({ kind: 'converted', at: { x: c.x, y: c.y }, rule: 'CONV-3', message: `Legion Barracks at ${cellLabel(c.x, c.y)} becomes a Transcendent Barracks.` })
      }
    }
  }
  return { state: next, events }
}
