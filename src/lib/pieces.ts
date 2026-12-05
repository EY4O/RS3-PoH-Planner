import { PLOT_SIZE, ROOM_BY_ID, type RoomShape } from '../data/rooms'
import { estimateFootprint, isTree, type Footprint } from '../data/sizes'
import type { Furniture } from '../data/wiki'
import { insideTiles, roomDoors } from './walls'
import { overlaps, roomName, roomRect, roomSize, type Issue, type Piece, type PlacedRoom, type Plan, type Rect, type Rotation } from './plan'

export type SizeOf = (name: string) => Footprint

/** Is the tile centre (u, v), in unrotated room space, inside the shape? */
function insideShape(shape: RoomShape, u: number, v: number): boolean {
  switch (shape) {
    case 'cross':
      return !((u < 2 || u > 6) && (v < 2 || v > 6))
    case 'corner':
      return !(u > 4 && v > 4)
    case 't':
      return !(v > 4 && (u < 2 || u > 6))
    case 'octagon':
      return u + v > 1.5 && 8 - u + v > 1.5 && u + 8 - v > 1.5 && 16 - u - v > 1.5
    case 'end-rounded':
      return u + v > 3 && 8 - u + v > 3
    case 'corner-rounded':
      return u + v > 3
    default:
      return true
  }
}

/** Is plot tile (tx, ty) inside the floor area of the room? */
export function roomHasTile(room: PlacedRoom, tx: number, ty: number): boolean {
  const t = ROOM_BY_ID[room.type]
  const { w: W, h: H } = roomSize(t, room.rot)
  const x = tx - room.x + 0.5
  const y = ty - room.y + 0.5
  if (x < 0 || y < 0 || x > W || y > H) return false
  let u: number
  let v: number
  switch (room.rot) {
    case 90:
      u = y
      v = t.h - x
      break
    case 180:
      u = t.w - x
      v = t.h - y
      break
    case 270:
      u = t.w - y
      v = x
      break
    default:
      u = x
      v = y
  }
  return insideShape(t.shape, u, v)
}

export function pieceSize(fp: Footprint, rot: Rotation): { w: number; h: number } {
  return rot === 90 || rot === 270 ? { w: fp.h, h: fp.w } : { w: fp.w, h: fp.h }
}

export function pieceRect(p: Pick<Piece, 'x' | 'y' | 'rot' | 'name'>, sizeOf: SizeOf): Rect {
  const { w, h } = pieceSize(sizeOf(p.name), p.rot)
  return { x: p.x, y: p.y, w, h }
}

function tilesOf(r: Rect): [number, number][] {
  const out: [number, number][] = []
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push([x, y])
  return out
}

/** The room on this floor that holds every tile of the rect, or null. */
export function roomForRect(plan: Plan, floor: number, r: Rect): PlacedRoom | null {
  for (const room of plan.rooms) {
    if (room.floor !== floor) continue
    if (tilesOf(r).every(([x, y]) => roomHasTile(room, x, y))) return room
  }
  return null
}

/** Does the rect touch any tile of any room on this floor? */
function touchesAnyRoom(plan: Plan, floor: number, r: Rect): boolean {
  return plan.rooms.some((room) => room.floor === floor && overlaps(roomRect(room), r) && tilesOf(r).some(([x, y]) => roomHasTile(room, x, y)))
}

/**
 * First free spot for a new piece inside the room, or outdoors on the ground floor
 * when room is null. Returns null when there is no space.
 */
export function findFreeSpot(plan: Plan, room: PlacedRoom | null, name: string, sizeOf: SizeOf): { x: number; y: number; rot: Rotation } | null {
  const fp = sizeOf(name)
  const floor = room?.floor ?? 0
  const rr = room ? roomRect(room) : { x: 0, y: 0, w: PLOT_SIZE, h: PLOT_SIZE }
  const fits = (rect: Rect) => (room ? tilesOf(rect).every(([tx, ty]) => roomHasTile(room, tx, ty)) : !touchesAnyRoom(plan, floor, rect))
  const others = plan.pieces.filter((p) => p.floor === floor)
  // Keep the tiles just inside each open doorway free, if there is space.
  const doorTiles = new Set<string>()
  if (room && !fp.overlay && !fp.wall) for (const d of roomDoors(room)) if (d.kind === 'door') for (const [x, y] of insideTiles(room, d)) doorTiles.add(`${x},${y}`)
  const blocksDoor = (r: Rect) => doorTiles.size > 0 && tilesOf(r).some(([x, y]) => doorTiles.has(`${x},${y}`))
  for (const strict of doorTiles.size ? [true, false] : [false])
  for (const rot of [0, 90] as Rotation[]) {
    const { w, h } = pieceSize(fp, rot)
    for (let y = rr.y; y + h <= rr.y + rr.h; y++) {
      for (let x = rr.x; x + w <= rr.x + rr.w; x++) {
        const rect = { x, y, w, h }
        if (!fits(rect) || (strict && blocksDoor(rect))) continue
        const clash = others.some((o) => {
          const ofp = sizeOf(o.name)
          // Floor covers can go under anything; wall items only clash with wall items.
          if (fp.overlay || ofp.overlay) return fp.overlay && ofp.overlay && overlaps(pieceRect(o, sizeOf), rect)
          if (fp.wall !== ofp.wall) return false
          return overlaps(pieceRect(o, sizeOf), rect)
        })
        if (!clash) return { x, y, rot }
      }
    }
  }
  return null
}

/** Problems with furniture placement. */
export function pieceIssues(plan: Plan, sizeOf: SizeOf): Issue[] {
  const issues: Issue[] = []
  const rects = plan.pieces.map((p) => ({ p, r: pieceRect(p, sizeOf), fp: sizeOf(p.name) }))
  const reported = new Set<string>()
  for (let i = 0; i < rects.length; i++) {
    const a = rects[i]
    const { p, r, fp } = a
    const where = p.roomId ? plan.rooms.find((x) => x.id === p.roomId) : null
    const label = `${p.name}${where ? ` (${roomName(where)})` : ''}`
    if (r.x < 0 || r.y < 0 || r.x + r.w > PLOT_SIZE || r.y + r.h > PLOT_SIZE) {
      issues.push({ severity: 'error', ids: [p.id], floor: p.floor, message: `${label} is outside the plot.` })
      continue
    }
    if (!where && touchesAnyRoom(plan, p.floor, r)) {
      issues.push({ severity: 'error', ids: [p.id], floor: p.floor, message: `${p.name} crosses a room wall.` })
    }
    if (!where && p.floor > 0) {
      issues.push({ severity: 'error', ids: [p.id], floor: p.floor, message: `${p.name} is outside a room on an upper floor.` })
    }
    if (where && !tilesOf(r).every(([x, y]) => roomHasTile(where, x, y))) {
      issues.push({ severity: 'error', ids: [p.id], floor: p.floor, message: `${label} sticks out of the room.` })
    }
    if (where && fp.wall && !tilesOf(r).some(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !roomHasTile(where, x + dx, y + dy)))) {
      issues.push({ severity: 'warning', ids: [p.id], floor: p.floor, message: `${label} is a wall item, but it is not against a wall.` })
    }
    if (where && isTree(p.name)) {
      issues.push({ severity: 'error', ids: [p.id], floor: p.floor, message: `${label}: trees cannot go indoors.` })
    }
    for (let j = i + 1; j < rects.length; j++) {
      const b = rects[j]
      if (b.p.floor !== p.floor || !overlaps(r, b.r)) continue
      const clash = fp.overlay || b.fp.overlay ? fp.overlay && b.fp.overlay : fp.wall === b.fp.wall
      if (!clash) continue
      const key = [p.id, b.p.id].sort().join()
      if (reported.has(key)) continue
      reported.add(key)
      issues.push({ severity: 'error', ids: [p.id, b.p.id], floor: p.floor, message: `${label} overlaps ${b.p.name}.` })
    }
  }
  return issues
}


/** Move and rotate the pieces of a room when the room turns 90° clockwise. */
export function rotatePiecesWithRoom(pieces: Piece[], room: PlacedRoom, sizeOf: SizeOf): Piece[] {
  const old = roomRect(room)
  return pieces.map((p) => {
    if (p.roomId !== room.id) return p
    const r = pieceRect(p, sizeOf)
    const relX = r.x - old.x
    const relY = r.y - old.y
    return { ...p, x: old.x + (old.h - (relY + r.h)), y: old.y + relX, rot: ((p.rot + 90) % 360) as Rotation }
  })
}

/** Footprint lookup: player size, then exact size (game data), then the estimate. Cached per name. */
export function makeSizeOf(byName: Map<string, Furniture>, exact: Record<string, [number, number]>, custom: Record<string, [number, number]>): SizeOf {
  const cache = new Map<string, Footprint>()
  return (name: string): Footprint => {
    const hit = cache.get(name)
    if (hit) return hit
    const f = byName.get(name)
    const est = estimateFootprint(f ?? { name, category: '', subcategory: '' })
    const c = custom[name]
    const x = exact[name]
    const out: Footprint = c ? { ...est, w: c[0], h: c[1], source: 'custom' } : x ? { ...est, w: x[0], h: x[1], source: 'exact' } : est
    cache.set(name, out)
    return out
  }
}
