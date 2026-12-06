# Runtime state schema (MVP)

This is a proposed application data contract, not extracted game data. Keep runtime state separate from static knowledge.

```ts
type Cell = {
  x: number; // 0..8
  y: number; // 0..8
  kind: "empty" | "path" | "room" | "special";
  roomId?: string;
  tier?: number;
  pathExits?: Array<"N" | "E" | "S" | "W">;
  confirmedByUser: boolean;
};

type TempleState = {
  patch: string;
  grid: Cell[]; // exactly 81 cells
  foyer: { x: number; y: number };
  atziriEndpoint: { x: number; y: number };
  architect?: { x: number; y: number; discovered: boolean };
  progression: {
    royalAccessUnlocked: boolean;
    royalAccessPlaced: boolean;
    royalAccessCompleted: boolean;
    atziriUnlocked: boolean;
  };
  cards: string[]; // current offered card ids
  medallions: Record<string, number>;
  energisedCrystals?: number;
  templeAreaLevel?: number;
  atlasNotables: string[];
  objective: "boss_rush" | "farming";
  farmingTarget?: "balanced" | "currency" | "lineage_gems" | "crafting" | "experience";
};

type Recommendation = {
  roomId: string;
  x: number;
  y: number;
  score: number;
  reasons: string[];
  risks: string[];
  alternatives: Array<{x:number;y:number;score:number;reason:string}>;
  ruleRefs: string[];
  confidence: "high" | "medium" | "low";
};
```

## Input pipeline
1. Screenshot OCR / vision returns a draft `TempleState` plus per-cell confidence.
2. User confirms uncertain cells.
3. Manual editor writes the same `TempleState` structure.
4. Rules engine validates the state.
5. Optimiser evaluates only legal candidate placements.
6. UI shows best placement, alternatives, reasons, and confidence.

## Safety against bad recommendations
- Never recommend a cell unless placement legality is verified.
- If a rule is unknown, mark the recommendation low-confidence or ask for confirmation.
- Keep a full undo history.
- Explain why the top candidate beats alternatives.
- Never claim globally optimal if using beam search / bounded search; label as best-found.
