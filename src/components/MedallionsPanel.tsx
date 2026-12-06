import type { Dispatch } from 'react'
import type { Action } from '../state/store'
import type { MedallionHint } from '../optimizer/recommend'
import { MAX_MEDALLIONS, medallionLabel, medallionList, medallionName, parseMedallion } from '../domain/medallions'
import { MedallionGlyph, RoomIcon } from './Glyphs'

interface Props {
  medallions: Readonly<Record<string, number>>
  selected: string | null
  /** Plan mode: best move of each Uromoti's Medallion. */
  hints?: ReadonlyMap<string, MedallionHint>
  /** Opens the screenshot reader for the medallions. */
  onFromScreenshot?: () => void
  dispatch: Dispatch<Action>
}

/**
 * The medallions the player holds. Uromoti's Medallion (room icon in game) is selected and placed
 * like a Room Card of its room (MED-1); the others are listed with their effect.
 */
export function MedallionsPanel({ medallions, selected, hints, onFromScreenshot, dispatch }: Props) {
  const list = medallionList(medallions)
  const full = list.length >= MAX_MEDALLIONS
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Medallions</h2>
        <span className="muted">
          {list.length}/{MAX_MEDALLIONS}
        </span>
        <button
          className="btn ghost small"
          disabled={full}
          onClick={() => dispatch({ type: 'ui/picker', picker: { purpose: 'medallion' } })}
          title={full ? 'The console holds at most 6 medallions' : 'Add a medallion you hold'}
        >
          + Add
        </button>
      </header>
      {list.length === 0 ? (
        <p className="muted small">Uromoti's Medallion (a room icon in game) is planned here like an extra Room Card.</p>
      ) : (
        <div className="card-grid">
          {list.map((key, i) => {
            const m = parseMedallion(key)
            if (!m) return null
            const name = medallionName(m)
            const label = medallionLabel(m)
            const remove = (
              <div className="room-card-actions">
                <button className="icon-btn" title="Remove medallion" aria-label="Remove medallion" onClick={() => dispatch({ type: 'medallion/remove', key })}>
                  ✕
                </button>
              </div>
            )
            if (m.type === 'other') {
              const tip = `${name}: ${m.def.effect}${m.def.warning ? ` — ${m.def.warning}` : ''}${
                m.def.id === 'quipolatl' ? "\nAfter using it in game: Edit → click the room → tick “Quipolatl's Medallion used”." : ''
              }`
              return (
                <div key={`${key}-${i}`} className="room-card medallion info" title={tip}>
                  <div className="room-card-main">
                    <MedallionGlyph letter={label.charAt(0)} size={40} />
                    <span className="room-card-text">
                      <span className="room-card-name">{label}</span>
                      <span className="muted small clamp-2">{m.def.effect}</span>
                    </span>
                  </div>
                  {remove}
                </div>
              )
            }
            // Identical medallions share a key: the first of them shows the selection.
            const isSel = selected === key && list.indexOf(key) === i
            const hint = hints?.get(key)
            return (
              <div key={`${key}-${i}`} className={`room-card medallion ${isSel ? 'selected' : ''}`}>
                {hint && (
                  <span className={`card-hint ${hint.beneficial ? 'good' : ''}`} title={hint.summary}>
                    {hint.cell ? `→ ${hint.cell}` : '—'}
                  </span>
                )}
                <button
                  className="room-card-main"
                  onClick={() => dispatch({ type: 'ui/selectMedallion', key: isSel ? null : key })}
                  aria-pressed={isSel}
                  title={isSel ? 'Deselect' : `${name}: place a ${label} — like a Room Card of that room (MED-1)`}
                >
                  <RoomIcon roomId={m.roomId} size={40} />
                  <span className="room-card-text">
                    <span className="room-card-name">{label}</span>
                    <span className="muted small">Uromoti</span>
                  </span>
                </button>
                {remove}
              </div>
            )
          })}
        </div>
      )}
      {onFromScreenshot && (
        <div className="cards-actions">
          <button className="btn" onClick={onFromScreenshot} title="Read the medallions from a screenshot of the console (full screen or just the Medallions panel)">
            From screenshot
          </button>
        </div>
      )}
    </section>
  )
}
