import type { KeyboardEvent } from 'react'
import type { Cell, Point, TempleState } from '../domain/types'
import { ATZIRI_ADJACENT, CELL_COUNT, FOYER_ADJACENT, GRID_SIZE, cellLabel } from '../domain/coords'
import { getRoom } from '../domain/catalog'
import { pathShapeLabel } from '../domain/cards'
import type { DerivedCell, DerivedTemple } from '../engine/derive'
import type { ViewMode } from '../state/store'
import { PathRoads, RoomBadgeSvg } from './Glyphs'

const CELL = 64
const GAP = 8
const PITCH = CELL + GAP
const L = GRID_SIZE * PITCH - GAP
const C = L / 2
const FRAME = 16
/** Distance of the Foyer/Atziri marker centre from the grid edge; keeps upright pills clear of the frame in the diamond view. */
const MARKER_OFFSET = FRAME + 44

export interface GridHighlights {
  /** Cells where the selected card is legal in the strict world. */
  candidates?: ReadonlySet<string>
  /** Cells legal only in the lenient world (unverified rules). */
  unverified?: ReadonlySet<string>
  /** Best cell found by the optimizer. */
  recommended?: Point | null
  /** Alternative the user is previewing. */
  preview?: Point | null
  /** Empty cells of the planned Boss Rush road. */
  route?: ReadonlySet<string>
}

interface Props {
  temple: TempleState
  derived: DerivedTemple
  view: ViewMode
  selectedCell: Point | null
  armed: boolean
  /** Edit mode with a brush selected: every cell is a paint target. */
  painting?: boolean
  highlights?: GridHighlights
  onCellClick: (x: number, y: number) => void
  /** Right-click; when set, the browser context menu is suppressed on cells. */
  onCellContextMenu?: (x: number, y: number) => void
}

const key = (x: number, y: number) => `${x},${y}`

function describe(cell: Cell, d: DerivedCell): string {
  if (cell.kind === 'empty') return cell.restrictedSlot ? 'Empty · Restricted slot' : 'Empty'
  const status = d.status === 'connected' ? 'linked to Foyer' : d.status === 'uncertain' ? 'link unverified' : 'NOT linked to Foyer'
  if (cell.kind === 'path') return `${cell.pathExits ? `Path · ${pathShapeLabel(cell.pathExits)}` : 'Path · shape unknown'} · ${status}`
  const room = getRoom(cell.roomId)
  const t = d.tier
  const tier = t ? ` · tier ${t.strict === t.lenient ? t.strict : `${t.strict}–${t.lenient}`}${t.mismatch ? ` (you entered ${t.observed})` : ''}` : ''
  const power = d.power && d.power.lenient > 0 ? ` · power ${d.power.strict}${d.power.lenient > d.power.strict ? `–${d.power.lenient}` : ''}/${d.power.cap}` : ''
  return `${room?.name ?? cell.roomId}${tier}${power} · ${status}`
}

function Endpoint({ className, label, x, edgeY, cy, linked, upright }: { className: string; label: string; x: number; edgeY: number; cy: number; linked: 'strict' | 'lenient' | null; upright: (x: number, y: number) => string | undefined }) {
  return (
    <g className={`endpoint ${className} ${linked ? `linked-${linked}` : 'unlinked'}`}>
      <line x1={x} y1={edgeY} x2={x} y2={cy} className="endpoint-link" />
      <g transform={upright(x, cy)}>
        <rect x={x - 40} y={cy - 17} width={80} height={34} rx={17} />
        <text x={x} y={cy + 5} textAnchor="middle">
          {label}
        </text>
      </g>
    </g>
  )
}

/** Short bar in the gap between two linked cells. */
function Bridge({ a, b, strict }: { a: number; b: number; strict: boolean }) {
  const ax = a % GRID_SIZE
  const ay = Math.floor(a / GRID_SIZE)
  const bx = b % GRID_SIZE
  const by = Math.floor(b / GRID_SIZE)
  const cls = `bridge ${strict ? 'strict' : 'lenient'}`
  if (ay === by) {
    const x = Math.min(ax, bx) * PITCH + CELL
    return <rect className={cls} x={x - 6} y={ay * PITCH + CELL / 2 - 5} width={GAP + 12} height={10} rx={3} />
  }
  const y = Math.min(ay, by) * PITCH + CELL
  return <rect className={cls} x={ax * PITCH + CELL / 2 - 5} y={y - 6} width={10} height={GAP + 12} rx={3} />
}

export function TempleGrid({ temple, derived, view, selectedCell, armed, painting, highlights, onCellClick, onCellContextMenu }: Props) {
  const diamond = view === 'diamond'
  const upright = (x: number, y: number) => (diamond ? `rotate(-45 ${x} ${y})` : undefined)

  const viewBox = diamond
    ? (() => {
        const h = (C + FRAME) * Math.SQRT2 + 14
        return `${C - h} ${C - h} ${2 * h} ${2 * h}`
      })()
    : `${-FRAME - 8} ${-MARKER_OFFSET - 26} ${L + 2 * FRAME + 16} ${L + 2 * MARKER_OFFSET + 52}`

  const onKey = (e: KeyboardEvent, x: number, y: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onCellClick(x, y)
    }
  }

  const foyerX = FOYER_ADJACENT.x * PITCH + CELL / 2
  const atziriX = ATZIRI_ADJACENT.x * PITCH + CELL / 2
  const endpointLink = (node: number) => {
    const e = derived.graph.edges.find((ed) => ed.a === node || ed.b === node)
    return e ? (e.strict ? 'strict' : 'lenient') : null
  }

  return (
    <svg className={`temple-grid ${diamond ? 'diamond' : 'square'} ${armed ? 'armed' : ''} ${painting ? 'painting' : ''}`} viewBox={viewBox} role="grid" aria-label="Temple grid 9 by 9">
      <g transform={diamond ? `rotate(45 ${C} ${C})` : undefined}>
        <rect x={-FRAME} y={-FRAME} width={L + 2 * FRAME} height={L + 2 * FRAME} rx={20} className="grid-frame" />

        {/* Foyer (GRID-2/GRID-5) and Atziri's Chamber (GRID-6) sit outside opposite edges. */}
        <Endpoint className="foyer" label="Foyer" x={foyerX} edgeY={L} cy={L + MARKER_OFFSET} linked={endpointLink(CELL_COUNT)} upright={upright} />
        <Endpoint className="atziri" label="Atziri" x={atziriX} edgeY={0} cy={-MARKER_OFFSET} linked={endpointLink(CELL_COUNT + 1)} upright={upright} />

        {temple.grid.map((cell, i) => {
          const d = derived.cells[i]!
          const { x, y } = cell
          const cx = CELL / 2
          const selected = selectedCell?.x === x && selectedCell?.y === y
          const candidate = highlights?.candidates?.has(key(x, y)) ?? false
          const unverified = highlights?.unverified?.has(key(x, y)) ?? false
          const recommended = highlights?.recommended?.x === x && highlights?.recommended?.y === y
          const previewed = highlights?.preview?.x === x && highlights?.preview?.y === y
          const planned = cell.kind === 'empty' && (highlights?.route?.has(key(x, y)) ?? false)
          const classes = [
            'cell',
            `kind-${cell.kind}`,
            `status-${d.status}`,
            selected && 'selected',
            candidate && 'candidate',
            unverified && 'unverified',
            recommended && 'recommended',
            cell.restrictedSlot && 'slot',
          ]
            .filter(Boolean)
            .join(' ')
          const label = cellLabel(x, y)
          const t = d.tier
          const powered = d.power && d.power.lenient > 0 ? (d.power.strict > 0 ? 'strict' : 'lenient') : null
          return (
            <g
              key={key(x, y)}
              className={classes}
              transform={`translate(${x * PITCH} ${y * PITCH})`}
              onClick={() => onCellClick(x, y)}
              onContextMenu={
                onCellContextMenu
                  ? (e) => {
                      e.preventDefault()
                      onCellContextMenu(x, y)
                    }
                  : undefined
              }
              onKeyDown={(e) => onKey(e, x, y)}
              role="gridcell"
              tabIndex={0}
              aria-label={`${label}: ${describe(cell, d)}`}
            >
              <title>{`${label} — ${describe(cell, d)}`}</title>
              <rect width={CELL} height={CELL} rx={10} className="cell-bg" />
              {cell.restrictedSlot && <rect x={5} y={5} width={CELL - 10} height={CELL - 10} rx={7} className="slot-ring" />}
              {cell.kind === 'path' && <PathRoads exits={cell.pathExits} size={CELL} unknown={!cell.pathExits} />}
              {cell.kind === 'path' && !cell.pathExits && (
                <text x={cx} y={cx + 5} textAnchor="middle" className="cell-q" transform={upright(cx, cx)}>
                  ?
                </text>
              )}
              {(cell.kind === 'room' || cell.kind === 'special') && cell.roomId && (
                <g className="badge-wrap">
                  <RoomBadgeSvg
                    roomId={cell.roomId}
                    cx={cx}
                    cy={cx}
                    size={50}
                    tier={t ? t.strict : cell.tier}
                    tierSuffix={t && t.lenient > t.strict ? '+' : undefined}
                    tierWarn={t?.mismatch}
                    medallion={cell.medallion === 'quipolatl'}
                    upright={upright(cx, cx)}
                  />
                  {powered && (
                    <text x={cx + 20} y={cx - 15} textAnchor="middle" className={`power-mark ${powered}`} transform={upright(cx, cx)}>
                      ⚡
                    </text>
                  )}
                </g>
              )}
              <text x={7} y={14} className="cell-label" transform={upright(7, 10)}>
                {label}
              </text>
              {cell.restrictedSlot && cell.kind === 'empty' && (
                <text x={cx} y={cx + 5} textAnchor="middle" className="slot-mark" transform={upright(cx, cx)}>
                  R
                </text>
              )}
              {planned && <circle cx={cx} cy={cx} r={5} className="route-dot" />}
              {recommended && <rect width={CELL} height={CELL} rx={10} className={`recommend-ring ${highlights?.preview ? 'dim' : ''}`} />}
              {previewed && <rect width={CELL} height={CELL} rx={10} className="preview-ring" />}
            </g>
          )
        })}

        {/* Links drawn last so they sit on top of the cell borders. */}
        <g className="bridges" pointerEvents="none">
          {derived.graph.edges
            .filter((e) => e.a < CELL_COUNT && e.b < CELL_COUNT)
            .map((e) => (
              <Bridge key={`${e.a}-${e.b}`} a={e.a} b={e.b} strict={e.strict} />
            ))}
        </g>
      </g>
    </svg>
  )
}
