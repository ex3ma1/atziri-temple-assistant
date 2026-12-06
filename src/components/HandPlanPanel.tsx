import type { HandPlan } from '../optimizer/handPlan'
import { cardTitle, parseCard } from '../domain/cards'
import { cellLabel } from '../domain/coords'
import { PathIcon, RoomIcon } from './Glyphs'

interface Props {
  plan: HandPlan
  diamond: boolean
  onPlace: () => void
  onCancel: () => void
}

function CardBadge({ code, diamond }: { code: string; diamond: boolean }) {
  const card = parseCard(code)
  if (!card) return null
  return card.type === 'path' ? <PathIcon exits={card.exits} size={30} diamond={diamond} /> : <RoomIcon roomId={card.roomId} size={30} />
}

/** Preview of the whole hand: numbered steps (also drawn on the grid), the end result, one button to place all. */
export function HandPlanPanel({ plan, diamond, onPlace, onCancel }: Props) {
  return (
    <section className="panel hand-plan">
      <header className="panel-head">
        <h2>Plan for the hand</h2>
        <span className="chip on" title="Where the temple ends up after the whole plan">
          {plan.result}
        </span>
      </header>
      <ol className="plan-steps">
        {plan.steps.map((s, i) => {
          const card = parseCard(s.code)
          return (
            <li key={`${s.code}-${i}`}>
              <span className="plan-n">{i + 1}</span>
              <CardBadge code={s.code} diamond={diamond} />
              <span className="plan-text">
                <span>
                  <b>{cellLabel(s.x, s.y)}</b> · {card ? cardTitle(card) : s.code}
                </span>
                <span className="muted small">{s.summary}</span>
              </span>
            </li>
          )
        })}
      </ol>
      {plan.kept.length > 0 && (
        <p className="muted small">
          Stays in hand: {plan.kept.map((c) => (parseCard(c) ? cardTitle(parseCard(c)!) : c)).join(', ')} — no cell helps the goal.
        </p>
      )}
      <div className="plan-actions">
        <button className="btn primary" onClick={onPlace}>
          Place all {plan.steps.length} <kbd>Enter</kbd>
        </button>
        <button className="btn" onClick={onCancel}>
          Cancel <kbd>Esc</kbd>
        </button>
      </div>
    </section>
  )
}
