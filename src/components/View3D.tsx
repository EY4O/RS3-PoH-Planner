import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { BUILD_AREA, PLOT_SIZE, ROOM_BY_ID } from '../data/rooms'
import { DRAG_TYPE, type Placing } from '../lib/camera'
import { applyMeasured, furnitureLook, shade, type MeasuredRow } from '../lib/furnitureLook'
import type { ModelIndex } from '../lib/gameModels'
import { canPlace } from '../lib/issues'
import { pieceRect, pieceSize, roomForRect, roomHasTile, type SizeOf } from '../lib/pieces'
import { overlaps, roomRect, roomSize, type Plan, type PlacedRoom } from '../lib/plan'
import { shapePoints } from '../lib/shapes'
import { roomDoors, rotatePoint } from '../lib/walls'
import { buildFurniture, SHARED_GEOMETRY, type MatFn } from './furniture3d'
import { loadModels, modelGeometry } from './modelGeometry'

interface Props {
  /** Theme id: the sky and ground colours follow it. */
  theme: string
  plan: Plan
  floor: number
  allFloors: boolean
  sizeOf: SizeOf
  selection: Set<string>
  /** Show roofs on the rooms that have no room above them. */
  roofs: boolean
  /** Game models from this PC, by furniture name. Null: use the drawn shapes. */
  models: ModelIndex | null
  byCategory: (name: string) => { category: string; subcategory: string }
  /** The room or piece in the hand (selected in the catalog), or null. */
  placing: Placing
  onSelect: (id: string | null) => void
  /** Put the item in the hand at this tile (its top-left tile) on the current floor. */
  onPlace: (x: number, y: number) => void
  /** An item was dragged from the catalog and dropped at this plot position. */
  onDrop: (data: string, x: number, y: number) => void
  /** The selected items are dragged by this number of tiles from where the drag started. */
  onDragMove: (ids: string[], dx: number, dy: number) => void
  onDragEnd: (moved: boolean) => void
}

const STOREY = 3
const WALL_H = 2.6
const WALL_T = 0.16

const FLOOR_COLOURS: Record<string, number> = {
  wood: 0x8a6440,
  teak: 0x9c6b3c,
  mahogany: 0x6e3b2a,
  'herringbone-light': 0xb08a5c,
  'herringbone-dark': 0x6b4a30,
  paving: 0x9a9488,
  'grey-flagstone': 0x7d7d7d,
  'red-flagstone': 0x8c5548,
  'dark-stone': 0x4a4a4f,
  terracotta: 0xb4643c,
  'kitchen-tile': 0xc8c0b0,
  'temple-tile': 0xa89a70,
  straw: 0xc8b060,
  mud: 0x6a5238,
}

/**
 * The wall that a wall piece hangs on: the side of its tiles where the room ends.
 * Returns the turn of the piece (its back goes to the wall) and its width along the wall.
 */
function wallSide(room: PlacedRoom | undefined, rect: { x: number; y: number; w: number; h: number }, rot: number): { angle: number; along: number; across: number } {
  const sides = [
    { angle: 0, along: rect.w, across: rect.h, tx: rect.x, ty: rect.y - 1 }, // north
    { angle: -Math.PI / 2, along: rect.h, across: rect.w, tx: rect.x + rect.w, ty: rect.y }, // east
    { angle: Math.PI, along: rect.w, across: rect.h, tx: rect.x, ty: rect.y + rect.h }, // south
    { angle: Math.PI / 2, along: rect.h, across: rect.w, tx: rect.x - 1, ty: rect.y }, // west
  ]
  // Start at the side that the turn of the piece points to, so the player can pick a wall in a corner.
  const first = ((rot / 90) % 4 + 4) % 4
  for (let i = 0; i < 4; i++) {
    const s = sides[(first + i) % 4]
    if (room && !roomHasTile(room, s.tx, s.ty)) return s
  }
  return sides[first]
}

/** Measured sizes and colours of the furniture (public/data/looks.json). Loaded one time, when the 3D view opens. */
let looksRequest: Promise<Record<string, MeasuredRow>> | null = null
function loadLooks(): Promise<Record<string, MeasuredRow>> {
  looksRequest ??= fetch(`${import.meta.env.BASE_URL}data/looks.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ looks?: Record<string, MeasuredRow> }>) : null))
    .then((d) => d?.looks ?? {})
    .catch(() => ({}))
  return looksRequest
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * Scale and move a drawn shape so that it fills the box of the game model ([x0, x1, y0, y1, z0, z1] in tiles).
 * A floor piece keeps its bottom on the floor. An axis where the model is flat (a rug) is not changed.
 */
function fitToBox(g: THREE.Group, box: number[], onFloor: boolean) {
  g.updateMatrixWorld(true)
  const drawn = new THREE.Box3()
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) drawn.expandByObject(o)
  })
  if (drawn.isEmpty()) return
  const lo = drawn.min.toArray()
  const hi = drawn.max.toArray()
  const scale = [1, 1, 1]
  const move = [0, 0, 0]
  for (let a = 0; a < 3; a++) {
    const from = a === 1 && onFloor ? Math.max(0, box[2]) : box[a * 2]
    const want = box[a * 2 + 1] - from
    const have = hi[a] - lo[a]
    if (want < 0.04 || have < 0.02) continue
    scale[a] = clamp(want / have, 0.3, 4)
    // The centre of the shape goes to the centre of the box. The bottom of a floor piece stays on the floor.
    move[a] = a === 1 && onFloor ? from - lo[a] * scale[a] : (from + box[a * 2 + 1]) / 2 - ((lo[a] + hi[a]) / 2) * scale[a]
  }
  g.scale.set(scale[0], scale[1], scale[2])
  g.position.set(move[0], move[1], move[2])
  // A glow is a round picture: it must stay round when the shape is made wider or higher.
  const mean = Math.cbrt(scale[0] * scale[1] * scale[2])
  g.traverse((o) => {
    if (o instanceof THREE.Sprite) o.scale.set((o.scale.x * mean) / scale[0], (o.scale.y * mean) / scale[1], 1)
  })
}

const css = (c: number) => '#' + c.toString(16).padStart(6, '0')
const floorTextures = new Map<string, THREE.Texture>()

/**
 * A drawn pattern for a floor style (planks, stone slabs, tiles). One picture covers 2 x 2 tiles
 * and repeats. No picture files: the pattern is drawn on a small canvas.
 */
function floorTexture(style: string, base: number): THREE.Texture {
  const hit = floorTextures.get(style)
  if (hit) return hit
  const N = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const g = canvas.getContext('2d')!
  let seed = style.length * 7919 + 13
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  g.fillStyle = css(base)
  g.fillRect(0, 0, N, N)
  const line = css(shade(base, 0.62))
  if (/herringbone/.test(style)) {
    // Short boards in a zigzag.
    for (let cy = 0; cy < 8; cy++)
      for (let cx = 0; cx < 8; cx++) {
        g.fillStyle = css(shade(base, 0.9 + rand() * 0.22))
        g.fillRect(cx * 16, cy * 16, 16, 16)
        g.strokeStyle = line
        g.beginPath()
        const up = (cx + cy) % 2 === 1
        g.moveTo(cx * 16, cy * 16 + (up ? 16 : 0))
        g.lineTo(cx * 16 + 16, cy * 16 + (up ? 0 : 16))
        g.stroke()
      }
  } else if (/wood|teak|mahogany/.test(style)) {
    // Long boards with end joints.
    for (let r = 0; r < 8; r++) {
      let x = -Math.floor(rand() * 60)
      while (x < N) {
        const len = 50 + Math.floor(rand() * 50)
        g.fillStyle = css(shade(base, 0.88 + rand() * 0.24))
        g.fillRect(x, r * 16, len, 16)
        g.fillStyle = line
        g.fillRect(x + len - 1, r * 16, 1, 16)
        x += len
      }
      g.fillStyle = line
      g.fillRect(0, r * 16, N, 1)
    }
  } else if (/tile|terracotta/.test(style)) {
    // Square tiles, four for each game tile.
    for (let cy = 0; cy < 4; cy++)
      for (let cx = 0; cx < 4; cx++) {
        g.fillStyle = css(shade(base, ((cx + cy) % 2 ? 0.93 : 1.07) + rand() * 0.05))
        g.fillRect(cx * 32 + 1, cy * 32 + 1, 30, 30)
      }
  } else if (/straw|mud/.test(style)) {
    for (let i = 0; i < 420; i++) {
      g.fillStyle = css(shade(base, 0.8 + rand() * 0.4))
      g.fillRect(rand() * N, rand() * N, style === 'straw' ? 9 : 4, style === 'straw' ? 1.5 : 3)
    }
  } else {
    // Stone slabs in rows, with mortar lines.
    g.fillStyle = line
    g.fillRect(0, 0, N, N)
    for (let r = 0; r < 4; r++)
      for (let c = -1; c < 2; c++) {
        g.fillStyle = css(shade(base, 0.86 + rand() * 0.26))
        g.fillRect(c * 64 + (r % 2 ? 32 : 0) + 1.5, r * 32 + 1.5, 61, 29)
      }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(0.5, 0.5)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  floorTextures.set(style, tex)
  return tex
}

/** A roof for a rectangular room: four sloped sides that meet in a ridge. w and d include the overhang. */
function hipRoof(w: number, d: number, h: number): THREE.BufferGeometry {
  const x = w / 2
  const z = d / 2
  const rx = Math.max(0, (w - d) / 2)
  const rz = Math.max(0, (d - w) / 2)
  const A = [-x, 0, -z]
  const B = [x, 0, -z]
  const C = [x, 0, z]
  const D = [-x, 0, z]
  const R1 = [-rx, h, -rz]
  const R2 = [rx, h, rz]
  const tris = w >= d ? [A, B, R2, A, R2, R1, C, D, R1, C, R1, R2, B, C, R2, D, A, R1] : [D, A, R1, D, R1, R2, B, C, R2, B, R2, R1, A, B, R1, C, D, R2]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris.flat()), 3))
  geo.computeVertexNormals()
  return geo
}

/** Plot-space outline of a room. */
function roomOutline(r: Pick<PlacedRoom, 'type' | 'rot' | 'x' | 'y'>): [number, number][] {
  const t = ROOM_BY_ID[r.type]
  return shapePoints(t.shape, t.w, t.h).map(([u, v]) => {
    const [x, y] = rotatePoint(u, v, t.w, t.h, r.rot)
    return [r.x + x, r.y + y]
  })
}

/** Build the wall segments of a room edge, leaving gaps for doorways and windows. */
function addWalls(group: THREE.Group, r: PlacedRoom, base: number, wallMat: THREE.Material, glassMat: THREE.Material, trimMat: THREE.Material) {
  const pts = roomOutline(r)
  const doors = roomDoors(r)
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i]
    const [bx, by] = pts[(i + 1) % pts.length]
    const len = Math.hypot(bx - ax, by - ay)
    if (len < 0.01) continue
    const ux = (bx - ax) / len
    const uy = (by - ay) / len
    // Openings on this edge, as [from, to, kind] in distance along the edge.
    const open: [number, number, 'door' | 'window'][] = []
    for (const d of doors) {
      if (d.kind === 'wall') continue
      const horiz = Math.abs(uy) < 1e-6
      const vert = Math.abs(ux) < 1e-6
      if ((d.o === 'h' && !horiz) || (d.o === 'v' && !vert)) continue
      const along = (d.x - ax) * ux + (d.y - ay) * uy
      const off = Math.abs((d.x - ax) * uy - (d.y - ay) * ux)
      if (off > 1e-6 || along < 0.99 || along > len - 0.99) continue
      open.push([along - 1, along + 1, d.kind])
    }
    open.sort((a, b) => a[0] - b[0])
    const seg = (from: number, to: number, y0: number, y1: number, mat: THREE.Material, thick = WALL_T) => {
      if (to - from < 0.01) return
      const geo = new THREE.BoxGeometry(to - from, y1 - y0, thick)
      const m = new THREE.Mesh(geo, mat)
      const mid = (from + to) / 2
      m.position.set(ax + ux * mid, base + (y0 + y1) / 2, ay + uy * mid)
      m.rotation.y = -Math.atan2(uy, ux)
      m.userData.id = r.id
      group.add(m)
    }
    // A base board along each solid part of the wall, and a frame around each opening.
    const FRAME = WALL_T + 0.08
    const solid = (from: number, to: number) => {
      seg(from, to, 0, WALL_H, wallMat)
      seg(from, to, 0, 0.14, trimMat, WALL_T + 0.05)
    }
    let at = 0
    for (const [from, to, kind] of open) {
      solid(at, from)
      if (kind === 'window') {
        seg(from, to, 0, 0.9, wallMat)
        seg(from, to, 0, 0.14, trimMat, WALL_T + 0.05)
        seg(from + 0.08, to - 0.08, 0.92, 1.96, glassMat, WALL_T * 0.5)
        seg(from, to, 2.0, WALL_H, wallMat)
        seg(from - 0.06, to + 0.06, 0.84, 0.92, trimMat, WALL_T + 0.16)
        seg(from, to, 1.96, 2.06, trimMat, FRAME)
        seg(from, from + 0.08, 0.92, 1.96, trimMat, FRAME)
        seg(to - 0.08, to, 0.92, 1.96, trimMat, FRAME)
        seg((from + to) / 2 - 0.025, (from + to) / 2 + 0.025, 0.92, 1.96, trimMat, WALL_T + 0.02)
        seg(from + 0.08, to - 0.08, 1.42, 1.47, trimMat, WALL_T + 0.02)
      } else {
        seg(from, to, 2.1, WALL_H, wallMat)
        seg(from, from + 0.1, 0, 2.1, trimMat, FRAME)
        seg(to - 0.1, to, 0, 2.1, trimMat, FRAME)
        seg(from, to, 2.02, 2.14, trimMat, FRAME)
      }
      at = to
    }
    solid(at, len)
  }
}

export default function View3D({ theme, plan, floor, allFloors, sizeOf, selection, roofs, models, byCategory, placing, onSelect, onPlace, onDrop, onDragMove, onDragEnd }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const ctx = useRef<{
    renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    /** Rooms and furniture: built again when the plan changes. */
    house: THREE.Group
    /** Outlines of the selected items: built again when the selection changes (cheap). */
    marks: THREE.Group
    /** The preview of the item in the hand. */
    ghost: THREE.Group
    /** Draw one frame. The view draws only when something changed, not 60 times each second. */
    invalidate: () => void
    /** The plot position under the pointer, on the floor surface of a storey. */
    plotAt: (e: { clientX: number; clientY: number }, storey: number) => { x: number; y: number } | null
    /** Put the preview under the pointer again (after the plan, the floor or the item changed). */
    moveGhost: () => void
  } | null>(null)
  /** Counts the builds of the house, so the selection outlines are made again after each build. */
  const [built, setBuilt] = useState(0)
  /** Counts the loads of game models, so the house is built again when new models are ready. */
  const [modelsReady, setModelsReady] = useState(0)
  const [looks, setLooks] = useState<Record<string, MeasuredRow> | null>(null)
  useEffect(() => {
    let live = true
    void loadLooks().then((l) => live && setLooks(l))
    return () => {
      live = false
    }
  }, [])
  // The pointer handlers are made one time: they read the newest values from here.
  const live = useRef({ plan, floor, sizeOf, selection, placing, onSelect, onPlace, onDragMove, onDragEnd })
  useEffect(() => {
    live.current = { plan, floor, sizeOf, selection, placing, onSelect, onPlace, onDragMove, onDragEnd }
  })

  // Set up the renderer once.
  useEffect(() => {
    const el = wrap.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
    renderer.shadowMap.enabled = true
    // Shadows are computed after each build of the house, not on each frame.
    renderer.shadowMap.autoUpdate = false
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x1d2230)
    scene.fog = new THREE.Fog(0x1d2230, 90, 160)
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500)
    camera.position.set(PLOT_SIZE / 2 + 28, 42, PLOT_SIZE / 2 + 46)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(PLOT_SIZE / 2, 0, PLOT_SIZE / 2)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI / 2 - 0.05
    controls.minDistance = 4
    controls.maxDistance = 160
    controls.update()

    // Soft light from the sky, a warm sun with soft shadows, and a weak cool light from the other side.
    scene.add(new THREE.HemisphereLight(0xe6edff, 0x57452f, 1.35))
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.3)
    sun.position.set(PLOT_SIZE + 20, 60, -10)
    sun.target.position.set(PLOT_SIZE / 2, 0, PLOT_SIZE / 2)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 })
    // Soft shadow edges. (The PCFSoftShadowMap type is not used: with it the ground was not drawn in a software renderer.)
    sun.shadow.radius = 3
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.03
    scene.add(sun, sun.target)
    const fill = new THREE.DirectionalLight(0xbfd4ff, 0.55)
    fill.position.set(-20, 30, PLOT_SIZE + 30)
    scene.add(fill)

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(PLOT_SIZE, PLOT_SIZE), new THREE.MeshStandardMaterial({ color: 0x4f7a3a }))
    ground.name = 'ground'
    ground.rotation.x = -Math.PI / 2
    ground.position.set(PLOT_SIZE / 2, 0, PLOT_SIZE / 2)
    ground.receiveShadow = true
    scene.add(ground)
    // The border tiles where the game does not let you build are darker (the plot minus the working area).
    const edge = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(PLOT_SIZE, 0), new THREE.Vector2(PLOT_SIZE, PLOT_SIZE), new THREE.Vector2(0, PLOT_SIZE)])
    edge.holes.push(
      new THREE.Path([
        new THREE.Vector2(BUILD_AREA.x0, BUILD_AREA.y0),
        new THREE.Vector2(BUILD_AREA.x0, BUILD_AREA.y1),
        new THREE.Vector2(BUILD_AREA.x1, BUILD_AREA.y1),
        new THREE.Vector2(BUILD_AREA.x1, BUILD_AREA.y0),
      ]),
    )
    const border = new THREE.Mesh(new THREE.ShapeGeometry(edge), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }))
    // The shape is drawn in plan coordinates (x, y). Turned flat, plan y becomes the depth (z).
    // The turn makes the face point down, so the material shows both sides.
    border.rotation.x = Math.PI / 2
    border.position.y = 0.006
    scene.add(border)
    const grid = new THREE.GridHelper(PLOT_SIZE, PLOT_SIZE, 0x2f4a24, 0x45663a)
    grid.position.set(PLOT_SIZE / 2, 0.01, PLOT_SIZE / 2)
    scene.add(grid)

    const house = new THREE.Group()
    scene.add(house)
    const marks = new THREE.Group()
    scene.add(marks)
    const ghost = new THREE.Group()
    ghost.visible = false
    scene.add(ghost)
    let dirty = true
    const invalidate = () => {
      dirty = true
    }
    ctx.current = { renderer, scene, camera, controls, house, marks, ghost, invalidate, plotAt: () => null, moveGhost: () => {} }
    // The controls apply a wheel zoom inside their own event handler, so the frame loop does not
    // see that change: draw a frame on each change that the controls report.
    controls.addEventListener('change', invalidate)

    const resize = () => {
      const r = el.getBoundingClientRect()
      renderer.setSize(r.width, r.height)
      camera.aspect = r.width / Math.max(1, r.height)
      camera.updateProjectionMatrix()
      invalidate()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    let raf = 0
    const tick = () => {
      // update() is true while the camera moves (also while it slows down after a drag).
      if (controls.update() || dirty) {
        dirty = false
        renderer.render(scene, camera)
      }
      raf = requestAnimationFrame(tick)
    }
    tick()

    // ---- Pointer: select, place and move ----
    const raycaster = new THREE.Raycaster()
    type At = { clientX: number; clientY: number }
    const aim = (e: At) => {
      const r = renderer.domElement.getBoundingClientRect()
      raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
    }
    /** The plot position under the pointer, on the floor surface of a storey. */
    const plotAt = (e: At, storey: number): { x: number; y: number } | null => {
      aim(e)
      const hit = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(storey * STOREY + 0.2)), new THREE.Vector3())
      return hit ? { x: hit.x, y: hit.z } : null
    }
    const itemAt = (e: At): string | undefined => {
      aim(e)
      return raycaster.intersectObjects(house.children, true).find((h) => h.object.userData.id)?.object.userData.id as string | undefined
    }

    // The preview of the item in the hand: it follows the pointer, green where the game permits the item and red where it does not.
    let pointerAt: At | null = null
    let hover: { x: number; y: number } | null = null
    let checked: { plan: Plan; key: string; ok: boolean } | null = null
    const moveGhost = () => {
      const { placing, plan, floor, sizeOf } = live.current
      const spot = placing && pointerAt ? plotAt(pointerAt, floor) : null
      if (!placing || !spot) {
        hover = null
        if (ghost.visible) {
          ghost.visible = false
          invalidate()
        }
        return
      }
      const size = placing.kind === 'room' ? roomSize(ROOM_BY_ID[placing.type], placing.rot) : pieceSize(sizeOf(placing.name), placing.rot)
      const x = Math.round(spot.x - size.w / 2)
      const y = Math.round(spot.y - size.h / 2)
      hover = { x, y }
      // A little above the floor: at the same height, the floor hides the colour of the preview.
      const base = floor * STOREY + 0.26
      if (placing.kind === 'room') ghost.position.set(x, base, y)
      else {
        ghost.position.set(x + size.w / 2, base, y + size.h / 2)
        const shape = ghost.userData.shape as THREE.Object3D | undefined
        if (shape && ghost.userData.wall) {
          // A wall piece turns its back to the nearest wall of the room.
          const rect = { x, y, w: size.w, h: size.h }
          shape.rotation.y = wallSide(roomForRect(plan, floor, rect) ?? undefined, rect, placing.rot).angle
        }
      }
      const key = `${floor}|${x}|${y}|${placing.rot}|${placing.kind === 'room' ? placing.type : placing.name}`
      if (!checked || checked.plan !== plan || checked.key !== key) checked = { plan, key, ok: canPlace(plan, placing, floor, x, y, sizeOf) }
      for (const m of (ghost.userData.tint as THREE.MeshBasicMaterial[] | undefined) ?? []) m.color.setHex(checked.ok ? 0x5ad06a : 0xe05a4a)
      ghost.visible = true
      invalidate()
    }
    ctx.current.plotAt = plotAt
    ctx.current.moveGhost = moveGhost

    // A click (not a drag) selects an item, or puts down the item in the hand.
    // A drag that starts on a selected item moves the selection. Other drags turn the camera.
    let down: { x: number; y: number } | null = null
    let drag: { ids: string[]; storey: number; start: { x: number; y: number }; dx: number; dy: number; moved: boolean } | null = null
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.target !== renderer.domElement) return
      down = { x: e.clientX, y: e.clientY }
      const { placing, selection, plan } = live.current
      if (placing) return
      const id = itemAt(e)
      if (!id || !selection.has(id)) return
      const storey = plan.rooms.find((r) => r.id === id)?.floor ?? plan.pieces.find((q) => q.id === id)?.floor ?? 0
      const start = plotAt(e, storey)
      if (!start) return
      drag = { ids: [...selection], storey, start, dx: 0, dy: 0, moved: false }
      // This listener runs before the listener of the camera controls: the camera stays still during the move.
      controls.enabled = false
      el.style.cursor = 'grabbing'
    }
    const onMove = (e: PointerEvent) => {
      if (drag) {
        const at = plotAt(e, drag.storey)
        if (!at) return
        const dx = Math.round(at.x - drag.start.x)
        const dy = Math.round(at.y - drag.start.y)
        if (dx === drag.dx && dy === drag.dy) return
        drag.dx = dx
        drag.dy = dy
        drag.moved = true
        live.current.onDragMove(drag.ids, dx, dy)
        return
      }
      if (!live.current.placing) return
      pointerAt = e.target === renderer.domElement ? { clientX: e.clientX, clientY: e.clientY } : null
      moveGhost()
    }
    const onUp = (e: PointerEvent) => {
      const was = down
      down = null
      if (drag) {
        const d = drag
        drag = null
        controls.enabled = true
        el.style.cursor = ''
        live.current.onDragEnd(d.moved)
        if (d.moved) return
      }
      if (e.button !== 0 || !was || e.target !== renderer.domElement || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 4) return
      if (live.current.placing) {
        pointerAt = { clientX: e.clientX, clientY: e.clientY }
        moveGhost()
        if (hover) live.current.onPlace(hover.x, hover.y)
        return
      }
      live.current.onSelect(itemAt(e) ?? null)
    }
    const onLeave = () => {
      pointerAt = null
      moveGhost()
    }
    el.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    renderer.domElement.addEventListener('pointerleave', onLeave)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.removeEventListener('change', invalidate)
      controls.dispose()
      el.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      renderer.domElement.removeEventListener('pointerleave', onLeave)
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          ;(Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose())
        }
      })
      renderer.dispose()
      el.removeChild(renderer.domElement)
      ctx.current = null
    }
  }, [])

  // Sky and ground follow the theme colours (CSS variables --sky and --ground-3d).
  useEffect(() => {
    const c = ctx.current
    if (!c) return
    const css = getComputedStyle(document.documentElement)
    const sky = new THREE.Color(css.getPropertyValue('--sky').trim() || '#1d2230')
    c.scene.background = sky
    if (c.scene.fog) (c.scene.fog as THREE.Fog).color = sky
    const ground = c.scene.getObjectByName('ground') as THREE.Mesh | undefined
    if (ground) (ground.material as THREE.MeshStandardMaterial).color = new THREE.Color(css.getPropertyValue('--ground-3d').trim() || '#4f7a3a')
    c.invalidate()
  }, [theme])

  const isPlacing = placing !== null

  // Rebuild the house when the plan changes.
  useEffect(() => {
    const c = ctx.current
    if (!c) return
    const { house } = c
    house.traverse((o) => {
      if ((o instanceof THREE.Mesh || o instanceof THREE.LineSegments) && !SHARED_GEOMETRY.has(o.geometry)) o.geometry.dispose()
    })
    house.clear()
    const mats: THREE.Material[] = []
    const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra })
      mats.push(m)
      return m
    }
    // Furniture has many small parts: parts with the same colour share one material.
    const shared = new Map<string, THREE.Material>()
    const pieceMat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      const key = `${color}|${JSON.stringify(extra)}`
      let m = shared.get(key)
      if (!m) shared.set(key, (m = mat(color, extra)))
      return m
    }
    const wallMat = mat(0xd8cdb8)
    const trimMat = mat(0x6e5a44)
    const roofMat = mat(0x8a4b3a, { side: THREE.DoubleSide, flatShading: true })
    const glass = mat(0x9fd0ff, { transparent: true, opacity: 0.35 })
    // Game models have their colours in the vertices.
    const modelMat = mat(0xffffff, { vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 })
    const modelClearMat = mat(0xffffff, { vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, transparent: true, depthWrite: false })
    const wanted = new Set<number>()
    // With an item in the hand, the floors above and the roofs are hidden: you must see into the rooms.
    const maxFloor = allFloors && !isPlacing ? 2 : floor

    for (const r of plan.rooms) {
      if (r.floor > maxFloor) continue
      const base = r.floor * STOREY
      const shape = new THREE.Shape(roomOutline(r).map(([x, y]) => new THREE.Vector2(x, y)))
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false })
      geo.rotateX(Math.PI / 2)
      const slab = new THREE.Mesh(geo, mat(0xffffff, { map: floorTexture(r.floorStyle, FLOOR_COLOURS[r.floorStyle] ?? 0x8a6440) }))
      slab.position.y = base + 0.2
      slab.receiveShadow = true
      slab.castShadow = true
      slab.userData.id = r.id
      house.add(slab)
      const walls = new THREE.Group()
      addWalls(walls, r, base + 0.2, wallMat, glass, trimMat)
      walls.children.forEach((w) => {
        w.castShadow = true
        w.receiveShadow = true
      })
      house.add(walls)
      if (r.stairs) {
        const t = ROOM_BY_ID[r.type]
        const W = r.rot % 180 ? t.h : t.w
        const H = r.rot % 180 ? t.w : t.h
        const sm = mat(0x7a6a58)
        for (let s = 0; s < 6; s++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(2, (STOREY / 6) * (s + 1), 0.5), sm)
          step.position.set(r.x + W / 2, base + 0.2 + ((STOREY / 6) * (s + 1)) / 2, r.y + H / 2 - 1.5 + s * 0.5)
          step.castShadow = true
          step.userData.id = r.id
          house.add(step)
        }
      }
    }

    for (const p of plan.pieces) {
      if (p.floor > maxFloor) continue
      const fp = sizeOf(p.name)
      const rect = pieceRect(p, sizeOf)
      const info = byCategory(p.name)
      const look = applyMeasured(furnitureLook(p.name, info.category, info.subcategory, fp.overlay, fp.wall), looks?.[p.name])
      const modelId = models?.[p.name]
      const model = modelId === undefined ? undefined : modelGeometry(modelId)
      // Not loaded yet: the drawn shape shows until the model is ready.
      if (modelId !== undefined && model === undefined) wanted.add(modelId)
      const wallPiece = fp.wall && !fp.overlay
      const side = wallPiece ? wallSide(plan.rooms.find((r) => r.id === p.roomId), rect, p.rot) : null
      let g: THREE.Group
      if (model) {
        g = new THREE.Group()
        const mesh = new THREE.Mesh(model.geometry, model.alpha ? modelClearMat : modelMat)
        if (side) {
          // A game wall piece hangs on the west side of its tile. Turn that side to the back of
          // the group (the wall), and move the piece out of the wall, which is thick here.
          mesh.rotation.y = -Math.PI / 2
          mesh.position.z = WALL_T / 2 + 0.01
        }
        g.add(mesh)
      } else {
        const drawn = side ? buildFurniture(look, side.along, side.across, pieceMat) : buildFurniture(look, fp.w, fp.h, pieceMat)
        if (look.box) fitToBox(drawn, look.box, !side)
        g = new THREE.Group()
        g.add(drawn)
      }
      g.rotation.y = side ? side.angle : (-p.rot * Math.PI) / 180
      // Indoor pieces stand on the floor slab of their room. Garden pieces stand on the ground.
      const outdoors = !p.roomId && p.floor === 0
      // A flat game model (a rug) is a little above the floor, so the two do not flicker.
      g.position.set(rect.x + rect.w / 2, (outdoors ? 0.012 : p.floor * STOREY + 0.2) + (model && fp.overlay ? 0.01 : 0), rect.y + rect.h / 2)
      g.traverse((o) => {
        o.userData.id = p.id
        if (!(o instanceof THREE.Mesh)) return
        o.castShadow = !fp.overlay || look.kind === 'cobble'
        o.receiveShadow = true
      })
      house.add(g)
    }
    // Roofs: on each room that has no room on the floor above it.
    if (roofs && !isPlacing) {
      for (const r of plan.rooms) {
        if (r.floor > maxFloor) continue
        const rect = roomRect(r)
        if (plan.rooms.some((o) => o.floor === r.floor + 1 && o.floor <= maxFloor && overlaps(roomRect(o), rect))) continue
        const top = r.floor * STOREY + 0.2 + WALL_H
        let roof: THREE.Mesh
        if (ROOM_BY_ID[r.type].shape === 'rect') {
          roof = new THREE.Mesh(hipRoof(rect.w + 0.7, rect.h + 0.7, Math.min(rect.w, rect.h) * 0.32), roofMat)
          roof.position.set(rect.x + rect.w / 2, top, rect.y + rect.h / 2)
        } else {
          const flat = new THREE.ExtrudeGeometry(new THREE.Shape(roomOutline(r).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.25, bevelEnabled: false })
          flat.rotateX(Math.PI / 2)
          roof = new THREE.Mesh(flat, roofMat)
          roof.position.y = top + 0.25
        }
        roof.castShadow = true
        roof.receiveShadow = true
        roof.userData.id = r.id
        house.add(roof)
      }
    }
    c.renderer.shadowMap.needsUpdate = true
    c.invalidate()
    setBuilt((n) => n + 1)
    let live = true
    if (wanted.size) void loadModels([...wanted]).then(() => live && setModelsReady((n) => n + 1))
    return () => {
      live = false
      mats.forEach((m) => m.dispose())
    }
  }, [plan, floor, allFloors, sizeOf, byCategory, roofs, models, modelsReady, looks, isPlacing])

  // The preview of the item in the hand (a room or a piece from the catalog).
  useEffect(() => {
    const c = ctx.current
    if (!c) return
    const { ghost } = c
    const mats: THREE.Material[] = []
    const own: THREE.BufferGeometry[] = []
    ghost.clear()
    ghost.userData = {}
    if (placing) {
      const tint = [0.45, 0.16].map((opacity) => new THREE.MeshBasicMaterial({ color: 0x5ad06a, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }))
      mats.push(...tint)
      ghost.userData.tint = tint
      if (placing.kind === 'room') {
        // The floor of the room and a faint block as high as its walls.
        const outline = new THREE.Shape(roomOutline({ type: placing.type, rot: placing.rot, x: 0, y: 0 }).map(([x, y]) => new THREE.Vector2(x, y)))
        const flat = new THREE.ShapeGeometry(outline).rotateX(Math.PI / 2)
        const block = new THREE.ExtrudeGeometry(outline, { depth: WALL_H, bevelEnabled: false }).rotateX(Math.PI / 2)
        own.push(flat, block)
        const walls = new THREE.Mesh(block, tint[1])
        walls.position.y = WALL_H
        ghost.add(new THREE.Mesh(flat, tint[0]), walls)
      } else {
        const fp = sizeOf(placing.name)
        const info = byCategory(placing.name)
        const look = applyMeasured(furnitureLook(placing.name, info.category, info.subcategory, fp.overlay, fp.wall), looks?.[placing.name])
        const wallPiece = fp.wall && !fp.overlay
        const clear: MatFn = (color, extra) => {
          const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra, transparent: true, opacity: 0.6 })
          mats.push(m)
          return m
        }
        const drawn = wallPiece ? buildFurniture(look, Math.max(fp.w, fp.h), 1, clear) : buildFurniture(look, fp.w, fp.h, clear)
        if (look.box) fitToBox(drawn, look.box, !wallPiece)
        const shape = new THREE.Group()
        shape.add(drawn)
        shape.rotation.y = (-placing.rot * Math.PI) / 180
        const size = pieceSize(fp, placing.rot)
        const tile = new THREE.Mesh(new THREE.PlaneGeometry(size.w, size.h), tint[0])
        own.push(tile.geometry)
        tile.rotation.x = -Math.PI / 2
        tile.position.y = 0.02
        ghost.add(shape, tile)
        ghost.userData.shape = shape
        ghost.userData.wall = wallPiece
      }
    }
    wrap.current!.style.cursor = placing ? 'crosshair' : ''
    c.moveGhost()
    return () => {
      mats.forEach((m) => m.dispose())
      own.forEach((g) => g.dispose())
    }
  }, [placing, sizeOf, byCategory, looks])

  // The plan or the floor changed: check the preview position again.
  useEffect(() => {
    ctx.current?.moveGhost()
  }, [plan, floor])

  // Outline the selected rooms and pieces. This does not build the house again.
  useEffect(() => {
    const c = ctx.current
    if (!c) return
    const { house, marks } = c
    for (const o of marks.children) {
      const h = o as THREE.Box3Helper
      h.geometry.dispose()
      ;(h.material as THREE.Material).dispose()
    }
    marks.clear()
    if (selection.size) {
      const boxes = new Map<string, THREE.Box3>()
      house.traverse((o) => {
        const id = o.userData.id as string | undefined
        if (!id || !selection.has(id) || !(o instanceof THREE.Mesh)) return
        let box = boxes.get(id)
        if (!box) boxes.set(id, (box = new THREE.Box3()))
        box.expandByObject(o)
      })
      for (const box of boxes.values()) marks.add(new THREE.Box3Helper(box.expandByScalar(0.05), 0xffd24a))
    }
    c.invalidate()
  }, [selection, built])

  return (
    <div
      ref={wrap}
      className="view3d"
      aria-label="3D view of the house"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(DRAG_TYPE)) {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }
      }}
      onDrop={(e) => {
        const data = e.dataTransfer.getData(DRAG_TYPE)
        const at = data ? ctx.current?.plotAt(e, floor) : null
        if (!at) return
        e.preventDefault()
        onDrop(data, at.x, at.y)
      }}
    />
  )
}
