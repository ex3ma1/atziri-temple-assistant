import { useEffect, useMemo, useState, type Dispatch } from 'react'
import type { Action, PickerState } from '../state/store'
import { CARD_ROOMS, RESTRICTED_ROOMS, searchRooms, type RoomDef } from '../domain/catalog'
import { PATH_SHAPES, encodeCard, pathShapeLabel } from '../domain/cards'
import { PathIcon, RoomIcon } from './Glyphs'

type Tab = 'path' | 'rooms' | 'restricted'
type Era = 'all' | 'present_day' | 'incursion'

interface Props {
  picker: Exclude<PickerState, null>
  diamond: boolean
  dispatch: Dispatch<Action>
}

export function CardPicker({ picker, diamond, dispatch }: Props) {
  const [tab, setTab] = useState<Tab>('path')
  const [query, setQuery] = useState('')
  const [era, setEra] = useState<Era>('all')

  const close = () => dispatch({ type: 'ui/picker', picker: null })
  const choose = (code: string) =>
    dispatch(picker.purpose === 'add' ? { type: 'card/add', code } : { type: 'card/replace', index: picker.index, code })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dispatch({ type: 'ui/picker', picker: null })
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])

  const rooms = useMemo(() => {
    const pool = tab === 'restricted' ? RESTRICTED_ROOMS : CARD_ROOMS
    return searchRooms(query, pool).filter((r) => tab === 'restricted' || era === 'all' || r.availability === era)
  }, [tab, query, era])

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Choose a Room Card" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>{picker.purpose === 'add' ? 'Add Room Card' : `Replace card ${picker.index + 1}`}</h2>
          <button className="icon-btn" onClick={close} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="tabs" role="tablist">
          {(
            [
              ['path', 'Path'],
              ['rooms', 'Rooms'],
              ['restricted', 'Restricted'],
            ] as const
          ).map(([t, label]) => (
            <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'path' && (
          <>
            <p className="muted small">Same shape as on the in-game card.</p>
            <div className="shape-grid">
              {PATH_SHAPES.map((exits) => (
                <button key={exits.join('')} className="shape-btn" onClick={() => choose(encodeCard({ type: 'path', exits: [...exits] }))} title={pathShapeLabel(exits)}>
                  <PathIcon exits={exits} size={54} diamond={diamond} />
                  <span className="small">{pathShapeLabel(exits)}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {tab !== 'path' && (
          <>
            <div className="picker-filters">
              <input className="input" autoFocus placeholder="Search by room or tier name (e.g. Chamber of Souls)" value={query} onChange={(e) => setQuery(e.target.value)} />
              {tab === 'rooms' && (
                <div className="chips">
                  {(
                    [
                      ['all', 'All'],
                      ['present_day', 'Present-day'],
                      ['incursion', 'Incursion'],
                    ] as const
                  ).map(([e, label]) => (
                    <button key={e} className={`chip ${era === e ? 'active' : ''}`} onClick={() => setEra(e)}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {tab === 'restricted' && (
              <p className="muted small">Placed only on tiles the Architect's console offers.</p>
            )}
            <ul className="room-list">
              {rooms.map((r) => (
                <RoomRow key={r.id} room={r} onPick={() => choose(r.id)} />
              ))}
              {rooms.length === 0 && <li className="muted">Nothing found for “{query}”.</li>}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}

function RoomRow({ room, onPick }: { room: RoomDef; onPick: () => void }) {
  return (
    <li>
      <button className="room-row" onClick={onPick}>
        <RoomIcon roomId={room.id} size={34} />
        <span className="room-row-text">
          <span>{room.cardName}</span>
          <span className="muted small">
            {room.cardName !== room.name ? `${room.name} · ` : ''}
            {room.roomClass === 'restricted' ? 'restricted reward' : room.availability === 'incursion' ? 'incursion' : 'present-day'}
          </span>
        </span>
      </button>
    </li>
  )
}
