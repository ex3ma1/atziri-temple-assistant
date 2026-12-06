import { describe, expect, it } from 'vitest'
import { planHand } from '../src/optimizer/handPlan'
import { createInitialState, reducer } from '../src/state/store'
import { getCell } from '../src/domain/state'
import type { TempleState } from '../src/domain/types'
import { at, build } from './helpers'

const withHand = (t: TempleState, cards: string[]): TempleState => ({ ...t, cards })

describe('plan the whole hand', { timeout: 30_000 }, () => {
  it('Boss Rush: Paths build the road from the Foyer and the road left shrinks', () => {
    const temple = withHand(build({ G7: 'architect_chamber' }), ['path:NS', 'path:NS', 'path:NESW'])
    const plan = planHand(temple)!
    expect(plan.steps.length).toBe(3)
    expect(plan.steps.map((s) => `${s.x},${s.y}`)).toContain(`${at('E1').x},${at('E1').y}`)
    const [from, to] = plan.result.match(/\d+/g)!.map(Number)
    expect(to).toBeLessThan(from!)
    expect(plan.kept).toEqual([])
  })

  it('placing the plan is one undo step, and each placement is legal in order', () => {
    const temple = withHand(build({ G7: 'architect_chamber' }), ['path:NS', 'path:NESW', 'path:NS'])
    const plan = planHand(temple)!
    const s0 = createInitialState(temple)
    const s1 = reducer(s0, { type: 'card/placeMany', steps: plan.steps.map(({ code, x, y }) => ({ code, x, y })) })
    for (const step of plan.steps) expect(getCell(s1.temple, step.x, step.y).kind).toBe('path')
    expect(s1.temple.cards).toEqual(plan.kept)
    expect(s1.history.past).toHaveLength(1)
    expect(reducer(s1, { type: 'history/undo' }).temple.cards).toEqual(temple.cards)
  })

  it('a plan that no longer fits stops at the first step that fails', () => {
    const s0 = createInitialState(withHand(build({ E1: 'path:NS' }), ['path:NS']))
    const s1 = reducer(s0, { type: 'card/placeMany', steps: [{ code: 'path:NS', x: at('E1').x, y: at('E1').y }] })
    expect(s1.temple).toBe(s0.temple)
    expect(s1.ui.message?.kind).toBe('error')
  })

  it('Farming: the plan raises the temple value', () => {
    const base = build({ E1: 'path:NESW', E2: 'path:NESW' })
    const plan = planHand({ ...withHand(base, ['garrison', 'commander', 'armoury']), objective: 'farming', farmingTarget: 'balanced' })!
    expect(plan.steps.length).toBeGreaterThan(0)
    expect(Number(plan.result.match(/[\d.]+/)![0])).toBeGreaterThan(0)
  })

  it('no card that helps → no plan', () => {
    expect(planHand(withHand(build({}), []))).toBeNull()
  })
})
