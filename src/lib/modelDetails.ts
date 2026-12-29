// Details that the exported models do not have: which faces are a picture, glass or soil, and where the
// flames are. The rules use the piece name, and the place and the colour of the parts. No three.js here.
import type { PlainMesh } from './modelSurface'
import { ASH, DIAL, EMBER, graveWords, NET, SHADOW, signPicture, SOIL, swirl, wallPicture, type Picture } from './pictures'

export interface Part {
  lo: number[]
  hi: number[]
  faces: number[]
  /** Mean sRGB colour. */
  colour: number[]
}

/** The connected parts of a mesh. Vertices at the same place are one point. */
export function partsOf({ position, rgba, index }: PlainMesh): Part[] {
  const count = position.length / 3
  const known = new Map<string, number>()
  const point = new Uint32Array(count)
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(position[i * 3] * 512)},${Math.round(position[i * 3 + 1] * 512)},${Math.round(position[i * 3 + 2] * 512)}`
    let p = known.get(key)
    if (p === undefined) known.set(key, (p = known.size))
    point[i] = p
  }
  const parent = Uint32Array.from({ length: known.size }, (_, i) => i)
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let e = 0; e < index.length; e += 3) {
    parent[root(point[index[e + 1]])] = root(point[index[e]])
    parent[root(point[index[e + 2]])] = root(point[index[e]])
  }
  const parts = new Map<number, Part>()
  for (let f = 0; f < index.length / 3; f++) {
    const id = root(point[index[f * 3]])
    let part = parts.get(id)
    if (!part) parts.set(id, (part = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], faces: [], colour: [0, 0, 0] }))
    part.faces.push(f)
    for (let k = 0; k < 3; k++) {
      const v = index[f * 3 + k]
      for (let a = 0; a < 3; a++) {
        part.lo[a] = Math.min(part.lo[a], position[v * 3 + a])
        part.hi[a] = Math.max(part.hi[a], position[v * 3 + a])
        part.colour[a] += rgba[v * 4 + a]
      }
    }
  }
  for (const p of parts.values()) p.colour = p.colour.map((c) => c / (p.faces.length * 3))
  return [...parts.values()]
}

interface Face {
  normal: number[]
  area: number
  centre: number[]
  colour: number[]
}
function faceOf({ position, rgba, index }: PlainMesh, f: number): Face {
  const [a, b, c] = [index[f * 3], index[f * 3 + 1], index[f * 3 + 2]]
  const at = (v: number, k: number) => position[v * 3 + k]
  const u = [0, 1, 2].map((k) => at(b, k) - at(a, k))
  const v = [0, 1, 2].map((k) => at(c, k) - at(a, k))
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const l = Math.hypot(...n) || 1
  return {
    normal: n.map((x) => x / l),
    area: l / 2,
    centre: [0, 1, 2].map((k) => (at(a, k) + at(b, k) + at(c, k)) / 3),
    colour: [0, 1, 2].map((k) => (rgba[a * 4 + k] + rgba[b * 4 + k] + rgba[c * 4 + k]) / 3),
  }
}
const spread = (c: number[]) => Math.max(...c) - Math.min(...c)

export interface Layer {
  faces: number[]
  /** The picture is painted along this axis: x (a wall piece), y (on the floor) or z (the front). */
  axis: 0 | 1 | 2
  /** Null: glass. */
  picture: Picture | null
  /** A round picture in front of the model, in place of faces of the model. */
  disc?: { at: [number, number, number]; r: number }
}

const wideOf = (p: Part) => Math.max(p.hi[0] - p.lo[0], p.hi[2] - p.lo[2])

/** The face that you see first when you look at the middle of a wall piece. */
function middleFace(mesh: PlainMesh, faces: Face[]): number {
  const { position, index } = mesh
  const lo = [Infinity, Infinity]
  const hi = [-Infinity, -Infinity]
  for (const v of index)
    for (const k of [0, 1]) {
      lo[k] = Math.min(lo[k], position[v * 3 + k + 1])
      hi[k] = Math.max(hi[k], position[v * 3 + k + 1])
    }
  const [y, z] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2 + 0.003]
  let best = -1
  faces.forEach((face, f) => {
    if (Math.abs(face.normal[0]) < 0.6) return
    const p = [0, 1, 2].map((k) => [position[index[f * 3 + k] * 3 + 1] - y, position[index[f * 3 + k] * 3 + 2] - z])
    const side = [0, 1, 2].map((k) => p[k][0] * p[(k + 1) % 3][1] - p[k][1] * p[(k + 1) % 3][0])
    if (!(side.every((s) => s >= -1e-9) || side.every((s) => s <= 1e-9))) return
    if (best < 0 || face.centre[0] > faces[best].centre[0]) best = f
  })
  return best
}

/** The field of a house portal or of a nexus. In the export it is two thin sheets with many small holes. */
function portalField(n: string, parts: Part[]): { at: [number, number, number]; r: number; faces: number[]; colour: number } | null {
  const nexus = /portal nexus/.test(n)
  if (!nexus && !/house portal/.test(n)) return null
  const colour = /guthix/.test(n) ? 0x2cb83c : nexus ? 0x1ea8d8 : 0x7a34d0
  const sheets = parts.filter((p) => p.faces.length > 800 && p.hi[2] - p.lo[2] < 0.05)
  // The marble, teak and mahogany frames are models with no field.
  if (!sheets.length) return nexus ? null : { at: [0, 1.16, 0], r: 0.78, faces: [], colour }
  const { lo, hi } = sheets.reduce((a, b) => (b.hi[2] > a.hi[2] ? b : a))
  return { at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2]], r: (hi[0] - lo[0]) / 2 + 0.02, faces: sheets.flatMap((p) => p.faces), colour }
}

/** The parts of a model that need a picture or glass. The plain model does not draw these faces. */
export function modelLayers(name: string, mesh: PlainMesh): Layer[] {
  const n = name.toLowerCase()
  const faces = Array.from({ length: mesh.index.length / 3 }, (_, f) => faceOf(mesh, f))
  const pick = (test: (f: Face, i: number) => boolean) => faces.flatMap((f, i) => (test(f, i) ? [i] : []))
  const out: Layer[] = []
  const add = (axis: Layer['axis'], picture: Picture | null, list: number[]) => {
    if (list.length) out.push({ axis, picture, faces: list })
  }

  if (/bat bunting/.test(n)) {
    // The bats are real shapes. The web between them is a black sheet.
    add(0, wallPicture('Cobweb (ceiling bunting)'), pick((f) => Math.max(...f.colour) < 4))
    return out
  }
  const picture = wallPicture(name)
  if (picture) {
    if (picture.cut) add(0, picture, pick(() => true))
    else {
      const middle = middleFace(mesh, faces)
      if (middle >= 0) {
        const m = faces[middle]
        // A paper can be bent or not level. The canvas of a painting is one flat face.
        const paper = /\bmaps?\b|chart/.test(n)
        const near = (f: Face) => f.normal[0] * Math.sign(m.normal[0]) > 0.6 && Math.abs(f.centre[0] - m.centre[0]) < (paper ? 0.06 : 0.007)
        add(0, picture, pick((f) => near(f) && (!paper || Math.max(...f.colour.map((c, k) => Math.abs(c - m.colour[k]))) < 34)))
      }
    }
    return out
  }

  if (/chaotic candle/.test(n) && !/^box/.test(n)) add(1, signPicture(name), pick((f) => Math.abs(f.normal[1]) > 0.9 && f.colour[0] > 40 && f.colour[1] < 6 && f.colour[2] < 6))
  if (/firepit|floating quill/.test(n)) {
    const flat = pick((f) => Math.abs(f.normal[1]) > 0.95 && f.centre[1] < 0.06 && f.area > 0.03 && Math.max(...f.colour) < 90)
    add(1, /quill/.test(n) ? SHADOW : ASH, flat)
  }
  const parts = partsOf(mesh)
  if (/daffodils|lavender|roses|sunflower \(|thistle|bluebells|^chrysanthemum|^bush/.test(n)) {
    const bed = parts.find((p) => p.hi[0] - p.lo[0] > 1.2 && p.hi[1] - p.lo[1] < 0.3)
    if (bed) add(1, SOIL, bed.faces)
  }
  if (/display case/.test(n)) {
    // The glass box is a part of the wooden lid.
    for (const p of parts) if (Math.min(p.hi[0] - p.lo[0], p.hi[2] - p.lo[2]) > 0.5) add(1, null, p.faces.filter((f) => spread(faces[f].colour) < 14 && faces[f].area > 0.004))
  }
  if (/armour case/.test(n)) add(2, null, pick((f) => Math.abs(f.normal[2]) > 0.95 && spread(f.colour) < 14 && f.area > 0.004))
  if (/crystal ball|crystal of power/.test(n)) {
    const balls = parts.filter((p) => p.lo[1] > 0.6 && p.hi[0] - p.lo[0] > 0.2 && p.hi[1] - p.lo[1] > 0.2 && p.faces.length > 100)
    // There is a ball in a ball: one is sufficient.
    if (balls.length) add(1, null, balls.reduce((a, b) => (b.hi[1] > a.hi[1] ? b : a)).faces)
  }
  const field = portalField(n, parts)
  if (field) out.push({ axis: 2, picture: swirl(field.colour), faces: field.faces, disc: field })
  if (/fishing net/.test(n)) {
    const sheet = parts.filter((p) => p.hi[0] - p.lo[0] > 0.8 && p.hi[1] - p.lo[1] > 0.6)
    add(2, NET, sheet.flatMap((p) => p.faces.filter((f) => Math.abs(faces[f].normal[2]) > 0.8)))
  }
  if (/spooky tombstone/.test(n)) add(2, graveWords(n), pick((f) => f.normal[2] > 0.6 && spread(f.colour) < 14 && f.colour[0] > 170 && f.area > 0.004))
  if (/spooky pumpkin stack/.test(n)) add(2, wallPicture('Cobweb (ceiling stack)'), pick((f) => spread(f.colour) < 10 && Math.max(...f.colour) < 56 && f.area > 0.004))
  // The eyes and the mouth are cut into the round shape: those faces are nearer to its centre.
  if (/hallowe'en pumpkin/.test(n)) add(2, EMBER, pick(({ centre: [x, y, z] }) => z > 0.08 && y > 0.06 && y < 0.5 && Math.hypot(x / 0.29, z / 0.29, (y - 0.27) / 0.26) < 0.9))
  if (/clock$/.test(n)) {
    add(2, null, pick((f) => f.normal[2] > 0.9 && f.centre[1] < 1.1 && f.centre[1] > 0.3 && spread(f.colour) < 14 && f.area > 0.01))
    const y = /oak|teak/.test(n) ? 1.5 : 1.42
    const front = Math.max(...faces.filter((f) => Math.abs(f.centre[0]) < 0.12 && Math.abs(f.centre[1] - y) < 0.12).map((f) => f.centre[2]))
    if (Number.isFinite(front)) out.push({ axis: 2, picture: DIAL, faces: [], disc: { at: [0, y, front + 0.012], r: 0.135 } })
  }
  return out
}

/** Faces that are in the model but must not show: the second ball of a crystal ball. */
export function hiddenFaces(name: string, mesh: PlainMesh, layers: Layer[]): Set<number> {
  const hidden = new Set(layers.flatMap((l) => l.faces))
  // The dead tree has grey cards for its thin twigs. Without their picture they look like leaves.
  if (/^dead tree/i.test(name))
    for (let f = 0; f < mesh.index.length / 3; f++) if (spread(faceOf(mesh, f).colour) < 6) hidden.add(f)
  if (/crystal ball|crystal of power/i.test(name))
    for (const p of partsOf(mesh)) if (p.lo[1] > 0.6 && p.hi[1] - p.lo[1] > 0.2 && p.hi[0] - p.lo[0] > 0.2 && p.faces.length > 100) p.faces.forEach((f) => hidden.add(f))
  return hidden
}

export interface Flame {
  at: [number, number, number]
  /** Radius of the flame. */
  r: number
  colour?: number
}

/**
 * The places of the flames on a model. Null: no rule, so the light of the drawn shape is used.
 * An empty list: the piece gives no light (an unlit candle, a desk with no candle).
 */
export function modelFlames(name: string, mesh: PlainMesh): Flame[] | null {
  const n = name.toLowerCase()
  if (/unlit|^box of|\bdesk\b|gold pile|floating (arcane|quill)|crystal ball|crystal of power/.test(n)) return []
  const parts = partsOf(mesh)
  const top = Math.max(...parts.map((p) => p.hi[1]))
  const tip = (p: Part, r: number, colour?: number): Flame => ({ at: [(p.lo[0] + p.hi[0]) / 2, p.hi[1], (p.lo[2] + p.hi[2]) / 2], r, colour })
  const field = portalField(n, parts)
  if (field) return [{ at: field.at, r: 0, colour: field.colour }]
  if (/large oven/.test(n)) return [{ at: [1.02, 0.32, 0], r: 0 }]
  if (/ghost lantern/.test(n)) return [{ at: [0, 0.31, 0], r: 0.03 }, { at: [0, 0.3, 0], r: 0 }]
  if (/^seren altar/.test(n)) return [{ at: [0, 1.75, 0.04], r: 0, colour: 0x3aa0c0 }]
  if (/firepit/.test(n)) return [{ at: [0, 0.08, 0], r: 0.15 }]
  if (/chaotic wall light/.test(n)) return [{ at: [-0.05, 1.3, 0.01], r: 0, colour: 0xff7a40 }]
  if (/swamp brazier/.test(n)) return [{ at: [0, top * 0.72, 0], r: 0.2, colour: /green/.test(n) ? 0x6ae060 : undefined }]
  if (/torch$/.test(n)) return [{ at: [0, top - 0.02, 0], r: 0.13, colour: /guthixian/.test(n) ? 0x6ae060 : undefined }]
  if (/lamp post|bog light/.test(n)) {
    // The lit glass of the lantern is the yellow part.
    const lamps = parts.filter((p) => p.colour[0] > 110 && p.colour[0] > p.colour[2] * 1.9 && p.colour[1] > p.colour[2] * 1.4 && (!/bog/.test(n) || wideOf(p) > 0.2))
    return lamps.length ? lamps.map((p) => ({ ...tip(p, 0), at: [(p.lo[0] + p.hi[0]) / 2, (p.lo[1] + p.hi[1]) / 2, (p.lo[2] + p.hi[2]) / 2] })) : null
  }
  const altar = /altar/.test(n)
  if (altar && !/^(cloth|gilded|limestone|mahogany|marble|oak|teak|saradomin) altar/.test(n)) return []
  if (!altar && !/candle|candelabra|lectern|pumpkin stack/.test(n)) return null

  const [wide, high] = [wideOf, (p: Part) => p.hi[1] - p.lo[1]]
  const wicks = parts.filter((p) => wide(p) < 0.06 && high(p) > 0.02 && high(p) < 0.16 && high(p) > wide(p) * 0.9 && Math.max(...p.colour) < 85)
  const sticks = parts.filter((p) => wide(p) < 0.2 && high(p) > 0.05 && high(p) > wide(p) * 1.05 && Math.min(...p.colour) > 82 && p.hi[1] > top * 0.7)
  // The wax strings on a pumpkin stack look like wicks. The candles are the high white parts.
  if (/pumpkin stack/.test(n)) return parts.filter((p) => high(p) > 0.3 && wide(p) < 0.16 && Math.min(...p.colour) > 150).map((p) => tip(p, 0.024))
  const r = /^(blue |orange )?candles|chaotic/.test(n) ? 0.026 : 0.024
  const colour = /^blue/.test(n) ? 0x4aa8ff : undefined
  const out: Flame[] = []
  for (const p of [...wicks, ...(wicks.length ? [] : sticks)].sort((a, b) => b.hi[1] - a.hi[1])) {
    const f = tip(p, r, colour)
    if (out.length < 10 && out.every((o) => Math.hypot(o.at[0] - f.at[0], o.at[2] - f.at[2]) > 0.06)) out.push(f)
  }
  return out
}
