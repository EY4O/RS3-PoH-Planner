import { describe, expect, it } from 'vitest'
import { PLOT_SIZE } from '../data/rooms'
import { MAX_PLAN_PIECES, MAX_PLAN_ROOMS, sanitizePlan } from './plan'

const room = (o: Record<string, unknown> = {}) => ({ id: 'r1', type: 'square', floor: 0, x: 8, y: 8, rot: 0, ...o })
const piece = (o: Record<string, unknown> = {}) => ({ id: 'p1', name: 'Oak table', floor: 0, x: 9, y: 9, rot: 0, roomId: 'r1', ...o })
const make = (o: Record<string, unknown>) => sanitizePlan({ rooms: [], pieces: [], ...o })!

describe('sanitizePlan basics', () => {
  it('gives null for things that are not plans', () => {
    expect(sanitizePlan(null)).toBeNull()
    expect(sanitizePlan('plan')).toBeNull()
    expect(sanitizePlan(42)).toBeNull()
    expect(sanitizePlan({})).toBeNull()
    expect(sanitizePlan({ rooms: 'no' })).toBeNull()
  })

  it('fills in defaults for a minimal plan', () => {
    const p = sanitizePlan({ rooms: [] })!
    expect(p.version).toBe(2)
    expect(p.level).toBe(99)
    expect(p.pieces).toEqual([])
    expect(p.sizes).toEqual({})
    expect(p.have).toEqual({})
  })
})

describe('sanitizePlan rooms', () => {
  it('drops unknown room types', () => {
    const p = make({ rooms: [room({ type: 'castle' }), room({ id: 'r2' })] })
    expect(p.rooms.map((r) => r.id)).toEqual(['r2'])
  })

  it('rounds and clamps coordinates', () => {
    const p = make({ rooms: [room({ x: 3.6, y: 1000 }), room({ id: 'r2', x: -99, y: -3.4 })] })
    expect(p.rooms[0].x).toBe(4)
    expect(p.rooms[0].y).toBe(PLOT_SIZE)
    expect(p.rooms[1].x).toBe(-16)
    expect(p.rooms[1].y).toBe(-3)
  })

  it('turns a missing x or y into 0', () => {
    const p = make({ rooms: [{ id: 'r1', type: 'square' }] })
    expect(p.rooms[0].x).toBe(0)
    expect(p.rooms[0].y).toBe(0)
  })

  it('clamps floor and falls back for a bad rotation', () => {
    const p = make({ rooms: [room({ floor: 9, rot: 45 })] })
    expect(p.rooms[0].floor).toBe(2)
    expect(p.rooms[0].rot).toBe(0)
  })

  it('keeps only valid wall kinds', () => {
    const p = make({ rooms: [room({ walls: { 0: 'window', 1: 'brick', 2: 'wall', 3: 5 } })] })
    expect(p.rooms[0].walls).toEqual({ 0: 'window', 2: 'wall' })
  })

  it('has no walls field when no wall kind is valid', () => {
    expect(make({ rooms: [room({ walls: { 0: 'brick' } })] }).rooms[0].walls).toBeUndefined()
  })

  it('keeps at most MAX_PLAN_ROOMS rooms', () => {
    const rooms = Array.from({ length: MAX_PLAN_ROOMS + 30 }, (_, i) => room({ id: `r${i}` }))
    expect(make({ rooms }).rooms).toHaveLength(MAX_PLAN_ROOMS)
  })
})

describe('sanitizePlan ids and pieces', () => {
  it('gives a new id to a duplicate so all ids are unique', () => {
    const p = make({ rooms: [room(), room()], pieces: [piece({ roomId: null }), piece({ roomId: null }), piece({ id: 'r1', roomId: null })] })
    const ids = [...p.rooms, ...p.pieces].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(p.rooms[0].id).toBe('r1')
    expect(p.pieces[0].id).toBe('p1')
  })

  it('makes an outdoor piece when roomId names a missing room', () => {
    const p = make({ rooms: [room()], pieces: [piece({ roomId: 'nope' })] })
    expect(p.pieces[0].roomId).toBeNull()
  })

  it('makes an outdoor piece when the room is on another floor', () => {
    const p = make({ rooms: [room()], pieces: [piece({ floor: 1 })] })
    expect(p.pieces[0].roomId).toBeNull()
  })

  it('keeps the room link when the room is on the same floor', () => {
    expect(make({ rooms: [room()], pieces: [piece()] }).pieces[0].roomId).toBe('r1')
  })

  it('keeps at most MAX_PLAN_PIECES pieces', () => {
    const pieces = Array.from({ length: MAX_PLAN_PIECES + 50 }, (_, i) => piece({ id: `p${i}`, roomId: null }))
    expect(make({ pieces }).pieces).toHaveLength(MAX_PLAN_PIECES)
  })

  it('drops a piece without a name', () => {
    expect(make({ pieces: [piece({ name: 5 })] }).pieces).toEqual([])
  })

  it('rounds and clamps piece coordinates', () => {
    const p = make({ pieces: [piece({ x: 2.4, y: 500, roomId: null })] })
    expect(p.pieces[0].x).toBe(2)
    expect(p.pieces[0].y).toBe(PLOT_SIZE + 16)
  })
})

describe('sanitizePlan sizes and have', () => {
  it('clamps custom sizes to 1..16', () => {
    const p = make({ sizes: { Big: [40, 0], Ok: [3, 4], Bad: 'x' } })
    expect(p.sizes).toEqual({ Big: [16, 1], Ok: [3, 4] })
  })

  it('drops zero and negative have counts', () => {
    const p = make({ have: { A: 0, B: -3, C: 7, D: 2.9, E: 'x' } })
    expect(p.have).toEqual({ C: 7, D: 2 })
  })
})
