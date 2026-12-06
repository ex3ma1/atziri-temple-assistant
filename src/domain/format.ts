const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V']

/** Tiers are shown as Roman numerals, like in the game. */
export function roman(n: number | undefined): string {
  return n === undefined ? '' : (ROMAN[n] ?? String(n))
}
