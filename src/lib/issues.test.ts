import { describe, expect, it } from 'vitest'
import type { Footprint } from '../data/sizes'
import { planIssues } from './issues'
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
