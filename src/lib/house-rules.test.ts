import { describe, expect, it } from 'vitest'
import { ROOM_BY_ID, ROOM_TYPES } from '../data/rooms'
import type { Furniture } from '../data/wiki'
import { fitAtDoorway, isJoined, joinDoorways, roomsForDoorway } from './doors'
import { placeRoom } from './ops'
import { makeSizeOf } from './pieces'
import { addStairs, emptyPlan, placementIssues, roomCosts, sanitizePlan, shoppingList, type Plan, type PlacedRoom } from './plan'
import { canWalk, stairsAt, walkStart } from './walk'
import { roomDoors } from './walls'

const sizeOf = makeSizeOf(new Map(), {}, {})
const room = (id: string, p: Partial<PlacedRoom> = {}): PlacedRoom => ({ id, type: 'square', floor: 0, x: 16, y: 16, rot: 0, stairs: false, floorStyle: 'wood', ...p })
const plan = (rooms: PlacedRoom[], p: Partial<Plan> = {}): Plan => ({ ...emptyPlan(), rooms, ...p })
const square = ROOM_BY_ID.square.price

describe('stairs', () => {
  it('make the same room on the floor above, with no open doorway', () => {
    const p = addStairs(plan([room('a')]), 'a')
    expect(p.rooms).toHaveLength(2)
    const up = p.rooms[1]
    expect([up.type, up.floor, up.x, up.y, up.stairs]).toEqual(['square', 1, 16, 16, false])
    expect(roomDoors(up).every((d) => d.kind === 'window')).toBe(true)
    expect(placementIssues(p).filter((i) => i.severity === 'error')).toEqual([])
  })

  it('do not make a second room when one is there already, and not on the top floor', () => {
    const two = plan([room('a'), room('b', { floor: 1 })])
    expect(addStairs(two, 'a').rooms).toHaveLength(2)
    const top = plan([room('a', { floor: 2 })])
    expect(addStairs(top, 'a')).toBe(top)
  })

  it('cost the room two times in total, not three times', () => {
    const p = addStairs(plan([room('a')]), 'a')
    const cost = roomCosts(p)
    expect(cost.get('a')).toBe(square * 2)
    expect(cost.get(p.rooms[1].id)).toBe(0)
    // Without a room above (an older plan), the cost is also two times.
    expect(roomCosts(plan([room('a', { stairs: true })])).get('a')).toBe(square * 2)
  })

  it('are made by placeRoom when the player asks for them', () => {
    expect(placeRoom(emptyPlan(), 'square', 0, 16, 16, 0, sizeOf, true).plan.rooms).toHaveLength(2)
    expect(placeRoom(emptyPlan(), 'square', 0, 16, 16, 0, sizeOf).plan.rooms).toHaveLength(1)
  })
})

describe('doorways', () => {
  it('find a legal place for each room type that they offer', () => {
    const p = plan([room('a', { x: 20, y: 20 })])
    for (let i = 0; i < 4; i++) {
      const fits = roomsForDoorway(p, p.rooms[0], i)
      expect(Object.keys(fits).length).toBeGreaterThan(ROOM_TYPES.length / 2)
      for (const [type, at] of Object.entries(fits)) {
        const next = plan([...p.rooms, room('n', { type, ...at })])
        expect(isJoined(next, next.rooms[0], i), type).toBe(true)
        expect(placementIssues(next).filter((x) => x.severity === 'error'), type).toEqual([])
      }
    }
  })

  it('offer no room where there is no space', () => {
    const p = plan([room('a', { x: 20, y: 20 }), room('b', { x: 28, y: 20 })])
    const east = roomDoors(p.rooms[0]).find((d) => d.o === 'v' && d.x === 28)!
    expect(fitAtDoorway(p, p.rooms[0], east.index, 'square')).toBeNull()
  })

  it('open on both sides when two rooms meet', () => {
    const shut = { 0: 'wall', 1: 'wall', 2: 'wall', 3: 'wall' } as const
    const p = joinDoorways(plan([room('a', { x: 20, y: 20, walls: shut }), room('b', { x: 28, y: 20 })]), new Set(['b']))
    const doors = roomDoors(p.rooms[0])
    expect(doors.filter((d) => d.kind === 'door')).toHaveLength(1)
    expect(doors.find((d) => d.kind === 'door')!.x).toBe(28)
  })

  it('that lead outside on an upper floor become windows', () => {
    const p = joinDoorways(plan([room('a', { stairs: true }), room('b', { floor: 1 })]), new Set(['b']))
    expect(roomDoors(p.rooms[1]).map((d) => d.kind)).toEqual(['window', 'window', 'window', 'window'])
    expect(roomDoors(p.rooms[0]).every((d) => d.kind === 'door')).toBe(true)
  })
})

describe('walk', () => {
  const p = addStairs(plan([room('a', { walls: { 0: 'wall' } })]), 'a')
  const doors = roomDoors(p.rooms[0])
  it('goes through an open doorway and not through a wall', () => {
    for (const d of doors) {
      const [dx, dy] = d.o === 'h' ? [0, d.y > 18 ? 1 : -1] : [d.x > 18 ? 1 : -1, 0]
      const from = [d.x - dx * 0.35, d.y - dy * 0.35]
      expect(canWalk(p, 0, from[0], from[1], from[0] + dx * 0.1, from[1] + dy * 0.1)).toBe(d.index !== 0)
    }
    // A wall with no doorway, near a corner.
    expect(canWalk(p, 0, 16.4, 17, 16.25, 17)).toBe(false)
  })
  it('uses the stairs up and down', () => {
    expect(stairsAt(p, 0, 20, 21)).toEqual({ up: true, down: false })
    expect(stairsAt(p, 1, 20, 21)).toEqual({ up: false, down: true })
    expect(stairsAt(p, 0, 17, 17).up).toBe(false)
  })
  it('starts in the selected room, or outside in front of the house', () => {
    expect(walkStart(p, new Set(['a']), 0).y).toBeGreaterThan(16)
    expect(walkStart(p, new Set(['a']), 0).y).toBeLessThan(24)
    expect(walkStart(p, new Set(), 0).y).toBeGreaterThan(24)
  })
})

describe('furniture that is built, and the house style', () => {
  const f = { name: 'Oak chair', page: 'Oak chair', category: 'Furnishings', subcategory: 'Chairs', level: 19, xp: 100, materials: [{ name: 'Oak plank', qty: 2 }], plans: null } as unknown as Furniture
  const by = new Map([[f.name, f]])
  const three = plan([room('a')], { pieces: [1, 2, 3].map((i) => ({ id: `q${i}`, name: f.name, floor: 0, x: 17 + i, y: 18, rot: 0, roomId: 'a' })) })
  it('takes built pieces off the materials', () => {
    expect(shoppingList(three, by, { 'Oak plank': 10 }).materialGeTotal).toBe(60)
    expect(shoppingList({ ...three, owned: { [f.name]: 2 } }, by, { 'Oak plank': 10 }).materialGeTotal).toBe(20)
    expect(shoppingList({ ...three, owned: { [f.name]: 9 } }, by, { 'Oak plank': 10 }).materialGeTotal).toBe(0)
  })
  it('counts the house style one time, for the whole house', () => {
    const p = { ...three, style: 'fancy-stone' }
    expect(shoppingList(p, by, {}).houseStyleCoins).toBe(25_000)
    expect(shoppingList(p, by, {}, p).houseStyleCoins).toBe(0)
  })
  it('keeps good values and drops bad ones when a file is read', () => {
    const p = sanitizePlan({ ...three, style: 'castle', owned: { 'Oak chair': 2, bad: -4, worse: 'x' } })!
    expect(p.style).toBe('basic-wood')
    expect(p.owned).toEqual({ 'Oak chair': 2 })
    expect(sanitizePlan({ ...three, style: 'gothic-manor' })!.style).toBe('gothic-manor')
    // An older plan has neither.
    const { style: _s, owned: _o, ...old } = three
    expect(sanitizePlan(old)!.owned).toEqual({})
  })
})
