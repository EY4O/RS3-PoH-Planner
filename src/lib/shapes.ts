import type { Door, RoomShape } from '../data/rooms'

/** Outline of a room shape as points, in tiles, before rotation, with top-left at (0,0). Clockwise. */
export function shapePoints(shape: RoomShape, w: number, h: number): [number, number][] {
  switch (shape) {
    case 'cross':
      return [[2, 0], [6, 0], [6, 2], [8, 2], [8, 6], [6, 6], [6, 8], [2, 8], [2, 6], [0, 6], [0, 2], [2, 2]]
    case 'corner':
      return [[0, 0], [8, 0], [8, 4], [4, 4], [4, 8], [0, 8]]
    case 't':
      return [[0, 0], [8, 0], [8, 4], [6, 4], [6, 8], [2, 8], [2, 4], [0, 4]]
    case 'octagon':
      return [[1.5, 0], [6.5, 0], [8, 1.5], [8, 6.5], [6.5, 8], [1.5, 8], [0, 6.5], [0, 1.5]]
    case 'end-rounded':
      return [[3, 0], [5, 0], [8, 3], [8, 8], [0, 8], [0, 3]]
    case 'corner-rounded':
      return [[3, 0], [8, 0], [8, 8], [0, 8], [0, 3]]
    default:
      return [[0, 0], [w, 0], [w, h], [0, h]]
  }
}

/** SVG path of a room shape, in tiles, before rotation, with top-left at (0,0). */
export function shapePath(shape: RoomShape, w: number, h: number): string {
  return 'M' + shapePoints(shape, w, h).map(([x, y]) => `${x},${y}`).join(' L') + ' Z'
}

/** SVG path of the door marks of a room, in the same space as shapePath. */
export function doorsPath(doors: Door[]): string {
  return doors.map(([x, y, o]) => (o === 'h' ? `M${x - 1},${y} H${x + 1}` : `M${x},${y - 1} V${y + 1}`)).join(' ')
}
