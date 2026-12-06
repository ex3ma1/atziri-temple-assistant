# Sources and provenance

Checked: 2026-12-06. Data baseline: PoE2 Early Access patch 0.5.5 / client build 0.5.5.5 unless noted.

## Primary structured data
1. ExileDB — Vaal Temple Cheat Sheet (room tiers, effects, upgrade/conversion relations, medallions, special rooms, benches, temple level table):
   https://exiledb.com/tools/temple
   Claims page data is read from game client files, patch 0.5.5 build 0.5.5.5.
2. ExileDB — Vaal Temple Planner (grid/link/power rules; explicitly separates game-file room data from community-derived grid rules):
   https://exiledb.com/tools/temple/planner
3. ExileDB — Tools / database index:
   https://exiledb.com/tools

## Mechanics / community wiki
4. PoE2 Wiki — Atziri's Temple:
   https://www.poe2wiki.net/wiki/Atziri%27s_Temple
   Used for Room Card placement, Path orientation, direct room interactions, medallions and console flow. Verify against current patch.
5. PoE2DB — Room Upgrades:
   https://poe2db.tw/us/Room_Upgrades
6. PoE2DB — Atziri's Temple:
   https://poe2db.tw/us/Atziris_Temple

## Guides / strategies (not authoritative game rules)
7. Worst Guides Ever — PoE2 Atziri's Temple Guide 0.5.5:
   https://worstguidesever.com/poe2-atziris-temple-guide/
   Published 2026-11-17. Covers unlock progression, room uses, farming, destabilisation caveats. Treat strategy and market claims as community reporting.
8. Diztoh — PoE 2 Vaal Temple Boss Rush:
   https://www.youtube.com/watch?v=yzhgCGTVfZ4
   Published 2026-09-30. Boss rush route and repeated Atziri cycle.
9. Exile Codex summary of Diztoh Boss Rush:
   https://exile.codex-wiki.com/guides/poe-2-vaal-temple-boss-rush-how-to-farm-atziri-s-communion
10. DEADRABB1T — Temple farm in 0.5:
    https://exile.codex-wiki.com/guides/how-to-farm-temple-in-0-5-atziri-rush-strategy-farming
11. Atziri Temple Rush vs Full Temple guide:
    https://exile.codex-wiki.com/guides/atziri-temple-full-guide-rush-atziri-or-full-temple-best/

## Planner implementation reference
12. Tetriszocker Atziri Temple Planner:
    https://tetriszocker.github.io/atziri-temple-editor/
    Useful reference for Ingame / Manual placement modes and green legal-placement highlights. It explicitly lists known issues; do not copy its behaviour without testing.

## Source policy
- Prefer game-file-derived data from ExileDB / PoE2DB for numerical room effects.
- Prefer in-game observations and official patch notes for actual placement and progression legality.
- Community guides are strategy evidence, not game rules.
- Every imported fact should carry `source`, `patch`, `confidence`, and `last_verified`.
- Recheck all data when patch changes; 1.0 is scheduled for 2026-12-11 per sources available at time of preparation, so 0.5.5 assumptions may become stale.
