import { describe, expect, it } from 'vitest'
import { decodeShare, encodeShare } from './share'
import { emptyPlan, encodePlan, type Plan } from './plan'

const plan: Plan = {
  ...emptyPlan(),
  name: 'Shared house',
  level: 80,
  rooms: [{ id: 'room-a', type: 'square', floor: 0, x: 8, y: 8, rot: 90, stairs: false, floorStyle: 'wood', label: 'Hall' }],
  pieces: [{ id: 'piece-a', name: 'Oak table', floor: 0, x: 9, y: 9, rot: 0, roomId: 'room-a' }],
  sizes: { 'Oak table': [3, 4] },
  have: { Plank: 50 },
}

describe('share links', () => {
  it('starts with z. and round trips the plan', async () => {
    const s = await encodeShare(plan)
    expect(s.startsWith('z.')).toBe(true)
    const back = await decodeShare(s)
    expect(back?.name).toBe('Shared house')
    expect(back?.level).toBe(80)
    expect(back?.rooms).toEqual(plan.rooms)
    expect(back?.pieces).toEqual(plan.pieces)
  })

  it('drops the have counts but keeps custom sizes', async () => {
    const back = await decodeShare(await encodeShare(plan))
    expect(back?.have).toEqual({})
    expect(back?.sizes).toEqual({ 'Oak table': [3, 4] })
  })

  it('is URL safe', async () => {
    expect(await encodeShare(plan)).toMatch(/^z\.[A-Za-z0-9_-]+$/)
  })

  it('gives null for a bad z. string', async () => {
    expect(await decodeShare('z.@@@not-base64@@@')).toBeNull()
    expect(await decodeShare('z.AAAA')).toBeNull()
    expect(await decodeShare('z.')).toBeNull()
  })

  it('still opens an old-format link made with encodePlan', async () => {
    const back = await decodeShare(encodePlan(plan))
    expect(back?.name).toBe('Shared house')
    expect(back?.rooms).toHaveLength(1)
    // Old links carried the have counts.
    expect(back?.have).toEqual({ Plank: 50 })
  })

  it('gives null for garbage that is not a link at all', async () => {
    expect(await decodeShare('hello world')).toBeNull()
  })
})
