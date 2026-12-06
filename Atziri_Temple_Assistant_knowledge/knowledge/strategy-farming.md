# Strategy profile: Full Temple / mechanic farming

**Status:** strategy framework, not a verified universal profit ranking. Market prices and player goals change. Do not hard-code Divine values.

## Objective
Maximise expected value and useful encounters from the temple, while preserving enough connectivity to run the temple and reach required bosses / reward rooms.

## Farming dimensions
Evaluate each candidate placement on:
- Reward value category (currency, Lineage gems, Augments, Tablets, Uniques, crafting benches).
- Room tier and the marginal gain from upgrading it.
- Upgrade / conversion synergies with adjacent rooms.
- Generator coverage and powered-room bonuses.
- Access to room-specific crafting devices / encounters.
- Number and quality of monster packs / rare / unique encounters.
- Whether the room remains connected to the Foyer.
- Placement cost (one Energised Crystal per placed room, per community guide).
- Destabilisation exposure and cost to rebuild.
- Player-selected target (currency, Lineage gems, crafting, experience, general loot).

## Known room utility signals (not an absolute ranking)
- Smithy: chest item rarity; forge-related bench; benefits from Golem Works and Generator power.
- Sacrificial Chamber: increased rare chest amount; additional High Priest at higher tiers; upgrades Generator, Thaumaturge, Corruption Chamber.
- Thaumaturge: amplifies Temple modifiers from Corruption Chambers, Treasure Vaults and Sacrificial Chambers; upgrades Generator, Alchemy Lab (up to tier 2), Corruption Chamber.
- Alchemy Lab: monster item rarity; higher tiers also add gold; upgrades Armoury.
- Corruption Chamber: corruption-related encounter / bench; upgrades via Thaumaturge or Sacrificial Chamber.
- Golem Works: amplifies Garrison, Commander, Armoury, Smithy and Legion Barracks modifiers; needs Generator power to reach higher tiers.
- Spymaster: amplifies Generator / Synthflesh / Flesh Surgeon / Transcendent Barracks / Alchemy Lab modifiers; can convert Garrison to Legion Barracks.
- Currency Vault, Lineage Gems Vault, Augments Vault, Tablets Vault, Uniques Vault are restricted reward-room options after boss progression; their value depends on the player's target and current economy.
- Terraforming Research rooms can affect area type for relevant Atlas interactions; do not assign economic value unless the user selects that Atlas synergy.

## Objective function proposal
Do not assume market prices. Let user choose target profile:
- General loot / currency
- Lineage gems
- Crafting benches
- Experience
- Balanced

Score candidates using transparent components:
`score = target_reward_value + tier_gain + synergy_gain + power_gain + connectivity_bonus - placement_cost - route_risk - destabilisation_risk`
Every component must be inspectable in the UI. Initially use ordinal values / user weights; later optionally ingest market data with timestamp and league context.

## Farming loop
1. Build a connected core route.
2. Add high-value reward rooms and room pairs with useful upgrade interactions.
3. Use generators only when power coverage produces measurable benefit.
4. Prefer upgrades that support the selected farming target.
5. Preserve Foyer connectivity.
6. Account for room loss after bosses / temple closure; do not optimise a static end-state only.

## Explicitly unknown
- Universal room ranking by currency/hour.
- Reliable expected value for every chest / room reward.
- Exact probability distribution of card offers.
- Exact room destabilisation probabilities and target selection.
- Market prices, which vary by league, platform and time.
