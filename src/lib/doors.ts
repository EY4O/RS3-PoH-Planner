// Doorway operations: join rooms at their doorways, and find a place for a new room at a doorway.
import { ROOM_TYPES } from '../data/rooms'
import { newId, overlaps, placementIssues, roomRect, setRoomWall, type PlacedRoom, type Plan, type Rotation } from './plan'
import { roomDoors, sameDoor } from './walls'

/**
 * The game's doorway rules for rooms that were placed or moved: doorways that meet are open on
 * both sides, and a doorway on an upper floor that leads outside becomes a window.
 */
export function joinDoorways(plan: Plan, ids: Set<string>): Plan {
  const floors = new Set(plan.rooms.filter((r) => ids.has(r.id)).map((r) => r.floor))
  if (!floors.size) return plan
  const doors = new Map(plan.rooms.filter((r) => floors.has(r.floor)).map((r) => [r.id, roomDoors(r)]))
  let changed = false
  const rooms = plan.rooms.map((room) => {
    const mine = doors.get(room.id)
    if (!mine) return room
    let next = room
    for (const d of mine) {
      const meets = plan.rooms.find((o) => o.id !== room.id && o.floor === room.floor && doors.get(o.id)!.some((od) => sameDoor(od, d)))
      if (meets && d.kind !== 'door' && (ids.has(room.id) || ids.has(meets.id))) next = setRoomWall(next, d.index, 'door')
      else if (!meets && room.floor > 0 && d.kind === 'door') next = setRoomWall(next, d.index, 'window')
    }
    if (next !== room) changed = true
    return next
  })
  return changed ? { ...plan, rooms } : plan
}

/** Is there a room on the other side of this doorway, with a doorway at the same place? */
export function isJoined(plan: Plan, room: PlacedRoom, index: number): boolean {
  const d = roomDoors(room)[index]
  return !!d && plan.rooms.some((o) => o.id !== room.id && o.floor === room.floor && roomDoors(o).some((od) => sameDoor(od, d)))
}

/**
 * Where a new room of this type can go so that one of its doorways meets doorway `index` of `room`.
 * It takes the position that joins the most doorways. Null when the game permits no position.
 */
export function fitAtDoorway(plan: Plan, room: PlacedRoom, index: number, type: string): { x: number; y: number; rot: Rotation } | null {
  const d = roomDoors(room)[index]
  if (!d) return null
  const home = roomRect(room)
  const others = plan.rooms.filter((o) => o.floor === room.floor).flatMap(roomDoors)
  let best: { x: number; y: number; rot: Rotation } | null = null
  let bestJoins = 0
  for (const rot of [0, 90, 180, 270] as Rotation[]) {
    const probe: PlacedRoom = { id: newId(), type, floor: room.floor, x: 0, y: 0, rot, stairs: false, floorStyle: room.floorStyle }
    for (const pd of roomDoors(probe)) {
      if (pd.o !== d.o) continue
      const at = { ...probe, x: d.x - pd.x, y: d.y - pd.y }
      if (overlaps(roomRect(at), home)) continue
      const joins = roomDoors(at).filter((a) => others.some((o) => sameDoor(a, o))).length
      if (joins <= bestJoins) continue
      // "No stairs" on the floor below is not the fault of this room.
      const wrong = placementIssues({ ...plan, rooms: [...plan.rooms, at] }).some((i) => i.severity === 'error' && i.ids.includes(at.id) && i.kind !== 'no-stairs')
      if (wrong) continue
      best = { x: at.x, y: at.y, rot }
      bestJoins = joins
    }
  }
  return best
}

/** The room types that fit at a doorway, with their positions. */
export function roomsForDoorway(plan: Plan, room: PlacedRoom, index: number): Record<string, { x: number; y: number; rot: Rotation }> {
  const out: Record<string, { x: number; y: number; rot: Rotation }> = {}
  for (const t of ROOM_TYPES) {
    const at = fitAtDoorway(plan, room, index, t.id)
    if (at) out[t.id] = at
  }
  return out
}
