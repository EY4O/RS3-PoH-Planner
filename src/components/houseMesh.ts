// The building of the 3D view: walls, doorways, windows, corner posts, roofs, dormers, chimneys,
// spiral stairs and the beams below a room that hangs over the garden.
import * as THREE from 'three'
import { ROOM_BY_ID } from '../data/rooms'
import type { HouseStyle } from '../data/houseStyles'
import { shade } from '../lib/furnitureLook'
import { floorCanvas, insideWallCanvas, outsideWallCanvas, roofCanvas, FLOOR_SPAN, ROOF_SPAN, WALL_SPAN } from '../lib/paint'
import type { PlacedRoom } from '../lib/plan'
import { roomDoors, roomOutline, sameDoor, type WorldDoor } from '../lib/walls'

/** Height from one floor to the next. */
export const STOREY = 3
/** Thickness of a room floor. */
export const SLAB = 0.2
export const WALL_H = STOREY - SLAB
/** The inside face of a wall is this far inside the edge of the room. */
export const WALL_IN = 0.08
const WALL_OUT = 0.1
const DOOR_H = 2.12
const STUB_H = 0.3
/** Roof: height for each tile from the edge, up to ROOF_BREAK tiles. Then it is flatter. */
const SLOPE = 0.78
const ROOF_BREAK = 4
const EAVE = 0.42

export type WallMode = 'up' | 'cut' | 'down'

function inside(poly: [number, number][], x: number, y: number): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i]
    const [bx, by] = poly[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
  }
  return hit
}

// ---------- textures and materials ----------
const textures = new Map<string, THREE.Texture>()
function texture(key: string, canvas: () => HTMLCanvasElement, repeat = 1): THREE.Texture {
  let t = textures.get(key)
  if (!t) {
    t = new THREE.CanvasTexture(canvas())
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat, repeat)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    textures.set(key, t)
  }
  return t
}
export const floorTexture = (style: string) => texture(`floor|${style}`, () => floorCanvas(style), 1 / FLOOR_SPAN)

export interface HouseMaterials {
  inside: THREE.Material
  outGround: THREE.Material
  outUpper: THREE.Material
  trim: THREE.Material
  outTrim: THREE.Material
  stone: THREE.Material
  glass: THREE.Material
  pane: THREE.Material
  iron: THREE.Material
  roof: THREE.Material
  ridge: THREE.Material
  hot: THREE.Material
  ceiling: THREE.Material
  dispose: () => void
}

export function houseMaterials(s: HouseStyle, night: boolean): HouseMaterials {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...p })
  const lit = night || s.litWindows
  const all = {
    inside: std({ map: texture(`in|${s.id}`, () => insideWallCanvas(s)) }),
    outGround: std({ map: texture(`out0|${s.id}`, () => outsideWallCanvas(s, true)) }),
    outUpper: std({ map: texture(`out1|${s.id}`, () => outsideWallCanvas(s, false)) }),
    trim: std({ color: s.trim, roughness: 0.7 }),
    outTrim: std({ color: s.timber, roughness: 0.8 }),
    stone: std({ color: s.stone }),
    glass: std({ color: 0xbfe0ea, transparent: true, opacity: 0.32, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }),
    pane: std(lit ? { color: 0xffd98a, emissive: 0xffb545, emissiveIntensity: night ? 1.1 : 0.6, roughness: 0.4 } : { color: 0x93adae, roughness: 0.18, metalness: 0.2 }),
    iron: std({ color: 0x2c2a2a, roughness: 0.6 }),
    roof: std({ map: texture(`roof|${s.id}`, () => roofCanvas(s.roof, s.roofColour)), side: THREE.DoubleSide }),
    ridge: std({ color: shade(s.roofColour, 0.72) }),
    // The white doorways of the game's build mode.
    hot: new THREE.MeshBasicMaterial({ color: 0xfffdf2, transparent: true, opacity: 0.72 }),
    ceiling: std({ map: floorTexture('wood'), color: 0xe8d8c4, side: THREE.DoubleSide }),
  }
  return { ...all, dispose: () => Object.values(all).forEach((m) => m.dispose()) }
}

// ---------- a list of faces that becomes one mesh ----------
type V = [number, number, number]
class Faces {
  pos: number[] = []
  uv: number[] = []
  quad(a: V, b: V, c: V, d: V, ua: [number, number], ub: [number, number], uc: [number, number], ud: [number, number]) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    this.uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud)
  }
  tri(a: V, b: V, c: V, ua: [number, number], ub: [number, number], uc: [number, number]) {
    this.pos.push(...a, ...b, ...c)
    this.uv.push(...ua, ...ub, ...uc)
  }
  mesh(mat: THREE.Material): THREE.Mesh | null {
    if (!this.pos.length) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2))
    geo.computeVertexNormals()
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = m.receiveShadow = true
    return m
  }
}
type Bucket = 'inside' | 'out' | 'trim' | 'outTrim' | 'stone' | 'glass' | 'pane' | 'iron' | 'hot'

/** Walls of one side of a room. Local axes: `a` along the edge, `y` up, `o` outward from the edge. */
class Side {
  faces = new Map<Bucket, Faces>()
  private ax: number
  private ay: number
  private ux: number
  private uy: number
  private base: number
  constructor(ax: number, ay: number, ux: number, uy: number, base: number) {
    this.ax = ax
    this.ay = ay
    this.ux = ux
    this.uy = uy
    this.base = base
  }
  bucket(b: Bucket): Faces {
    let f = this.faces.get(b)
    if (!f) this.faces.set(b, (f = new Faces()))
    return f
  }
  /** Outward is (uy, -ux), because the outline runs clockwise with y down. */
  at(a: number, y: number, o: number): V {
    return [this.ax + this.ux * a + this.uy * o, this.base + y, this.ay + this.uy * a - this.ux * o]
  }
  /** A flat face across the wall. `out`: it looks to the outside. The picture is fixed to the wall. */
  panel(b: Bucket, from: number, to: number, y0: number, y1: number, o: number, out: boolean, high: number) {
    const u = (a: number) => a / WALL_SPAN
    const v = (y: number) => y / high
    const f = this.bucket(b)
    if (out) f.quad(this.at(to, y0, o), this.at(from, y0, o), this.at(from, y1, o), this.at(to, y1, o), [-u(to), v(y0)], [-u(from), v(y0)], [-u(from), v(y1)], [-u(to), v(y1)])
    else f.quad(this.at(from, y0, o), this.at(to, y0, o), this.at(to, y1, o), this.at(from, y1, o), [u(from), v(y0)], [u(to), v(y0)], [u(to), v(y1)], [u(from), v(y1)])
  }
  /** A solid beam. y can be different at the two ends (an arch). */
  beam(b: Bucket, from: number, to: number, y0: number, y1: number, o0: number, o1: number, y0b = y0, y1b = y1) {
    const f = this.bucket(b)
    const z: [number, number] = [0, 0]
    const P = (a: number, y: number, o: number) => this.at(a, y, o)
    const q = (a: V, c: V, d: V, e: V) => f.quad(a, c, d, e, z, [1, 0], [1, 1], [0, 1])
    q(P(from, y0, o0), P(to, y0b, o0), P(to, y1b, o0), P(from, y1, o0)) // inner side
    q(P(to, y0b, o1), P(from, y0, o1), P(from, y1, o1), P(to, y1b, o1)) // outer side
    q(P(from, y1, o0), P(to, y1b, o0), P(to, y1b, o1), P(from, y1, o1)) // top
    q(P(from, y0, o1), P(to, y0b, o1), P(to, y0b, o0), P(from, y0, o0)) // bottom
    q(P(from, y0, o1), P(from, y0, o0), P(from, y1, o0), P(from, y1, o1)) // ends
    q(P(to, y0b, o0), P(to, y0b, o1), P(to, y1b, o1), P(to, y1b, o0))
  }
  /** A curved head over an opening. */
  arch(b: Bucket, from: number, to: number, y: number, rise: number, thick: number, o0: number, o1: number) {
    const n = 8
    const h = (i: number) => y + Math.sin((i / n) * Math.PI) * rise
    for (let i = 0; i < n; i++) {
      const a0 = from + ((to - from) * i) / n
      const a1 = from + ((to - from) * (i + 1)) / n
      this.beam(b, a0, a1, h(i), h(i) + thick, o0, o1, h(i + 1), h(i + 1) + thick)
    }
  }
}

export interface WallSide {
  /** Direction from the room to the outside of this wall. */
  nx: number
  nz: number
  full: THREE.Group
  stub: THREE.Group
}

export interface WallInput {
  rooms: PlacedRoom[]
  mats: HouseMaterials
  mode: WallMode
  /** Draw the free doorways white, as the game does in build mode. */
  buildMode: boolean
  /** Tiles that hold a wall piece, as "floor|x|y": no small window is made there. */
  wallTiles: Set<string>
}

/** All walls. Each side of a room is its own group, so the view can hide the sides near the camera. */
export function buildWalls({ rooms, mats, mode, buildMode, wallTiles }: WallInput): { group: THREE.Group; sides: WallSide[] } {
  const group = new THREE.Group()
  const sides: WallSide[] = []
  const outlines = new Map(rooms.map((r) => [r.id, roomOutline(r)]))
  const doors = new Map(rooms.map((r) => [r.id, roomDoors(r)]))
  const pick = (b: Bucket, floor: number): THREE.Material => (b === 'out' ? (floor === 0 ? mats.outGround : mats.outUpper) : mats[b])

  for (const r of rooms) {
    const same = rooms.filter((o) => o.floor === r.floor && o.id !== r.id)
    const pts = outlines.get(r.id)!
    const base = r.floor * STOREY + SLAB
    const indoors = (x: number, y: number) => same.some((o) => inside(outlines.get(o.id)!, x, y))
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i]
      const [bx, by] = pts[(i + 1) % pts.length]
      const len = Math.hypot(bx - ax, by - ay)
      if (len < 0.01) continue
      const ux = (bx - ax) / len
      const uy = (by - ay) / len
      const [nx, nz] = [uy, -ux]
      // The parts of this edge that look at the garden (true) or at the next room (false).
      const steps = Math.max(1, Math.round(len * 2))
      const free = Array.from({ length: steps }, (_, k) => {
        const a = ((k + 0.5) / steps) * len
        return !indoors(ax + ux * a + nx * 0.3, ay + uy * a + nz * 0.3)
      })
      const isFree = (a: number) => free[Math.max(0, Math.min(steps - 1, Math.floor((a / len) * steps)))]

      const open: { from: number; to: number; door: WorldDoor }[] = []
      for (const d of doors.get(r.id)!) {
        if (d.kind === 'wall') continue
        if ((d.o === 'h' && Math.abs(uy) > 1e-6) || (d.o === 'v' && Math.abs(ux) > 1e-6)) continue
        const along = (d.x - ax) * ux + (d.y - ay) * uy
        if (Math.abs((d.x - ax) * uy - (d.y - ay) * ux) > 1e-6 || along < 0.99 || along > len - 0.99) continue
        open.push({ from: along - 1, to: along + 1, door: d })
      }
      open.sort((a, b) => a.from - b.from)

      const full = new Side(ax, ay, ux, uy, base)
      const stub = new Side(ax, ay, ux, uy, base)
      /** Skin on both sides of the wall, for a part of the edge. */
      const wall = (s: Side, from: number, to: number, y0: number, y1: number, top: boolean) => {
        if (to - from < 0.01) return
        // Mitred ends, so the inside faces meet in the corners.
        const f = from < 0.01 ? from + WALL_IN * 0.5 : from
        const t = to > len - 0.01 ? to - WALL_IN * 0.5 : to
        s.panel('inside', f, t, y0, y1, -WALL_IN, false, WALL_H)
        // The outside is made in runs, one for each part that looks at the garden.
        let a = from
        while (a < to - 1e-6) {
          let b = Math.min(to, (Math.floor((a / len) * steps + 1e-6) + 1) * (len / steps))
          const f0 = isFree(a + 1e-3)
          while (b < to - 1e-6 && isFree(b + 1e-3) === f0) b = Math.min(to, b + len / steps)
          // The outside skin also covers the edge of the floor slab.
          if (f0) s.panel('out', a, b, y0 === 0 ? -SLAB : y0, y1, WALL_OUT, true, STOREY)
          if (top) s.beam(f0 ? 'outTrim' : 'trim', a, b, y1 - 0.02, y1 + 0.03, -WALL_IN - 0.03, f0 ? WALL_OUT + 0.04 : 0)
          a = b
        }
      }
      const small: [number, number][] = []
      let at = 0
      for (const o of [...open, null]) {
        const from = o?.from ?? len
        wall(full, at, from, 0, WALL_H, true)
        wall(stub, at, from, 0, STUB_H, true)
        if (from - at > 1.9) small.push([at, from])
        if (!o) break
        const { to, door } = o
        const mid = isFree((from + to) / 2)
        const o1 = mid ? WALL_OUT + 0.06 : 0
        const joined = same.some((x) => doors.get(x.id)!.some((d) => sameDoor(d, door)))
        const white = buildMode && !joined
        const frame: Bucket = white ? 'hot' : 'trim'
        const outer: Bucket = white ? 'hot' : r.floor === 0 && mid ? 'stone' : 'outTrim'
        if (door.kind === 'door') {
          wall(full, from, to, DOOR_H + 0.12, WALL_H, true)
          for (const s of [full, stub]) {
            const h = s === full ? DOOR_H : STUB_H
            s.beam(frame, from - 0.04, from + 0.12, 0, h, -WALL_IN - 0.07, 0)
            s.beam(frame, to - 0.12, to + 0.04, 0, h, -WALL_IN - 0.07, 0)
            s.beam(outer, from - 0.1, from + 0.12, mid ? -SLAB : 0, h, 0, o1 || 0.001)
            s.beam(outer, to - 0.12, to + 0.1, mid ? -SLAB : 0, h, 0, o1 || 0.001)
            if (mid) s.beam(white ? 'hot' : 'stone', from, to, -SLAB, 0.012, -WALL_IN, WALL_OUT + 0.16)
          }
          full.arch(frame, from - 0.12, to + 0.12, DOOR_H - 0.04, 0.16, 0.2, -WALL_IN - 0.09, 0)
          full.arch(outer, from - 0.2, to + 0.2, DOOR_H - 0.04, 0.16, 0.24, 0, o1 || 0.001)
        } else {
          const [w0, w1, y0, y1] = [from + 0.18, to - 0.18, 0.98, 2.1]
          wall(stub, from, to, 0, STUB_H, true)
          wall(full, from, to, 0, y0, false)
          wall(full, from, to, y1, WALL_H, true)
          wall(full, from, w0, y0, y1, false)
          wall(full, w1, to, y0, y1, false)
          const oo = mid ? WALL_OUT + 0.05 : 0.001
          const b: Bucket = white ? 'hot' : 'trim'
          full.beam(b, w0 - 0.1, w1 + 0.1, y0 - 0.09, y0, -WALL_IN - 0.1, oo + 0.06)
          full.beam(b, w0 - 0.02, w0 + 0.09, y0, y1, -WALL_IN - 0.05, oo)
          full.beam(b, w1 - 0.09, w1 + 0.02, y0, y1, -WALL_IN - 0.05, oo)
          full.beam(b, (w0 + w1) / 2 - 0.05, (w0 + w1) / 2 + 0.05, y0, y1, -WALL_IN - 0.02, oo - 0.02)
          full.arch(b, w0 - 0.1, w1 + 0.1, y1 - 0.06, 0.07, 0.15, -WALL_IN - 0.07, oo + 0.02)
          full.panel('glass', w0, w1, y0, y1, 0.01, true, WALL_H)
          for (const k of [0.25, 0.75]) full.beam('iron', w0 + (w1 - w0) * k - 0.015, w0 + (w1 - w0) * k + 0.015, y0, y1, -0.01, 0.03)
          for (const k of [0.36, 0.7]) full.beam('iron', w0, w1, y0 + (y1 - y0) * k - 0.015, y0 + (y1 - y0) * k + 0.015, -0.01, 0.03)
        }
        at = to
      }
      // Small windows in the long parts of an outside wall, as in the game.
      for (const [f, t] of small) {
        const c = (f + t) / 2
        if (!isFree(c - 0.45) || !isFree(c + 0.45)) continue
        const [px, py] = [ax + ux * c - nx * 0.5, ay + uy * c - nz * 0.5]
        const near = [-0.45, 0.45].some((k) => wallTiles.has(`${r.floor}|${Math.floor(px + ux * k)}|${Math.floor(py + uy * k)}`))
        if (near) continue
        const [a, b, y0, y1] = [c - 0.34, c + 0.34, 1.12, 1.92]
        for (const out of [false, true]) {
          const o = out ? WALL_OUT : -WALL_IN
          const k = out ? 1 : -1
          full.panel('pane', a, b, y0, y1, o + 0.012 * k, out, WALL_H)
          const span = (from: number, to: number, y: number, yy: number, d: number, m: Bucket) => full.beam(m, from, to, y, yy, Math.min(o, o + d * k), Math.max(o, o + d * k))
          const m: Bucket = out ? 'outTrim' : 'trim'
          span(a - 0.09, a + 0.02, y0, y1, 0.05, m)
          span(b - 0.02, b + 0.09, y0, y1, 0.05, m)
          span(a - 0.16, b + 0.16, y0 - 0.09, y0 + 0.01, 0.11, m)
          span(a - 0.14, b + 0.14, y1 - 0.01, y1 + 0.1, 0.08, m)
          span(c - 0.016, c + 0.016, y0, y1, 0.03, 'iron')
          span(a, b, (y0 + y1) / 2 - 0.016, (y0 + y1) / 2 + 0.016, 0.03, 'iron')
        }
      }

      // A post on each outside corner.
      const [px, py] = pts[(i + pts.length - 1) % pts.length]
      const pl = Math.hypot(ax - px, ay - py) || 1
      const turn = ((ax - px) / pl) * uy - ((ay - py) / pl) * ux
      const outX = nx + (ay - py) / pl
      const outZ = nz - (ax - px) / pl
      if (turn > 0.1 && !indoors(ax + outX * 0.2, ay + outZ * 0.2) && isFree(0.1)) {
        for (const s of [full, stub]) {
          const h = s === full ? WALL_H + 0.03 : STUB_H + 0.03
          const lower = r.floor === 0 ? Math.min(h, 0.62) : 0
          if (lower) s.beam('stone', -0.2, 0.16, -SLAB, lower, -0.02, 0.2)
          s.beam('outTrim', -0.15, 0.12, lower || -SLAB, h, 0, 0.15)
        }
      }

      const make = (s: Side) => {
        const g = new THREE.Group()
        for (const [b, f] of s.faces) {
          const m = f.mesh(pick(b, r.floor))
          if (!m) continue
          m.userData.id = r.id
          if (b === 'hot') m.castShadow = false
          if (b === 'glass') m.castShadow = false
          g.add(m)
        }
        return g
      }
      const side: WallSide = { nx, nz, full: mode === 'down' ? new THREE.Group() : make(full), stub: make(stub) }
      side.full.visible = mode !== 'down'
      side.stub.visible = mode === 'down'
      group.add(side.full, side.stub)
      sides.push(side)

      // An invisible sheet in each free doorway: a click there opens the doorway menu.
      if (buildMode) {
        for (const d of doors.get(r.id)!) {
          const along = (d.x - ax) * ux + (d.y - ay) * uy
          if (Math.abs((d.x - ax) * uy - (d.y - ay) * ux) > 1e-6 || along < 0.5 || along > len - 0.5) continue
          if ((d.o === 'h' && Math.abs(uy) > 1e-6) || (d.o === 'v' && Math.abs(ux) > 1e-6)) continue
          if (same.some((x) => doors.get(x.id)!.some((o) => sameDoor(o, d)))) continue
          const hit = new THREE.Mesh(new THREE.BoxGeometry(2, DOOR_H, 0.3), HIT)
          hit.position.set(d.x, base + DOOR_H / 2, d.y)
          hit.rotation.y = -Math.atan2(uy, ux)
          hit.userData = { id: r.id, door: { roomId: r.id, index: d.index } }
          group.add(hit)
        }
      }
    }
  }
  return { group, sides }
}
/** Not drawn, but the pointer finds it. */
const HIT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

// ---------- floors, stairs and beams ----------
/** Centre of a room, where the stairs are. */
export function roomCentre(r: PlacedRoom): [number, number] {
  const t = ROOM_BY_ID[r.type]
  return r.rot % 180 ? [r.x + t.h / 2, r.y + t.w / 2] : [r.x + t.w / 2, r.y + t.h / 2]
}

export function buildSlab(r: PlacedRoom, rooms: PlacedRoom[], mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape(roomOutline(r).map(([x, y]) => new THREE.Vector2(x, y)))
  // The hole for the stairs that come up from the floor below.
  for (const b of rooms) {
    if (b.floor !== r.floor - 1 || !b.stairs) continue
    const [cx, cy] = roomCentre(b)
    if (inside(roomOutline(r), cx, cy)) shape.holes.push(new THREE.Path().absarc(cx, cy, STAIR_R + 0.08, 0, Math.PI * 2, true))
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: SLAB, bevelEnabled: false, curveSegments: 20 })
  geo.rotateX(Math.PI / 2)
  const m = new THREE.Mesh(geo, mat)
  m.position.y = r.floor * STOREY + SLAB
  m.receiveShadow = m.castShadow = true
  m.userData.id = r.id
  return m
}

export const STAIR_R = 1.12
const STEPS = 15

/** The spiral stairs of the game: a round post, steps and a hand rail. */
export function buildStairs(r: PlacedRoom, mats: HouseMaterials): THREE.Group {
  const g = new THREE.Group()
  const [cx, cy] = roomCentre(r)
  g.position.set(cx, r.floor * STOREY + SLAB, cy)
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.rotation.y = ry
    m.castShadow = m.receiveShadow = true
    m.userData.id = r.id
    g.add(m)
    return m
  }
  add(new THREE.CylinderGeometry(0.2, 0.22, STOREY + 0.9, 12), mats.outTrim, 0, (STOREY + 0.9) / 2, 0)
  for (const y of [0.35, STOREY - 0.4]) add(new THREE.CylinderGeometry(0.245, 0.245, 0.09, 12), mats.iron, 0, y, 0)
  const wedge = new THREE.Shape()
  const half = (Math.PI * 2.5) / STEPS / 2 + 0.05
  wedge.moveTo(0, 0)
  wedge.absarc(0, 0, STAIR_R, -half, half, false)
  const step = new THREE.ExtrudeGeometry(wedge, { depth: 0.09, bevelEnabled: false, curveSegments: 4 }).rotateX(-Math.PI / 2)
  const post = new THREE.CylinderGeometry(0.028, 0.028, 0.86, 6)
  const rail: THREE.Vector3[] = []
  for (let i = 0; i < STEPS; i++) {
    const a = (i / STEPS) * Math.PI * 2.5
    const y = ((i + 1) / STEPS) * STOREY
    add(step, mats.trim, 0, y - 0.09, 0, a)
    const [px, pz] = [Math.cos(a) * (STAIR_R - 0.05), -Math.sin(a) * (STAIR_R - 0.05)]
    add(post, mats.outTrim, px, y + 0.43, pz)
    rail.push(new THREE.Vector3(px, y + 0.88, pz))
  }
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 48, 0.04, 6), mats.trim, 0, 0, 0)
  return g
}

/** Posts below the part of a first-floor room that has no room under it. */
export function buildBeams(r: PlacedRoom, rooms: PlacedRoom[], mats: HouseMaterials): THREE.Group {
  const g = new THREE.Group()
  if (r.floor !== 1) return g
  const below = rooms.filter((o) => o.floor === 0).map(roomOutline)
  const pts = roomOutline(r)
  const [cx, cy] = roomCentre(r)
  for (const [x, y] of pts) {
    // A little to the inside of the corner.
    const px = x + Math.sign(cx - x) * 0.25
    const py = y + Math.sign(cy - y) * 0.25
    if (below.some((b) => inside(b, px, py))) continue
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, h: number, tilt?: [number, number]) => {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(px, h, py)
      if (tilt) {
        m.position.x += tilt[0] * 0.36
        m.position.z += tilt[1] * 0.36
        m.rotation.set(tilt[1] * 0.78, 0, -tilt[0] * 0.78)
      }
      m.castShadow = m.receiveShadow = true
      m.userData.id = r.id
      g.add(m)
    }
    add(new THREE.BoxGeometry(0.3, STOREY, 0.3), mats.outTrim, STOREY / 2)
    add(new THREE.BoxGeometry(0.5, 0.45, 0.5), mats.stone, 0.225)
    for (const t of [[Math.sign(cx - x), 0], [0, Math.sign(cy - y)]] as [number, number][]) add(new THREE.BoxGeometry(0.16, 1.05, 0.16), mats.outTrim, STOREY - 0.4, t)
  }
  return g
}

// ---------- roofs ----------
/**
 * One roof for all rooms of a floor that touch each other. The height at a point follows from its
 * distance to the edge of the house, so hips, ridges and valleys come out right for each shape.
 */
export function buildRoof(floor: number, rooms: PlacedRoom[], mats: HouseMaterials, chimneys: [number, number][]): THREE.Group {
  const g = new THREE.Group()
  const mine = rooms.filter((r) => r.floor === floor).map(roomOutline)
  const upper = rooms.filter((r) => r.floor === floor + 1).map(roomOutline)
  if (!mine.length) return g
  const covered = (x: number, y: number) => upper.some((p) => inside(p, x, y))
  const has = (x: number, y: number) => mine.some((p) => inside(p, x, y)) && !covered(x, y)

  const xs = mine.flat().map((p) => p[0])
  const ys = mine.flat().map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const nx = Math.round((x1 - x0) * 2)
  const ny = Math.round((y1 - y0) * 2)
  // Each half tile has 4 triangles around its centre (n, e, s, w): enough for the round rooms too.
  const D = [[0, -0.17], [0.17, 0], [0, 0.17], [-0.17, 0]]
  const cell = (i: number, j: number) => D.map(([dx, dy]) => has(x0 + (i + 0.5) / 2 + dx, y0 + (j + 0.5) / 2 + dy))
  const cells: boolean[][][] = Array.from({ length: ny + 2 }, (_, j) => Array.from({ length: nx + 2 }, (_, i) => (i && j && i <= nx && j <= ny ? cell(i - 1, j - 1) : [false, false, false, false])))
  const at = (i: number, j: number) => cells[j + 1][i + 1]

  type Seg = { a: [number, number]; b: [number, number]; n: [number, number]; lean: boolean; diag: boolean }
  const segs: Seg[] = []
  const seg = (ax: number, ay: number, bx: number, by: number, ox: number, oy: number, diag = false) => {
    const l = Math.hypot(ox, oy)
    const n: [number, number] = [ox / l, oy / l]
    segs.push({ a: [ax, ay], b: [bx, by], n, diag, lean: covered((ax + bx) / 2 + n[0] * 0.15, (ay + by) / 2 + n[1] * 0.15) })
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [n, e, s, w] = at(i, j)
      const [X, Y] = [x0 + i / 2, y0 + j / 2]
      if (n && !at(i, j - 1)[2]) seg(X, Y, X + 0.5, Y, 0, -1)
      if (s && !at(i, j + 1)[0]) seg(X + 0.5, Y + 0.5, X, Y + 0.5, 0, 1)
      if (w && !at(i - 1, j)[1]) seg(X, Y + 0.5, X, Y, -1, 0)
      if (e && !at(i + 1, j)[3]) seg(X + 0.5, Y, X + 0.5, Y + 0.5, 1, 0)
      const count = [n, e, s, w].filter(Boolean).length
      if (count === 2) {
        if (s && e) seg(X, Y + 0.5, X + 0.5, Y, -1, -1, true)
        else if (s && w) seg(X, Y, X + 0.5, Y + 0.5, 1, -1, true)
        else if (n && w) seg(X + 0.5, Y, X, Y + 0.5, 1, 1, true)
        else if (n && e) seg(X + 0.5, Y + 0.5, X, Y, -1, 1, true)
      }
    }
  const edges = segs.filter((s) => !s.lean)
  const known = new Map<string, number>()
  const height = (x: number, y: number) => {
    const key = `${x}|${y}`
    const hit = known.get(key)
    if (hit !== undefined) return hit
    let d = edges.length ? Infinity : 1
    for (const { a, b, diag } of edges) {
      if (diag) {
        const [vx, vy] = [b[0] - a[0], b[1] - a[1]]
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy)))
        d = Math.min(d, Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t))
      } else {
        const dx = Math.max(Math.min(a[0], b[0]) - x, x - Math.max(a[0], b[0]), 0)
        const dy = Math.max(Math.min(a[1], b[1]) - y, y - Math.max(a[1], b[1]), 0)
        d = Math.min(d, Math.max(dx, dy))
      }
    }
    const h = d <= ROOF_BREAK ? d * SLOPE : ROOF_BREAK * SLOPE + (d - ROOF_BREAK) * SLOPE * 0.3
    known.set(key, h)
    return h
  }
  const top = floor * STOREY + STOREY + 0.02
  const roof = new Faces()
  /** Add a triangle. The rows of tiles or thatch run along the wall, and the picture points to the ridge. */
  const tri = (a: V, b: V, c: V) => {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]))
    if (n.y < 0) return tri(a, c, b)
    const k = 1.27 / ROOF_SPAN
    const uv = ([x, , z]: V): [number, number] => (Math.abs(n.x) > Math.abs(n.z) ? [z / ROOF_SPAN, -x * Math.sign(n.x) * k] : [x / ROOF_SPAN, -z * (Math.sign(n.z) || 1) * k])
    roof.tri(a, b, c, uv(a), uv(b), uv(c))
  }
  const P = (x: number, y: number): V => [x, top + height(x, y), y]
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [n, e, s, w] = at(i, j)
      if (!n && !e && !s && !w) continue
      const [X, Y, X2, Y2] = [x0 + i / 2, y0 + j / 2, x0 + i / 2 + 0.5, y0 + j / 2 + 0.5]
      const m = P(X + 0.25, Y + 0.25)
      if (n) tri(P(X, Y), P(X2, Y), m)
      if (e) tri(P(X2, Y), P(X2, Y2), m)
      if (s) tri(P(X2, Y2), P(X, Y2), m)
      if (w) tri(P(X, Y2), P(X, Y), m)
    }
  // Eaves: the roof goes out over the walls, with a closed edge.
  const nodes = new Map<string, Seg[]>()
  for (const s of edges) for (const p of [s.a, s.b]) nodes.set(p.join('|'), [...(nodes.get(p.join('|')) ?? []), s])
  const outAt = (p: [number, number], s: Seg): [number, number] => {
    const other = nodes.get(p.join('|'))!.filter((o) => o !== s)
    let m = s.n
    if (other.length === 1) {
      const dot = s.n[0] * other[0].n[0] + s.n[1] * other[0].n[1]
      if (dot > -0.5) m = [(s.n[0] + other[0].n[0]) / (1 + dot), (s.n[1] + other[0].n[1]) / (1 + dot)]
    }
    return [p[0] + m[0] * EAVE, p[1] + m[1] * EAVE]
  }
  const rim = new Faces()
  const drop = EAVE * SLOPE
  for (const s of edges) {
    const [oa, ob] = [outAt(s.a, s), outAt(s.b, s)]
    const A: V = [s.a[0], top, s.a[1]]
    const B: V = [s.b[0], top, s.b[1]]
    const OA: V = [oa[0], top - drop, oa[1]]
    const OB: V = [ob[0], top - drop, ob[1]]
    tri(A, B, OB)
    tri(A, OB, OA)
    const low = (p: V): V => [p[0], p[1] - 0.13, p[2]]
    rim.quad(OB, OA, low(OA), low(OB), [0, 0], [1, 0], [1, 1], [0, 1])
    rim.quad(low(OB), low(OA), [A[0], top - 0.1, A[2]], [B[0], top - 0.1, B[2]], [0, 0], [1, 0], [1, 1], [0, 1])
  }
  // Dormers over the doorways of long walls, as in the game.
  const gable = new Faces()
  const beam = new Faces()
  for (const r of rooms) {
    if (r.floor !== floor) continue
    for (const d of roomDoors(r)) {
      const hits = edges.filter((s) => !s.diag && Math.abs((s.a[0] + s.b[0]) / 2 - d.x) <= (d.o === 'h' ? 1.6 : 0.01) && Math.abs((s.a[1] + s.b[1]) / 2 - d.y) <= (d.o === 'v' ? 1.6 : 0.01))
      if (hits.length < 6) continue
      const n = hits[0].n
      const t: [number, number] = [-n[1], n[0]]
      const H = 1.45
      const half = 1.45
      const depth = Math.min(3.6, H / SLOPE)
      if (height(d.x - n[0] * depth, d.y - n[1] * depth) < H - 0.4) continue
      const Q = (along: number, up: number, out: number): V => [d.x + t[0] * along + n[0] * out, top + up, d.y + t[1] * along + n[1] * out]
      const f = 0.12
      gable.tri(Q(half, 0, f), Q(-half, 0, f), Q(0, H, f), [0.1, 0.35], [0.8, 0.35], [0.45, 0.85])
      // Two slopes from the front edge to where they meet the main roof.
      for (const k of [-1, 1]) {
        const e = half + 0.28
        const eh = -0.28 * (H / half)
        tri(Q(k * e, eh, EAVE), Q(0, H + 0.02, EAVE), Q(0, H + 0.02, -depth))
        // The part below the top of the wall stays outside: in the room it would come through the ceiling.
        tri(Q(k * e, eh, EAVE), Q(0, H + 0.02, -depth), Q(k * half, 0.02, -0.02))
        tri(Q(k * e, eh, EAVE), Q(k * half, 0.02, -0.02), Q(k * e, eh, WALL_OUT))
        // The board on the front edge.
        const [a, b, c, dd] = [Q(k * e, eh, EAVE + 0.02), Q(0, H + 0.04, EAVE + 0.02), Q(0, H - 0.18, EAVE + 0.02), Q(k * e, eh - 0.2, EAVE + 0.02)]
        if (k > 0) beam.quad(a, b, c, dd, [0, 0], [1, 0], [1, 1], [0, 1])
        else beam.quad(dd, c, b, a, [0, 0], [1, 0], [1, 1], [0, 1])
      }
    }
  }
  for (const m of [roof.mesh(mats.roof), rim.mesh(mats.ridge), gable.mesh(mats.outUpper), beam.mesh(mats.outTrim)]) if (m) g.add(m)
  // A chimney above each fireplace.
  for (const [x, y] of chimneys) {
    if (!has(x, y)) continue
    const h = height(Math.round(x * 2) / 2, Math.round(y * 2) / 2)
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.8, h + 0.9, 0.8), mats.stone)
    stack.position.set(x, top + (h + 0.9) / 2, y)
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 1), mats.ridge)
    cap.position.set(x, top + h + 0.95, y)
    for (const m of [stack, cap]) {
      m.castShadow = m.receiveShadow = true
      g.add(m)
    }
  }
  return g
}


