import { useState } from 'react'
import type { Dir } from '../domain/types'
import { getRoom } from '../domain/catalog'
import { roman, roomVisual } from './visuals'

const EDGE: Record<Dir, [number, number]> = { N: [0.5, 0], E: [1, 0.5], S: [0.5, 1], W: [0, 0.5] }

/** Road segments from the tile centre to each printed exit. Coordinates are in a size×size box. */
export function PathRoads({ exits, size, unknown }: { exits: readonly Dir[] | undefined; size: number; unknown?: boolean }) {
  const c = size / 2
  const w = size * 0.28
  return (
    <g className="path-roads">
      {(exits ?? []).map((d) => {
        const [ex, ey] = EDGE[d]
        return (
          <g key={d}>
            <line x1={c} y1={c} x2={ex * size} y2={ey * size} className="road-bed" strokeWidth={w} />
            <line x1={c} y1={c} x2={ex * size} y2={ey * size} className="road-line" strokeWidth={Math.max(2, size * 0.05)} />
          </g>
        )
      })}
      <rect x={c - w / 2} y={c - w / 2} width={w} height={w} rx={w * 0.2} className={unknown ? 'road-hub unknown' : 'road-hub'} />
    </g>
  )
}

/** Standalone Path icon for HTML contexts (cards, picker). `diamond` rotates it like the in-game console. */
export function PathIcon({ exits, size = 40, diamond = false }: { exits: readonly Dir[] | undefined; size?: number; diamond?: boolean }) {
  const box = 40
  return (
    <svg className="glyph" width={size} height={size} viewBox={`-6 -6 ${box + 12} ${box + 12}`} aria-hidden>
      <g transform={diamond ? `rotate(45 ${box / 2} ${box / 2})` : undefined}>
        <rect x={0} y={0} width={box} height={box} rx={6} className="glyph-tile" />
        <PathRoads exits={exits} size={box} unknown={!exits} />
        {!exits && (
          <text x={box / 2} y={box / 2 + 4} textAnchor="middle" className="glyph-q" transform={diamond ? `rotate(-45 ${box / 2} ${box / 2})` : undefined}>
            ?
          </text>
        )}
      </g>
    </svg>
  )
}

/** Room badge drawn inside an SVG (grid cells). */
export function RoomBadgeSvg({
  roomId,
  cx,
  cy,
  size,
  tier,
  tierSuffix,
  tierWarn,
  upright,
  medallion,
}: {
  roomId: string
  cx: number
  cy: number
  size: number
  tier?: number
  /** "+" when the lenient world allows a higher tier. */
  tierSuffix?: string
  /** The tier the user entered disagrees with the rules. */
  tierWarn?: boolean
  /** Counter-rotation applied in the diamond view so text stays readable. */
  upright?: string
  medallion?: boolean
}) {
  const v = roomVisual(roomId)
  const room = getRoom(roomId)
  const restricted = room?.roomClass === 'restricted'
  const h = size / 2
  const [failedId, setFailedId] = useState<string | null>(null)
  const failed = failedId === roomId
  return (
    <g transform={upright} className="room-badge">
      {/* Category halo behind the in-game icon keeps room families recognisable at a glance. */}
      <circle cx={cx} cy={cy} r={h * 0.96} fill={v.color} fillOpacity={0.22} stroke={restricted ? '#d4a857' : v.color} strokeOpacity={0.7} strokeWidth={restricted ? 2 : 1.4} />
      {failed ? (
        <text x={cx} y={cy + size * 0.1} textAnchor="middle" className="badge-abbr" fontSize={size * 0.32}>
          {v.abbr}
        </text>
      ) : (
        <image href={roomImageUrl(roomId)} x={cx - h} y={cy - h} width={size} height={size} onError={() => setFailedId(roomId)} />
      )}
      {tier !== undefined && (
        <text x={cx + h - 3} y={cy + h - 4} textAnchor="end" className={`badge-tier ${tierWarn ? 'warn' : ''}`} fontSize={size * 0.26}>
          {roman(tier)}
          {tierSuffix}
        </text>
      )}
      {medallion && <circle cx={cx - h + 5} cy={cy - h + 5} r={4} className="badge-medallion" />}
    </g>
  )
}

/** In-game room icon (© Grinding Gear Games, extracted by PoE2DB), shipped in public/rooms/. */
export function roomImageUrl(roomId: string): string {
  return `${import.meta.env.BASE_URL}rooms/${roomId}.webp`
}

/** A medallion without a room: gold diamond with the deity's initial. */
export function MedallionGlyph({ letter, size = 36 }: { letter: string; size?: number }) {
  return (
    <svg className="glyph" width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d="M20 3 L37 20 L20 37 L3 20 Z" className="medallion-glyph" />
      <text x="20" y="25.5" textAnchor="middle" className="medallion-glyph-text">
        {letter}
      </text>
    </svg>
  )
}

/** Room badge for HTML contexts. */
export function RoomIcon({ roomId, size = 36, tier }: { roomId: string; size?: number; tier?: number }) {
  return (
    <svg className="glyph" width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <RoomBadgeSvg roomId={roomId} cx={20} cy={20} size={38} tier={tier} />
    </svg>
  )
}
