import { memo } from 'react'
import { FLOOR_LEVELS, FLOOR_NAMES } from '../data/rooms'
import Icon from './Icon'
import type { WallMode } from './houseMesh'
import type { Daylight } from './scenery'

export interface View3DOptions {
  /** Show the floors above the current one. */
  allFloors: boolean
  roofs: boolean
  walls: WallMode
  daylight: Daylight
}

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
  view3d: View3DOptions
  onView3d: (patch: Partial<View3DOptions>) => void
  /** 3D view: show the game models from this PC. Null: there are none, so there is no switch. */
  gameModels: boolean | null
  onGameModels: (v: boolean) => void
  walk: boolean
  onWalk: (v: boolean) => void
  onPhoto: () => void
  zoomPct: number
  onZoom: (factor: number) => void
  onFit: () => void
}

const WALLS: [WallMode, string, string][] = [
  ['up', 'Up', 'Whole walls'],
  ['cut', 'Cutaway', 'Hide the walls that are between you and the rooms'],
  ['down', 'Down', 'Low walls on all sides'],
]

/** The row of tools above the plot: panels, undo, edit, floors, view options and the 2D/3D switch. */
export default memo(function Toolbar(p: Props) {
  const v = p.view3d
  return (
    <div className="toolbar" role="toolbar" aria-label="Tools">
      <button className={`icon panel-toggle ${p.panels.left ? 'on' : ''}`} onClick={() => p.onTogglePanel('left')} title="Show or hide the build panel" aria-label="Build panel" aria-pressed={p.panels.left}>
        <Icon name="panel" />
      </button>
      <div className="group">
        <button className="icon" onClick={p.onUndo} disabled={!p.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
          <Icon name="undo" />
        </button>
        <button className="icon" onClick={p.onRedo} disabled={!p.canRedo} title="Redo (Ctrl+Y)" aria-label="Redo">
          <Icon name="redo" />
        </button>
      </div>
      <div className="group">
        <button className="icon" onClick={p.onTurn} disabled={!p.canTurn} title="Turn (R)" aria-label="Turn">
          <Icon name="turn" />
        </button>
        <button className="icon" onClick={p.onDuplicate} disabled={!p.hasSelection} title="Duplicate (Ctrl+D)" aria-label="Duplicate">
          <Icon name="copy" />
        </button>
        <button onClick={p.onDelete} disabled={!p.hasSelection} className="icon danger" title="Delete (Del)" aria-label="Delete">
          <Icon name="trash" />
        </button>
      </div>
      <div className="group floors" role="radiogroup" aria-label="Floor">
        {FLOOR_NAMES.map((n, i) => (
          <button key={n} role="radio" aria-checked={p.floor === i} className={p.floor === i ? 'on' : ''} onClick={() => p.onFloor(i)} title={p.level < FLOOR_LEVELS[i] ? `${n}: needs level ${FLOOR_LEVELS[i]}` : `${n} (Page Up / Page Down)`}>
            {['Ground', 'First', 'Second'][i]}
            <span className="muted"> {p.floorCounts[i]}</span>
            {p.level < FLOOR_LEVELS[i] && <Icon name="lock" size={11} />}
          </button>
        ))}
      </div>
      {p.mode === '2d' ? (
        <label className="check small" title="Show the rooms of the floor below">
          <input type="checkbox" checked={p.showBelow} onChange={(e) => p.onShowBelow(e.target.checked)} disabled={p.floor === 0} /> Floor below
        </label>
      ) : (
        !p.walk && (
          <>
            <div className="group" role="radiogroup" aria-label="Walls">
              {WALLS.map(([id, label, about]) => (
                <button key={id} role="radio" aria-checked={v.walls === id} className={v.walls === id ? 'on' : ''} onClick={() => p.onView3d({ walls: id, ...(id !== 'up' && { roofs: false }) })} title={about}>
                  {id === 'up' ? 'Walls up' : label}
                </button>
              ))}
            </div>
            <label className="check small" title="Show the roofs (they hide the inside)">
              <input type="checkbox" checked={v.roofs} onChange={(e) => p.onView3d({ roofs: e.target.checked, ...(e.target.checked && { walls: 'up' as const }) })} /> Roofs
            </label>
            <label className="check small" title="Show the floors above this one">
              <input type="checkbox" checked={v.allFloors} onChange={(e) => p.onView3d({ allFloors: e.target.checked })} /> All floors
            </label>
          </>
        )
      )}
      {p.gameModels !== null && (
        <label className="check small" title="Show the game models from the local-models folder on this PC (not part of the web site)">
          <input type="checkbox" checked={p.gameModels} onChange={(e) => p.onGameModels(e.target.checked)} /> Game models
        </label>
      )}
      <div className="spacer" />
      {p.mode === '2d' ? (
        <div className="group zoom">
          <button className="icon" onClick={() => p.onZoom(1 / 1.25)} title="Zoom out" aria-label="Zoom out">
            −
          </button>
          <span className="zoom-pct">{p.zoomPct}%</span>
          <button className="icon" onClick={() => p.onZoom(1.25)} title="Zoom in" aria-label="Zoom in">
            +
          </button>
          <button onClick={p.onFit} title="Show the whole house (F)">
            Fit
          </button>
        </div>
      ) : (
        <>
          <select value={v.daylight} onChange={(e) => p.onView3d({ daylight: e.target.value as Daylight })} aria-label="Time of day" title="Time of day">
            <option value="day">Day</option>
            <option value="evening">Evening</option>
            <option value="night">Night</option>
          </select>
          <button className={p.walk ? 'on' : ''} onClick={() => p.onWalk(!p.walk)} aria-pressed={p.walk} title="Walk through the house">
            <Icon name="walk" size={16} /> <span className="lbl">{p.walk ? 'Stop' : 'Walk'}</span>
          </button>
        </>
      )}
      <button className="icon" onClick={p.onPhoto} title="Save a picture (PNG)" aria-label="Save a picture">
        <Icon name="camera" />
      </button>
      <div className="group">
        <button className={p.mode === '2d' ? 'on' : ''} onClick={() => p.onMode('2d')} title="2D plan (3)" aria-pressed={p.mode === '2d'}>
          2D
        </button>
        <button className={p.mode === '3d' ? 'on' : ''} onClick={() => p.onMode('3d')} title="3D view: look at the house and build in it (3)" aria-pressed={p.mode === '3d'}>
          3D
        </button>
      </div>
      <button className={`icon panel-toggle ${p.panels.right ? 'on' : ''}`} onClick={() => p.onTogglePanel('right')} title="Show or hide the house controls" aria-label="House controls" aria-pressed={p.panels.right}>
        <Icon name="info" />
      </button>
    </div>
  )
})
