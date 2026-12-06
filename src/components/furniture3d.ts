// Simple 3D shapes for furniture, made from boxes, cylinders, cones and spheres.
// One function for each shape kind. Local space: x is the width, z is the depth, y is up.
// The back of a piece is at -z (bed headboard, chair back, the wall side of a bookcase).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { pathStones, type PathInfo } from '../lib/paths'
import { shade, type Kind, type Look } from '../lib/furnitureLook'

const BOX = new THREE.BoxGeometry(1, 1, 1)
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 18)
const TAPER = new THREE.CylinderGeometry(0.5, 0.36, 1, 18)
const CONE = new THREE.ConeGeometry(0.5, 1, 16)
const BALL = new THREE.SphereGeometry(0.5, 18, 12)
const PYRAMID = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4)

/** All pieces use these geometries (each mesh has its own scale): do not dispose them on a rebuild. */
export const SHARED_GEOMETRY = new Set<THREE.BufferGeometry>([BOX, CYL, TAPER, CONE, BALL, PYRAMID])

/** One geometry for all the stones of a path variant (one mesh for each path piece, not one for each stone). */
const STONE = new THREE.CylinderGeometry(0.5, 0.56, 1, 7)
const stoneCache = new Map<string, THREE.BufferGeometry>()
function stonesGeometry(info: PathInfo, w: number, d: number): THREE.BufferGeometry {
  const key = `${info.variant}|${info.seed}|${w}|${d}`
  let geo = stoneCache.get(key)
  if (!geo) {
    const parts = pathStones(info, w, d).map((s, i) => {
      const height = 0.05 + (i % 3) * 0.012
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(s.x - w / 2, height / 2, s.y - d / 2),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -s.turn),
        // A little smaller than on the 2D plan: with no outlines, stones that touch look like one slab.
        new THREE.Vector3(s.r * 2 * s.stretch * 0.86, height, ((s.r * 2) / s.stretch) * 0.86),
      )
      const stone = STONE.clone().applyMatrix4(m)
      // Each stone has its own shade (a vertex colour that the material colour is multiplied by).
      const tone = 0.74 + ((i * 37) % 27) / 100
      stone.setAttribute('color', new THREE.BufferAttribute(new Float32Array(stone.attributes.position.count * 3).fill(tone), 3))
      return stone
    })
    geo = parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry()
    parts.forEach((p) => p.dispose())
    stoneCache.set(key, geo)
    SHARED_GEOMETRY.add(geo)
  }
  return geo
}

type Extra = Partial<THREE.MeshStandardMaterialParameters>
export type MatFn = (color: number, extra?: Extra) => THREE.Material

const glow = (c: number): Extra => ({ emissive: c, emissiveIntensity: 0.9 })
const GLASS: Extra = { transparent: true, opacity: 0.4, roughness: 0.2 }
const WHITE = 0xece6d8
const DARK = 0x1c1814
const FLAME = 0xffa23c
const GOLD = 0xd9b23c
const LEAF = 0x4f9a48
const BARK = 0x6b4a2e

/** Builder: each helper adds one mesh. y is the BOTTOM of the mesh. */
class Shape {
  g = new THREE.Group()
  /** Usable width and depth (the footprint with a small margin). */
  W: number
  D: number
  /** Smaller of W and D. */
  S: number
  main: number
  trim: number
  accent: number
  tall: boolean
  /** Footprint in tiles, with no margin. */
  w: number
  d: number
  path?: PathInfo
  private mat: MatFn
  constructor(w: number, d: number, look: Look, mat: MatFn) {
    this.W = w - 0.14
    this.D = d - 0.14
    this.S = Math.min(this.W, this.D)
    this.main = look.main
    this.trim = look.trim
    this.accent = look.accent
    this.tall = look.tall
    this.w = w
    this.d = d
    this.path = look.path
    this.mat = mat
  }
  material(c: number, extra?: Extra) {
    return this.mat(c, extra)
  }
  private add(geo: THREE.BufferGeometry, c: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, extra?: Extra) {
    const m = new THREE.Mesh(geo, this.mat(c, extra))
    m.scale.set(sx, sy, sz)
    m.position.set(x, y + sy / 2, z)
    this.g.add(m)
    return m
  }
  box(c: number, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, extra?: Extra) {
    return this.add(BOX, c, sx, sy, sz, x, y, z, extra)
  }
  cyl(c: number, r: number, h: number, x = 0, y = 0, z = 0, extra?: Extra) {
    return this.add(CYL, c, r * 2, h, r * 2, x, y, z, extra)
  }
  /** Cylinder that is narrower at the bottom (pots, bowls). */
  taper(c: number, r: number, h: number, x = 0, y = 0, z = 0) {
    return this.add(TAPER, c, r * 2, h, r * 2, x, y, z)
  }
  cone(c: number, r: number, h: number, x = 0, y = 0, z = 0, extra?: Extra) {
    return this.add(CONE, c, r * 2, h, r * 2, x, y, z, extra)
  }
  pyramid(c: number, sx: number, h: number, sz: number, x = 0, y = 0, z = 0) {
    return this.add(PYRAMID, c, sx, h, sz, x, y, z)
  }
  ball(c: number, r: number, x = 0, y = 0, z = 0, extra?: Extra, squash = 1) {
    return this.add(BALL, c, r * 2, r * 2 * squash, r * 2, x, y, z, extra)
  }
  /** Four legs under a top of size w x d. */
  legs(c: number, w: number, d: number, h: number, t = 0.08) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(c, t, h, t, sx * (w / 2 - t / 2 - 0.02), 0, sz * (d / 2 - t / 2 - 0.02))
  }
  flame(x: number, y: number, z: number, r = 0.07) {
    this.cone(FLAME, r, r * 3, x, y, z, glow(FLAME))
  }
}

const BOOKS = [0x8a3a32, 0x3a5a8a, 0x4a7a4a, 0xb0903a, 0x6a4a7a]

const BUILDERS: Record<Kind, (s: Shape) => void> = {
  bed(s) {
    const { W, D } = s
    s.legs(s.trim, W, D, 0.14)
    s.box(s.main, W, 0.2, D, 0, 0.12)
    s.box(WHITE, W - 0.1, 0.14, D - 0.14, 0, 0.32)
    s.box(s.accent, W - 0.06, 0.16, D * 0.56, 0, 0.32, D * 0.19)
    const pillows = W > 1.5 ? [-W / 4, W / 4] : [0]
    for (const x of pillows) s.box(WHITE, Math.min(0.62, W * 0.7), 0.1, 0.3, x, 0.46, -D / 2 + 0.32)
    s.box(s.main, W, 0.95, 0.1, 0, 0, -D / 2 + 0.05)
    s.box(s.trim, W + 0.02, 0.06, 0.12, 0, 0.95, -D / 2 + 0.05)
    s.box(s.main, W, 0.48, 0.08, 0, 0, D / 2 - 0.04)
  },
  table(s) {
    s.legs(s.trim, s.W, s.D, 0.72)
    s.box(s.main, s.W, 0.08, s.D, 0, 0.72)
  },
  roundtable(s) {
    s.cyl(s.trim, s.S * 0.22, 0.05)
    s.cyl(s.trim, 0.07, 0.7, 0, 0.05)
    s.cyl(s.main, s.S / 2, 0.08, 0, 0.72)
  },
  desk(s) {
    s.legs(s.trim, s.W, s.D, 0.72)
    s.box(s.main, s.W, 0.08, s.D, 0, 0.72)
    s.box(s.main, s.W * 0.34, 0.5, s.D - 0.1, s.W * 0.3, 0.22)
    s.box(s.trim, 0.1, 0.03, 0.03, s.W * 0.3, 0.5, s.D / 2 - 0.03)
    s.box(WHITE, 0.3, 0.02, 0.22, -s.W * 0.15, 0.8)
  },
  workbench(s) {
    s.legs(s.trim, s.W, s.D, 0.8, 0.1)
    s.box(s.main, s.W, 0.1, s.D, 0, 0.8)
    s.box(s.main, s.W, 0.55, 0.06, 0, 0.9, -s.D / 2 + 0.03)
    s.box(s.trim, s.W - 0.1, 0.05, s.D - 0.1, 0, 0.25)
    s.box(0x9aa1a8, 0.2, 0.08, 0.12, -s.W * 0.2, 0.9)
    s.box(s.accent, 0.14, 0.14, 0.14, s.W * 0.22, 0.9)
  },
  chair(s) {
    const S = Math.min(s.S, 0.6)
    s.legs(s.trim, S, S, 0.45, 0.06)
    s.box(s.main, S, 0.07, S, 0, 0.45)
    s.box(s.main, S, 0.55, 0.06, 0, 0.52, -S / 2 + 0.03)
  },
  throne(s) {
    const S = Math.min(s.S, 0.8)
    s.box(s.main, S, 0.45, S)
    s.box(s.accent, S - 0.24, 0.07, S - 0.2, 0, 0.45, 0.04)
    s.box(s.main, S, 1.3, 0.12, 0, 0.45, -S / 2 + 0.06)
    for (const x of [-1, 1]) s.box(s.main, 0.1, 0.3, S - 0.1, x * (S / 2 - 0.05), 0.45, 0.05)
    s.ball(s.trim, 0.09, 0, 1.75, -S / 2 + 0.06)
  },
  bench(s) {
    const long = s.W >= s.D
    const L = long ? s.W : s.D
    const T = Math.min(long ? s.D : s.W, 0.55)
    const b = (c: number, l: number, h: number, t: number, a = 0, y = 0, o = 0) => (long ? s.box(c, l, h, t, a, y, o) : s.box(c, t, h, l, o, y, a))
    for (const a of [-1, 1]) b(s.trim, 0.08, 0.42, T, a * (L / 2 - 0.08))
    b(s.main, L, 0.07, T, 0, 0.42)
    b(s.main, L, 0.42, 0.06, 0, 0.5, -T / 2 + 0.03)
  },
  stool(s) {
    s.legs(s.trim, 0.4, 0.4, 0.42, 0.05)
    s.cyl(s.main, 0.24, 0.07, 0, 0.42)
  },
  bookcase(s) {
    const d = Math.min(s.D, 0.45)
    const z = -s.D / 2 + d / 2
    const h = 1.9
    s.box(s.main, s.W, h, d, 0, 0, z)
    s.box(s.trim, s.W + 0.04, 0.06, d + 0.04, 0, h, z)
    for (let i = 0; i < 4; i++) {
      s.box(DARK, s.W - 0.14, 0.34, 0.03, 0, 0.14 + i * 0.44, z + d / 2)
      s.box(BOOKS[i % BOOKS.length], (s.W - 0.2) * (0.6 + 0.1 * ((i * 3) % 4)), 0.26, 0.05, -0.02 * i, 0.15 + i * 0.44, z + d / 2 + 0.01)
    }
  },
  cabinet(s) {
    const h = 0.95
    s.box(s.main, s.W, h, s.D)
    s.box(s.trim, s.W + 0.04, 0.05, s.D + 0.04, 0, h)
    for (let i = 0; i < 3; i++) {
      s.box(shade(s.main, 0.8), s.W - 0.12, 0.24, 0.02, 0, 0.08 + i * 0.29, s.D / 2)
      s.ball(s.trim, 0.035, 0, 0.17 + i * 0.29, s.D / 2 + 0.02)
    }
  },
  tallcabinet(s) {
    const h = 1.9
    s.box(s.main, s.W, h, s.D)
    s.box(s.trim, s.W + 0.04, 0.06, s.D + 0.04, 0, h)
    s.box(s.trim, s.W + 0.02, 0.08, s.D + 0.02)
    s.box(shade(s.main, 0.6), 0.02, h - 0.3, 0.02, 0, 0.15, s.D / 2)
    for (const x of [-0.06, 0.06]) s.ball(s.trim, 0.035, x, 0.95, s.D / 2 + 0.02)
  },
  chest(s) {
    const w = s.W * 0.92
    const d = s.D * 0.72
    s.box(s.main, w, 0.36, d)
    s.box(shade(s.main, 1.15), w, 0.14, d, 0, 0.36)
    for (const x of [-w * 0.3, w * 0.3]) s.box(s.trim, 0.06, 0.52, d + 0.02, x)
    s.box(GOLD, 0.09, 0.1, 0.03, 0, 0.3, d / 2 + 0.01)
  },
  barrel(s) {
    const r = Math.min(s.S / 2, 0.34)
    s.cyl(s.main, r, 0.85)
    for (const y of [0.15, 0.62]) s.cyl(0x4a4a4f, r + 0.015, 0.06, 0, y)
    s.cyl(shade(s.main, 0.7), r - 0.04, 0.02, 0, 0.85)
  },
  screen(s) {
    const n = Math.max(2, Math.round(s.W / 0.5))
    const pw = s.W / n
    for (let i = 0; i < n; i++) {
      const p = s.box(s.main, pw - 0.02, 1.6, 0.05, -s.W / 2 + pw * (i + 0.5), 0.05, i % 2 ? 0.06 : -0.06)
      p.rotation.y = i % 2 ? 0.25 : -0.25
      s.box(s.accent, pw - 0.14, 1.1, 0.06, -s.W / 2 + pw * (i + 0.5), 0.4, i % 2 ? 0.06 : -0.06).rotation.y = p.rotation.y
    }
  },
  clock(s) {
    s.box(s.main, 0.5, 0.2, 0.34)
    s.box(s.main, 0.38, 1.2, 0.26, 0, 0.2)
    s.box(s.main, 0.5, 0.5, 0.32, 0, 1.4)
    s.pyramid(s.trim, 0.54, 0.16, 0.36, 0, 1.9)
    const face = s.cyl(WHITE, 0.17, 0.03, 0, 1.635, 0.16)
    face.rotation.x = Math.PI / 2
    s.ball(GOLD, 0.06, 0, 0.5, 0.14)
  },
  organ(s) {
    const d = Math.min(s.D, 0.6)
    const z = -s.D / 2 + d / 2
    s.box(s.main, s.W, 1.05, d, 0, 0, z)
    s.box(WHITE, s.W * 0.55, 0.05, 0.22, 0, 0.72, z + d / 2 + 0.11)
    const n = Math.max(5, Math.round(s.W * 3))
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      s.cyl(GOLD, 0.05, 0.5 + 0.9 * (1 - Math.abs(t - 0.5) * 2), -s.W / 2 + 0.12 + t * (s.W - 0.24), 1.05, z)
    }
  },
  fireplace(s) {
    const d = Math.min(s.D, 0.55)
    const z = -s.D / 2 + d / 2
    s.box(s.main, s.W, 1.4, d, 0, 0, z)
    s.box(DARK, s.W * 0.55, 0.8, 0.04, 0, 0, z + d / 2)
    s.flame(0, 0.02, z + d / 2 + 0.03, 0.13)
    s.box(s.trim, s.W + 0.08, 0.08, d + 0.1, 0, 1.4, z)
    s.box(s.main, s.W * 0.5, 0.95, d * 0.8, 0, 1.48, z)
  },
  range(s) {
    s.box(s.main, s.W, 0.85, s.D)
    s.box(DARK, s.W - 0.16, 0.03, s.D - 0.2, 0, 0.85)
    s.box(DARK, s.W * 0.5, 0.36, 0.03, 0, 0.2, s.D / 2)
    s.box(FLAME, s.W * 0.4, 0.08, 0.035, 0, 0.24, s.D / 2, glow(FLAME))
    s.cyl(s.main, 0.09, 1.3, s.W / 2 - 0.16, 0.85, -s.D / 2 + 0.14)
  },
  campfire(s) {
    const r = Math.min(s.S / 2, 0.4)
    s.cyl(0x7d7d80, r, 0.08)
    for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) s.box(BARK, r * 1.7, 0.1, 0.1, 0, 0.08).rotation.y = a
    s.flame(0, 0.16, 0, r * 0.45)
  },
  altar(s) {
    s.box(shade(s.main, 0.85), s.W, 0.2, s.D)
    s.box(s.main, s.W - 0.22, 0.65, s.D - 0.22, 0, 0.2)
    s.box(s.accent, s.W - 0.14, 0.04, (s.D - 0.22) * 0.6, 0, 0.85)
    for (const x of [-1, 1]) {
      s.cyl(WHITE, 0.035, 0.2, x * (s.W / 2 - 0.3), 0.89)
      s.flame(x * (s.W / 2 - 0.3), 1.09, 0, 0.03)
    }
    s.ball(GOLD, 0.09, 0, 0.92)
  },
  brazier(s) {
    s.cyl(s.main, 0.16, 0.06)
    s.cyl(s.main, 0.05, 0.9, 0, 0.06)
    s.taper(s.trim, 0.22, 0.16, 0, 0.94)
    s.flame(0, 1.08, 0, 0.13)
  },
  lamp(s) {
    s.cyl(s.main, 0.15, 0.06)
    s.cyl(s.main, 0.04, 1.4, 0, 0.06)
    s.ball(0xffe08a, 0.15, 0, 1.42, 0, glow(0xffd060))
    s.cone(s.main, 0.13, 0.1, 0, 1.7)
  },
  candles(s) {
    s.cyl(s.main, 0.2, 0.04)
    const spots: [number, number, number][] = [[-0.09, 0.3, 0.02], [0.08, 0.22, -0.06], [0.02, 0.36, 0.1]]
    for (const [x, h, z] of spots) {
      s.cyl(s.accent, 0.04, h, x, 0.04, z)
      s.flame(x, 0.04 + h, z, 0.03)
    }
  },
  lectern(s) {
    s.box(s.trim, 0.46, 0.08, 0.46)
    s.box(s.main, 0.14, 1.0, 0.14, 0, 0.08)
    s.box(s.main, 0.56, 0.06, 0.44, 0, 1.1).rotation.x = 0.45
    s.box(WHITE, 0.36, 0.03, 0.28, 0, 1.16, 0.01).rotation.x = 0.45
  },
  cauldron(s) {
    const r = Math.min(s.S / 2, 0.42)
    for (const a of [0, 2.1, 4.2]) s.cyl(s.main, 0.04, 0.2, Math.cos(a) * r * 0.6, 0, Math.sin(a) * r * 0.6)
    s.ball(s.main, r, 0, 0.12, 0, undefined, 0.8)
    s.cyl(s.accent, r * 0.72, 0.03, 0, 0.12 + r * 1.3, 0, glow(s.accent))
  },
  sink(s) {
    s.box(s.main, s.W, 0.85, s.D)
    s.box(WHITE, s.W - 0.2, 0.04, s.D - 0.2, 0, 0.85)
    s.box(s.accent, s.W - 0.32, 0.02, s.D - 0.32, 0, 0.88, 0, GLASS)
    s.cyl(0x9aa1a8, 0.03, 0.22, 0, 0.89, -s.D / 2 + 0.14)
  },
  portal(s) {
    const z = 0
    s.box(shade(s.main, 0.8), s.W, 0.1, Math.min(s.D, 0.9), 0, 0, z)
    for (const x of [-1, 1]) s.box(s.main, 0.2, 2.0, 0.24, x * (s.W / 2 - 0.1), 0.1, z)
    s.box(s.main, s.W, 0.22, 0.28, 0, 2.1, z)
    s.box(s.accent, s.W - 0.4, 2.0, 0.05, 0, 0.1, z, { ...glow(s.accent), transparent: true, opacity: 0.8 })
  },
  orb(s) {
    const r = Math.min(s.S * 0.28, 0.5)
    s.cyl(shade(s.main, 0.8), s.S * 0.42, 0.12)
    s.taper(s.main, s.S * 0.2, 0.7, 0, 0.12)
    s.ball(s.accent, r, 0, 0.86, 0, glow(s.accent))
  },
  ring(s) {
    const r = s.S / 2 - 0.2
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      s.cyl(WHITE, 0.035, 0.12, Math.cos(a) * r, 0, Math.sin(a) * r)
      s.ball(s.accent, 0.09, Math.cos(a) * r, 0.1, Math.sin(a) * r, undefined, 0.6)
    }
  },
  stand(s) {
    s.cyl(0xa07c50, 0.24, 0.06)
    s.cyl(0xa07c50, 0.04, 1.25, 0, 0.06)
    s.box(s.main, 0.5, 0.55, 0.26, 0, 0.8)
    s.box(s.main, 0.7, 0.12, 0.2, 0, 1.25)
    s.ball(s.main, 0.16, 0, 1.4)
  },
  statue(s) {
    const k = Math.min(Math.max(s.S, 0.7), 2.4)
    s.box(shade(s.main, 0.85), 0.7 * k, 0.25 * k, 0.7 * k)
    s.taper(s.main, 0.2 * k, 0.75 * k, 0, 0.25 * k).rotation.x = Math.PI
    s.box(s.main, 0.55 * k, 0.12 * k, 0.2 * k, 0, 0.85 * k)
    s.ball(s.main, 0.16 * k, 0, 1.0 * k)
  },
  pedestal(s) {
    const k = Math.min(Math.max(s.S, 0.7), 2.2)
    s.box(shade(s.main, 0.85), 0.6 * k, 0.12 * k, 0.6 * k)
    s.cyl(s.main, 0.2 * k, 0.75 * k, 0, 0.12 * k)
    s.box(shade(s.main, 0.85), 0.56 * k, 0.1 * k, 0.56 * k, 0, 0.87 * k)
  },
  trophy(s) {
    const k = Math.min(Math.max(s.S, 0.7), 2.2)
    s.box(shade(s.main, 0.85), 0.56 * k, 0.1 * k, 0.56 * k)
    s.cyl(s.main, 0.18 * k, 0.6 * k, 0, 0.1 * k)
    s.box(shade(s.main, 0.85), 0.5 * k, 0.08 * k, 0.5 * k, 0, 0.7 * k)
    s.taper(s.accent, 0.14 * k, 0.22 * k, 0, 0.78 * k)
    s.ball(s.accent, 0.07 * k, 0, 1.0 * k)
  },
  case(s) {
    s.box(s.main, s.W, 0.8, s.D)
    s.ball(s.accent, 0.12, 0, 0.82)
    s.box(0x9fd0ff, s.W - 0.06, 0.5, s.D - 0.06, 0, 0.8, 0, GLASS)
    s.box(s.trim, s.W, 0.04, s.D, 0, 1.3)
  },
  tank(s) {
    s.box(s.main, s.W, 0.5, s.D)
    s.box(s.accent, s.W - 0.08, 0.6, s.D - 0.08, 0, 0.5, 0, GLASS)
    s.ball(0xe08a2e, 0.06, s.W * 0.15, 0.75, 0)
    s.box(s.trim, s.W, 0.05, s.D, 0, 1.1)
  },
  sphere(s) {
    const r = Math.min(s.S / 2, 0.9)
    s.cyl(shade(s.main, 0.7), r * 0.6, 0.12)
    s.ball(s.main, r, 0, 0.1)
    s.ball(0x9fd0ff, r * 0.3, 0, 0.1 + r * 0.7, r * 0.82, GLASS)
  },
  pethouse(s) {
    const w = s.W * 0.86
    const d = s.D * 0.86
    s.box(s.main, w, 0.6, d)
    s.pyramid(s.trim, w + 0.14, 0.42, d + 0.14, 0, 0.6)
    s.box(DARK, Math.min(0.36, w * 0.4), 0.38, 0.03, 0, 0, d / 2)
  },
  tree(s) {
    const k = Math.max(1, Math.min(s.S, 2))
    s.cyl(BARK, 0.16 * k, 1.5 * k)
    s.ball(s.accent, 0.95 * k, 0, 1.2 * k, 0, undefined, 0.85)
    s.ball(shade(s.accent, 0.88), 0.65 * k, 0.5 * k, 1.9 * k, 0.2 * k)
    s.ball(shade(s.accent, 1.1), 0.6 * k, -0.45 * k, 2.1 * k, -0.25 * k)
  },
  deadtree(s) {
    s.cyl(0x5a4a3a, 0.14, 1.6)
    const branches: [number, number, number][] = [[0.7, 1.0, 0.8], [-0.7, 1.2, 0.7], [0.4, 1.5, 0.6]]
    for (const [tilt, y, len] of branches) {
      const b = s.cyl(0x5a4a3a, 0.05, len, Math.sin(tilt) * len * 0.45, y, 0)
      b.rotation.z = -tilt
    }
  },
  conifer(s) {
    const k = Math.max(1, Math.min(s.S, 1.6))
    s.cyl(BARK, 0.1 * k, 0.4 * k)
    for (let i = 0; i < 3; i++) s.cone(shade(0x2f7a3e, 1 + i * 0.08), (0.62 - i * 0.14) * k, 0.8 * k, 0, (0.3 + i * 0.5) * k)
    s.ball(GOLD, 0.08 * k, 0, 2.05 * k, 0, glow(GOLD))
    for (const [x, y, z, c] of [[0.3, 0.7, 0.3, 0xd04a3a], [-0.32, 0.9, 0.2, 0x3f6fc4], [0.1, 1.3, 0.3, 0xe0c040]] as const) s.ball(c, 0.06 * k, x * k, y * k, z * k)
  },
  plant(s) {
    s.taper(s.main, 0.2, 0.28)
    s.ball(LEAF, 0.3, 0, 0.26)
    s.ball(shade(LEAF, 0.85), 0.2, 0.14, 0.5, 0.06)
    for (const [x, y, z] of [[0.16, 0.66, 0.14], [-0.2, 0.58, 0.1], [0.02, 0.76, -0.14]] as const) s.ball(s.accent, 0.07, x, y, z)
  },
  bush(s) {
    const r = s.S / 2
    s.ball(LEAF, r * 0.9, 0, 0, 0, undefined, 0.8)
    s.ball(shade(LEAF, 0.85), r * 0.6, r * 0.35, r * 0.5, r * 0.25)
    s.ball(shade(LEAF, 1.12), r * 0.55, -r * 0.4, r * 0.55, -r * 0.2)
  },
  mushroom(s) {
    for (const [x, z, k] of [[0, 0, 1], [0.22, 0.16, 0.6], [-0.2, 0.12, 0.7]] as const) {
      s.cyl(WHITE, 0.05 * k, 0.26 * k, x, 0, z)
      s.ball(s.accent, 0.17 * k, x, 0.2 * k, z, undefined, 0.6)
    }
  },
  hedge(s) {
    const h = s.tall ? 1.8 : 0.8
    s.box(s.main, s.W, h, s.D)
    s.box(shade(s.main, 1.12), s.W - 0.1, 0.1, s.D - 0.1, 0, h)
  },
  fence(s) {
    const alongX = s.W >= s.D
    const L = alongX ? s.W : s.D
    const put = (c: number, along: number, h: number, t: number, a: number, y: number) => (alongX ? s.box(c, along, h, t, a, y) : s.box(c, t, h, along, 0, y, a))
    const n = Math.max(2, Math.round(L / 0.33) + 1)
    for (let i = 0; i < n; i++) put(s.main, 0.07, 0.95, 0.05, -L / 2 + 0.04 + (i * (L - 0.08)) / (n - 1), 0)
    for (const y of [0.25, 0.7]) put(s.trim, L, 0.06, 0.04, 0, y)
  },
  kerb(s) {
    s.box(s.main, s.W, 0.14, s.D)
  },
  gardenwall(s) {
    const alongX = s.W >= s.D
    const L = alongX ? s.W : s.D
    const t = 0.36
    if (alongX) {
      s.box(s.main, L, 0.85, t)
      s.box(s.trim, L + 0.04, 0.08, t + 0.08, 0, 0.85)
    } else {
      s.box(s.main, t, 0.85, L)
      s.box(s.trim, t + 0.08, 0.08, L + 0.04, 0, 0.85)
    }
  },
  fountain(s) {
    const r = s.S / 2
    s.cyl(s.main, r, 0.34)
    s.cyl(s.accent, r - 0.1, 0.03, 0, 0.33, 0, GLASS)
    s.cyl(s.main, Math.max(0.08, r * 0.14), 0.8, 0, 0.3)
    s.taper(s.main, r * 0.42, 0.1, 0, 1.1)
    s.ball(s.accent, r * 0.16, 0, 1.18, 0, GLASS)
  },
  well(s) {
    const r = Math.min(s.S / 2, 0.8)
    s.cyl(s.main, r, 0.6)
    s.cyl(s.accent, r - 0.12, 0.03, 0, 0.5, 0, GLASS)
    for (const x of [-1, 1]) s.box(0xa07c50, 0.08, 1.2, 0.08, x * (r - 0.05), 0.6)
    s.pyramid(0x7a4a32, r * 2.3, 0.5, r * 2.3, 0, 1.8)
  },
  castle(s) {
    const w = s.W - 0.5
    const d = s.D - 0.5
    s.box(s.main, w, 0.6, d)
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        s.cyl(s.main, 0.26, 1.0, (x * w) / 2, 0, (z * d) / 2)
        s.cone(shade(s.main, 0.85), 0.3, 0.4, (x * w) / 2, 1.0, (z * d) / 2)
      }
    s.box(s.main, w * 0.4, 0.5, d * 0.4, 0, 0.6)
  },
  rock(s) {
    const r = s.S / 2
    s.ball(s.main, r * 0.9, 0, 0, 0, undefined, 0.6)
    s.ball(shade(s.main, 0.85), r * 0.5, r * 0.45, 0, r * 0.3, undefined, 0.7)
  },
  obelisk(s) {
    s.box(shade(s.main, 0.85), 0.5, 0.12, 0.5)
    s.box(s.main, 0.32, 1.5, 0.32, 0, 0.12)
    s.pyramid(s.main, 0.32, 0.3, 0.32, 0, 1.62)
  },
  headstone(s) {
    s.box(shade(s.main, 0.85), 0.6, 0.08, 0.3)
    s.box(s.main, 0.5, 0.55, 0.14, 0, 0.08)
    const top = s.cyl(s.main, 0.25, 0.14, 0, 0.56)
    top.rotation.x = Math.PI / 2
  },
  balloons(s) {
    const cols = [s.accent, 0xe0c040, 0x3f6fc4]
    for (const [i, [x, h, z]] of ([[0, 1.5, 0], [0.2, 1.25, 0.12], [-0.18, 1.3, -0.1]] as const).entries()) {
      s.cyl(WHITE, 0.008, h, x, 0, z)
      s.ball(cols[i], 0.17, x, h - 0.05, z, undefined, 1.15)
    }
  },
  presents(s) {
    const k = Math.max(0.8, s.S * 0.6)
    const boxes: [number, number, number, number, number][] = [[0, 0, 0.5, 0.36, s.accent], [0.34, 0.2, 0.34, 0.26, 0x3f6fc4], [-0.3, 0.26, 0.3, 0.24, 0x4f9a48], [0.02, -0.02, 0.3, 0.22, 0xe0c040]]
    boxes.forEach(([x, z, w, h, c], i) => {
      const y = i === 3 ? 0.36 * k : 0
      s.box(c, w * k, h * k, w * k, x * k, y, z * k)
      s.box(WHITE, w * k + 0.01, h * k + 0.01, 0.05 * k, x * k, y, z * k)
    })
  },
  pumpkin(s) {
    const r = Math.min(s.S / 2, 0.4)
    s.ball(s.main, r, 0, 0, 0, undefined, 0.78)
    s.cyl(0x4f7a3a, 0.035, 0.12, 0, r * 1.5)
  },
  cannon(s) {
    s.box(0xa07c50, 0.5, 0.3, 0.7)
    const barrel = s.cyl(s.main, 0.14, 0.95, 0, 0.3, 0.1)
    barrel.rotation.x = 1.1
    s.ball(s.accent, 0.1, 0, 0.75, 0.5)
  },
  box(s) {
    s.box(s.main, s.W, 0.8, s.D)
    s.box(s.trim, s.W + 0.03, 0.05, s.D + 0.03, 0, 0.8)
  },

  // ---- floor covers
  rug(s) {
    s.box(s.main, s.W + 0.1, 0.025, s.D + 0.1)
    s.box(shade(s.main, 1.3), s.W - 0.3, 0.03, s.D - 0.3)
    s.box(shade(s.main, 0.75), Math.max(0.2, s.W - 0.9), 0.035, Math.max(0.2, s.D - 0.9))
  },
  roundrug(s) {
    s.cyl(s.main, s.S / 2 + 0.05, 0.025)
    s.cyl(shade(s.main, 1.3), s.S / 2 - 0.15, 0.03)
    s.cyl(shade(s.main, 0.75), s.S / 4, 0.035)
  },
  ground(s) {
    s.box(s.main, s.W + 0.14, 0.03, s.D + 0.14)
  },
  cobble(s) {
    if (!s.path) return
    s.g.add(new THREE.Mesh(stonesGeometry(s.path, s.w, s.d), s.material(s.main, { vertexColors: true })))
  },

  // ---- wall pieces: flat against the back (-z), at eye height
  painting(s) {
    const z = -s.D / 2 + 0.04
    const w = Math.min(s.W, 1.3)
    s.box(s.trim, w, 0.8, 0.05, 0, 1.1, z)
    s.box(s.accent, w - 0.14, 0.66, 0.06, 0, 1.17, z)
    s.box(shade(s.accent, 1.3), (w - 0.14) * 0.5, 0.2, 0.065, -w * 0.1, 1.5, z)
  },
  shelf(s) {
    const z = -s.D / 2 + 0.16
    s.box(s.main, s.W, 0.05, 0.3, 0, 1.3, z)
    for (const x of [-1, 1]) s.box(s.trim, 0.04, 0.16, 0.24, x * (s.W / 2 - 0.1), 1.14, z)
    s.taper(0xb5673f, 0.07, 0.14, -s.W * 0.25, 1.35, z)
    s.box(BOOKS[1], 0.16, 0.2, 0.14, s.W * 0.1, 1.35, z)
    s.box(BOOKS[0], 0.05, 0.22, 0.14, s.W * 0.1 + 0.12, 1.35, z)
  },
  wallclock(s) {
    const z = -s.D / 2 + 0.05
    const rim = s.cyl(s.main, 0.26, 0.06, 0, 1.45, z)
    rim.rotation.x = Math.PI / 2
    const face = s.cyl(WHITE, 0.21, 0.07, 0, 1.445, z)
    face.rotation.x = Math.PI / 2
    s.box(DARK, 0.02, 0.15, 0.01, 0, 1.48, z + 0.04)
  },
  banner(s) {
    const z = -s.D / 2 + 0.05
    s.cyl(s.trim, 0.025, 0.7, 0, 1.85, z).rotation.z = Math.PI / 2
    s.box(s.accent, 0.56, 1.1, 0.03, 0, 1.1, z)
    s.box(GOLD, 0.2, 0.2, 0.035, 0, 1.6, z)
  },
  shield(s) {
    const z = -s.D / 2 + 0.05
    const d = s.cyl(s.main, 0.28, 0.06, 0, 1.35, z)
    d.rotation.x = Math.PI / 2
    s.ball(s.trim, 0.07, 0, 1.31, z + 0.03)
  },
  garland(s) {
    const z = -s.D / 2 + 0.06
    const n = Math.max(3, Math.round(s.W * 3))
    const cols = [s.accent, 0xd04a3a, 0x3f6fc4, 0x4f9a48]
    s.box(DARK, s.W, 0.015, 0.015, 0, 2.05, z)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      s.ball(cols[i % cols.length], 0.06, -s.W / 2 + t * s.W, 1.95 - Math.sin(t * Math.PI) * 0.12, z)
    }
  },
  walllight(s) {
    const z = -s.D / 2 + 0.1
    s.box(s.main, 0.08, 0.3, 0.06, 0, 1.4, z - 0.06)
    s.taper(s.main, 0.09, 0.1, 0, 1.6, z)
    s.flame(0, 1.7, z, 0.06)
  },
  plaque(s) {
    const z = -s.D / 2 + 0.04
    s.box(s.main, 0.5, 0.6, 0.05, 0, 1.2, z)
    s.ball(s.accent, 0.15, 0, 1.38, z + 0.1)
  },
}

/**
 * Build the 3D shape of one piece. w and d are the footprint in tiles (not turned).
 * The shape is centred on x and z, and its bottom is at y = 0.
 */
export function buildFurniture(look: Look, w: number, d: number, mat: MatFn): THREE.Group {
  const s = new Shape(w, d, look, mat)
  BUILDERS[look.kind](s)
  return s.g
}
