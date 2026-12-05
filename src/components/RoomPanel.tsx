import { FLOOR_NAMES, FLOOR_STYLES, ROOM_BY_ID } from '../data/rooms'
import type { Furniture } from '../data/wiki'
import { formatGp, pieceCost, shortGp, type PlacedRoom, type WallKind } from '../lib/plan'
import { wallKind } from '../lib/walls'

interface Props {
  room: PlacedRoom
  counts: Record<string, number>
  byName: Map<string, Furniture>
  prices: Record<string, number>
  level: number
  /** Full cost of the room: room coins, floor style and all its furniture (sub-builds too). */
  cost: number
  onChange: (patch: Partial<PlacedRoom>) => void
  onSetCount: (name: string, count: number) => void
  onSelectPiece: (name: string) => void
  onRotate: () => void
  onDelete: () => void
  onDuplicate: () => void
  onAddFurniture: () => void
}

const KIND_TEXT: Record<WallKind, string> = { door: 'Doorway', window: 'Window', wall: 'Wall' }

export default function RoomPanel({ room, counts, byName, prices, level, cost, onChange, onSetCount, onSelectPiece, onRotate, onDelete, onDuplicate, onAddFurniture }: Props) {
  const t = ROOM_BY_ID[room.type]
  const entries = Object.entries(counts).filter(([, n]) => n > 0)
  const setWall = (i: number, k: WallKind) => {
    const walls = { ...(room.walls ?? {}) }
    if (k === 'door') delete walls[i]
    else walls[i] = k
    onChange({ walls: Object.keys(walls).length ? walls : undefined })
  }
  return (
    <div className="inspector-body">
      <div className="insp-head">
        <input className="title-input" value={room.label ?? ''} placeholder={t.name} aria-label="Room name" onChange={(e) => onChange({ label: e.target.value })} />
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
          ⟳ Turn
        </button>
        <button onClick={onDuplicate} title="Duplicate (Ctrl+D)">
          ⧉ Duplicate
        </button>
        <button className="danger" onClick={onDelete} title="Delete (Del)">
          🗑 Delete
        </button>
      </div>
      <label className="check" title="Stairs double the room cost">
        <input type="checkbox" checked={room.stairs} disabled={room.floor === 2} onChange={(e) => onChange({ stairs: e.target.checked })} />
        Stairs up (room cost ×2)
      </label>
      <label className="field">
        Floor style
        <select value={room.floorStyle} onChange={(e) => onChange({ floorStyle: e.target.value })}>
          {FLOOR_STYLES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} · {f.price ? `${formatGp(f.price)} gp` : 'free'} · lvl {f.level}
            </option>
          ))}
        </select>
      </label>

      <details className="sub">
        <summary>Doorways and walls ({t.doors.length})</summary>
        <p className="hint">Each red mark on the plot is a doorway. You can also right-click a mark.</p>
        <ul className="walls">
          {t.doors.map((_, i) => (
            <li key={i}>
              <span>Mark {i + 1}</span>
              <select value={wallKind(room, i)} onChange={(e) => setWall(i, e.target.value as WallKind)} aria-label={`Mark ${i + 1}`}>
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
