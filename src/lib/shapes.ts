import type { RoomShape } from '../data/rooms'

/** SVG path of a room shape, in tiles, before rotation, with top-left at (0,0). */
export function shapePath(shape: RoomShape, w: number, h: number): string {
  switch (shape) {
    case 'cross':
      return 'M2,0 H6 V2 H8 V6 H6 V8 H2 V6 H0 V2 H2 Z'
    case 'corner':
      return 'M0,0 H8 V4 H4 V8 H0 Z'
    case 't':
      return 'M0,0 H8 V4 H6 V8 H2 V4 H0 Z'
    case 'octagon':
      return 'M1.5,0 H6.5 L8,1.5 V6.5 L6.5,8 H1.5 L0,6.5 V1.5 Z'
    case 'end-rounded':
      return 'M0,8 V3 L3,0 H5 L8,3 V8 Z'
    case 'corner-rounded':
      return 'M3,0 H8 V8 H0 V3 Z'
    default:
      return `M0,0 H${w} V${h} H0 Z`
  }
}

/** SVG path of the door marks of a room, in the same space as shapePath. */
export function doorsPath(doors: [number, number, 'h' | 'v'][]): string {
  return doors.map(([x, y, o]) => (o === 'h' ? `M${x - 1},${y} H${x + 1}` : `M${x},${y - 1} V${y + 1}`)).join(' ')
}
