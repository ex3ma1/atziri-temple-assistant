// Visual identity of rooms. Own minimalist badges (category colour + abbreviation);
// no Grinding Gear Games artwork is bundled.

export type RoomCategory =
  | 'military'
  | 'forge'
  | 'power'
  | 'arcane'
  | 'corruption'
  | 'sacrifice'
  | 'flesh'
  | 'espionage'
  | 'treasure'
  | 'restricted'
  | 'architect'
  | 'royal'

export const CATEGORY_COLOR: Record<RoomCategory, string> = {
  military: '#b5523b',
  forge: '#c07a35',
  power: '#3d8fd1',
  arcane: '#7d5cc6',
  corruption: '#b23a78',
  sacrifice: '#9a2c2c',
  flesh: '#c0588a',
  espionage: '#3f9a6b',
  treasure: '#b8952a',
  restricted: '#8a7440',
  architect: '#5d6fd0',
  royal: '#c23b3b',
}

interface Visual {
  abbr: string
  category: RoomCategory
}

const VISUALS: Record<string, Visual> = {
  garrison: { abbr: 'Gar', category: 'military' },
  commander: { abbr: 'Cmd', category: 'military' },
  armoury: { abbr: 'Arm', category: 'military' },
  legion_barracks: { abbr: 'Leg', category: 'military' },
  transcendent_barracks: { abbr: 'Trn', category: 'military' },
  smithy: { abbr: 'Smi', category: 'forge' },
  golem_works: { abbr: 'Gol', category: 'forge' },
  generator: { abbr: 'Gen', category: 'power' },
  thaumaturge: { abbr: 'Tha', category: 'arcane' },
  alchemy_lab: { abbr: 'Alc', category: 'arcane' },
  corruption_chamber: { abbr: 'Cor', category: 'corruption' },
  sacrificial_chamber: { abbr: 'Sac', category: 'sacrifice' },
  synthflesh_lab: { abbr: 'Syn', category: 'flesh' },
  flesh_surgeon: { abbr: 'Sur', category: 'flesh' },
  spymaster: { abbr: 'Spy', category: 'espionage' },
  treasure_vault: { abbr: 'Vlt', category: 'treasure' },
  architect_chamber: { abbr: 'Arc', category: 'architect' },
  atziri_chamber: { abbr: 'Atz', category: 'royal' },
  royal_access_chamber: { abbr: 'RAC', category: 'royal' },
  currency_vault: { abbr: 'Cur', category: 'restricted' },
  lineage_gems_vault: { abbr: 'Lin', category: 'restricted' },
  augments_vault: { abbr: 'Aug', category: 'restricted' },
  tablets_vault: { abbr: 'Tab', category: 'restricted' },
  uniques_vault: { abbr: 'Uni', category: 'restricted' },
  extraction_chamber: { abbr: 'Ext', category: 'restricted' },
  terraforming_water: { abbr: 'TWa', category: 'restricted' },
  terraforming_mountain: { abbr: 'TMo', category: 'restricted' },
  terraforming_grass: { abbr: 'TGr', category: 'restricted' },
  terraforming_forest: { abbr: 'TFo', category: 'restricted' },
  terraforming_swamp: { abbr: 'TSw', category: 'restricted' },
  terraforming_desert: { abbr: 'TDe', category: 'restricted' },
}

export function roomVisual(roomId: string | undefined): Visual & { color: string } {
  const v = (roomId && VISUALS[roomId]) || { abbr: '?', category: 'restricted' as RoomCategory }
  return { ...v, color: CATEGORY_COLOR[v.category] }
}

export { roman } from '../domain/format'
