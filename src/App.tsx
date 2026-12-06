import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { createInitialState, reducer } from './state/store'
import { loadCurrentTemple, saveCurrentTemple } from './persistence/storage'
import { DATA_PATCH } from './domain/catalog'
import { parseCard } from './domain/cards'
import { GRID_SIZE } from './domain/coords'
import { deriveTemple } from './engine/derive'
import { legalCells, placementContext } from './placement/legality'
import { recommendCard, recommendHand } from './optimizer/recommend'
import { PHASE_LABEL, bossContext, routePreview } from './optimizer/bossRush'
import { WarningsPanel } from './components/WarningsPanel'
import { Header } from './components/Header'
import { TempleGrid } from './components/TempleGrid'
import { Legend } from './components/Legend'
import { RoomCards } from './components/RoomCards'
import { CardPicker } from './components/CardPicker'
import { CellEditor } from './components/CellEditor'
import { RecommendationPanel } from './components/RecommendationPanel'
import { TemplePanel } from './components/TemplePanel'

const REPO_URL = 'https://github.com/ex3ma1/atziri-temple-assistant'

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, () => createInitialState(loadCurrentTemple()))
  const [showLegend, setShowLegend] = useState(false)
  const { temple, ui } = state
  const diamond = ui.view === 'diamond'
  const planning = ui.mode === 'plan'

  useEffect(() => {
    const t = window.setTimeout(() => saveCurrentTemple(temple), 250)
    return () => window.clearTimeout(t)
  }, [temple])

  useEffect(() => {
    if (!ui.message) return
    const t = window.setTimeout(() => dispatch({ type: 'ui/message', message: null }), 3000)
    return () => window.clearTimeout(t)
  }, [ui.message])

  const derived = useMemo(() => deriveTemple(temple), [temple])
  const selectedCode = ui.selectedCard !== null ? temple.cards[ui.selectedCard] : undefined
  const legal = useMemo(() => {
    const card = selectedCode ? parseCard(selectedCode) : null
    if (!card || !planning) return null
    const cells = legalCells(placementContext(temple), card)
    const key = (p: { x: number; y: number }) => `${p.x},${p.y}`
    return { ...cells, strictKeys: new Set(cells.strict.map(key)), lenientKeys: new Set(cells.lenientOnly.map(key)) }
  }, [temple, selectedCode, planning])

  const boss = useMemo(() => (temple.objective === 'boss_rush' ? bossContext(temple, derived) : null), [temple, derived])
  const route = boss ? routePreview(boss) : undefined
  const routeKeys = useMemo(() => new Set((route?.emptyCells ?? []).map((i) => `${i % GRID_SIZE},${Math.floor(i / GRID_SIZE)}`)), [route])
  const rec = useMemo(() => (planning && selectedCode ? recommendCard(temple, selectedCode) : null), [planning, temple, selectedCode])
  const hand = useMemo(() => (planning ? recommendHand(temple) : []), [planning, temple])

  const candidates = rec ? [rec.best, ...rec.alternatives, ...rec.unverified].filter((c) => c !== null) : []
  const previewed = ui.preview ? (candidates.find((c) => c.x === ui.preview!.x && c.y === ui.preview!.y) ?? null) : null
  const shown = previewed ?? rec?.best ?? null
  const isPreview = !!previewed && previewed !== rec?.best

  // Step-by-step flow: after a confirmed placement, select the card worth placing next.
  useEffect(() => {
    if (!ui.autoAdvance) return
    dispatch({ type: 'ui/autoAdvanceDone' })
    if (temple.cards.length === 0) return
    dispatch({ type: 'ui/selectCard', index: hand.find((h) => h.star)?.index ?? 0 })
  }, [ui.autoAdvance, hand, temple.cards.length])

  // Keyboard: Enter = place shown cell, Esc = deselect, 1–6 = pick a card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ui.picker || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Enter' && shown && ui.selectedCard !== null && planning) {
        e.preventDefault()
        dispatch({ type: 'card/place', index: ui.selectedCard, x: shown.x, y: shown.y, confirm: true })
      } else if (e.key === 'Escape') {
        dispatch(ui.preview ? { type: 'ui/preview', cell: null } : { type: 'ui/selectCard', index: null })
      } else if (/^[1-6]$/.test(e.key) && Number(e.key) <= temple.cards.length) {
        dispatch({ type: 'ui/selectCard', index: Number(e.key) - 1 })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, ui.selectedCard, ui.preview, ui.picker, planning, temple.cards.length])

  const armed = planning && ui.selectedCard !== null
  const onCellClick = useCallback(
    (x: number, y: number) => {
      if (armed && ui.selectedCard !== null) dispatch({ type: 'card/place', index: ui.selectedCard, x, y })
      else dispatch({ type: 'ui/selectCell', cell: { x, y } })
    },
    [armed, ui.selectedCard],
  )

  const mismatch = temple.gameVersion !== DATA_PATCH

  return (
    <div className="app">
      <Header temple={temple} mode={ui.mode} view={ui.view} dispatch={dispatch} />

      {mismatch && (
        <div className="banner warn" role="alert">
          Rules are verified for PoE2 {DATA_PATCH}; you set {temple.gameVersion || 'an unknown version'} — treat recommendations with care.
        </div>
      )}

      <main className="layout">
        <section className="board" aria-label="Temple grid">
          <div className="board-head">
            <span className="hint">{ui.mode === 'edit' ? 'Click a cell to edit it' : armed ? 'Gold = best · green = legal · click to place' : 'Pick a card on the right'}</span>
            {route && planning && (
              <span className="chip" title={boss?.advice.join('\n')}>
                Road <b>{route.placements}</b> left
              </span>
            )}
            <span className={`chip ${derived.atziri.strict ? 'ok' : ''}`} title="Atziri's Chamber linked to the Foyer">
              Atziri {derived.atziri.strict ? '✓' : '✗'}
            </span>
            <button className={`chip button ${showLegend ? 'on' : ''}`} onClick={() => setShowLegend((v) => !v)} aria-expanded={showLegend}>
              Legend
            </button>
          </div>
          <TempleGrid
            temple={temple}
            derived={derived}
            view={ui.view}
            selectedCell={ui.selectedCell}
            armed={armed}
            highlights={{
              candidates: legal?.strictKeys,
              unverified: legal?.lenientKeys,
              recommended: rec?.best ? { x: rec.best.x, y: rec.best.y } : null,
              preview: isPreview && previewed ? { x: previewed.x, y: previewed.y } : null,
              route: planning ? routeKeys : undefined,
            }}
            onCellClick={onCellClick}
          />
          {showLegend && <Legend diamond={diamond} />}
        </section>

        <aside className="side">
          <RoomCards cards={temple.cards} selected={ui.selectedCard} diamond={diamond} hints={planning ? hand : undefined} dispatch={dispatch} />
          {ui.mode === 'edit' ? (
            <CellEditor temple={temple} derived={derived} cellPos={ui.selectedCell} diamond={diamond} dispatch={dispatch} />
          ) : (
            <RecommendationPanel
              temple={temple}
              derived={derived}
              recommendation={rec}
              route={route}
              phase={boss ? PHASE_LABEL[boss.phase] : undefined}
              advice={boss?.advice ?? []}
              shown={shown}
              isPreview={isPreview}
              selectedCard={ui.selectedCard}
              selectedCell={ui.selectedCell}
              dispatch={dispatch}
            />
          )}
          <WarningsPanel warnings={derived.warnings} dispatch={dispatch} />
          <TemplePanel temple={temple} dispatch={dispatch} />
        </aside>
      </main>

      <footer className="app-footer muted small">
        Fan-made · rules from PoE2 {DATA_PATCH} game data · not affiliated with Grinding Gear Games ·{' '}
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          GitHub
        </a>
      </footer>

      {ui.picker && <CardPicker picker={ui.picker} diamond={diamond} dispatch={dispatch} />}
      {ui.message && (
        <div className={`toast ${ui.message.kind}`} role="status">
          {ui.message.text}
        </div>
      )}
    </div>
  )
}
