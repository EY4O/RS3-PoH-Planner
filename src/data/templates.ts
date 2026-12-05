// Starter templates. Furniture names are real wiki names (a test checks them).
import { addPieces } from '../lib/ops'
import type { SizeOf } from '../lib/pieces'
import { emptyPlan, HOUSE_PORTAL, newId, PORTAL_SPOT, type Plan, type PlacedRoom, type Rotation } from '../lib/plan'

interface TemplateRoom {
  type: string
  label: string
  x: number
  y: number
  rot?: Rotation
  floor?: number
  stairs?: boolean
  furniture: [string, number][]
}

export interface Template {
  id: string
  name: string
  level: number
  about: string
  rooms: TemplateRoom[]
}

export const TEMPLATES: Template[] = [
  {
    id: 'starter',
    name: 'Budget starter',
    level: 40,
    about: 'Four square rooms: parlour, kitchen, bedroom and workshop. Cheap materials.',
    rooms: [
      { type: 'square', label: 'Parlour', x: 16, y: 16, furniture: [['Oak chair', 2], ['Oak table', 1], ['Wooden bookcase', 1], ['Stone fireplace', 1]] },
      { type: 'square', label: 'Kitchen', x: 24, y: 16, furniture: [['Wooden larder', 1], ['Steel range', 1], ['Wooden table', 1], ['Wooden shelves 1', 1]] },
      { type: 'square', label: 'Bedroom', x: 16, y: 24, furniture: [['Oak bed', 1], ['Oak drawers', 1], ['Shoe box', 1]] },
      { type: 'square', label: 'Workshop', x: 24, y: 24, furniture: [['Wooden workbench', 1], ['Repair bench', 1], ["Clockmaker's bench 1", 1]] },
    ],
  },
  {
    id: 'skilling',
    name: 'Skilling hub',
    level: 90,
    about: 'Workshop, kitchen and a potion lab around a long hallway.',
    rooms: [
      { type: 'hallway-long', label: 'Hall', x: 22, y: 12, furniture: [['Oak bookcase', 1]] },
      { type: 'square', label: 'Workshop', x: 14, y: 12, furniture: [['Steel framed workbench', 1], ['Armour repair stand', 1], ['Banner making stand', 1], ["Clockmaker's bench 1", 1]] },
      { type: 'square', label: 'Kitchen', x: 26, y: 12, furniture: [['Steel range', 1], ['Sink (furniture)', 1], ['Wooden larder', 1], ['Oak table', 1]] },
      { type: 'square', label: 'Potion lab', x: 14, y: 20, furniture: [['Basic potion cauldron', 1], ['Oak shelves 1', 1]] },
      { type: 'square', label: 'Garden room', x: 26, y: 20, furniture: [['Small fountain', 1]] },
    ],
  },
  {
    id: 'pvm',
    name: 'PvM hub',
    level: 99,
    about: 'Altar, portal nexus, combat dummy and storage, close to the entrance.',
    rooms: [
      { type: 'square', label: 'Chapel', x: 16, y: 16, furniture: [['Gilded altar', 1]] },
      { type: 'square', label: 'Portal chamber', x: 24, y: 16, furniture: [['Portal nexus', 1], ['Teak portal', 2], ['Basic jewellery box', 1]] },
      { type: 'square', label: 'Combat room', x: 16, y: 24, furniture: [['Combat dummy', 1]] },
      { type: 'square', label: 'Treasure room', x: 24, y: 24, furniture: [['Oak treasure chest', 1], ['Storage chest (furniture)', 1]] },
    ],
  },
]

export function buildTemplate(t: Template, sizeOf: SizeOf): Plan {
  let plan: Plan = { ...emptyPlan(), name: t.name, level: t.level }
  for (const tr of t.rooms) {
    const room: PlacedRoom = { id: newId(), type: tr.type, floor: tr.floor ?? 0, x: tr.x, y: tr.y, rot: tr.rot ?? 0, stairs: !!tr.stairs, floorStyle: 'wood', label: tr.label }
    plan = { ...plan, rooms: [...plan.rooms, room] }
    for (const [name, n] of tr.furniture) plan = addPieces(plan, name, room, n, sizeOf).plan
  }
  plan = { ...plan, pieces: [...plan.pieces, { id: newId(), name: HOUSE_PORTAL, floor: 0, ...PORTAL_SPOT, rot: 0, roomId: null }] }
  return plan
}
