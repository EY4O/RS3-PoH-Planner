// Pure plan operations. Each takes a plan and returns a new plan (no mutation).
import { BUILD_AREA, DEFAULT_FLOOR_STYLE, inBuildArea } from '../data/rooms'
import { joinDoorways } from './doors'
import { findFreeSpot, pieceRect, roomForRect, roomHasTile, rotatePiecesWithRoom, type SizeOf } from './pieces'
import { addStairs, gap, newId, overlaps, roomRect, stackedAbove, type Piece, type PlacedRoom, type Plan, type Rect, type Rotation } from './plan'

/** The next turn, 90° clockwise. */
export const turn = (r: Rotation): Rotation => ((r + 90) % 360) as Rotation

/** The room that holds a piece: the room with all its tiles, else the room with its centre tile, else null. */
export function roomForPiece(plan: Plan, p: Pick<Piece, 'x' | 'y' | 'rot' | 'name' | 'floor'>, sizeOf: SizeOf): PlacedRoom | null {
  const r = pieceRect(p, sizeOf)
  const full = roomForRect(plan, p.floor, r)
  if (full) return full
  const cx = r.x + Math.floor(r.w / 2)
  const cy = r.y + Math.floor(r.h / 2)
  return plan.rooms.find((room) => room.floor === p.floor && roomHasTile(room, cx, cy)) ?? null
}

/** Give each listed piece the room that holds it now. */
export function settle(plan: Plan, ids: Set<string>, sizeOf: SizeOf): Plan {
  let changed = false
  const pieces = plan.pieces.map((q) => {
    if (!ids.has(q.id)) return q
    const roomId = roomForPiece(plan, q, sizeOf)?.id ?? null
    if (roomId === q.roomId) return q
    changed = true
    return { ...q, roomId }
  })
  return changed ? { ...plan, pieces } : plan
}

/** Rooms in the selection, plus the rooms stacked on top of them. */
function roomsToMove(plan: Plan, ids: Set<string>): Set<string> {
  const out = new Set<string>()
  for (const r of plan.rooms) {
    if (!ids.has(r.id)) continue
    out.add(r.id)
    for (const up of stackedAbove(plan, r)) out.add(up.id)
  }
  return out
}

/** Move the selected rooms (with the rooms on top and the furniture in them) and pieces. */
export function moveSelection(plan: Plan, ids: Set<string>, dx: number, dy: number, sizeOf: SizeOf): Plan {
  if (dx === 0 && dy === 0) return plan
  const rooms = roomsToMove(plan, ids)
  const freePieces = new Set(plan.pieces.filter((q) => ids.has(q.id) && !(q.roomId && rooms.has(q.roomId))).map((q) => q.id))
  // Nothing in the plan has these ids (for example after an undo): no change, so no undo step.
  if (rooms.size === 0 && freePieces.size === 0) return plan
  let next: Plan = {
    ...plan,
    rooms: plan.rooms.map((r) => (rooms.has(r.id) ? { ...r, x: r.x + dx, y: r.y + dy } : r)),
    pieces: plan.pieces.map((q) => ((q.roomId && rooms.has(q.roomId)) || freePieces.has(q.id) ? { ...q, x: q.x + dx, y: q.y + dy } : q)),
  }
  next = joinDoorways(next, rooms)
  // Moved pieces and outdoor pieces get a new room (a room can now be on top of a garden piece).
  const toSettle = new Set(freePieces)
  if (rooms.size) for (const q of next.pieces) if (!q.roomId) toSettle.add(q.id)
  return settle(next, toSettle, sizeOf)
}

/** Turn each selected item 90° clockwise in place. A room turns with its furniture and the rooms on top. */
export function rotateSelection(plan: Plan, ids: Set<string>, sizeOf: SizeOf): Plan {
  const rooms = roomsToMove(plan, ids)
  let pieces = plan.pieces
  for (const r of plan.rooms) if (rooms.has(r.id)) pieces = rotatePiecesWithRoom(pieces, r, sizeOf)
  const free = new Set<string>()
  pieces = pieces.map((q) => {
    if (!ids.has(q.id) || (q.roomId && rooms.has(q.roomId))) return q
    free.add(q.id)
    return { ...q, rot: turn(q.rot) }
  })
  if (rooms.size === 0 && free.size === 0) return plan
  const next = joinDoorways({ ...plan, rooms: plan.rooms.map((r) => (rooms.has(r.id) ? { ...r, rot: turn(r.rot) } : r)), pieces }, rooms)
  return settle(next, free, sizeOf)
}

/** Delete the selected rooms (and their furniture) and pieces. */
export function deleteSelection(plan: Plan, ids: Set<string>): Plan {
  const rooms = plan.rooms.filter((r) => !ids.has(r.id))
  const pieces = plan.pieces.filter((q) => !ids.has(q.id) && !(q.roomId && ids.has(q.roomId)))
  if (rooms.length === plan.rooms.length && pieces.length === plan.pieces.length) return plan
  return { ...plan, rooms, pieces }
}

function roomFits(rect: Rect, floor: number, others: PlacedRoom[]): boolean {
  if (!inBuildArea(rect)) return false
  return others.every((o) => {
    if (o.floor !== floor) return true
    const orr = roomRect(o)
    if (overlaps(rect, orr)) return false
    const { dx, dy } = gap(rect, orr)
    const d = Math.max(dx, dy)
    return d === 0 || d >= 2
  })
}

/**
 * Copy the selection to a free place. Rooms keep their furniture. Pieces on their own go to
 * a free spot in the same room (or outdoors). Returns the new plan and the ids of the copies.
 */
export function duplicateSelection(plan: Plan, ids: Set<string>, sizeOf: SizeOf): { plan: Plan; ids: string[]; full: boolean } {
  const rooms = plan.rooms.filter((r) => ids.has(r.id))
  const out: string[] = []
  let next = plan
  let full = false
  if (rooms.length) {
    const box = rooms.map(roomRect).reduce((a, b) => {
      const x = Math.min(a.x, b.x)
      const y = Math.min(a.y, b.y)
      return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
    })
    const shifts: [number, number][] = []
    for (let k = 1; k <= 6; k++) {
      shifts.push([box.w * k, 0], [0, box.h * k], [-box.w * k, 0], [0, -box.h * k], [box.w * k, box.h * k])
      shifts.push([(box.w + 2) * k, 0], [0, (box.h + 2) * k])
    }
    const shift = shifts.find(([dx, dy]) => rooms.every((r) => roomFits({ ...roomRect(r), x: r.x + dx, y: r.y + dy }, r.floor, plan.rooms)))
    const [dx, dy] = shift ?? [2, 2]
    if (!shift) full = true
    const map = new Map<string, string>()
    const newRooms = rooms.map((r) => {
      const id = newId()
      map.set(r.id, id)
      out.push(id)
      return { ...r, id, x: r.x + dx, y: r.y + dy }
    })
    const newPieces = plan.pieces.filter((q) => q.roomId && map.has(q.roomId)).map((q) => ({ ...q, id: newId(), x: q.x + dx, y: q.y + dy, roomId: map.get(q.roomId!)! }))
    next = { ...next, rooms: [...next.rooms, ...newRooms], pieces: [...next.pieces, ...newPieces] }
  }
  for (const q of plan.pieces) {
    if (!ids.has(q.id) || (q.roomId && ids.has(q.roomId))) continue
    const room = plan.rooms.find((r) => r.id === q.roomId) ?? null
    // The copy keeps the turn of the original and goes to the nearest free place.
    const res = addPieces(next, q.name, room, 1, sizeOf, q.floor, q)
    next = res.plan
    full ||= res.full
    out.push(...res.ids)
  }
  return { plan: next, ids: out, full }
}

/** Add n pieces of one furniture to a room (or outdoors on `floor`), each in the first free space. */
export function addPieces(
  plan: Plan,
  name: string,
  room: PlacedRoom | null,
  n: number,
  sizeOf: SizeOf,
  floor = 0,
  near?: Pick<Piece, 'x' | 'y' | 'rot'>,
): { plan: Plan; ids: string[]; full: boolean } {
  let next = plan
  let full = false
  const ids: string[] = []
  for (let i = 0; i < n; i++) {
    const spot = findFreeSpot(next, room, name, sizeOf, near, room ? room.floor : floor)
    if (!spot) full = true
    const base = room ? { x: room.x, y: room.y } : { x: BUILD_AREA.x0, y: BUILD_AREA.y0 }
    const q: Piece = { id: newId(), name, floor: room?.floor ?? floor, x: spot?.x ?? base.x, y: spot?.y ?? base.y, rot: spot?.rot ?? 0, roomId: room?.id ?? null }
    next = { ...next, pieces: [...next.pieces, q] }
    ids.push(q.id)
  }
  return { plan: next, ids, full }
}

/** Put one piece at a tile (from a click or a drop). */
export function placePiece(plan: Plan, name: string, floor: number, x: number, y: number, rot: Rotation, sizeOf: SizeOf): { plan: Plan; id: string } {
  const q: Piece = { id: newId(), name, floor, x, y, rot, roomId: null }
  q.roomId = roomForPiece(plan, q, sizeOf)?.id ?? null
  return { plan: { ...plan, pieces: [...plan.pieces, q] }, id: q.id }
}

export function placeRoom(plan: Plan, type: string, floor: number, x: number, y: number, rot: Rotation, sizeOf: SizeOf, stairs = false): { plan: Plan; id: string } {
  const r: PlacedRoom = { id: newId(), type, floor, x, y, rot, stairs: false, floorStyle: DEFAULT_FLOOR_STYLE }
  let next = joinDoorways({ ...plan, rooms: [...plan.rooms, r] }, new Set([r.id]))
  if (stairs) next = addStairs(next, r.id)
  return { plan: settle(next, new Set(next.pieces.filter((q) => !q.roomId && q.floor === floor).map((q) => q.id)), sizeOf), id: r.id }
}

/** Set how many pieces of one furniture are in a room. */
export function setCount(plan: Plan, room: PlacedRoom, name: string, count: number, sizeOf: SizeOf): { plan: Plan; full: boolean } {
  const n = Math.max(0, Math.min(500, Math.floor(count) || 0))
  const mine = plan.pieces.filter((q) => q.roomId === room.id && q.name === name)
  if (n > mine.length) {
    const r = addPieces(plan, name, room, n - mine.length, sizeOf)
    return { plan: r.plan, full: r.full }
  }
  if (n < mine.length) {
    const drop = new Set(mine.slice(n).map((q) => q.id))
    return { plan: { ...plan, pieces: plan.pieces.filter((q) => !drop.has(q.id)) }, full: false }
  }
  return { plan, full: false }
}

/** The part of the plan for a cost scope. */
export function scopePlan(plan: Plan, scope: { kind: 'house' } | { kind: 'floor'; floor: number } | { kind: 'room'; id: string }): Plan {
  if (scope.kind === 'house') return plan
  if (scope.kind === 'floor') return { ...plan, rooms: plan.rooms.filter((r) => r.floor === scope.floor), pieces: plan.pieces.filter((q) => q.floor === scope.floor) }
  return { ...plan, rooms: plan.rooms.filter((r) => r.id === scope.id), pieces: plan.pieces.filter((q) => q.roomId === scope.id) }
}

