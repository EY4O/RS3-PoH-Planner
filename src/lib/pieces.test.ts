import { describe, expect, it } from 'vitest'
import { estimateFootprint, type Footprint } from '../data/sizes'
import { findFreeSpot, pieceIssues, pieceRect, roomForRect, roomHasTile, rotatePiecesWithRoom } from './pieces'
import { emptyPlan, type Piece, type PlacedRoom, type Plan } from './plan'

const room = (p: Partial<PlacedRoom>): PlacedRoom => ({ id: 'r1', type: 'square', floor: 0, x: 0, y: 0, rot: 0, stairs: false, floorStyle: 'wood', ...p })
const piece = (p: Partial<Piece>): Piece => ({ id: Math.random().toString(36).slice(2), name: 'Oak table', floor: 0, x: 0, y: 0, rot: 0, roomId: 'r1', ...p })
const sizes: Record<string, Footprint> = {
  'Oak table': { w: 2, h: 2, overlay: false, wall: false, source: 'estimate' },
  'Oak bed': { w: 2, h: 3, overlay: false, wall: false, source: 'estimate' },
  Rug: { w: 3, h: 2, overlay: true, wall: false, source: 'estimate' },
  Painting: { w: 1, h: 1, overlay: false, wall: true, source: 'estimate' },
  'Oak tree': { w: 3, h: 3, overlay: false, wall: false, source: 'estimate' },
}
const sizeOf = (n: string) => sizes[n]
const plan = (rooms: PlacedRoom[], pieces: Piece[] = []): Plan => ({ ...emptyPlan(), rooms, pieces })

describe('room tiles', () => {
  it('follows the shape and rotation of the room', () => {
    const corner = room({ type: 'corner' }) // L shape: bottom-right 4×4 is open
    expect(roomHasTile(corner, 1, 1)).toBe(true)
    expect(roomHasTile(corner, 6, 6)).toBe(false)
    expect(roomHasTile(corner, 6, 1)).toBe(true)
    const turned = room({ type: 'corner', rot: 90 }) // the open corner goes to bottom-left
    expect(roomHasTile(turned, 1, 6)).toBe(false)
    expect(roomHasTile(turned, 6, 6)).toBe(true)
    const hall = room({ type: 'hallway', rot: 90 }) // 8 wide, 4 deep
    expect(roomHasTile(hall, 7, 3)).toBe(true)
    expect(roomHasTile(hall, 3, 5)).toBe(false)
  })
})

describe('furniture placement', () => {
  it('finds free space and skips used tiles', () => {
    const r = room({})
    expect(findFreeSpot(plan([r]), r, 'Oak table', sizeOf)).toEqual({ x: 0, y: 0, rot: 0 })
    const p = plan([r], [piece({})])
    // The next free spot keeps the top doorway (tiles 3 and 4) clear.
    expect(findFreeSpot(p, r, 'Oak table', sizeOf)).toEqual({ x: 5, y: 0, rot: 0 })
    // A rug can go under the table.
    expect(findFreeSpot(p, r, 'Rug', sizeOf)).toEqual({ x: 0, y: 0, rot: 0 })
  })

  it('finds outdoor space away from rooms', () => {
    const spot = findFreeSpot(plan([room({})]), null, 'Oak tree', sizeOf)!
    expect(spot.x >= 8 || spot.y >= 8).toBe(true)
  })

  it('knows which room holds a piece', () => {
    const p = plan([room({}), room({ id: 'r2', x: 8 })])
    expect(roomForRect(p, 0, { x: 9, y: 1, w: 2, h: 2 })?.id).toBe('r2')
    expect(roomForRect(p, 0, { x: 7, y: 1, w: 2, h: 2 })).toBeNull()
  })

  it('reports overlap, wall crossing, trees indoors and outside the plot', () => {
    // The room is at (8, 8), in the working area of the plot.
    const r = room({ x: 8, y: 8 })
    const at = (p: Partial<Piece> = {}) => piece({ ...p, x: 8 + (p.x ?? 0), y: 8 + (p.y ?? 0) })
    const msgs = (pieces: Piece[]) => pieceIssues(plan([r], pieces), sizeOf).map((i) => i.message)
    expect(msgs([at({}), at({ x: 1 })])[0]).toMatch(/overlaps/)
    expect(msgs([at({}), at({ name: 'Rug' }), at({ name: 'Painting' })])).toEqual([])
    expect(msgs([at({ x: 7, roomId: null })])[0]).toMatch(/crosses a room wall/)
    expect(msgs([at({ name: 'Oak tree' })])[0]).toMatch(/trees cannot go indoors/)
    expect(msgs([piece({ x: 47, y: 20, roomId: null })])[0]).toMatch(/outside the working area/)
  })

  it('keeps garden pieces off the border tiles of the plot (west 1, north 2, east 2, south 1)', () => {
    const msgs = (x: number, y: number) => pieceIssues(plan([], [piece({ x, y, roomId: null })]), sizeOf).map((i) => i.message)
    // An Oak table is 2×2. The working area is x 1..45 and y 2..46.
    expect(msgs(1, 2)).toEqual([])
    expect(msgs(44, 45)).toEqual([])
    expect(msgs(0, 10)[0]).toMatch(/border tiles/)
    expect(msgs(10, 1)[0]).toMatch(/border tiles/)
    expect(msgs(45, 10)[0]).toMatch(/border tiles/)
    expect(msgs(10, 46)[0]).toMatch(/border tiles/)
  })

  it('turns furniture with its room', () => {
    const r = room({ type: 'hallway' }) // 4 wide, 8 deep
    const bed = piece({ name: 'Oak bed', x: 0, y: 0 }) // 2×3 in the top-left corner
    const [moved] = rotatePiecesWithRoom([bed], r, sizeOf)
    // After a 90° turn the room is 8 wide, 4 deep and the bed is in the top-right corner, 3×2.
    expect(moved).toMatchObject({ x: 5, y: 0, rot: 90 })
    expect(pieceRect(moved, sizeOf)).toEqual({ x: 5, y: 0, w: 3, h: 2 })
  })
})

describe('size estimates', () => {
  it('uses name and type', () => {
    expect(estimateFootprint({ name: 'Oak chair', category: 'Furnishings', subcategory: 'Chairs' })).toMatchObject({ w: 1, h: 1 })
    expect(estimateFootprint({ name: 'Eternal gilded large bed', category: 'Furnishings', subcategory: 'Beds' })).toMatchObject({ w: 3, h: 3 })
    expect(estimateFootprint({ name: 'Armadyl rug', category: 'Decor', subcategory: 'Rugs' })).toMatchObject({ overlay: true })
    expect(estimateFootprint({ name: 'A shattered reign painting', category: 'Decor', subcategory: 'Wall Decor' })).toMatchObject({ wall: true })
  })
})
