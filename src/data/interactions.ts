// The single source of truth for who upgrades, converts and links to whom.
// Derived from rooms.json (ExileDB 0.5.5 game data) and reconciled with PoE2DB / PoE2 Wiki
// in docs/knowledge-audit.md (§3.5, §3.6, §5).
import type { Confidence, RuleId } from './rules'

export interface UpgradeRule {
  target: string
  source: string
  /** Max number of rooms of this source type that count (PoE2DB "xN"). */
  maxCount: number
  confidence: Confidence
  rule: RuleId
  /** false → counted only in the lenient world (conflicting sources). */
  strict: boolean
}

export const UPGRADES: readonly UpgradeRule[] = [
  { target: 'garrison', source: 'commander', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'garrison', source: 'armoury', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'armoury', source: 'smithy', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'armoury', source: 'alchemy_lab', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'smithy', source: 'golem_works', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'generator', source: 'thaumaturge', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'generator', source: 'sacrificial_chamber', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'synthflesh_lab', source: 'flesh_surgeon', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'corruption_chamber', source: 'thaumaturge', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'corruption_chamber', source: 'sacrificial_chamber', maxCount: 1, confidence: 'A', rule: 'TIER-10', strict: true },
  { target: 'alchemy_lab', source: 'thaumaturge', maxCount: 2, confidence: 'B', rule: 'TIER-4', strict: true },
  { target: 'legion_barracks', source: 'armoury', maxCount: 1, confidence: 'A', rule: 'TIER-11', strict: true },
  { target: 'legion_barracks', source: 'spymaster', maxCount: 1, confidence: 'D', rule: 'TIER-11u', strict: false },
  { target: 'transcendent_barracks', source: 'synthflesh_lab', maxCount: 1, confidence: 'D', rule: 'TIER-12u', strict: false },
]

/** Rooms whose tier is not computed from the standard sum. */
export type SpecialTierRule =
  | { kind: 'count'; sources: readonly string[]; max: number; rule: RuleId }
  | { kind: 'neighbourTier'; source: string; rule: RuleId }
  | { kind: 'manual'; rule: RuleId }

export const SPECIAL_TIERS: Readonly<Record<string, SpecialTierRule>> = {
  commander: { kind: 'count', sources: ['garrison', 'transcendent_barracks'], max: 3, rule: 'TIER-5' },
  thaumaturge: { kind: 'neighbourTier', source: 'sacrificial_chamber', rule: 'TIER-6' },
  flesh_surgeon: { kind: 'neighbourTier', source: 'synthflesh_lab', rule: 'TIER-7' },
  sacrificial_chamber: { kind: 'manual', rule: 'TIER-8' },
  spymaster: { kind: 'manual', rule: 'TIER-9' },
}

export interface ConversionRule {
  from: string
  by: string
  to: string
  rule: RuleId
}

export const CONVERSIONS: readonly ConversionRule[] = [
  { from: 'garrison', by: 'spymaster', to: 'legion_barracks', rule: 'CONV-1' },
  { from: 'garrison', by: 'synthflesh_lab', to: 'transcendent_barracks', rule: 'CONV-2' },
  { from: 'legion_barracks', by: 'synthflesh_lab', to: 'transcendent_barracks', rule: 'CONV-3' },
]

/** Room pairs that link when adjacent (CONN-4): upgrade, special-tier and conversion partners. */
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['garrison', 'commander'],
  ['garrison', 'armoury'],
  ['garrison', 'spymaster'],
  ['garrison', 'synthflesh_lab'],
  ['commander', 'transcendent_barracks'],
  ['armoury', 'smithy'],
  ['armoury', 'alchemy_lab'],
  ['armoury', 'legion_barracks'],
  ['smithy', 'golem_works'],
  ['generator', 'thaumaturge'],
  ['generator', 'sacrificial_chamber'],
  ['spymaster', 'legion_barracks'],
  ['legion_barracks', 'synthflesh_lab'],
  ['synthflesh_lab', 'flesh_surgeon'],
  ['synthflesh_lab', 'transcendent_barracks'],
  ['alchemy_lab', 'thaumaturge'],
  ['thaumaturge', 'sacrificial_chamber'],
  ['thaumaturge', 'corruption_chamber'],
  ['corruption_chamber', 'sacrificial_chamber'],
]

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
const PAIR_SET = new Set(PAIRS.map(([a, b]) => pairKey(a, b)))

export function interacts(a: string, b: string): boolean {
  return PAIR_SET.has(pairKey(a, b))
}

/**
 * CONN-7 (level C, Tetriszocker "Ingame logic"): for these (target ← source) pairs a second
 * source of the same type was observed NOT to link. Which one links depends on placement order.
 */
export const CAPPED_LINKS: ReadonlyArray<{ target: string; source: string; max: number }> = [
  { target: 'garrison', source: 'armoury', max: 1 },
  { target: 'armoury', source: 'alchemy_lab', max: 1 },
  { target: 'corruption_chamber', source: 'thaumaturge', max: 1 },
  { target: 'legion_barracks', source: 'spymaster', max: 1 },
  { target: 'transcendent_barracks', source: 'synthflesh_lab', max: 1 },
]

export function upgradesOf(target: string): UpgradeRule[] {
  return UPGRADES.filter((u) => u.target === target)
}
