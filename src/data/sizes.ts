// Furniture footprints in game tiles.
// The RuneScape Wiki has no furniture sizes, so these are ESTIMATES from the furniture
// type and name. Players can change the size of any piece in the app, and exact sizes
// (for example from the game cache) can go in public/data/sizes.json to replace them.

import type { Furniture } from './wiki'

export interface Footprint {
  w: number
  h: number
  /** Floor cover (rugs, paths, grass): other furniture can go on top. */
  overlay: boolean
  /** Goes on a wall (paintings, shelves): does not block the floor. */
  wall: boolean
  /** Where the size comes from. */
  source: 'estimate' | 'exact' | 'custom'
}

/**
 * A row of public/data/sizes.json: width, depth and (if the game data is clear) the placement
 * kind: 0 = normal, 1 = on a wall, 2 = floor cover.
 */
export type ExactSize = [number, number, (0 | 1 | 2)?]

type Rule = [RegExp, number, number]

/** Name rules come first; the first match wins. */
const NAME_RULES: Rule[] = [
  [/small table|side table|bedside table/i, 1, 1],
  [/large pedestal/i, 2, 2],
  [/pedestal/i, 1, 1],
  [/large bed/i, 3, 3],
  [/\bbed\b/i, 2, 3],
  [/long table|banquet/i, 2, 4],
  [/throne/i, 2, 2],
  [/portal nexus|fairy ring|spirit tree/i, 3, 3],
  [/large fountain|posh fountain/i, 3, 3],
  [/fountain|well \(furniture\)/i, 2, 2],
  [/\btree\b|sapling/i, 3, 3],
  [/huge/i, 2, 2],
  [/corner bookcase/i, 1, 1],
  [/bookcase|shelves|wardrobe|drawers|dresser|armour case/i, 2, 1],
  [/desk|\brange\b|workbench|bench|fireplace/i, 2, 1],
  [/altar/i, 2, 2],
  [/pet house|bathysphere|prawnbroker/i, 2, 2],
  [/table/i, 2, 2],
  [/large peppermint rug/i, 3, 3],
  [/small peppermint rug/i, 2, 2],
  [/rug/i, 3, 2],
  [/footprints|hoof prints/i, 2, 2],
  [/giant christmas present/i, 2, 2],
]

const SUBCATEGORY_SIZE: Record<string, [number, number]> = {
  Tables: [2, 2],
  Beds: [2, 3],
  Chairs: [1, 1],
  Bookcases: [2, 1],
  Shelves: [2, 1],
  Fireplaces: [2, 1],
  Storage: [2, 1],
  Rugs: [3, 2],
  'Teleport Portals': [2, 2],
  'Altars & Burners': [1, 1],
  'Crafting Stations': [2, 1],
  'Aquarium Diving Gear': [2, 2],
  'Cooking Fires & Ranges': [1, 1],
  Pets: [2, 2],
}

const OVERLAY = /rug|path|grass|paving|floor\)|plaque \(floor\)|carpet|cobblestone|flagstone|tiles?\b/i
const WALL_SUB = new Set(['Wall Decor', 'Shelves', 'Clocks'])
const WALL_NAME = /painting|portrait|map\b|shield|banner|wall|plaque \(wall\)|dartboard|clock|mounted|head\b|trophy/i

export function estimateFootprint(f: Pick<Furniture, 'name' | 'category' | 'subcategory'>): Footprint {
  let size: [number, number] | null = null
  // Names like "Fish tank (3-tile)" give the size.
  const tile = f.name.match(/\((\d+)-tile\)/i)
  if (tile) {
    const n = Math.max(1, Math.min(16, Number(tile[1])))
    size = [n, 1]
  }
  if (!size) for (const [re, w, h] of NAME_RULES) {
    if (re.test(f.name)) {
      size = [w, h]
      break
    }
  }
  if (!size) size = SUBCATEGORY_SIZE[f.subcategory] ?? [1, 1]
  const overlay = f.subcategory === 'Rugs' || OVERLAY.test(f.name)
  const wall = !overlay && (WALL_SUB.has(f.subcategory) || (f.category === 'Decor' && WALL_NAME.test(f.name)) || f.name === 'Dartboard')
  return { w: size[0], h: size[1], overlay, wall, source: 'estimate' }
}

/** Trees cannot go indoors (wiki: Build mode). */
export function isTree(name: string): boolean {
  return /\btree\b|sapling/i.test(name) && !/christmas tree|spirit tree \(furniture\)/i.test(name)
}
