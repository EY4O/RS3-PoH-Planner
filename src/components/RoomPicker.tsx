import { useEffect, useMemo, useRef } from 'react'
import { ROOM_TYPES } from '../data/rooms'
import { roomsForDoorway } from '../lib/doors'
import { formatGp, roomName, type Plan, type Rotation, type WallKind } from '../lib/plan'
import { roomDoors, wallKind } from '../lib/walls'
import { RoomIcon } from './Catalog'
import Icon, { Coins } from './Icon'

interface Props {
  plan: Plan
  roomId: string
  index: number
  x: number
  y: number
  onAdd: (type: string, at: { x: number; y: number; rot: Rotation }) => void
  onKind: (kind: WallKind) => void
  onClose: () => void
}

const W = 348
const H = 430
const KINDS: [WallKind, string][] = [
  ['door', 'Doorway'],
  ['window', 'Window'],
  ['wall', 'Wall'],
]

/** The menu of a free doorway, as in the game: add a room here, or change the doorway. */
export default function RoomPicker({ plan, roomId, index, x, y, onAdd, onKind, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const room = plan.rooms.find((r) => r.id === roomId)
  const fits = useMemo(() => (room ? roomsForDoorway(plan, room, index) : {}), [plan, room, index])
  useEffect(() => {
    const close = (e: Event) => !(ref.current && e.target instanceof Node && ref.current.contains(e.target)) && onClose()
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', key, true)
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [onClose])
  if (!room || !roomDoors(room)[index]) return null
  const kind = wallKind(room, index)
  const none = Object.keys(fits).length === 0
  return (
    <div ref={ref} className="room-picker frame" role="dialog" aria-label="Doorway" style={{ left: Math.max(8, Math.min(x + 8, window.innerWidth - W - 8)), top: Math.max(8, Math.min(y - 40, window.innerHeight - H - 8)), width: W }}>
      <header>
        <Icon name="door" size={17} />
        <b>Edit doorway</b>
        <span className="muted small grow">{roomName(room)}</span>
        <button className="icon flat" onClick={onClose} aria-label="Close">
          <Icon name="close" size={14} />
        </button>
      </header>
      <div className="seg small" role="radiogroup" aria-label="What this doorway is">
        {KINDS.map(([k, label]) => (
          <button key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} disabled={k === 'door' && room.floor > 0} title={k === 'door' && room.floor > 0 ? 'On an upper floor, a doorway that leads outside cannot be open' : undefined} onClick={() => onKind(k)}>
            {label}
          </button>
        ))}
      </div>
      <h4>Add a room here</h4>
      {none && <p className="hint">{room.floor === 2 ? 'No room fits. On the second floor, a room must be directly on top of the same room type.' : 'No room fits here: there is no free space, or a room would be too near.'}</p>}
      <ul className="tiles rooms four">
        {ROOM_TYPES.map((t) => {
          const at = fits[t.id]
          return (
            <li key={t.id}>
              <button className={`tile room-tile ${at ? '' : 'nofit'} ${t.level > plan.level ? 'locked' : ''}`} disabled={!at} onClick={() => at && onAdd(t.id, at)} title={at ? `${t.name}, level ${t.level}, ${formatGp(t.price)} coins` : `${t.name} does not fit here`} aria-label={`Add ${t.name}`}>
                <RoomIcon type={t.id} />
                <span className="tile-price">
                  <Coins size={10} /> {t.price >= 1000 ? `${t.price / 1000}K` : t.price}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
