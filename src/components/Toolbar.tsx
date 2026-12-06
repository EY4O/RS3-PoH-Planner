import { memo } from 'react'
import { FLOOR_LEVELS, FLOOR_NAMES } from '../data/rooms'

interface Props {
  panels: { left: boolean; right: boolean }
  onTogglePanel: (side: 'left' | 'right') => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  /** Something is selected. */
  hasSelection: boolean
  /** Something is selected, or a new item is in the hand. */
  canTurn: boolean
  onTurn: () => void
  onDuplicate: () => void
  onDelete: () => void
  floor: number
  /** Number of rooms on each floor. */
  floorCounts: number[]
  level: number
  onFloor: (f: number) => void
  mode: '2d' | '3d'
  onMode: (m: '2d' | '3d') => void
  showBelow: boolean
  onShowBelow: (v: boolean) => void
  allFloors: boolean
  onAllFloors: (v: boolean) => void
  /** 3D view: show roofs. */
  roofs: boolean
  onRoofs: (v: boolean) => void
  /** 3D view: show the game models from this PC. Null: there are none, so there is no switch. */
  gameModels: boolean | null
  onGameModels: (v: boolean) => void
  zoomPct: number
  onZoom: (factor: number) => void
  onFit: () => void
}

/** The row of tools above the plot: panels, undo, edit, floors, zoom and the 2D/3D switch. */
export default memo(function Toolbar(p: Props) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Tools">
      <button className={`icon panel-toggle ${p.panels.left ? 'on' : ''}`} onClick={() => p.onTogglePanel('left')} title="Show or hide the catalog" aria-label="Catalog" aria-pressed={p.panels.left}>
        ☰
      </button>
      <div className="group">
        <button onClick={p.onUndo} disabled={!p.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
          ↶
        </button>
        <button onClick={p.onRedo} disabled={!p.canRedo} title="Redo (Ctrl+Y)" aria-label="Redo">
          ↷
        </button>
      </div>
      <div className="group">
        <button onClick={p.onTurn} disabled={!p.canTurn} title="Turn (R)" aria-label="Turn">
          ⟳ <span className="lbl">Turn</span>
        </button>
        <button onClick={p.onDuplicate} disabled={!p.hasSelection} title="Duplicate (Ctrl+D)" aria-label="Duplicate">
          ⧉ <span className="lbl">Duplicate</span>
        </button>
        <button onClick={p.onDelete} disabled={!p.hasSelection} className="danger" title="Delete (Del)" aria-label="Delete">
          🗑 <span className="lbl">Delete</span>
        </button>
      </div>
      <div className="group floors" role="radiogroup" aria-label="Floor">
        {FLOOR_NAMES.map((n, i) => (
          <button key={n} role="radio" aria-checked={p.floor === i} className={p.floor === i ? 'on' : ''} onClick={() => p.onFloor(i)} title={p.level < FLOOR_LEVELS[i] ? `${n}: needs level ${FLOOR_LEVELS[i]}` : `${n} (Page Up / Page Down)`}>
            {['Ground', 'First', 'Second'][i]}
            <span className="muted"> {p.floorCounts[i]}</span>
            {p.level < FLOOR_LEVELS[i] && <span className="lock">🔒</span>}
          </button>
        ))}
      </div>
      {p.mode === '2d' ? (
        <label className="check small" title="Show the rooms of the floor below">
          <input type="checkbox" checked={p.showBelow} onChange={(e) => p.onShowBelow(e.target.checked)} disabled={p.floor === 0} /> Floor below
        </label>
      ) : (
        <>
          <label className="check small" title="Show the floors above this one">
            <input type="checkbox" checked={p.allFloors} onChange={(e) => p.onAllFloors(e.target.checked)} /> All floors
          </label>
          <label className="check small" title="Show roofs on the rooms (they hide the inside)">
            <input type="checkbox" checked={p.roofs} onChange={(e) => p.onRoofs(e.target.checked)} /> Roofs
          </label>
          {p.gameModels !== null && (
            <label className="check small" title="Show the game models from the local-models folder on this PC (not part of the web site)">
              <input type="checkbox" checked={p.gameModels} onChange={(e) => p.onGameModels(e.target.checked)} /> Game models
            </label>
          )}
        </>
      )}
      <div className="spacer" />
      {p.mode === '2d' && (
        <div className="group zoom">
          <button onClick={() => p.onZoom(1 / 1.25)} title="Zoom out" aria-label="Zoom out">
            −
          </button>
          <span className="zoom-pct">{p.zoomPct}%</span>
          <button onClick={() => p.onZoom(1.25)} title="Zoom in" aria-label="Zoom in">
            +
          </button>
          <button onClick={p.onFit} title="Show the whole house (F)">
            Fit
          </button>
        </div>
      )}
      <div className="group seg-2">
        <button className={p.mode === '2d' ? 'on' : ''} onClick={() => p.onMode('2d')} title="2D plan (3)" aria-pressed={p.mode === '2d'}>
          2D
        </button>
        <button className={p.mode === '3d' ? 'on' : ''} onClick={() => p.onMode('3d')} title="3D view: look at the house and build in it (3)" aria-pressed={p.mode === '3d'}>
          3D
        </button>
      </div>
      <button className={`icon panel-toggle ${p.panels.right ? 'on' : ''}`} onClick={() => p.onTogglePanel('right')} title="Show or hide the details" aria-label="Details" aria-pressed={p.panels.right}>
        ⓘ
      </button>
    </div>
  )
})
