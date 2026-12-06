import type { Point, TempleState } from '../domain/types'
import { cellIndex, cellLabel } from '../domain/coords'
import { getRoom } from '../domain/catalog'
import { pathShapeLabel } from '../domain/cards'
import { getCell } from '../domain/state'
import { SPECIAL_TIERS, upgradesOf } from '../data/interactions'
import type { DerivedTemple } from '../engine/derive'
import { roman } from './visuals'

const STATUS_TEXT = {
  empty: { text: 'Empty cell', cls: 'muted' },
  connected: { text: 'Linked to the Foyer', cls: 'ok-text' },
  uncertain: { text: 'Link unverified', cls: 'warn-text' },
  disconnected: { text: 'Not linked to the Foyer (inactive)', cls: 'bad-text' },
} as const

function tierRange(s: number, l: number): string {
  return s === l ? roman(s) : `${roman(s)}–${roman(l)}`
}

/** Engine view of one cell: link status, computed tier with contributions, power. */
export function CellDetails({ temple, derived, at }: { temple: TempleState; derived: DerivedTemple; at: Point }) {
  const cell = getCell(temple, at.x, at.y)
  const d = derived.cells[cellIndex(at.x, at.y)]!
  const room = getRoom(cell.roomId)
  const status = STATUS_TEXT[d.status]
  const t = d.tier
  return (
    <div className="cell-details">
      <div className="cell-details-head">
        <strong>{cellLabel(at.x, at.y)}</strong>
        <span className="small">
          {cell.kind === 'empty' ? (cell.restrictedSlot ? 'Restricted slot' : 'Empty') : cell.kind === 'path' ? (cell.pathExits ? `Path · ${pathShapeLabel(cell.pathExits)}` : 'Path · shape unknown') : room?.name}
        </span>
      </div>
      {cell.kind !== 'empty' && <div className={`small ${status.cls}`}>{status.text}</div>}
      {t && (
        <div className="tier-breakdown">
          <div className="small">
            Tier <strong className="tier-num">{tierRange(t.strict, t.lenient)}</strong>
            {t.strict !== t.lenient && <span className="muted"> ({roman(t.lenient)} possible)</span>}
            <span className="muted"> · max {roman(t.cap)}</span>
          </div>
          {t.parts.length > 0 && (
            <ul className="parts">
              {t.parts.map((p, i) => (
                <li key={i} className={p.lenientOnly ? 'lenient' : ''}>
                  {p.amount > 0 ? `+${p.amount} ` : ''}
                  {p.label} <code>{p.rule}</code>
                  {p.lenientOnly && <span className="muted"> (possible)</span>}
                </li>
              ))}
            </ul>
          )}
          {t.mismatch && (
            <div className="small warn-text">
              You entered tier {roman(t.observed)} — the rules give {tierRange(t.strict, t.lenient)}. Either the input or the rules need a second look.
            </div>
          )}
        </div>
      )}
      {d.power && (
        <div className="small">
          Power: {d.power.strict}
          {d.power.lenient > d.power.strict ? `–${d.power.lenient}` : ''} of max {d.power.cap} Generator(s) <code>POWER-2</code>
          {d.power.lenient > d.power.strict && <span className="muted"> (higher value unverified)</span>}
        </div>
      )}
    </div>
  )
}

/** "Upgraded by" text from the audited interaction table (caps and special rules included). */
export function upgradeSummary(roomId: string): string {
  const special = SPECIAL_TIERS[roomId]
  if (special?.kind === 'count') return `${special.sources.map((s) => getRoom(s)?.name).join(' / ')}: tier = number linked (max ${special.max}) · ${special.rule}`
  if (special?.kind === 'neighbourTier') return `Tier equals the adjacent ${getRoom(special.source)?.name} · ${special.rule}`
  if (special?.kind === 'manual') return `Raised in the temple, enter manually · ${special.rule}`
  const parts = upgradesOf(roomId).map((u) => `${getRoom(u.source)?.name}${u.maxCount > 1 ? ` ×${u.maxCount}` : ''}${u.strict ? '' : ' (disputed)'}`)
  const power = getRoom(roomId)?.powerTiers ?? 0
  if (power > 0) parts.push(`Power ×${power}`)
  return parts.length ? parts.join(', ') : 'No adjacency upgrades'
}
