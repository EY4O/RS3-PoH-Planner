import { FLOOR_NAMES } from '../data/rooms'
import { TEMPLATES } from '../data/templates'
import { formatGp, roomName, type PlacedRoom, type Plan } from '../lib/plan'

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
        <button onClick={onTurn}>⟳ Turn</button>
        <button onClick={onDuplicate}>⧉ Duplicate</button>
        <button className="danger" onClick={onDelete}>
          🗑 Delete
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
}

/** Details panel when nothing is selected: the rooms of the floor, or the first steps for a new plan. */
export function FloorPanel({ plan, floor, floorRooms, pieceCount, bad, onPickRoom, onTemplate }: FloorProps) {
  const outdoors = plan.pieces.filter((q) => !q.roomId && q.floor === 0).length
  const inRoom = new Map<string, number>()
  for (const q of plan.pieces) if (q.roomId) inRoom.set(q.roomId, (inRoom.get(q.roomId) ?? 0) + 1)
  return (
    <div className="inspector-body">
      <div className="insp-head">
        <h2>{FLOOR_NAMES[floor]}</h2>
        <span className="muted small">
          {floorRooms.length} rooms · {pieceCount} pieces on this floor
        </span>
      </div>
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
          <h3>Rooms on this floor</h3>
          {floorRooms.length === 0 && <p className="hint">No rooms on this floor.</p>}
          <ul className="room-list">
            {floorRooms.map((r) => (
              <li key={r.id}>
                <button className={`link ${bad.has(r.id) ? 'bad-text' : ''}`} onClick={() => onPickRoom(r.id)}>
                  {roomName(r)}
                </button>
                <span className="muted small">{inRoom.get(r.id) ?? 0} pieces</span>
              </li>
            ))}
          </ul>
          {floor === 0 && outdoors > 0 && <p className="hint">Outdoors (garden): {outdoors} pieces.</p>}
        </>
      )}
      <p className="hint">Click a room or a piece to see its details here. Press ? for all shortcuts.</p>
    </div>
  )
}
