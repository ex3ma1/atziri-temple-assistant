import type { Dir, Point } from './types'

export const GRID_SIZE = 9
export const CELL_COUNT = GRID_SIZE * GRID_SIZE

/** GRID-2/GRID-3: Foyer sits below the bottom-centre cell, Atziri above the top-centre cell. */
export const FOYER: Readonly<Point> = { x: 4, y: GRID_SIZE }
export const ATZIRI: Readonly<Point> = { x: 4, y: -1 }
export const FOYER_ADJACENT: Readonly<Point> = { x: 4, y: GRID_SIZE - 1 }
export const ATZIRI_ADJACENT: Readonly<Point> = { x: 4, y: 0 }

export const DIRS: readonly Dir[] = ['N', 'E', 'S', 'W']

export const DELTA: Readonly<Record<Dir, Readonly<Point>>> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
}

export const OPPOSITE: Readonly<Record<Dir, Dir>> = { N: 'S', E: 'W', S: 'N', W: 'E' }

export function inGrid(x: number, y: number): boolean {
  return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE
}

export function cellIndex(x: number, y: number): number {
  return y * GRID_SIZE + x
}

export function step(p: Point, dir: Dir): Point {
  return { x: p.x + DELTA[dir].x, y: p.y + DELTA[dir].y }
}

/** In-grid orthogonal neighbours. */
export function gridNeighbours(x: number, y: number): Array<Point & { dir: Dir }> {
  const out: Array<Point & { dir: Dir }> = []
  for (const dir of DIRS) {
    const n = step({ x, y }, dir)
    if (inGrid(n.x, n.y)) out.push({ ...n, dir })
  }
  return out
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

const COLUMN_LETTERS = 'ABCDEFGHI'

/**
 * Human-friendly cell label: columns A–I left→right, rows 1–9 counted from the Foyer side.
 * (4,8) — the cell next to the Foyer — is "E1"; (4,0) — next to Atziri — is "E9".
 */
export function cellLabel(x: number, y: number): string {
  return `${COLUMN_LETTERS[x] ?? '?'}${GRID_SIZE - y}`
}
