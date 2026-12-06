# Strategy profile: Boss Rush

**Status:** community strategy summary, not a game rule. Baseline source: Diztoh guide (2026-09-29), cross-checked with Worst Guides Ever (2026-11-17). Patch 0.5.5 context.

## Objective
Minimise the number of placements / route complexity needed to reach Atziri repeatedly while preserving access to the Architect / Royal Access progression when needed.

## Strategic priorities
1. Preserve a connected central route from Foyer toward Atziri's fixed endpoint.
2. Locate and reach the randomly generated Architect's Chamber.
3. Defeat the Architect when the Royal Access Chamber is not yet unlocked / obtained.
4. Prefer Royal Access Chamber over other restricted reward options when the immediate goal is unlocking Atziri.
5. Connect Royal Access Chamber to the main route.
6. Connect the route onward to Atziri's Chamber.
7. Once Atziri access is established, treat side rooms as optional / expendable padding; do not create unnecessary loops.
8. On subsequent cycles, repair the central route if destabilisation breaks it; avoid spending placements on rooms that do not improve route reliability or immediate rewards.

## Objective function proposal
Use a lexicographic score, not one arbitrary weighted sum:
- Hard constraints: legal placement, Foyer connectivity, no invalid overlaps, endpoint connection.
- Priority 1: preserve / complete path to required progression target (Architect or Atziri).
- Priority 2: minimise additional room placements and path detours.
- Priority 3: minimise risk that a destabilisation event disconnects the central route.
- Priority 4: use spare placements for useful side-room upgrades / reward rooms.

## State required from user
- Current 9x9 grid and path orientations.
- Foyer / Atziri endpoint positions.
- Architect's Chamber position, if known.
- Whether Royal Access Chamber is unlocked / already placed / completed.
- Whether Atziri access has already been unlocked.
- Current six cards, medallions and remaining crystals.
- Current temple area level / map level context.
- Whether this is first unlock run or repeat farm cycle.

## Important caveats
- Some guides recommend running the Temple from a map device / specific map tier for area level. Treat this as an externally configurable setup condition, not a placement rule.
- The claim that a central corridor survives multiple cycles is a strategy, not a guarantee. Destabilisation can still damage it.
- Boss Rush and full-room farming are different objective functions. Never mix their scores.
