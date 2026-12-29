import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { houseStyle } from '../data/houseStyles'
import { PLOT_SIZE, ROOM_BY_ID } from '../data/rooms'
import { DRAG_TYPE, type Placing } from '../lib/camera'
import type { ModelIndex } from '../lib/gameModels'
import { canPlace } from '../lib/issues'
import { pieceRect, pieceSize, roomForRect, roomHasTile, type SizeOf } from '../lib/pieces'
import { roomRect, roomSize, type Plan, type PlacedRoom } from '../lib/plan'
import { roomOutline } from '../lib/walls'
import { canWalk, stairsAt, walkStart } from '../lib/walk'
import { SHARED_GEOMETRY, type MatFn } from './furniture3d'
import { buildBeams, buildRoof, buildSlab, buildStairs, buildWalls, floorTexture, houseMaterials, roomCentre, SLAB, STOREY, WALL_H, type HouseMaterials, type WallMode, type WallSide } from './houseMesh'
import { loadModels } from './modelGeometry'
import { drawnMaterial, modelMaterial } from './surfaceMaterial'
import { buildPiece, loadLooks, type Looks } from './pieceMesh'
import { makeScenery, type Daylight, type Scenery } from './scenery'

export interface View3DHandle {
  /** The view as a PNG picture, with no grid and no marks. */
  photo: () => Promise<Blob | null>
}

interface Props {
  ref?: Ref<View3DHandle>
  plan: Plan
  floor: number
  allFloors: boolean
  sizeOf: SizeOf
  selection: Set<string>
  /** Show roofs on the rooms that have no room above them. */
  roofs: boolean
  /** Whole walls, whole walls with the near ones cut away, or low walls. */
  walls: WallMode
  daylight: Daylight
  /** Walk through the house at eye height. */
  walk: boolean
  onWalkEnd: () => void
  /** The floor that the player walks on changed (stairs). */
  onWalkFloor: (floor: number) => void
  /** Game models from this PC, by furniture name. Null: use the drawn shapes. */
  models: ModelIndex | null
  byCategory: (name: string) => { category: string; subcategory: string }
  /** The room or piece in the hand (selected in the catalog), or null. */
  placing: Placing
  /** The wheel turns the item in the hand (Alt + wheel zooms), as in the game. */
  wheelTurns: boolean
  onTurnPlacing: (steps: number) => void
  onSelect: (id: string | null) => void
  /** A free doorway was clicked. */
  onDoor: (roomId: string, index: number, clientX: number, clientY: number) => void
  /** Put the item in the hand at this tile (its top-left tile) on the current floor. */
  onPlace: (x: number, y: number, more: boolean) => void
  /** An item was dragged from the catalog and dropped at this plot position. */
  onDrop: (data: string, x: number, y: number) => void
  /** The selected items are dragged by this number of tiles from where the drag started. */
  onDragMove: (ids: string[], dx: number, dy: number) => void
  onDragEnd: (moved: boolean) => void
}

const EYE = 1.55
const WALK_SPEED = 4.2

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

/** Is the object and everything above it in the scene visible? */
function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false
  return true
}

export default function View3D(props: Props) {
  const { ref, plan, floor, allFloors, sizeOf, selection, roofs, walls, daylight, walk, models, byCategory, placing, onDrop } = props
  const wrap = useRef<HTMLDivElement>(null)
  const ctx = useRef<{
    renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    scenery: Scenery
    /** Rooms and furniture: built again when the plan changes. */
    house: THREE.Group
    /** Outlines of the selected items: built again when the selection changes (cheap). */
    marks: THREE.Group
    /** The preview of the item in the hand. */
    ghost: THREE.Group
    /** Walls and wall pieces that hide when the camera looks at their outside. */
    sides: WallSide[]
    wallPieces: { g: THREE.Object3D; id: string; nx: number; nz: number }[]
    cutaway: boolean
    /** Draw one frame. The view draws only when something changed, not 60 times each second. */
    invalidate: () => void
    /** Hide the walls between the camera and the rooms. */
    cut: () => void
    /** The plot position under the pointer, on the floor surface of a storey. */
    plotAt: (e: { clientX: number; clientY: number }, storey: number) => { x: number; y: number } | null
    /** Put the preview under the pointer again (after the plan, the floor or the item changed). */
    moveGhost: () => void
    /** Start or stop the walk. */
    setWalk: (on: boolean) => void
  } | null>(null)
  /** Counts the builds of the house, so the selection outlines are made again after each build. */
  const [built, setBuilt] = useState(0)
  /** Counts the loads of game models, so the house is built again when new models are ready. */
  const [modelsReady, setModelsReady] = useState(0)
  const [looks, setLooks] = useState<Looks | null>(null)
  const [nearStairs, setNearStairs] = useState('')
  useEffect(() => {
    let live = true
    void loadLooks().then((l) => live && setLooks(l))
    return () => {
      live = false
    }
  }, [])
  // The pointer handlers are made one time: they read the newest values from here.
  const live = useRef(props)
  useEffect(() => {
    live.current = props
  })

  useImperativeHandle(ref, () => ({
    photo: () =>
      new Promise((done) => {
        const c = ctx.current
        if (!c) return done(null)
        const hidden = [c.marks, c.ghost, c.scenery.build].map((o) => [o, o.visible] as const)
        hidden.forEach(([o]) => (o.visible = false))
        c.renderer.render(c.scene, c.camera)
        c.renderer.domElement.toBlob((b) => done(b), 'image/png')
        hidden.forEach(([o, v]) => (o.visible = v))
        c.invalidate()
      }),
  }))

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
    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 900)
    const controls = new OrbitControls(camera, renderer.domElement)
    // Start with the house in the middle of the view.
    const rects = live.current.plan.rooms.map(roomRect)
    const x0 = Math.min(PLOT_SIZE / 2 - 6, ...rects.map((r) => r.x))
    const x1 = Math.max(PLOT_SIZE / 2 + 6, ...rects.map((r) => r.x + r.w))
    const y0 = Math.min(PLOT_SIZE / 2 - 6, ...rects.map((r) => r.y))
    const y1 = Math.max(PLOT_SIZE / 2 + 6, ...rects.map((r) => r.y + r.h))
    const far = Math.max(x1 - x0, y1 - y0) * 0.92 + 9
    controls.target.set((x0 + x1) / 2, 0.5, (y0 + y1) / 2)
    camera.position.set(controls.target.x + far * 0.52, far * 0.86, controls.target.z + far * 0.86)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI / 2 - 0.04
    controls.minDistance = 4
    controls.maxDistance = 120
    controls.update()

    const scenery = makeScenery(scene, renderer)
    const house = new THREE.Group()
    const marks = new THREE.Group()
    const ghost = new THREE.Group()
    ghost.visible = false
    scene.add(house, marks, ghost)
    let dirty = true
    const invalidate = () => {
      dirty = true
    }
    /** The walls whose outside looks at the camera are low, so you see into the rooms. */
    const cut = () => {
      const c = ctx.current
      if (!c) return
      const d = camera.position.clone().sub(controls.target).normalize()
      let changed = false
      const hides = (nx: number, nz: number) => c.cutaway && nx * d.x + nz * d.z > 0.14
      for (const s of c.sides) {
        const hide = hides(s.nx, s.nz)
        if (s.full.visible === hide) {
          s.full.visible = !hide
          s.stub.visible = hide
          changed = true
        }
      }
      for (const p of c.wallPieces) {
        const hide = hides(p.nx, p.nz) && !live.current.selection.has(p.id)
        if (p.g.visible === hide) {
          p.g.visible = !hide
          changed = true
        }
      }
      if (changed) renderer.shadowMap.needsUpdate = true
    }
    // ---- Walk ----
    let steps: { x: number; y: number; floor: number; yaw: number; pitch: number; keys: Set<string>; last: number; back: THREE.Vector3 } | null = null
    const stairsHint = () => {
      if (!steps) return setNearStairs('')
      const s = stairsAt(live.current.plan, steps.floor, steps.x, steps.y)
      setNearStairs(s.up && s.down ? 'E goes up, Q goes down' : s.up ? 'E goes up the stairs' : s.down ? 'Q goes down the stairs' : '')
    }
    const lookAhead = () => {
      if (!steps) return
      camera.position.set(steps.x, steps.floor * STOREY + SLAB + EYE, steps.y)
      camera.rotation.set(steps.pitch, steps.yaw, 0, 'YXZ')
      dirty = true
    }
    const setWalk = (on: boolean) => {
      if (on === !!steps) return
      if (on) {
        const { plan, selection, floor } = live.current
        const at = walkStart(plan, selection, floor)
        steps = { ...at, pitch: -0.04, keys: new Set(), last: performance.now(), back: camera.position.clone() }
        controls.enabled = false
        camera.fov = 68
        live.current.onWalkFloor(at.floor)
      } else {
        camera.position.copy(steps!.back)
        steps = null
        controls.enabled = true
        camera.fov = 42
        controls.update()
      }
      camera.updateProjectionMatrix()
      scenery.build.visible = !on
      marks.visible = !on
      stairsHint()
      lookAhead()
      invalidate()
    }
    const walkFrame = () => {
      if (!steps) return
      const now = performance.now()
      const dt = Math.min(0.1, (now - steps.last) / 1000)
      steps.last = now
      const k = (...n: string[]) => (n.some((x) => steps!.keys.has(x)) ? 1 : 0)
      const ahead = k('w', 'arrowup') - k('s', 'arrowdown')
      const side = k('d') - k('a')
      const turn = k('arrowleft') - k('arrowright')
      if (!ahead && !side && !turn) return
      steps.yaw += turn * 2.1 * dt
      const v = WALK_SPEED * (k('shift') ? 1.9 : 1) * dt * (ahead && side ? 0.71 : 1)
      const [sin, cos] = [Math.sin(steps.yaw), Math.cos(steps.yaw)]
      const dx = (-sin * ahead + cos * side) * v
      const dy = (-cos * ahead - sin * side) * v
      // One axis at a time, so you slide along a wall.
      const p = live.current.plan
      if (dx && canWalk(p, steps.floor, steps.x, steps.y, steps.x + dx, steps.y)) steps.x += dx
      if (dy && canWalk(p, steps.floor, steps.x, steps.y, steps.x, steps.y + dy)) steps.y += dy
      stairsHint()
      lookAhead()
    }
    const onKey = (e: KeyboardEvent) => {
      if (!steps) return
      const key = e.key.toLowerCase()
      if (e.type === 'keyup') return void steps.keys.delete(key)
      if (key === 'escape') return live.current.onWalkEnd()
      if (e.ctrlKey || e.metaKey) return
      if (key === 'e' || key === 'q') {
        const s = stairsAt(live.current.plan, steps.floor, steps.x, steps.y)
        const to = key === 'e' ? (s.up ? 1 : 0) : s.down ? -1 : 0
        if (to) {
          steps.floor += to
          live.current.onWalkFloor(steps.floor)
          stairsHint()
          lookAhead()
        }
      } else if (/^(w|a|s|d|shift|arrow.*)$/.test(key)) {
        e.preventDefault()
        steps.last = steps.keys.size ? steps.last : performance.now()
        steps.keys.add(key)
      }
    }
    const onBlur = () => steps?.keys.clear()

    ctx.current = { renderer, scene, camera, controls, scenery, house, marks, ghost, sides: [], wallPieces: [], cutaway: false, invalidate, cut, plotAt: () => null, moveGhost: () => {}, setWalk }
    // The controls apply a wheel zoom inside their own event handler, so the frame loop does not
    // see that change: draw a frame on each change that the controls report.
    const onCamera = () => {
      cut()
      invalidate()
    }
    controls.addEventListener('change', onCamera)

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
      walkFrame()
      // update() is true while the camera moves (also while it slows down after a drag).
      if ((!steps && controls.update()) || dirty) {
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
      const hit = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(storey * STOREY + SLAB)), new THREE.Vector3())
      return hit ? { x: hit.x, y: hit.z } : null
    }
    /** What is under the pointer. Walls that are cut away do not count. */
    const itemAt = (e: At): { id: string; door?: { roomId: string; index: number } } | null => {
      aim(e)
      const hit = raycaster.intersectObjects(house.children, true).find((h) => h.object.userData.id && shown(h.object))
      return hit ? { id: hit.object.userData.id as string, door: hit.object.userData.door as { roomId: string; index: number } | undefined } : null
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
      if (placing.kind === 'room') ghost.position.set(x, floor * STOREY + 0.02, y)
      else {
        ghost.position.set(x + size.w / 2, floor * STOREY + SLAB + 0.03, y + size.h / 2)
        const shape = ghost.userData.shape as THREE.Object3D | undefined
        if (shape && ghost.userData.wall) {
          // A wall piece turns its back to the nearest wall of the room.
          const rect = { x, y, w: size.w, h: size.h }
          shape.rotation.y = wallSide(roomForRect(plan, floor, rect) ?? undefined, rect, placing.rot).angle
        }
      }
      const key = `${floor}|${x}|${y}|${placing.rot}|${placing.kind === 'room' ? placing.type : placing.name}`
      if (!checked || checked.plan !== plan || checked.key !== key) checked = { plan, key, ok: canPlace(plan, placing, floor, x, y, sizeOf) }
      for (const m of (ghost.userData.tint as THREE.MeshBasicMaterial[] | undefined) ?? []) m.color.setHex(checked.ok ? 0xb9ef9a : 0xf0604c)
      ghost.visible = true
      invalidate()
    }
    ctx.current.plotAt = plotAt
    ctx.current.moveGhost = moveGhost

    // A click (not a drag) selects an item, or puts down the item in the hand.
    // A drag that starts on a selected item moves the selection. Other drags turn the camera.
    let down: { x: number; y: number } | null = null
    let looking: { x: number; y: number } | null = null
    let drag: { ids: string[]; storey: number; start: { x: number; y: number }; dx: number; dy: number; moved: boolean } | null = null
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.target !== renderer.domElement) return
      if (steps) {
        looking = { x: e.clientX, y: e.clientY }
        el.style.cursor = 'grabbing'
        return
      }
      down = { x: e.clientX, y: e.clientY }
      const { placing, selection, plan } = live.current
      if (placing) return
      const id = itemAt(e)?.id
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
      if (steps) {
        if (!looking) return
        steps.yaw += (e.clientX - looking.x) * 0.0042
        steps.pitch = Math.max(-1.3, Math.min(1.3, steps.pitch + (e.clientY - looking.y) * 0.0036))
        looking = { x: e.clientX, y: e.clientY }
        lookAhead()
        return
      }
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
      if (looking) {
        looking = null
        el.style.cursor = 'grab'
        return
      }
      const was = down
      down = null
      if (drag) {
        const d = drag
        drag = null
        controls.enabled = !steps
        el.style.cursor = ''
        live.current.onDragEnd(d.moved)
        if (d.moved) return
      }
      if (e.button !== 0 || !was || e.target !== renderer.domElement || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 4) return
      if (live.current.placing) {
        pointerAt = { clientX: e.clientX, clientY: e.clientY }
        moveGhost()
        if (hover) live.current.onPlace(hover.x, hover.y, e.shiftKey)
        return
      }
      const hit = itemAt(e)
      if (hit?.door) live.current.onDoor(hit.door.roomId, hit.door.index, e.clientX, e.clientY)
      else live.current.onSelect(hit?.id ?? null)
    }
    const onLeave = () => {
      pointerAt = null
      moveGhost()
    }
    const onWheel = (e: WheelEvent) => {
      const { placing, wheelTurns } = live.current
      if (!placing || !wheelTurns || e.altKey) return
      // This listener is on the wrapper, in the capture phase: the camera controls do not get the event.
      e.preventDefault()
      e.stopPropagation()
      if (e.deltaY) live.current.onTurnPlacing(e.deltaY > 0 ? 1 : -1)
    }
    el.addEventListener('pointerdown', onDown, true)
    el.addEventListener('wheel', onWheel, { capture: true, passive: false })
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', onBlur)
    renderer.domElement.addEventListener('pointerleave', onLeave)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.removeEventListener('change', onCamera)
      controls.dispose()
      el.removeEventListener('pointerdown', onDown, true)
      el.removeEventListener('wheel', onWheel, true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', onBlur)
      renderer.domElement.removeEventListener('pointerleave', onLeave)
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          ;(Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose())
        }
      })
      scenery.dispose()
      renderer.dispose()
      el.removeChild(renderer.domElement)
      ctx.current = null
    }
  }, [])

  useEffect(() => {
    ctx.current?.scenery.setDaylight(daylight)
    ctx.current?.invalidate()
  }, [daylight])

  useEffect(() => {
    const c = ctx.current
    if (!c) return
    c.setWalk(walk)
    wrap.current!.style.cursor = walk ? 'grab' : ''
  }, [walk])

  const isPlacing = placing !== null
  const style = plan.style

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
    // Furniture has many small parts: parts with the same colour share one material.
    const shared = new Map<string, THREE.Material>()
    const pieceMat: MatFn = (color, extra = {}) => {
      const key = `${color}|${JSON.stringify(extra)}`
      let m = shared.get(key)
      if (!m) {
        shared.set(key, (m = drawnMaterial(color, extra)))
        mats.push(m)
      }
      return m
    }
    const hm = houseMaterials(houseStyle(style), daylight !== 'day')
    // Game models have their colours in the vertices.
    const modelMat = modelMaterial()
    const modelClearMat = modelMaterial({ transparent: true, depthWrite: false })
    mats.push(modelMat, modelClearMat)
    const wanted = new Set<number>()
    // With an item in the hand, the floors above and the roofs are hidden: you must see into the rooms.
    const maxFloor = walk || (allFloors && !isPlacing) ? 2 : floor
    const showRoofs = walk || (roofs && !isPlacing)
    const rooms = plan.rooms.filter((r) => r.floor <= maxFloor)
    const byId = new Map(plan.rooms.map((r) => [r.id, r]))

    const floors = new Map<string, THREE.Material>()
    for (const r of rooms) {
      let m = floors.get(r.floorStyle)
      if (!m) {
        floors.set(r.floorStyle, (m = new THREE.MeshStandardMaterial({ map: floorTexture(r.floorStyle), roughness: 0.82 })))
        mats.push(m)
      }
      house.add(buildSlab(r, plan.rooms, m), buildBeams(r, plan.rooms, hm))
      if (r.stairs && r.floor < 2) house.add(buildStairs(r, hm))
      // Below a roof you must not see the sky.
      if (walk && !rooms.some((o) => o.floor === r.floor + 1 && o.x === r.x && o.y === r.y && o.type === r.type && o.rot === r.rot)) {
        const geo = new THREE.ShapeGeometry(new THREE.Shape(roomOutline(r).map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(Math.PI / 2)
        const lid = new THREE.Mesh(geo, hm.ceiling)
        lid.position.y = r.floor * STOREY + STOREY - 0.01
        house.add(lid)
      }
    }

    c.wallPieces = []
    const wallTiles = new Set<string>()
    const lights: THREE.Vector3[] = []
    const chimneys: [number, number][] = []
    for (const p of plan.pieces) {
      if (p.floor > maxFloor) continue
      const fp = sizeOf(p.name)
      const rect = pieceRect(p, sizeOf)
      const info = byCategory(p.name)
      const side = fp.wall && !fp.overlay ? wallSide(byId.get(p.roomId ?? ''), rect, p.rot) : null
      if (side) for (let x = 0; x < rect.w; x++) for (let y = 0; y < rect.h; y++) wallTiles.add(`${p.floor}|${rect.x + x}|${rect.y + y}`)
      const { group: g, wanted: id, flat, fromGame, glows } = buildPiece({ name: p.name, fp, info, looks, models, mat: pieceMat, modelMat, modelClearMat, onWall: side })
      // Not loaded yet: the drawn shape shows until the model is ready.
      if (id !== undefined) wanted.add(id)
      g.rotation.y = side ? side.angle : (-p.rot * Math.PI) / 180
      // Indoor pieces stand on the floor slab of their room. Garden pieces stand on the ground.
      const outdoors = !p.roomId && p.floor === 0
      // A flat game model (a rug) is a little above the floor, so the two do not flicker.
      g.position.set(rect.x + rect.w / 2, (outdoors ? 0.02 : p.floor * STOREY + SLAB) + (fromGame && fp.overlay ? 0.01 : 0), rect.y + rect.h / 2)
      g.traverse((o) => {
        o.userData.id = p.id
        if (!(o instanceof THREE.Mesh)) return
        o.castShadow = !flat
        o.receiveShadow = true
      })
      if (side && p.roomId) c.wallPieces.push({ g, id: p.id, nx: -Math.sin(side.angle), nz: -Math.cos(side.angle) })
      if (glows) lights.push(new THREE.Vector3(g.position.x, g.position.y + (side ? 1.7 : 1.2), g.position.z))
      if (info.subcategory === 'Fireplaces') chimneys.push([rect.x + rect.w / 2, rect.y + rect.h / 2])
      house.add(g)
    }

    const { group: wallGroup, sides } = buildWalls({ rooms, mats: hm, mode: walk ? 'up' : walls, buildMode: !walk, wallTiles })
    house.add(wallGroup)
    c.sides = walls === 'down' && !walk ? [] : sides
    c.cutaway = walls === 'cut' && !walk && !showRoofs
    if (showRoofs) for (let f = 0; f <= maxFloor; f++) house.add(buildRoof(f, rooms, hm, chimneys))

    // Real light from lamps and fires when it is dark. A few only: each one costs time on each frame.
    if (daylight !== 'day') {
      const spread: THREE.Vector3[] = []
      for (const l of lights) if (spread.length < 12 && spread.every((o) => o.distanceTo(l) > 3)) spread.push(l)
      for (const at of spread) {
        const l = new THREE.PointLight(0xffb468, daylight === 'night' ? 26 : 12, 11, 1.7)
        l.position.copy(at)
        house.add(l)
      }
    }

    c.cut()
    c.renderer.shadowMap.needsUpdate = true
    c.invalidate()
    setBuilt((n) => n + 1)
    let live = true
    if (wanted.size) void loadModels([...wanted]).then(() => live && setModelsReady((n) => n + 1))
    return () => {
      live = false
      mats.forEach((m) => m.dispose())
      hm.dispose()
    }
  }, [plan.rooms, plan.pieces, style, floor, allFloors, sizeOf, byCategory, roofs, walls, daylight, walk, models, modelsReady, looks, isPlacing])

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
      const tint = [0.5, 0.42].map((opacity) => new THREE.MeshBasicMaterial({ color: 0xb9ef9a, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }))
      mats.push(...tint)
      ghost.userData.tint = tint
      if (placing.kind === 'room') {
        // The room as it will be: its floor and its walls, clear and in one colour.
        const room: PlacedRoom = { id: '', type: placing.type, rot: placing.rot, x: 0, y: 0, floor: 0, stairs: false, floorStyle: 'wood' }
        const flat = new THREE.ShapeGeometry(new THREE.Shape(roomOutline(room).map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(Math.PI / 2)
        own.push(flat)
        const plate = new THREE.Mesh(flat, tint[0])
        plate.position.y = SLAB + 0.04
        const clear = new Proxy({} as HouseMaterials, { get: () => tint[1] })
        const { group } = buildWalls({ rooms: [room], mats: clear, mode: 'up', buildMode: false, wallTiles: new Set() })
        group.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = o.receiveShadow = false
          own.push(o.geometry)
        })
        ghost.add(plate, group)
        if (placing.stairs) {
          const [cx, cy] = roomCentre(room)
          const post = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, WALL_H, 20, 1, true), tint[1])
          post.position.set(cx, SLAB + WALL_H / 2, cy)
          own.push(post.geometry)
          ghost.add(post)
        }
      } else {
        const fp = sizeOf(placing.name)
        const wallPiece = fp.wall && !fp.overlay
        const clear: MatFn = (color, extra) => {
          const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra, transparent: true, opacity: 0.72 })
          mats.push(m)
          return m
        }
        const model = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
        mats.push(model)
        const { group: shape } = buildPiece({ name: placing.name, fp, info: byCategory(placing.name), looks, models, mat: clear, modelMat: model, modelClearMat: model, onWall: wallPiece ? { along: Math.max(fp.w, fp.h), across: 1 } : null })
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
  }, [placing, sizeOf, byCategory, looks, models])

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
    // A wall piece that is selected shows, also when its wall is cut away.
    c.cut()
    c.invalidate()
  }, [selection, built])

  return (
    <>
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
    {walk && nearStairs && <div className="walk-hint">{nearStairs}</div>}
    </>
  )
}
