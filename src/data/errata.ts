// Corrections applied on top of the unmodified knowledge snapshot (rooms.0.5.5.json).
// Every entry is listed in docs/knowledge-audit.md §4 with its source.

export interface MutableTier {
  tier: number
  name: string | null
  effects: string[]
  mayDropMedallions: string[]
}

export interface MutableRoom {
  id: string
  tiers: MutableTier[]
  cardName: string
  aliases: string[]
}

export interface Erratum {
  id: string
  roomIds: string[]
  description: string
  source: string
  apply: (room: MutableRoom) => void
}

export const ERRATA: readonly Erratum[] = [
  {
    id: 'DATA-1',
    roomIds: ['golem_works'],
    description: 'Tier 4 effect text restored: Golem Works also amplifies Smithies.',
    source: 'ExileDB Vaal Temple Cheat Sheet 0.5.5 (https://exiledb.com/tools/temple)',
    apply: (room) => {
      const t4 = room.tiers.find((t) => t.tier === 4)
      if (!t4) return
      t4.effects = t4.effects.map((e) =>
        e.startsWith('25% increased effect of Temple Mods from')
          ? '25% increased effect of Temple Mods from Garrisons, Commanders, Armouries, Smithies, and Legion Barracks'
          : e,
      )
    },
  },
  {
    id: 'DATA-2',
    roomIds: ['spymaster'],
    description: "Tier 3/4 medallion drops: Quipolatl's Medallion is not listed by game data.",
    source: 'ExileDB cheat sheet 0.5.5; PoE2DB Atziri\'s Temple (https://poe2db.tw/us/Atziris_Temple)',
    apply: (room) => {
      for (const t of room.tiers) {
        if (t.tier >= 3) t.mayDropMedallions = t.mayDropMedallions.filter((m) => m !== 'Quipolatl')
      }
    },
  },
  {
    id: 'DATA-6',
    roomIds: [
      'treasure_vault',
      'currency_vault',
      'lineage_gems_vault',
      'augments_vault',
      'tablets_vault',
      'uniques_vault',
    ],
    description: 'In-game card/room display names missing from rooms.json.',
    source: "PoE2DB Atziri's Temple rooms list; PoE2 Wiki (archived oldid 131951)",
    apply: (room) => {
      const names: Record<string, string[]> = {
        treasure_vault: ['Sealed Vault'],
        currency_vault: ["Kishara's Vault"],
        // PoE2DB says "Vault of Reverence", the wiki says "Hall of Reverence": keep both for search.
        lineage_gems_vault: ['Vault of Reverence', 'Hall of Reverence'],
        augments_vault: ["Jiquani's Vault"],
        tablets_vault: ['Tablet Research Vault'],
        uniques_vault: ['Ancient Reliquary Vault'],
      }
      const extra = names[room.id] ?? []
      if (room.id === 'treasure_vault') {
        room.cardName = 'Sealed Vault'
        const t1 = room.tiers.find((t) => t.tier === 1)
        if (t1 && !t1.name) t1.name = 'Sealed Vault'
      }
      for (const n of extra) if (!room.aliases.includes(n)) room.aliases.push(n)
    },
  },
]
