import FurnitureBrowser from './FurnitureBrowser'
import { FLOOR_NAMES, FLOOR_STYLES, ROOM_BY_ID } from '../data/rooms'
import type { Furniture } from '../data/wiki'
import { formatGp, pieceCost, shortGp, type PlacedRoom, type Rotation } from '../lib/plan'

interface Props {
  room: PlacedRoom
  counts: Record<string, number>
  onSelectPiece: (name: string) => void
  furniture: Furniture[]
  byName: Map<string, Furniture>
  prices: Record<string, number>
  level: number
  onChange: (patch: Partial<PlacedRoom>) => void
  onSetFurniture: (name: string, count: number) => void
  onDelete: () => void
  onDuplicate: () => void
}

export default function RoomPanel({ room, counts, onSelectPiece, furniture, byName, prices, level, onChange, onSetFurniture, onDelete, onDuplicate }: Props) {
  const t = ROOM_BY_ID[room.type]
  const entries = Object.entries(counts).filter(([, n]) => n > 0)
  const roomCost = t.price * (room.stairs ? 2 : 1)

  return (
    <div className="panel room-panel">
      <div className="panel-head">
        <input
          className="room-name-input"
          value={room.label ?? ''}
          placeholder={t.name}
          aria-label="Room name"
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <span className="muted">
          {t.name} · {FLOOR_NAMES[room.floor]}
        </span>
      </div>

      <div className="room-facts">
        <span>
          Cost <b>{formatGp(roomCost)}</b> gp
        </span>
        <span>
          Level <b>{t.level}</b>
        </span>
        <span>
          Space {t.usable} tiles
        </span>
        <span>
          Doorways {t.doors.length}
        </span>
      </div>

      <div className="row wrap">
        <button onClick={() => onChange({ rot: (((room.rot + 90) % 360) as Rotation) })} title="Rotate (R)">
          ⟳ Rotate
        </button>
        <label className="check" title="Stairs double the room cost">
          <input type="checkbox" checked={room.stairs} disabled={room.floor === 2} onChange={(e) => onChange({ stairs: e.target.checked })} />
          Stairs up (×2 cost)
        </label>
        <button onClick={onDuplicate}>Duplicate</button>
        <button className="danger" onClick={onDelete} title="Delete (Del)">
          Delete
        </button>
      </div>

      <label className="field">
        Floor style
        <select value={room.floorStyle} onChange={(e) => onChange({ floorStyle: e.target.value })}>
          {FLOOR_STYLES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} — {f.price ? `${formatGp(f.price)} gp` : 'free'} · lvl {f.level}
              {f.note ? ` · ${f.note}` : ''}
            </option>
          ))}
        </select>
      </label>

      <h3>Furniture in this room</h3>
      <p className="muted small">New pieces go in the first free space. Drag them on the plot to move them. Click a name to select it.</p>
      {entries.length === 0 && <p className="muted small">No furniture yet. Add some from the list below.</p>}
      <ul className="furn-list">
        {entries.map(([name, n]) => {
          const f = byName.get(name)
          const c = f ? pieceCost(f, prices) : null
          return (
            <li key={name}>
              <span className="furn-name">
                <button className="link" onClick={() => onSelectPiece(name)} title="Select this piece on the plot">
                  {name}
                </button>
                {!f && <span title="Not in the wiki data"> ⚠</span>}
                {f?.plans && <span className="tag plans">plans</span>}
              </span>
              <span className="counter">
                <button onClick={() => onSetFurniture(name, n - 1)} aria-label={`Remove one ${name}`}>
                  −
                </button>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={n}
                  aria-label={`${name} count`}
                  onChange={(e) => onSetFurniture(name, Number(e.target.value))}
                />
                <button onClick={() => onSetFurniture(name, n + 1)} aria-label={`Add one ${name}`}>
                  +
                </button>
              </span>
              <span className="muted small right">{c ? `${shortGp(c.gp * n)}${c.complete ? '' : '+'}` : ''}</span>
            </li>
          )
        })}
      </ul>

      <h3>Add furniture</h3>
      <FurnitureBrowser furniture={furniture} prices={prices} level={level} onAdd={(name) => onSetFurniture(name, (counts[name] ?? 0) + 1)} />
    </div>
  )
}
