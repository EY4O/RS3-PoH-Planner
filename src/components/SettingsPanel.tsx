import { useRef } from 'react'
import { BUILD_AREA, PLOT_SIZE } from '../data/rooms'
import { THEMES, type PieceLook, type Settings } from '../lib/settings'
import { useModal } from './useModal'

interface Props {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  onClose: () => void
  onResync: () => void
  onClearCache: () => void
  dataText: string
}

export default function SettingsPanel({ settings, onChange, onClose, onResync, onClearCache, dataText }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useModal(ref)
  return (
    <div className="modal-bg" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-label="Settings" tabIndex={-1} ref={ref}>
        <div className="row space">
          <h2>Settings</h2>
          <button onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <h3>Theme</h3>
        <div className="themes" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t.id} role="radio" aria-checked={settings.theme === t.id} className={`theme-card ${settings.theme === t.id ? 'on' : ''}`} onClick={() => onChange({ theme: t.id })} title={t.about}>
              <span className="swatch" aria-hidden>
                {t.swatch.map((c, i) => (
                  <span key={i} style={{ background: c }} />
                ))}
              </span>
              <span className="theme-name">{t.name}</span>
              <span className="muted small">{t.about}</span>
            </button>
          ))}
        </div>

        <h3>Plot</h3>
        <label className="field">
          Furniture on the 2D plan
          <select value={settings.pieceLook} onChange={(e) => onChange({ pieceLook: e.target.value as PieceLook })}>
            <option value="top">Seen from above, at its real size</option>
            <option value="icons">Small wiki pictures</option>
            <option value="initials">Initials (the fastest)</option>
          </select>
        </label>
        <label className="check setting">
          <input type="checkbox" checked={settings.wheelTurns} onChange={(e) => onChange({ wheelTurns: e.target.checked })} />
          <span>
            Wheel turns the item in your hand
            <span className="hint block">As in the game. Hold Alt to zoom with the wheel while you place an item.</span>
          </span>
        </label>
        <label className="check setting">
          <input type="checkbox" checked={settings.labels} onChange={(e) => onChange({ labels: e.target.checked })} />
          <span>
            Room names
            <span className="hint block">Show the name on the wall of each room.</span>
          </span>
        </label>
        <label className="check setting">
          <input type="checkbox" checked={settings.costOpen} onChange={(e) => onChange({ costOpen: e.target.checked })} />
          <span>
            Open the cost panel at start
            <span className="hint block">The cost panel is open each time you open the planner.</span>
          </span>
        </label>

        <h3>Wiki data</h3>
        <p className="hint">{dataText}</p>
        <div className="btn-row">
          <button onClick={onResync}>Sync now</button>
          <button onClick={onClearCache} title="Remove the wiki data saved in this browser and load it again">
            Clear saved data and reload
          </button>
        </div>
        <p className="hint">Your plans are not changed by these buttons.</p>

        <h3>About</h3>
        <p className="hint">
          Data and prices from the{' '}
          <a href="https://runescape.wiki/" target="_blank" rel="noreferrer">
            RuneScape Wiki
          </a>{' '}
          (
          <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noreferrer">
            CC BY-NC-SA 3.0
          </a>
          ). Not made by or connected to Jagex. RuneScape is a trademark of Jagex Ltd. Plot {PLOT_SIZE}×{PLOT_SIZE} tiles, working area {BUILD_AREA.w}×{BUILD_AREA.h} (the game does not let you build on the dark border tiles).
        </p>
      </div>
    </div>
  )
}
