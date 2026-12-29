import {
  inBuildArea,
  DEFAULT_FLOOR_STYLE,
  FLOOR_LEVELS,
  FLOOR_NAMES,
  FLOOR_STYLE_BY_ID,
  FURNITURE_LIMITS,
  PLOT_SIZE,
  ROOM_BY_ID,
  ROOM_LIMITS,
  STAIRS_LEVEL,
  levelForCount,
  type RoomType,
} from '../data/rooms'
import { DEFAULT_HOUSE_STYLE, HOUSE_STYLE_BY_ID, houseStyle } from '../data/houseStyles'
import { currentName } from '../data/renames'
import type { Furniture } from '../data/wiki'

export type Rotation = 0 | 90 | 180 | 270

/** What a door mark on a room edge is: an open doorway, a wall with a window, or a solid wall. */
export type WallKind = 'door' | 'window' | 'wall'

export interface PlacedRoom {
  id: string
  type: string
  floor: number
  x: number
  y: number
  rot: Rotation
  stairs: boolean
  floorStyle: string
  label?: string
  /** Door mark index (see RoomType.doors) -> kind. Missing = doorway. */
  walls?: Record<number, WallKind>
}

/** One furniture piece placed on the plot. x, y are plot tiles (top-left of the rotated footprint). */
export interface Piece {
  id: string
  name: string
  floor: number
  x: number
  y: number
  rot: Rotation
  /** Room that holds the piece, or null when it is outdoors. */
  roomId: string | null
}

export interface Plan {
  version: 2
  name: string
  level: number
  rooms: PlacedRoom[]
  pieces: Piece[]
  /** Custom furniture sizes set by the player: name -> [w, h]. */
  sizes: Record<string, [number, number]>
  /** Shopping list: how many of each item the player already has. */
  have: Record<string, number>
  /** House style (see data/houseStyles.ts): walls and roof of the whole house. */
  style: string
  /** Furniture that is already built (in the player's furniture storage or house): name -> count. */
  owned: Record<string, number>
}

export function emptyPlan(): Plan {
  return { version: 2, name: 'My dream house', level: 99, rooms: [], pieces: [], sizes: {}, have: {}, style: DEFAULT_HOUSE_STYLE, owned: {} }
}

/** The house portal: every house has one. New plans start with it below the first room. */
export const HOUSE_PORTAL = 'House portal (wood)'
export const PORTAL_SPOT = { x: 23, y: 35 }

/** What a new player sees: one Square in the middle of the plot and the house portal below it. */
export function starterPlan(): Plan {
  const room: PlacedRoom = { id: newId(), type: 'square', floor: 0, x: 20, y: 16, rot: 0, stairs: false, floorStyle: DEFAULT_FLOOR_STYLE }
  const portal: Piece = { id: newId(), name: HOUSE_PORTAL, floor: 0, ...PORTAL_SPOT, rot: 0, roomId: null }
  return { ...emptyPlan(), rooms: [room], pieces: [portal] }
}

/** Furniture name -> count, for one room (or outdoors when roomId is null). */
export function countsIn(plan: Plan, roomId: string | null): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of plan.pieces) if (p.roomId === roomId) out[p.name] = (out[p.name] ?? 0) + 1
  return out
}

export function roomSize(type: RoomType, rot: Rotation): { w: number; h: number } {
  return rot === 90 || rot === 270 ? { w: type.h, h: type.w } : { w: type.w, h: type.h }
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export function roomRect(r: PlacedRoom): Rect {
  const t = ROOM_BY_ID[r.type]
  const { w, h } = roomSize(t, r.rot)
  return { x: r.x, y: r.y, w, h }
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** Gap in tiles between two rects that do not overlap (0 = they touch). */
export function gap(a: Rect, b: Rect): { dx: number; dy: number } {
  const dx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w))
  const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h))
  return { dx, dy }
}

/** Rooms that share a wall (touch along an edge of length > 0). */
export function adjoins(a: Rect, b: Rect): boolean {
  const { dx, dy } = gap(a, b)
  if (dx === 0 && dy === 0 && !overlaps(a, b)) {
    const xOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
    const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
    return xOverlap > 0 || yOverlap > 0
  }
  return false
}

/** Is the rectangle in the working area of the plot (not on the border tiles)? */
export function inPlot(r: Rect): boolean {
  return inBuildArea(r)
}

export type Severity = 'error' | 'warning'

export interface Issue {
  severity: Severity
  message: string
  /** Rooms and pieces the issue is about (all get marked on the grid). */
  ids: string[]
  floor?: number
  /** Set where other code must know the type of problem. */
  kind?: 'no-stairs'
}

/** Problems with room placement that the game would not allow. */
export function placementIssues(plan: Plan): Issue[] {
  const issues: Issue[] = []
  const rooms = plan.rooms
  for (let i = 0; i < rooms.length; i++) {
    const a = rooms[i]
    const ra = roomRect(a)
    const nameA = roomName(a)
    if (!inPlot(ra)) issues.push({ severity: 'error', ids: [a.id], floor: a.floor, message: `${nameA} is outside the working area of the plot. You cannot build on the dark border tiles.` })
    for (let j = i + 1; j < rooms.length; j++) {
      const b = rooms[j]
      if (b.floor !== a.floor) continue
      const rb = roomRect(b)
      if (overlaps(ra, rb)) {
        issues.push({ severity: 'error', ids: [a.id, b.id], floor: a.floor, message: `${nameA} overlaps ${roomName(b)}.` })
        continue
      }
      const { dx, dy } = gap(ra, rb)
      const d = Math.max(dx, dy)
      // Touching rooms (also only at a corner, as in a 2×2 block) are fine. A gap must be 2 tiles or more.
      if (d > 0 && d < 2) {
        issues.push({ severity: 'error', ids: [a.id, b.id], floor: a.floor, message: `${nameA} and ${roomName(b)} are 1 tile apart. Separate rooms must be at least 2 tiles apart.` })
      }
    }
  }

  for (const floor of [1, 2]) {
    const upper = rooms.filter((r) => r.floor === floor)
    if (upper.length === 0) continue
    const below = rooms.filter((r) => r.floor === floor - 1)
    if (!below.some((r) => r.stairs)) {
      issues.push({ severity: 'error', kind: 'no-stairs', ids: upper.map((r) => r.id), floor, message: `${FLOOR_NAMES[floor]} has rooms, but no room on the ${FLOOR_NAMES[floor - 1].toLowerCase()} has stairs.` })
    }
    for (const r of upper) {
      const rr = roomRect(r)
      if (floor === 2) {
        const same = below.some((b) => b.type === r.type && b.x === r.x && b.y === r.y && b.rot === r.rot)
        if (!same) issues.push({ severity: 'error', ids: [r.id], floor, message: `${roomName(r)}: on the second floor, a room must be directly on top of the same room type.` })
      } else {
        const supported = below.some((b) => overlaps(roomRect(b), rr)) || upper.some((o) => o !== r && adjoins(roomRect(o), rr))
        if (!supported) issues.push({ severity: 'warning', ids: [r.id], floor, message: `${roomName(r)} has no room below and no adjoining room on its floor.` })
      }
    }
    for (const r of below.filter((b) => b.stairs)) {
      const above = upper.some((u) => overlaps(roomRect(u), roomRect(r)))
      if (!above) issues.push({ severity: 'warning', ids: [r.id], floor: r.floor, message: `${roomName(r)} has stairs, but no room above it on the ${FLOOR_NAMES[floor].toLowerCase()}.` })
    }
  }
  for (const r of rooms) {
    if (r.floor === 2 && r.stairs) issues.push({ severity: 'error', ids: [r.id], floor: 2, message: `${roomName(r)}: the second floor is the top floor, so it cannot have stairs up.` })
  }
  return issues
}

/** Rooms on the floors above that sit exactly on this room (they move with it). */
export function stackedAbove(plan: Plan, room: PlacedRoom): PlacedRoom[] {
  const out: PlacedRoom[] = []
  let cur = room
  for (;;) {
    const up = plan.rooms.find((r) => r.floor === cur.floor + 1 && r.x === cur.x && r.y === cur.y && r.type === cur.type && r.rot === cur.rot)
    if (!up) break
    out.push(up)
    cur = up
  }
  return out
}

/**
 * Room coins, as the game asks for them. Stairs double the room cost because the game also makes
 * the room above. So that room above is paid already, and stairs below a different room cost nothing.
 */
export function roomCosts(plan: Pick<Plan, 'rooms'>): Map<string, number> {
  const out = new Map<string, number>()
  const paid = new Set<string>()
  for (const r of plan.rooms) {
    const t = ROOM_BY_ID[r.type]
    if (!t) continue
    let extra = 0
    if (r.stairs) {
      const rr = roomRect(r)
      const above = plan.rooms.filter((o) => o.floor === r.floor + 1 && overlaps(roomRect(o), rr))
      const twin = above.find((o) => o.type === r.type && o.x === r.x && o.y === r.y && o.rot === r.rot)
      if (twin) paid.add(twin.id)
      if (twin || above.length === 0) extra = t.price
    }
    out.set(r.id, t.price + extra)
  }
  for (const r of plan.rooms) if (paid.has(r.id)) out.set(r.id, (out.get(r.id) ?? 0) - ROOM_BY_ID[r.type].price)
  return out
}

/** Put stairs in a room. As in the game, this also makes the same room on the floor above if there is none. */
export function addStairs(plan: Plan, roomId: string): Plan {
  const room = plan.rooms.find((r) => r.id === roomId)
  if (!room || room.floor >= 2) return plan
  const rooms = plan.rooms.map((r) => (r.id === roomId ? { ...r, stairs: true } : r))
  const rr = roomRect(room)
  const above = rooms.some((o) => o.floor === room.floor + 1 && overlaps(roomRect(o), rr))
  if (!above) {
    // Doorways that lead outside cannot be open on an upper floor.
    const walls = Object.fromEntries(ROOM_BY_ID[room.type].doors.map((_, i) => [i, 'window' as WallKind]))
    rooms.push({ id: newId(), type: room.type, floor: room.floor + 1, x: room.x, y: room.y, rot: room.rot, stairs: false, floorStyle: DEFAULT_FLOOR_STYLE, walls })
  }
  return { ...plan, rooms }
}

export function roomName(r: PlacedRoom): string {
  return r.label?.trim() || ROOM_BY_ID[r.type]?.name || r.type
}

export interface Requirement {
  level: number
  reason: string
}

export interface MaterialLine {
  name: string
  qty: number
  unitPrice: number | null
  total: number | null
}

export interface ShoppingList {
  roomCoins: number
  floorStyleCoins: number
  /** Coins for the house style. */
  houseStyleCoins: number
  /** Coins that are a material of furniture (for example Gold sink). */
  furnitureCoins: number
  materials: MaterialLine[]
  materialGeTotal: number
  /** Materials with no GE price (untradeable, store items, quest rewards...). */
  noPrice: MaterialLine[]
  /** Furniture that is made from other furniture: the base piece also gets built. */
  subBuilds: { name: string; qty: number }[]
  plans: { furniture: string; plans: string; price: number | null }[]
  /** GE cost of the plans that you can buy (each plans item is needed once). */
  planCoins: number
  unknownFurniture: string[]
  totalGold: number
  xp: number
  roomCount: number
  furnitureCount: number
  requirements: Requirement[]
  highestLevel: number
}

/**
 * Build the full shopping list. Furniture that uses another furniture piece as a
 * material (for example Fancy jewellery box needs a Basic jewellery box) is expanded,
 * so you see the base materials you must buy.
 * For a part of the house (a floor, a room), give the whole plan as `house`: the room above a
 * staircase is paid with the room below it, and the house style is not a cost of one part.
 */
export function shoppingList(plan: Plan, furniture: Map<string, Furniture>, prices: Record<string, number>, house?: Plan): ShoppingList {
  const reqs: Requirement[] = []
  let roomCoins = 0
  let floorStyleCoins = 0
  const furnCounts = new Map<string, number>()
  const costs = roomCosts(house ?? plan)

  for (const r of plan.rooms) {
    const t = ROOM_BY_ID[r.type]
    if (!t) continue
    roomCoins += costs.get(r.id) ?? 0
    reqs.push({ level: t.level, reason: `${t.name} room` })
    if (r.stairs) reqs.push({ level: r.floor >= 1 ? FLOOR_LEVELS[2] : STAIRS_LEVEL, reason: 'Stairs' })
    if (r.floor > 0) reqs.push({ level: FLOOR_LEVELS[r.floor], reason: FLOOR_NAMES[r.floor] })
    const fs = FLOOR_STYLE_BY_ID[r.floorStyle]
    if (fs) {
      floorStyleCoins += fs.price
      reqs.push({ level: fs.level, reason: `${fs.name} floor` })
    }
  }
  for (const p of plan.pieces) furnCounts.set(p.name, (furnCounts.get(p.name) ?? 0) + 1)

  const roomCount = plan.rooms.length
  const furnitureCount = [...furnCounts.values()].reduce((a, b) => a + b, 0)
  const roomLvl = levelForCount(ROOM_LIMITS, roomCount)
  const furnLvl = levelForCount(FURNITURE_LIMITS, furnitureCount)
  if (roomCount > 0) reqs.push({ level: roomLvl ?? Infinity, reason: `${roomCount} rooms (room limit)` })
  if (furnitureCount > 0) reqs.push({ level: furnLvl ?? Infinity, reason: `${furnitureCount} furniture pieces (furniture limit)` })

  const matQty = new Map<string, number>()
  const subBuilds = new Map<string, number>()
  const plans = new Map<string, string>()
  const unknown: string[] = []
  let xp = 0
  const stored = new Map(Object.entries(plan.owned))

  const build = (name: string, wanted: number, depth: number, top: boolean) => {
    // Furniture that the player has already is used first: it needs no materials.
    const used = Math.min(wanted, stored.get(name) ?? 0)
    if (used) stored.set(name, stored.get(name)! - used)
    const qty = wanted - used
    if (qty <= 0) return
    const f = furniture.get(name)
    if (!f) {
      if (top) unknown.push(name)
      return
    }
    if (!top) subBuilds.set(name, (subBuilds.get(name) ?? 0) + qty)
    xp += (f.xp ?? 0) * qty
    if (f.level != null) reqs.push({ level: f.level, reason: f.name })
    if (f.plans) plans.set(f.name, f.plans)
    for (const m of f.materials) {
      if (depth < 4 && m.name !== name && furniture.has(m.name) && !(m.name in prices)) {
        build(m.name, m.qty * qty, depth + 1, false)
      } else {
        matQty.set(m.name, (matQty.get(m.name) ?? 0) + m.qty * qty)
      }
    }
  }
  for (const [name, n] of furnCounts) build(name, n, 0, true)

  // The style is for the whole house: with no rooms there is nothing to pay.
  const houseStyleCoins = roomCount > 0 && !house ? houseStyle(plan.style).price : 0
  let planCoins = 0
  for (const p of plans.values()) if (p in prices) planCoins += prices[p]
  const furnitureCoins = matQty.get('Coins') ?? 0
  matQty.delete('Coins')

  const materials: MaterialLine[] = []
  const noPrice: MaterialLine[] = []
  let materialGeTotal = 0
  for (const [name, qty] of [...matQty].sort((a, b) => a[0].localeCompare(b[0]))) {
    const unit = name in prices ? prices[name] : null
    const line: MaterialLine = { name, qty, unitPrice: unit, total: unit == null ? null : unit * qty }
    if (unit == null) noPrice.push(line)
    else {
      materials.push(line)
      materialGeTotal += line.total!
    }
  }
  materials.sort((a, b) => (b.total ?? 0) - (a.total ?? 0))

  const maxReq = reqs.reduce((m, r) => (r.level > m.level ? r : m), { level: 1, reason: '' })
  const sortedReqs = reqs.filter((r) => r.level > 1).sort((a, b) => b.level - a.level)
  const uniqueReqs: Requirement[] = []
  const seenReason = new Set<string>()
  for (const r of sortedReqs) {
    if (seenReason.has(r.reason)) continue
    seenReason.add(r.reason)
    uniqueReqs.push(r)
  }

  return {
    roomCoins,
    floorStyleCoins,
    houseStyleCoins,
    furnitureCoins,
    materials,
    materialGeTotal,
    noPrice,
    subBuilds: [...subBuilds].map(([name, qty]) => ({ name, qty })).sort((a, b) => a.name.localeCompare(b.name)),
    plans: [...plans]
      .map(([f, p]) => ({ furniture: f, plans: p, price: p in prices ? prices[p] : null }))
      .sort((a, b) => a.furniture.localeCompare(b.furniture)),
    unknownFurniture: unknown,
    planCoins,
    totalGold: roomCoins + floorStyleCoins + houseStyleCoins + furnitureCoins + materialGeTotal + planCoins,
    xp,
    roomCount,
    furnitureCount,
    requirements: uniqueReqs,
    highestLevel: maxReq.level,
  }
}

export function formatGp(n: number): string {
  return Math.round(n).toLocaleString('en-GB')
}

export function shortGp(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`
  if (abs >= 1e4) return `${(n / 1e3).toFixed(1)}K`
  return formatGp(n)
}

/** Plan <-> URL-safe string for share links. */
export function encodePlan(plan: Plan): string {
  const json = JSON.stringify(plan)
  const bytes = new TextEncoder().encode(json)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodePlan(s: string): Plan | null {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return sanitizePlan(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return null
  }
}

/** Limits for a plan from a file, a share link or the browser storage. The game allows 25 rooms and 500 pieces. */
export const MAX_PLAN_ROOMS = 100
export const MAX_PLAN_PIECES = 2000

export function sanitizePlan(v: unknown): Plan | null {
  if (!v || typeof v !== 'object') return null
  const p = v as Partial<Plan> & { rooms?: unknown[]; pieces?: unknown[] }
  if (!Array.isArray(p.rooms)) return null
  const rooms: PlacedRoom[] = []
  const pieces: Piece[] = []
  /** Room ids that are the same as in the input (a piece can only point to one of these). */
  const keptIds = new Set<string>()
  const rot = (n: unknown) => ([0, 90, 180, 270].includes(Number(n)) ? Number(n) : 0) as Rotation
  // Each id is used one time only: a second item with the same id gets a new id.
  const seen = new Set<string>()
  const uniqueId = (v: unknown) => {
    const id = typeof v === 'string' && v && !seen.has(v) ? v : newId()
    seen.add(id)
    return id
  }
  for (const r of (p.rooms as (Partial<PlacedRoom> & { furniture?: Record<string, unknown> })[]).slice(0, MAX_PLAN_ROOMS)) {
    if (!r || typeof r.type !== 'string' || !ROOM_BY_ID[r.type]) continue
    const oldId = r.id
    const room: PlacedRoom = {
      id: uniqueId(r.id),
      type: r.type,
      floor: clampInt(r.floor, 0, 2),
      x: clampInt(r.x, -16, PLOT_SIZE, 0),
      y: clampInt(r.y, -16, PLOT_SIZE, 0),
      rot: rot(r.rot),
      stairs: !!r.stairs,
      floorStyle: typeof r.floorStyle === 'string' && FLOOR_STYLE_BY_ID[r.floorStyle] ? r.floorStyle : DEFAULT_FLOOR_STYLE,
      label: typeof r.label === 'string' ? r.label.slice(0, 40) : undefined,
      walls: sanitizeWalls(r.walls),
    }
    rooms.push(room)
    if (typeof oldId === 'string' && oldId === room.id) keptIds.add(oldId)
    // Version 1 plans kept furniture counts per room: turn them into pieces at the room corner.
    if (r.furniture && typeof r.furniture === 'object') {
      for (const [name, n] of Object.entries(r.furniture)) {
        const c = Math.min(Math.floor(Number(n)) || 0, 500)
        for (let i = 0; i < c; i++) pieces.push({ id: newId(), name: currentName(name), floor: room.floor, x: room.x, y: room.y, rot: 0, roomId: room.id })
      }
    }
  }
  const floorOf = new Map(rooms.map((r) => [r.id, r.floor]))
  if (Array.isArray(p.pieces)) {
    for (const q of (p.pieces as Partial<Piece>[]).slice(0, MAX_PLAN_PIECES)) {
      if (!q || typeof q.name !== 'string') continue
      const floor = clampInt(q.floor, 0, 2)
      // A piece stays in its room only if that room is in the plan and on the same floor.
      const inRoom = typeof q.roomId === 'string' && keptIds.has(q.roomId) && floorOf.get(q.roomId) === floor
      pieces.push({
        id: uniqueId(q.id),
        name: currentName(q.name.slice(0, 120)),
        floor,
        x: clampInt(q.x, -16, PLOT_SIZE + 16, 0),
        y: clampInt(q.y, -16, PLOT_SIZE + 16, 0),
        rot: rot(q.rot),
        roomId: inRoom ? q.roomId! : null,
      })
    }
  }
  const sizes: Record<string, [number, number]> = {}
  if (p.sizes && typeof p.sizes === 'object') {
    for (const [k, v] of Object.entries(p.sizes)) {
      if (Array.isArray(v)) sizes[currentName(k)] = [clampInt(v[0], 1, 16), clampInt(v[1], 1, 16)]
    }
  }
  const counts = (raw: unknown, max: number) => {
    const out: Record<string, number> = {}
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw)) {
        const n = Math.floor(Number(v))
        if (n > 0) out[currentName(k)] = Math.min(n, max)
      }
    }
    return out
  }
  return {
    version: 2,
    name: typeof p.name === 'string' ? p.name.slice(0, 60) : 'My dream house',
    level: p.level == null ? 99 : clampInt(p.level, 1, 120),
    rooms,
    pieces: pieces.slice(0, MAX_PLAN_PIECES),
    sizes,
    have: counts(p.have, 1e12),
    style: typeof p.style === 'string' && HOUSE_STYLE_BY_ID[p.style] ? p.style : DEFAULT_HOUSE_STYLE,
    owned: counts(p.owned, 9999),
  }
}

/** Set one doorway of a room to a doorway, a window or a wall. A doorway is the default, so it is not stored. */
export function setRoomWall(room: PlacedRoom, index: number, kind: WallKind): PlacedRoom {
  const walls = { ...(room.walls ?? {}) }
  if (kind === 'door') delete walls[index]
  else walls[index] = kind
  return { ...room, walls: Object.keys(walls).length ? walls : undefined }
}

function sanitizeWalls(v: unknown): Record<number, WallKind> | undefined {
  if (!v || typeof v !== 'object') return undefined
  const out: Record<number, WallKind> = {}
  for (const [k, w] of Object.entries(v)) {
    if (w === 'window' || w === 'wall' || w === 'door') out[Number(k)] = w
  }
  return Object.keys(out).length ? out : undefined
}

/** Round and limit a number. A value that is not a number gives `fallback` (the minimum if there is none). */
function clampInt(v: unknown, min: number, max: number, fallback = min): number {
  const n = Math.round(Number(v))
  if (v == null || !Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, n))
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10)
}

/** GE cost of one piece (materials with a GE price, plus coins). */
export function pieceCost(f: Furniture, prices: Record<string, number>): { gp: number; complete: boolean } {
  let gp = 0
  let complete = true
  for (const m of f.materials) {
    if (m.name === 'Coins') gp += m.qty
    else if (m.name in prices) gp += prices[m.name] * m.qty
    else complete = false
  }
  return { gp, complete }
}
