// House templates. Each piece has a planned position: the layouts follow the function advice
// of the RuneScape Wiki house guide (Player-owned house/Guide):
// - House Teleport lands you at the house portal, so the things you use each trip are next to it.
// - Teleports are in one group, restores (altar, cauldrons) in one group, storage in one group.
// - The spirit tree must be outdoors, so the portal is outdoors too.
// A test builds each template and checks it against the game rules, the levels and the limits.
import { DEFAULT_FLOOR_STYLE } from './rooms'
import { emptyPlan, newId, type Piece, type PlacedRoom, type Plan, type Rotation, type WallKind } from '../lib/plan'

/** [furniture name, x, y, turn]. In a room: x and y count from the top-left tile of the room. In the garden: plot tiles. */
type Spot = [name: string, x: number, y: number, rot?: Rotation]

interface TemplateRoom {
  type: string
  label: string
  x: number
  y: number
  rot?: Rotation
  floorStyle?: string
  /** Doorway marks that are not open doorways: index of the mark -> window or wall. */
  walls?: Record<number, WallKind>
  pieces: Spot[]
}

export interface Template {
  id: string
  name: string
  /** Construction level that the template needs (rooms, floor styles and furniture). */
  level: number
  about: string
  rooms: TemplateRoom[]
  /** Outdoor pieces, with the house portal. */
  garden: Spot[]
}

// Door mark numbers of a Square room: 0 = top, 1 = bottom, 2 = left, 3 = right.
const TOP = 0
const BOTTOM = 1
const LEFT = 2
const RIGHT = 3

export const TEMPLATES: Template[] = [
  {
    id: 'starter',
    name: 'Starter home',
    level: 45,
    about: 'Low cost, four rooms. Kitchen with the tea boost, a workshop, a lectern and a small obelisk and combat dummy at the portal.',
    rooms: [
      {
        type: 'square',
        label: 'Parlour',
        x: 20,
        y: 16,
        pieces: [
          ['Clay fireplace', 0, 0],
          ['Oak bookcase', 6, 0],
          ['Oak lectern', 7, 0],
          ['Icon blue rug', 3, 3],
          ['Oak round table', 3, 3],
          ['Oak armchair', 2, 3],
          ['Oak armchair', 5, 4],
          ['Oak clock', 0, 7],
          ['Lumbridge painting (furniture)', 7, 6],
          ['Small fern', 7, 7],
        ],
      },
      {
        type: 'square',
        label: 'Kitchen',
        x: 12,
        y: 16,
        floorStyle: 'paving',
        walls: { [TOP]: 'window', [LEFT]: 'window' },
        pieces: [
          ['Steel range', 0, 0],
          ['Pump and drain sink', 1, 0],
          ['Oak larder', 5, 0],
          ['Oak shelves 2', 7, 0],
          ['Wooden table', 3, 3],
          ['Oak chair', 2, 3],
          ['Oak chair', 5, 4],
          ['Stool', 0, 7],
        ],
      },
      {
        type: 'square',
        label: 'Workshop',
        x: 28,
        y: 16,
        walls: { [TOP]: 'window', [RIGHT]: 'window' },
        pieces: [
          ['Wooden workbench', 0, 0],
          ['Crystal ball', 2, 0],
          ["Clockmaker's bench 4", 5, 0],
          ['Whetstone', 7, 1, 90],
          ['Helmet pluming stand', 7, 5, 90],
          ['Tool storage 4', 0, 7],
          ['Oak stool', 1, 1],
        ],
      },
      {
        type: 'square',
        label: 'Bedroom',
        x: 20,
        y: 8,
        walls: { [TOP]: 'wall', [LEFT]: 'window', [RIGHT]: 'window' },
        pieces: [
          ['Oak wardrobe', 0, 0],
          ['Oak drawers', 1, 0],
          ['Oak side table', 2, 0],
          ['Oak large bed', 3, 0],
          ['Oak side table', 5, 0],
          ['Oak magic wardrobe', 6, 0],
          ['Oak fancy dress box', 7, 0],
          ['Small blue rug', 3, 3],
          ['Oak mirror', 0, 6],
          ['Shoe box', 7, 7],
        ],
      },
    ],
    garden: [
      ['House portal (wood)', 23, 26],
      ['Light cobblestone path (straight)', 23, 24],
      ['Small obelisk (furniture)', 26, 26],
      ['Combat dummy', 21, 26],
      ['Oak pet house', 16, 26],
      ['Garden bench', 26, 24],
      ['Oak tree (furniture)', 13, 26],
      ['Oak tree (furniture)', 34, 26],
    ],
  },
  {
    id: 'prayer',
    name: 'Prayer and skilling',
    level: 75,
    about: 'A gilded altar with two burners one door from the portal, lecterns, crystal of power, a full workshop, kitchen and storage. Spirit tree in the garden.',
    rooms: [
      {
        type: 'square',
        label: 'Chapel',
        x: 20,
        y: 16,
        floorStyle: 'red-flagstone',
        pieces: [
          ['Gilded altar', 3, 2],
          ['Marble incense burners', 2, 2],
          ['Marble incense burners', 5, 2],
          ['Mahogany bench', 1, 5],
          ['Mahogany bench', 5, 5],
          ['Amulet of glory (furniture)', 0, 7],
          ['Cape of legends (furniture)', 7, 7],
          ['Steel torch', 0, 0],
          ['Steel torch', 7, 0],
        ],
      },
      {
        type: 'square',
        label: 'Study',
        x: 12,
        y: 16,
        floorStyle: 'teak',
        walls: { [LEFT]: 'window', [BOTTOM]: 'window' },
        pieces: [
          ['Mahogany eagle lectern', 0, 0],
          ['Mahogany demon lectern', 1, 0],
          ['Mahogany bookcase', 6, 0],
          ['Mahogany corner bookcase', 7, 0],
          ['Mahogany desk', 0, 2],
          ['Mahogany chair', 1, 2],
          ['Concentric rug', 3, 3],
          ['Teak armchair', 5, 5],
          ['King Arthur portrait', 0, 5],
          ['Crystal of power', 0, 7],
          ['Teak telescope', 4, 7],
        ],
      },
      {
        type: 'square',
        label: 'Workshop',
        x: 28,
        y: 16,
        floorStyle: 'grey-flagstone',
        walls: { [TOP]: 'wall', [RIGHT]: 'window' },
        pieces: [
          ['Reinforced steel framed workbench', 1, 0],
          ["Clockmaker's bench 4", 4, 0],
          ['Tool storage 5', 7, 0],
          ['Armour repair stand', 7, 1, 90],
          ['Whetstone', 7, 5, 90],
          ['Banner making stand', 0, 7],
          ['Helmet pluming stand', 5, 7],
          ['Combat dummy', 4, 4],
        ],
      },
      {
        type: 'square',
        label: 'Kitchen',
        x: 12,
        y: 8,
        floorStyle: 'paving',
        walls: { [TOP]: 'window', [LEFT]: 'window' },
        pieces: [
          ['Fancy range', 0, 0],
          ['Sink (furniture)', 2, 0],
          ['Teak larder', 5, 0],
          ['Teak shelves 3', 7, 0],
          ['Teak table', 3, 3],
          ['Teak chair', 2, 3],
          ['Teak chair', 5, 4],
          ['Bait barrel', 0, 7],
        ],
      },
      {
        type: 'square',
        label: 'Storage',
        x: 20,
        y: 8,
        walls: { [TOP]: 'wall', [RIGHT]: 'window' },
        pieces: [
          ['Teak armour case', 0, 0],
          ['Teak magic wardrobe', 1, 0],
          ['Teak cape store', 2, 0],
          ['Teak fancy dress box', 5, 0],
          ['Teak toy box', 6, 0],
          ['Teak treasure chest', 7, 0],
          ['Long red rug', 3, 3],
          ['Teak bed', 7, 5],
          ['Teak drawers', 7, 7],
        ],
      },
    ],
    garden: [
      ['House portal (teak)', 23, 26],
      ['Light cobblestone path (straight)', 23, 24],
      ['Small obelisk (furniture)', 26, 26],
      ['Mahogany portal', 20, 26],
      ['Mahogany portal', 20, 29],
      ['Spirit tree (furniture)', 28, 27],
      ['Mahogany pet house', 15, 26],
      ['Garden bench', 26, 24],
      ['Yew tree (furniture)', 12, 27],
      ['Yew tree (furniture)', 35, 26],
    ],
  },
  {
    id: 'pvm',
    name: 'Teleport and PvM hub',
    level: 95,
    about: 'Arrive at the portal with the altar of war, five cauldrons, spirit tree and fairy ring around you. The teleport hall with the nexus, seven portals and the jewellery box is one door away.',
    rooms: [
      {
        // Hallway (large) turned: 16 wide, 8 deep. Marks: 0 = right, 1 = left, 2 and 3 = top, 4 and 5 = bottom.
        type: 'hallway-large',
        label: 'Teleport hall',
        x: 16,
        y: 14,
        rot: 90,
        floorStyle: 'mahogany',
        pieces: [
          ['Master portal nexus', 7, 3],
          ['Marble portal', 0, 0],
          ['Marble portal', 5, 0],
          ['Marble portal', 7, 0],
          ['Marble portal', 9, 0],
          ['Seren teleport stone', 14, 0],
          ['Marble portal', 5, 6],
          ['Marble portal', 7, 6],
          ['Marble portal', 9, 6],
          ['Obelisk (furniture)', 0, 7],
          ['Mahogany gilded cape stand', 1, 7],
          ['Ornate jewellery box', 14, 7],
          ['Mahogany gilded cape stand', 15, 7],
        ],
      },
      {
        type: 'square',
        label: 'Armoury',
        x: 8,
        y: 14,
        floorStyle: 'grey-flagstone',
        walls: { [TOP]: 'wall', [LEFT]: 'window', [BOTTOM]: 'window' },
        pieces: [
          ['Mahogany gilded armour case', 0, 0],
          ['Mahogany gilded magic wardrobe', 1, 0],
          ['Mahogany gilded cape store', 2, 0],
          ['Mahogany fancy dress box', 5, 0],
          ['Mahogany toy box', 6, 0],
          ['Mahogany treasure chest', 7, 0],
          ['Armour repair stand', 0, 6, 90],
          ['Whetstone', 5, 7],
          ['Rune armour stand', 0, 2],
          ['Diamonds rug', 3, 3],
        ],
      },
      {
        type: 'square',
        label: 'Chapel',
        x: 32,
        y: 14,
        floorStyle: 'red-flagstone',
        walls: { [TOP]: 'wall', [RIGHT]: 'window', [BOTTOM]: 'window' },
        pieces: [
          ['Gilded altar', 3, 0],
          ['Marble incense burners', 2, 0],
          ['Marble incense burners', 5, 0],
          ['Mahogany bench', 1, 4],
          ['Mahogany bench', 5, 4],
          ['Mahogany bench', 1, 6],
          ['Mahogany bench', 5, 6],
        ],
      },
      {
        type: 'square',
        label: 'Kitchen and study',
        x: 16,
        y: 6,
        floorStyle: 'paving',
        walls: { [TOP]: 'window', [LEFT]: 'window' },
        pieces: [
          ['Fancy range', 0, 0],
          ['Sink (furniture)', 2, 0],
          ['Teak larder', 5, 0],
          ['Teak shelves 3', 7, 0],
          ['Mahogany eagle lectern', 0, 6],
          ['Mahogany demon lectern', 0, 7],
          ['Crystal of power', 1, 7],
          ['Mahogany bookcase', 6, 7],
          ['Mahogany round table', 3, 3],
          ['Mahogany chair', 2, 3],
          ['Mahogany chair', 5, 4],
        ],
      },
      {
        type: 'square',
        label: 'Pets and trophies',
        x: 24,
        y: 6,
        floorStyle: 'teak',
        walls: { [TOP]: 'window', [RIGHT]: 'window' },
        pieces: [
          ['Consecrated pet house', 0, 0],
          ['Mahogany telescope', 7, 0],
          ['Large marble pedestal', 5, 0],
          ['Large statue', 6, 7],
          ['Rune display case (elemental)', 1, 7],
          ['Rune display case (catalytic)', 2, 7],
          ['Large red tasseled rug', 3, 3],
          ['Mahogany armchair', 5, 5],
        ],
      },
    ],
    garden: [
      ['House portal (marble)', 19, 26],
      ['Light cobblestone path (straight)', 19, 22],
      ['Light cobblestone path (straight)', 19, 24],
      ['Light cobblestone path (straight)', 27, 22],
      ['Light cobblestone path (end)', 28, 24],
      ['Altar of war (furniture)', 22, 24],
      ['Combat dummy', 25, 24],
      ['Bubbling potion cauldron', 22, 27],
      ['Bubbling potion cauldron', 23, 27],
      ['Bubbling potion cauldron', 24, 27],
      ['Bubbling potion cauldron', 25, 27],
      ['Bubbling potion cauldron', 26, 27],
      ['Spirit tree (furniture)', 13, 24],
      ['Fairy ring (furniture)', 29, 26],
      ['Lamp post', 18, 29],
      ['Lamp post', 21, 29],
    ],
  },
  {
    id: 'endgame',
    name: 'Endgame house',
    level: 120,
    about: 'A great hall with the grandmaster nexus, the altar of war and five arcane cauldrons at the arrival door. Wings for the chapel, storage, kitchen, workshop, study and aquarium.',
    rooms: [
      {
        // Square (large): marks 0 and 1 = top, 2 and 3 = bottom, 4 and 5 = left, 6 and 7 = right.
        type: 'square-large',
        label: 'Great hall',
        x: 16,
        y: 12,
        floorStyle: 'mahogany',
        pieces: [
          ['Grandmaster portal nexus', 7, 7],
          ['Altar of war (furniture)', 6, 12],
          ['Arcane potion cauldron', 0, 15],
          ['Arcane potion cauldron', 1, 15],
          ['Arcane potion cauldron', 0, 14],
          ['Arcane potion cauldron', 0, 13],
          ['Arcane potion cauldron', 1, 13],
          ['Combat dummy', 9, 13],
          ['Ornate jewellery box', 7, 15],
          ['Mahogany gilded cape stand', 8, 15],
          ['Mahogany gilded cape stand', 9, 15],
          ['Fairy ring (furniture)', 13, 13],
          ['Seren teleport stone', 14, 9],
          ['Obelisk (furniture)', 15, 6],
          ['Marble portal', 6, 0],
          ['Marble portal', 8, 0],
          ['Marble portal', 0, 0],
          ['Marble portal', 14, 0],
          ['Marble portal', 0, 6],
          ['Marble portal', 0, 8],
          ['Marble portal', 14, 7],
          ['Large red tasseled rug', 4, 7],
          ['Large red tasseled rug', 10, 7],
        ],
      },
      {
        type: 'square',
        label: 'Chapel',
        x: 8,
        y: 20,
        floorStyle: 'red-flagstone',
        walls: { [LEFT]: 'window', [BOTTOM]: 'window' },
        pieces: [
          ['Gilded altar', 0, 3, 90],
          ['Marble incense burners', 0, 2],
          ['Marble incense burners', 0, 5],
          ['Eternal bench', 3, 1, 90],
          ['Eternal bench', 3, 5, 90],
          ['Eternal bench', 5, 1, 90],
          ['Eternal bench', 5, 5, 90],
        ],
      },
      {
        type: 'square',
        label: 'Storage',
        x: 8,
        y: 12,
        floorStyle: 'teak',
        walls: { [TOP]: 'window', [LEFT]: 'window' },
        pieces: [
          ['Eternal gilded armour case', 0, 0],
          ['Eternal gilded magic wardrobe', 1, 0],
          ['Magical cape store', 2, 0],
          ['Eternal fancy dress box', 5, 0],
          ['Eternal toy box', 6, 0],
          ['Eternal treasure chest', 7, 0],
          ['Armour repair stand', 0, 6, 90],
          ['Consecrated pet house', 5, 6],
          ['Red patterned rug', 3, 3],
        ],
      },
      {
        type: 'square',
        label: 'Workshop',
        x: 32,
        y: 20,
        floorStyle: 'grey-flagstone',
        walls: { [RIGHT]: 'window', [BOTTOM]: 'window' },
        pieces: [
          ['Reinforced steel framed workbench', 1, 0],
          ["Clockmaker's bench 4", 5, 0],
          ['Tool storage 5', 7, 1],
          ['Whetstone', 7, 5, 90],
          ['Banner making stand', 0, 5, 90],
          ['Helmet pluming stand', 1, 7],
          ['Crystal of power', 5, 7],
          ['Mahogany telescope', 4, 7],
        ],
      },
      {
        type: 'square',
        label: 'Kitchen',
        x: 32,
        y: 12,
        floorStyle: 'paving',
        walls: { [TOP]: 'window', [RIGHT]: 'window' },
        pieces: [
          ['Fancy range', 0, 0],
          ['Gold sink', 2, 0],
          ['Teak larder', 5, 0],
          ['Teak shelves 3', 7, 0],
          ['Eternal round table', 3, 3],
          ['Eternal chair', 2, 3],
          ['Eternal chair', 5, 4],
          ['Bait barrel', 7, 7],
        ],
      },
      {
        type: 'square',
        label: 'Study',
        x: 16,
        y: 4,
        floorStyle: 'teak',
        walls: { [TOP]: 'window', [LEFT]: 'window' },
        pieces: [
          ['Mahogany eagle lectern', 0, 0],
          ['Mahogany demon lectern', 1, 0],
          ['Eternal bookcase', 6, 0],
          ['Eternal corner bookcase', 7, 0],
          ['Eternal desk', 0, 2],
          ['Eternal chair', 1, 2],
          ['Large blue patterned rug', 3, 3],
          ['Eternal armchair', 5, 5],
          ['Large map (furniture)', 0, 5],
          ['Eternal clock', 0, 7],
        ],
      },
      {
        type: 'square',
        label: 'Aquarium',
        x: 24,
        y: 4,
        floorStyle: 'grey-flagstone',
        walls: { [TOP]: 'window', [RIGHT]: 'window' },
        pieces: [
          ['Bathysphere', 0, 0],
          ['Salvage hunter diving suit', 5, 0],
          ['Boutique prawnbroker', 7, 0],
          ['Large statue', 7, 7],
          ['Eternal bench', 5, 7],
        ],
      },
    ],
    garden: [
      ['House portal (marble)', 19, 31],
      ['Light cobblestone path (straight)', 19, 28],
      ['Light cobblestone path (end)', 20, 30, 180],
      ['Spirit tree (furniture)', 13, 30],
      ['Posh fountain', 23, 31],
      ['Light cobblestone path (straight)', 27, 28],
      ['Garden bench', 26, 31],
      ['Magic tree (furniture)', 31, 31],
      ['Magic tree (furniture)', 10, 31],
      ['Lamp post', 18, 30],
      ['Lamp post', 21, 30],
    ],
  },
]

/** Make a plan from a template. */
export function buildTemplate(t: Template): Plan {
  const rooms: PlacedRoom[] = []
  const pieces: Piece[] = []
  for (const tr of t.rooms) {
    const room: PlacedRoom = { id: newId(), type: tr.type, floor: 0, x: tr.x, y: tr.y, rot: tr.rot ?? 0, stairs: false, floorStyle: tr.floorStyle ?? DEFAULT_FLOOR_STYLE, label: tr.label, walls: tr.walls }
    rooms.push(room)
    for (const [name, x, y, rot] of tr.pieces) pieces.push({ id: newId(), name, floor: 0, x: tr.x + x, y: tr.y + y, rot: rot ?? 0, roomId: room.id })
  }
  for (const [name, x, y, rot] of t.garden) pieces.push({ id: newId(), name, floor: 0, x, y, rot: rot ?? 0, roomId: null })
  return { ...emptyPlan(), name: t.name, level: t.level, rooms, pieces }
}
