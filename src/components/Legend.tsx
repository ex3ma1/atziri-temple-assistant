import { PathIcon, RoomIcon } from './Glyphs'

export function Legend({ diamond }: { diamond: boolean }) {
  return (
    <div className="legend" aria-label="Legend">
      <span className="legend-item">
        <PathIcon exits={['N', 'S']} size={22} diamond={diamond} /> Path
      </span>
      <span className="legend-item">
        <RoomIcon roomId="smithy" size={22} tier={2} /> Room · tier (+ = may be higher)
      </span>
      <span className="legend-item">
        <RoomIcon roomId="architect_chamber" size={22} /> Architect
      </span>
      <span className="legend-item">
        <RoomIcon roomId="currency_vault" size={22} /> Restricted
      </span>
      <span className="legend-item">
        <span className="swatch link" /> Link
      </span>
      <span className="legend-item">
        <span className="swatch link-unverified" /> Unverified link
      </span>
      <span className="legend-item">
        <span className="swatch candidate" /> Legal cell
      </span>
      <span className="legend-item">
        <span className="swatch unverified" /> Unverified cell
      </span>
      <span className="legend-item">
        <span className="swatch disconnected" /> Not linked to Foyer
      </span>
      <span className="legend-item">
        <span className="swatch slot" /> Restricted slot
      </span>
      <span className="legend-item">
        <span className="swatch recommended" /> Recommended
      </span>
      <span className="legend-item">
        <span className="swatch preview" /> Preview
      </span>
      <span className="legend-item">
        <span className="swatch road" /> Planned road
      </span>
      <span className="legend-item muted small">⚡ powered · N = toward Atziri {diamond ? '(↗)' : '(↑)'}</span>
    </div>
  )
}
