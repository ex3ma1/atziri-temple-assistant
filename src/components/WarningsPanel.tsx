import type { Dispatch } from 'react'
import type { Action } from '../state/store'
import type { EngineWarning } from '../engine/derive'

interface Props {
  warnings: readonly EngineWarning[]
  dispatch: Dispatch<Action>
}

/** Rule conflicts and notes from the engine; opens itself only when something disagrees with the rules. */
export function WarningsPanel({ warnings, dispatch }: Props) {
  const warn = warnings.filter((w) => w.severity === 'warn').length
  return (
    <details className="panel collapsible" open={warn > 0}>
      <summary className="panel-head">
        <h2>Temple check</h2>
        {warnings.length === 0 ? (
          <span className="pill ok">all good</span>
        ) : (
          <span className={`pill ${warn > 0 ? 'warn' : 'off'}`}>
            {warnings.length} note{warnings.length === 1 ? '' : 's'}
          </span>
        )}
      </summary>
      {warnings.length === 0 ? (
        <p className="muted small">No rule conflicts.</p>
      ) : (
        <ul className="warnings">
          {warnings.map((w, i) => (
            <li key={i} className={w.severity} title={w.rule}>
              {w.at ? (
                <button className="link" onClick={() => dispatch({ type: 'ui/selectCell', cell: w.at! })}>
                  {w.message}
                </button>
              ) : (
                w.message
              )}
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}
