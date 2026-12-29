// 3D shapes for furniture. Each shape is built from a few simple solids (rounded boxes,
// cylinders, cones, spheres, rings) so the whole house stays light to draw.
// One function for each shape kind. Local space: x is the width, z is the depth, y is up.
// The back of a piece is at -z (bed headboard, chair back, the wall side of a bookcase).
// The key game pieces follow the in-game pictures on the RuneScape Wiki.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { shade, type Kind, type Look } from '../lib/furnitureLook'
import { pathStones, type PathInfo } from '../lib/paths'
import { lodge, PEPPERMINT, swirl, type Picture } from '../lib/pictures'
import { flameMaterial, pictureMaterial } from './pictureMaterial'

/** Geometries are made one time for each size and used by all pieces: do not dispose them on a rebuild. */
export const SHARED_GEOMETRY = new Set<THREE.BufferGeometry>()
const geometries = new Map<string, THREE.BufferGeometry>()
function shared(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geometries.get(key)
  if (!g) {
    g = make()
    geometries.set(key, g)
    SHARED_GEOMETRY.add(g)
  }
  return g
}
const key = (...n: number[]) => n.map((v) => Math.round(v * 200) / 200).join(',')

const UNIT_BOX = shared('unit-box', () => new THREE.BoxGeometry(1, 1, 1))
const UNIT_BALL = shared('unit-ball', () => new THREE.SphereGeometry(0.5, 20, 14))
const UNIT_PYRAMID = shared('unit-pyramid', () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4))
const UNIT_OCTA = shared('unit-octa', () => new THREE.OctahedronGeometry(0.5))

/** One geometry for all the stones of a path variant (one mesh for each path piece, not one for each stone). */
function stonesGeometry(info: PathInfo, w: number, d: number): THREE.BufferGeometry {
  return shared(`stones|${info.variant}|${info.seed}|${w}|${d}`, () => {
    const stone = new THREE.CylinderGeometry(0.5, 0.56, 1, 7)
    const parts = pathStones(info, w, d).map((s, i) => {
      const height = 0.05 + (i % 3) * 0.012
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(s.x - w / 2, height / 2, s.y - d / 2),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -s.turn),
        // A little smaller than on the 2D plan: with no outlines, stones that touch look like one slab.
        new THREE.Vector3(s.r * 2 * s.stretch * 0.86, height, ((s.r * 2) / s.stretch) * 0.86),
      )
      const one = stone.clone().applyMatrix4(m)
      // Each stone has its own shade (a vertex colour that the material colour is multiplied by).
      const tone = 0.74 + ((i * 37) % 27) / 100
      one.setAttribute('color', new THREE.BufferAttribute(new Float32Array(one.attributes.position.count * 3).fill(tone), 3))
      return one
    })
    const geo = parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry()
    parts.forEach((p) => p.dispose())
    stone.dispose()
    return geo
  })
}

/** A fern: fronds that bend to the ground, each with two rows of small leaves. */
function fernGeometry(reach: number): THREE.BufferGeometry {
  return shared(`fern|${key(reach)}`, () => {
    const at: number[] = []
    const colour: number[] = []
    const point = (t: number, side: number) => [reach * t, reach * (1.35 * t - 1.05 * t * t) + 0.02, side] as const
    const fronds = 13
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * Math.PI * 2 + (f % 2) * 0.16
      const [cos, sin, size] = [Math.cos(a), Math.sin(a), f % 2 ? 0.72 : 1]
      const tone = 0.8 + ((f * 5) % 7) / 20
      const add = (p: readonly [number, number, number], light: number) => {
        at.push((p[0] * cos - p[2] * sin) * size, p[1] * size, (p[0] * sin + p[2] * cos) * size)
        colour.push(tone * light, tone * light, tone * light * 0.9)
      }
      const leaves = 13
      for (let i = 0; i < leaves; i++) {
        const t = 0.1 + (i / leaves) * 0.86
        const wide = reach * 0.3 * Math.sin(Math.PI * (0.16 + 0.82 * t)) ** 0.8
        for (const e of [-1, 1]) {
          add(point(t, 0), 0.62)
          add(point(t + 0.075, 0), 0.7)
          const tip = point(Math.min(1, t + 0.09), e * wide)
          add([tip[0], tip[1] - wide * 0.22, tip[2]], 1.15)
        }
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colour), 3))
    geo.computeVertexNormals()
    return geo
  })
}

// A soft round glow (a picture that always faces the camera) for flames, lamps, orbs and portals.
let glowTexture: THREE.Texture | null = null
const glowMaterials = new Map<number, THREE.SpriteMaterial>()
function glowMaterial(color: number): THREE.SpriteMaterial {
  let m = glowMaterials.get(color)
  if (!m) {
    if (!glowTexture) {
      const c = document.createElement('canvas')
      c.width = c.height = 64
      const g = c.getContext('2d')!
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      grad.addColorStop(0, 'rgba(255,255,255,0.9)')
      grad.addColorStop(0.35, 'rgba(255,255,255,0.35)')
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grad
      g.fillRect(0, 0, 64, 64)
      glowTexture = new THREE.CanvasTexture(c)
    }
    m = new THREE.SpriteMaterial({ map: glowTexture, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
    glowMaterials.set(color, m)
  }
  return m
}

function glowSprite(color: number, size: number, x: number, y: number, z: number) {
  const sprite = new THREE.Sprite(glowMaterial(color))
  sprite.scale.set(size, size, 1)
  sprite.position.set(x, y, z)
  // A glow is not something you can click.
  sprite.raycast = () => {}
  return sprite
}
/** A flame with a soft glow. y is the bottom of the flame. With no size, there is only a glow (a lantern). */
export function addFlame(g: THREE.Group, x: number, y: number, z: number, r: number, color = 0xffa23c) {
  if (r > 0) {
    const s = new THREE.Sprite(flameMaterial(color))
    s.scale.set(r * 2.4, r * 4.8, 1)
    // The point of the picture on the wick is its fixed point, so the flame stays there when the piece is scaled.
    s.center.set(0.5, 0.0625)
    // Drawn after its glow, so the glow does not cover the flame.
    s.renderOrder = 1
    s.position.set(x, y, z)
    s.raycast = () => {}
    g.add(s)
  }
  g.add(glowSprite(color, r > 0 ? r * 10 : 0.8, x, y + r * 1.8, z))
}

type Extra = Partial<THREE.MeshStandardMaterialParameters>
export type MatFn = (color: number, extra?: Extra) => THREE.Material

const lit = (c: number, strength = 0.9): Extra => ({ emissive: c, emissiveIntensity: strength })
const GLASS: Extra = { transparent: true, opacity: 0.42, roughness: 0.15 }
const WHITE = 0xece6d8
const DARK = 0x1c1814
const FLAME = 0xffa23c
const GOLD = 0xd9b23c
const IRON = 0x4a4a50
const LEAF = 0x4f9a48
const BARK = 0x6b4a2e
const BOOKS = [0x8a3a32, 0x3a5a8a, 0x4a7a4a, 0xb0903a, 0x6a4a7a, 0x9a5a2a]
/** Three feet around a centre post (tables with one leg, stands, tripods). */
const TRIPOD = [0.5, 2.6, 4.7]

/** Builder: each helper adds one mesh. For solids, y is the BOTTOM of the mesh; for rings, y is the centre. */
class Shape {
  g = new THREE.Group()
  /** Usable width and depth (the footprint with a small margin). */
  W: number
  D: number
  /** Smaller of W and D. */
  S: number
  /** Footprint in tiles, with no margin. */
  w: number
  d: number
  main: number
  trim: number
  accent: number
  tall: boolean
  path?: PathInfo
  variant: number
  private mat: MatFn
  constructor(w: number, d: number, look: Look, mat: MatFn) {
    this.w = w
    this.d = d
    this.W = w - 0.14
    this.D = d - 0.14
    this.S = Math.min(this.W, this.D)
    this.main = look.main
    this.trim = look.trim
    this.accent = look.accent
    this.tall = look.tall
    this.path = look.path
    this.variant = look.variant ?? 1
    this.mat = mat
  }
  material(c: number, extra?: Extra) {
    return this.mat(c, extra)
  }
  private put(geo: THREE.BufferGeometry, c: number, x: number, y: number, z: number, extra?: Extra) {
    const m = new THREE.Mesh(geo, this.mat(c, extra))
    m.position.set(x, y, z)
    this.g.add(m)
    return m
  }
  /** A box with soft edges. */
  box(c: number, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, extra?: Extra) {
    const r = Math.min(0.045, Math.min(sx, sy, sz) * 0.3)
    const geo = r < 0.012 ? UNIT_BOX : shared(`rb|${key(sx, sy, sz)}`, () => new RoundedBoxGeometry(sx, sy, sz, 2, r))
    const m = this.put(geo, c, x, y + sy / 2, z, extra)
    if (geo === UNIT_BOX) m.scale.set(sx, sy, sz)
    return m
  }
  /** A box with hard edges (thin flat parts). */
  slab(c: number, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, extra?: Extra) {
    const m = this.put(UNIT_BOX, c, x, y + sy / 2, z, extra)
    m.scale.set(sx, sy, sz)
    return m
  }
  /** A cylinder that can be wider at the top or at the bottom. */
  tube(c: number, rTop: number, rBottom: number, h: number, x = 0, y = 0, z = 0, extra?: Extra) {
    return this.put(shared(`tube|${key(rTop, rBottom, h)}`, () => new THREE.CylinderGeometry(rTop, rBottom, h, 18)), c, x, y + h / 2, z, extra)
  }
  cyl(c: number, r: number, h: number, x = 0, y = 0, z = 0, extra?: Extra) {
    return this.tube(c, r, r, h, x, y, z, extra)
  }
  /** An upright block with a number of flat sides (8 for an eight-sided pool). One flat side faces the front. */
  prism(c: number, r: number, h: number, sides: number, x = 0, y = 0, z = 0, extra?: Extra) {
    return this.put(shared(`prism|${sides}|${key(r, h)}`, () => new THREE.CylinderGeometry(r, r, h, sides).rotateY(Math.PI / sides)), c, x, y + h / 2, z, extra)
  }
  /** A flat square on its corner, for the pattern of a rug. */
  diamond(c: number, r: number, h: number, x = 0, z = 0) {
    return this.put(shared(`diamond|${key(r, h)}`, () => new THREE.CylinderGeometry(r, r, h, 4)), c, x, h / 2, z)
  }
  cone(c: number, r: number, h: number, x = 0, y = 0, z = 0, extra?: Extra) {
    return this.put(shared(`cone|${key(r, h)}`, () => new THREE.ConeGeometry(r, h, 16)), c, x, y + h / 2, z, extra)
  }
  pyramid(c: number, sx: number, h: number, sz: number, x = 0, y = 0, z = 0) {
    const m = this.put(UNIT_PYRAMID, c, x, y + h / 2, z)
    m.scale.set(sx, h, sz)
    return m
  }
  ball(c: number, r: number, x = 0, y = 0, z = 0, extra?: Extra, squash = 1) {
    const m = this.put(UNIT_BALL, c, x, y + r * squash, z, extra)
    m.scale.set(r * 2, r * 2 * squash, r * 2)
    return m
  }
  octa(c: number, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, extra?: Extra) {
    const m = this.put(UNIT_OCTA, c, x, y + sy / 2, z, extra)
    m.scale.set(sx, sy, sz)
    return m
  }
  /** An upright ring that faces the front. y is the centre. */
  hoop(c: number, radius: number, thick: number, x = 0, y = 0, z = 0, extra?: Extra) {
    return this.put(shared(`ring|${key(radius, thick)}`, () => new THREE.TorusGeometry(radius, thick, 8, 28)), c, x, y, z, extra)
  }
  /** A flat ring (it lies on the floor). y is the centre. */
  ring(c: number, radius: number, thick: number, x = 0, y = 0, z = 0, extra?: Extra) {
    const m = this.hoop(c, radius, thick, x, y, z, extra)
    m.rotation.x = Math.PI / 2
    return m
  }
  /** An upright arch (half a ring, open at the bottom). y is the centre of the ring. */
  arch(c: number, radius: number, thick: number, x = 0, y = 0, z = 0) {
    return this.put(shared(`arch|${key(radius, thick)}`, () => new THREE.TorusGeometry(radius, thick, 8, 18, Math.PI)), c, x, y, z)
  }
  /** Four tapered legs under a top of size w x d. */
  legs(c: number, w: number, d: number, h: number, r = 0.045) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.tube(c, r, r * 0.7, h, sx * (w / 2 - r - 0.03), 0, sz * (d / 2 - r - 0.03))
  }
  /** Three flat feet around the centre. */
  feet(c: number, length = 0.24) {
    for (const a of TRIPOD) this.box(c, length, 0.05, 0.07, (Math.cos(a) * length) / 2, 0, (Math.sin(a) * length) / 2).rotation.y = -a
  }
  /** The field of a portal. It has the same look from the front and from the back. */
  field(c: number, r: number, y: number, z = 0) {
    const m = new THREE.Mesh(shared(`field|${key(r)}`, () => new THREE.CircleGeometry(r, 48)), pictureMaterial(swirl(c), '', 1))
    m.position.set(0, y, z)
    this.g.add(m)
  }
  /** A drawing on an upright area that faces the front. y is the centre. */
  picture(p: Picture, round: boolean, w: number, h: number, y: number, z: number) {
    const geo = round ? shared('unit-round', () => new THREE.CircleGeometry(0.5, 48)) : shared('unit-plane', () => new THREE.PlaneGeometry(1, 1))
    const m = new THREE.Mesh(geo, pictureMaterial(p, '', w / h))
    m.scale.set(w, h, 1)
    m.position.set(0, y, z)
    this.g.add(m)
    return m
  }
  /** A soft glow that always faces the camera. y is the centre. */
  glow(c: number, size: number, x = 0, y = 0, z = 0) {
    this.g.add(glowSprite(c, size, x, y, z))
  }
  flame(x: number, y: number, z: number, r = 0.07) {
    addFlame(this.g, x, y, z, r)
  }
  /** A candle with a flame. */
  candle(c: number, x: number, y: number, z: number, h = 0.26, r = 0.035) {
    this.cyl(c, r, h, x, y, z)
    this.flame(x, y + h, z, r * 0.8)
  }
  /** A row of books on a shelf: from x0 to x1 at height y, with the spines at z. */
  books(x0: number, x1: number, y: number, z: number, depth: number, seed: number) {
    let x = x0
    for (let i = 0; i < 40; i++) {
      const wide = 0.07 + ((seed * 7 + i * 5) % 4) * 0.018
      const high = 0.22 + ((seed * 3 + i * 7) % 5) * 0.022
      if (x + wide > x1) break
      this.slab(BOOKS[(seed + i) % BOOKS.length], wide - 0.012, high, depth, x + wide / 2, y, z)
      x += wide
    }
  }
}

/** The ring frame of a portal: a ring on a stepped base, the crest with its disc and prongs, and two pillars. */
function portalFrame(s: Shape, pillars: boolean) {
  const R = Math.min(s.W * 0.42, 0.8)
  const cy = R + 0.42
  const deep = Math.min(s.D, 0.8)
  s.box(shade(s.main, 0.86), s.W, 0.12, deep)
  s.box(s.main, R * 1.1, 0.1, deep * 0.7, 0, 0.12)
  s.hoop(s.main, R, 0.075, 0, cy, 0)
  // Scroll ends at the bottom of the ring.
  for (const x of [-1, 1]) s.ball(s.main, 0.1, x * R * 0.42, 0.2, 0)
  // Crest: a disc held by a cup, with a prong on each side.
  s.ball(s.main, 0.12, 0, cy + R + 0.08, 0)
  s.arch(s.main, 0.2, 0.04, 0, cy + R + 0.22, 0).rotation.z = Math.PI
  for (const x of [-1, 1]) s.cone(s.main, 0.06, 0.32, x * 0.3, cy + R + 0.02, 0).rotation.z = -x * 0.35
  if (pillars) {
    for (const x of [-1, 1]) {
      const px = x * (s.W / 2 - 0.1)
      s.tube(s.main, 0.075, 0.1, cy + 0.1, px, 0.12, 0)
      s.box(s.main, 0.26, 0.08, 0.26, px, cy + 0.22, 0)
      s.box(shade(s.main, 0.86), 0.28, 0.1, 0.28, px, 0.12, 0)
    }
  }
  return { R, cy }
}

const BUILDERS: Record<Kind, (s: Shape) => void> = {
  // ---------------------------------------------------------------- furniture
  bed(s) {
    const { W, D } = s
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.tube(s.trim, 0.05, 0.06, sz < 0 ? 1.08 : 0.58, sx * (W / 2 - 0.06), 0, sz * (D / 2 - 0.06))
    s.box(s.main, W - 0.04, 0.2, D - 0.06, 0, 0.14)
    s.box(WHITE, W - 0.14, 0.16, D - 0.18, 0, 0.33)
    s.box(s.accent, W - 0.1, 0.17, D * 0.55, 0, 0.34, D * 0.19)
    s.box(shade(s.accent, 1.3), W - 0.1, 0.05, 0.16, 0, 0.5, D * 0.19 - D * 0.275 + 0.09)
    for (const x of W > 1.5 ? [-W / 4, W / 4] : [0]) s.box(WHITE, Math.min(0.56, W * 0.62), 0.13, 0.3, x, 0.47, -D / 2 + 0.34)
    s.box(s.main, W - 0.12, 0.66, 0.07, 0, 0.3, -D / 2 + 0.06)
    s.box(s.trim, W - 0.04, 0.08, 0.1, 0, 0.96, -D / 2 + 0.06)
    s.box(s.main, W - 0.12, 0.26, 0.06, 0, 0.26, D / 2 - 0.06)
  },
  fourposter(s) {
    // A bed with four tall posts and a cloth roof.
    const { W, D } = s
    const top = 1.8
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        s.tube(s.main, 0.06, 0.07, top, sx * (W / 2 - 0.07), 0, sz * (D / 2 - 0.07))
        s.ball(s.trim, 0.07, sx * (W / 2 - 0.07), top, sz * (D / 2 - 0.07))
      }
    s.box(s.main, W - 0.04, 0.22, D - 0.06, 0, 0.14)
    s.box(WHITE, W - 0.16, 0.16, D - 0.2, 0, 0.35)
    s.box(s.accent, W - 0.12, 0.17, D * 0.55, 0, 0.36, D * 0.19)
    for (const x of W > 1.5 ? [-W / 4, W / 4] : [0]) s.box(WHITE, Math.min(0.56, W * 0.62), 0.13, 0.3, x, 0.49, -D / 2 + 0.36)
    s.box(s.main, W - 0.14, 0.9, 0.07, 0, 0.3, -D / 2 + 0.07)
    // Rails between the posts, the cloth roof, and a short cloth edge on each side.
    for (const sz of [-1, 1]) s.box(s.main, W - 0.1, 0.08, 0.08, 0, top - 0.1, sz * (D / 2 - 0.07))
    for (const sx of [-1, 1]) s.box(s.main, 0.08, 0.08, D - 0.1, sx * (W / 2 - 0.07), top - 0.1)
    s.box(s.accent, W - 0.06, 0.05, D - 0.06, 0, top - 0.02)
    for (const sz of [-1, 1]) s.box(shade(s.accent, 0.8), W - 0.08, 0.2, 0.03, 0, top - 0.26, sz * (D / 2 - 0.04))
    for (const sx of [-1, 1]) s.box(shade(s.accent, 0.8), 0.03, 0.2, D - 0.08, sx * (W / 2 - 0.04), top - 0.26)
  },
  dresser(s) {
    // A dressing table: a low table with drawers, and a mirror at the back.
    const { W, D } = s
    s.legs(s.trim, W, D, 0.5, 0.04)
    s.box(s.main, W, 0.2, D - 0.04, 0, 0.5)
    s.box(s.trim, W + 0.02, 0.05, D, 0, 0.7)
    for (const x of [-W / 4, W / 4]) s.ball(s.trim, 0.025, x, 0.575, D / 2 - 0.02)
    for (const x of [-1, 1]) s.box(s.trim, 0.04, 0.4, 0.04, x * W * 0.22, 0.75, -D / 2 + 0.08)
    s.box(s.trim, W * 0.5, 0.42, 0.04, 0, 0.82, -D / 2 + 0.08)
    s.box(s.accent, W * 0.4, 0.32, 0.02, 0, 0.87, -D / 2 + 0.105, { roughness: 0.1, metalness: 0.5 })
  },
  table(s) {
    s.legs(s.trim, s.W, s.D, 0.7)
    s.box(s.trim, s.W - 0.16, 0.09, s.D - 0.16, 0, 0.61)
    s.box(s.main, s.W, 0.07, s.D, 0, 0.7)
  },
  roundtable(s) {
    const r = s.S / 2
    s.tube(s.trim, r * 0.34, r * 0.46, 0.06)
    s.tube(s.trim, 0.06, 0.09, 0.62, 0, 0.06)
    s.tube(s.trim, r * 0.5, 0.07, 0.06, 0, 0.64)
    s.cyl(s.main, r, 0.07, 0, 0.7)
    s.ring(shade(s.main, 0.8), r - 0.02, 0.025, 0, 0.735)
  },
  desk(s) {
    s.legs(s.trim, s.W, s.D, 0.7)
    s.box(s.main, s.W, 0.07, s.D, 0, 0.7)
    s.box(s.main, s.W * 0.36, 0.5, s.D - 0.12, s.W * 0.28, 0.2)
    for (const y of [0.3, 0.52]) s.ball(s.trim, 0.03, s.W * 0.28, y, s.D / 2 - 0.05)
    s.slab(WHITE, 0.3, 0.015, 0.22, -s.W * 0.15, 0.77)
  },
  workbench(s) {
    s.legs(s.trim, s.W, s.D, 0.8, 0.06)
    s.box(s.main, s.W, 0.1, s.D, 0, 0.8)
    s.box(s.main, s.W, 0.55, 0.06, 0, 0.9, -s.D / 2 + 0.03)
    s.box(s.trim, s.W - 0.12, 0.05, s.D - 0.12, 0, 0.24)
    // Tools on the wall board and a vice on the top.
    s.slab(0x9aa1a8, 0.05, 0.3, 0.03, -s.W * 0.25, 1.02, -s.D / 2 + 0.08)
    s.slab(BARK, 0.14, 0.07, 0.03, -s.W * 0.25, 1.3, -s.D / 2 + 0.08)
    s.hoop(0x9aa1a8, 0.09, 0.015, s.W * 0.1, 1.2, -s.D / 2 + 0.08)
    s.box(IRON, 0.16, 0.12, 0.2, s.W * 0.3, 0.9, 0.05)
    s.box(s.accent, 0.2, 0.08, 0.14, -s.W * 0.1, 0.9, 0.08)
  },
  chair(s) {
    const S = Math.min(s.S, 0.58)
    for (const sx of [-1, 1]) {
      s.tube(s.trim, 0.035, 0.028, 0.46, sx * (S / 2 - 0.05), 0, S / 2 - 0.05)
      s.tube(s.trim, 0.03, 0.035, 1.02, sx * (S / 2 - 0.05), 0, -S / 2 + 0.05)
    }
    s.box(s.main, S, 0.07, S, 0, 0.44)
    s.box(s.main, S - 0.06, 0.1, 0.05, 0, 0.92, -S / 2 + 0.05)
    for (const x of [-0.1, 0.1]) s.slab(s.main, 0.06, 0.42, 0.03, x, 0.51, -S / 2 + 0.05)
  },
  throne(s) {
    const S = Math.min(s.S, 0.8)
    s.box(shade(s.main, 0.85), S + 0.06, 0.1, S + 0.06)
    s.box(s.main, S, 0.38, S, 0, 0.1)
    s.box(s.accent, S - 0.26, 0.08, S - 0.22, 0, 0.48, 0.05)
    s.box(s.main, S, 1.25, 0.12, 0, 0.48, -S / 2 + 0.06)
    s.box(s.accent, S - 0.26, 0.9, 0.04, 0, 0.6, -S / 2 + 0.13)
    for (const x of [-1, 1]) {
      s.box(s.main, 0.11, 0.3, S - 0.12, x * (S / 2 - 0.055), 0.48, 0.06)
      s.ball(s.trim, 0.07, x * (S / 2 - 0.055), 0.76, S / 2 - 0.08)
      s.cone(s.trim, 0.06, 0.22, x * (S / 2 - 0.08), 1.73, -S / 2 + 0.06)
    }
    s.ball(s.trim, 0.09, 0, 1.73, -S / 2 + 0.06)
  },
  bench(s) {
    const long = s.W >= s.D
    const L = long ? s.W : s.D
    const T = Math.min(long ? s.D : s.W, 0.55)
    const b = (c: number, l: number, h: number, t: number, a = 0, y = 0, o = 0) => (long ? s.box(c, l, h, t, a, y, o) : s.box(c, t, h, l, o, y, a))
    for (const a of [-1, 1]) b(s.trim, 0.08, 0.42, T, a * (L / 2 - 0.08))
    b(s.main, L, 0.07, T, 0, 0.42)
    b(s.main, L, 0.1, 0.06, 0, 0.82, -T / 2 + 0.03)
    for (const a of [-0.3, 0, 0.3]) b(s.main, 0.08, 0.34, 0.04, a * L, 0.49, -T / 2 + 0.03)
  },
  stool(s) {
    for (const a of TRIPOD) s.tube(s.trim, 0.03, 0.035, 0.44, Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15)
    s.ring(s.trim, 0.14, 0.015, 0, 0.2)
    s.cyl(s.main, 0.23, 0.07, 0, 0.42)
  },
  bookcase(s) {
    const d = Math.min(s.D, 0.42)
    const z = -s.D / 2 + d / 2
    const h = 1.9
    s.box(s.main, s.W, 0.1, d, 0, 0, z)
    s.box(s.main, s.W, 0.07, d, 0, h - 0.07, z)
    for (const x of [-1, 1]) s.box(s.main, 0.06, h, d, x * (s.W / 2 - 0.03), 0, z)
    s.slab(shade(s.main, 0.55), s.W - 0.08, h - 0.1, 0.03, 0, 0.06, z - d / 2 + 0.03)
    s.box(s.trim, s.W + 0.06, 0.06, d + 0.05, 0, h, z)
    for (let i = 0; i < 4; i++) {
      const y = 0.1 + i * ((h - 0.2) / 4)
      s.slab(s.main, s.W - 0.1, 0.035, d - 0.04, 0, y, z)
      s.books(-s.W / 2 + 0.08, s.W / 2 - 0.08, y + 0.035, z + 0.02, d * 0.6, i)
    }
  },
  cabinet(s) {
    const h = 0.92
    for (const x of [-1, 1]) for (const zz of [-1, 1]) s.ball(s.trim, 0.05, x * (s.W / 2 - 0.08), 0, zz * (s.D / 2 - 0.08))
    s.box(s.main, s.W, h - 0.06, s.D, 0, 0.06)
    s.box(s.trim, s.W + 0.05, 0.05, s.D + 0.05, 0, h)
    for (let i = 0; i < 3; i++) {
      s.box(shade(s.main, 0.84), s.W - 0.14, 0.22, 0.03, 0, 0.13 + i * 0.27, s.D / 2)
      for (const x of s.W > 1.2 ? [-s.W * 0.22, s.W * 0.22] : [0]) s.ball(s.trim, 0.03, x, 0.21 + i * 0.27, s.D / 2 + 0.03)
    }
  },
  tallcabinet(s) {
    const h = 1.9
    for (const x of [-1, 1]) for (const zz of [-1, 1]) s.ball(s.trim, 0.05, x * (s.W / 2 - 0.08), 0, zz * (s.D / 2 - 0.08))
    s.box(s.main, s.W, h - 0.06, s.D, 0, 0.06)
    s.box(s.trim, s.W + 0.07, 0.07, s.D + 0.06, 0, h)
    s.box(s.trim, s.W + 0.03, 0.06, s.D + 0.03, 0, 0.06)
    // Two doors with a panel each.
    for (const x of [-1, 1]) {
      s.box(shade(s.main, 0.9), s.W / 2 - 0.07, h - 0.34, 0.03, (x * s.W) / 4, 0.2, s.D / 2)
      s.box(shade(s.main, 0.75), s.W / 2 - 0.2, h - 0.6, 0.02, (x * s.W) / 4, 0.33, s.D / 2 + 0.02)
      s.ball(s.trim, 0.03, x * 0.05, 0.98, s.D / 2 + 0.04)
    }
  },
  chest(s) {
    const w = s.W * 0.9
    const d = s.D * 0.66
    s.box(s.main, w, 0.34, d)
    // A round lid: a lying cylinder, half of it inside the body.
    const lid = s.cyl(shade(s.main, 1.12), d / 2, w, 0, 0.34 - w / 2, 0)
    lid.rotation.z = Math.PI / 2
    lid.scale.set(0.62, 1, 1)
    for (const x of [-w * 0.3, w * 0.3]) {
      s.box(s.trim, 0.06, 0.35, d + 0.03, x)
      const strap = s.cyl(s.trim, d / 2 + 0.015, 0.06, x, 0.31, 0)
      strap.rotation.z = Math.PI / 2
      strap.scale.set(0.64, 1, 1)
    }
    s.box(GOLD, 0.1, 0.12, 0.04, 0, 0.24, d / 2 + 0.01)
  },
  barrel(s) {
    const r = Math.min(s.S / 2, 0.32)
    s.tube(s.main, r, r * 0.84, 0.42)
    s.tube(s.main, r * 0.84, r, 0.42, 0, 0.42)
    for (const y of [0.1, 0.42, 0.74]) s.ring(IRON, y === 0.42 ? r + 0.01 : r * 0.9, 0.018, 0, y)
    s.cyl(shade(s.main, 0.7), r * 0.78, 0.02, 0, 0.83)
  },
  screen(s) {
    const n = Math.max(2, Math.round(s.W / 0.5))
    const pw = s.W / n
    for (let i = 0; i < n; i++) {
      const x = -s.W / 2 + pw * (i + 0.5)
      const z = i % 2 ? 0.06 : -0.06
      const turn = i % 2 ? 0.25 : -0.25
      s.box(s.main, pw - 0.02, 1.6, 0.05, x, 0.05, z).rotation.y = turn
      s.slab(s.accent, pw - 0.14, 1.1, 0.06, x, 0.4, z).rotation.y = turn
    }
  },
  clock(s) {
    s.box(s.main, 0.5, 0.22, 0.34)
    s.box(s.main, 0.36, 1.18, 0.26, 0, 0.22)
    s.slab(shade(s.main, 0.5), 0.2, 0.8, 0.02, 0, 0.42, 0.13)
    s.cyl(GOLD, 0.012, 0.5, 0, 0.6, 0.15)
    s.ball(GOLD, 0.055, 0, 0.5, 0.15)
    s.box(s.main, 0.5, 0.5, 0.32, 0, 1.4)
    s.pyramid(s.trim, 0.56, 0.18, 0.38, 0, 1.9)
    s.cyl(WHITE, 0.17, 0.03, 0, 1.635, 0.16).rotation.x = Math.PI / 2
    s.hoop(GOLD, 0.175, 0.015, 0, 1.65, 0.175)
    s.slab(DARK, 0.015, 0.12, 0.01, 0, 1.65, 0.18)
  },
  organ(s) {
    const d = Math.min(s.D, 0.6)
    const z = -s.D / 2 + d / 2
    s.box(s.main, s.W, 1.05, d, 0, 0, z)
    s.box(shade(s.main, 0.8), s.W * 0.62, 0.1, 0.3, 0, 0.66, z + d / 2 + 0.12)
    s.slab(WHITE, s.W * 0.55, 0.03, 0.2, 0, 0.76, z + d / 2 + 0.12)
    const n = Math.max(5, Math.round(s.W * 3))
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      const h = 0.5 + 0.9 * (1 - Math.abs(t - 0.5) * 2)
      const x = -s.W / 2 + 0.12 + t * (s.W - 0.24)
      s.cyl(GOLD, 0.05, h, x, 1.05, z)
      s.cone(GOLD, 0.05, 0.08, x, 1.05 + h, z)
    }
  },
  fireplace(s) {
    const d = Math.min(s.D, 0.55)
    const z = -s.D / 2 + d / 2
    const front = z + d / 2
    s.box(s.main, s.W, 1.3, d, 0, 0, z)
    for (const x of [-1, 1]) s.box(shade(s.main, 1.08), 0.16, 1.3, 0.08, x * (s.W / 2 - 0.1), 0, front)
    s.slab(DARK, s.W * 0.52, 0.78, 0.04, 0, 0.02, front)
    s.arch(shade(s.main, 0.8), s.W * 0.26, 0.04, 0, 0.8, front + 0.02)
    for (const x of [-0.12, 0.1]) s.cyl(BARK, 0.05, 0.36, x, 0.07 - 0.18, front + 0.06).rotation.z = Math.PI / 2
    s.flame(0, 0.1, front + 0.06, 0.12)
    s.box(s.trim, s.W + 0.1, 0.09, d + 0.12, 0, 1.3, z)
    s.box(s.main, s.W * 0.48, 1.15, d * 0.8, 0, 1.39, z)
    s.box(shade(s.main, 0.85), s.W * 0.54, 0.08, d * 0.86, 0, 2.5, z)
  },
  range(s) {
    for (const x of [-1, 1]) for (const zz of [-1, 1]) s.box(IRON, 0.08, 0.1, 0.08, x * (s.W / 2 - 0.08), 0, zz * (s.D / 2 - 0.08))
    s.box(s.main, s.W, 0.74, s.D, 0, 0.1)
    s.box(shade(s.main, 0.7), s.W + 0.04, 0.05, s.D + 0.04, 0, 0.84)
    for (const x of s.W > 1.2 ? [-s.W * 0.22, s.W * 0.22] : [0]) s.cyl(DARK, 0.14, 0.02, x, 0.89, 0.02)
    s.box(DARK, Math.min(0.5, s.W * 0.5), 0.3, 0.03, 0, 0.26, s.D / 2)
    s.slab(FLAME, Math.min(0.4, s.W * 0.4), 0.06, 0.035, 0, 0.3, s.D / 2 + 0.005, lit(FLAME, 1.3))
    s.glow(FLAME, 0.7, 0, 0.36, s.D / 2 + 0.1)
    s.cyl(s.main, 0.09, 1.5, s.W / 2 - 0.16, 0.84, -s.D / 2 + 0.14)
    s.tube(s.main, 0.13, 0.09, 0.1, s.W / 2 - 0.16, 2.34, -s.D / 2 + 0.14)
  },
  campfire(s) {
    const r = Math.min(s.S / 2, 0.4)
    for (let i = 0; i < 8; i++) s.ball(0x7d7d80, 0.08, Math.cos(i * 0.785) * r, 0, Math.sin(i * 0.785) * r, undefined, 0.7)
    for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) s.cyl(BARK, 0.05, r * 1.5, 0, 0.1 - r * 0.75, 0).rotation.set(0, a, Math.PI / 2)
    addFlame(s.g, 0, 0.12, 0, r * 0.42, s.accent === 0x6ae060 ? s.accent : FLAME)
    if (!s.tall) return
    // The spit: two posts, a bar and a hook.
    for (const x of [-1, 1]) s.cyl(s.trim, 0.035, 0.84, x * r * 1.05)
    s.cyl(s.trim, 0.03, r * 2.7, 0, 0.84 - r * 1.35).rotation.z = Math.PI / 2
    s.cyl(IRON, 0.012, 0.16, -r * 0.4, 0.68)
    s.hoop(IRON, 0.035, 0.01, -r * 0.4, 0.65)
  },
  altar(s) {
    const { W, D } = s
    s.box(shade(s.main, 0.86), W, 0.14, D)
    s.box(s.main, W - 0.16, 0.6, D - 0.16, 0, 0.14)
    s.box(s.main, W, 0.12, D, 0, 0.74)
    // Two gold arches on the front, as on the gilded altar.
    for (const x of [-1, 1]) {
      s.arch(s.trim, W * 0.17, 0.035, x * W * 0.22, 0.34, D / 2 - 0.07)
      s.slab(shade(s.main, 0.82), W * 0.3, 0.2, 0.02, x * W * 0.22, 0.14, D / 2 - 0.08)
    }
    s.slab(s.accent, W * 0.5, 0.02, Math.min(D * 0.6, 0.5), 0, 0.86)
    // An open book and a candlestick at each end.
    s.slab(0x7a3a2a, 0.3, 0.03, 0.2, 0, 0.88)
    s.slab(WHITE, 0.26, 0.02, 0.17, 0, 0.91)
    for (const x of [-1, 1]) {
      const cx = x * (W / 2 - 0.16)
      s.tube(GOLD, 0.03, 0.07, 0.2, cx, 0.86)
      s.cyl(GOLD, 0.07, 0.02, cx, 1.06)
      s.candle(WHITE, cx, 1.08, 0, 0.22, 0.028)
    }
  },
  warsaltar(s) {
    const r = s.S / 2
    // Gold base with three points, a ring above it, and a red crystal that hangs in chains.
    s.tube(s.main, r * 0.72, r * 0.86, 0.1)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2
      s.cone(s.main, 0.16, r * 0.7, Math.cos(a) * r * 0.78, 0.08 - r * 0.35, Math.sin(a) * r * 0.78).rotation.set(0, -a, -Math.PI / 2)
    }
    s.ring(s.main, r * 0.62, 0.05, 0, 0.14)
    s.ring(s.main, r * 0.5, 0.045, 0, 0.95)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6
      s.cyl(0x9aa1a8, 0.018, 0.86, Math.cos(a) * r * 0.56, 0.12, Math.sin(a) * r * 0.56).rotation.set(Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14)
    }
    s.octa(s.accent, 0.42, 1.25, 0.42, 0, 0.5, 0, { ...lit(s.accent, 0.5), roughness: 0.25 })
    s.glow(s.accent, 1.5, 0, 1.15, 0)
  },
  brazier(s) {
    s.tube(s.main, 0.1, 0.17, 0.06)
    s.tube(s.main, 0.035, 0.05, 0.92, 0, 0.06)
    s.ring(s.trim, 0.06, 0.015, 0, 0.5)
    s.tube(s.trim, 0.22, 0.1, 0.18, 0, 0.96)
    addFlame(s.g, 0, 1.1, 0, 0.13, s.accent)
  },
  burner(s) {
    // An incense burner: a column with a wooden tray and an iron pot.
    s.box(shade(s.main, 0.88), 0.4, 0.1, 0.4)
    s.tube(s.main, 0.13, 0.15, 0.78, 0, 0.1)
    s.ring(shade(s.main, 0.8), 0.14, 0.025, 0, 0.14)
    s.tube(s.accent, 0.28, 0.24, 0.06, 0, 0.88)
    s.ball(IRON, 0.13, 0, 0.94, 0, undefined, 0.8)
    s.tube(IRON, 0.04, 0.1, 0.07, 0, 1.13)
    s.ball(IRON, 0.035, 0, 1.19)
    s.glow(FLAME, 0.5, 0, 1.12, 0)
  },
  lamp(s) {
    s.tube(s.main, 0.08, 0.15, 0.08)
    s.tube(s.main, 0.035, 0.05, 1.42, 0, 0.08)
    s.box(s.main, 0.2, 0.03, 0.2, 0, 1.5)
    s.box(0xffe08a, 0.15, 0.22, 0.15, 0, 1.53, 0, lit(0xffd060, 1.4))
    s.pyramid(s.main, 0.24, 0.12, 0.24, 0, 1.75)
    s.glow(0xffd060, 1.3, 0, 1.64, 0)
  },
  lamppost(s) {
    // A wood post with an arm, and a lantern that hangs from the arm.
    const x = s.W * 0.3
    s.box(shade(s.main, 0.8), 0.22, 0.08, 0.22, x)
    s.box(s.main, 0.1, 2.6, 0.1, x, 0.08)
    s.box(s.main, 0.7, 0.09, 0.09, x - 0.3, 2.5)
    s.box(s.main, 0.07, 0.5, 0.07, x - 0.19, 2.12).rotation.z = -0.75
    s.cyl(s.trim, 0.012, 0.3, x - 0.55, 2.2)
    s.box(s.trim, 0.18, 0.03, 0.18, x - 0.55, 2.19)
    s.box(0xffe08a, 0.14, 0.2, 0.14, x - 0.55, 1.99, 0, lit(0xffd060, 1.4))
    s.box(s.trim, 0.18, 0.03, 0.18, x - 0.55, 1.96)
    s.glow(0xffd060, 1.0, x - 0.55, 2.09, 0)
  },
  candles(s) {
    s.tube(s.main, 0.18, 0.14, 0.04)
    const three: [number, number, number][] = [[-0.09, 0.3, 0.02], [0.08, 0.22, -0.06], [0.02, 0.36, 0.1]]
    const spots: Record<number, [number, number, number][]> = {
      2: [[-0.07, 0.34, 0.02], [0.07, 0.22, 0.03]],
      4: [...three, [-0.02, 0.17, -0.1]],
      5: [[-0.09, 0.2, 0.06], [0.09, 0.32, 0.05], [0.08, 0.16, -0.08], [-0.05, 0.38, -0.07]],
    }
    for (const [x, h, z] of spots[s.variant] ?? three) s.candle(s.accent, x, 0.04, z, h)
  },
  lectern(s) {
    s.box(s.trim, 0.5, 0.08, 0.5)
    s.box(s.main, 0.3, 0.86, 0.3, 0, 0.08)
    s.box(s.trim, 0.4, 0.06, 0.4, 0, 0.94)
    s.box(s.main, 0.56, 0.05, 0.42, 0, 1.08).rotation.x = 0.42
    s.slab(WHITE, 0.4, 0.03, 0.28, 0, 1.13, 0.01).rotation.x = 0.42
    if (s.accent === GOLD) {
      // Eagle: a head and two spread wings.
      s.ball(GOLD, 0.07, 0, 0.82, 0.19)
      s.cone(GOLD, 0.03, 0.08, 0, 0.84, 0.27).rotation.x = Math.PI / 2
      for (const x of [-1, 1]) s.box(GOLD, 0.34, 0.2, 0.03, x * 0.26, 0.62, 0.17).rotation.z = x * 0.5
    } else if (s.accent === 0xa02a2a) {
      // Demon: two horns.
      for (const x of [-1, 1]) s.cone(0xa02a2a, 0.05, 0.24, x * 0.2, 0.96, -0.1).rotation.z = -x * 0.5
    }
    for (const x of [-1, 1]) s.candle(WHITE, x * 0.2, 1.0, -0.16, 0.16, 0.022)
  },
  cauldron(s) {
    const r = Math.min(s.S / 2, 0.4)
    for (const a of TRIPOD) s.tube(s.main, 0.05, 0.03, 0.2, Math.cos(a) * r * 0.62, 0, Math.sin(a) * r * 0.62)
    s.ball(s.main, r, 0, 0.1, 0, undefined, 0.72)
    s.tube(s.main, r * 0.9, r * 0.8, r * 0.24, 0, 0.1 + r * 1.28)
    s.ring(GOLD, r * 0.88, 0.035, 0, 0.1 + r * 1.52)
    for (const x of [-1, 1]) s.hoop(GOLD, 0.08, 0.018, x * (r + 0.02), 0.1 + r * 1.1, 0).rotation.y = Math.PI / 2
    s.cyl(s.accent, r * 0.84, 0.03, 0, 0.1 + r * 1.5, 0, lit(shade(s.accent, 0.8), 0.45))
    s.cyl(IRON, 0.02, r * 1.5, r * 0.3, 0.1 + r * 1.1, -r * 0.1).rotation.z = -0.5
    // The glow is above the liquid: a glow that goes through it is cut in half.
    s.glow(s.accent, r * 1.7, 0, 0.1 + r * 2.35, 0)
  },
  sink(s) {
    s.box(s.main, s.W, 0.82, s.D, 0, 0.03)
    s.box(WHITE, s.W, 0.06, s.D, 0, 0.85)
    s.box(0x9ad0e8, s.W - 0.3, 0.02, s.D - 0.3, 0, 0.9, 0, GLASS)
    s.arch(0x9aa1a8, 0.08, 0.02, 0, 0.96, -s.D / 2 + 0.16).rotation.y = Math.PI / 2
    for (const x of [-1, 1]) s.ball(shade(s.main, 0.7), 0.03, x * s.W * 0.2, 0.45, s.D / 2 + 0.02)
  },
  // ---------------------------------------------------------------- key game pieces
  portal(s) {
    // A teleport portal: the stone or wood frame, with a faint shimmer in the ring.
    const { R, cy } = portalFrame(s, true)
    s.cyl(s.accent, R - 0.05, 0.02, 0, cy - 0.01, 0, { ...lit(s.accent, 0.5), transparent: true, opacity: 0.22, depthWrite: false }).rotation.x = Math.PI / 2
    s.glow(s.accent, R * 1.2, 0, cy, 0)
  },
  houseportal(s) {
    // The house portal: the frame with the purple swirl and the bright star in its centre.
    const { R, cy } = portalFrame(s, s.main !== 0x6b4a2e)
    s.field(s.accent, R - 0.03, cy)
    s.glow(s.accent, R * 2.6, 0, cy, 0.1)
  },
  nexus(s) {
    // The portal nexus: a thick stone ring that stands on a round base, with a bright field inside.
    const R = Math.min(s.S * 0.36, 0.8)
    const cy = 0.3 + R + 0.14
    s.tube(shade(s.main, 0.8), s.S * 0.44, s.S * 0.5, 0.14)
    s.tube(s.main, s.S * 0.3, s.S * 0.4, 0.16, 0, 0.14)
    for (const x of [-1, 1]) s.box(s.main, 0.2, 0.4, 0.3, x * R * 0.8, 0.3)
    s.hoop(s.main, R, 0.15, 0, cy, 0)
    s.hoop(s.trim, R - 0.13, 0.05, 0, cy, 0.04)
    s.field(s.accent, R - 0.1, cy)
    s.octa(s.trim, 0.2, 0.26, 0.12, 0, cy + R + 0.08, 0)
    s.glow(s.accent, R * 2.2, 0, cy, 0)
  },
  crystalstand(s) {
    // A glass ball on a gold stand with scroll arms.
    s.feet(s.main, 0.22)
    s.tube(s.main, 0.025, 0.04, 0.95, 0, 0.04)
    s.arch(s.main, 0.09, 0.02, 0.09, 1.0, 0)
    s.arch(s.main, 0.09, 0.02, -0.09, 1.0, 0)
    s.ring(s.main, 0.1, 0.02, 0, 1.08)
    s.ball(s.accent, 0.17, 0, 1.06, 0, { ...GLASS, ...lit(s.accent, 0.25) })
    s.glow(0xffffff, 0.6, 0, 1.23, 0)
  },
  marker(s) {
    // A ritual marker: a dark floor disc with a glowing rune ring and a star.
    const r = s.S / 2
    s.cyl(s.main, r, 0.04)
    s.ring(s.accent, r * 0.82, 0.03, 0, 0.05, 0, lit(s.accent, 1.3))
    s.ring(s.accent, r * 0.45, 0.02, 0, 0.05, 0, lit(s.accent, 1.3))
    for (let i = 0; i < 3; i++) s.slab(s.accent, r * 1.5, 0.012, 0.03, 0, 0.045, 0, lit(s.accent, 1.3)).rotation.y = (i * Math.PI) / 3
    s.glow(s.accent, r * 1.6, 0, 0.25, 0)
  },
  mural(s) {
    s.box(s.main, s.W * 0.9, 1.1, 0.14, 0, 0, -s.D / 2 + 0.1)
    s.cyl(s.accent, s.W * 0.3, 0.03, 0, 0.605, -s.D / 2 + 0.18, lit(s.accent, 0.6)).rotation.x = Math.PI / 2
    s.hoop(shade(s.main, 0.7), s.W * 0.32, 0.03, 0, 0.62, -s.D / 2 + 0.18)
  },
  jewellery(s) {
    // A jewellery box, open, on a table with one leg.
    s.feet(s.main, 0.24)
    s.tube(s.main, 0.04, 0.06, 0.56, 0, 0.04)
    s.box(s.main, 0.62, 0.05, 0.46, 0, 0.6)
    s.box(s.main, 0.56, 0.2, 0.4, 0, 0.65)
    s.slab(s.accent, 0.5, 0.02, 0.34, 0, 0.845)
    s.box(s.main, 0.56, 0.36, 0.05, 0, 0.84, -0.22).rotation.x = -0.25
    s.slab(s.accent, 0.5, 0.3, 0.02, 0, 0.87, -0.19).rotation.x = -0.25
    for (const [x, z] of [[-0.14, 0], [0.02, 0.06], [0.15, -0.04]] as const) s.ring(GOLD, 0.04, 0.012, x, 0.87, z)
    for (const x of [-0.12, 0.1]) s.hoop(GOLD, 0.05, 0.01, x, 1.05, -0.21)
  },
  capestand(s) {
    // A cape stand: a cross of wood with gold bands, on three feet.
    s.feet(s.main, 0.26)
    s.box(s.main, 0.1, 1.5, 0.1, 0, 0.04)
    s.box(s.main, 0.7, 0.1, 0.1, 0, 1.22)
    for (const y of [0.14, 1.15, 1.36]) s.box(s.trim, 0.13, 0.05, 0.13, 0, y)
    for (const x of [-1, 1]) s.box(s.trim, 0.05, 0.13, 0.13, x * 0.24, 1.205)
  },
  mat(s) {
    // The combat dummy piece is a wooden board on the floor (the dummy comes up from it).
    s.slab(shade(s.main, 0.7), s.W, 0.05, s.D)
    const n = 5
    const board = (s.W - 0.14) / n
    for (let i = 0; i < n; i++) s.slab(shade(s.main, 0.9 + (i % 2) * 0.12), board - 0.01, 0.06, s.D - 0.14, -s.W / 2 + 0.07 + board * (i + 0.5))
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.slab(IRON, 0.14, 0.07, 0.14, x * (s.W / 2 - 0.07), 0, z * (s.D / 2 - 0.07))
  },
  serenstone(s) {
    // A stone pot with a teal crystal and crystal cloth.
    const r = s.S * 0.32
    s.tube(s.main, r * 0.7, r * 0.85, 0.08)
    s.ball(s.main, r, 0, 0.06, 0, undefined, 0.7)
    s.ring(shade(s.main, 0.85), r * 0.72, 0.05, 0, 0.06 + r * 1.3)
    for (const [x, z, lean] of [[-0.16, 0.05, 0.5], [0.16, 0.02, -0.5], [0, -0.14, 0]] as const) s.tube(shade(s.accent, 0.8), 0.07, 0.11, r * 1.5, x, r * 1.1, z).rotation.z = lean * 0.6
    s.octa(s.accent, 0.3, 0.5, 0.3, 0, r * 2.3, 0, lit(s.accent, 0.7))
    s.glow(s.accent, 1.1, 0, r * 2.3 + 0.25, 0)
  },
  ring(s) {
    // The fairy ring: mushrooms of three colours in a loose ring.
    const r = s.S / 2 - 0.2
    const caps = [0xd04a3a, 0x4fae6a, 0x4a5ad0]
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const rr = r * (0.82 + ((i * 7) % 5) * 0.06)
      const size = 0.7 + ((i * 3) % 4) * 0.22
      const x = Math.cos(a) * rr
      const z = Math.sin(a) * rr
      s.tube(WHITE, 0.03 * size, 0.04 * size, 0.12 * size, x, 0, z)
      s.ball(caps[i % 3], 0.1 * size, x, 0.09 * size, z, undefined, 0.65)
    }
  },
  spirittree(s) {
    // The spirit tree: a thick twisted trunk with roots and a face, under a wide roof of leaves.
    const f = Math.min(Math.max(s.S / 3, 0.8), 1.3)
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05
      s.tube(s.main, 0.1 * f, 0.05 * f, 0.9 * f, Math.cos(a) * 0.45 * f, -0.2 * f, Math.sin(a) * 0.45 * f).rotation.set(Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0)
    }
    s.tube(s.main, 0.3 * f, 0.44 * f, 1.0 * f)
    s.tube(s.main, 0.24 * f, 0.3 * f, 0.9 * f, 0.08 * f, 0.95 * f).rotation.z = -0.12
    s.tube(s.main, 0.16 * f, 0.24 * f, 0.7 * f, 0.12 * f, 1.75 * f).rotation.z = 0.1
    for (const x of [-1, 1]) s.ball(DARK, 0.05 * f, x * 0.11 * f + 0.05 * f, 1.25 * f, 0.26 * f)
    s.slab(DARK, 0.16 * f, 0.03 * f, 0.03, 0.05 * f, 1.08 * f, 0.3 * f)
    const leaves: [number, number, number, number, number][] = [
      [0, 2.5, 0, 1.0, 1], [0.9, 2.3, 0.3, 0.75, 0.9], [-0.9, 2.4, -0.2, 0.75, 1.1], [0.3, 2.9, -0.7, 0.7, 1.05],
      [-0.4, 2.7, 0.8, 0.7, 0.95], [0.1, 3.3, 0.1, 0.65, 1.1], [-0.2, 2.2, -0.9, 0.6, 0.9],
    ]
    for (const [x, y, z, r, tone] of leaves) s.ball(shade(s.accent, tone), r * f, x * f, y * f - r * f * 0.3, z * f, undefined, 0.8)
  },
  darkobelisk(s) {
    // The wilderness obelisk: a dark stone tower with a bright orb on top.
    const steps: [number, number][] = [[0.6, 0.18], [0.46, 0.5], [0.52, 0.12], [0.4, 0.5], [0.46, 0.12], [0.32, 0.4]]
    let y = 0
    steps.forEach(([w, h], i) => {
      s.box(i % 2 ? shade(s.main, 0.82) : s.main, w, h, w, 0, y)
      y += h
    })
    s.pyramid(s.main, 0.36, 0.2, 0.36, 0, y)
    s.ball(s.accent, 0.13, 0, y + 0.22, 0, lit(s.accent, 2))
    s.glow(s.accent, 1.2, 0, y + 0.35, 0)
  },
  stand(s) {
    s.tube(0xa07c50, 0.16, 0.24, 0.06)
    s.cyl(0xa07c50, 0.04, 1.25, 0, 0.06)
    s.box(s.main, 0.5, 0.5, 0.28, 0, 0.82)
    s.box(shade(s.main, 0.8), 0.44, 0.22, 0.26, 0, 0.6)
    for (const x of [-1, 1]) s.ball(s.main, 0.13, x * 0.3, 1.14, 0, undefined, 0.8)
    s.ball(s.main, 0.16, 0, 1.38)
    s.slab(DARK, 0.2, 0.03, 0.02, 0, 1.55, 0.15)
  },
  statue(s) {
    const f = Math.min(Math.max(s.S, 0.7), 2.4)
    s.box(shade(s.main, 0.82), 0.72 * f, 0.1 * f, 0.72 * f)
    s.box(shade(s.main, 0.9), 0.6 * f, 0.18 * f, 0.6 * f, 0, 0.1 * f)
    s.tube(s.main, 0.13 * f, 0.2 * f, 0.5 * f, 0, 0.28 * f)
    s.tube(s.main, 0.2 * f, 0.14 * f, 0.34 * f, 0, 0.78 * f)
    for (const x of [-1, 1]) s.tube(s.main, 0.05 * f, 0.06 * f, 0.4 * f, x * 0.24 * f, 0.7 * f).rotation.z = x * 0.18
    s.cyl(s.main, 0.06 * f, 0.08 * f, 0, 1.12 * f)
    s.ball(s.main, 0.14 * f, 0, 1.18 * f)
  },
  pedestal(s) {
    const f = Math.min(Math.max(s.S, 0.7), 2.2)
    s.box(shade(s.main, 0.85), 0.62 * f, 0.1 * f, 0.62 * f)
    s.box(s.main, 0.5 * f, 0.08 * f, 0.5 * f, 0, 0.1 * f)
    s.tube(s.main, 0.18 * f, 0.2 * f, 0.62 * f, 0, 0.18 * f)
    s.ring(shade(s.main, 0.85), 0.2 * f, 0.03 * f, 0, 0.22 * f)
    s.box(s.main, 0.48 * f, 0.07 * f, 0.48 * f, 0, 0.8 * f)
    s.box(shade(s.main, 0.85), 0.58 * f, 0.07 * f, 0.58 * f, 0, 0.87 * f)
  },
  trophy(s) {
    const f = Math.min(Math.max(s.S, 0.7), 2.2)
    s.box(shade(s.main, 0.85), 0.56 * f, 0.1 * f, 0.56 * f)
    s.tube(s.main, 0.17 * f, 0.19 * f, 0.56 * f, 0, 0.1 * f)
    s.box(shade(s.main, 0.85), 0.5 * f, 0.08 * f, 0.5 * f, 0, 0.66 * f)
    s.tube(s.accent, 0.05 * f, 0.1 * f, 0.08 * f, 0, 0.74 * f)
    s.tube(s.accent, 0.15 * f, 0.05 * f, 0.2 * f, 0, 0.82 * f)
    for (const x of [-1, 1]) s.hoop(s.accent, 0.07 * f, 0.015 * f, x * 0.17 * f, 0.94 * f, 0)
  },
  goldpile(s) {
    const r = Math.min(s.S / 2, 0.42)
    s.cone(s.main, r, r * 0.9)
    for (let i = 0; i < 9; i++) {
      const out = r * (0.3 + (i % 3) * 0.25)
      s.cyl(shade(s.main, 1.15), 0.05, 0.015, Math.cos(i * 2.4) * out, (i % 4) * 0.05, Math.sin(i * 2.4) * out)
    }
    s.glow(0xffe08a, r * 1.6, 0, r * 0.6, 0)
  },
  case(s) {
    s.box(s.main, s.W, 0.78, s.D)
    s.box(s.trim, s.W + 0.04, 0.04, s.D + 0.04, 0, 0.78)
    s.ball(s.accent, 0.12, 0, 0.84)
    s.box(0x9fd0ff, s.W - 0.08, 0.5, s.D - 0.08, 0, 0.82, 0, GLASS)
    s.box(s.trim, s.W - 0.04, 0.04, s.D - 0.04, 0, 1.32)
  },
  tank(s) {
    s.box(s.main, s.W, 0.5, s.D)
    s.box(s.accent, s.W - 0.08, 0.6, s.D - 0.08, 0, 0.5, 0, GLASS)
    s.ball(0xe08a2e, 0.06, s.W * 0.15, 0.75, 0)
    s.box(s.trim, s.W, 0.05, s.D, 0, 1.1)
  },
  pool(s) {
    // The bathysphere pool: an eight-sided stone edge around deep water, with a block on each corner.
    const r = s.S / 2
    s.prism(s.main, r, 0.34, 8)
    s.prism(shade(s.main, 0.55), r * 0.86, 0.01, 8, 0, 0.34)
    s.prism(s.accent, r * 0.84, 0.02, 8, 0, 0.35, 0, { ...GLASS, ...lit(s.accent, 0.25) })
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 4
      s.box(shade(s.main, 0.85), 0.16, 0.44, 0.16, Math.cos(a) * r * 0.93, 0, Math.sin(a) * r * 0.93)
    }
  },
  pethouse(s) {
    const w = s.W * 0.84
    const d = s.D * 0.84
    s.box(s.main, w, 0.62, d)
    s.pyramid(s.trim, w + 0.2, 0.46, d + 0.2, 0, 0.62)
    s.slab(DARK, Math.min(0.36, w * 0.38), 0.3, 0.03, 0, 0, d / 2)
    s.cyl(DARK, Math.min(0.18, w * 0.19), 0.03, 0, 0.285, d / 2).rotation.x = Math.PI / 2
    s.ball(0x7d7d80, 0.07, w * 0.3, 0, d / 2 + 0.14, undefined, 0.5)
  },
  // ---------------------------------------------------------------- garden
  tree(s) {
    const f = Math.max(1, Math.min(s.S, 2))
    for (let i = 0; i < 4; i++) s.cone(BARK, 0.12 * f, 0.3 * f, Math.cos(i * 1.57 + 0.4) * 0.16 * f, 0, Math.sin(i * 1.57 + 0.4) * 0.16 * f)
    s.tube(BARK, 0.1 * f, 0.18 * f, 1.5 * f)
    for (const [lean, y] of [[0.6, 1.1], [-0.6, 1.25]] as const) s.tube(BARK, 0.04 * f, 0.07 * f, 0.6 * f, Math.sin(lean) * 0.25 * f, y * f).rotation.z = -lean
    const blobs: [number, number, number, number, number][] = [[0, 1.5, 0, 0.8, 1], [0.55, 1.9, 0.2, 0.55, 0.9], [-0.5, 2.0, -0.25, 0.55, 1.1], [0.1, 2.4, -0.2, 0.5, 1.05], [-0.15, 1.75, 0.5, 0.45, 0.95]]
    for (const [x, y, z, r, tone] of blobs) s.ball(shade(s.accent, tone), r * f, x * f, y * f - r * f * 0.3, z * f, undefined, 0.85)
  },
  deadtree(s) {
    const wood = 0x5a4a3a
    s.tube(wood, 0.08, 0.16, 1.5)
    const branches: [number, number, number][] = [[0.8, 0.9, 0.8], [-0.7, 1.1, 0.75], [0.4, 1.45, 0.6], [-0.3, 1.5, 0.5]]
    for (const [tilt, y, len] of branches) {
      s.tube(wood, 0.02, 0.05, len, Math.sin(tilt) * len * 0.45, y, 0).rotation.z = -tilt
      s.tube(wood, 0.012, 0.025, len * 0.5, Math.sin(tilt) * len * 0.8, y + len * 0.42, 0.08).rotation.set(0.4, 0, -tilt * 1.6)
    }
  },
  planter(s) {
    const [L, D] = [Math.max(s.W, 0.8), Math.min(s.D, 0.46)]
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(shade(s.main, 0.7), 0.07, 0.34, 0.07, x * (L / 2 - 0.05), 0, z * (D / 2 - 0.05))
    s.box(s.main, L - 0.06, 0.24, D - 0.04, 0, 0.08)
    s.box(shade(s.main, 1.2), L, 0.05, D, 0, 0.31)
    s.slab(0x3e2c20, L - 0.12, 0.012, D - 0.1, 0, 0.358)
    // Leaves and three sorts of flowers, tall ones in the middle.
    const petals = [0x6a5ac8, 0xd070c0, 0xf0ece0, 0x7a6ad0, 0xe090d0]
    for (let i = 0; i < 9; i++) {
      const x = (i / 8 - 0.5) * (L - 0.22)
      const z = (((i * 5) % 3) - 1) * D * 0.2
      const h = 0.2 + ((i * 7) % 4) * 0.055 + (i === 3 || i === 4 ? 0.16 : 0)
      s.ball(shade(LEAF, 0.85 + (i % 3) * 0.12), 0.085, x, 0.33, z, undefined, 0.8)
      s.tube(0x4a7a3a, 0.008, 0.012, h, x, 0.36, z)
      const c = petals[i % petals.length]
      for (let k = 0; k < 5; k++) s.ball(c, 0.026, x + Math.cos(k * 1.257) * 0.034, 0.34 + h, z + Math.sin(k * 1.257) * 0.034)
      s.ball(0xf0d050, 0.02, x, 0.355 + h, z)
    }
  },
  easel(s) {
    // Two front legs, one back leg and a shelf with a shield that is not finished.
    const leg = (x: number, z: number, lean: number, back: number) => {
      const m = s.box(s.main, 0.055, 1.7, 0.055, x, 0, z)
      m.rotation.set(back, 0, lean)
    }
    for (const e of [-1, 1]) leg(e * 0.17, 0.08, e * 0.14, -0.1)
    leg(0, -0.22, 0, 0.2)
    s.box(shade(s.main, 0.85), 0.62, 0.05, 0.14, 0, 0.62, 0.17)
    s.box(shade(s.main, 0.85), 0.36, 0.05, 0.05, 0, 1.3, 0.04)
    const shield = s.cyl(0xb8935c, 0.25, 0.04, 0, 0.9, 0.17)
    shield.rotation.x = Math.PI / 2 - 0.1
    s.hoop(0x8d8d92, 0.25, 0.022, 0, 0.92, 0.18).rotation.x = -0.1
    // Paint pots and drops.
    const pots: [number, number, number][] = [[-0.34, 0.24, 0xc83020], [0.33, 0.26, 0xe0b830], [-0.3, -0.1, 0x3f6fc4]]
    for (const [x, z, c] of pots) {
      s.tube(0x55555c, 0.075, 0.06, 0.13, x, 0, z)
      s.cyl(c, 0.066, 0.012, x, 0.122, z)
      s.cyl(c, 0.06, 0.006, x * 0.72, 0, z + 0.08)
    }
  },
  gift(s) {
    const a = Math.min(s.S * 0.86, 1.5)
    const gold = 0xe0b030
    s.box(s.main, a, a * 0.92, a)
    for (const [w, d] of [[a * 0.2, a + 0.03], [a + 0.03, a * 0.2]]) s.slab(gold, w, a * 0.92 + 0.015, d)
    // The bow: four loops and a knot.
    for (let i = 0; i < 4; i++) {
      const t = i * (Math.PI / 2) + Math.PI / 4
      const loop = s.hoop(gold, a * 0.13, a * 0.04, Math.cos(t) * a * 0.16, a * 1.02, Math.sin(t) * a * 0.16)
      loop.rotation.y = -t
      loop.scale.set(1.25, 0.8, 2)
    }
    s.ball(shade(gold, 1.1), a * 0.08, 0, a * 0.93, 0)
  },
  snowman(s) {
    const f = Math.min(1, s.S / 0.86)
    const coal = 0x2a2c34
    s.ball(shade(s.main, 0.95), 0.43 * f, 0, -0.02, 0, undefined, 0.42)
    s.ball(s.main, 0.38 * f, 0, 0.05 * f, 0, undefined, 0.95)
    s.ball(s.main, 0.23 * f, 0, 0.66 * f, 0)
    const dot = (x: number, y: number, r: number, out: number) => s.ball(coal, r * f, x * f, y * f, out * f)
    for (const e of [-1, 1]) dot(e * 0.08, 0.92, 0.028, 0.2)
    for (const x of [-0.1, -0.05, 0, 0.05, 0.1]) dot(x, 0.76 + x * x * 5, 0.018, 0.205)
    for (const [y, z] of [[0.55, 0.3], [0.41, 0.36], [0.27, 0.36]]) dot(0, y, 0.032, z)
    s.cone(0xd8742a, 0.036 * f, 0.2 * f, 0, 0.78 * f, 0.3 * f).rotation.x = Math.PI / 2
    if (s.variant === 2) {
      for (const e of [-1, 1]) s.cone(0xc0202c, 0.075 * f, 0.15 * f, (0.12 + e * 0.07) * f, 1.0 * f, 0.08 * f).rotation.z = e * 1.57
      s.ball(0xe03040, 0.04 * f, 0.12 * f, 1.035 * f, 0.09 * f)
    }
    if (s.variant === 3) {
      s.cyl(0x34345a, 0.27 * f, 0.03 * f, 0, 1.03 * f)
      s.tube(0x34345a, 0.19 * f, 0.165 * f, 0.26 * f, 0, 1.05 * f)
      s.cyl(0x6a5aa8, 0.175 * f, 0.06 * f, 0, 1.06 * f)
    }
  },
  candycane(s) {
    const f = Math.min(1, s.S / 0.86)
    const red = 0xc0202c
    const r = 0.1 * f
    s.ball(0x6a4a34, 0.24 * f, 0.22 * f, -0.03, 0, undefined, 0.35)
    const step = 0.17 * f
    for (let i = 0; i < 7; i++) s.cyl(i % 2 ? red : s.main, r, step, 0.22 * f, i * step)
    // The hook: short parts around a half circle.
    const [R, n, y] = [0.22 * f, 9, 7 * step]
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 1.08
      s.cyl(i % 2 ? s.main : red, r, (R * Math.PI * 1.08 * 1.3) / n, Math.cos(a) * R, y + Math.sin(a) * R - (R * Math.PI * 1.08 * 0.65) / n).rotation.z = a
    }
    s.ball(red, r, Math.cos(Math.PI * 1.08) * R, y + Math.sin(Math.PI * 1.08) * R - r, 0)
  },
  lollipop(s) {
    const r = Math.min(0.42, s.S * 0.48)
    s.tube(s.main, 0.035, 0.045, 0.95)
    s.ball(0xdfe9f2, r, 0, 0.88, 0).scale.z = 0.2
    s.hoop(0xc02430, r * 0.96, 0.03, 0, 0.88 + r, 0)
    for (const e of [-1, 1]) s.picture(PEPPERMINT, true, r * 1.94, r * 1.94, 0.88 + r, e * 0.102)
  },
  lodgesign(s) {
    const red = 0xc0202c
    for (let i = 0; i < 9; i++) s.cyl(i % 2 ? red : s.main, 0.055, 0.18, 0, i * 0.18)
    s.tube(shade(s.main, 0.8), 0.07, 0.14, 0.14)
    s.ball(red, 0.09, 0, 1.6, 0)
    s.box(shade(s.main, 0.72), 0.66, 0.36, 0.05, -0.03, 1.02, 0)
    s.picture(lodge(true), false, 1.04, 0.52, 1.2, 0.075)
    s.picture(lodge(false), false, 1.04, 0.52, 1.2, -0.075)
    for (const x of [-1, 1]) s.hoop(shade(s.main, 0.8), 0.1, 0.014, x * 0.15, 0.88, 0)
  },
  fir(s) {
    const f = Math.max(1, Math.min(s.S, 1.6))
    s.cyl(BARK, 0.1 * f, 1.0 * f)
    for (let i = 0; i < 6; i++) {
      const [r, y] = [(0.6 - i * 0.088) * f, (0.75 + i * 0.3) * f]
      s.cone(shade(0x2c5f46, 1 + i * 0.05), r, 0.56 * f, 0, y)
      s.cone(0xeaf2f8, r * 0.7, 0.4 * f, 0, y + 0.175 * f)
    }
  },
  conifer(s) {
    const f = Math.max(1, Math.min(s.S, 1.6))
    s.tube(0xa5652a, 0.18 * f, 0.22 * f, 0.18 * f)
    s.cyl(BARK, 0.08 * f, 0.3 * f, 0, 0.18 * f)
    for (let i = 0; i < 4; i++) s.cone(shade(0x2f7a3e, 1 + i * 0.07), (0.66 - i * 0.13) * f, 0.7 * f, 0, (0.4 + i * 0.42) * f)
    s.octa(GOLD, 0.2 * f, 0.2 * f, 0.06 * f, 0, 2.32 * f, 0, lit(GOLD, 1.5))
    s.glow(GOLD, 0.7 * f, 0, 2.42 * f, 0)
    const baubles: [number, number, number, number][] = [[0.38, 0.75, 0.3, 0xd04a3a], [-0.4, 0.9, 0.2, 0x3f6fc4], [0.12, 1.25, 0.36, 0xe0c040], [-0.2, 1.6, 0.22, 0xd04a3a], [0.3, 1.1, -0.3, 0x3f6fc4]]
    for (const [x, y, z, c] of baubles) s.ball(c, 0.06 * f, x * f, y * f, z * f, lit(c, 0.4))
  },
  plant(s) {
    s.tube(s.main, 0.2, 0.14, 0.26)
    s.ring(shade(s.main, 0.85), 0.2, 0.025, 0, 0.26)
    s.cyl(0x3a2a1a, 0.17, 0.02, 0, 0.24)
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05
      s.ball(shade(LEAF, 0.85 + (i % 3) * 0.12), 0.16, Math.cos(a) * 0.14, 0.3 + (i % 2) * 0.12, Math.sin(a) * 0.14, undefined, 0.8)
    }
    s.ball(LEAF, 0.2, 0, 0.42)
    for (const [x, y, z] of [[0.17, 0.66, 0.13], [-0.2, 0.58, 0.1], [0.02, 0.78, -0.14], [-0.05, 0.7, 0.2]] as const) s.ball(s.accent, 0.065, x, y, z)
  },
  bush(s) {
    const r = s.S / 2
    const blobs: [number, number, number, number, number][] = [[0, 0, 0, 0.9, 1], [0.38, 0.4, 0.25, 0.6, 0.86], [-0.42, 0.45, -0.2, 0.56, 1.12], [0.1, 0.6, -0.4, 0.5, 0.95], [-0.15, 0.3, 0.45, 0.5, 1.05]]
    for (const [x, y, z, size, tone] of blobs) s.ball(shade(LEAF, tone), r * size, x * r, y * r, z * r, undefined, 0.8)
  },
  mushroom(s) {
    for (const [x, z, f] of [[0, 0, 1], [0.22, 0.16, 0.6], [-0.2, 0.12, 0.72]] as const) {
      s.tube(WHITE, 0.04 * f, 0.06 * f, 0.26 * f, x, 0, z)
      s.ball(s.accent, 0.18 * f, x, 0.2 * f, z, undefined, 0.6)
      for (const a of [0.4, 2.4, 4.4]) s.ball(WHITE, 0.03 * f, x + Math.cos(a) * 0.1 * f, 0.33 * f, z + Math.sin(a) * 0.1 * f, undefined, 0.5)
    }
  },
  hedge(s) {
    const h = s.tall ? 1.8 : 0.8
    s.box(s.main, s.W, h, s.D)
    // A row of soft bumps on top.
    const alongX = s.W >= s.D
    const L = alongX ? s.W : s.D
    const n = Math.max(1, Math.round(L / 0.5))
    for (let i = 0; i < n; i++) {
      const a = -L / 2 + (L / n) * (i + 0.5)
      s.ball(shade(s.main, 1 + (i % 2) * 0.12), 0.3, alongX ? a : 0, h - 0.16, alongX ? 0 : a, undefined, 0.6)
    }
  },
  fence(s) {
    const alongX = s.W >= s.D
    const L = alongX ? s.W : s.D
    const put = (c: number, along: number, h: number, t: number, a: number, y: number) => (alongX ? s.slab(c, along, h, t, a, y) : s.slab(c, t, h, along, 0, y, a))
    const n = Math.max(2, Math.round(L / 0.3) + 1)
    for (let i = 0; i < n; i++) {
      const a = -L / 2 + 0.04 + (i * (L - 0.08)) / (n - 1)
      const post = i === 0 || i === n - 1
      put(s.main, post ? 0.1 : 0.07, post ? 1.0 : 0.88, post ? 0.1 : 0.04, a, 0)
      // A point on top of each picket.
      s.pyramid(s.main, post ? 0.12 : 0.08, 0.1, post ? 0.12 : 0.06, alongX ? a : 0, post ? 1.0 : 0.88, alongX ? 0 : a)
    }
    for (const y of [0.25, 0.66]) put(s.trim, L, 0.06, 0.03, 0, y)
  },
  kerb(s) {
    s.box(s.main, s.W, 0.14, s.D)
  },
  gardenwall(s) {
    const alongX = s.W >= s.D
    const L = alongX ? s.W : s.D
    const t = 0.34
    const put = (c: number, along: number, h: number, thick: number, a: number, y: number) => (alongX ? s.box(c, along, h, thick, a, y) : s.box(c, thick, h, along, 0, y, a))
    put(s.main, L, 0.8, t, 0, 0)
    // Cap stones along the top and a post at each end.
    const n = Math.max(1, Math.round(L / 0.5))
    for (let i = 0; i < n; i++) put(shade(s.main, 0.86 + (i % 2) * 0.12), L / n - 0.03, 0.1, t + 0.08, -L / 2 + (L / n) * (i + 0.5), 0.8)
    if (L > 1.2) for (const a of [-1, 1]) put(shade(s.main, 0.9), 0.4, 1.0, t + 0.1, a * (L / 2 - 0.2), 0)
  },
  fountain(s) {
    const r = s.S / 2
    s.tube(s.main, r, r * 0.94, 0.3)
    s.ring(shade(s.main, 0.88), r - 0.03, 0.05, 0, 0.3)
    s.cyl(s.accent, r - 0.09, 0.03, 0, 0.26, 0, GLASS)
    s.tube(s.main, Math.max(0.07, r * 0.12), Math.max(0.1, r * 0.2), 0.75, 0, 0.26)
    s.tube(s.main, r * 0.46, r * 0.14, 0.12, 0, 1.0)
    s.cyl(s.accent, r * 0.4, 0.02, 0, 1.1, 0, GLASS)
    s.tube(s.main, 0.05, 0.07, 0.24, 0, 1.1)
    s.ball(s.accent, r * 0.14, 0, 1.32, 0, GLASS)
    for (let i = 0; i < 4; i++) s.cyl(s.accent, 0.015, 0.75, Math.cos(i * 1.57) * r * 0.4, 0.3, Math.sin(i * 1.57) * r * 0.4, GLASS)
  },
  well(s) {
    const r = Math.min(s.S / 2, 0.8)
    s.tube(s.main, r, r * 1.04, 0.6)
    s.ring(shade(s.main, 0.86), r - 0.04, 0.06, 0, 0.6)
    s.cyl(s.accent, r - 0.14, 0.03, 0, 0.42, 0, GLASS)
    for (const x of [-1, 1]) s.box(0xa07c50, 0.09, 1.25, 0.09, x * (r - 0.06), 0.6)
    s.cyl(0xa07c50, 0.04, r * 2, 0, 1.5 - r, 0).rotation.z = Math.PI / 2
    s.pyramid(0x7a4a32, r * 2.4, 0.5, r * 2.0, 0, 1.85)
    s.tube(0xa07c50, 0.1, 0.08, 0.16, 0.1, 0.95)
    s.cyl(0xd8d2c0, 0.008, 0.45, 0.1, 1.1)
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
    s.slab(DARK, 0.3, 0.36, 0.03, 0, 0, d / 2)
  },
  rock(s) {
    const r = s.S / 2
    s.ball(s.main, r * 0.9, 0, 0, 0, undefined, 0.6)
    s.ball(shade(s.main, 0.85), r * 0.5, r * 0.45, 0, r * 0.3, undefined, 0.7)
    s.ball(shade(s.main, 1.1), r * 0.4, -r * 0.5, 0, -r * 0.25, undefined, 0.6)
  },
  obelisk(s) {
    // The small (summoning) obelisk: a pointed stone with a soft glow.
    s.box(shade(s.main, 0.85), 0.5, 0.1, 0.5)
    s.box(s.main, 0.4, 0.1, 0.4, 0, 0.1)
    s.tube(s.main, 0.14, 0.2, 1.3, 0, 0.2)
    s.cone(s.main, 0.14, 0.26, 0, 1.5)
    s.ring(0x6ad0c0, 0.2, 0.02, 0, 0.8, 0, lit(0x6ad0c0, 1.2))
    s.glow(0x6ad0c0, 0.9, 0, 0.9, 0)
  },
  headstone(s) {
    s.box(shade(s.main, 0.85), 0.6, 0.08, 0.3)
    s.box(s.main, 0.5, 0.55, 0.14, 0, 0.08)
    s.cyl(s.main, 0.25, 0.14, 0, 0.56, 0).rotation.x = Math.PI / 2
    s.slab(shade(s.main, 0.7), 0.3, 0.03, 0.02, 0, 0.5, 0.08)
    s.slab(shade(s.main, 0.7), 0.22, 0.03, 0.02, 0, 0.4, 0.08)
  },
  balloons(s) {
    const cols = s.accent === 0xe090b0 ? [0xc0302a, 0xd8b020, 0x2f68c0] : [s.accent, shade(s.accent, 1.12), shade(s.accent, 0.9)]
    s.box(IRON, 0.14, 0.1, 0.14)
    for (const [i, [x, h, z]] of ([[0, 1.5, 0], [0.2, 1.25, 0.12], [-0.18, 1.3, -0.1]] as const).entries()) {
      s.cyl(WHITE, 0.008, h, x * 0.5, 0.05, z * 0.5).rotation.z = -x * 0.25
      s.ball(cols[i], 0.17, x, h - 0.05, z, { roughness: 0.3 }, 1.15)
    }
  },
  floorballoons(s) {
    // Three balloons that lie on the floor, each with a yellow ribbon.
    const cols = s.accent === 0xe090b0 ? [0xc0302a, 0xd8b020, 0x2f68c0] : [s.accent, s.accent, shade(s.accent, 1.12)]
    for (const [i, [x, z, r]] of ([[-0.24, 0.16, 0.17], [-0.12, -0.24, 0.15], [0.24, -0.02, 0.18]] as const).entries()) {
      s.ball(cols[i], r, x, 0, z, { roughness: 0.3 }, 0.92)
      s.cone(cols[i], 0.035, 0.05, x + r * 0.8, 0.02, z + r * 0.62)
      for (const a of [0.3, 1.2]) s.slab(0xd8b020, 0.16, 0.012, 0.03, x + r * 0.95 + Math.cos(a) * 0.05, 0.004, z + r * 0.8 + Math.sin(a) * 0.06).rotation.y = -a
    }
  },
  fern(s) {
    s.g.add(new THREE.Mesh(fernGeometry(Math.min(s.S * 0.62, 0.8)), s.material(0x4a8030, { side: THREE.DoubleSide, vertexColors: true })))
  },
  presents(s) {
    const f = Math.max(0.8, s.S * 0.6)
    const boxes: [number, number, number, number, number][] = [[0, 0, 0.5, 0.36, s.accent], [0.34, 0.2, 0.34, 0.26, 0x3f6fc4], [-0.3, 0.26, 0.3, 0.24, 0x4f9a48], [0.02, -0.02, 0.3, 0.22, 0xe0c040]]
    boxes.forEach(([x, z, w, h, c], i) => {
      const y = i === 3 ? 0.36 * f : 0
      s.box(c, w * f, h * f, w * f, x * f, y, z * f)
      s.slab(WHITE, w * f + 0.012, h * f + 0.012, 0.05 * f, x * f, y, z * f)
      s.slab(WHITE, 0.05 * f, h * f + 0.012, w * f + 0.012, x * f, y, z * f)
      s.ball(WHITE, 0.05 * f, x * f, y + h * f, z * f)
    })
  },
  pumpkin(s) {
    const r = Math.min(s.S / 2, 0.4)
    for (let i = 0; i < 5; i++) s.ball(shade(s.main, 0.92 + (i % 2) * 0.1), r * 0.62, Math.cos(i * 1.257) * r * 0.36, 0, Math.sin(i * 1.257) * r * 0.36, undefined, 1.15)
    s.tube(0x4f7a3a, 0.025, 0.045, 0.14, 0, r * 1.36).rotation.z = 0.3
  },
  cannon(s) {
    s.box(0xa07c50, 0.5, 0.3, 0.7)
    for (const x of [-1, 1]) s.cyl(0x6b4a2e, 0.2, 0.06, x * 0.3, 0.17, 0.1).rotation.z = Math.PI / 2
    s.tube(s.main, 0.1, 0.15, 0.95, 0, 0.3, 0.1).rotation.x = 1.1
    s.ball(s.accent, 0.1, 0, 0.75, 0.5)
  },
  telescope(s) {
    // A telescope on three legs, pointed at the sky.
    for (const a of TRIPOD) s.tube(s.main, 0.02, 0.03, 1.0, Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17).rotation.set(Math.sin(a) * 0.34, 0, -Math.cos(a) * 0.34)
    s.ball(s.trim, 0.06, 0, 0.9)
    s.tube(GOLD, 0.07, 0.05, 0.75, 0, 0.72, 0.1).rotation.x = 1.0
    s.tube(shade(GOLD, 0.8), 0.085, 0.085, 0.1, 0, 1.18, 0.39).rotation.x = 1.0
  },
  // ---------------------------------------------------------------- smaller decor
  bookpile(s) {
    for (let i = 0; i < 5; i++) s.box(BOOKS[i % BOOKS.length], 0.34 - (i % 2) * 0.04, 0.07, 0.26, (i % 3) * 0.03 - 0.03, i * 0.07, 0).rotation.y = i * 0.5
    s.box(BOOKS[4], 0.3, 0.07, 0.24, 0.28, 0, 0.18).rotation.y = 0.9
  },
  scrolls(s) {
    const spots: [number, number, number, number][] = [[-0.12, 0, 0, 0.2], [0.02, 0, 0.02, -0.3], [0.16, 0, -0.03, 0.1], [-0.05, 0.1, 0, 0.5], [0.09, 0.1, 0.02, -0.2], [0.02, 0.2, 0, 0.3]]
    for (const [x, y, z, turn] of spots) s.cyl(s.accent, 0.05, 0.4, x, y - 0.15, z).rotation.set(Math.PI / 2, 0, turn)
    s.hoop(0x9a3a3a, 0.052, 0.012, 0.02, 0.25, 0.02)
  },
  floatbooks(s) {
    // Books that hang in the air, with a faint glow under each one.
    const spots: [number, number, number, number][] = [[-0.2, 0.9, 0.05, 0.4], [0.18, 1.2, -0.08, -0.5], [0, 1.55, 0.1, 0.2]]
    spots.forEach(([x, y, z, turn], i) => {
      s.box(BOOKS[i + 1], 0.3, 0.06, 0.22, x, y, z).rotation.set(0.2, turn, 0.15)
      s.slab(WHITE, 0.27, 0.035, 0.2, x, y + 0.012, z).rotation.set(0.2, turn, 0.15)
      s.glow(s.accent, 0.6, x, y, z)
    })
  },
  quill(s) {
    s.tube(IRON, 0.08, 0.1, 0.12)
    s.cyl(DARK, 0.07, 0.01, 0, 0.115)
    s.cone(WHITE, 0.06, 0.6, 0.05, 0.75, 0).rotation.z = -0.3
    s.cyl(0xd8d2c0, 0.01, 0.3, -0.03, 0.5, 0).rotation.z = -0.3
    s.glow(0x8a5cf0, 0.5, 0, 0.9, 0)
  },
  urn(s) {
    s.tube(s.main, 0.1, 0.16, 0.08)
    s.ball(s.main, 0.22, 0, 0.06, 0, undefined, 1.1)
    s.tube(s.main, 0.13, 0.1, 0.14, 0, 0.5)
    s.ring(s.trim, 0.135, 0.02, 0, 0.64)
    s.ball(s.main, 0.11, 0, 0.62, 0, undefined, 0.6)
    s.ball(s.trim, 0.03, 0, 0.76)
    for (const x of [-1, 1]) s.hoop(s.trim, 0.07, 0.015, x * 0.24, 0.38, 0)
  },
  bowl(s) {
    s.tube(s.main, 0.26, 0.12, 0.16)
    s.ring(shade(s.main, 1.4), 0.26, 0.02, 0, 0.16)
    const sweets = [0xd04a3a, 0xe0c040, 0x4f9a48, 0x8a55c4, s.accent]
    for (let i = 0; i < 7; i++) {
      const out = 0.13 * (i % 2 ? 1 : 0.4)
      s.ball(sweets[i % sweets.length], 0.05, Math.cos(i * 0.9) * out, 0.13, Math.sin(i * 0.9) * out)
    }
  },
  mirror(s) {
    // A standing mirror in a wood frame.
    for (const x of [-1, 1]) {
      s.box(s.main, 0.06, 0.06, 0.4, x * 0.26, 0)
      s.box(s.main, 0.05, 1.5, 0.05, x * 0.26, 0.05)
    }
    s.box(s.main, 0.5, 1.25, 0.04, 0, 0.3).rotation.x = -0.08
    s.slab(s.accent, 0.4, 1.12, 0.045, 0, 0.365, 0.005, { roughness: 0.08, metalness: 0.6 }).rotation.x = -0.08
    s.box(s.trim, 0.3, 0.1, 0.05, 0, 1.56)
  },
  bannerpole(s) {
    const top = s.tall ? 2.2 : 1.8
    const drop = s.tall ? 1.4 : 1.0
    s.tube(IRON, 0.12, 0.16, 0.06)
    s.cyl(0xa07c50, 0.03, top, 0, 0.06)
    s.cyl(0xa07c50, 0.02, 0.5, 0.2, top - 0.25, 0).rotation.z = Math.PI / 2
    s.slab(s.accent, 0.44, drop, 0.02, 0.22, top - drop, 0)
    s.octa(GOLD, 0.16, 0.16, 0.03, 0.22, top - 0.5, 0.015)
    s.cone(GOLD, 0.04, 0.1, 0, top + 0.06)
  },
  vaultdoor(s) {
    const r = Math.min(s.W / 2 - 0.05, 0.95)
    s.box(shade(s.main, 0.7), s.W, r * 2 + 0.3, 0.2, 0, 0, -s.D / 2 + 0.12)
    s.cyl(s.main, r, 0.16, 0, r + 0.07, -s.D / 2 + 0.26).rotation.x = Math.PI / 2
    s.hoop(shade(s.main, 1.3), r * 0.4, 0.035, 0, r + 0.15, -s.D / 2 + 0.38)
    for (let i = 0; i < 3; i++) s.slab(shade(s.main, 1.3), r * 0.8, 0.04, 0.03, 0, r + 0.13, -s.D / 2 + 0.38).rotation.z = (i * Math.PI) / 3
    for (let i = 0; i < 8; i++) s.ball(IRON, 0.05, Math.cos(i * 0.785) * r * 0.84, r + 0.1 + Math.sin(i * 0.785) * r * 0.84, -s.D / 2 + 0.34)
  },
  box(s) {
    s.box(s.main, s.W, 0.8, s.D)
    s.box(s.trim, s.W + 0.03, 0.05, s.D + 0.03, 0, 0.8)
  },

  // ---------------------------------------------------------------- floor covers
  rug(s) {
    // A dark border, a thin light line and a field with a diamond in each part of its length.
    const [w, d] = [s.W + 0.04, s.D - 0.08]
    s.slab(shade(s.main, 0.5), w, 0.02, d)
    s.slab(shade(s.main, 1.25), w - 0.3, 0.024, d - 0.3)
    s.slab(shade(s.main, 0.78), w - 0.4, 0.028, d - 0.4)
    const [fw, fd] = [w - 0.7, d - 0.7]
    if (fw > 0.3 && fd > 0.3) {
      const n = Math.max(1, Math.round(Math.max(fw, fd) / Math.min(fw, fd)))
      const along = fd >= fw
      const r = Math.min(Math.min(fw, fd) / 2, Math.max(fw, fd) / n / 2) * 0.92
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n - 0.5) * Math.max(fw, fd)
        s.diamond(shade(s.main, 1.1), r, 0.032, along ? 0 : t, along ? t : 0)
        s.diamond(shade(s.main, 0.5), r * 0.62, 0.036, along ? 0 : t, along ? t : 0)
        s.diamond(shade(s.main, 1.25), r * 0.28, 0.04, along ? 0 : t, along ? t : 0)
      }
    }
    // A fringe at the two short ends.
    for (const z of [-1, 1]) s.slab(0xd8cbb0, w, 0.014, 0.08, 0, 0, z * (s.D / 2 - 0.02))
  },
  roundrug(s) {
    s.cyl(shade(s.main, 0.5), s.S / 2 + 0.02, 0.02)
    s.cyl(shade(s.main, 1.2), s.S / 2 - 0.14, 0.024)
    s.cyl(shade(s.main, 0.78), s.S / 2 - 0.2, 0.028)
    s.cyl(shade(s.main, 1.1), s.S / 3.4, 0.032)
    s.cyl(shade(s.main, 0.5), s.S / 3.8, 0.036)
    s.cyl(shade(s.main, 1.1), s.S / 8, 0.04)
  },
  ground(s) {
    s.slab(s.main, s.W + 0.14, 0.03, s.D + 0.14)
    // Tufts, so that a grass patch is not a flat tile.
    for (let i = 0; i < Math.min(40, Math.round(s.w * s.d * 2)); i++) {
      const x = (((i * 37) % 17) / 17 - 0.5) * s.W
      const z = (((i * 53) % 19) / 19 - 0.5) * s.D
      s.cone(shade(s.main, 1.15), 0.05, 0.12, x, 0.02, z)
    }
  },
  cobble(s) {
    if (!s.path) return
    s.g.add(new THREE.Mesh(stonesGeometry(s.path, s.w, s.d), s.material(s.main, { vertexColors: true })))
  },

  // ---------------------------------------------------------------- wall pieces: flat against the back (-z), at eye height
  painting(s) {
    const z = -s.D / 2 + 0.04
    const w = Math.min(s.W, 1.3)
    s.box(s.trim, w, 0.8, 0.05, 0, 1.1, z)
    s.slab(WHITE, w - 0.12, 0.68, 0.03, 0, 1.16, z + 0.02)
    s.slab(s.accent, w - 0.2, 0.6, 0.03, 0, 1.2, z + 0.025)
    s.slab(shade(s.accent, 1.3), (w - 0.2) * 0.5, 0.2, 0.03, -w * 0.1, 1.5, z + 0.03)
    s.slab(shade(s.accent, 0.7), w - 0.2, 0.14, 0.03, 0, 1.2, z + 0.03)
  },
  shelf(s) {
    const z = -s.D / 2 + 0.16
    s.box(s.main, s.W, 0.05, 0.3, 0, 1.3, z)
    for (const x of [-1, 1]) s.box(s.trim, 0.04, 0.16, 0.24, x * (s.W / 2 - 0.1), 1.14, z)
    s.tube(0xb5673f, 0.07, 0.05, 0.14, -s.W * 0.25, 1.35, z)
    s.books(s.W * 0.02, s.W * 0.36, 1.35, z, 0.16, 2)
  },
  wallclock(s) {
    const z = -s.D / 2 + 0.05
    s.cyl(s.main, 0.26, 0.06, 0, 1.45, z).rotation.x = Math.PI / 2
    s.cyl(WHITE, 0.21, 0.07, 0, 1.445, z).rotation.x = Math.PI / 2
    s.slab(DARK, 0.02, 0.15, 0.01, 0, 1.48, z + 0.04)
    s.slab(DARK, 0.1, 0.02, 0.01, 0.04, 1.47, z + 0.04)
  },
  banner(s) {
    const z = -s.D / 2 + 0.05
    s.cyl(s.trim, 0.025, 0.7, 0, 1.85, z).rotation.z = Math.PI / 2
    s.slab(s.accent, 0.56, 1.1, 0.03, 0, 1.1, z)
    s.octa(GOLD, 0.22, 0.22, 0.03, 0, 1.55, z + 0.02)
  },
  shield(s) {
    const z = -s.D / 2 + 0.05
    s.cyl(s.main, 0.28, 0.06, 0, 1.35, z).rotation.x = Math.PI / 2
    s.hoop(s.trim, 0.27, 0.025, 0, 1.38, z + 0.03)
    s.ball(s.trim, 0.07, 0, 1.31, z + 0.03)
  },
  wallballoons(s) {
    // Three balloons side by side on the wall.
    const cols = s.accent === 0xe090b0 ? [0x2f68c0, 0xc0302a, 0xd8b020] : [s.accent, shade(s.accent, 1.12), shade(s.accent, 0.92)]
    for (const [i, x] of [-0.27, 0, 0.27].entries()) {
      s.ball(cols[i], 0.17, x, 1.5 - (i % 2) * 0.08, -s.D / 2 + 0.2 + (i % 2) * 0.06, { roughness: 0.3 }, 1.15)
      s.cone(cols[i], 0.03, 0.05, x, 1.87 - (i % 2) * 0.08, -s.D / 2 + 0.2 + (i % 2) * 0.06)
    }
  },
  garland(s) {
    const z = -s.D / 2 + 0.06
    const n = Math.max(3, Math.round(s.W * 3))
    const cols = [s.accent, 0xd04a3a, 0x3f6fc4, 0x4f9a48]
    s.slab(DARK, s.W, 0.015, 0.015, 0, 2.05, z)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      s.ball(cols[i % cols.length], 0.06, -s.W / 2 + t * s.W, 1.95 - Math.sin(t * Math.PI) * 0.12, z, lit(cols[i % cols.length], 0.6))
    }
  },
  walllight(s) {
    const z = -s.D / 2 + 0.1
    s.box(s.main, 0.08, 0.3, 0.06, 0, 1.4, z - 0.06)
    s.tube(s.main, 0.09, 0.05, 0.1, 0, 1.6, z)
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
