import { describe, expect, it } from 'vitest'
import { TEMPLATES, buildTemplate } from '../data/templates'
import { FLOOR_STYLE_BY_ID, FURNITURE_LIMITS, ROOM_BY_ID, ROOM_LIMITS, limitForLevel } from '../data/rooms'
import { estimateFootprint, type ExactSize, type Footprint } from '../data/sizes'
import { rowToFurniture, type FurnitureFile } from '../data/wiki'
import furnJson from '../../public/data/furniture.json'
import sizesJson from '../../public/data/sizes.json'
import { deleteSelection, duplicateSelection, moveSelection, rotateSelection, scopePlan } from './ops'
import { makeSizeOf, pieceIssues, pieceRect } from './pieces'
import { emptyPlan, overlaps, placementIssues, roomRect, shoppingList, starterPlan, type Piece, type PlacedRoom, type Plan } from './plan'
import { decodeShare, encodeShare } from './share'
import { roomDoors, wallIssues } from './walls'
import { historyReducer, type HistoryState } from '../state/history'

const room = (p: Partial<PlacedRoom>): PlacedRoom => ({ id: 'r1', type: 'square', floor: 0, x: 8, y: 8, rot: 0, stairs: false, floorStyle: 'wood', ...p })
const piece = (p: Partial<Piece>): Piece => ({ id: 'p1', name: 'Oak table', floor: 0, x: 8, y: 8, rot: 0, roomId: 'r1', ...p })
const sizes: Record<string, Footprint> = { 'Oak table': { w: 2, h: 2, overlay: false, wall: false, source: 'estimate' }, 'Oak bed': { w: 2, h: 3, overlay: false, wall: false, source: 'estimate' } }
const sizeOf = (n: string) => sizes[n] ?? { w: 1, h: 1, overlay: false, wall: false, source: 'estimate' as const }
const plan = (rooms: PlacedRoom[], pieces: Piece[] = []): Plan => ({ ...emptyPlan(), rooms, pieces })

const furnFile = furnJson as unknown as FurnitureFile
const furniture = furnFile.items.map(rowToFurniture)
const byName = new Map(furniture.map((f) => [f.name, f]))

describe('moving', () => {
  it('moves a room with its furniture and the rooms stacked on top', () => {
    const p = plan([room({ stairs: true }), room({ id: 'r2', floor: 1 })], [piece({}), piece({ id: 'p2', floor: 1, roomId: 'r2' })])
    const out = moveSelection(p, new Set(['r1']), 3, 1, sizeOf)
    expect(out.rooms.map((r) => [r.x, r.y])).toEqual([[11, 9], [11, 9]])
    expect(out.pieces.map((q) => [q.x, q.y])).toEqual([[11, 9], [11, 9]])
  })
  it('puts a garden piece into a room that moves over it', () => {
    const p = plan([room({})], [piece({ id: 'g', x: 20, y: 8, roomId: null })])
    const out = moveSelection(p, new Set(['r1']), 10, 0, sizeOf)
    expect(out.pieces[0].roomId).toBe('r1')
  })
  it('gives a moved piece its new room', () => {
    const p = plan([room({}), room({ id: 'r2', x: 16 })], [piece({})])
    expect(moveSelection(p, new Set(['p1']), 8, 0, sizeOf).pieces[0].roomId).toBe('r2')
    expect(moveSelection(p, new Set(['p1']), 0, 20, sizeOf).pieces[0].roomId).toBe(null)
  })
})

describe('rotate, delete, duplicate', () => {
  it('turns a room with its furniture (room panel and R key use the same code)', () => {
    const p = plan([room({ type: 'hallway' })], [piece({ x: 8, y: 8 })])
    const out = rotateSelection(p, new Set(['r1']), sizeOf)
    expect(out.rooms[0].rot).toBe(90)
    expect(out.pieces[0].rot).toBe(90)
    expect(out.pieces[0].x).not.toBe(8)
  })
  it('deletes a room and its furniture', () => {
    const out = deleteSelection(plan([room({})], [piece({}), piece({ id: 'g', roomId: null, x: 30 })]), new Set(['r1']))
    expect(out.rooms).toEqual([])
    expect(out.pieces.map((q) => q.id)).toEqual(['g'])
  })
  it('puts a copy of a room in a free place', () => {
    const p = plan([room({})], [piece({})])
    const res = duplicateSelection(p, new Set(['r1']), sizeOf)
    expect(res.plan.rooms).toHaveLength(2)
    expect(overlaps(roomRect(res.plan.rooms[0]), roomRect(res.plan.rooms[1]))).toBe(false)
    expect(placementIssues(res.plan)).toEqual([])
    expect(res.plan.pieces[1].roomId).toBe(res.ids[0])
  })
  it('puts a copy of a piece on free tiles', () => {
    const p = plan([room({})], [piece({})])
    const res = duplicateSelection(p, new Set(['p1']), sizeOf)
    const [a, b] = res.plan.pieces
    expect(overlaps(pieceRect(a, sizeOf), pieceRect(b, sizeOf))).toBe(false)
  })
})

describe('cost scope', () => {
  it('includes sub-builds and plans for one room', () => {
    const p = plan([room({}), room({ id: 'r2', x: 16 })], [piece({ name: 'Fancy jewellery box' }), piece({ id: 'x', name: 'Oak chair', roomId: 'r2', x: 16 })])
    const one = shoppingList(scopePlan(p, { kind: 'room', id: 'r1' }), byName, {})
    expect(one.roomCount).toBe(1)
    expect(one.subBuilds.map((s) => s.name)).toContain('Basic jewellery box')
  })
})

describe('doorways and walls', () => {
  it('places door marks after rotation', () => {
    const d = roomDoors(room({ type: 'end-rounded', rot: 90 }))
    // The only door is on the bottom edge at 0°; at 90° it is on the left edge.
    expect(d).toEqual([{ roomId: 'r1', index: 0, x: 8, y: 12, o: 'v', kind: 'door' }])
  })
  it('flags a closed doorway on one side only and an upper-floor door to the outside', () => {
    const a = room({})
    const b = room({ id: 'r2', x: 16 })
    expect(wallIssues(plan([a, b]), sizeOf)).toEqual([])
    const closed = wallIssues(plan([a, { ...b, walls: { 2: 'wall' } }]), sizeOf)
    expect(closed.some((i) => i.severity === 'error')).toBe(true)
    const up = wallIssues(plan([room({ floor: 1 })]), sizeOf)
    expect(up[0].message).toMatch(/lead outside/)
  })
  it('warns when furniture blocks a doorway', () => {
    const issues = wallIssues(plan([room({})], [piece({ x: 11, y: 8 })]), sizeOf)
    expect(issues[0].message).toMatch(/blocks a doorway/)
  })
})

describe('templates', () => {
  // Templates are checked with the exact sizes and placement kinds from the game data.
  const so = makeSizeOf(byName, (sizesJson as unknown as { sizes: Record<string, ExactSize> }).sizes, {})
  for (const t of TEMPLATES) {
    it(`${t.name}: follows the game rules, the level and the limits`, () => {
      const p = buildTemplate(t)
      for (const q of p.pieces) {
        const f = byName.get(q.name)
        expect(f, q.name).toBeDefined()
        expect(f!.level ?? 0, q.name).toBeLessThanOrEqual(t.level)
      }
      for (const r of p.rooms) {
        expect(ROOM_BY_ID[r.type].level, r.type).toBeLessThanOrEqual(t.level)
        expect(FLOOR_STYLE_BY_ID[r.floorStyle].level, r.floorStyle).toBeLessThanOrEqual(t.level)
      }
      expect(p.rooms.length).toBeLessThanOrEqual(limitForLevel(ROOM_LIMITS, t.level))
      expect(p.pieces.length).toBeLessThanOrEqual(limitForLevel(FURNITURE_LIMITS, t.level))
      // No errors and no warnings: nothing overlaps, sticks out, blocks a doorway or has a closed-off room.
      expect([...placementIssues(p), ...pieceIssues(p, so), ...wallIssues(p, so)].map((i) => i.message)).toEqual([])
      expect(p.pieces.filter((q) => q.name.startsWith('House portal')).length).toBe(1)
    })
  }
})

describe('sizes', () => {
  it('reads N-tile names and does not take "Orange" for a range', () => {
    expect(estimateFootprint({ name: 'Dark stone wall (4-tile)', category: 'Garden', subcategory: '' }).w).toBe(4)
    expect(estimateFootprint({ name: 'Orange candles (2 candles)', category: 'Decor', subcategory: '' }).w).toBe(1)
    expect(estimateFootprint({ name: 'Steel range', category: 'Functional', subcategory: '' }).w).toBe(2)
  })
})

describe('share links', () => {
  it('round-trip a plan and stay short', async () => {
    const p = { ...plan([room({})], [piece({})]), have: { Plank: 5 } }
    const s = await encodeShare(p)
    expect(s.startsWith('z.')).toBe(true)
    const back = await decodeShare(s)
    expect(back?.rooms[0].x).toBe(8)
    expect(back?.have).toEqual({})
  })
})

describe('undo history', () => {
  it('stores a drag as one step and can cancel it', () => {
    let s: HistoryState<number> = { past: [], present: 0, future: [], base: null }
    for (const v of [1, 2, 3]) s = historyReducer(s, { type: 'apply', fn: () => v, transient: true })
    s = historyReducer(s, { type: 'commit' })
    expect(s.past).toEqual([0])
    s = historyReducer(s, { type: 'apply', fn: () => 9, transient: true })
    s = historyReducer(s, { type: 'cancel' })
    expect(s.present).toBe(3)
    s = historyReducer(s, { type: 'undo' })
    expect(s.present).toBe(0)
    s = historyReducer(s, { type: 'redo' })
    expect(s.present).toBe(3)
  })
})

describe('starter plan', () => {
  it('is one Square in the middle and the house portal below it, with no issues', () => {
    const p = starterPlan()
    expect(p.rooms.map((r) => [r.type, r.x, r.y])).toEqual([['square', 20, 16]])
    expect(p.pieces.map((q) => [q.name, q.x, q.y, q.roomId])).toEqual([['House portal (wood)', 23, 35, null]])
    expect(byName.has('House portal (wood)')).toBe(true)
    const so = makeSizeOf(byName, {}, {})
    expect([...placementIssues(p), ...wallIssues(p, so)]).toEqual([])
  })
})
