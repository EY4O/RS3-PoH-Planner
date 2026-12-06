import { describe, expect, it } from 'vitest'
import type { Footprint } from '../data/sizes'
import { canPlace, planIssues } from './issues'
import { emptyPlan, type PlacedRoom, type Plan, type ShoppingList } from './plan'

const room = (p: Partial<PlacedRoom>): PlacedRoom => ({ id: 'r1', type: 'square', floor: 0, x: 8, y: 8, rot: 0, stairs: false, floorStyle: 'wood', ...p })
const sizeOf = (): Footprint => ({ w: 1, h: 1, overlay: false, wall: false, source: 'estimate' })
const plan = (level: number, rooms: PlacedRoom[] = []): Plan => ({ ...emptyPlan(), level, rooms })
const list = (p: Partial<Pick<ShoppingList, 'roomCount' | 'furnitureCount' | 'requirements'>> = {}) => ({ roomCount: 0, furnitureCount: 0, requirements: [], ...p })

describe('planIssues', () => {
  it('has no issues for a small plan within its limits', () => {
    expect(planIssues(plan(99, [room({})]), sizeOf, list({ roomCount: 1 }))).toEqual([])
  })

  it('warns when there are more rooms than the level allows', () => {
    const out = planIssues(plan(20), sizeOf, list({ roomCount: 7 }))
    expect(out).toHaveLength(1)
    expect(out[0].severity).toBe('warning')
    expect(out[0].message).toContain('level 20 allows 5')
  })

  it('gives an error for more than 25 rooms', () => {
    const out = planIssues(plan(120), sizeOf, list({ roomCount: 26 }))
    expect(out).toHaveLength(1)
    expect(out[0].severity).toBe('error')
  })

  it('warns about the first floor below level 30', () => {
    const out = planIssues(plan(20, [room({ floor: 1 })]), sizeOf, list({ roomCount: 1 }))
    const w = out.find((i) => i.message.includes('needs level'))
    expect(w?.severity).toBe('warning')
    expect(w?.ids).toEqual(['r1'])
    expect(w?.message).toContain('level 30')
  })

  it('does not warn about the first floor at level 30', () => {
    const out = planIssues(plan(30, [room({ floor: 1 })]), sizeOf, list({ roomCount: 1 }))
    expect(out.some((i) => i.message.includes('needs level'))).toBe(false)
  })

  it('warns when a requirement is above the plan level', () => {
    const out = planIssues(plan(50), sizeOf, list({ requirements: [{ level: 80, reason: 'Teak table' }] }))
    expect(out).toHaveLength(1)
    expect(out[0].message).toContain('80')
  })

  it('puts errors before warnings', () => {
    // The room warning is added before the furniture error, so the sort must move the error up.
    const out = planIssues(plan(20), sizeOf, list({ roomCount: 7, furnitureCount: 600 }))
    expect(out.map((i) => i.severity)).toEqual(['error', 'warning'])
  })
})

describe('canPlace', () => {
  const house = plan(99, [room({})]) // an 8 x 8 room at (8, 8)

  it('permits a piece in a room and in the garden', () => {
    expect(canPlace(house, { kind: 'piece', name: 'Oak chair', rot: 0 }, 0, 10, 10, sizeOf)).toBe(true)
    expect(canPlace(house, { kind: 'piece', name: 'Oak chair', rot: 0 }, 0, 30, 30, sizeOf)).toBe(true)
  })

  it('does not permit a piece on the border tiles or on a piece that is there', () => {
    expect(canPlace(house, { kind: 'piece', name: 'Oak chair', rot: 0 }, 0, 0, 10, sizeOf)).toBe(false)
    const withChair: Plan = { ...house, pieces: [{ id: 'p1', name: 'Oak chair', floor: 0, x: 10, y: 10, rot: 0, roomId: 'r1' }] }
    expect(canPlace(withChair, { kind: 'piece', name: 'Oak table', rot: 0 }, 0, 10, 10, sizeOf)).toBe(false)
    expect(canPlace(withChair, { kind: 'piece', name: 'Oak table', rot: 0 }, 0, 11, 10, sizeOf)).toBe(true)
  })

  it('does not permit a piece outside a room on an upper floor', () => {
    expect(canPlace(house, { kind: 'piece', name: 'Oak chair', rot: 0 }, 1, 30, 30, sizeOf)).toBe(false)
  })

  it('permits a room that touches a room, and not a room that overlaps or is 1 tile apart', () => {
    expect(canPlace(house, { kind: 'room', type: 'square', rot: 0 }, 0, 16, 8, sizeOf)).toBe(true)
    expect(canPlace(house, { kind: 'room', type: 'square', rot: 0 }, 0, 12, 8, sizeOf)).toBe(false)
    expect(canPlace(house, { kind: 'room', type: 'square', rot: 0 }, 0, 17, 8, sizeOf)).toBe(false)
    expect(canPlace(house, { kind: 'room', type: 'square', rot: 0 }, 0, 0, 0, sizeOf)).toBe(false)
  })
})
