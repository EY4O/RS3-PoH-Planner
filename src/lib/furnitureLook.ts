// What a furniture piece looks like in the 3D preview: a shape kind and three colours.
// The shape comes from the furniture type and name. The colours come from the material and
// colour words in the name ("Mahogany gilded bed", "Blue candles").
// This file has no three.js code, so tests can run it and the main bundle stays small.

import { pathInfo, type PathInfo } from './paths'

export type Kind =
  // floor pieces
  | 'bed' | 'fourposter' | 'dresser' | 'table' | 'roundtable' | 'desk' | 'workbench' | 'chair' | 'throne' | 'bench' | 'stool'
  | 'bookcase' | 'cabinet' | 'tallcabinet' | 'chest' | 'barrel' | 'screen' | 'clock' | 'organ'
  | 'fireplace' | 'range' | 'campfire' | 'altar' | 'brazier' | 'lamp' | 'candles' | 'lectern' | 'cauldron' | 'sink'
  | 'portal' | 'ring' | 'stand' | 'statue' | 'pedestal' | 'trophy' | 'case' | 'tank' | 'pool' | 'pethouse' | 'lamppost'
  | 'tree' | 'deadtree' | 'conifer' | 'plant' | 'bush' | 'mushroom' | 'hedge' | 'fence' | 'kerb' | 'gardenwall'
  | 'fountain' | 'well' | 'castle' | 'rock' | 'obelisk' | 'headstone' | 'balloons' | 'presents' | 'pumpkin' | 'cannon'
  | 'houseportal' | 'nexus' | 'crystalstand' | 'marker' | 'warsaltar' | 'burner' | 'jewellery' | 'spirittree' | 'darkobelisk'
  | 'capestand' | 'mat' | 'serenstone' | 'bookpile' | 'floatbooks' | 'quill' | 'scrolls' | 'urn' | 'bowl' | 'mirror'
  | 'bannerpole' | 'mural' | 'vaultdoor' | 'telescope' | 'goldpile'
  | 'floorballoons' | 'wallballoons' | 'fern'
  | 'snowman' | 'candycane' | 'lollipop' | 'lodgesign' | 'gift' | 'fir' | 'planter' | 'easel'
  | 'box'
  // floor covers
  | 'rug' | 'roundrug' | 'ground' | 'cobble'
  // wall pieces
  | 'painting' | 'shelf' | 'wallclock' | 'banner' | 'shield' | 'garland' | 'walllight' | 'plaque'

export interface Look {
  kind: Kind
  /** Body colour (wood, stone, metal). */
  main: number
  /** Edges, legs, frames. Gold for gilded pieces. */
  trim: number
  /** Cloth, flowers, flames, liquids. */
  accent: number
  /** The name says tall, large, big or huge (a tall hedge, for example). */
  tall: boolean
  /** The number in a name like "Snowman (3)" or "Candles (4 candles 1)". 5 is the second group of four candles. */
  variant?: number
  /** For kind 'cobble': the path variant and its stone layout. */
  path?: PathInfo
  /** The box that the game model fills, in tiles: [x0, x1, y0, y1, z0, z1]. The drawn shape is fitted to it. */
  box?: number[]
}

/** Make a colour darker (f < 1) or lighter (f > 1). */
export function shade(c: number, f: number): number {
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)))
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

const GOLD = 0xd9b23c
const WOOD = 0xa07c50
const STONE = 0x9a9488
const LEAF = 0x4f9a48

const MATERIALS: [RegExp, number][] = [
  [/mahogany/, 0x6b2f22],
  [/teak/, 0x9a6a3a],
  [/\boak\b/, 0xb08a55],
  [/eternal/, 0x5a4a7a],
  [/driftwood|flotsam|floatsam/, 0x9b8f7a],
  [/marble/, 0xe6e2da],
  [/limestone/, 0xcfc3a0],
  [/granite/, 0x8d8d92],
  [/dark (cobble)?stone/, 0x4a4a4f],
  [/light (cobble)?stone/, 0xc9c4b8],
  [/\bstone\b|cobblestone/, STONE],
  [/clay|terracotta/, 0xb5673f],
  [/ceramic/, 0xd9d4c8],
  [/sandcastle/, 0xd9c38a],
  [/bronze/, 0xa5652a],
  [/\biron\b/, 0x5f5f66],
  [/steel/, 0x9aa1a8],
  [/mithril/, 0x4a5a9a],
  [/adamant/, 0x4a8a60],
  [/\brune (armour|trophy)/, 0x4a9ab0],
  [/dragon/, 0xa02a2a],
  [/crystal/, 0x9fe0e8],
  [/demonic/, 0x7a1f1f],
  [/skeleton|\bbone/, 0xd8d2c0],
  [/gilded|\bgold/, GOLD],
  [/picket/, 0xe8e2d4],
  [/crude|wooden|\bwood\b/, WOOD],
]

const COLOUR_WORDS: [RegExp, number][] = [
  [/\bred\b|\bfire\b|blood|zamorak|chaos|chaotic|rose/, 0xb23a32],
  [/\bblue\b|water|saradomin|cosmic|\bmind\b/, 0x3f6fc4],
  [/\bgreen\b|nature|guthix|clover|swamp|bog/, 0x4f9a48],
  [/purple|zaros|astral|lavender|\bsoul\b/, 0x8a55c4],
  [/\bblack\b|death|bat\b|haunted|cobweb/, 0x2c2c30],
  [/\bwhite\b|\bair\b|armadyl|\blaw\b/, 0xe6e6e0],
  [/orange|pumpkin|hallowe'en/, 0xe08a2e],
  [/yellow|sunflower|daffodil|\bbody\b/, 0xe0c040],
  [/\bbrown\b|earth|cowhide|bandos/, 0x7a5a3a],
  [/\bpink\b|party/, 0xe090b0],
]

function firstMatch(table: [RegExp, number][], text: string): number | null {
  for (const [re, c] of table) if (re.test(text)) return c
  return null
}

const TREE_LEAVES: [RegExp, number][] = [
  [/magic/, 0x3fa0a8],
  [/maple/, 0xc8502a],
  [/yew/, 0x2f6a38],
  [/willow/, 0x8ab85a],
  [/spirit/, 0x7ac8a0],
]

function floorKind(n: string, category: string, sub: string): Kind {
  if (/spirit tree/.test(n)) return 'spirittree'
  if (/firepit|swamp brazier/.test(n)) return 'campfire'
  if (/christmas tree|wintumber tree/.test(n)) return 'conifer'
  if (/snowy fir/.test(n)) return 'fir'
  if (/snowman/.test(n)) return 'snowman'
  if (/candy cane/.test(n)) return 'candycane'
  if (/lollypop|lollipop/.test(n)) return 'lollipop'
  if (/lodge sign/.test(n)) return 'lodgesign'
  if (/christmas present/.test(n)) return 'gift'
  if (/flower planter/.test(n)) return 'planter'
  if (/shield painting easel/.test(n)) return 'easel'
  if (/dead tree/.test(n)) return 'deadtree'
  if (/\btree\b|sapling/.test(n)) return 'tree'
  if (/hedge/.test(n)) return 'hedge'
  if (/\btrim\b/.test(n)) return 'kerb'
  if (/fence|railings|trellis/.test(n)) return 'fence'
  if (/sandcastle/.test(n)) return 'castle'
  if (/\bwall\b/.test(n) && sub === 'Garden Structures') return 'gardenwall'
  if (/\bwell\b/.test(n)) return 'well'
  if (/fountain/.test(n)) return 'fountain'
  if (/fairy ring/.test(n)) return 'ring'
  if (/nexus/.test(n)) return 'nexus'
  if (/crystal ball|crystal of power/.test(n)) return 'crystalstand'
  if (/ritual marker/.test(n)) return /star|gatestone|power/.test(n) ? 'marker' : 'statue'
  if (/plaque \(floor\)/.test(n)) return 'mat'
  if (/mural/.test(n)) return 'mural'
  if (/jewellery box/.test(n)) return 'jewellery'
  if (/house portal/.test(n)) return 'houseportal'
  if (/portal/.test(n)) return 'portal'
  if (/altar of war/.test(n)) return 'warsaltar'
  if (/seren teleport stone/.test(n)) return 'serenstone'
  if (/cape stand/.test(n)) return 'capestand'
  if (/combat dummy/.test(n)) return 'mat'
  if (/pile of arcane books/.test(n)) return 'bookpile'
  if (/pile of arcane scrolls/.test(n)) return 'scrolls'
  if (/floating arcane book/.test(n)) return 'floatbooks'
  if (/floating quill/.test(n)) return 'quill'
  if (/\burn\b/.test(n)) return 'urn'
  if (/\bbowl\b/.test(n)) return 'bowl'
  if (/mirror/.test(n)) return 'mirror'
  if (/banner/.test(n) && !/making/.test(n)) return 'bannerpole'
  if (/vault door/.test(n)) return 'vaultdoor'
  if (/gold pile/.test(n)) return 'goldpile'
  if (/organ\b/.test(n)) return 'organ'
  if (/balloon/.test(n)) return 'balloons'
  if (/presents/.test(n)) return 'presents'
  if (/pumpkin/.test(n)) return 'pumpkin'
  if (/cannon/.test(n)) return 'cannon'
  if (/headstone|tombstone|gravestone/.test(n)) return 'headstone'
  if (/telescope/.test(n)) return 'telescope'
  if (/cobweb/.test(n)) return 'garland'
  if (/^obelisk/.test(n)) return 'darkobelisk'
  if (/obelisk/.test(n)) return 'obelisk'
  if (/\brock\b/.test(n)) return 'rock'
  if (/cauldron/.test(n)) return 'cauldron'
  if (/\bsink\b/.test(n)) return 'sink'
  if (/fish tank|aquarium/.test(n)) return 'tank'
  if (/bathysphere/.test(n)) return 'pool'
  if (/pet house|kennel/.test(n)) return 'pethouse'
  if (/screen/.test(n)) return 'screen'
  if (/sarcophagus/.test(n)) return 'chest'
  if (/candle|candelabra/.test(n)) return 'candles'
  if (/mushroom|deathcap|bogwart|morchella|marshtable/.test(n)) return 'mushroom'
  if (/display case/.test(n)) return 'case'
  if (/pedestal/.test(n)) return 'pedestal'
  if (/statue|totem|toadtem|plushie|\bbust\b|unicorn|figurehead/.test(n)) return 'statue'
  if (/armour stand/.test(n) || sub === 'Armour Stands') return 'stand'
  if (/throne/.test(n)) return 'throne'
  if (/stool/.test(n)) return 'stool'
  if (/chair/.test(n)) return 'chair'
  if (/workbench|clockmaker's bench|repair bench|repair stand|making stand|loom|spinning wheel|pottery|easel/.test(n)) return 'workbench'
  if (/bench|sofa|settee/.test(n)) return 'bench'
  if (/\bdesk\b/.test(n)) return 'desk'
  if (/round table/.test(n)) return 'roundtable'
  if (/barrel/.test(n)) return 'barrel'
  if (/wardrobe|armour case|cape store|larder|toy box|costume/.test(n)) return 'tallcabinet'
  if (/chest|\bbox\b|crate|\bsafe\b|trunk/.test(n)) return 'chest'
  if (/dresser/.test(n)) return 'dresser'
  if (/drawers|cabinet|prawnbroker/.test(n)) return 'cabinet'
  if (/\brange\b|oven|stove/.test(n)) return 'range'
  if (/burner|incense/.test(n)) return 'burner'
  if (/torch|brazier/.test(n)) return 'brazier'
  if (/lamp post/.test(n)) return 'lamppost'
  if (/lamp|lantern|\blights?\b/.test(n)) return 'lamp'
  if (/altar/.test(n)) return 'altar'
  if (/\bfern\b/.test(n)) return 'fern'
  if (/\bbush\b/.test(n)) return 'bush'
  if (/planter|flower|\bpots?\b/.test(n)) return 'plant'
  switch (sub) {
    case 'Beds': return 'bed'
    case 'Tables': return 'table'
    case 'Chairs': return 'chair'
    case 'Bookcases': return 'bookcase'
    case 'Shelves': return 'bookcase'
    case 'Storage': return 'cabinet'
    case 'Fireplaces': return 'fireplace'
    case 'Cooking Fires & Ranges': return 'campfire'
    case 'Altars & Burners': return 'altar'
    case 'Lecterns': return 'lectern'
    case 'Clocks': return 'clock'
    case 'Teleport Portals': return 'portal'
    case 'Plants & Vegetation': return 'plant'
    case 'Trophies': return 'trophy'
    case 'Display Items': return 'trophy'
    case 'Crafting Stations': return 'workbench'
    case 'Skilling Items': return 'workbench'
    case 'Water Source': return 'fountain'
    case 'Pets': return 'pethouse'
    case 'Aquarium Diving Gear': return 'stand'
  }
  if (/table/.test(n)) return 'table'
  if (/\bbed\b/.test(n)) return 'bed'
  if (category === 'Lighting') return 'lamp'
  return 'box'
}

function wallKind(n: string, sub: string): Kind {
  if (/darklight|silverlight/.test(n)) return 'plaque'
  if (/painting|portrait|\bmap\b|chart|certificate/.test(n)) return 'painting'
  if (sub === 'Shelves' || /shelves|shelf/.test(n)) return 'shelf'
  if (sub === 'Clocks' || /clock/.test(n)) return 'wallclock'
  if (/balloons/.test(n)) return 'wallballoons'
  if (/bunting|garland|cobweb|wreath/.test(n)) return 'garland'
  if (/banner|cape|tapestry/.test(n)) return 'banner'
  if (/shield|dartboard/.test(n)) return 'shield'
  if (/light|torch|lamp/.test(n)) return 'walllight'
  if (/\bhead\b|mounted|trophy|plaque|sword|darklight|silverlight|excalibur|amulet|net\b/.test(n)) return 'plaque'
  return 'painting'
}

const KIND_MAIN: Partial<Record<Kind, number>> = {
  range: 0x3c3c42,
  cauldron: 0x2c2c30,
  fountain: STONE,
  well: STONE,
  altar: 0xcfc3a0,
  statue: STONE,
  pedestal: STONE,
  obelisk: STONE,
  headstone: 0x8d8d92,
  rock: 0x7d7d80,
  gardenwall: STONE,
  kerb: STONE,
  hedge: 0x3f7a3a,
  bush: LEAF,
  plant: 0xb5673f,
  pool: STONE,
  lamppost: 0x7c5b42,
  lamp: 0x3c3c42,
  brazier: 0x5f5f66,
  candles: 0xe8e2d0,
  portal: 0x8a6440,
  houseportal: 0x6b4a2e,
  nexus: 0x4a4a52,
  crystalstand: 0xd9b23c,
  warsaltar: 0xd9b23c,
  burner: 0xe6e2da,
  darkobelisk: 0x3f4640,
  serenstone: 0x8f9a94,
  vaultdoor: 0x6f6f73,
  urn: 0x5c4a6a,
  bowl: 0x3c3c42,
  goldpile: 0xd9b23c,
  snowman: 0xf0f4f8,
  candycane: 0xe8eef4,
  lollipop: 0x5a4030,
  lodgesign: 0xe8e8ea,
  gift: 0xc01c1c,
  planter: 0x7a5232,
  easel: 0x8a6238,
  mural: 0x8d8d92,
  marker: 0x3a2f2f,
  castle: 0xd9c38a,
  pumpkin: 0xe08a2e,
  cannon: 0x3c3c42,
  shield: 0x9aa1a8,
  walllight: 0x5f5f66,
  stand: 0x9aa1a8,
}

const KIND_ACCENT: Partial<Record<Kind, number>> = {
  bed: 0x9a3a3a,
  dresser: 0xbfd8e8,
  pool: 0x4aa3d8,
  throne: 0x9a2a2a,
  altar: 0xe6e6e0,
  portal: 0x5ca0f0,
  houseportal: 0x8a4fd8,
  nexus: 0x8fe0d8,
  crystalstand: 0xcfd8e0,
  warsaltar: 0xd0405a,
  burner: 0x7a4a32,
  jewellery: 0x7a3aa0,
  darkobelisk: 0xff3ad0,
  serenstone: 0x2fb8b0,
  marker: 0xd04a3a,
  mural: 0xd04a3a,
  bannerpole: 0x9a3a3a,
  bookpile: 0x3a5a8a,
  floatbooks: 0x8a5cf0,
  scrolls: 0xe8dcc0,
  bowl: 0xe08a2e,
  mirror: 0xbfd8e8,
  ring: 0xd04a3a,
  mushroom: 0xd04a3a,
  cauldron: 0x5ac85a,
  plant: 0xd86a8a,
  rug: 0x8c3b3b,
  roundrug: 0x8c3b3b,
  ground: 0x5a8a44,
  painting: 0x6a8fb0,
  banner: 0x9a3a3a,
  garland: 0xe0c040,
  balloons: 0xd04a3a,
  presents: 0xd04a3a,
  tank: 0x4aa3d8,
  fountain: 0x4aa3d8,
  well: 0x4aa3d8,
  sink: 0x4aa3d8,
  case: 0xd9b23c,
  trophy: 0xd9b23c,
  candles: 0xece6d8,
  plaque: 0x9aa1a8,
}

const UPRIGHT = new Set<Kind>(['hedge', 'fence', 'gardenwall', 'kerb'])

/** Colour of each furniture category: the body colour of a plain box. */
const CATEGORY: Record<string, number> = {
  Furnishings: 0xc9a46a,
  Functional: 0x6aa6e0,
  Teleports: 0xa77fe0,
  Decor: 0xe07f9a,
  Garden: 0x6ac080,
  Lighting: 0xf3d27e,
}

export function furnitureLook(name: string, category: string, subcategory: string, overlay: boolean, wall: boolean): Look {
  const n = name.toLowerCase()
  const path = pathInfo(name)
  if (path) {
    const main = path.dark ? 0x6c6c73 : 0xcdc6c0
    return { kind: 'cobble', main, trim: shade(main, 0.62), accent: main, tall: false, path }
  }
  let kind = floorKind(n, category, subcategory)
  // Fences, hedges and garden walls always stand up, also when the size data calls them a floor cover.
  if (overlay && kind === 'balloons') kind = 'floorballoons'
  else if (overlay && !UPRIGHT.has(kind)) kind = /grass|path|paving|cobblestone|flagstone/.test(n) ? 'ground' : /circular|round|ritual marker|plaque/.test(n) ? 'roundrug' : 'rug'
  else if (wall && !overlay) kind = wallKind(n, subcategory)

  const material = firstMatch(MATERIALS, n)
  const colour = firstMatch(COLOUR_WORDS, n)
  let main = material ?? KIND_MAIN[kind] ?? (kind === 'box' ? (CATEGORY[category] ?? 0xb0a080) : WOOD)
  // A gilded wood piece keeps its wood body: gold goes on the trim.
  const gilded = /gilded/.test(n)
  if (gilded && material === GOLD) main = kind === 'altar' ? 0xe6e2da : WOOD
  let accent = colour ?? KIND_ACCENT[kind] ?? shade(main, 1.25)
  if (kind === 'tree' || kind === 'conifer' || kind === 'spirittree') accent = firstMatch(TREE_LEAVES, n) ?? LEAF
  // An eagle lectern has a gold eagle and a demon lectern has red horns. The cauldron liquid follows its tier.
  if (kind === 'lectern') accent = /eagle/.test(n) ? GOLD : /demon/.test(n) ? 0xa02a2a : accent
  if (kind === 'cauldron' && colour === null) accent = /arcane/.test(n) ? 0xd058f0 : /bubbling/.test(n) ? 0xf058c8 : 0xd83068
  if (kind === 'brazier' || kind === 'campfire') accent = /green|guthix/.test(n) ? 0x6ae060 : 0xffa23c
  if (kind === 'pumpkin') main = 0xe08a2e
  if (kind === 'ground') {
    main = /grass/.test(n) ? 0x5a8a44 : (material ?? STONE)
    accent = shade(main, 0.85)
  }
  if (/balloons$/.test(kind)) accent = /mixed/.test(n) ? 0xe090b0 : (colour ?? 0xd04a3a)
  if (kind === 'rug' || kind === 'roundrug') main = colour ?? KIND_ACCENT.rug!
  // The portal nexus has copper rings around a dark stone frame.
  // The lamp post has iron parts on a wood post.
  const variant = /4 candles 2/.test(n) ? 5 : Number(n.match(/snowman \((\d)\)|\((\d) candles/)?.slice(1).find(Boolean)) || undefined
  const trim = gilded ? GOLD : kind === 'nexus' ? 0xc27a4a : kind === 'lamppost' ? 0x5a5a5a : shade(main, 0.62)
  return { kind, main, trim, accent, variant, tall: /\b(tall|large|big|huge)\b|firepit with/.test(n) }
}

// ---------------------------------------------------------------- measured looks

/**
 * One row of public/data/looks.json: the box that the game model fills and its main colours.
 * [x0, x1, y0, y1, z0, z1, colour, percent, colour, percent, ...]. The box is in 1/100 tile in
 * the frame of the drawn shape (x width, y up, z depth, the back at -z).
 */
export type MeasuredRow = number[]

/** These kinds use the accent colour for light, fire, magic or water: the planner keeps its own colour. */
const OWN_ACCENT = new Set<Kind>([
  'portal', 'houseportal', 'nexus', 'crystalstand', 'darkobelisk', 'serenstone', 'lamp', 'walllight', 'brazier', 'candles',
  'cauldron', 'campfire', 'fireplace', 'ring', 'floatbooks', 'marker', 'mural', 'warsaltar', 'tank', 'fountain', 'well', 'sink', 'cobble', 'pool', 'lamppost', 'dresser', 'scrolls', 'floorballoons', 'wallballoons', 'balloons',
])

/** A colour as hue and saturation (light does not change them) plus a weak brightness value. */
function feature(c: number): number[] {
  const r = (c >> 16) & 255
  const g = (c >> 8) & 255
  const b = c & 255
  const top = Math.max(r, g, b, 1)
  return [r / top, g / top, b / top, (0.6 * top) / 255]
}
function colourDistance(a: number, b: number): number {
  const fa = feature(a)
  const fb = feature(b)
  return Math.hypot(fa[0] - fb[0], fa[1] - fb[1], fa[2] - fb[2], fa[3] - fb[3])
}
/** 0 for grey, 1 for a pure colour. */
function chroma(c: number): number {
  const f = feature(c)
  return 1 - Math.min(f[0], f[1], f[2])
}
const isLight = (c: number) => Math.min((c >> 16) & 255, (c >> 8) & 255, c & 255) > 190

/**
 * Give a look the size and the colours of the game model. The name still selects the shape and
 * says which colour goes where: each colour of the look moves to the nearest colour of the model.
 */
export function applyMeasured(look: Look, row: MeasuredRow | undefined): Look {
  if (!row || row.length < 6 || look.kind === 'cobble') return look
  const out: Look = { ...look, box: row.slice(0, 6).map((v) => v / 100) }
  // A bed that is higher than a tile has four posts and a cloth roof in the game.
  if (out.kind === 'bed' && out.box![3] >= 1.1) out.kind = 'fourposter'
  const palette: { c: number; share: number }[] = []
  for (let i = 6; i + 1 < row.length; i += 2) palette.push({ c: row[i], share: row[i + 1] })
  // Pure white means that the game puts a picture on that surface: its real colour is not known.
  // It is used only for a piece that the planner also draws in a light colour (marble).
  const usable = (want: number) => palette.filter((p) => p.c !== 0xffffff || isLight(want))
  const nearest = (want: number, from: { c: number; share: number }[]) =>
    from.reduce<{ c: number; share: number } | null>((best, p) => (!best || colourDistance(p.c, want) < colourDistance(best.c, want) ? p : best), null)

  const used = new Set<number>()
  const mains = usable(look.main)
  const near = nearest(look.main, mains.filter((p) => p.share >= 8))
  const main = near && colourDistance(near.c, look.main) <= 0.35 ? near : (mains.find((p) => p.share >= 12) ?? null)
  // The model of a carved pumpkin is white, and the stone trims are brown: their real colour is in a picture
  // that the data does not have.
  if (main && look.kind !== 'pumpkin' && look.kind !== 'kerb') {
    out.main = main.c
    used.add(main.c)
  }
  // Trim: gold stays gold. Other trims are the darker part of the body.
  const plainTrim = look.trim === shade(look.main, 0.62)
  const wantTrim = plainTrim ? shade(out.main, 0.62) : look.trim
  const trim = nearest(wantTrim, usable(wantTrim).filter((p) => p.share >= 3 && !used.has(p.c)))
  if (trim && colourDistance(trim.c, wantTrim) <= 0.3) {
    out.trim = trim.c
    used.add(trim.c)
  } else if (plainTrim) out.trim = wantTrim

  if (!OWN_ACCENT.has(look.kind)) {
    // The leaves of the maple are nearly black in the data.
    const rest = usable(look.accent).filter((p) => p.share >= 3 && !used.has(p.c) && (look.kind !== 'tree' || feature(p.c)[3] > 0.14))
    const same = nearest(look.accent, rest)
    if (same && colourDistance(same.c, look.accent) <= 0.3) out.accent = same.c
    else {
      // The model has no colour like the guess: use its strongest other colour, if it has one.
      const strong = rest.filter((p) => chroma(p.c) >= 0.2).sort((a, b) => chroma(b.c) * Math.sqrt(b.share) - chroma(a.c) * Math.sqrt(a.share))[0]
      if (strong) out.accent = strong.c
    }
  }
  return out
}
