import { describe, expect, it } from 'vitest'
import { parseBucketRows, parseGePrices, rowToFurniture, type FurnitureRow } from '../data/wiki'
import { decodePlan, emptyPlan, encodePlan, placementIssues, sanitizePlan, shoppingList, type Piece, type PlacedRoom, type Plan } from './plan'

const rows: FurnitureRow[] = [
  ['Oak chair', 'Furnishings', 'Chairs', 15, 120, null, [['Oak plank', 2]]],
  ['Gold sink', 'Functional', 'Water Source', 115, 10067, null, [['Gold bar', 15], ['Coins', 100000000]]],
  ['Basic jewellery box', 'Teleports', 'Teleport Portals', 81, 861, null, [['Mahogany plank', 3], ['Ring of respawn (new)', 3]]],
  ['Fancy jewellery box', 'Teleports', 'Teleport Portals', 86, 1577, null, [['Basic jewellery box', 1], ['Mahogany plank', 2]]],
  ['Guthix altar', 'Functional', 'Altars', 105, 5899, 'Furniture plans: Guthix altar', [['Triskelion', 4], ['Magic stone', 3]]],
]
const furn = new Map(rows.map(rowToFurniture).map((f) => [f.name, f]))
const prices = { 'Oak plank': 800, 'Gold bar': 2000, 'Mahogany plank': 1000, 'Ring of respawn (new)': 10000, 'Magic stone': 1_000_000 }

type TestRoom = Partial<PlacedRoom> & { furniture?: Record<string, number> }
const room = ({ furniture, ...p }: TestRoom): PlacedRoom & { furniture?: Record<string, number> } => ({ id: Math.random().toString(36).slice(2), type: 'square', floor: 0, x: 0, y: 0, rot: 0, stairs: false, floorStyle: 'wood', ...p, furniture })
/** Rooms may carry furniture counts; they become pieces at the room corner. */
const plan = (rooms: ReturnType<typeof room>[], level = 99): Plan => {
  const pieces: Piece[] = []
  for (const r of rooms) for (const [name, n] of Object.entries(r.furniture ?? {})) for (let i = 0; i < n; i++) pieces.push({ id: `${r.id}-${name}-${i}`, name, floor: r.floor, x: r.x, y: r.y, rot: 0, roomId: r.id })
  return { ...emptyPlan(), level, rooms: rooms.map(({ furniture: _f, ...r }) => r), pieces }
}

describe('shoppingList', () => {
  it('adds room coins, doubles them for stairs and adds floor styles', () => {
    const l = shoppingList(plan([room({ stairs: true }), room({ x: 8, type: 'hallway', floorStyle: 'teak' })]), furn, prices)
    expect(l.roomCoins).toBe(2_000 + 5_000)
    expect(l.floorStyleCoins).toBe(10_000)
    expect(l.requirements.some((r) => r.reason === 'Stairs' && r.level === 30)).toBe(true)
  })

  it('counts materials, GE totals and coins in recipes', () => {
    const l = shoppingList(plan([room({ furniture: { 'Oak chair': 4, 'Gold sink': 1 } })]), furn, prices)
    expect(l.materials.find((m) => m.name === 'Oak plank')).toMatchObject({ qty: 8, total: 6400 })
    expect(l.furnitureCoins).toBe(100_000_000)
    expect(l.materialGeTotal).toBe(6400 + 30000)
    expect(l.totalGold).toBe(1000 + 6400 + 30000 + 100_000_000)
    expect(l.highestLevel).toBe(115)
    expect(l.xp).toBe(4 * 120 + 10067)
  })

  it('expands furniture made from other furniture', () => {
    const l = shoppingList(plan([room({ furniture: { 'Fancy jewellery box': 2 } })]), furn, prices)
    expect(l.subBuilds).toEqual([{ name: 'Basic jewellery box', qty: 2 }])
    expect(l.materials.find((m) => m.name === 'Mahogany plank')?.qty).toBe(2 * 2 + 2 * 3)
    expect(l.xp).toBe(2 * 1577 + 2 * 861)
  })

  it('lists plans and items with no GE price apart', () => {
    const l = shoppingList(plan([room({ furniture: { 'Guthix altar': 1 } })]), furn, prices)
    expect(l.plans).toEqual([{ furniture: 'Guthix altar', plans: 'Furniture plans: Guthix altar', price: null }])
    expect(l.noPrice.map((m) => m.name)).toEqual(['Triskelion'])
  })

  it('needs the right level for room and furniture counts', () => {
    const rooms = Array.from({ length: 11 }, (_, i) => room({ x: (i % 4) * 10, y: Math.floor(i / 4) * 10 }))
    const l = shoppingList(plan(rooms), furn, prices)
    expect(l.requirements.find((r) => r.reason.includes('room limit'))?.level).toBe(60)
  })
})

describe('placementIssues', () => {
  // Rooms in these tests count from (8, 8), in the working area of the plot.
  const at = (p: TestRoom = {}) => room({ ...p, x: 8 + (p.x ?? 0), y: 8 + (p.y ?? 0) })

  it('keeps rooms off the border tiles of the plot (west 1, north 2, east 2, south 1)', () => {
    const msgs = (x: number, y: number) => placementIssues(plan([room({ x, y })])).map((i) => i.message)
    // A Square is 8×8. The working area is x 1..45 and y 2..46.
    expect(msgs(1, 2)).toEqual([])
    expect(msgs(38, 39)).toEqual([])
    expect(msgs(0, 10)[0]).toMatch(/border tiles/)
    expect(msgs(10, 1)[0]).toMatch(/border tiles/)
    expect(msgs(39, 10)[0]).toMatch(/border tiles/)
    expect(msgs(10, 40)[0]).toMatch(/border tiles/)
  })

  it('allows adjoining rooms and flags overlap and small gaps', () => {
    expect(placementIssues(plan([at({}), at({ x: 8 })]))).toEqual([])
    expect(placementIssues(plan([at({}), at({ x: 10 })]))).toEqual([])
    expect(placementIssues(plan([at({}), at({ x: 4 })]))[0].message).toMatch(/overlaps/)
    expect(placementIssues(plan([at({}), at({ x: 9 })]))[0].message).toMatch(/1 tile apart/)
    // Rooms that touch only at a corner (as in a 2×2 block of rooms) are allowed.
    expect(placementIssues(plan([at({}), at({ x: 8, y: 8 })]))).toEqual([])
    expect(placementIssues(plan([at({}), at({ x: 9, y: 8 })]))[0].ids).toHaveLength(2)
    expect(placementIssues(plan([at({ x: 44 })]))[0].message).toMatch(/outside/)
  })

  it('needs stairs below upper floors and same type on the second floor', () => {
    expect(placementIssues(plan([at({}), at({ floor: 1 })])).some((i) => /no room on the ground floor has stairs/.test(i.message))).toBe(true)
    const ok = plan([at({ stairs: true }), at({ floor: 1, stairs: true }), at({ floor: 2 })])
    expect(placementIssues(ok).filter((i) => i.severity === 'error')).toEqual([])
    const bad = plan([at({ stairs: true }), at({ floor: 1, stairs: true }), at({ floor: 2, type: 'cross' })])
    expect(placementIssues(bad).some((i) => /same room type/.test(i.message))).toBe(true)
  })

  it('rotates hallways', () => {
    expect(placementIssues(plan([at({ type: 'hallway', rot: 90 }), at({ x: 8 })]))).toEqual([])
    expect(placementIssues(plan([at({ type: 'hallway', rot: 0 }), at({ x: 4 })]))).toEqual([])
  })
})

describe('share links and wiki parsing', () => {
  it('turns version 1 furniture counts into pieces', () => {
    const p = sanitizePlan({ version: 1, name: 'x', level: 50, rooms: [{ id: 'a', type: 'square', x: 4, y: 4, furniture: { 'Oak chair': 2 } }] })!
    expect(p.version).toBe(2)
    expect(p.pieces).toHaveLength(2)
    expect(p.pieces[0]).toMatchObject({ name: 'Oak chair', roomId: 'a', x: 4, y: 4, floor: 0 })
  })

  it('round-trips a plan', () => {
    const p = plan([room({ label: 'Kitchen é', furniture: { 'Oak chair': 2 } })], 75)
    expect(decodePlan(encodePlan(p))).toEqual(p)
    expect(decodePlan('not-valid')).toBeNull()
  })

  it('parses Bucket API rows and GE price data', () => {
    const f = parseBucketRows([
      {
        'furniture.page_name': 'Oak table',
        'furniture.category': 'Furnishings',
        'furniture.subcategory': 'Tables',
        'recipe.production_json': JSON.stringify({ materials: [{ name: 'Oak plank', quantity: '4' }], skills: [{ name: 'Construction', level: '32', experience: '240' }] }),
      },
      { 'furniture.page_name': 'Oak table', 'furniture.category': 'Furnishings' },
      { 'furniture.page_name': 'Diorama', 'furniture.plans': 'Some plans' },
    ])
    expect(f).toEqual([
      { name: 'Diorama', category: 'Misc', subcategory: '', level: null, xp: null, plans: 'Some plans', materials: [] },
      { name: 'Oak table', category: 'Furnishings', subcategory: 'Tables', level: 32, xp: 240, plans: null, materials: [{ name: 'Oak plank', qty: 4 }] },
    ])
    expect(parseGePrices({ '%LAST_UPDATE%': 5, '%LAST_UPDATE_F%': 'x', Logs: 10 })).toEqual({ updated: 5, prices: { Logs: 10 } })
  })
})
