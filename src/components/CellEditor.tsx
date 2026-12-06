import { useMemo, useState, type Dispatch, type ReactNode } from 'react'
import type { Cell, CellKind, Dir, Point, TempleState } from '../domain/types'
import type { Action } from '../state/store'
import type { DerivedTemple } from '../engine/derive'
import { CellDetails, upgradeSummary } from './CellDetails'
import { GRID_ROOMS, getRoom, searchRooms } from '../domain/catalog'
import { PATH_SHAPES, exitsCode, pathShapeLabel } from '../domain/cards'
import { cellLabel } from '../domain/coords'
import { getCell } from '../domain/state'
import { PathIcon, RoomIcon } from './Glyphs'
import { roman } from './visuals'

interface Props {
  temple: TempleState
  derived: DerivedTemple
  cellPos: Point | null
  diamond: boolean
  dispatch: Dispatch<Action>
}

const MANUAL_TIER_ROOMS = new Set(['sacrificial_chamber', 'spymaster'])

export function CellEditor({ temple, derived, cellPos, diamond, dispatch }: Props) {
  if (!cellPos) {
    return (
      <section className="panel">
        <header className="panel-head">
          <h2>Cell editor</h2>
        </header>
        <p className="muted">Click a cell and copy what the game shows.</p>
      </section>
    )
  }
  const cell = getCell(temple, cellPos.x, cellPos.y)
  return (
    <CellEditorBody key={`${cell.x},${cell.y}`} cell={cell} diamond={diamond} dispatch={dispatch}>
      <CellDetails temple={temple} derived={derived} at={cellPos} />
    </CellEditorBody>
  )
}

function CellEditorBody({ cell, diamond, dispatch, children }: { cell: Cell; diamond: boolean; dispatch: Dispatch<Action>; children: ReactNode }) {
  const [tab, setTab] = useState<CellKind>(cell.kind)
  const [query, setQuery] = useState('')
  const { x, y } = cell
  const room = getRoom(cell.roomId)

  const put = (patch: Omit<Cell, 'x' | 'y' | 'confirmedByUser'>) =>
    dispatch({ type: 'cell/set', cell: { x, y, confirmedByUser: true, ...(cell.restrictedSlot ? { restrictedSlot: true } : {}), ...patch } })

  const pool = useMemo(() => {
    const base = GRID_ROOMS.filter((r) =>
      tab === 'room' ? r.roomClass === 'regular' || r.roomClass === 'conversion' : r.roomClass === 'architect' || r.roomClass === 'restricted',
    )
    return searchRooms(query, base)
  }, [tab, query])

  const setPath = (exits: Dir[] | undefined) => put(exits ? { kind: 'path', pathExits: exits } : { kind: 'path' })
  const setRoom = (roomId: string, kind: 'room' | 'special') => put({ kind, roomId })

  const tiers = room && (cell.kind === 'room' || cell.kind === 'special') ? room.tiers.map((t) => t.tier) : []
  const manualTier = room ? MANUAL_TIER_ROOMS.has(room.id) : false

  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Cell {cellLabel(x, y)}</h2>
        <span className="muted small">
          x{x} y{y}
        </span>
        <button className="btn ghost small" onClick={() => dispatch({ type: 'cell/clear', x, y })} disabled={cell.kind === 'empty'}>
          Clear
        </button>
      </header>

      <div className="segmented" role="tablist" aria-label="Cell content">
        {(
          [
            ['empty', 'Empty'],
            ['path', 'Path'],
            ['room', 'Room'],
            ['special', 'Special'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'active' : ''}
            onClick={() => {
              setTab(k)
              setQuery('')
              if (k === 'empty') dispatch({ type: 'cell/clear', x, y })
              if (k === 'path' && cell.kind !== 'path') setPath(undefined)
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'path' && (
        <>
          <p className="muted small">Shape as on the tile.</p>
          <div className="shape-grid compact">
            <button className={`shape-btn ${cell.kind === 'path' && !cell.pathExits ? 'active' : ''}`} onClick={() => setPath(undefined)} title="Shape unknown">
              <PathIcon exits={undefined} size={40} diamond={diamond} />
              <span className="small">Unknown</span>
            </button>
            {PATH_SHAPES.map((exits) => {
              const active = cell.kind === 'path' && cell.pathExits !== undefined && exitsCode(cell.pathExits) === exitsCode(exits)
              return (
                <button key={exits.join('')} className={`shape-btn ${active ? 'active' : ''}`} onClick={() => setPath([...exits])} title={pathShapeLabel(exits)}>
                  <PathIcon exits={exits} size={40} diamond={diamond} />
                  <span className="small">{exits.join('')}</span>
                </button>
              )
            })}
          </div>
        </>
      )}

      {(tab === 'room' || tab === 'special') && (
        <>
          <input className="input" placeholder="Search room or tier name" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="room-list compact">
            {pool.map((r) => (
              <li key={r.id}>
                <button className={`room-row ${cell.roomId === r.id ? 'active' : ''}`} onClick={() => setRoom(r.id, tab === 'room' ? 'room' : 'special')}>
                  <RoomIcon roomId={r.id} size={34} />
                  <span className="room-row-text">
                    <span>{r.name}</span>
                    <span className="muted small">
                      {r.roomClass === 'conversion' ? 'conversion result (starts T2)' : r.roomClass === 'architect' ? 'generated by the game' : r.roomClass === 'restricted' ? 'restricted reward' : r.cardName}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {pool.length === 0 && <li className="muted small">No exact match.</li>}
          </ul>
        </>
      )}

      {room && tiers.length > 1 && (
        <div className="field">
          <label htmlFor="tier-select" title={manualTier ? 'This room is upgraded inside the temple, so its tier is entered by hand (TIER-8/9)' : 'Optional: the tool computes tiers itself and flags a mismatch'}>
            {manualTier ? 'Tier' : 'Tier in game (optional)'}
          </label>
          <select
            id="tier-select"
            className="input"
            value={cell.tier ?? ''}
            onChange={(e) => {
              const next: Cell = { ...cell, confirmedByUser: true }
              if (e.target.value === '') delete next.tier
              else next.tier = Number(e.target.value)
              dispatch({ type: 'cell/set', cell: next })
            }}
          >
            <option value="">{manualTier ? '— (assume I)' : '— not entered'}</option>
            {tiers.map((t) => (
              <option key={t} value={t}>
                {roman(t)} · {room.tiers.find((d) => d.tier === t)?.name ?? `Tier ${t}`}
              </option>
            ))}
          </select>

        </div>
      )}

      {room && cell.kind === 'room' && (
        <label className="check">
          <input
            type="checkbox"
            checked={cell.medallion === 'quipolatl'}
            onChange={(e) => {
              const next: Cell = { ...cell, confirmedByUser: true }
              if (e.target.checked) next.medallion = 'quipolatl'
              else delete next.medallion
              dispatch({ type: 'cell/set', cell: next })
            }}
          />
          Quipolatl's Medallion (+1 tier)
        </label>
      )}

      {cell.roomId === 'royal_access_chamber' && (
        <label className="check">
          <input
            type="checkbox"
            checked={cell.completed === true}
            onChange={(e) => {
              const next: Cell = { ...cell, confirmedByUser: true }
              if (e.target.checked) next.completed = true
              else delete next.completed
              dispatch({ type: 'cell/set', cell: next })
            }}
          />
          Completed
        </label>
      )}

      <label className="check">
        <input type="checkbox" checked={cell.restrictedSlot === true} onChange={() => dispatch({ type: 'cell/toggleRestrictedSlot', x, y })} />
        Offered by the Architect's console (Restricted slot)
      </label>

      {room && room.roomClass !== 'restricted' && room.roomClass !== 'architect' && (
        <div className="room-facts">
          <RoomIcon roomId={room.id} size={30} />
          <span className="muted small">Upgraded by: {upgradeSummary(room.id)}</span>
        </div>
      )}
      {children}
    </section>
  )
}
