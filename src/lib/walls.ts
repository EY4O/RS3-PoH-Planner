import { ROOM_BY_ID } from '../data/rooms'
import { adjoins, roomName, roomRect, type Issue, type PlacedRoom, type Plan, type Rotation, type WallKind } from './plan'
import { shapePoints } from './shapes'
import { pieceRect, roomHasTile, type SizeOf } from './pieces'

/** A point in unrotated room space -> plot position, for a room turned by rot. */
export function rotatePoint(u: number, v: number, tw: number, th: number, rot: Rotation): [number, number] {
  switch (rot) {
    case 90:
      return [th - v, u]
    case 180:
      return [tw - u, th - v]
    case 270:
      return [v, tw - u]
    default:
      return [u, v]
  }
}

/** Plot-space outline of a room (clockwise, with y down). */
export function roomOutline(r: Pick<PlacedRoom, 'type' | 'rot' | 'x' | 'y'>): [number, number][] {
  const t = ROOM_BY_ID[r.type]
  return shapePoints(t.shape, t.w, t.h).map(([u, v]) => {
    const [x, y] = rotatePoint(u, v, t.w, t.h, r.rot)
    return [r.x + x, r.y + y]
  })
}

export interface WorldDoor {
  roomId: string
  index: number
  /** Centre of the mark on the plot. */
  x: number
  y: number
  /** 'h' = on a horizontal edge (spans x-1..x+1), 'v' = on a vertical edge. */
  o: 'h' | 'v'
  kind: WallKind
}

export function wallKind(room: PlacedRoom, i: number): WallKind {
  return room.walls?.[i] ?? 'door'
}

export function roomDoors(room: PlacedRoom): WorldDoor[] {
  const t = ROOM_BY_ID[room.type]
  if (!t) return []
  const flip = room.rot === 90 || room.rot === 270
  return t.doors.map(([u, v, o], index) => {
    const [x, y] = rotatePoint(u, v, t.w, t.h, room.rot)
    return { roomId: room.id, index, x: room.x + x, y: room.y + y, o: flip ? (o === 'h' ? 'v' : 'h') : o, kind: wallKind(room, index) }
  })
}

/** Do two door marks have the same place on the plot? */
export const sameDoor = (a: WorldDoor, b: WorldDoor) => a.o === b.o && a.x === b.x && a.y === b.y

/** Tiles on both sides of a door mark (2 tiles each side). */
function doorSides(d: WorldDoor): [number, number][][] {
  if (d.o === 'h') return [[[d.x - 1, d.y - 1], [d.x, d.y - 1]], [[d.x - 1, d.y], [d.x, d.y]]]
  return [[[d.x - 1, d.y - 1], [d.x - 1, d.y]], [[d.x, d.y - 1], [d.x, d.y]]]
}

/** The 2 tiles just inside the room at a door mark. */
export function insideTiles(room: PlacedRoom, d: WorldDoor): [number, number][] {
  const [a, b] = doorSides(d)
  return a.every(([x, y]) => roomHasTile(room, x, y)) ? a : b
}

/** Checks for doorways, windows and walls. */
export function wallIssues(plan: Plan, sizeOf: SizeOf): Issue[] {
  const issues: Issue[] = []
  const doors = new Map<string, WorldDoor[]>()
  for (const r of plan.rooms) doors.set(r.id, roomDoors(r))

  for (let i = 0; i < plan.rooms.length; i++) {
    const a = plan.rooms[i]
    for (let j = i + 1; j < plan.rooms.length; j++) {
      const b = plan.rooms[j]
      if (a.floor !== b.floor || !adjoins(roomRect(a), roomRect(b))) continue
      const pairs: [WorldDoor, WorldDoor][] = []
      for (const da of doors.get(a.id)!) for (const db of doors.get(b.id)!) if (sameDoor(da, db)) pairs.push([da, db])
      if (pairs.length === 0) {
        issues.push({ severity: 'warning', ids: [a.id, b.id], floor: a.floor, message: `${roomName(a)} and ${roomName(b)} touch, but their doorways do not line up. You cannot walk between them.` })
        continue
      }
      const open = pairs.some(([x, y]) => x.kind === 'door' && y.kind === 'door')
      if (!open) {
        issues.push({ severity: 'warning', ids: [a.id, b.id], floor: a.floor, message: `${roomName(a)} and ${roomName(b)} have no open doorway between them.` })
      }
      for (const [x, y] of pairs) {
        if ((x.kind === 'door') !== (y.kind === 'door')) {
          issues.push({ severity: 'error', ids: [a.id, b.id], floor: a.floor, message: `The doorway between ${roomName(a)} and ${roomName(b)} must be open on both sides, or closed on both sides.` })
        }
      }
    }
  }

  // Open doorways to the outside on an upper floor.
  for (const r of plan.rooms) {
    if (r.floor === 0) continue
    const others = plan.rooms.filter((o) => o.floor === r.floor && o.id !== r.id)
    const outside = doors.get(r.id)!.filter((d) => d.kind === 'door' && !others.some((o) => doors.get(o.id)!.some((od) => sameDoor(od, d))))
    if (outside.length > 0) {
      issues.push({ severity: 'warning', ids: [r.id], floor: r.floor, message: `${roomName(r)}: ${outside.length} open doorway(s) lead outside on an upper floor. Click a red door mark to make it a wall or window.` })
    }
  }

  // Furniture that blocks an open doorway.
  const byRoom = new Map(plan.rooms.map((r) => [r.id, r]))
  for (const p of plan.pieces) {
    if (!p.roomId) continue
    const fp = sizeOf(p.name)
    if (fp.overlay || fp.wall) continue
    const room = byRoom.get(p.roomId)
    if (!room) continue
    const r = pieceRect(p, sizeOf)
    const blocked = doors.get(room.id)!.some(
      (d) => d.kind === 'door' && insideTiles(room, d).some(([x, y]) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h),
    )
    if (blocked) issues.push({ severity: 'warning', ids: [p.id], floor: p.floor, message: `${p.name} (${roomName(room)}) blocks a doorway.` })
  }
  return issues
}
