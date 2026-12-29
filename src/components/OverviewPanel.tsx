import { HOUSE_STYLES } from '../data/houseStyles'
import { FLOOR_LEVELS, FLOOR_NAMES, FURNITURE_LIMITS, ROOM_BY_ID, ROOM_LIMITS, limitForLevel } from '../data/rooms'
import { TEMPLATES } from '../data/templates'
import { formatGp, roomName, type PlacedRoom, type Plan } from '../lib/plan'
import { css } from '../lib/paint'
import { RoomIcon } from './Catalog'
import Icon, { Coins } from './Icon'

/** Details panel when two or more items are selected. */
export function SelectionPanel({ rooms, pieces, cost, onTurn, onDuplicate, onDelete }: { rooms: number; pieces: number; cost: number; onTurn: () => void; onDuplicate: () => void; onDelete: () => void }) {
  return (
    <div className="inspector-body">
      <div className="insp-head">
        <h2>{rooms + pieces} selected</h2>
        <span className="muted small">
          {rooms} room(s) · {pieces} piece(s)
        </span>
      </div>
      <div className="facts">
        <div>
          <span>Cost</span>
          <b>{formatGp(cost)} gp</b>
        </div>
      </div>
      <div className="btn-row">
        <button onClick={onTurn}>
          <Icon name="turn" size={14} /> Turn
        </button>
        <button onClick={onDuplicate}>
          <Icon name="copy" size={14} /> Duplicate
        </button>
        <button className="danger" onClick={onDelete}>
          <Icon name="trash" size={14} /> Delete
        </button>
      </div>
      <p className="hint">Drag one of them to move all. Arrow keys move them 1 tile. Shift-click adds or removes an item.</p>
    </div>
  )
}

interface FloorProps {
  plan: Plan
  floor: number
  floorRooms: PlacedRoom[]
  pieceCount: number
  bad: Set<string>
  onPickRoom: (id: string) => void
  onTemplate: (id: string) => void
  onHouseStyle: (id: string) => void
  onFloor: (floor: number) => void
}

function Meter({ label, n, max }: { label: string; n: number; max: number }) {
  return (
    <div className={`meter ${n > max ? 'over' : n >= max * 0.9 ? 'near' : ''}`}>
      <span>{label}</span>
      <b>
        {n}/{max}
      </b>
      <span className="meter-bar">
        <span style={{ width: `${Math.min(100, (n / Math.max(1, max)) * 100)}%` }} />
      </span>
    </div>
  )
}

/** Details panel when nothing is selected, as the House Controls of the game: limits, house style, floors and rooms. */
export function FloorPanel({ plan, floor, floorRooms, pieceCount, bad, onPickRoom, onTemplate, onHouseStyle, onFloor }: FloorProps) {
  const outdoors = plan.pieces.filter((q) => !q.roomId && q.floor === 0).length
  const inRoom = new Map<string, number>()
  for (const q of plan.pieces) if (q.roomId) inRoom.set(q.roomId, (inRoom.get(q.roomId) ?? 0) + 1)
  return (
    <div className="inspector-body">
      <div className="insp-head">
        <h2>House controls</h2>
      </div>
      <Meter label="Rooms" n={plan.rooms.length} max={limitForLevel(ROOM_LIMITS, plan.level)} />
      <Meter label="Furniture" n={plan.pieces.length} max={limitForLevel(FURNITURE_LIMITS, plan.level)} />
      {plan.rooms.length <= 1 && plan.pieces.length <= 1 ? (
        <div className="empty">
          <p>{plan.rooms.length ? 'This is a Square room and your house portal, as in the game. Build from here:' : 'Start your house:'}</p>
          <ol className="steps">
            <li>Pick a room on the left and click the plot. Line up the red doorway marks.</li>
            <li>Select the room and add furniture.</li>
            <li>Open the cost panel at the bottom for the shopping list.</li>
          </ol>
          <p className="hint">Or start from a template:</p>
          <div className="btn-col">
            {TEMPLATES.map((t) => (
              <button key={t.id} onClick={() => onTemplate(t.id)} title={t.about}>
                {t.name} <span className="muted small">· level {t.level}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <h3>
            Rooms <span className="muted">· {FLOOR_NAMES[floor]} · {pieceCount} pieces</span>
          </h3>
          <div className="seg small floor-tabs">
            {FLOOR_LEVELS.map((_, i) => (
              <button key={i} className={floor === i ? 'on' : ''} onClick={() => onFloor(i)}>
                {['Ground', 'First', 'Second'][i]} {plan.rooms.filter((r) => r.floor === i).length}
              </button>
            ))}
          </div>
          {floorRooms.length === 0 && <p className="hint">No rooms on this floor. {floor > 0 && 'Add stairs to a room on the floor below.'}</p>}
          <ul className="room-rows">
            {floorRooms.map((r) => (
              <li key={r.id}>
                <button className={bad.has(r.id) ? 'bad-text' : ''} onClick={() => onPickRoom(r.id)}>
                  <RoomIcon type={r.type} />
                  <span className="grow">
                    {roomName(r)}
                    <span className="muted small block">
                      {ROOM_BY_ID[r.type].w}×{ROOM_BY_ID[r.type].h} · {inRoom.get(r.id) ?? 0} pieces
                    </span>
                  </span>
                  {r.stairs && <Icon name="stairs" size={15} />}
                </button>
              </li>
            ))}
          </ul>
          {floor === 0 && outdoors > 0 && <p className="hint">Outdoors (garden): {outdoors} pieces.</p>}
        </>
      )}
      <h3>House style</h3>
      <div className="house-styles" role="radiogroup" aria-label="House style">
        {HOUSE_STYLES.map((h) => (
          <button key={h.id} role="radio" aria-checked={plan.style === h.id} className={plan.style === h.id ? 'on' : ''} onClick={() => onHouseStyle(h.id)} title={h.note}>
            <svg viewBox="0 0 40 26" aria-hidden>
              <path d="M2 13 L9 3 H31 L38 13 Z" style={{ fill: css(h.roofColour) }} />
              <rect x="5" y="13" width="30" height="7" style={{ fill: css(h.wall) }} />
              <rect x="5" y="20" width="30" height="5" style={{ fill: css(h.ground === 'stone' ? h.stone : h.wall) }} />
              <path d="M5 13v12M35 13v12M5 13h30" style={{ stroke: css(h.timber), strokeWidth: 1.6, fill: 'none' }} />
              <rect x="17" y="17" width="6" height="8" style={{ fill: css(h.trim) }} />
              <path d="M9 15h5v4H9zM26 15h5v4h-5z" style={{ fill: h.litWindows ? '#ffcf6a' : '#a9d4ea' }} />
            </svg>
            <span>{h.name}</span>
            <span className="small gp">{h.price ? <><Coins size={10} /> {formatGp(h.price)}</> : h.id === 'basic-wood' ? 'Free' : '600 RC'}</span>
          </button>
        ))}
      </div>
      <p className="hint">Click a room or a piece to see its details here. Press ? for all shortcuts.</p>
    </div>
  )
}
