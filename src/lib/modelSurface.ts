/**
 * Makes a plain coloured mesh look better: smooth shading that keeps the sharp corners, dark inner
 * corners, light edges, and a surface type (wood, stone, metal, cloth, leaf) for each triangle. The
 * 3D view paints the grain or the weave from the type (surfaceMaterial.ts). No three.js here, so
 * tests can run it.
 */

export const SURFACE = { plain: 0, wood: 1, stone: 2, metal: 3, cloth: 4, leaf: 5 } as const
export type Surface = (typeof SURFACE)[keyof typeof SURFACE]

/** Hue in degrees, saturation and lightness (0 to 1) of an sRGB colour with parts from 0 to 255. */
function hsl(r: number, g: number, b: number): [number, number, number] {
  const hi = Math.max(r, g, b)
  const lo = Math.min(r, g, b)
  const l = (hi + lo) / 510
  const d = hi - lo
  if (!d) return [0, 0, l]
  const s = d / (255 - Math.abs(hi + lo - 255))
  const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

const PLANT = /\b(tree|bush|hedge|plant|fern|roses?|flowers?|chrysanthemums?|hydrangeas?|hollyhocks?|iris(es)?|bluebells|daffodils?|sunflowers?|thistle|reeds|dock leaf|oakleaf|mushrooms?|vines?|topiary|grass|lavender)\b/
const METAL = /\b(armour|bronze|iron|steel|mithril|adamant|rune|dragon|sword|shield|anvil|cannon|oven|range|stove|forge|furnace|lamp|lamppost|torch|bell|anchors?|safe|vault|cage|clockwork|telescope)\b/
const CLOTH = /\b(rug|bed|chair|armchair|throne|bench|sofa|chaise|curtains?|cape|banner|cushion|plushie|tapestry|table|tent|flag|bunting|screen)\b/

/** What a triangle is made of, from the piece name and the colour. */
export function surfaceOf(name: string, r: number, g: number, b: number): Surface {
  const n = name.toLowerCase()
  const [h, s, l] = hsl(r, g, b)
  if (/painting/.test(n) && /hallowed|padosan|lord of light|havenhythe|consensus|legio|umbra|haunted/.test(n)) return SURFACE.metal
  if (/mirror|dresser/.test(n) && h > 180 && h < 215 && l > 0.6) return SURFACE.metal
  if (/candles?\b/.test(n) && !/stick/.test(n)) return SURFACE.plain
  if (/pumpkin/.test(n)) return SURFACE.plain
  const brown = h >= 8 && h <= 44 && s > 0.14 && l < 0.62
  if (PLANT.test(n) && !(brown && l < 0.4) && s > 0.12) return SURFACE.leaf
  if (h >= 36 && h <= 58 && s > 0.45 && l > 0.28 && l < 0.8) return SURFACE.metal
  if (METAL.test(n) && !brown) return SURFACE.metal
  if (brown) return SURFACE.wood
  if (s < 0.14) return SURFACE.stone
  return CLOTH.test(n) ? SURFACE.cloth : SURFACE.plain
}

/** Colour of the flowers, and how high they start (0 to 1). The game puts pictures on them, so the export has them in white. */
const PETALS: [RegExp, number, number][] = [
  [/rose/, 0xb8263a, 0.5], [/chrysanthemum/, 0xd8682a, 0.62], [/hydrangea/, 0xf0f0e6, 0.62], [/hollyhock/, 0x9a5cc4, 0.6],
  [/\biris/, 0x5a40c0, 0.6], [/bluebell/, 0x4a5ad8, 0.45], [/oakleaf/, 0xe8e4a8, 0.72], [/daffodil/, 0xe8c840, 0.66],
  [/reeds/, 0x4a5078, 0.93],
]
const GREENS = [0x4c7a34, 0x3f6b30, 0x5c8a3c]
const MAPLE = [0xa82a2c, 0xc2402f, 0x86202c, 0xd06038]

type Rgb = [number, number, number]
const rgbOf = (c: number): Rgb => [(c >> 16) & 255, (c >> 8) & 255, c & 255]
const scale = (c: number[], k: number) => c.map((v) => Math.min(255, v * k)) as Rgb
const grey = (c: number[]) => Math.max(...c) - Math.min(...c) < 26

interface Spot {
  /** Height of the vertex and of the middle of its part in the model, 0 to 1. */
  up: number
  middle: number
  /** Height of the vertex in tiles, and its distance from the centre line. */
  y: number
  away: number
  /** Largest width, height and top of the part, in tiles. */
  wide: number
  high: number
  top: number
  /** A number that is the same for all of the part. */
  pick: number
}

/** Correct the colours that the export does not know, because the game has a picture there. */
export function trueColour(name: string, c: Rgb, s: Spot): Rgb {
  const light = Math.max(...c)
  const tone = 0.88 + ((s.pick >>> 8) % 25) / 100
  // ---- plants
  if (/maple tree/.test(name)) {
    if (s.y < 1.15 || s.away < 0.24) return c
    return scale(rgbOf(MAPLE[s.pick % MAPLE.length]), 0.66 + Math.min(0.5, light / 140))
  }
  if (/hallowe'en pumpkin/.test(name)) return scale(rgbOf(s.up > 0.88 ? 0x5e6a30 : 0xe07c20), light / 236)
  if (/^magic tree/.test(name)) return c[2] > c[0] * 1.5 ? (s.pick % 4 === 0 ? scale([0x86, 0x48, 0x94], light / 170) : scale([0x3c, 0x4a, 0x86], light / 170)) : c
  const flower = PETALS.find(([re]) => re.test(name))
  if (flower || PLANT.test(name)) {
    // The pot and the soil are not a plant.
    if (/\bpots?\b/.test(name) && ((s.top < 0.45 && s.wide > 0.42) || /flower pot/.test(name))) return c
    if (/planter/.test(name)) return c
    if (/grass/.test(name)) return scale([0x66, 0x94, 0x34], tone * 0.95)
    if (/tall plant/.test(name)) return scale(rgbOf(GREENS[s.pick % 3]), tone * 0.9)
    if (/lavender/.test(name)) return s.up > 0.4 ? scale([0x78, 0x62, 0xcc], tone) : scale(rgbOf(GREENS[s.pick % 3]), tone)
    if (/daffodil/.test(name)) return s.middle > flower![2] ? scale(rgbOf(flower![1]), (0.6 + light / 150) * tone) : scale(c, 1.05)
    if (grey(c) && light >= 96 && !/mushroom|deathcap|dead tree/.test(name)) {
      const petal = flower && s.middle + ((s.pick % 97) / 97 - 0.5) * 0.16 > flower[2]
      return scale(rgbOf(petal ? flower[1] : GREENS[s.pick % 3]), tone * Math.min(1.1, 0.35 + (0.7 * light) / 235))
    }
    // The greens of the export are nearly grey. Leaves need more colour.
    if (c[1] >= c[0] && c[1] > c[2] && !/mushroom|deathcap/.test(name)) {
      const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
      const has = (light - Math.min(...c)) / Math.max(1, light)
      if (has > 0.42) return c
      const want = Math.min(0.62, has * 1.7)
      return scale([l * (1 - want * 0.32), l * (1 + want * 0.34), l * (1 - want * 0.95)], 1.12)
    }
    return c
  }
  // ---- candles
  if (/^box of chaotic/.test(name) && grey(c) && light > 90) return scale([0xc0, 0x24, 0x1e], light / 190)
  if (/chaotic candle/.test(name) && s.wide < 0.25 && s.high > s.wide * 1.05 && light > 60) return scale([0xb8, 0x20, 0x1c], 0.4 + light / 240)
  if (/^orange candles/.test(name) && light > 80) return scale([0xf0, 0x9a + s.up * 60, 0x48 + s.up * 110], light / 190)
  if (/^(blue )?candles/.test(name) && light > 80) return scale([0xf6, 0xe6, 0xc4], light / 184)
  // ---- frames of the paintings
  if (/hallowed|padosan|lord of light/.test(name)) return scale([0xe0, 0xa8, 0x50], light / 118)
  if (/havenhythe/.test(name)) return scale([0x8c, 0x74, 0x40], light / 118)
  if (/consensus|prima legio|solem in umbra/.test(name)) return scale(c, 2.5)
  if (/disorder|lake of fire/.test(name)) return scale([0x8c, 0x34, 0x20], light / 112)
  // ---- the glass of a mirror
  if (/dresser/.test(name)) {
    if (grey(c) && light > 200) return [0xb4, 0xcc, 0xd6]
    // The export has no eternal dresser: it is the mahogany model in the colours of eternal wood.
    if (/eternal/.test(name) && c[0] > c[2] * 1.4 && c[0] < 150) return scale([0x4c, 0x66, 0x9c], light / 104)
    return c
  }
  // ---- variants that share one model in the export
  if (/candelabra \(iron\)/.test(name) && c[0] > c[2] * 1.3) return scale([0x8c, 0x90, 0x98], light / 170)
  if (/(flowerbed trim|^stone trim).*/.test(name) && /stone/.test(name)) return scale([0x9a, 0x98, 0x90], 0.45 + light / 330)
  if (/^light stone wall/.test(name)) return scale([0xc2, 0xba, 0xaa], light / 128)
  if (/^eternal gilded (desk|throne|screen)/.test(name) && grey(c) && light > 84) return scale([0xe2, 0xb0, 0x44], 0.3 + light / 220)
  // ---- colours that are too dark or too brown in the export
  if (/bench$/.test(name) && c[0] > 170 && c[2] < c[0] * 0.75) return scale(c, 0.66)
  if (/fountain|^well/.test(name) && light < 4) return [0x34, 0x7c, 0x88]
  if (/^obelisk/.test(name) && c[1] < 4 && c[0] > 24) return scale([0xe0, 0x30, 0xd4], 0.55 + light / 260)
  if (/^floating quill/.test(name) && c[2] > c[0]) return scale([0x38, 0x92, 0xc8], 0.4 + light / 150)
  if (/^seren altar/.test(name) && c[2] > c[0] * 1.15) return scale([0x62, 0xd2, 0xe8], 0.35 + light / 230)
  if (/^spooky tombstone/.test(name) && s.wide > 0.6 && s.high < 0.2) return scale([0x52, 0x3e, 0x2e], light / 58)
  if (/haunted painting/.test(name)) return c[0] > 80 ? scale([0xe4, 0xb0, 0x50], light / 196) : c
  if (/gold pile/.test(name) && c[0] > 60 && c[0] > c[2] * 2 && c[1] < c[0] * 0.95) return scale([0xec, 0xbc, 0x3c], 0.35 + light / 230)
  if (/^(large|medium|small) statue/.test(name)) return scale([0xb8, 0xbe, 0xb6], light / 122)
  if (/^sarcophagus/.test(name)) return scale([0x94, 0xa6, 0xb4], light / 122)
  if (/anniversary architect plaque/.test(name)) return scale([0x9a, 0xa2, 0xaa], light / 120)
  if (/^marble altar/.test(name) && light > 60 && s.top < 0.92) return scale([0xe2, 0xe4, 0xe0], light / 140)
  if (/^combat dummy/.test(name)) return scale(c, 1.9)
  if (/^guthix altar/.test(name) && grey(c) && light > 200) return [0x9c, 0xe8, 0xf4]
  if (/^fairy ring/.test(name) && grey(c) && light > 150) return scale(rgbOf([0x5fc890, 0x5a62d8, 0x6ad0a0][s.pick % 3]), light / 240)
  if (/spooky (purple|green) cauldron/.test(name) && grey(c) && light > 170 && s.top < 0.5 && s.wide > 0.2) return scale([0xe0, 0x7c, 0x20], light / 236)
  if (/mirror/.test(name) && c[2] > c[0] * 1.15 && c[1] > c[0] * 1.1 && light > 80) return scale([0xb4, 0xcc, 0xd6], light / 170)
  if (/potion cauldron/.test(name) && !/basic/.test(name) && c[0] < 170 && c[0] < c[1] * 1.5 + 60) {
    const l = (c[0] + c[1] + c[2]) / 3
    return c[0] > c[2] * 1.3 ? c : scale([l, l, l * 1.12], 0.52)
  }
  return c
}

/** Tops that are made of triangles around one point. The export gives each triangle its own brown, so it looks like a cake. */
const EVEN = /((eternal|mahogany).*table|\bstool|desk|dresser)/

/** For each triangle, the mean colour of the level area that it is in. */
function areaColours(rgba: Uint8Array, index: Uint32Array, point: Uint32Array, normal: Float32Array): Float32Array {
  const faces = index.length / 3
  const parent = Uint32Array.from({ length: faces }, (_, i) => i)
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  const mean = (f: number, k: number) => (rgba[index[f * 3] * 4 + k] + rgba[index[f * 3 + 1] * 4 + k] + rgba[index[f * 3 + 2] * 4 + k]) / 3
  const size = (f: number) => Math.hypot(normal[f * 3], normal[f * 3 + 1], normal[f * 3 + 2])
  const edges = new Map<string, number>()
  for (let f = 0; f < faces; f++)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [point[index[f * 3 + k]], point[index[f * 3 + ((k + 1) % 3)]]]
      const key = a < b ? `${a},${b}` : `${b},${a}`
      const o = edges.get(key)
      if (o === undefined) {
        edges.set(key, f)
        continue
      }
      const dot = normal[f * 3] * normal[o * 3] + normal[f * 3 + 1] * normal[o * 3 + 1] + normal[f * 3 + 2] * normal[o * 3 + 2]
      if (Math.abs(dot) > 0.995 * size(f) * size(o) && [0, 1, 2].every((c) => Math.abs(mean(f, c) - mean(o, c)) < 46)) parent[root(f)] = root(o)
    }
  const sum = new Float32Array(faces * 4)
  for (let f = 0; f < faces; f++) {
    const [r, w] = [root(f) * 4, size(f)]
    for (let k = 0; k < 3; k++) sum[r + k] += mean(f, k) * w
    sum[r + 3] += w
  }
  const out = new Float32Array(faces * 3)
  for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) out[f * 3 + k] = sum[root(f) * 4 + k] / (sum[root(f) * 4 + 3] || 1)
  return out
}

export interface PlainMesh {
  /** x, y, z of each vertex, in tiles. */
  position: Float32Array
  /** sRGB red, green, blue, alpha of each vertex. */
  rgba: Uint8Array
  index: Uint32Array
}
export interface RefinedMesh {
  position: Float32Array
  normal: Float32Array
  /** sRGB, 0 to 255, with alpha. */
  rgba: Uint8Array
  /** For each vertex: surface type, brightness (dark corners and light edges), direction of the wood grain (0 x, 1 y, 2 z). */
  surface: Float32Array
}

/** Faces that meet at less than this angle get one smooth normal. A pumpkin is round, but it has large faces. */
const crease = (name: string) => Math.cos(((/^pumpkin/i.test(name) ? 66 : 44) * Math.PI) / 180)

/**
 * Mix each colour with the similar colours next to it. The export has a few colours only, so without
 * this a smooth surface shows its triangles. Clear borders between two colours stay.
 */
export function softenColours(rgba: Uint8Array, index: Uint32Array): Uint8Array {
  let now = Float32Array.from(rgba)
  for (let pass = 0; pass < 3; pass++) {
    const sum = Float32Array.from(now)
    const n = new Float32Array(now.length / 4).fill(1)
    for (let e = 0; e < index.length; e++) {
      const a = index[e]
      const b = index[e % 3 === 2 ? e - 2 : e + 1]
      if (Math.abs(rgba[a * 4] - rgba[b * 4]) + Math.abs(rgba[a * 4 + 1] - rgba[b * 4 + 1]) + Math.abs(rgba[a * 4 + 2] - rgba[b * 4 + 2]) > 84) continue
      for (let k = 0; k < 3; k++) {
        sum[a * 4 + k] += now[b * 4 + k]
        sum[b * 4 + k] += now[a * 4 + k]
      }
      n[a]++
      n[b]++
    }
    now = sum.map((v, i) => (i % 4 === 3 ? rgba[i] : v / n[i >> 2]))
  }
  return Uint8Array.from(now, Math.round)
}

export function refineMesh(name: string, { position, rgba: raw, index }: PlainMesh): RefinedMesh {
  const rgba = softenColours(raw, index)
  const count = position.length / 3
  const faces = index.length / 3
  // Vertices at the same place are one point: the export has a copy for each colour.
  const point = new Uint32Array(count)
  const known = new Map<string, number>()
  const at: number[] = []
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(position[i * 3] * 512)},${Math.round(position[i * 3 + 1] * 512)},${Math.round(position[i * 3 + 2] * 512)}`
    let p = known.get(key)
    if (p === undefined) {
      known.set(key, (p = at.length))
      at.push(i)
    }
    point[i] = p
  }
  const points = at.length

  // Parts: points that triangles connect.
  const parent = Uint32Array.from({ length: points }, (_, i) => i)
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  const faceNormal = new Float32Array(faces * 3)
  const starts = new Uint32Array(points + 1)
  for (let f = 0; f < faces; f++) {
    const [a, b, c] = [index[f * 3] * 3, index[f * 3 + 1] * 3, index[f * 3 + 2] * 3]
    const [ux, uy, uz] = [position[b] - position[a], position[b + 1] - position[a + 1], position[b + 2] - position[a + 2]]
    const [vx, vy, vz] = [position[c] - position[a], position[c + 1] - position[a + 1], position[c + 2] - position[a + 2]]
    faceNormal[f * 3] = uy * vz - uz * vy
    faceNormal[f * 3 + 1] = uz * vx - ux * vz
    faceNormal[f * 3 + 2] = ux * vy - uy * vx
    const [p, q, r] = [point[a / 3], point[b / 3], point[c / 3]]
    parent[root(q)] = root(p)
    parent[root(r)] = root(p)
    starts[p + 1]++
    starts[q + 1]++
    starts[r + 1]++
  }
  for (let i = 0; i < points; i++) starts[i + 1] += starts[i]
  const fill = starts.slice()
  const around = new Uint32Array(faces * 3)
  for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) around[fill[point[index[f * 3 + k]]]++] = f

  const parts = new Map<number, { lo: number[]; hi: number[]; axis: number; second: number }>()
  let [low, high] = [Infinity, -Infinity]
  for (let p = 0; p < points; p++) {
    const id = root(p)
    let part = parts.get(id)
    if (!part) parts.set(id, (part = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], axis: 0, second: 0 }))
    for (let k = 0; k < 3; k++) {
      const v = position[at[p] * 3 + k]
      part.lo[k] = Math.min(part.lo[k], v)
      part.hi[k] = Math.max(part.hi[k], v)
    }
    low = Math.min(low, position[at[p] * 3 + 1])
    high = Math.max(high, position[at[p] * 3 + 1])
  }
  for (const part of parts.values()) {
    const size = part.hi.map((v, k) => v - part.lo[k])
    part.axis = size.indexOf(Math.max(...size))
    size[part.axis] = -1
    part.second = size.indexOf(Math.max(...size))
  }

  // Light on each point: an inner corner is dark and an outer edge is a little lighter.
  const light = new Float32Array(points).fill(1)
  const stands = low < 0.1 && high - low > 0.3
  for (let p = 0; p < points; p++) {
    let [nx, ny, nz] = [0, 0, 0]
    let area = 0
    for (let j = starts[p]; j < starts[p + 1]; j++) {
      const f = around[j] * 3
      nx += faceNormal[f]
      ny += faceNormal[f + 1]
      nz += faceNormal[f + 2]
      area += Math.hypot(faceNormal[f], faceNormal[f + 1], faceNormal[f + 2])
    }
    const len = Math.hypot(nx, ny, nz)
    const i = at[p] * 3
    // A leaf with two sides has no clear outside.
    if (len > area * 0.2 && len > 0) {
      let bend = 0
      let n = 0
      for (let j = starts[p]; j < starts[p + 1]; j++)
        for (let k = 0; k < 3; k++) {
          const o = index[around[j] * 3 + k] * 3
          const [dx, dy, dz] = [position[o] - position[i], position[o + 1] - position[i + 1], position[o + 2] - position[i + 2]]
          const d = Math.hypot(dx, dy, dz)
          if (d < 1e-6) continue
          bend += (dx * nx + dy * ny + dz * nz) / (d * len)
          n++
        }
      const c = n ? bend / n : 0
      light[p] = c > 0 ? 1 - Math.min(0.42, c * 0.95) : 1 + Math.min(0.12, -c * 0.22)
    }
    if (stands) light[p] *= 0.76 + 0.24 * Math.min(1, (position[i + 1] - low) / 0.22)
  }

  const lower = name.toLowerCase()
  const corner = crease(name)
  const even = EVEN.test(lower) ? areaColours(rgba, index, point, faceNormal) : null
  const out: RefinedMesh = {
    position: new Float32Array(faces * 9),
    normal: new Float32Array(faces * 9),
    rgba: new Uint8Array(faces * 12),
    surface: new Float32Array(faces * 9),
  }
  for (let f = 0; f < faces; f++) {
    const [fx, fy, fz] = [faceNormal[f * 3], faceNormal[f * 3 + 1], faceNormal[f * 3 + 2]]
    const fl = Math.hypot(fx, fy, fz) || 1
    const id = root(point[index[f * 3]])
    const part = parts.get(id)!
    // A tree is one part: there, each small area gets its own number.
    const pick = ((/tree/.test(lower) ? f >> 2 : id) * 2654435761) >>> 0
    // The end of a board: the grain cannot go into the surface, so it goes along it.
    const axis = Math.abs(faceNormal[f * 3 + part.axis]) > 0.75 * fl ? part.second : part.axis
    let sum = [0, 0, 0]
    for (let k = 0; k < 3; k++) {
      const v = index[f * 3 + k]
      const to = f * 9 + k * 3
      let c: Rgb = [rgba[v * 4], rgba[v * 4 + 1], rgba[v * 4 + 2]]
      if (even) c = c.map((x, i) => x * 0.2 + even[f * 3 + i] * 0.8) as Rgb
      const [x, y, z] = [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]]
      c = trueColour(lower, c, {
        up: (y - low) / Math.max(0.01, high - low),
        middle: ((part.lo[1] + part.hi[1]) / 2 - low) / Math.max(0.01, high - low),
        y,
        away: Math.hypot(x, z),
        wide: Math.max(part.hi[0] - part.lo[0], part.hi[2] - part.lo[2]),
        high: part.hi[1] - part.lo[1],
        top: part.hi[1],
        pick,
      })
      sum = sum.map((s, i) => s + c[i] / 3)
      out.rgba.set([c[0], c[1], c[2], rgba[v * 4 + 3]], f * 12 + k * 4)
      out.position.set(position.subarray(v * 3, v * 3 + 3), to)
      let [nx, ny, nz] = [0, 0, 0]
      for (let j = starts[point[v]]; j < starts[point[v] + 1]; j++) {
        const o = around[j] * 3
        const [ox, oy, oz] = [faceNormal[o], faceNormal[o + 1], faceNormal[o + 2]]
        if (ox * fx + oy * fy + oz * fz < corner * fl * Math.hypot(ox, oy, oz)) continue
        nx += ox
        ny += oy
        nz += oz
      }
      const len = Math.hypot(nx, ny, nz)
      if (len > 0) out.normal.set([nx / len, ny / len, nz / len], to)
      else out.normal.set([0, 1, 0], to)
      out.surface[to + 1] = light[point[v]]
      out.surface[to + 2] = axis
    }
    const type = surfaceOf(name, sum[0], sum[1], sum[2])
    for (let k = 0; k < 3; k++) out.surface[f * 9 + k * 3] = type
  }
  return out
}
