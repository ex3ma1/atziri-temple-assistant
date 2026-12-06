# Temple mechanics and implementation rules

**Data baseline:** Path of Exile 2 Early Access patch 0.5.5, client build 0.5.5.5. Checked 2026-12-06.
**Important:** this is a versioned knowledge pack, not a guarantee that every community-described placement detail is fully reverse-engineered. Never silently assume an uncertain rule.

## Grid and placement
- Temple console uses a 9 × 9 grid.
- Foyer entrance and Atziri's Chamber are outside the middle of opposite edges.
- A Path has a fixed orientation and connects only in its exit directions.
- Paths connect to neighbouring cells; non-Path rooms can be linked by adjacent Paths.
- Rooms may also connect directly to specific other rooms when the pair has an upgrade/conversion interaction.
- A room counts as part of the active temple only if a valid connection path links it back to the Foyer.
- The game offers six Room Cards after energising the console; approximately half are Paths (community wiki statement; do not hard-code as a probability without validation).
- At least one Room Card must normally be placed to run the temple. A documented CTRL + LMB bypass exists; treat as UI/game behaviour, not a planner assumption.
- Placement order and path-shape rules are not fully enforced by ExileDB's finished-layout planner. The actual recommendation engine must implement and test in-game placement legality, not just final connectivity.

## Tiers and interactions
- Default maximum tier is 3; tier 4 requires the Atlas notable `Transcendent Progress`.
- `rooms.json` contains room-specific tier effects and upgrade/conversion relationships.
- `upgraded_by` means the listed adjacent room can raise the target room's tier.
- `converts` / `converted_by` means the adjacent room changes the room archetype, not merely its tier.
- Some room tiers are driven by power: Smithy and Synthflesh Lab can gain +1 tier from a Generator (up to one); Golem Works can gain +1 per Generator powering it (up to two); Transcendent Barracks also has a generator tier interaction.
- Flesh Surgeon tier is special: it follows the highest adjacent Synthflesh Lab tier. Do not implement it as a normal upgrade edge.
- Thaumaturge can upgrade Alchemy Lab only up to tier 2.
- Commander tier is based on adjacent Garrison / Transcendent Barracks interactions; preserve the special rule from the planner source.

## Generator and power
- Generators provide power to connected Path cells.
- Powered Paths provide power to adjacent rooms.
- ExileDB describes generator reach as `2 + generator tier` path cells. Confirm exact counting and branching semantics in-game before calling the implementation authoritative.
- Model power as a graph traversal over valid Path cells, with explicit tests for range, branching and blocked directions.
- Do not infer that a room is powered merely because it is geometrically close to a Generator.

## Room availability
- Some rooms are available as regular present-day rooms; others are constructed during an Incursion or appear by conversion.
- `availability` in rooms.json is metadata for UI filtering, not a guarantee that a card can appear in every state.
- Restricted reward rooms are not interchangeable with regular Room Cards. They are offered by boss/console progression and medallions.

## Temple access and Atziri progression
- Architect's Chamber appears at a random grid position.
- To obtain the Royal Access Chamber card, the temple must be area level 75 or higher and the Architect must be defeated (community guide; validate current patch).
- Place and connect Royal Access Chamber to the main route.
- Extend the route to Atziri's fixed endpoint and complete Royal Access Chamber before entering Atziri's Chamber.
- Atziri's Medallion is used at the chamber entrance to open Atziri's Vault / Royal Troves (verify current in-game interaction).
- Temple area level depends on crystal/map acquisition conditions; do not infer from character level alone when map-based crystals are involved.

## Destabilisation
- Temple bosses and closing/reopening can destabilise rooms.
- The old permanent-lock / invulnerable snake strategy is reported as no longer viable since 0.5.0.
- Do not promise that any room is safe from removal.
- Boss Rush planning should model side rooms as expendable and preserve the main route as a priority, but exact destabilisation selection is not deterministic enough to assert without more data.
