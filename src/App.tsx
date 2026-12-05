import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Canvas from './components/Canvas'
import { fitCamera, zoomCamera, type Camera, type Placing } from './lib/camera'
import Catalog from './components/Catalog'
import ContextMenu, { type MenuItem } from './components/ContextMenu'
import CostDrawer, { type Scope } from './components/CostDrawer'
import HelpOverlay from './components/HelpOverlay'
import SettingsPanel from './components/SettingsPanel'
import { clearWikiCache, loadSettings, saveSettings, type Settings } from './lib/settings'
import PiecePanel from './components/PiecePanel'
import RoomPanel from './components/RoomPanel'
import TopBar from './components/TopBar'
import { FLOOR_LEVELS, FLOOR_NAMES, FURNITURE_LIMITS, PLOT_SIZE, ROOM_BY_ID, ROOM_LIMITS, limitForLevel } from './data/rooms'
import { buildTemplate, TEMPLATES } from './data/templates'
import { wikiUrl } from './data/wiki'
import { useGameData } from './lib/data'
import { addPlan, currentPlan, loadLibrary, putPlan, removePlan, saveLibrary, type Library } from './lib/library'
import { addPieces, deleteSelection, duplicateSelection, moveSelection, placePiece, placeRoom, rotateSelection, scopePlan, setCount } from './lib/ops'
import { makeSizeOf, pieceIssues, pieceRect, type SizeOf } from './lib/pieces'
import { countsIn, formatGp, starterPlan, placementIssues, roomName, roomRect, sanitizePlan, shoppingList, type Issue, type PlacedRoom, type Plan, type Rotation, type WallKind } from './lib/plan'
import { decodeShare, encodeShare } from './lib/share'
import { wallIssues } from './lib/walls'
import { useHistory } from './state/history'
import './App.css'

const View3D = lazy(() => import('./components/View3D'))

const turn = (r: Rotation): Rotation => ((r + 90) % 360) as Rotation
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable]')

export default function App() {
  const { data, resync } = useGameData()
  const [lib, setLib] = useState<Library>(loadLibrary)
  const [planId, setPlanId] = useState(lib.current)
  const hist = useHistory<Plan>(() => currentPlan(lib))
  const plan = hist.value
  const { apply } = hist

  const [floor, setFloor] = useState(0)
  const [showBelow, setShowBelow] = useState(true)
  const [selArr, setSelArr] = useState<string[]>([])
  const selection = useMemo(() => new Set(selArr), [selArr])
  const [placing, setPlacing] = useState<Placing>(null)
  const [catalogTab, setCatalogTab] = useState<'rooms' | 'furniture'>('rooms')
  const [camera, setCamera] = useState<Camera | null>(null)
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 600 })
  const [mode, setMode] = useState<'2d' | '3d'>('2d')
  const [allFloors3d, setAllFloors3d] = useState(true)
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(() => settings.costOpen)
  const [drawerExpanded, setDrawerExpanded] = useState(false)
  const [drawerTab, setDrawerTab] = useState<'cost' | 'issues'>('cost')
  const [scope, setScope] = useState<Scope>({ kind: 'house' })
  const [help, setHelp] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number; items: (MenuItem | 'sep')[] } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [panels, setPanels] = useState(() => ({ left: window.innerWidth > 900, right: window.innerWidth > 900 }))
  const hoverId = useRef<string | null>(null)

  // A layout effect, so the theme is set before the 3D view reads its colours.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = settings.theme
    saveSettings(settings)
  }, [settings])
  const changeSettings = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))

  // On a narrow screen the side panels float over the plot, so close them when the window gets narrow.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)')
    const on = () => setPanels(mq.matches ? { left: false, right: false } : { left: true, right: true })
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const dragBase = useRef<Plan | null>(null)
  const dragCancelled = useRef(false)

  // ---------- saving ----------
  // Save the plan to the library after a short pause (not on every drag step).
  const libRef = useRef(lib)
  useEffect(() => {
    libRef.current = lib
  }, [lib])
  useEffect(() => {
    const t = setTimeout(() => {
      const out = { ...putPlan(libRef.current, planId, plan), current: planId }
      saveLibrary(out)
      setLib(out)
    }, 400)
    return () => clearTimeout(t)
  }, [plan, planId])

  const { reset: resetHistory } = hist
  const openPlan = useCallback(
    (id: string, l: Library) => {
      const entry = l.plans.find((p) => p.id === id) ?? l.plans[0]
      const out = { ...l, current: entry.id }
      saveLibrary(out)
      libRef.current = out
      setLib(out)
      setPlanId(entry.id)
      resetHistory(entry.plan)
      setSelArr([])
      setPlacing(null)
      setFloor(0)
      setCamera(null)
      setScope({ kind: 'house' })
    },
    [resetHistory],
  )

  // A share link opens as a NEW plan in the library. Then the link is removed from the address bar,
  // so a refresh does not load it again and your saved plans stay safe.
  useEffect(() => {
    const m = location.hash.match(/plan=([^&]+)/)
    if (!m) return
    let stop = false
    decodeShare(m[1]).then((p) => {
      if (stop) return
      history.replaceState(null, '', location.pathname + location.search)
      if (!p) {
        setToast('This share link is not valid.')
        return
      }
      const res = addPlan(libRef.current, { ...p, name: `${p.name} (shared)` })
      openPlan(res.id, res.lib)
      setToast('The shared plan opened as a new plan. Your other plans are safe.')
    })
    return () => {
      stop = true
    }
  }, [openPlan])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [toast])

  // ---------- sizes ----------
  const sizeOf: SizeOf = useMemo(() => makeSizeOf(data.byName, data.sizes, plan.sizes), [data.byName, data.sizes, plan.sizes])

  const byCategory = useCallback(
    (name: string) => {
      const f = data.byName.get(name)
      return { category: f?.category ?? '', subcategory: f?.subcategory ?? '' }
    },
    [data.byName],
  )

  // ---------- derived ----------
  const list = useMemo(() => shoppingList(plan, data.byName, data.prices), [plan, data.byName, data.prices])
  const validScope: Scope = useMemo(() => (scope.kind === 'room' && !plan.rooms.some((r) => r.id === scope.id) ? { kind: 'house' } : scope), [scope, plan.rooms])
  const scopedList = useMemo(
    () => (validScope.kind === 'house' ? list : shoppingList(scopePlan(plan, validScope), data.byName, data.prices)),
    [validScope, list, plan, data.byName, data.prices],
  )

  const issues: Issue[] = useMemo(() => {
    const out = [...placementIssues(plan), ...pieceIssues(plan, sizeOf), ...wallIssues(plan, sizeOf)]
    const roomLimit = limitForLevel(ROOM_LIMITS, plan.level)
    const furnLimit = limitForLevel(FURNITURE_LIMITS, plan.level)
    if (list.roomCount > 25) out.push({ severity: 'error', ids: [], message: `${list.roomCount} rooms. The game allows 25 rooms at most.` })
    else if (list.roomCount > roomLimit) out.push({ severity: 'warning', ids: [], message: `${list.roomCount} rooms, but level ${plan.level} allows ${roomLimit}.` })
    if (list.furnitureCount > 500) out.push({ severity: 'error', ids: [], message: `${list.furnitureCount} furniture pieces. The game allows 500 at most.` })
    else if (list.furnitureCount > furnLimit) out.push({ severity: 'warning', ids: [], message: `${list.furnitureCount} furniture pieces, but level ${plan.level} allows ${furnLimit}.` })
    for (const f of [1, 2]) {
      const ids = plan.rooms.filter((r) => r.floor === f).map((r) => r.id)
      if (ids.length && plan.level < FLOOR_LEVELS[f]) out.push({ severity: 'warning', ids, floor: f, message: `The ${FLOOR_NAMES[f].toLowerCase()} needs level ${FLOOR_LEVELS[f]}.` })
    }
    const tooHigh = list.requirements.filter((r) => r.level > plan.level && Number.isFinite(r.level))
    if (tooHigh.length) out.push({ severity: 'warning', ids: [], message: `${tooHigh.length} thing(s) need a level above ${plan.level}. Highest: ${tooHigh[0].level} (${tooHigh[0].reason}).` })
    return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1))
  }, [plan, sizeOf, list])

  const { bad, warn } = useMemo(() => {
    const bad = new Set<string>()
    const warn = new Set<string>()
    for (const i of issues) for (const id of i.ids) (i.severity === 'error' ? bad : warn).add(id)
    return { bad, warn }
  }, [issues])

  const floorRooms = useMemo(() => plan.rooms.filter((r) => r.floor === floor), [plan.rooms, floor])
  const belowRooms = useMemo(() => (floor > 0 && showBelow ? plan.rooms.filter((r) => r.floor === floor - 1) : []), [plan.rooms, floor, showBelow])
  const floorPieces = useMemo(() => plan.pieces.filter((q) => q.floor === floor), [plan.pieces, floor])

  const selRooms = useMemo(() => plan.rooms.filter((r) => selection.has(r.id)), [plan.rooms, selection])
  const selPieces = useMemo(() => plan.pieces.filter((q) => selection.has(q.id)), [plan.pieces, selection])
  const oneRoom = selRooms.length === 1 && selPieces.length === 0 ? selRooms[0] : null
  const onePiece = selPieces.length === 1 && selRooms.length === 0 ? selPieces[0] : null
  const selCount = selRooms.length + selPieces.length

  const roomCost = useMemo(() => (oneRoom ? shoppingList(scopePlan(plan, { kind: 'room', id: oneRoom.id }), data.byName, data.prices).totalGold : 0), [oneRoom, plan, data.byName, data.prices])
  const selectionCost = useMemo(() => {
    if (selCount < 2) return 0
    const roomIds = new Set(selRooms.map((r) => r.id))
    const sub: Plan = { ...plan, rooms: selRooms, pieces: plan.pieces.filter((q) => selection.has(q.id) || (q.roomId && roomIds.has(q.roomId))) }
    return shoppingList(sub, data.byName, data.prices).totalGold
  }, [selCount, selRooms, plan, selection, data.byName, data.prices])

  const roomLimit = limitForLevel(ROOM_LIMITS, plan.level)
  const furnLimit = limitForLevel(FURNITURE_LIMITS, plan.level)
  const floorsUsed = new Set(plan.rooms.map((r) => r.floor)).size
  const fit = fitCamera(canvasSize.w, canvasSize.h)
  // With no camera set, show the house (all floors) with some space around it, or the whole plot.
  const hasRooms = plan.rooms.length > 1
  const home = useMemo(() => {
    // With one room or none (a new plan), show the whole plot as a frame of reference.
    if (plan.rooms.length < 2) return fit
    const rs = plan.rooms.map(roomRect)
    const x0 = Math.max(-1, Math.min(...rs.map((r) => r.x)) - 6)
    const y0 = Math.max(-1, Math.min(...rs.map((r) => r.y)) - 6)
    const x1 = Math.min(PLOT_SIZE + 1, Math.max(...rs.map((r) => r.x + r.w)) + 6)
    const y1 = Math.min(PLOT_SIZE + 1, Math.max(...rs.map((r) => r.y + r.h)) + 6)
    const s = Math.max(fit.s, Math.min(canvasSize.w / (x1 - x0), canvasSize.h / (y1 - y0)))
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s }
    // Only when the plan is opened or the window changes size, not on each edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, canvasSize.w, canvasSize.h, hasRooms])
  const cam = camera ?? home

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

  const changeFloor = (f: number) => {
    if (f < 0 || f > 2 || f === floor) return
    setFloor(f)
    setSelArr([])
    setPlacing(null)
  }

  const rotate = () => {
    if (placing) return setPlacing({ ...placing, rot: turn(placing.rot) })
    if (selection.size) apply((p) => rotateSelection(p, selection, sizeOf))
  }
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
  const nudge = (dx: number, dy: number) => {
    if (selection.size) apply((p) => moveSelection(p, selection, dx, dy, sizeOf))
  }

  const updateRoom = (id: string, patch: Partial<PlacedRoom>) => apply((p) => ({ ...p, rooms: p.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))

  const setWall = (roomId: string, index: number, kind: WallKind) =>
    apply((p) => ({
      ...p,
      rooms: p.rooms.map((r) => {
        if (r.id !== roomId) return r
        const walls = { ...(r.walls ?? {}) }
        if (kind === 'door') delete walls[index]
        else walls[index] = kind
        return { ...r, walls: Object.keys(walls).length ? walls : undefined }
      }),
    }))

  const addToRoom = (name: string, room: PlacedRoom | null) => {
    const res = addPieces(plan, name, room, 1, sizeOf, floor)
    apply(() => res.plan)
    setSelArr(res.ids)
    if (res.full) setToast(`No free space for ${name}. It is in the corner: drag it to a free place.`)
  }

  const place = (x: number, y: number) => {
    if (!placing) return
    if (placing.kind === 'room') {
      const res = placeRoom(plan, placing.type, floor, x, y, placing.rot, sizeOf)
      apply(() => res.plan)
      setSelArr([res.id])
      if (plan.rooms.length + 1 > roomLimit) setToast(`That is more rooms than level ${plan.level} allows (${roomLimit}).`)
    } else {
      const res = placePiece(plan, placing.name, floor, x, y, placing.rot, sizeOf)
      apply(() => res.plan)
      setSelArr([res.id])
      if (plan.pieces.length + 1 > furnLimit) setToast(`That is more furniture than level ${plan.level} allows (${furnLimit}).`)
    }
    setPlacing(null)
  }

  const drop = (dataStr: string, fx: number, fy: number) => {
    const [kind, ...rest] = dataStr.split(':')
    const value = rest.join(':')
    if (kind === 'room' && ROOM_BY_ID[value]) {
      const t = ROOM_BY_ID[value]
      const res = placeRoom(plan, value, floor, Math.round(fx - t.w / 2), Math.round(fy - t.h / 2), 0, sizeOf)
      apply(() => res.plan)
      setSelArr([res.id])
    } else if (kind === 'piece') {
      const fp = sizeOf(value)
      const res = placePiece(plan, value, floor, Math.round(fx - fp.w / 2), Math.round(fy - fp.h / 2), 0, sizeOf)
      apply(() => res.plan)
      setSelArr([res.id])
    }
  }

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

  const onIssue = (i: Issue) => {
    if (i.floor != null && i.floor !== floor) setFloor(i.floor)
    setSelArr(i.ids)
    if (mode === '2d') centerOn(i.ids)
  }

  const zoomBy = (factor: number) => setCamera(zoomCamera(cam, factor))
  const zoomPct = Math.round((cam.s / fit.s) * 100)

  // ---------- plans ----------
  const switchPlan = (id: string) => openPlan(id, putPlan(lib, planId, plan))
  const newPlan = (templateId: string | null) => {
    const t = TEMPLATES.find((x) => x.id === templateId)
    const p = t ? buildTemplate(t, sizeOf) : { ...starterPlan(), level: plan.level }
    const res = addPlan(putPlan(lib, planId, plan), p)
    openPlan(res.id, res.lib)
    setToast(t ? `New plan from the “${t.name}” template.` : 'New plan: one Square room and the house portal.')
  }
  const duplicatePlan = () => {
    const res = addPlan(putPlan(lib, planId, plan), { ...plan, name: `${plan.name} (copy)` })
    openPlan(res.id, res.lib)
    setToast('Plan copied.')
  }
  const deletePlan = () => {
    if (!confirm(`Delete the plan “${plan.name}”? You cannot undo this.`)) return
    const next = removePlan(lib, planId)
    openPlan(next.current, next)
  }
  const exportPlan = () => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${plan.name.replace(/[^\w-]+/g, '_') || 'house'}.poh.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importPlan = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      try {
        const p = sanitizePlan(JSON.parse(await file.text()))
        if (!p) throw new Error()
        const res = addPlan(putPlan(lib, planId, plan), p)
        openPlan(res.id, res.lib)
        setToast('Plan imported as a new plan.')
      } catch {
        setToast('This file is not a valid plan.')
      }
    }
    input.click()
  }
  const share = async () => {
    const url = `${location.origin}${location.pathname}#plan=${await encodeShare(plan)}`
    try {
      await navigator.clipboard.writeText(url)
      setToast(`Share link copied (${url.length} characters).`)
    } catch {
      prompt('Copy this link:', url)
    }
  }

  // ---------- menus ----------
  const openFurnitureTab = () => {
    setCatalogTab('furniture')
    setPanels((p) => ({ ...p, left: true }))
    setTimeout(() => document.querySelector<HTMLInputElement>('.catalog input[type=search]')?.focus(), 0)
  }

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
        { label: 'Stairs up', checked: room.stairs, disabled: room.floor === 2, onClick: () => updateRoom(room.id, { stairs: !room.stairs }) },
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

  const doorMenu = (roomId: string, index: number, x: number, y: number) => {
    const room = plan.rooms.find((r) => r.id === roomId)
    if (!room) return
    const kind = room.walls?.[index] ?? 'door'
    const opt = (k: WallKind, label: string): MenuItem => ({ label, checked: kind === k, onClick: () => setWall(roomId, index, k) })
    setMenu({ x, y, items: [opt('door', 'Doorway (open)'), opt('window', 'Window'), opt('wall', 'Wall (closed)')] })
  }

  // ---------- keyboard ----------
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    keyRef.current = (e: KeyboardEvent) => {
      if (isTyping(e.target) && e.key !== 'Escape') return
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
      else if (k === 'c') setDrawerOpen((o) => !o)
      else if (k === '3') setMode((m) => (m === '2d' ? '3d' : '2d'))
      else if (e.key === '?') setHelp((h) => !h)
      else if (e.key === 'PageUp') changeFloor(floor + 1)
      else if (e.key === 'PageDown') changeFloor(floor - 1)
      else if (e.key.startsWith('Arrow') && selection.size) {
        e.preventDefault()
        nudge(e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)
      }
    }
  })
  useEffect(() => {
    const on = (e: KeyboardEvent) => keyRef.current(e)
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  // ---------- render ----------
  const priceDate = data.priceUpdated ? new Date(data.priceUpdated * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'unknown'
  const outdoorN = plan.pieces.filter((q) => !q.roomId && q.floor === 0).length

  const inspector = (() => {
    if (onePiece)
      return (
        <PiecePanel
          piece={onePiece}
          room={plan.rooms.find((r) => r.id === onePiece.roomId) ?? null}
          furniture={data.byName.get(onePiece.name)}
          footprint={sizeOf(onePiece.name)}
          prices={data.prices}
          level={plan.level}
          sameCount={plan.pieces.filter((q) => q.name === onePiece.name).length}
          onRotate={rotate}
          onDelete={() => remove()}
          onDuplicate={() => duplicate()}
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
      )
    if (oneRoom)
      return (
        <RoomPanel
          room={oneRoom}
          counts={countsIn(plan, oneRoom.id)}
          byName={data.byName}
          prices={data.prices}
          level={plan.level}
          cost={roomCost}
          onChange={(patch) => updateRoom(oneRoom.id, patch)}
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
          onDelete={() => remove()}
          onDuplicate={() => duplicate()}
          onAddFurniture={openFurnitureTab}
        />
      )
    if (selCount > 1)
      return (
        <div className="inspector-body">
          <div className="insp-head">
            <h2>{selCount} selected</h2>
            <span className="muted small">
              {selRooms.length} room(s) · {selPieces.length} piece(s)
            </span>
          </div>
          <div className="facts">
            <div>
              <span>Cost</span>
              <b>{formatGp(selectionCost)} gp</b>
            </div>
          </div>
          <div className="btn-row">
            <button onClick={rotate}>⟳ Turn</button>
            <button onClick={() => duplicate()}>⧉ Duplicate</button>
            <button className="danger" onClick={() => remove()}>
              🗑 Delete
            </button>
          </div>
          <p className="hint">Drag one of them to move all. Arrow keys move them 1 tile. Shift-click adds or removes an item.</p>
        </div>
      )
    return (
      <div className="inspector-body">
        <div className="insp-head">
          <h2>{FLOOR_NAMES[floor]}</h2>
          <span className="muted small">
            {floorRooms.length} rooms · {floorPieces.length} pieces on this floor
          </span>
        </div>
        {plan.rooms.length <= 1 && plan.pieces.length <= 1 ? (
          <div className="empty">
            <p>{plan.rooms.length ? 'This is a Square room and your house portal, as in the game. Build from here:' : 'Start your house:'}</p>
            <ol className="steps">
              <li>Pick a room on the left and click the plot. Line up the red doorway marks.</li>
              <li>Select the room and add furniture.</li>
              <li>Open the cost panel at the bottom for the shopping list.</li>
            </ol>
            <p className="hint">Or start from a template:</p>
            <div className="btn-col">
              {TEMPLATES.map((t) => (
                <button key={t.id} onClick={() => newPlan(t.id)} title={t.about}>
                  {t.name} <span className="muted small">· level {t.level}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <h3>Rooms on this floor</h3>
            {floorRooms.length === 0 && <p className="hint">No rooms on this floor.</p>}
            <ul className="room-list">
              {floorRooms.map((r) => (
                <li key={r.id}>
                  <button
                    className={`link ${bad.has(r.id) ? 'bad-text' : ''}`}
                    onClick={() => {
                      setSelArr([r.id])
                      centerOn([r.id])
                    }}
                  >
                    {roomName(r)}
                  </button>
                  <span className="muted small">{plan.pieces.filter((q) => q.roomId === r.id).length} pieces</span>
                </li>
              ))}
            </ul>
            {floor === 0 && outdoorN > 0 && <p className="hint">Outdoors (garden): {outdoorN} pieces.</p>}
          </>
        )}
        <p className="hint">Click a room or a piece to see its details here. Press ? for all shortcuts.</p>
      </div>
    )
  })()

  const scopeRoomId = oneRoom?.id ?? onePiece?.roomId ?? (validScope.kind === 'room' ? validScope.id : null)
  const scopeRoom = plan.rooms.find((r) => r.id === scopeRoomId) ?? null

  return (
    <div className={`app ${panels.left ? '' : 'no-left'} ${panels.right ? '' : 'no-right'}`}>
      <TopBar
        name={plan.name}
        level={plan.level}
        rooms={plan.rooms.length}
        pieces={plan.pieces.length}
        floorsUsed={floorsUsed}
        plans={lib.plans}
        currentId={planId}
        data={data}
        onName={(name) => apply((p) => ({ ...p, name }))}
        onLevel={(level) => apply((p) => ({ ...p, level }))}
        onSwitchPlan={switchPlan}
        onNewPlan={newPlan}
        onDuplicatePlan={duplicatePlan}
        onDeletePlan={deletePlan}
        onImport={importPlan}
        onExport={exportPlan}
        onShare={share}
        onHelp={() => setHelp(true)}
        onSettings={() => setSettingsOpen(true)}
        onResync={resync}
      />

      <div className="toolbar" role="toolbar" aria-label="Tools">
        <button className={`icon panel-toggle ${panels.left ? 'on' : ''}`} onClick={() => setPanels((p) => ({ ...p, left: !p.left }))} title="Show or hide the catalog" aria-label="Catalog">
          ☰
        </button>
        <div className="group">
          <button onClick={hist.undo} disabled={!hist.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
            ↶
          </button>
          <button onClick={hist.redo} disabled={!hist.canRedo} title="Redo (Ctrl+Y)" aria-label="Redo">
            ↷
          </button>
        </div>
        <div className="group">
          <button onClick={rotate} disabled={!selection.size && !placing} title="Turn (R)">
            ⟳ <span className="lbl">Turn</span>
          </button>
          <button onClick={() => duplicate()} disabled={!selection.size} title="Duplicate (Ctrl+D)">
            ⧉ <span className="lbl">Duplicate</span>
          </button>
          <button onClick={() => remove()} disabled={!selection.size} className="danger" title="Delete (Del)">
            🗑 <span className="lbl">Delete</span>
          </button>
        </div>
        <div className="group floors" role="radiogroup" aria-label="Floor">
          {FLOOR_NAMES.map((n, i) => (
            <button key={n} role="radio" aria-checked={floor === i} className={floor === i ? 'on' : ''} onClick={() => changeFloor(i)} title={plan.level < FLOOR_LEVELS[i] ? `${n}: needs level ${FLOOR_LEVELS[i]}` : `${n} (Page Up / Page Down)`}>
              {['Ground', 'First', 'Second'][i]}
              <span className="muted"> {plan.rooms.filter((r) => r.floor === i).length}</span>
              {plan.level < FLOOR_LEVELS[i] && <span className="lock">🔒</span>}
            </button>
          ))}
        </div>
        {mode === '2d' ? (
          <label className="check small" title="Show the rooms of the floor below">
            <input type="checkbox" checked={showBelow} onChange={(e) => setShowBelow(e.target.checked)} disabled={floor === 0} /> Floor below
          </label>
        ) : (
          <label className="check small" title="Show the floors above this one">
            <input type="checkbox" checked={allFloors3d} onChange={(e) => setAllFloors3d(e.target.checked)} /> All floors
          </label>
        )}
        <div className="spacer" />
        {mode === '2d' && (
          <div className="group zoom">
            <button onClick={() => zoomBy(1 / 1.25)} title="Zoom out" aria-label="Zoom out">
              −
            </button>
            <span className="zoom-pct">{zoomPct}%</span>
            <button onClick={() => zoomBy(1.25)} title="Zoom in" aria-label="Zoom in">
              +
            </button>
            <button onClick={() => setCamera(null)} title="Show the whole house (F)">
              Fit
            </button>
          </div>
        )}
        <div className="group seg-2">
          <button className={mode === '2d' ? 'on' : ''} onClick={() => setMode('2d')} title="Edit on the 2D plan (3)">
            2D
          </button>
          <button className={mode === '3d' ? 'on' : ''} onClick={() => setMode('3d')} title="3D preview (3)">
            3D
          </button>
        </div>
        <button className={`icon panel-toggle ${panels.right ? 'on' : ''}`} onClick={() => setPanels((p) => ({ ...p, right: !p.right }))} title="Show or hide the details" aria-label="Details">
          ⓘ
        </button>
      </div>

      <div className="workspace">
        {panels.left && (
          <Catalog
            tab={catalogTab}
            onTab={setCatalogTab}
            furniture={data.furniture}
            prices={data.prices}
            level={plan.level}
            placing={placing}
            roomsFull={plan.rooms.length >= roomLimit}
            furnitureFull={plan.pieces.length >= furnLimit}
            targetRoom={oneRoom ? roomName(oneRoom) : null}
            onPickRoom={(type) => {
              setPlacing(placing?.kind === 'room' && placing.type === type ? null : { kind: 'room', type, rot: 0 })
              setSelArr([])
              setMode('2d')
            }}
            onPickPiece={(name) => {
              setPlacing(placing?.kind === 'piece' && placing.name === name ? null : { kind: 'piece', name, rot: 0 })
              setMode('2d')
            }}
            onAddToRoom={(name) => oneRoom && addToRoom(name, oneRoom)}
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
              pictures={settings.pictures}
              labels={settings.labels}
              camera={cam}
              onCamera={setCamera}
              onSize={(w, h) => setCanvasSize({ w, h })}
              onSelect={select}
              onPlace={place}
              onDrop={drop}
              onDragMove={onDragMove}
              onDragEnd={onDragEnd}
              onHover={(id) => (hoverId.current = id)}
              onContextMenu={itemMenu}
              onDoorMenu={doorMenu}
              onCancelPlacing={() => setPlacing(null)}
            />
          ) : (
            <Suspense fallback={<div className="view3d loading">Loading the 3D view…</div>}>
              <View3D theme={settings.theme} plan={plan} floor={floor} allFloors={allFloors3d} sizeOf={sizeOf} selection={selection} byCategory={byCategory} onSelect={(id) => setSelArr(id ? [id] : [])} />
            </Suspense>
          )}
          {placing && (
            <div className="placing-bar">
              Placing <b>{placing.kind === 'room' ? ROOM_BY_ID[placing.type].name : placing.name}</b> · click the plot · R turns · Esc stops{' '}
              <button className="link" onClick={() => setPlacing(null)}>
                Stop
              </button>
            </div>
          )}
          {mode === '3d' && <div className="placing-bar">3D preview · drag to orbit · right-drag to pan · wheel to zoom · edit on the 2D plan</div>}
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
        plan={plan}
        byName={data.byName}
        prices={data.prices}
        level={plan.level}
        priceDate={priceDate}
        issues={issues}
        onIssue={onIssue}
        onHave={(name, n) =>
          apply((p) => {
            const have = { ...p.have }
            const v = Math.max(0, Math.floor(n) || 0)
            if (v) have[name] = v
            else delete have[name]
            return { ...p, have }
          })
        }
        onToast={setToast}
      />

      <footer className="credit">
        Data and prices from the{' '}
        <a href="https://runescape.wiki/" target="_blank" rel="noreferrer">
          RuneScape Wiki
        </a>{' '}
        (
        <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noreferrer">
          CC BY-NC-SA 3.0
        </a>
        ). Not made by or connected to Jagex. RuneScape is a trademark of Jagex Ltd. Plot {PLOT_SIZE}×{PLOT_SIZE} tiles.
      </footer>

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
      {help && <HelpOverlay onClose={() => setHelp(false)} />}
      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={changeSettings}
          onClose={() => setSettingsOpen(false)}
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
