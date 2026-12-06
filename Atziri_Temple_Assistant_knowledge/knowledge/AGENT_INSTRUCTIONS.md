# Instructions for the coding agent

You are implementing Atziri Temple Assistant for Path of Exile 2. Read every file in `knowledge/` before implementing temple logic.

## Non-negotiable rules
1. Do not invent mechanics, room effects, room placement legality, or farming profitability.
2. Treat `rooms.json` as versioned source data, not an infallible universal truth. Preserve source and patch metadata.
3. Keep game rules separate from community strategy heuristics.
4. Implement the rules engine before the optimiser. The optimiser must call the rules engine; never duplicate legality logic in UI components.
5. A candidate cell is recommendable only if the rules engine confirms it is legal.
6. Show reasons, risks, alternatives and confidence for every recommendation.
7. Never label a bounded-search result as globally optimal.
8. Screenshot recognition must produce a draft state requiring confirmation for low-confidence cells.
9. Manual editing and screenshot import must produce the same runtime state schema.
10. If the installed game patch differs from the knowledge baseline, show a prominent version warning and disable claims of authoritative optimality.

## Build sequence
A. Create data models and load `rooms.json`.
B. Implement a deterministic graph model for grid cells, directional Paths, Foyer connectivity and special endpoints.
C. Implement room upgrade/conversion interactions from `rooms.json`, including explicit exceptions.
D. Implement Generator power propagation as a separately tested module; do not hard-code uncertain path semantics without a test/verification note.
E. Implement placement legality and card selection.
F. Build manual 9x9 editor and six-card input.
G. Implement Boss Rush scoring and explainable recommendations.
H. Implement Farming target profiles and explainable recommendations.
I. Add screenshot import only after manual flow is stable.
J. Run and document every test in `mvp-test-plan.md`.

## MVP UI requirements
- 9x9 grid with cell selection and path direction display.
- Room catalog with search and category filters.
- Six current Room Card slots.
- Objective toggle: Boss Rush / Farming.
- Farming target selector: Balanced / Currency / Lineage Gems / Crafting / Experience.
- Recommendation overlay: best cell, legal alternatives, reason, risk, confidence.
- Undo / redo and local save/load.
- Screenshot upload with review-and-confirm step.

## Optimisation requirements
- Use hard constraints for legal placement and required connectivity.
- Use lexicographic priority or documented weights; do not hide arbitrary scoring.
- Boss Rush: prioritise Architect / Royal Access / Atziri progression and a low-detour connected route.
- Farming: maximise user-selected reward utility, room synergies and power benefits while preserving connectivity.
- Recompute after every confirmed placement.
- Support "best next move" and "full plan" modes eventually; MVP may ship best-next-move first.

## Deliverables
- Working local web app.
- `README.md` with install/run steps.
- Unit tests for rules engine.
- A sample temple state.
- A `knowledge-audit.md` mapping every implemented rule to a source and confidence level.
