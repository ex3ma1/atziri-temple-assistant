import { useEffect, useMemo, useState, type Dispatch } from 'react'
import type { Action } from '../state/store'
import { CARD_ROOMS, MEDALLIONS, searchRooms } from '../domain/catalog'
import { UROMOTI } from '../domain/medallions'
import { MedallionGlyph } from './Glyphs'
import { RoomRow } from './CardPicker'

type Tab = 'room' | 'other'

/** Adds a medallion: Uromoti's by the room shown on it, the others by name. */
export function MedallionPicker({ dispatch }: { dispatch: Dispatch<Action> }) {
  const [tab, setTab] = useState<Tab>('room')
  const [query, setQuery] = useState('')
  const close = () => dispatch({ type: 'ui/picker', picker: null })
  const add = (key: string) => dispatch({ type: 'medallion/add', key })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dispatch({ type: 'ui/picker', picker: null })
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])

  const rooms = useMemo(() => searchRooms(query, CARD_ROOMS), [query])
  const others = MEDALLIONS.filter((m) => m.id !== UROMOTI)

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Add Medallion" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>Add Medallion</h2>
          <button className="icon-btn" onClick={close} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="tabs" role="tablist">
          {(
            [
              ['room', 'With a room icon'],
              ['other', 'Other'],
            ] as const
          ).map(([t, label]) => (
            <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'room' ? (
          <>
            <p className="muted small">Uromoti's Medallion — pick the room shown on it. It is planned like an extra Room Card of that room.</p>
            <div className="picker-filters">
              <input className="input" autoFocus placeholder="Search by room or tier name (e.g. Spymaster's Study)" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <ul className="room-list">
              {rooms.map((r) => (
                <RoomRow key={r.id} room={r} onPick={() => add(`${UROMOTI}:${r.id}`)} />
              ))}
              {rooms.length === 0 && <li className="muted">Nothing found for “{query}”.</li>}
            </ul>
          </>
        ) : (
          <>
            <p className="muted small">Listed with their effect; the app does not plan these.</p>
            <ul className="room-list">
              {others.map((m) => (
                <li key={m.id}>
                  <button className="room-row" onClick={() => add(m.id)} title={m.warning}>
                    <MedallionGlyph letter={m.name.charAt(0)} size={40} />
                    <span className="room-row-text">
                      <span>{m.name}</span>
                      <span className="muted small">
                        {m.effect}
                        {m.warning ? ' (unverified)' : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
