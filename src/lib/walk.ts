// Rules for the walk through the house: walls stop you, open doorways and stairs do not.
import { PLOT_SIZE, ROOM_BY_ID } from '../data/rooms'
import { roomHasTile } from './pieces'
import { roomSize, type PlacedRoom, type Plan } from './plan'
import { roomDoors } from './walls'

/** The walker keeps this distance from a wall. */
const BODY = 0.3

const roomAt = (plan: Plan, floor: number, x: number, y: number): PlacedRoom | null => plan.rooms.find((r) => r.floor === floor && roomHasTile(r, Math.floor(x), Math.floor(y))) ?? null

/** Can you walk from one position to another one that is near? Give a step along one axis. */
export function canWalk(plan: Plan, floor: number, x0: number, y0: number, x1: number, y1: number): boolean {
  // Look a little ahead of the step.
  const ax = x1 + Math.sign(x1 - x0) * BODY
  const ay = y1 + Math.sign(y1 - y0) * BODY
  if (ax < -4 || ay < -4 || ax > PLOT_SIZE + 4 || ay > PLOT_SIZE + 4) return false
  const from = roomAt(plan, floor, x0, y0)
  const to = roomAt(plan, floor, ax, ay)
  if (floor > 0 && !to) return false
  if (from?.id === to?.id) return true
  // Through a wall: only at an open doorway, and each room on the way must be open there.
  return [from, to].every((r) => !r || roomDoors(r).some((d) => d.kind === 'door' && (d.o === 'h' ? Math.abs(d.x - ax) < 0.85 && Math.abs(d.y - ay) < 0.9 && x0 === x1 : Math.abs(d.y - ay) < 0.85 && Math.abs(d.x - ax) < 0.9 && y0 === y1)))
}

const centre = (r: PlacedRoom) => {
  const { w, h } = roomSize(ROOM_BY_ID[r.type], r.rot)
  return { x: r.x + w / 2, y: r.y + h / 2 }
}

/** Stairs near this position: up from this floor, and down to the floor below. */
export function stairsAt(plan: Plan, floor: number, x: number, y: number): { up: boolean; down: boolean } {
  const near = (r: PlacedRoom) => Math.hypot(centre(r).x - x, centre(r).y - y) < 2.1
  const lands = (f: number) => !!roomAt(plan, f, x, y)
  return {
    up: lands(floor + 1) && plan.rooms.some((r) => r.floor === floor && r.stairs && near(r)),
    down: floor > 0 && lands(floor - 1) && plan.rooms.some((r) => r.floor === floor - 1 && r.stairs && near(r)),
  }
}

/** Where the walk starts: in the selected room, else outside, in front of the house. `yaw` 0 looks north. */
export function walkStart(plan: Plan, selection: Set<string>, floor: number): { x: number; y: number; floor: number; yaw: number } {
  const inRoom = plan.pieces.find((q) => selection.has(q.id))?.roomId
  const picked = plan.rooms.find((r) => selection.has(r.id) || r.id === inRoom) ?? (floor > 0 ? plan.rooms.find((r) => r.floor === floor) : undefined)
  if (picked) {
    const c = centre(picked)
    // Not in the middle: stairs can be there.
    for (const [dx, dy, yaw] of [[-2.3, 2.3, -0.4], [2.3, 2.3, 0.4], [0, 1.8, 0], [0, -1.8, Math.PI], [1.4, 0, Math.PI / 2], [-1.4, 0, -Math.PI / 2]]) if (roomHasTile(picked, Math.floor(c.x + dx), Math.floor(c.y + dy))) return { x: c.x + dx, y: c.y + dy, floor: picked.floor, yaw }
    return { ...c, floor: picked.floor, yaw: 0 }
  }
  const ground = plan.rooms.filter((r) => r.floor === 0)
  if (!ground.length) return { x: PLOT_SIZE / 2, y: PLOT_SIZE - 6, floor: 0, yaw: 0 }
  // In front of the open doorway that is the most to the south and leads outside.
  const out = ground.flatMap(roomDoors).filter((d) => d.kind === 'door' && d.o === 'h' && !roomAt(plan, 0, d.x, d.y + 0.5)).sort((a, b) => b.y - a.y)[0]
  if (out) return { x: out.x, y: Math.min(PLOT_SIZE + 2, out.y + 4), floor: 0, yaw: 0 }
  return { x: PLOT_SIZE / 2, y: PLOT_SIZE - 3, floor: 0, yaw: 0 }
}
