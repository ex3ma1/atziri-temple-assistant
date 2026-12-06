import type { IconTemplate, RgbaImage } from './image'
import { type BoardFit, locateBoard } from './locate'
import { LOCATE_MIN } from './console'
import { type CardColumn, type CardGuess, findCardColumn, locateCards, readCards } from './cards'
import { type MedallionGrid, type MedallionGuess, findMedallionGrid, locateMedallions, readMedallions } from './medallionPanel'

export interface Scan {
  fit: BoardFit | null
  hand: { column: CardColumn; cards: CardGuess[] } | null
  medallions: { grid: MedallionGrid; slots: MedallionGuess[] } | null
  /** The grid can be read: the board was found, or a full-screen 16:9 capture in the default layout. */
  grid: boolean
}

/**
 * Finds the board, the Room Cards and the Medallions panel on a screenshot; all three are drawn at
 * the same UI scale. The card column is cheap to find, so it goes first and leaves the board search
 * ±3 % of scale (none at all when the image is too small for a board at that scale); a crop of just
 * the medallion panel does the same. `prefer` is what the user came for: for a temple, a board
 * missing at that scale is still searched at every scale.
 */
export function scanScreenshot(img: RgbaImage, templates: readonly IconTemplate[], prefer: 'temple' | 'cards' | 'medallions'): Scan {
  const found = (f: BoardFit | null) => (f && f.score >= LOCATE_MIN ? f : null)
  let column = locateCards(img, null) ?? findCardColumn(img)
  const crop = !column && prefer === 'medallions' ? findMedallionGrid(img) : null
  const hint = column?.s ?? crop?.s
  let fit = hint ? found(locateBoard(img, hint)) : null
  if (!fit && (prefer === 'temple' || !hint)) {
    fit = found(locateBoard(img))
    // A column at another scale than the board was not the card panel after all (or was missed): look next to the board.
    if (fit && (!column || Math.abs(column.s / fit.s - 1) > 0.05)) column = locateCards(img, fit) ?? column
  }
  const fullScreen = Math.abs(img.width / img.height - 16 / 9) <= 0.03 && (!column || Math.abs((column.s * 1125) / img.height - 1) < 0.03)
  // Next to the board or in the full-screen layout; otherwise a crop of the panel — never inside a card crop.
  const medallionGrid = fit || fullScreen ? locateMedallions(img, fit) : (crop ?? (column ? null : findMedallionGrid(img)))
  return {
    fit,
    hand: column ? { column, cards: readCards(img, column, templates) } : null,
    medallions: medallionGrid ? { grid: medallionGrid, slots: readMedallions(img, medallionGrid, templates) } : null,
    grid: fit !== null || fullScreen,
  }
}
