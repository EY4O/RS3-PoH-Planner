import { describe, expect, it } from 'vitest'
import type { Footprint } from '../data/sizes'
import { addPieces, deleteSelection, duplicateSelection, moveSelection, placePiece, rotateSelection, setCount } from './ops'
import { emptyPlan, type Piece, type PlacedRoom, type Plan } from './plan'

const room = (p: Partial<PlacedRoom>): PlacedRoom => ({ id: 'r1', type: 'square', floor: 0, x: 8, y: 8, rot: 0, stairs: false, floorStyle: 'wood', ...p })
const piece = (p: Partial<Piece>): Piece => ({ id: 'p1', name: 'Oak table', floor: 0, x: 10, y: 10, rot: 0, roomId: 'r1', ...p })
const fp = (w: number, h: number): Footprint => ({ w, h, overlay: false, wall: false, source: 'estimate' })
const sizes: Record<string, Footprint> = { 'Oak table': fp(2, 2), 'Oak bed': fp(2, 3) }
const sizeOf = (n: string) => sizes[n] ?? fp(1, 1)
const plan = (rooms: PlacedRoom[], pieces: Piece[] = []): Plan => ({ ...emptyPlan(), rooms, pieces })
const none = new Set(['nothing-has-this-id'])

describe('selection ops with no matching id', () => {
  const p = plan([room({})], [piece({})])

  it('rotateSelection returns the same plan', () => {
    expect(rotateSelection(p, none, sizeOf)).toBe(p)
  })

  it('deleteSelection returns the same plan', () => {
    expect(deleteSelection(p, none)).toBe(p)
  })

  it('moveSelection returns the same plan', () => {
    expect(moveSelection(p, none, 2, 3, sizeOf)).toBe(p)
  })
})

describe('duplicateSelection of one piece', () => {
  it('keeps the turn and puts the copy near the original', () => {
    const p = plan([room({})], [piece({ name: 'Oak bed', x: 12, y: 12, rot: 90 })])
    const r = duplicateSelection(p, new Set(['p1']), sizeOf)
    expect(r.full).toBe(false)
    expect(r.ids).toHaveLength(1)
    const copy = r.plan.pieces.find((q) => q.id === r.ids[0])!
    expect(r.plan.pieces).toHaveLength(2)
    expect(copy.rot).toBe(90)
    expect(copy.roomId).toBe('r1')
    expect(Math.abs(copy.x - 12) + Math.abs(copy.y - 12)).toBeLessThanOrEqual(4)
    expect([copy.x, copy.y]).not.toEqual([8, 8])
  })
})

describe('placePiece', () => {
  it('gives the piece the room that holds it', () => {
    const p = plan([room({})])
    const r = placePiece(p, 'Oak table', 0, 10, 10, 0, sizeOf)
    expect(r.plan.pieces.find((q) => q.id === r.id)?.roomId).toBe('r1')
  })

  it('makes an outdoor piece when no room holds it', () => {
    const r = placePiece(plan([room({})]), 'Oak table', 0, 30, 30, 0, sizeOf)
    expect(r.plan.pieces[0].roomId).toBeNull()
  })
})

describe('setCount', () => {
  const count = (p: Plan) => p.pieces.filter((q) => q.roomId === 'r1' && q.name === 'Oak table').length

  it('adds pieces up to the count', () => {
    const p = plan([room({})])
    const r = setCount(p, p.rooms[0], 'Oak table', 3, sizeOf)
    expect(count(r.plan)).toBe(3)
    expect(r.full).toBe(false)
  })

  it('removes pieces down to the count', () => {
    const p = plan([room({})], [piece({ id: 'a', x: 8 }), piece({ id: 'b', x: 10 }), piece({ id: 'c', x: 12 })])
    const r = setCount(p, p.rooms[0], 'Oak table', 1, sizeOf)
    expect(r.plan.pieces.map((q) => q.id)).toEqual(['a'])
  })

  it('returns the same plan when the count is already right', () => {
    const p = plan([room({})], [piece({})])
    expect(setCount(p, p.rooms[0], 'Oak table', 1, sizeOf).plan).toBe(p)
  })

  it('clamps a negative count to zero', () => {
    const p = plan([room({})], [piece({})])
    expect(count(setCount(p, p.rooms[0], 'Oak table', -4, sizeOf).plan)).toBe(0)
  })
})

describe('addPieces', () => {
  it('reports full when the room has no free tile', () => {
    const small = room({ type: 'square-small' })
    const r = addPieces(plan([small]), 'Oak table', small, 5, sizeOf)
    expect(r.full).toBe(true)
    expect(r.ids).toHaveLength(5)
  })

  it('is not full when there is space', () => {
    const r = addPieces(plan([room({})]), 'Oak table', room({}), 2, sizeOf)
    expect(r.full).toBe(false)
  })
})
