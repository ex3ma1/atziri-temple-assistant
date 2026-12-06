import type { TempleState } from '../domain/types'
import { parseCard } from '../domain/cards'
import { applyPlacement } from '../placement/apply'
import { deriveTemple } from '../engine/derive'
import { bossContext } from './bossRush'
import { templeValue } from './farming'
import { recommendCard } from './recommend'
import { type CandidateEval, compareKeys } from './types'

export interface PlanStep {
  code: string
  x: number
  y: number
  summary: string
}

export interface HandPlan {
  steps: PlanStep[]
  /** Cards left in the hand: no cell helps the objective once the plan is placed. */
  kept: string[]
  /** End-state ranking keys (larger is better), see `outcome`. */
  keys: number[]
  /** Human summary of the end state, e.g. "Road 9 → 3" or "+14.5 pts". */
  result: string
}

const PHASE_RANK = { no_architect: 0, get_key: 1, place_rac: 2, connect_rac: 3, reach_atziri: 4 } as const

/** Whole-temple comparison of where a plan ends: Boss Rush = phase, then fewer placements left; Farming = temple value. */
function outcome(state: TempleState): { keys: number[]; text: (start: number[]) => string } {
  const derived = deriveTemple(state)
  if (state.objective === 'boss_rush') {
    const ctx = bossContext(state, derived)
    const left = ctx.plan ? ctx.plan.placements : 99
    return { keys: [PHASE_RANK[ctx.phase], -left], text: (start) => `Road ${-start[1]!} → ${left}` }
  }
  const value = templeValue(state, derived, state.farmingTarget, 'strict').total
  return { keys: [value], text: (start) => `+${(value - start[0]!).toFixed(1)} pts` }
}

function place(state: TempleState, code: string, x: number, y: number): TempleState {
  const card = parseCard(code)!
  const i = state.cards.indexOf(code)
  return applyPlacement({ ...state, cards: state.cards.filter((_, k) => k !== i) }, card, x, y).state
}

/** The card worth placing next and where (the ★ of the hand), or null when no card helps any more. */
function bestMove(state: TempleState): { code: string; best: CandidateEval } | null {
  let pick: { code: string; best: CandidateEval } | null = null
  for (const code of new Set(state.cards)) {
    const best = recommendCard(state, code)?.best
    if (!best?.beneficial) continue
    if (!pick || best.handValue > pick.best.handValue + 1e-9) pick = { code, best }
  }
  return pick
}

function greedy(state: TempleState, first?: PlanStep): { steps: PlanStep[]; end: TempleState } {
  let s = state
  const steps: PlanStep[] = []
  if (first) {
    s = place(s, first.code, first.x, first.y)
    steps.push(first)
  }
  for (let move = bestMove(s); move; move = bestMove(s)) {
    steps.push({ code: move.code, x: move.best.x, y: move.best.y, summary: move.best.summary })
    s = place(s, move.code, move.best.x, move.best.y)
  }
  return { steps, end: s }
}

/**
 * Places the whole hand: every card's best first move is tried, the rest follows the ★ order
 * (the same choice as step-by-step play), and plans are compared on the temple they leave
 * behind — so a Path that opens a better spot for a room can go first. A heuristic over move
 * orders, not an exhaustive search of every cell combination.
 */
export function planHand(state: TempleState): HandPlan | null {
  const firsts: PlanStep[] = []
  for (const code of new Set(state.cards)) {
    const best = recommendCard(state, code)?.best
    if (best?.beneficial) firsts.push({ code, x: best.x, y: best.y, summary: best.summary })
  }
  if (firsts.length === 0) return null
  const start = outcome(state)
  let chosen: { steps: PlanStep[]; end: TempleState; keys: number[]; text: string } | null = null
  for (const first of firsts) {
    const run = greedy(state, first)
    const o = outcome(run.end)
    // Larger end state wins; on a tie, fewer placements (cards stay available for later).
    if (!chosen || compareKeys(o.keys, chosen.keys) < 0 || (compareKeys(o.keys, chosen.keys) === 0 && run.steps.length < chosen.steps.length)) {
      chosen = { ...run, keys: o.keys, text: o.text(start.keys) }
    }
  }
  return { steps: chosen!.steps, kept: chosen!.end.cards, keys: chosen!.keys, result: chosen!.text }
}
