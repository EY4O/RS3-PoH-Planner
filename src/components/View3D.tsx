import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { PLOT_SIZE, ROOM_BY_ID } from '../data/rooms'
import { pieceRect, type SizeOf } from '../lib/pieces'
import type { Plan, PlacedRoom } from '../lib/plan'
import { shapePoints } from '../lib/shapes'
import { roomDoors, rotatePoint } from '../lib/walls'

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

const CAT_COLOURS: Record<string, number> = {
  Furnishings: 0xc9a46a,
  Functional: 0x6aa6e0,
  Teleports: 0xa77fe0,
  Decor: 0xe07f9a,
  Garden: 0x6ac080,
  Lighting: 0xf3d27e,
}

function heightOf(sub: string, name: string, overlay: boolean, wall: boolean): number {
  if (overlay) return 0.04
  if (wall) return 0.6
  if (/\btree\b|sapling/i.test(name)) return 3
  const bySub: Record<string, number> = { Chairs: 0.9, Tables: 0.8, Beds: 0.6, Bookcases: 1.9, Shelves: 0.5, Storage: 1.4, Fireplaces: 1.4, 'Teleport Portals': 2.4, 'Altars & Burners': 1.1 }
  return bySub[sub] ?? 1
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
  const ctx = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; house: THREE.Group } | null>(null)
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
    const grid = new THREE.GridHelper(PLOT_SIZE, PLOT_SIZE, 0x2f4a24, 0x45663a)
    grid.position.set(PLOT_SIZE / 2, 0.01, PLOT_SIZE / 2)
    scene.add(grid)

    const house = new THREE.Group()
    scene.add(house)
    ctx.current = { renderer, scene, camera, controls, house }

    const resize = () => {
      const r = el.getBoundingClientRect()
      renderer.setSize(r.width, r.height)
      camera.aspect = r.width / Math.max(1, r.height)
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    let raf = 0
    const tick = () => {
      controls.update()
      renderer.render(scene, camera)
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
  }, [theme])

  // Rebuild the house when the plan changes.
  useEffect(() => {
    const c = ctx.current
    if (!c) return
    const { house } = c
    house.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    })
    house.clear()
    const mats: THREE.Material[] = []
    const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra })
      mats.push(m)
      return m
    }
    const wallMat = mat(0xd8cdb8)
    const wallSel = mat(0xf3d27e, { emissive: 0x4a3a10 })
    const glass = mat(0x9fd0ff, { transparent: true, opacity: 0.35 })
    const maxFloor = allFloors ? 2 : floor

    for (const r of plan.rooms) {
      if (r.floor > maxFloor) continue
      const base = r.floor * STOREY
      const shape = new THREE.Shape(roomOutline(r).map(([x, y]) => new THREE.Vector2(x, y)))
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false })
      geo.rotateX(Math.PI / 2)
      const slab = new THREE.Mesh(geo, mat(FLOOR_COLOURS[r.floorStyle] ?? 0x8a6440, selection.has(r.id) ? { emissive: 0x3a2a08 } : {}))
      slab.position.y = base + 0.2
      slab.receiveShadow = true
      slab.castShadow = true
      slab.userData.id = r.id
      house.add(slab)
      const walls = new THREE.Group()
      addWalls(walls, r, base + 0.2, selection.has(r.id) ? wallSel : wallMat, glass)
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
      const h = heightOf(info.subcategory, p.name, fp.overlay, fp.wall)
      const sel = selection.has(p.id)
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(rect.w - 0.12, h, rect.h - 0.12),
        mat(CAT_COLOURS[info.category] ?? 0xb0a080, sel ? { emissive: 0x6a5010 } : fp.overlay ? { transparent: true, opacity: 0.8 } : {}),
      )
      const y0 = p.floor * STOREY + 0.2 + (fp.wall ? 1.3 : 0)
      m.position.set(rect.x + rect.w / 2, y0 + h / 2, rect.y + rect.h / 2)
      m.castShadow = !fp.overlay
      m.receiveShadow = true
      m.userData.id = p.id
      house.add(m)
      if (sel) {
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0xffffff }))
        edges.position.copy(m.position)
        house.add(edges)
      }
    }
    return () => mats.forEach((m) => m.dispose())
  }, [plan, floor, allFloors, sizeOf, selection, byCategory])

  return <div ref={wrap} className="view3d" aria-label="3D view of the house" />
}
