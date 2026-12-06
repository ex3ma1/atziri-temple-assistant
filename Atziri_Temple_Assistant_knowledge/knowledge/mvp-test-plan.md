# MVP acceptance tests / golden cases

These are test definitions. Fill expected outputs from verified in-game observations or a trusted planner before treating them as golden expected values.

## Placement and connectivity
1. Empty grid: first Path placement beside the Foyer is legal.
2. Path orientation: a Path without an exit toward a neighbour must not connect through that side.
3. Foyer reachability: a room disconnected from Foyer must be marked inactive.
4. Upgrade adjacency: listed upgrade pair becomes linked when adjacent, if legal placement rules permit.
5. Conversion: Garrison + adjacent Synthflesh Lab yields Transcendent Barracks, not merely a tier increase.
6. Conversion: Garrison + adjacent Spymaster yields Legion Barracks.
7. Tier cap: default cap 3; with Transcendent Progress cap 4.
8. Special rule: Thaumaturge upgrades Alchemy Lab only to tier 2.
9. Flesh Surgeon: tier follows highest adjacent Synthflesh Lab, not generic adjacency increment.
10. Power: generator powers only valid connected Path segments within verified range.
11. Golem Works: power tier stacking capped at two.
12. Foyer connectivity: removal of a critical Path invalidates downstream room connectivity.

## Progression
13. Architect chamber location is treated as an input/discovered special room, not guessed by optimiser.
14. Royal Access Chamber cannot be selected as an ordinary regular card if it is a restricted reward.
15. Boss Rush objective prioritises required Architect / Royal Access / Atziri route progression.
16. Farming objective may choose a detour only when its estimated target value exceeds route cost and risk.

## State capture
17. Screenshot parser marks low-confidence cells for manual confirmation.
18. Manual edits and screenshot import produce the same runtime schema.
19. Unknown room name does not silently map to a similar room.
20. Patch mismatch blocks authoritative recommendations and displays a warning.

## Recommendation quality
21. Every recommendation includes at least one reason and any relevant risk.
22. Alternatives are legal placements, not merely geometrically empty cells.
23. Search timeout returns "best found so far", never "optimal".
24. Changing objective from Boss Rush to Farming changes the score / ranking where expected.
