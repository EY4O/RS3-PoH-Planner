import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { BUILD_AREA, PLOT_SIZE, ROOM_BY_ID } from '../data/rooms'
import { furnitureLook } from '../lib/furnitureLook'
import { pieceRect, roomHasTile, type SizeOf } from '../lib/pieces'
import type { Plan, PlacedRoom } from '../lib/plan'
import { shapePoints } from '../lib/shapes'
import { roomDoors, rotatePoint } from '../lib/walls'
import { buildFurniture, SHARED_GEOMETRY } from './furniture3d'

interface Props {
  /** Theme id: the sky and ground colours follow it. */
  theme: string
  plan: Plan
  floor: number
  allFloors: boolean
  sizeOf: SizeOf
  selection: Set<string>
  byCategory: (name: string) => { category: string; subcategory: string }
  onSelect: (id: string | null) => void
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

/** Plot-space outline of a room. */
function roomOutline(r: PlacedRoom): [number, number][] {
  const t = ROOM_BY_ID[r.type]
  return shapePoints(t.shape, t.w, t.h).map(([u, v]) => {
    const [x, y] = rotatePoint(u, v, t.w, t.h, r.rot)
    return [r.x + x, r.y + y]
  })
}

/** Build the wall segments of a room edge, leaving gaps for doorways and windows. */
function addWalls(group: THREE.Group, r: PlacedRoom, base: number, wallMat: THREE.Material, glassMat: THREE.Material) {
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
    const seg = (from: number, to: number, y0: number, y1: number, mat: THREE.Material) => {
      if (to - from < 0.01) return
      const geo = new THREE.BoxGeometry(to - from, y1 - y0, WALL_T)
      const m = new THREE.Mesh(geo, mat)
      const mid = (from + to) / 2
      m.position.set(ax + ux * mid, base + (y0 + y1) / 2, ay + uy * mid)
      m.rotation.y = -Math.atan2(uy, ux)
      m.userData.id = r.id
      group.add(m)
    }
    let at = 0
    for (const [from, to, kind] of open) {
      seg(at, from, 0, WALL_H, wallMat)
      if (kind === 'window') {
        seg(from, to, 0, 0.9, wallMat)
        seg(from, to, 0.9, 2.0, glassMat)
        seg(from, to, 2.0, WALL_H, wallMat)
      } else {
        seg(from, to, 2.1, WALL_H, wallMat)
      }
      at = to
    }
    seg(at, len, 0, WALL_H, wallMat)
  }
}

export default function View3D({ theme, plan, floor, allFloors, sizeOf, selection, byCategory, onSelect }: Props) {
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
    /** Draw one frame. The view draws only when something changed, not 60 times each second. */
    invalidate: () => void
  } | null>(null)
  /** Counts the builds of the house, so the selection outlines are made again after each build. */
  const [built, setBuilt] = useState(0)
  const onSelectRef = useRef(onSelect)
  useEffect(() => {
    onSelectRef.current = onSelect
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

    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2e20, 1.6))
    const sun = new THREE.DirectionalLight(0xffffff, 2.2)
    sun.position.set(PLOT_SIZE + 20, 60, -10)
    sun.target.position.set(PLOT_SIZE / 2, 0, PLOT_SIZE / 2)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 })
    scene.add(sun, sun.target)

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
    let dirty = true
    const invalidate = () => {
      dirty = true
    }
    ctx.current = { renderer, scene, camera, controls, house, marks, invalidate }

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

    // Click (not drag) selects a room or a piece.
    let down: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY })
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return
      const r = renderer.domElement.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
      const hit = ray.intersectObjects(house.children, true).find((h) => h.object.userData.id)
      onSelectRef.current(hit ? (hit.object.userData.id as string) : null)
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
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
    const glass = mat(0x9fd0ff, { transparent: true, opacity: 0.35 })
    const maxFloor = allFloors ? 2 : floor

    for (const r of plan.rooms) {
      if (r.floor > maxFloor) continue
      const base = r.floor * STOREY
      const shape = new THREE.Shape(roomOutline(r).map(([x, y]) => new THREE.Vector2(x, y)))
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false })
      geo.rotateX(Math.PI / 2)
      const slab = new THREE.Mesh(geo, mat(FLOOR_COLOURS[r.floorStyle] ?? 0x8a6440))
      slab.position.y = base + 0.2
      slab.receiveShadow = true
      slab.castShadow = true
      slab.userData.id = r.id
      house.add(slab)
      const walls = new THREE.Group()
      addWalls(walls, r, base + 0.2, wallMat, glass)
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
      const look = furnitureLook(p.name, info.category, info.subcategory, fp.overlay, fp.wall)
      let g: THREE.Group
      if (fp.wall && !fp.overlay) {
        const side = wallSide(plan.rooms.find((r) => r.id === p.roomId), rect, p.rot)
        g = buildFurniture(look, side.along, side.across, pieceMat)
        g.rotation.y = side.angle
      } else {
        g = buildFurniture(look, fp.w, fp.h, pieceMat)
        g.rotation.y = (-p.rot * Math.PI) / 180
      }
      // Indoor pieces stand on the floor slab of their room. Garden pieces stand on the ground.
      const outdoors = !p.roomId && p.floor === 0
      g.position.set(rect.x + rect.w / 2, outdoors ? 0.012 : p.floor * STOREY + 0.2, rect.y + rect.h / 2)
      g.traverse((o) => {
        o.userData.id = p.id
        o.castShadow = !fp.overlay || look.kind === 'cobble'
        o.receiveShadow = true
      })
      house.add(g)
    }
    c.renderer.shadowMap.needsUpdate = true
    c.invalidate()
    setBuilt((n) => n + 1)
    return () => mats.forEach((m) => m.dispose())
  }, [plan, floor, allFloors, sizeOf, byCategory])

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

  return <div ref={wrap} className="view3d" aria-label="3D view of the house" />
}
