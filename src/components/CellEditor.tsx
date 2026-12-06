import type { Dispatch, ReactNode } from 'react'
import type { Cell, Point, TempleState } from '../domain/types'
import type { Action } from '../state/store'
import type { DerivedTemple } from '../engine/derive'
import { CellDetails } from './CellDetails'
import { getRoom } from '../domain/catalog'
import { cellIndex, cellLabel } from '../domain/coords'
import { getCell } from '../domain/state'
import { roman } from './visuals'

interface Props {
  temple: TempleState
  derived: DerivedTemple
  cellPos: Point | null
  dispatch: Dispatch<Action>
}

const MANUAL_TIER_ROOMS = new Set(['sacrificial_chamber', 'spymaster'])

/** Edit mode: properties of the selected cell (tier, medallion, slot). What the cell holds is set with the brush. */
export function CellEditor({ temple, derived, cellPos, dispatch }: Props) {
  if (!cellPos) {
    return (
      <section className="panel">
        <header className="panel-head">
          <h2>Cell</h2>
        </header>
        <p className="muted small">Click a cell to set its tier or mark a Restricted slot.</p>
      </section>
    )
  }
  const cell = getCell(temple, cellPos.x, cellPos.y)
  const computed = derived.cells[cellIndex(cellPos.x, cellPos.y)]?.tier?.strict
  return (
    <CellEditorBody cell={cell} computedTier={computed} dispatch={dispatch}>
      <CellDetails temple={temple} derived={derived} at={cellPos} />
    </CellEditorBody>
  )
}

function CellEditorBody({ cell, computedTier, dispatch, children }: { cell: Cell; computedTier: number | undefined; dispatch: Dispatch<Action>; children: ReactNode }) {
  const { x, y } = cell
  const room = getRoom(cell.roomId)
  const tiers = room && (cell.kind === 'room' || cell.kind === 'special') ? room.tiers.map((t) => t.tier) : []
  const manualTier = room ? MANUAL_TIER_ROOMS.has(room.id) : false
  const update = (change: (next: Cell) => void) => {
    const next: Cell = { ...cell, confirmedByUser: true }
    change(next)
    dispatch({ type: 'cell/set', cell: next })
  }

  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Cell {cellLabel(x, y)}</h2>
        <button className="btn ghost small" onClick={() => dispatch({ type: 'cell/clear', x, y })} disabled={cell.kind === 'empty'} title="Clear this cell (Delete)">
          Clear
        </button>
      </header>

      {room && tiers.length > 1 && (
        <div className="field">
          <label
            htmlFor="tier-select"
            title={
              manualTier
                ? 'This room is upgraded inside the temple, so the app cannot work its tier out — set what the game shows (TIER-8/9)'
                : 'The app works tiers out itself. Set the tier only if the game shows a different one — you will get a warning to double-check'
            }
          >
            Tier shown in game
          </label>
          <select
            id="tier-select"
            className="input"
            value={cell.tier ?? ''}
            onChange={(e) =>
              update((next) => {
                if (e.target.value === '') delete next.tier
                else next.tier = Number(e.target.value)
              })
            }
          >
            <option value="">{manualTier ? '— not set (I)' : `— auto${computedTier ? ` (${roman(computedTier)})` : ''}`}</option>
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
            onChange={(e) =>
              update((next) => {
                if (e.target.checked) next.medallion = 'quipolatl'
                else delete next.medallion
              })
            }
          />
          <span title="Tick if you used Quipolatl's Medallion on this room in game">Quipolatl's Medallion used (+1 tier)</span>
        </label>
      )}

      {cell.roomId === 'royal_access_chamber' && (
        <label className="check">
          <input
            type="checkbox"
            checked={cell.completed === true}
            onChange={(e) =>
              update((next) => {
                if (e.target.checked) next.completed = true
                else delete next.completed
              })
            }
          />
          Completed
        </label>
      )}

      <label className="check">
        <input type="checkbox" checked={cell.restrictedSlot === true} onChange={() => dispatch({ type: 'cell/toggleRestrictedSlot', x, y })} />
        <span title="The console offers this tile for a reward room (vaults, Royal Access Chamber)">Restricted slot</span>
      </label>
      {children}
    </section>
  )
}
