import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Canvas from './components/Canvas'
import Catalog, { type CatalogTab } from './components/Catalog'
import ContextMenu, { type MenuItem } from './components/ContextMenu'
import CostDrawer, { type DrawerTab, type Scope } from './components/CostDrawer'
import HelpOverlay from './components/HelpOverlay'
import { FloorPanel, SelectionPanel } from './components/OverviewPanel'
import PiecePanel from './components/PiecePanel'
import RoomPanel from './components/RoomPanel'
import RoomPicker from './components/RoomPicker'
import SettingsPanel from './components/SettingsPanel'
import Toolbar, { type View3DOptions } from './components/Toolbar'
import TopBar from './components/TopBar'
import type { View3DHandle } from './components/View3D'
import { houseStyle } from './data/houseStyles'
import { FURNITURE_LIMITS, PLOT_SIZE, ROOM_BY_ID, ROOM_LIMITS, limitForLevel } from './data/rooms'
import { wikiUrl } from './data/wiki'
import { fitCamera, zoomCamera, type Camera, type Placing } from './lib/camera'
import { useGameData } from './lib/data'
import { isJoined } from './lib/doors'
import { downloadBlob, fileBase } from './lib/download'
import { fetchModelIndex, loadModelSwitch, saveModelSwitch, type ModelIndex } from './lib/gameModels'
import { canPlace, planIssues } from './lib/issues'
import { addPieces, deleteSelection, duplicateSelection, moveSelection, placePiece, placeRoom, rotateSelection, scopePlan, setCount, turn } from './lib/ops'
import { makeSizeOf, pieceRect, type SizeOf } from './lib/pieces'
import { addStairs, countsIn, formatGp, roomName, roomRect, setRoomWall, shoppingList, type Issue, type PlacedRoom, type Plan, type Rotation, type WallKind } from './lib/plan'
import { planPicture } from './lib/picture'
import { clearWikiCache, FLAT_THEMES, loadSettings, saveSettings, type Settings } from './lib/settings'
import { useEvent } from './lib/useEvent'
import { usePlanLibrary } from './state/usePlanLibrary'
import './App.css'

const View3D = lazy(() => import('./components/View3D'))

/** Is the focus in a field where keys are text? (A checkbox or a button is not such a field.) */
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('textarea, select, [contenteditable], input:not([type=checkbox]):not([type=radio]):not([type=button])')

export default function App() {
  const { data, resync } = useGameData()

  const [floor, setFloor] = useState(0)
  const [showBelow, setShowBelow] = useState(true)
  const [selArr, setSelArr] = useState<string[]>([])
  const [placing, setPlacing] = useState<Placing>(null)
  const [catalogTab, setCatalogTab] = useState<CatalogTab>('rooms')
  const [newStairs, setNewStairs] = useState(false)
  const [camera, setCamera] = useState<Camera | null>(null)
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 600 })
  const [mode, setMode] = useState<'2d' | '3d'>('2d')
  const [view3d, setView3d] = useState<View3DOptions>({ allFloors: true, roofs: false, walls: 'cut', daylight: 'day' })
  const changeView3d = useCallback((patch: Partial<View3DOptions>) => setView3d((v) => ({ ...v, ...patch })), [])
  const view3dRef = useRef<View3DHandle>(null)
  const [walk, setWalk] = useState(false)
  /** The free doorway that has its menu open. */
  const [picker, setPicker] = useState<{ roomId: string; index: number; x: number; y: number } | null>(null)
  // Game models: only on a PC that has the local-models folder (see lib/gameModels.ts).
  const [modelIndex, setModelIndex] = useState<ModelIndex | null>(null)
  const [gameModels, setGameModels] = useState(loadModelSwitch)
  useEffect(() => {
    void fetchModelIndex().then(setModelIndex)
  }, [])
  const changeGameModels = useCallback((on: boolean) => {
    setGameModels(on)
    saveModelSwitch(on)
  }, [])
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(() => settings.costOpen)
  const [drawerExpanded, setDrawerExpanded] = useState(false)
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('cost')
  const [scope, setScope] = useState<Scope>({ kind: 'house' })
  const [help, setHelp] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number; items: (MenuItem | 'sep')[] } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [panels, setPanels] = useState(() => ({ left: window.innerWidth > 900, right: window.innerWidth > 900 }))
  const hoverId = useRef<string | null>(null)
  const dragBase = useRef<Plan | null>(null)
  const dragCancelled = useRef(false)

  // ---------- plans ----------
  const onOpened = useEvent(() => {
    setSelArr([])
    setPlacing(null)
    setFloor(0)
    setCamera(null)
    setScope({ kind: 'house' })
    setPicker(null)
    setWalk(false)
  })
  const library = usePlanLibrary(setToast, onOpened)
  const { plan, planId, hist } = library
  const { apply } = hist

  // A layout effect, so the theme is set before the 3D view reads its colours.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = settings.theme
    saveSettings(settings)
  }, [settings])
  const changeSettings = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), [])

  // On a narrow screen the side panels float over the plot, so close them when the window gets narrow.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)')
    const on = () => setPanels(mq.matches ? { left: false, right: false } : { left: true, right: true })
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [toast])

  // The item under the pointer is not known after the view changes (no "pointer leave" arrives).
  // A drag that is open when the 2D plot goes away is stopped.
  const { cancel: cancelGesture } = hist
  useEffect(() => {
    hoverId.current = null
    if (dragBase.current) {
      dragBase.current = null
      cancelGesture()
    }
  }, [floor, mode, cancelGesture])

  // ---------- sizes ----------
  const sizeOf: SizeOf = useMemo(() => makeSizeOf(data.byName, data.sizes, plan.sizes), [data.byName, data.sizes, plan.sizes])

  const byCategory = useCallback(
    (name: string) => {
      const f = data.byName.get(name)
      return { category: f?.category ?? '', subcategory: f?.subcategory ?? '' }
    },
    [data.byName],
  )

  // ---------- selection ----------
  // Only ids that are in the plan count. After an undo, an id can be gone: it stays in selArr,
  // so a redo selects the item again, but the tools do not act on it.
  const selKey = useMemo(() => {
    const ids = new Set<string>()
    for (const r of plan.rooms) ids.add(r.id)
    for (const q of plan.pieces) ids.add(q.id)
    return selArr.filter((id) => ids.has(id)).join('\n')
  }, [selArr, plan.rooms, plan.pieces])
  const selection = useMemo(() => new Set(selKey ? selKey.split('\n') : []), [selKey])

  const floorRooms = useMemo(() => plan.rooms.filter((r) => r.floor === floor), [plan.rooms, floor])
  const belowRooms = useMemo(() => (floor > 0 && showBelow ? plan.rooms.filter((r) => r.floor === floor - 1) : []), [plan.rooms, floor, showBelow])
  const floorPieces = useMemo(() => plan.pieces.filter((q) => q.floor === floor), [plan.pieces, floor])
  const floorCounts = useMemo(() => [0, 1, 2].map((f) => plan.rooms.filter((r) => r.floor === f).length), [plan.rooms])

  const selRooms = useMemo(() => plan.rooms.filter((r) => selection.has(r.id)), [plan.rooms, selection])
  const selPieces = useMemo(() => plan.pieces.filter((q) => selection.has(q.id)), [plan.pieces, selection])
  const oneRoom = selRooms.length === 1 && selPieces.length === 0 ? selRooms[0] : null
  const onePiece = selPieces.length === 1 && selRooms.length === 0 ? selPieces[0] : null
  const selCount = selRooms.length + selPieces.length

  // ---------- derived (costs and issues) ----------
  // During a drag the plan changes at each pointer step. The shopping list and the issue list
  // use a deferred copy, so the drag stays smooth and the lists follow a moment later.
  const calm = useDeferredValue(plan)
  const list = useMemo(() => shoppingList(calm, data.byName, data.prices), [calm, data.byName, data.prices])
  const issues: Issue[] = useMemo(() => planIssues(calm, sizeOf, list), [calm, sizeOf, list])
  const { bad, warn } = useMemo(() => {
    const bad = new Set<string>()
    const warn = new Set<string>()
    for (const i of issues) for (const id of i.ids) (i.severity === 'error' ? bad : warn).add(id)
    return { bad, warn }
  }, [issues])

  // The cost scope follows the menu text: "This floor" is the floor you look at, and
  // "Selected room" is the room that is selected now (or the last one, while nothing else is selected).
  const selectedRoomId = oneRoom?.id ?? onePiece?.roomId ?? null
  const scopeKind = scope.kind
  const storedRoomId = scope.kind === 'room' ? scope.id : null
  const validScope: Scope = useMemo(() => {
    if (scopeKind === 'floor') return { kind: 'floor', floor }
    if (scopeKind === 'room') {
      const id = selectedRoomId ?? storedRoomId
      if (id && plan.rooms.some((r) => r.id === id)) return { kind: 'room', id }
    }
    return { kind: 'house' }
  }, [scopeKind, storedRoomId, selectedRoomId, floor, plan.rooms])
  const scopedList = useMemo(() => (validScope.kind === 'house' ? list : shoppingList(scopePlan(calm, validScope), data.byName, data.prices, calm)), [validScope, list, calm, data.byName, data.prices])
  const scopeRoom = plan.rooms.find((r) => r.id === (selectedRoomId ?? (validScope.kind === 'room' ? validScope.id : null))) ?? null

  const oneRoomId = oneRoom?.id
  const roomCost = useMemo(() => (oneRoomId ? shoppingList(scopePlan(calm, { kind: 'room', id: oneRoomId }), data.byName, data.prices, calm).totalGold : 0), [oneRoomId, calm, data.byName, data.prices])
  const selectionCost = useMemo(() => {
    if (selection.size < 2) return 0
    const sub: Plan = { ...calm, rooms: calm.rooms.filter((r) => selection.has(r.id)), pieces: calm.pieces.filter((q) => selection.has(q.id) || (q.roomId && selection.has(q.roomId))) }
    return shoppingList(sub, data.byName, data.prices, calm).totalGold
  }, [calm, selection, data.byName, data.prices])

  /** Count of each piece in the plan, as a text (see the `used` property of the catalog). */
  const used = useMemo(() => {
    const m = new Map<string, number>()
    for (const q of calm.pieces) m.set(q.name, (m.get(q.name) ?? 0) + 1)
    return [...m].map(([name, n]) => `${n} ${name}`).sort().join('\n')
  }, [calm.pieces])

  const roomLimit = limitForLevel(ROOM_LIMITS, plan.level)
  const furnLimit = limitForLevel(FURNITURE_LIMITS, plan.level)
  const floorsUsed = new Set(plan.rooms.map((r) => r.floor)).size

  // ---------- camera ----------
  const fit = fitCamera(canvasSize.w, canvasSize.h)
  // With no camera set, show the house (all floors) with some space around it, or the whole plot.
  const hasRooms = plan.rooms.length > 1
  const home = useMemo(() => {
    // With one room or none (a new plan), show the whole plot as a frame of reference.
    if (plan.rooms.length < 2) return fit
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const r of plan.rooms.map(roomRect)) {
      x0 = Math.min(x0, r.x)
      y0 = Math.min(y0, r.y)
      x1 = Math.max(x1, r.x + r.w)
      y1 = Math.max(y1, r.y + r.h)
    }
    x0 = Math.max(-1, x0 - 6)
    y0 = Math.max(-1, y0 - 6)
    x1 = Math.min(PLOT_SIZE + 1, x1 + 6)
    y1 = Math.min(PLOT_SIZE + 1, y1 + 6)
    const s = Math.max(fit.s, Math.min(canvasSize.w / (x1 - x0), canvasSize.h / (y1 - y0)))
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s }
    // Only when the plan is opened or the window changes size, not on each edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, canvasSize.w, canvasSize.h, hasRooms])
  const cam = camera ?? home
  const zoomPct = Math.round((cam.s / fit.s) * 100)

  // ---------- actions ----------
  const select = useCallback((ids: string[], how: 'set' | 'toggle' | 'add' = 'set') => {
    setSelArr((cur) => {
      if (how === 'set') return ids
      const s = new Set(cur)
      for (const id of ids) {
        if (how === 'toggle' && s.has(id)) s.delete(id)
        else s.add(id)
      }
      return [...s]
    })
  }, [])

  const changeFloor = useEvent((f: number) => {
    if (f < 0 || f > 2 || f === floor) return
    setFloor(f)
    setSelArr([])
    setPlacing(null)
  })

  const turnPlacing = useEvent((steps: number) => setPlacing((p) => p && { ...p, rot: ((((p.rot + steps * 90) % 360) + 360) % 360) as Rotation }))
  const rotate = useEvent(() => {
    if (placing) return setPlacing({ ...placing, rot: turn(placing.rot) })
    if (selection.size) apply((p) => rotateSelection(p, selection, sizeOf))
  })
  const remove = (ids = selection) => {
    if (!ids.size) return
    apply((p) => deleteSelection(p, ids))
    setSelArr([])
  }
  const duplicate = (ids = selection) => {
    if (!ids.size) return
    // Work out the copy from the current plan, then apply it as one step.
    const res = duplicateSelection(plan, ids, sizeOf)
    apply(() => res.plan)
    setSelArr(res.ids)
    if (res.full) setToast('There was not enough free space. Some copies are in a corner: move them.')
  }
  const removeSelected = useEvent(() => remove())
  const duplicateSelected = useEvent(() => duplicate())
  const nudge = (dx: number, dy: number) => {
    if (selection.size) apply((p) => moveSelection(p, selection, dx, dy, sizeOf))
  }

  const updateRoom = (id: string, patch: Partial<PlacedRoom>) => apply((p) => ({ ...p, rooms: p.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
  const setStairs = (id: string, on: boolean) => {
    if (!on) return updateRoom(id, { stairs: false })
    const next = addStairs(plan, id)
    apply(() => next)
    if (next.rooms.length > plan.rooms.length) setToast('As in the game, the stairs also made the same room on the floor above.')
  }
  const setWall = (roomId: string, index: number, kind: WallKind) => apply((p) => ({ ...p, rooms: p.rooms.map((r) => (r.id === roomId ? setRoomWall(r, index, kind) : r)) }))

  const addToRoom = (name: string, room: PlacedRoom | null) => {
    const res = addPieces(plan, name, room, 1, sizeOf, floor)
    apply(() => res.plan)
    setSelArr(res.ids)
    if (res.full) setToast(`No free space for ${name}. It is in the corner: drag it to a free place.`)
  }

  const addRoom = (type: string, x: number, y: number, rot: Rotation, stairs: boolean) => {
    const res = placeRoom(plan, type, floor, x, y, rot, sizeOf, stairs && floor < 2)
    apply(() => res.plan)
    setSelArr([res.id])
    if (res.plan.rooms.length > roomLimit) setToast(`That is more rooms than level ${plan.level} allows (${roomLimit}).`)
  }
  const addPiece = (name: string, x: number, y: number, rot: Rotation) => {
    const res = placePiece(plan, name, floor, x, y, rot, sizeOf)
    apply(() => res.plan)
    setSelArr([res.id])
    if (res.plan.pieces.length > furnLimit) setToast(`That is more furniture than level ${plan.level} allows (${furnLimit}).`)
  }

  /** Put the item in the hand on the plot. With `more` (Shift), the hand keeps the item. */
  const place = (x: number, y: number, more: boolean) => {
    if (!placing) return
    if (placing.kind === 'room') addRoom(placing.type, x, y, placing.rot, !!placing.stairs)
    else addPiece(placing.name, x, y, placing.rot)
    if (more) setSelArr([])
    else setPlacing(null)
  }

  const drop = (dataStr: string, fx: number, fy: number) => {
    const [kind, ...rest] = dataStr.split(':')
    const value = rest.join(':')
    if (kind === 'room' && ROOM_BY_ID[value]) {
      const t = ROOM_BY_ID[value]
      addRoom(value, Math.round(fx - t.w / 2), Math.round(fy - t.h / 2), 0, newStairs)
    } else if (kind === 'piece') {
      const fp = sizeOf(value)
      addPiece(value, Math.round(fx - fp.w / 2), Math.round(fy - fp.h / 2), 0)
    }
  }
  const canPlaceAt = (x: number, y: number) => !placing || canPlace(plan, placing, floor, x, y, sizeOf)

  const onDragMove = (ids: string[], dx: number, dy: number) => {
    if (dragCancelled.current) return
    if (!dragBase.current) dragBase.current = plan
    const base = dragBase.current
    const set = new Set(ids)
    apply(() => moveSelection(base, set, dx, dy, sizeOf), true)
  }
  const onDragEnd = (moved: boolean) => {
    if (moved && !dragCancelled.current) hist.commit()
    else hist.cancel()
    dragBase.current = null
    dragCancelled.current = false
  }

  const centerOn = (ids: string[]) => {
    const rects = [...plan.rooms.filter((r) => ids.includes(r.id)).map(roomRect), ...plan.pieces.filter((q) => ids.includes(q.id)).map((q) => pieceRect(q, sizeOf))]
    if (!rects.length) return
    const x0 = Math.min(...rects.map((r) => r.x))
    const y0 = Math.min(...rects.map((r) => r.y))
    const x1 = Math.max(...rects.map((r) => r.x + r.w))
    const y1 = Math.max(...rects.map((r) => r.y + r.h))
    setCamera({ ...cam, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 })
  }

  const onIssue = useEvent((i: Issue) => {
    if (i.floor != null && i.floor !== floor) setFloor(i.floor)
    setSelArr(i.ids)
    if (mode === '2d') centerOn(i.ids)
  })

  // ---------- menus ----------
  const openFurnitureTab = () => {
    setCatalogTab((t) => (t === 'rooms' ? 'all' : t))
    setPanels((p) => ({ ...p, left: true }))
    setTimeout(() => document.querySelector<HTMLInputElement>('.catalog input[type=search]')?.focus(), 0)
  }
  const closeMenu = useCallback(() => setMenu(null), [])

  const itemMenu = (id: string | null, x: number, y: number) => {
    if (!id) {
      setMenu({
        x,
        y,
        items: [
          { label: 'Select all on this floor', hint: 'Ctrl+A', onClick: () => setSelArr([...floorRooms, ...floorPieces].map((o) => o.id)) },
          { label: 'Show the whole plot', onClick: () => setCamera(fit) },
          'sep',
          { label: 'Undo', hint: 'Ctrl+Z', disabled: !hist.canUndo, onClick: hist.undo },
          { label: 'Redo', hint: 'Ctrl+Y', disabled: !hist.canRedo, onClick: hist.redo },
        ],
      })
      return
    }
    let ids = selection
    if (!selection.has(id)) {
      ids = new Set([id])
      setSelArr([id])
    }
    const room = ids.size === 1 ? plan.rooms.find((r) => r.id === id) : undefined
    const piece = ids.size === 1 ? plan.pieces.find((q) => q.id === id) : undefined
    const items: (MenuItem | 'sep')[] = [
      { label: 'Turn', hint: 'R', onClick: () => apply((p) => rotateSelection(p, ids, sizeOf)) },
      { label: 'Duplicate', hint: 'Ctrl+D', onClick: () => duplicate(ids) },
    ]
    if (room) {
      items.push(
        'sep',
        { label: 'Stairs up', checked: room.stairs, disabled: room.floor === 2, onClick: () => setStairs(room.id, !room.stairs) },
        { label: 'Add furniture…', onClick: openFurnitureTab },
        { label: 'Select its furniture', disabled: !plan.pieces.some((q) => q.roomId === room.id), onClick: () => setSelArr(plan.pieces.filter((q) => q.roomId === room.id).map((q) => q.id)) },
      )
    }
    if (piece) {
      items.push('sep')
      if (piece.roomId) items.push({ label: 'Select the room', onClick: () => setSelArr([piece.roomId!]) })
      items.push({ label: 'Select all of this kind', onClick: () => setSelArr(plan.pieces.filter((q) => q.name === piece.name && q.floor === floor).map((q) => q.id)) })
      items.push({ label: 'Open on the wiki', onClick: () => window.open(wikiUrl(piece.name), '_blank', 'noopener') })
    }
    items.push('sep', { label: 'Delete', hint: 'Del', danger: true, onClick: () => remove(ids) })
    setMenu({ x, y, items })
  }

  // Stable, so the memo'd rooms and pieces on the plot do not draw again on each pan or drag step.
  const doorMenu = useEvent((roomId: string, index: number, x: number, y: number) => {
    const room = plan.rooms.find((r) => r.id === roomId)
    if (!room) return
    // A free doorway: its menu can also add a room there, as in the game.
    if (!isJoined(plan, room, index)) {
      setMenu(null)
      return setPicker({ roomId, index, x, y })
    }
    const kind = room.walls?.[index] ?? 'door'
    const opt = (k: WallKind, label: string): MenuItem => ({ label, checked: kind === k, onClick: () => setWall(roomId, index, k) })
    setMenu({ x, y, items: [opt('door', 'Doorway (open)'), opt('window', 'Window'), opt('wall', 'Wall (closed)')] })
  })
  const onHover = useCallback((id: string | null) => {
    hoverId.current = id
  }, [])

  const closePicker = useCallback(() => setPicker(null), [])

  // ---------- picture ----------
  const onPhoto = useEvent(async () => {
    const style = houseStyle(plan.style).name
    const name = `${fileBase(plan.name)}-${mode === '3d' ? '3d' : ['ground', 'first', 'second'][floor]}.png`
    try {
      let blob: Blob | null = null
      if (mode === '3d') blob = (await view3dRef.current?.photo()) ?? null
      else {
        const svg = document.querySelector<SVGSVGElement>('.canvas')
        const rects = plan.rooms.map(roomRect).concat(floorPieces.map((q) => pieceRect(q, sizeOf)))
        const x0 = Math.max(0, Math.min(PLOT_SIZE, ...rects.map((q) => q.x)) - 3)
        const y0 = Math.max(0, Math.min(PLOT_SIZE, ...rects.map((q) => q.y)) - 3)
        const box = rects.length ? { x: x0, y: y0, w: Math.min(PLOT_SIZE, Math.max(...rects.map((q) => q.x + q.w)) + 3) - x0, h: Math.min(PLOT_SIZE, Math.max(...rects.map((q) => q.y + q.h)) + 3) - y0 } : undefined
        if (svg) blob = await planPicture(svg, plan.name || 'House', `${['Ground floor', 'First floor', 'Second floor'][floor]} · ${plan.rooms.length} rooms · ${plan.pieces.length} pieces · ${style} · level ${list.highestLevel} · ${formatGp(list.totalGold)} coins`, box)
      }
      if (!blob) throw new Error('no picture')
      downloadBlob(name, blob)
      setToast(`Picture saved: ${name}`)
    } catch {
      setToast('The picture could not be made in this browser.')
    }
  })
  const changeMode = useCallback((m: '2d' | '3d') => {
    setWalk(false)
    setPicker(null)
    setMode(m)
  }, [])
  const changeWalk = useCallback((on: boolean) => {
    setWalk(on)
    setPlacing(null)
  }, [])
  const stopWalk = useCallback(() => setWalk(false), [])

  // ---------- keyboard ----------
  const onKey = useEvent((e: KeyboardEvent) => {
    // While the player walks, the 3D view uses the keys.
    if (walk) return
    if (isTyping(e.target) && e.key !== 'Escape') return
    // A dialog is open: only Escape goes to the planner, so keys do not change the plan behind it.
    if ((help || settingsOpen) && e.key !== 'Escape') return
    // During a drag, only Escape (stop the drag) is used. Other keys would be lost at the next drag step.
    if (dragBase.current && e.key !== 'Escape') return
    const mod = e.ctrlKey || e.metaKey
    const k = e.key.toLowerCase()
    if (mod && k === 'z') {
      e.preventDefault()
      if (e.shiftKey) hist.redo()
      else hist.undo()
    } else if (mod && k === 'y') {
      e.preventDefault()
      hist.redo()
    } else if (mod && k === 'd') {
      e.preventDefault()
      duplicate()
    } else if (mod && k === 'a') {
      e.preventDefault()
      setSelArr([...floorRooms, ...floorPieces].map((o) => o.id))
    } else if (mod || e.altKey) {
      return
    } else if (e.key === 'Escape') {
      if (menu) setMenu(null)
      else if (settingsOpen) setSettingsOpen(false)
      else if (help) setHelp(false)
      else if (dragBase.current) {
        dragCancelled.current = true
        hist.cancel()
        dragBase.current = null
      } else if (placing) setPlacing(null)
      else setSelArr([])
    } else if (k === 'r') rotate()
    else if (e.key === 'Delete' || e.key === 'Backspace') remove()
    else if (k === 'e') {
      const id = hoverId.current
      if (id) duplicate(new Set([id]))
    } else if (k === 'f') setCamera(null)
    else if (k === 'b') setCatalogTab('rooms')
    else if (k === '/') {
      e.preventDefault()
      openFurnitureTab()
    }
    else if (k === 'c') setDrawerOpen((o) => !o)
    else if (k === '3') changeMode(mode === '2d' ? '3d' : '2d')
    else if (e.key === '?') setHelp((h) => !h)
    else if (e.key === 'PageUp') changeFloor(floor + 1)
    else if (e.key === 'PageDown') changeFloor(floor - 1)
    else if (e.key.startsWith('Arrow') && selection.size) {
      e.preventDefault()
      nudge(e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)
    }
  })
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onKey])

  // ---------- stable handlers for the memo'd parts (top bar, toolbar, catalog, cost panel) ----------
  const onName = useEvent((name: string) => apply((p) => ({ ...p, name })))
  const onLevel = useEvent((level: number) => apply((p) => ({ ...p, level })))
  const onSwitchPlan = useEvent(library.switchPlan)
  const onNewPlan = useEvent(library.newPlan)
  const onDuplicatePlan = useEvent(library.duplicatePlan)
  const onDeletePlan = useEvent(library.deletePlan)
  const onImport = useEvent(library.importPlan)
  const onExport = useEvent(library.exportPlan)
  const onShare = useEvent(library.share)
  const openHelp = useCallback(() => setHelp(true), [])
  const closeHelp = useCallback(() => setHelp(false), [])
  const openSettings = useCallback(() => setSettingsOpen(true), [])
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  const togglePanel = useCallback((side: 'left' | 'right') => setPanels((p) => ({ ...p, [side]: !p[side] })), [])
  const zoomBy = useEvent((factor: number) => setCamera(zoomCamera(cam, factor)))
  const fitView = useCallback(() => setCamera(null), [])
  const onPickRoom = useEvent((type: string) => {
    setPlacing(placing?.kind === 'room' && placing.type === type ? null : { kind: 'room', type, rot: 0, stairs: newStairs })
    setSelArr([])
  })
  const onPickPiece = useEvent((name: string) => {
    setPlacing(placing?.kind === 'piece' && placing.name === name ? null : { kind: 'piece', name, rot: 0 })
  })
  const onAddToRoom = useEvent((name: string) => oneRoom && addToRoom(name, oneRoom))
  const onNewStairs = useCallback((on: boolean) => {
    setNewStairs(on)
    setPlacing((p) => (p?.kind === 'room' ? { ...p, stairs: on } : p))
  }, [])
  const onOwned = useEvent((name: string, n: number) =>
    apply((p) => {
      const owned = { ...p.owned }
      const v = Math.max(0, Math.min(999, Math.floor(n) || 0))
      if (v) owned[name] = v
      else delete owned[name]
      return { ...p, owned }
    }),
  )
  const onHouseStyle = useEvent((style: string) => apply((p) => ({ ...p, style })))
  const onHave = useEvent((name: string, n: number) =>
    apply((p) => {
      const have = { ...p.have }
      const v = Math.max(0, Math.floor(n) || 0)
      if (v) have[name] = v
      else delete have[name]
      return { ...p, have }
    }),
  )
  const select3d = useCallback((id: string | null) => setSelArr((cur) => (id ? (cur.length === 1 && cur[0] === id ? cur : [id]) : cur.length ? [] : cur)), [])
  const stopPlacing = useCallback(() => setPlacing(null), [])
  const onCanvasSize = useCallback((w: number, h: number) => setCanvasSize((s) => (s.w === w && s.h === h ? s : { w, h })), [])

  // ---------- render ----------
  const priceDate = data.priceUpdated ? new Date(data.priceUpdated * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'unknown'

  const inspector = onePiece ? (
    <PiecePanel
      piece={onePiece}
      room={plan.rooms.find((r) => r.id === onePiece.roomId) ?? null}
      furniture={data.byName.get(onePiece.name)}
      picture={data.pictures[onePiece.name]}
      footprint={sizeOf(onePiece.name)}
      prices={data.prices}
      level={plan.level}
      sameCount={plan.pieces.filter((q) => q.name === onePiece.name).length}
      owned={plan.owned[onePiece.name] ?? 0}
      onOwned={(n) => onOwned(onePiece.name, n)}
      onRotate={rotate}
      onDelete={removeSelected}
      onDuplicate={duplicateSelected}
      onSelectRoom={() => onePiece.roomId && setSelArr([onePiece.roomId])}
      onSetSize={(size) =>
        apply((p) => {
          const sizes = { ...p.sizes }
          if (size) sizes[onePiece.name] = size
          else delete sizes[onePiece.name]
          return { ...p, sizes }
        })
      }
    />
  ) : oneRoom ? (
    <RoomPanel
      room={oneRoom}
      counts={countsIn(plan, oneRoom.id)}
      byName={data.byName}
      prices={data.prices}
      level={plan.level}
      cost={roomCost}
      onChange={(patch) => updateRoom(oneRoom.id, patch)}
      onStairs={(on) => setStairs(oneRoom.id, on)}
      onSetWall={(index, kind) => setWall(oneRoom.id, index, kind)}
      onSetCount={(name, n) => {
        const res = setCount(plan, oneRoom, name, n, sizeOf)
        apply(() => res.plan)
        if (res.full) setToast(`No free space for ${name}. It is in the corner: drag it to a free place.`)
      }}
      onSelectPiece={(name) => {
        const q = plan.pieces.find((x) => x.roomId === oneRoom.id && x.name === name)
        if (q) setSelArr([q.id])
      }}
      onRotate={rotate}
      onDelete={removeSelected}
      onDuplicate={duplicateSelected}
      onAddFurniture={openFurnitureTab}
    />
  ) : selCount > 1 ? (
    <SelectionPanel rooms={selRooms.length} pieces={selPieces.length} cost={selectionCost} onTurn={rotate} onDuplicate={duplicateSelected} onDelete={removeSelected} />
  ) : (
    <FloorPanel
      plan={plan}
      floor={floor}
      floorRooms={floorRooms}
      pieceCount={floorPieces.length}
      bad={bad}
      onPickRoom={(id) => {
        setSelArr([id])
        centerOn([id])
      }}
      onTemplate={onNewPlan}
      onHouseStyle={onHouseStyle}
      onFloor={changeFloor}
    />
  )

  return (
    <div className={`app ${panels.left ? '' : 'no-left'} ${panels.right ? '' : 'no-right'}`}>
      <TopBar
        name={plan.name}
        level={plan.level}
        rooms={plan.rooms.length}
        pieces={plan.pieces.length}
        floorsUsed={floorsUsed}
        plans={library.lib.plans}
        currentId={planId}
        data={data}
        onName={onName}
        onLevel={onLevel}
        onSwitchPlan={onSwitchPlan}
        onNewPlan={onNewPlan}
        onDuplicatePlan={onDuplicatePlan}
        onDeletePlan={onDeletePlan}
        onImport={onImport}
        onExport={onExport}
        onShare={onShare}
        onHelp={openHelp}
        onSettings={openSettings}
        onResync={resync}
      />

      <Toolbar
        panels={panels}
        onTogglePanel={togglePanel}
        canUndo={hist.canUndo}
        canRedo={hist.canRedo}
        onUndo={hist.undo}
        onRedo={hist.redo}
        hasSelection={selection.size > 0}
        canTurn={selection.size > 0 || !!placing}
        onTurn={rotate}
        onDuplicate={duplicateSelected}
        onDelete={removeSelected}
        floor={floor}
        floorCounts={floorCounts}
        level={plan.level}
        onFloor={changeFloor}
        mode={mode}
        onMode={changeMode}
        showBelow={showBelow}
        onShowBelow={setShowBelow}
        view3d={view3d}
        onView3d={changeView3d}
        walk={walk}
        onWalk={changeWalk}
        onPhoto={onPhoto}
        gameModels={modelIndex ? gameModels : null}
        onGameModels={changeGameModels}
        zoomPct={zoomPct}
        onZoom={zoomBy}
        onFit={fitView}
      />

      <div className="workspace">
        {panels.left && (
          <Catalog
            tab={catalogTab}
            onTab={setCatalogTab}
            furniture={data.furniture}
            pictures={data.pictures}
            prices={data.prices}
            level={plan.level}
            placing={placing}
            roomsFull={plan.rooms.length >= roomLimit}
            furnitureFull={plan.pieces.length >= furnLimit}
            targetRoom={oneRoom ? roomName(oneRoom) : null}
            stairs={newStairs}
            onStairs={onNewStairs}
            sizeOf={sizeOf}
            used={used}
            owned={plan.owned}
            onPickRoom={onPickRoom}
            onPickPiece={onPickPiece}
            onAddToRoom={onAddToRoom}
          />
        )}

        <main className="stage">
          {mode === '2d' ? (
            <Canvas
              rooms={floorRooms}
              below={belowRooms}
              pieces={floorPieces}
              sizeOf={sizeOf}
              selection={selection}
              bad={bad}
              warn={warn}
              placing={placing}
              pieceLook={settings.pieceLook}
              painted={!FLAT_THEMES.has(settings.theme)}
              style={plan.style}
              models={gameModels ? modelIndex : null}
              byCategory={byCategory}
              wheelTurns={settings.wheelTurns}
              onTurnPlacing={turnPlacing}
              canPlaceAt={canPlaceAt}
              labels={settings.labels}
              camera={cam}
              onCamera={setCamera}
              onSize={onCanvasSize}
              onSelect={select}
              onPlace={place}
              onDrop={drop}
              onDragMove={onDragMove}
              onDragEnd={onDragEnd}
              onHover={onHover}
              onContextMenu={itemMenu}
              onDoorMenu={doorMenu}
              onCancelPlacing={stopPlacing}
            />
          ) : (
            <Suspense fallback={<div className="view3d loading">Loading the 3D view…</div>}>
              <View3D
                ref={view3dRef}
                plan={plan}
                floor={floor}
                allFloors={view3d.allFloors}
                sizeOf={sizeOf}
                selection={selection}
                roofs={view3d.roofs}
                walls={view3d.walls}
                daylight={view3d.daylight}
                walk={walk}
                onWalkEnd={stopWalk}
                onWalkFloor={setFloor}
                models={gameModels ? modelIndex : null}
                byCategory={byCategory}
                placing={placing}
                wheelTurns={settings.wheelTurns}
                onTurnPlacing={turnPlacing}
                onDoor={doorMenu}
                onSelect={select3d} onPlace={place} onDrop={drop} onDragMove={onDragMove} onDragEnd={onDragEnd} />
            </Suspense>
          )}
          {placing && (
            <div className="placing-bar">
              Placing <b>{placing.kind === 'room' ? ROOM_BY_ID[placing.type].name : placing.name}</b> · click the plot · {settings.wheelTurns ? 'wheel or R' : 'R'} turns · Shift + click places more{' '}
              <button className="link" onClick={stopPlacing}>
                Stop
              </button>
            </div>
          )}
          {mode === '3d' && !placing && !walk && <div className="stage-hint">Drag to orbit · right-drag to pan · wheel to zoom · click a white doorway to add a room</div>}
          {walk && <div className="stage-hint">W A S D to walk · drag to look · Shift to run · E / Q for stairs · Esc to stop</div>}
          {mode === '2d' && plan.rooms.length === 0 && !placing && <div className="stage-empty">Pick a room on the left, then click here to place it.</div>}
        </main>

        {panels.right && <aside className="inspector">{inspector}</aside>}
      </div>

      <CostDrawer
        open={drawerOpen}
        expanded={drawerExpanded}
        tab={drawerTab}
        onOpen={setDrawerOpen}
        onExpand={setDrawerExpanded}
        onTab={setDrawerTab}
        scope={validScope}
        onScope={setScope}
        floor={floor}
        selectedRoomId={scopeRoom?.id ?? null}
        selectedRoomName={scopeRoom ? roomName(scopeRoom) : null}
        list={scopedList}
        houseTotal={list.totalGold}
        plan={calm}
        byName={data.byName}
        prices={data.prices}
        level={plan.level}
        priceDate={priceDate}
        issues={issues}
        onIssue={onIssue}
        onHave={onHave}
        onOwned={onOwned}
        onToast={setToast}
      />

      {picker && (
        <RoomPicker
          plan={plan}
          {...picker}
          onClose={closePicker}
          onAdd={(type, at) => {
            setPicker(null)
            addRoom(type, at.x, at.y, at.rot, false)
          }}
          onKind={(kind) => setWall(picker.roomId, picker.index, kind)}
        />
      )}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={closeMenu} />}
      {help && <HelpOverlay onClose={closeHelp} />}
      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={changeSettings}
          onClose={closeSettings}
          onResync={() => {
            resync()
            setToast('Syncing with the RuneScape Wiki…')
          }}
          onClearCache={() => {
            clearWikiCache()
            location.reload()
          }}
          dataText={`${data.furniture.length} furniture pieces and ${Object.keys(data.prices).length} GE prices. Prices from ${priceDate}.${data.error ? ` ${data.error}` : ''}`}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
