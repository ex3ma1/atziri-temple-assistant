import { useEffect, useMemo, useRef, useState, type Dispatch } from 'react'
import type { TempleState } from '../domain/types'
import type { Action, ViewMode } from '../state/store'
import { deriveTemple } from '../engine/derive'
import { type GeometryAdjust, NO_ADJUST, type Recognition, cellCorners, recognizeConsole, scoreCell } from '../recognition/console'
import { type CardColumn, type CardGuess, cardCodes, frameParts } from '../recognition/cards'
import { type Scan, scanScreenshot } from '../recognition/scan'
import { PathIcon, RoomIcon } from './Glyphs'
import { getRoom } from '../domain/catalog'
import { type Screenshot, imageFromTransfer, loadTemplates, screenshotFromBlob } from '../recognition/browser'
import { CHECK_BELOW, draftTemple } from '../recognition/draft'
import { forgetLearned, learnedCount, rememberImport } from '../recognition/learned'
import { TempleGrid } from './TempleGrid'

interface Props {
  blob: Blob | null
  /** Opened from the Room Cards panel: only the hand is replaced by default. */
  mode: 'temple' | 'cards'
  temple: TempleState
  view: ViewMode
  onClose: () => void
  dispatch: Dispatch<Action>
}

const key = (x: number, y: number) => `${x},${y}`

export function ScreenshotImport({ blob: initialBlob, mode, temple, view, onClose, dispatch }: Props) {
  const [useGrid, setUseGrid] = useState(mode === 'temple')
  const [blob, setBlob] = useState<Blob | null>(initialBlob)
  const [shot, setShot] = useState<Screenshot | null>(null)
  const [adjust, setAdjust] = useState<GeometryAdjust>(NO_ADJUST)
  const [result, setResult] = useState<Recognition | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [learned, setLearned] = useState(() => learnedCount())
  const [hand, setHand] = useState<{ column: CardColumn; cards: CardGuess[] } | null>(null)
  const [useHand, setUseHand] = useState(true)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const onPaste = (e: ClipboardEvent) => {
      const f = imageFromTransfer(e.clipboardData)
      if (f) {
        e.preventDefault()
        setBlob(f)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('paste', onPaste)
    }
  }, [onClose])

  useEffect(() => {
    if (!blob) return
    let alive = true
    setBusy(true)
    setError(null)
    screenshotFromBlob(blob)
      .then((s) => {
        if (!alive) return URL.revokeObjectURL(s.url)
        setShot((prev) => {
          if (prev) URL.revokeObjectURL(prev.url)
          return s
        })
        setAdjust(NO_ADJUST)
      })
      .catch(() => alive && (setError('This file could not be read as an image.'), setBusy(false)))
    return () => {
      alive = false
    }
  }, [blob])

  useEffect(
    () => () => {
      if (shot) URL.revokeObjectURL(shot.url)
    },
    [shot],
  )

  // Recognition takes a few hundred ms: debounce slider moves and let "Reading…" paint first.
  // Board and Room Cards are located once per screenshot; sliders only re-read the grid.
  const scanRef = useRef<{ shot: Screenshot; scan: Scan } | null>(null)
  useEffect(() => {
    if (!shot) return
    let alive = true
    setBusy(true)
    const timer = window.setTimeout(() => {
      void loadTemplates().then((templates) => {
        if (!alive) return
        const t0 = performance.now()
        if (scanRef.current?.shot !== shot) scanRef.current = { shot, scan: scanScreenshot(shot.data, templates, mode) }
        const { fit, hand: read, grid } = scanRef.current.scan
        const t1 = performance.now()
        const r = grid ? recognizeConsole(shot.data, templates, adjust, fit) : null
        setHand(read)
        if (import.meta.env.DEV) {
          const w = window as unknown as Record<string, unknown>
          w.__timing = { scan: Math.round(t1 - t0), grid: Math.round(performance.now() - t1) }
          w.__frame = (x: number, y: number, s: number, n?: number) => frameParts(shot.data, x, y, s, n)
          w.__shot = shot.data
          w.__cards = read
          w.__recognition = r
          w.__scoreCell = (x: number, y: number) => scoreCell(shot.data, templates, x, y, adjust, fit)
        }
        setResult(r)
        setBusy(false)
      })
    }, 150)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [shot, adjust])

  const handCodes = hand ? cardCodes(hand.cards) : []
  const takeCards = useHand && handCodes.length > 0
  const draft = useMemo(() => (result ? draftTemple(result, temple, takeCards ? handCodes : null) : null), [result, temple, takeCards, handCodes.join('|')])
  const preview = draft?.result.ok ? draft.result.state : null
  const derived = useMemo(() => (preview ? deriveTemple(preview) : null), [preview])
  const checkKeys = useMemo(() => new Set(result ? result.cells.filter((c) => c.confidence < CHECK_BELOW).map((c) => key(c.x, c.y)) : []), [result])
  const counts = result
    ? { rooms: result.cells.filter((c) => c.kind === 'room').length, paths: result.cells.filter((c) => c.kind === 'path').length }
    : null
  const ratio = shot ? shot.data.width / shot.data.height : 16 / 9

  // The grid is read only when the board was found or the capture is full-screen 16:9 (default layout).
  const gridAvailable = !!result
  const applyGrid = useGrid && gridAvailable && !!draft?.result.ok
  const title = mode === 'cards' ? 'Read Room Cards from screenshot' : 'Read temple from screenshot'

  const apply = () => {
    if (applyGrid && draft?.result.ok && result) {
      rememberImport(result)
      const cardsNote = takeCards ? ` + ${handCodes.length} cards` : ''
      const note = draft.check.length
        ? `Read from screenshot${cardsNote} · check ${draft.check.slice(0, 6).join(', ')}${draft.check.length > 6 ? '…' : ''}`
        : `Read from screenshot${cardsNote}`
      dispatch({ type: 'temple/load', temple: draft.result.state, note })
    } else if (takeCards) {
      dispatch({ type: 'card/setAll', codes: handCodes, note: `Hand from screenshot: ${handCodes.length} cards` })
    } else return
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal shot-import"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const f = imageFromTransfer(e.dataTransfer)
          if (f) {
            e.preventDefault()
            setBlob(f)
          }
        }}
      >
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        {!shot ? (
          <button className="drop-zone" onClick={() => fileRef.current?.click()}>
            <strong>{mode === 'cards' ? 'Paste a screenshot with the Room Cards (Ctrl+V)' : 'Paste a Temple Console screenshot (Ctrl+V)'}</strong>
            <span className="muted small">or drop it here · or click to choose a file</span>
            <span className="muted small">
              {mode === 'cards' ? 'Full screen, or just the card column on the left of the console.' : 'Full screen or just the board, console open, mouse away from the grid.'}
            </span>
          </button>
        ) : (
          <div className={`shot-body ${useGrid && gridAvailable ? '' : 'single'}`}>
            <div className="shot-frame" style={{ aspectRatio: String(ratio), width: `min(100%, calc(60vh * ${ratio.toFixed(4)}))` }}>
              <img src={shot.url} alt="Screenshot" />
              {!busy && (
                <svg viewBox={`0 0 ${shot.data.width} ${shot.data.height}`} preserveAspectRatio="none" aria-hidden>
                  {useGrid &&
                    result &&
                    result.cells.map((c) => {
                      const check = checkKeys.has(key(c.x, c.y))
                      if (c.kind === 'empty' && !check) return null
                      const pts = cellCorners(result.geometry, c.x, c.y)
                        .map(([x, y]) => `${x},${y}`)
                        .join(' ')
                      return <polygon key={key(c.x, c.y)} points={pts} className={`ov ${check ? 'check' : c.kind}`} />
                    })}
                  {hand?.cards.map((c, i) => {
                    if (c.kind === 'none') return null
                    const { x, y0, step, s } = hand.column
                    const cy = y0 + i * step
                    const pts = `${x + 58 * s},${cy} ${x},${cy + 51 * s} ${x - 58 * s},${cy} ${x},${cy - 51 * s}`
                    const low = c.kind === 'unknown' || c.confidence < CHECK_BELOW
                    return <polygon key={`card-${i}`} points={pts} className={`ov ${low ? 'check' : c.kind}`} />
                  })}
                </svg>
              )}
            </div>
            <div className="shot-preview" hidden={!(useGrid && gridAvailable)}>
              {preview && derived ? (
                <TempleGrid temple={preview} derived={derived} view={view} selectedCell={null} armed={false} highlights={{ unverified: checkKeys }} onCellClick={() => {}} />
              ) : (
                <p className="muted small">{busy ? 'Reading…' : (draft && !draft.result.ok && draft.result.errors[0]) || ''}</p>
              )}
            </div>
          </div>
        )}

        {shot && (
          <div className="shot-summary">
            {busy ? (
              <span className="muted">Reading…</span>
            ) : !counts ? (
              <span className="muted small">{hand ? 'No temple board on this screenshot — only the cards are read.' : 'No temple board on this screenshot.'}</span>
            ) : (
              <span>
                <label className="check small inline-check">
                  <input type="checkbox" checked={useGrid} onChange={(e) => setUseGrid(e.target.checked)} />
                  Temple grid:
                </label>{' '}
                <b>{counts.rooms}</b> rooms · <b>{counts.paths}</b> paths
                {useGrid && draft && draft.check.length > 0 && (
                  <>
                    {' · '}
                    <span className="warn-text" title={draft.check.join(', ')}>
                      check {draft.check.length} (orange): {draft.check.slice(0, 8).join(', ')}
                      {draft.check.length > 8 ? '…' : ''}
                    </span>
                  </>
                )}
              </span>
            )}
            {result && !result.fit && useGrid && !busy && <span className="warn-text small">Board not found automatically — align the grid below.</span>}
          </div>
        )}
        {shot && !busy && (
          hand ? (
            <div className="shot-cards">
              <label className="check small">
                <input type="checkbox" checked={useHand} onChange={(e) => setUseHand(e.target.checked)} />
                Room Cards ({handCodes.length}):
              </label>
              <div className="shot-card-row">
                {hand.cards.map((c, i) => {
                  if (c.kind === 'none') return null
                  const low = c.kind === 'unknown' || c.confidence < CHECK_BELOW
                  const name = c.kind === 'room' ? (getRoom(c.roomId)?.cardName ?? c.roomId) : c.kind === 'path' ? `Path ${c.exits.join('')}` : 'Not read — add it by hand'
                  return (
                    <span key={i} className={`shot-card ${low ? 'check' : ''}`} title={name}>
                      {c.kind === 'room' ? <RoomIcon roomId={c.roomId} size={30} /> : c.kind === 'path' ? <PathIcon exits={c.exits} size={30} diamond={view === 'diamond'} /> : '?'}
                    </span>
                  )
                })}
              </div>
            </div>
          ) : (
            <p className={`small ${mode === 'cards' ? 'warn-text' : 'muted'}`}>
              {mode === 'cards' ? 'No Room Cards found — include the card column from the left of the console.' : 'Room Cards panel is not on the screenshot — your hand stays as it is.'}
            </p>
          )
        )}
        {shot && useGrid && gridAvailable && (
          <p className="muted small">
            Wrong room? Fix it after import (Edit → brush) — the app learns how that room looks on your screen.
            {learned > 0 && (
              <>
                {' '}
                Learned: {learned}.{' '}
                <button
                  className="linklike"
                  onClick={() => {
                    forgetLearned()
                    setLearned(0)
                    setAdjust({ ...adjust })
                  }}
                >
                  Forget
                </button>
              </>
            )}
          </p>
        )}

        {shot && useGrid && gridAvailable && (
          <details className="more">
            <summary>Grid not on the tiles? Align it</summary>
            <div className="align-grid">
              {(
                [
                  ['dx', 'Left / right', -80, 80, 1],
                  ['dy', 'Up / down', -80, 80, 1],
                  ['scale', 'Size', 0.8, 1.2, 0.01],
                ] as const
              ).map(([k, label, min, max, step]) => (
                <label key={k} className="small">
                  {label}
                  <input type="range" min={min} max={max} step={step} value={adjust[k]} onChange={(e) => setAdjust({ ...adjust, [k]: Number(e.target.value) })} />
                </label>
              ))}
              <button className="btn small ghost" onClick={() => setAdjust(NO_ADJUST)}>
                Reset
              </button>
            </div>
          </details>
        )}

        {error && <p className="small bad-text">{error}</p>}

        <div className="transfer">
          <button className="btn" onClick={() => fileRef.current?.click()}>
            {shot ? 'Other screenshot' : 'Choose file'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) setBlob(f)
              e.target.value = ''
            }}
          />
          {shot && (
            <button className="btn primary new-temple" disabled={busy || !(applyGrid || takeCards)} onClick={apply} title="Apply what is ticked (Ctrl+Z undoes)">
              {applyGrid ? (takeCards ? 'Use temple + cards' : 'Use this temple') : 'Use these cards'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
