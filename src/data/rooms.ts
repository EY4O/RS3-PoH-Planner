// Room, floor style and limit data from the RuneScape Wiki "Build mode" page
// (RS3 player-owned house rework, 13 July 2026). CC BY-NC-SA 3.0.

export type RoomShape =
  | 'rect'
  | 'cross'
  | 'corner'
  | 't'
  | 'octagon'
  | 'end-rounded'
  | 'corner-rounded'

/** A door mark: centre point on an edge, before rotation. 'h' = on a top/bottom edge, 'v' = on a left/right edge. */
export type Door = [number, number, 'h' | 'v']

export interface RoomType {
  id: string
  name: string
  w: number
  h: number
  usable: string
  price: number
  level: number
  shape: RoomShape
  doors: Door[]
}

export const PLOT_SIZE = 48

/**
 * The game does not let you build on the tiles at the edge of the plot: 1 tile at the west
 * and south edges, 2 tiles at the north and east edges. North is the top of the plan (y = 0).
 */
export const PLOT_BORDER = { west: 1, north: 2, east: 2, south: 1 }

/** The working area of the plot (45×45 tiles): x0 <= x < x1 and y0 <= y < y1. */
export const BUILD_AREA = {
  x0: PLOT_BORDER.west,
  y0: PLOT_BORDER.north,
  x1: PLOT_SIZE - PLOT_BORDER.east,
  y1: PLOT_SIZE - PLOT_BORDER.south,
  w: PLOT_SIZE - PLOT_BORDER.west - PLOT_BORDER.east,
  h: PLOT_SIZE - PLOT_BORDER.north - PLOT_BORDER.south,
}

/** Is all of the rectangle in the working area of the plot? */
export function inBuildArea(r: { x: number; y: number; w: number; h: number }): boolean {
  return r.x >= BUILD_AREA.x0 && r.y >= BUILD_AREA.y0 && r.x + r.w <= BUILD_AREA.x1 && r.y + r.h <= BUILD_AREA.y1
}

export const ROOM_TYPES: RoomType[] = [
  { id: 'square', name: 'Square', w: 8, h: 8, usable: '64', price: 1_000, level: 1, shape: 'rect', doors: [[4, 0, 'h'], [4, 8, 'h'], [0, 4, 'v'], [8, 4, 'v']] },
  { id: 'square-small', name: 'Square (small)', w: 4, h: 4, usable: '16', price: 10_000, level: 20, shape: 'rect', doors: [[2, 0, 'h'], [2, 4, 'h'], [0, 2, 'v'], [4, 2, 'v']] },
  { id: 'square-large', name: 'Square (large)', w: 16, h: 16, usable: '256', price: 500_000, level: 95, shape: 'rect', doors: [[4, 0, 'h'], [12, 0, 'h'], [4, 16, 'h'], [12, 16, 'h'], [0, 4, 'v'], [0, 12, 'v'], [16, 4, 'v'], [16, 12, 'v']] },
  { id: 'hallway', name: 'Hallway', w: 4, h: 8, usable: '32', price: 5_000, level: 10, shape: 'rect', doors: [[2, 0, 'h'], [2, 8, 'h'], [0, 4, 'v'], [4, 4, 'v']] },
  { id: 'hallway-long', name: 'Hallway (long)', w: 4, h: 16, usable: '64', price: 30_000, level: 30, shape: 'rect', doors: [[2, 0, 'h'], [2, 16, 'h'], [0, 4, 'v'], [0, 12, 'v'], [4, 4, 'v'], [4, 12, 'v']] },
  { id: 'hallway-large', name: 'Hallway (large)', w: 8, h: 16, usable: '128', price: 250_000, level: 90, shape: 'rect', doors: [[4, 0, 'h'], [4, 16, 'h'], [0, 4, 'v'], [0, 12, 'v'], [8, 4, 'v'], [8, 12, 'v']] },
  { id: 'cross', name: 'Cross', w: 8, h: 8, usable: '48', price: 50_000, level: 50, shape: 'cross', doors: [[4, 0, 'h'], [4, 8, 'h'], [0, 4, 'v'], [8, 4, 'v']] },
  { id: 'corner', name: 'Corner', w: 8, h: 8, usable: '48', price: 50_000, level: 40, shape: 'corner', doors: [[4, 0, 'h'], [8, 2, 'v'], [0, 4, 'v'], [2, 8, 'h']] },
  { id: 't-shape', name: 'T-Shape', w: 8, h: 8, usable: '48', price: 50_000, level: 45, shape: 't', doors: [[4, 0, 'h'], [0, 2, 'v'], [8, 2, 'v'], [4, 8, 'h']] },
  { id: 'octagon', name: 'Octagon', w: 8, h: 8, usable: '~60', price: 150_000, level: 60, shape: 'octagon', doors: [[4, 0, 'h'], [4, 8, 'h'], [0, 4, 'v'], [8, 4, 'v']] },
  { id: 'end-rounded', name: 'End (rounded)', w: 8, h: 8, usable: '~56', price: 175_000, level: 75, shape: 'end-rounded', doors: [[4, 8, 'h']] },
  { id: 'corner-rounded', name: 'Corner (rounded)', w: 8, h: 8, usable: '~60', price: 125_000, level: 70, shape: 'corner-rounded', doors: [[8, 4, 'v'], [4, 8, 'h']] },
]

export const ROOM_BY_ID: Record<string, RoomType> = Object.fromEntries(ROOM_TYPES.map((r) => [r.id, r]))

export interface FloorStyle {
  id: string
  name: string
  price: number
  level: number
  note?: string
}

/** The default floor (wood plank) is already in a new room, so it has no extra cost here. */
export const DEFAULT_FLOOR_STYLE = 'wood'

export const FLOOR_STYLES: FloorStyle[] = [
  { id: 'wood', name: 'Wood plank (default)', price: 0, level: 1 },
  { id: 'teak', name: 'Teak plank', price: 10_000, level: 35 },
  { id: 'mahogany', name: 'Mahogany plank', price: 15_000, level: 70 },
  { id: 'herringbone-light', name: 'Herringbone light', price: 15_000, level: 80, note: "Plague's End" },
  { id: 'herringbone-dark', name: 'Herringbone dark', price: 15_000, level: 80, note: "Plague's End" },
  { id: 'paving', name: 'Paving stone', price: 15_000, level: 10 },
  { id: 'grey-flagstone', name: 'Grey flagstone', price: 15_000, level: 20 },
  { id: 'red-flagstone', name: 'Red flagstone', price: 15_000, level: 30 },
  { id: 'dark-stone', name: 'Dark stone slabs', price: 15_000, level: 50, note: 'Love Story' },
  { id: 'terracotta', name: 'Terracotta paving', price: 15_000, level: 65, note: 'Floor plans from the Waiko Reward Shop' },
  { id: 'kitchen-tile', name: 'Kitchen tile', price: 15_000, level: 60, note: 'Recipe for Disaster (full)' },
  { id: 'temple-tile', name: 'Temple tile', price: 15_000, level: 75, note: 'Floor plans from the Daemonheim Rewards shop' },
  { id: 'straw', name: 'Straw', price: 5_000, level: 1 },
  { id: 'mud', name: 'Mud', price: 5_000, level: 5 },
]

export const FLOOR_STYLE_BY_ID: Record<string, FloorStyle> = Object.fromEntries(FLOOR_STYLES.map((f) => [f.id, f]))

/** [limit, Construction level] pairs, lowest first. */
export const ROOM_LIMITS: [number, number][] = [
  [5, 1],
  [10, 30],
  [15, 60],
  [20, 90],
  [25, 120],
]

export const FURNITURE_LIMITS: [number, number][] = [
  [25, 1],
  [50, 20],
  [75, 35],
  [100, 50],
  [150, 65],
  [200, 80],
  [300, 95],
  [400, 110],
  [500, 115],
]

/** Level to unlock each floor: ground, first, second. */
export const FLOOR_LEVELS = [1, 30, 70]
export const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor']
export const STAIRS_LEVEL = 30

export const MAX_LEVEL = 120

/** Lowest level that allows `count` (null if no level allows it). */
export function levelForCount(limits: [number, number][], count: number): number | null {
  for (const [limit, level] of limits) if (count <= limit) return level
  return null
}

/** Limit that a level gives. */
export function limitForLevel(limits: [number, number][], level: number): number {
  let best = 0
  for (const [limit, lvl] of limits) if (level >= lvl) best = limit
  return best
}
