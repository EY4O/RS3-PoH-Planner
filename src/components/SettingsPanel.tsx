import { THEMES, type Settings } from '../lib/settings'

interface Props {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  onClose: () => void
  onResync: () => void
  onClearCache: () => void
  dataText: string
}

export default function SettingsPanel({ settings, onChange, onClose, onResync, onClearCache, dataText }: Props) {
  return (
    <div className="modal-bg" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal settings" role="dialog" aria-label="Settings">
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
        <label className="check setting">
          <input type="checkbox" checked={settings.pictures} onChange={(e) => onChange({ pictures: e.target.checked })} />
          <span>
            Furniture pictures
            <span className="hint block">Show the wiki picture on each piece. Off shows short initials, which is faster on big houses.</span>
          </span>
        </label>
        <label className="check setting">
          <input type="checkbox" checked={settings.labels} onChange={(e) => onChange({ labels: e.target.checked })} />
          <span>
            Room names
            <span className="hint block">Show the name and piece count above each room.</span>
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
      </div>
    </div>
  )
}
