import type { IconTemplate, RgbaImage } from './image'
import { type BoardFit, locateBoard } from './locate'
import { LOCATE_MIN } from './console'
import { type CardColumn, type CardGuess, findCardColumn, locateCards, readCards } from './cards'

export interface Scan {
  fit: BoardFit | null
  hand: { column: CardColumn; cards: CardGuess[] } | null
  /** The grid can be read: the board was found, or a full-screen 16:9 capture in the default layout. */
  grid: boolean
}

/**
 * Finds the board and the Room Cards panel on a screenshot. Both are drawn at the same UI scale.
 * The card column is cheap to find, so it goes first and leaves the board search ±3 % of scale
 * (none at all when the image is too small for a board at that scale). `prefer` is what the user
 * came for: for a temple, a board missing at the cards' scale is still searched at every scale.
 */
export function scanScreenshot(img: RgbaImage, templates: readonly IconTemplate[], prefer: 'temple' | 'cards'): Scan {
  const found = (f: BoardFit | null) => (f && f.score >= LOCATE_MIN ? f : null)
  let column = locateCards(img, null) ?? findCardColumn(img)
  let fit = column ? found(locateBoard(img, column.s)) : null
  if (!fit && (prefer === 'temple' || !column)) {
    fit = found(locateBoard(img))
    // A column at another scale than the board was not the card panel after all (or was missed): look next to the board.
    if (fit && (!column || Math.abs(column.s / fit.s - 1) > 0.05)) column = locateCards(img, fit) ?? column
  }
  const fullScreen = Math.abs(img.width / img.height - 16 / 9) <= 0.03 && (!column || Math.abs((column.s * 1125) / img.height - 1) < 0.03)
  return {
    fit,
    hand: column ? { column, cards: readCards(img, column, templates) } : null,
    grid: fit !== null || fullScreen,
  }
}
