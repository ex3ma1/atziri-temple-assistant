import type { Dispatch } from 'react'
import type { Action } from '../state/store'
import type { HandHint } from '../optimizer/recommend'
import { MAX_CARDS, cardInGameName, cardTitle, parseCard, pathShapeLabel } from '../domain/cards'
import { PathIcon, RoomIcon } from './Glyphs'

interface Props {
  cards: readonly string[]
  selected: number | null
  diamond: boolean
  /** Best move of each card (optimizer); ★ = place first. */
  hints?: readonly HandHint[]
  /** Plan mode: work out the whole hand at once. */
  onPlanAll?: () => void
  planBusy?: boolean
  /** Opens the screenshot reader for the hand. */
  onFromScreenshot?: () => void
  dispatch: Dispatch<Action>
}

export function RoomCards({ cards, selected, diamond, hints, onPlanAll, planBusy, onFromScreenshot, dispatch }: Props) {
  const slots = Array.from({ length: MAX_CARDS }, (_, i) => cards[i])
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Room Cards</h2>
        <span className="muted">{cards.length}/{MAX_CARDS}</span>
        {cards.length > 0 && (
          <button className="btn ghost small" onClick={() => dispatch({ type: 'card/clearAll' })} title="Remove all cards">
            Clear
          </button>
        )}
      </header>
      <div className="card-grid">
        {slots.map((code, i) => {
          if (code === undefined) {
            return (
              <button
                key={`empty-${i}`}
                className="room-card empty"
                onClick={() => dispatch({ type: 'ui/picker', picker: { purpose: 'add' } })}
                disabled={i !== cards.length}
                aria-label="Add Room Card"
              >
                <span className="plus">+</span>
                <span className="muted small">{i === cards.length ? 'Add card' : ''}</span>
              </button>
            )
          }
          const card = parseCard(code)
          if (!card) return null
          const isSel = selected === i
          const inGame = cardInGameName(card)
          const title = cardTitle(card)
          const hint = hints?.[i]
          return (
            <div key={`${code}-${i}`} className={`room-card ${isSel ? 'selected' : ''} type-${card.type} ${hint?.star ? 'starred' : ''}`}>
              {hint && (
                <span className={`card-hint ${hint.beneficial ? 'good' : ''}`} title={hint.summary}>
                  {hint.star ? '★ ' : ''}
                  {hint.cell ? `→ ${hint.cell}` : '—'}
                </span>
              )}
              <button
                className="room-card-main"
                onClick={() => dispatch({ type: 'ui/selectCard', index: isSel ? null : i })}
                aria-pressed={isSel}
                title={isSel ? 'Deselect card' : 'Select card for placement'}
              >
                {card.type === 'path' ? <PathIcon exits={card.exits} size={46} diamond={diamond} /> : <RoomIcon roomId={card.roomId} size={46} />}
                <span className="room-card-text">
                  <span className="room-card-name">{inGame}</span>
                  <span className="muted small">
                    {card.type === 'path' ? pathShapeLabel(card.exits) : title !== inGame ? title : card.type === 'restricted' ? 'Restricted room' : 'Room'}
                  </span>
                </span>
              </button>
              <div className="room-card-actions">
                <button className="icon-btn" title="Replace card" aria-label="Replace card" onClick={() => dispatch({ type: 'ui/picker', picker: { purpose: 'replace', index: i } })}>
                  ↺
                </button>
                <button className="icon-btn" title="Remove card" aria-label="Remove card" onClick={() => dispatch({ type: 'card/remove', index: i })}>
                  ✕
                </button>
              </div>
            </div>
          )
        })}
      </div>
      {(onFromScreenshot || (onPlanAll && cards.length >= 2)) && (
        <div className="cards-actions">
          {onFromScreenshot && (
            <button className="btn" onClick={onFromScreenshot} title="Read the cards from a screenshot of the console (full screen or just the card column)">
              From screenshot
            </button>
          )}
          {onPlanAll && cards.length >= 2 && (
            <button className="btn plan-all" onClick={onPlanAll} disabled={planBusy} title="Work out where every card goes, preview it, then place them all at once">
              {planBusy ? 'Planning…' : `▶ Plan all ${cards.length}`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
