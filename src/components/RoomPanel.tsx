import { FLOOR_NAMES, FLOOR_STYLES, ROOM_BY_ID } from '../data/rooms'
import type { Furniture } from '../data/wiki'
import { formatGp, pieceCost, shortGp, type PlacedRoom, type WallKind } from '../lib/plan'
import { canvasUrl, floorCanvas } from '../lib/paint'
import { wallKind } from '../lib/walls'
import CommitInput from './CommitInput'
import Icon from './Icon'

interface Props {
  room: PlacedRoom
  counts: Record<string, number>
  byName: Map<string, Furniture>
  prices: Record<string, number>
  level: number
  /** Full cost of the room: room coins, floor style and all its furniture (sub-builds too). */
  cost: number
  onChange: (patch: Partial<PlacedRoom>) => void
  onStairs: (on: boolean) => void
  onSetWall: (index: number, kind: WallKind) => void
  onSetCount: (name: string, count: number) => void
  onSelectPiece: (name: string) => void
  onRotate: () => void
  onDelete: () => void
  onDuplicate: () => void
  onAddFurniture: () => void
}

const KIND_TEXT: Record<WallKind, string> = { door: 'Doorway', window: 'Window', wall: 'Wall' }

export default function RoomPanel({ room, counts, byName, prices, level, cost, onChange, onStairs, onSetWall, onSetCount, onSelectPiece, onRotate, onDelete, onDuplicate, onAddFurniture }: Props) {
  const t = ROOM_BY_ID[room.type]
  const style = FLOOR_STYLES.find((f) => f.id === room.floorStyle) ?? FLOOR_STYLES[0]
  const entries = Object.entries(counts).filter(([, n]) => n > 0)
  return (
    <div className="inspector-body">
      <div className="insp-head">
        <CommitInput className="title-input" value={room.label ?? ''} placeholder={t.name} aria-label="Room name" maxLength={40} onCommit={(label) => onChange({ label })} />
        <span className="muted small">
          {t.name} · {FLOOR_NAMES[room.floor]} · {t.w}×{t.h}
        </span>
      </div>
      <div className="facts">
        <div>
          <span>Room and furniture</span>
          <b>{formatGp(cost)} gp</b>
        </div>
        <div>
          <span>Level</span>
          <b className={t.level > level ? 'bad-text' : ''}>{t.level}</b>
        </div>
        <div>
          <span>Pieces</span>
          <b>{entries.reduce((a, [, n]) => a + n, 0)}</b>
        </div>
      </div>
      <div className="btn-row">
        <button onClick={onRotate} title="Turn (R)">
          <Icon name="turn" size={14} /> Turn
        </button>
        <button onClick={onDuplicate} title="Duplicate (Ctrl+D)">
          <Icon name="copy" size={14} /> Duplicate
        </button>
        <button className="danger" onClick={onDelete} title="Delete (Del)">
          <Icon name="trash" size={14} /> Delete
        </button>
      </div>
      <label className="check" title="As in the game, stairs double the room cost and make the same room on the floor above">
        <input type="checkbox" checked={room.stairs} disabled={room.floor === 2} onChange={(e) => onStairs(e.target.checked)} />
        Stairs up (room cost ×2)
      </label>
      <h3>Floor style</h3>
      <div className="swatches" role="radiogroup" aria-label="Floor style">
        {FLOOR_STYLES.map((f) => (
          <button
            key={f.id}
            role="radio"
            aria-checked={room.floorStyle === f.id}
            aria-label={f.name}
            className={`${room.floorStyle === f.id ? 'on' : ''} ${f.level > level ? 'locked' : ''}`}
            style={{ backgroundImage: `url(${canvasUrl(floorCanvas(f.id))})` }}
            onClick={() => onChange({ floorStyle: f.id })}
            title={`${f.name} · ${f.price ? `${formatGp(f.price)} coins` : 'free'} · level ${f.level}`}
          />
        ))}
      </div>
      <p className="hint">
        {style.name} · {style.price ? `${formatGp(style.price)} coins` : 'free'}
        {style.level > level && <span className="bad-text"> · needs level {style.level}</span>}
      </p>

      <details className="sub">
        <summary>Doorways and walls ({t.doors.length})</summary>
        <p className="hint">Each red mark on the plot is a free doorway. You can also click a mark on the plot, and add a room there.</p>
        <ul className="walls">
          {t.doors.map((_, i) => (
            <li key={i}>
              <span>Mark {i + 1}</span>
              <select value={wallKind(room, i)} onChange={(e) => onSetWall(i, e.target.value as WallKind)} aria-label={`Mark ${i + 1}`}>
                {(['door', 'window', 'wall'] as WallKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_TEXT[k]}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </details>

      <div className="sec-head">
        <h3>Furniture here</h3>
        <button className="small-btn" onClick={onAddFurniture}>
          + Add
        </button>
      </div>
      {entries.length === 0 && <p className="hint">No furniture yet. Click “+ Add” and pick from the list on the left.</p>}
      <ul className="count-list">
        {entries.map(([name, n]) => {
          const f = byName.get(name)
          const c = f ? pieceCost(f, prices) : null
          return (
            <li key={name}>
              <button className="link name" onClick={() => onSelectPiece(name)} title="Select on the plot">
                {name}
                {!f && ' ⚠'}
              </button>
              <span className="stepper">
                <button onClick={() => onSetCount(name, n - 1)} aria-label={`Remove one ${name}`}>
                  −
                </button>
                <span>{n}</span>
                <button onClick={() => onSetCount(name, n + 1)} aria-label={`Add one ${name}`}>
                  +
                </button>
              </span>
              <span className="gp">{c ? `${shortGp(c.gp * n)}${c.complete ? '' : '+'}` : ''}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
