# Atziri Temple Assistant — Knowledge Pack

This folder is the initial knowledge base for an MVP planner / optimiser for Path of Exile 2 Atziri's Temple.

## Contents
- `rooms.json` — structured room catalog, tiers, effects, upgrade/conversion relations, medallions and special rooms.
- `mechanics-and-rules.md` — grid, placement, connectivity, tier, power and progression rules.
- `strategy-boss-rush.md` — Boss Rush objective and planning priorities.
- `strategy-farming.md` — full-temple farming objective framework.
- `medallions.md` — medallion effects and known conflicts.
- `runtime-state-schema.md` — proposed TypeScript runtime state contract.
- `mvp-test-plan.md` — acceptance tests / golden-case definitions.
- `sources.md` — source URLs, provenance and update policy.
- `AGENT_INSTRUCTIONS.md` — instructions to give OpenCode / Claude Code.

## Important limitations
This is a useful starter knowledge pack, not a finished verified rules engine. The numerical room data is transcribed from ExileDB's 0.5.5 game-file-derived cheat sheet. Some placement / graph / power rules are community-derived and need in-game validation. The Boss Rush and Farming documents are heuristics, not guaranteed profit models.

Before coding recommendations, ask the agent to implement a source/confidence audit and the rule tests. Do not ask it to "train an AI"; build deterministic mechanics and optimisation first, then use an LLM only for explanations or screenshot parsing.

## Baseline
- Game: Path of Exile 2 Early Access
- Patch: 0.5.5
- Client build: 0.5.5.5
- Prepared: 2026-12-06
- Note: revalidate after patch 1.0 / any subsequent balance update.
