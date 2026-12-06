import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { BUILD_AREA, PLOT_SIZE, ROOM_BY_ID } from '../data/rooms'
import { wikiImage } from '../data/wiki'
import { pieceSize, type SizeOf } from '../lib/pieces'
import { roomName, roomSize, type Piece, type PlacedRoom, type Rotation } from '../lib/plan'
import { pathInfo, pathStones, stonesPath, turnTransform } from '../lib/paths'
import { shapePath } from '../lib/shapes'
import { roomDoors } from '../lib/walls'
import { DRAG_TYPE, fitCamera, MAX_S, MIN_S, zoomCamera, type Camera, type Placing } from '../lib/camera'

interface Props {
  rooms: PlacedRoom[]
  below: PlacedRoom[]
  pieces: Piece[]
  sizeOf: SizeOf
  selection: Set<string>
  bad: Set<string>
  warn: Set<string>
  placing: Placing
  pictures: boolean
  labels: boolean
  camera: Camera | null
  onCamera: (c: Camera) => void
  onSize: (w: number, h: number) => void
  onSelect: (ids: string[], mode: 'set' | 'toggle' | 'add') => void
  onPlace: (x: number, y: number) => void
  onDrop: (data: string, x: number, y: number) => void
  onDragMove: (ids: string[], dx: number, dy: number) => void
  onDragEnd: (moved: boolean) => void
  onHover: (id: string | null) => void
  onContextMenu: (id: string | null, clientX: number, clientY: number) => void
  onDoorMenu: (roomId: string, index: number, clientX: number, clientY: number) => void
  onCancelPlacing: () => void
}

function initials(name: string): string {
  return name
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
}

function glyphTransform(room: { type: string; x: number; y: number; rot: Rotation }) {
  const t = ROOM_BY_ID[room.type]
  const { w: W, h: H } = roomSize(t, room.rot)
  return `translate(${room.x + W / 2 - t.w / 2},${room.y + H / 2 - t.h / 2}) rotate(${room.rot},${t.w / 2},${t.h / 2})`
}

const RoomView = memo(function RoomView({
  room,
  selected,
  state,
  count,
  onDown,
  onDoorMenu,
  onHover,
}: {
  room: PlacedRoom
  selected: boolean
  state: '' | 'bad' | 'warn'
  count: number
  onDown: (e: RPointerEvent, id: string) => void
  onDoorMenu: Props['onDoorMenu']
  onHover: Props['onHover']
}) {
  const t = ROOM_BY_ID[room.type]
  const { w, h } = roomSize(t, room.rot)
  const doors = roomDoors(room)
  const name = roomName(room)
  return (
    <g className="room-g" data-id={room.id} onPointerDown={(e) => onDown(e, room.id)} onPointerEnter={() => onHover(room.id)} onPointerLeave={() => onHover(null)}>
      <path className={`room ${selected ? 'selected' : ''} ${state} floor-${room.floorStyle}`} d={shapePath(t.shape, t.w, t.h)} transform={glyphTransform(room)} />
      {doors.map((d) => (
        <line
          key={d.index}
          className={`door-mark ${d.kind}`}
          x1={d.o === 'h' ? d.x - 1 : d.x}
          y1={d.o === 'h' ? d.y : d.y - 1}
          x2={d.o === 'h' ? d.x + 1 : d.x}
          y2={d.o === 'h' ? d.y : d.y + 1}
          onContextMenu={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onDoorMenu(room.id, d.index, e.clientX, e.clientY)
          }}
        >
          <title>{`${d.kind === 'door' ? 'Doorway' : d.kind === 'window' ? 'Window' : 'Wall'} (right-click to change)`}</title>
        </line>
      ))}
      {room.stairs && (
        <g className="stairs" transform={`translate(${room.x + w / 2},${room.y + h / 2})`}>
          <rect x={-1} y={-1} width={2} height={2} rx={0.2} />
          <path d="M-0.7,0.6 H-0.2 V0.1 H0.3 V-0.4 H0.8" />
        </g>
      )}
      <text x={room.x + 0.3} y={room.y - 0.35} className="room-tag">
        {name}
        {count > 0 ? ` · ${count}` : ''}
      </text>
    </g>
  )
})

const PieceView = memo(function PieceView({
  piece,
  w,
  h,
  overlay,
  wall,
  selected,
  state,
  broken,
  stones,
  dark,
  onDown,
  onBroken,
  onHover,
}: {
  piece: Piece
  w: number
  h: number
  overlay: boolean
  wall: boolean
  /** For a cobblestone path: the SVG path of its stones (before the turn). */
  stones?: string
  dark?: boolean
  selected: boolean
  state: '' | 'bad' | 'warn'
  broken: boolean
  onDown: (e: RPointerEvent, id: string) => void
  onBroken: (name: string) => void
  onHover: Props['onHover']
}) {
  const s = Math.min(w, h) * 0.9
  if (stones)
    return (
      <g className="piece-g" onPointerDown={(e) => onDown(e, piece.id)} onPointerEnter={() => onHover(piece.id)} onPointerLeave={() => onHover(null)}>
        <title>{`${piece.name} (${w}×${h})`}</title>
        <rect className={`piece path ${selected ? 'selected' : ''} ${state}`} x={piece.x + 0.05} y={piece.y + 0.05} width={w - 0.1} height={h - 0.1} rx={0.15} />
        <path className={`stones ${dark ? 'dark' : ''}`} d={stones} transform={turnTransform(piece.x, piece.y, w, h, piece.rot)} />
      </g>
    )
  return (
    <g className="piece-g" onPointerDown={(e) => onDown(e, piece.id)} onPointerEnter={() => onHover(piece.id)} onPointerLeave={() => onHover(null)}>
      <title>{`${piece.name} (${w}×${h})`}</title>
      <rect className={`piece ${overlay ? 'overlay' : ''} ${wall ? 'wall' : ''} ${selected ? 'selected' : ''} ${state}`} x={piece.x + 0.05} y={piece.y + 0.05} width={w - 0.1} height={h - 0.1} rx={0.15} />
      {!broken ? (
        <image
          href={wikiImage(piece.name)}
          x={piece.x + (w - s) / 2}
          y={piece.y + (h - s) / 2}
          width={s}
          height={s}
          preserveAspectRatio="xMidYMid meet"
          onError={() => onBroken(piece.name)}
          style={{ pointerEvents: 'none' }}
        />
      ) : (
        <text x={piece.x + w / 2} y={piece.y + h / 2} className="piece-label" textAnchor="middle" dominantBaseline="central">
          {initials(piece.name)}
        </text>
      )}
      {piece.rot !== 0 && <path className="rot-mark" d={facingPath(piece.x, piece.y, w, h, piece.rot)} />}
    </g>
  )
})

/** A small notch on the side the piece faces (the front is the bottom edge at 0°). */
function facingPath(x: number, y: number, w: number, h: number, rot: Rotation): string {
  const k = 0.18
  switch (rot) {
    case 90:
      return `M${x + k},${y + h / 2 - k} L${x + 0.05},${y + h / 2} L${x + k},${y + h / 2 + k}`
    case 180:
      return `M${x + w / 2 - k},${y + k} L${x + w / 2},${y + 0.05} L${x + w / 2 + k},${y + k}`
    case 270:
      return `M${x + w - k},${y + h / 2 - k} L${x + w - 0.05},${y + h / 2} L${x + w - k},${y + h / 2 + k}`
    default:
      return ''
  }
}

type Gesture =
  | { kind: 'drag'; ids: string[]; startX: number; startY: number; dx: number; dy: number; clickId: string; additive: boolean }
  | { kind: 'pan'; startX: number; startY: number; cam: Camera }
  | { kind: 'box'; x0: number; y0: number; x1: number; y1: number; additive: boolean }

export default function Canvas(props: Props) {
  const { rooms, below, pieces, sizeOf, selection, bad, warn, placing, camera } = props
  const wrapRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [box, setBox] = useState({ w: 800, h: 600 })
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [broken, setBroken] = useState<Set<string>>(new Set())
  const [gesture, setGesture] = useState<Gesture['kind'] | null>(null)
  const [boxRect, setBoxRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const g = useRef<Gesture | null>(null)
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d: number; cam: Camera; mx: number; my: number } | null>(null)
  const spaceDown = useRef(false)
  const propsRef = useRef(props)
  useLayoutEffect(() => {
    propsRef.current = props
  })

  const cam = camera ?? fitCamera(box.w, box.h)
  const vw = box.w / cam.s
  const vh = box.h / cam.s
  const vx = cam.cx - vw / 2
  const vy = cam.cy - vh / 2

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      setBox({ w: Math.max(1, r.width), h: Math.max(1, r.height) })
      propsRef.current.onSize(r.width, r.height)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const toTile = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: vx + (e.clientX - r.left) / cam.s, y: vy + (e.clientY - r.top) / cam.s }
  }
  const toTileRef = useRef(toTile)
  useLayoutEffect(() => {
    toTileRef.current = toTile
  })

  // Wheel: zoom to the cursor. Ctrl+wheel (trackpad pinch) also zooms. Non-passive to stop page scroll.
  useEffect(() => {
    const svg = svgRef.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = toTileRef.current(e)
      const c = propsRef.current.camera ?? fitCamera(svg.clientWidth, svg.clientHeight)
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))
      propsRef.current.onCamera(zoomCamera(c, factor, p.x, p.y))
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest?.('input,textarea,select,button')) return
      spaceDown.current = e.type === 'keydown'
      if (e.type === 'keydown') e.preventDefault()
    }
    // If the window loses focus while Space is down, no key-up arrives: stop the pan mode.
    const onBlur = () => (spaceDown.current = false)
    svg.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', onBlur)
    return () => {
      svg.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  const capture = (e: RPointerEvent) => svgRef.current?.setPointerCapture(e.pointerId)

  const startPan = (e: RPointerEvent) => {
    e.preventDefault()
    g.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, cam }
    setGesture('pan')
    capture(e)
  }

  const trackTouch = (e: RPointerEvent) => {
    if (e.pointerType !== 'touch') return false
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touches.current.size === 2) {
      // Two fingers: stop any drag and start a pinch.
      if (g.current?.kind === 'drag') props.onDragEnd(false)
      g.current = null
      setGesture(null)
      const [a, b] = [...touches.current.values()]
      const m = toTile({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 })
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), cam, mx: m.x, my: m.y }
      capture(e)
      return true
    }
    return false
  }

  const ghostRect = (() => {
    if (!placing || !hover) return null
    if (placing.kind === 'room') {
      const t = ROOM_BY_ID[placing.type]
      const { w, h } = roomSize(t, placing.rot)
      return { x: Math.round(hover.x - w / 2), y: Math.round(hover.y - h / 2), w, h }
    }
    const { w, h } = pieceSize(sizeOf(placing.name), placing.rot)
    return { x: Math.round(hover.x - w / 2), y: Math.round(hover.y - h / 2), w, h }
  })()

  const onBackgroundDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (trackTouch(e)) return
    if (e.button === 2) return
    if (e.button === 1 || spaceDown.current) return startPan(e)
    if (placing) {
      if (e.button !== 0) return
      const p = toTile(e)
      const gr = (() => {
        if (placing.kind === 'room') {
          const { w, h } = roomSize(ROOM_BY_ID[placing.type], placing.rot)
          return { x: Math.round(p.x - w / 2), y: Math.round(p.y - h / 2) }
        }
        const { w, h } = pieceSize(sizeOf(placing.name), placing.rot)
        return { x: Math.round(p.x - w / 2), y: Math.round(p.y - h / 2) }
      })()
      props.onPlace(gr.x, gr.y)
      return
    }
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      const p = toTile(e)
      g.current = { kind: 'box', x0: p.x, y0: p.y, x1: p.x, y1: p.y, additive: true }
      setGesture('box')
      capture(e)
      return
    }
    // Plain drag on empty ground pans; a click clears the selection.
    g.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, cam }
    setGesture('pan')
    capture(e)
  }

  const onItemDown = (e: RPointerEvent, id: string) => {
    if (trackTouch(e)) return
    if (e.button === 1 || spaceDown.current) {
      e.stopPropagation()
      return startPan(e)
    }
    if (placing || e.button !== 0) return
    e.stopPropagation()
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    const sel = propsRef.current.selection
    let ids: string[]
    if (additive) {
      props.onSelect([id], 'toggle')
      if (sel.has(id)) return
      ids = [...sel, id]
    } else if (sel.has(id)) {
      ids = [...sel]
    } else {
      props.onSelect([id], 'set')
      ids = [id]
    }
    const p = toTile(e)
    g.current = { kind: 'drag', ids, startX: p.x, startY: p.y, dx: 0, dy: 0, clickId: id, additive }
    setGesture('drag')
    capture(e)
  }

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinch.current && touches.current.size === 2) {
        const [a, b] = [...touches.current.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        const pc = pinch.current
        const s = Math.max(MIN_S, Math.min(MAX_S, pc.cam.s * (d / pc.d)))
        // Keep the tile under the finger midpoint under the midpoint.
        const r = svgRef.current!.getBoundingClientRect()
        const mx = (a.x + b.x) / 2 - r.left
        const my = (a.y + b.y) / 2 - r.top
        props.onCamera({ s, cx: pc.mx - (mx - box.w / 2) / s, cy: pc.my - (my - box.h / 2) / s })
        return
      }
    }
    const cur = g.current
    if (cur?.kind === 'pan') {
      props.onCamera({ ...cur.cam, cx: cur.cam.cx - (e.clientX - cur.startX) / cur.cam.s, cy: cur.cam.cy - (e.clientY - cur.startY) / cur.cam.s })
      return
    }
    const p = toTile(e)
    if (placing) setHover(p)
    if (cur?.kind === 'drag') {
      const dx = Math.round(p.x - cur.startX)
      const dy = Math.round(p.y - cur.startY)
      if (dx === cur.dx && dy === cur.dy) return
      cur.dx = dx
      cur.dy = dy
      props.onDragMove(cur.ids, dx, dy)
    } else if (cur?.kind === 'box') {
      cur.x1 = p.x
      cur.y1 = p.y
      setBoxRect({ x: Math.min(cur.x0, cur.x1), y: Math.min(cur.y0, cur.y1), w: Math.abs(cur.x1 - cur.x0), h: Math.abs(cur.y1 - cur.y0) })
    }
  }

  const endGesture = (e: RPointerEvent<SVGSVGElement>, cancelled = false) => {
    touches.current.delete(e.pointerId)
    if (touches.current.size < 2) pinch.current = null
    const cur = g.current
    g.current = null
    setGesture(null)
    if (!cur) return
    if (cur.kind === 'pan') {
      const moved = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY) > 4
      if (!moved && !cancelled) props.onSelect([], 'set')
    } else if (cur.kind === 'drag') {
      const moved = cur.dx !== 0 || cur.dy !== 0
      props.onDragEnd(moved && !cancelled)
      if (!moved && !cur.additive && cur.ids.length > 1) props.onSelect([cur.clickId], 'set')
    } else if (cur.kind === 'box') {
      setBoxRect(null)
      const x0 = Math.min(cur.x0, cur.x1)
      const x1 = Math.max(cur.x0, cur.x1)
      const y0 = Math.min(cur.y0, cur.y1)
      const y1 = Math.max(cur.y0, cur.y1)
      const inside = (x: number, y: number, w: number, h: number) => x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1
      const ids: string[] = []
      for (const r of rooms) {
        const { w, h } = roomSize(ROOM_BY_ID[r.type], r.rot)
        if (inside(r.x, r.y, w, h)) ids.push(r.id)
      }
      for (const q of pieces) {
        const { w, h } = pieceSize(sizeOf(q.name), q.rot)
        if (inside(q.x, q.y, w, h)) ids.push(q.id)
      }
      props.onSelect(ids, cur.additive ? 'add' : 'set')
    }
  }

  const gridLines = useMemo(() => {
    const minor: string[] = []
    const major: string[] = []
    for (let i = 0; i <= PLOT_SIZE; i++) {
      ;(i % 8 === 0 ? major : minor).push(`M${i},0 V${PLOT_SIZE} M0,${i} H${PLOT_SIZE}`)
    }
    return (
      <>
        <path className="grid-minor" d={minor.join(' ')} />
        <path className="grid-major" d={major.join(' ')} />
      </>
    )
  }, [])

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of pieces) if (p.roomId) m.set(p.roomId, (m.get(p.roomId) ?? 0) + 1)
    return m
  }, [pieces])

  const sortedPieces = useMemo(() => {
    const order = (p: Piece) => {
      const fp = sizeOf(p.name)
      return fp.overlay ? 0 : fp.wall ? 2 : 1
    }
    return [...pieces].sort((a, b) => order(a) - order(b))
  }, [pieces, sizeOf])

  const stateOf = (id: string): '' | 'bad' | 'warn' => (bad.has(id) ? 'bad' : warn.has(id) ? 'warn' : '')
  const onBroken = useMemo(() => (name: string) => setBroken((b) => new Set(b).add(name)), [])
  const onHover = props.onHover
  const onDoorMenu = props.onDoorMenu
  // Handlers read live props through refs, so the memo'd layers keep stable callbacks.
  const downRef = useRef(onItemDown)
  useLayoutEffect(() => {
    downRef.current = onItemDown
  })
  const stableDown = useMemo(() => (e: RPointerEvent, id: string) => downRef.current(e, id), [])

  const ghost = placing && ghostRect
  const lod = cam.s < 9 ? 'lod-far' : ''

  return (
    <div
      ref={wrapRef}
      className="canvas-wrap"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(DRAG_TYPE)) {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }
      }}
      onDrop={(e) => {
        const data = e.dataTransfer.getData(DRAG_TYPE)
        if (!data) return
        e.preventDefault()
        const p = toTile(e)
        props.onDrop(data, p.x, p.y)
      }}
    >
      <svg
        ref={svgRef}
        className={`canvas ${props.labels ? '' : 'no-labels'} ${placing ? 'is-placing' : ''} ${gesture === 'pan' ? 'is-panning' : ''} ${lod}`}
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        width={box.w}
        height={box.h}
        onPointerDown={onBackgroundDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endGesture(e)}
        onPointerCancel={(e) => endGesture(e, true)}
        onPointerLeave={() => setHover(null)}
        onAuxClick={(e) => e.preventDefault()}
        onContextMenu={(e) => {
          e.preventDefault()
          if (placing) return props.onCancelPlacing()
          const el = (e.target as Element).closest('[data-menu-id]')
          props.onContextMenu(el?.getAttribute('data-menu-id') ?? null, e.clientX, e.clientY)
        }}
        role="application"
        aria-label="House plot, 48 by 48 tiles"
        style={{ touchAction: 'none' }}
      >
        <rect className="plot-bg" x={0} y={0} width={PLOT_SIZE} height={PLOT_SIZE} />
        {/* The border tiles where the game does not let you build: the plot minus the working area. */}
        <path className="plot-border" fillRule="evenodd" d={`M0,0 H${PLOT_SIZE} V${PLOT_SIZE} H0 Z M${BUILD_AREA.x0},${BUILD_AREA.y0} H${BUILD_AREA.x1} V${BUILD_AREA.y1} H${BUILD_AREA.x0} Z`}>
          <title>You cannot build on the border tiles of the plot</title>
        </path>
        <rect className="plot-work" x={BUILD_AREA.x0} y={BUILD_AREA.y0} width={BUILD_AREA.w} height={BUILD_AREA.h} />
        {gridLines}
        <g className="below-layer">
          {below.map((r) => (
            <path key={r.id} className="room-below" d={shapePath(ROOM_BY_ID[r.type].shape, ROOM_BY_ID[r.type].w, ROOM_BY_ID[r.type].h)} transform={glyphTransform(r)} />
          ))}
        </g>
        <g className="room-layer">
          {rooms.map((r) => (
            <g key={r.id} data-menu-id={r.id}>
              <RoomView room={r} selected={selection.has(r.id)} state={stateOf(r.id)} count={counts.get(r.id) ?? 0} onDown={stableDown} onDoorMenu={onDoorMenu} onHover={onHover} />
            </g>
          ))}
        </g>
        <g className="piece-layer">
          {sortedPieces.map((q) => {
            const fp = sizeOf(q.name)
            const { w, h } = pieceSize(fp, q.rot)
            const path = pathInfo(q.name)
            return (
              <g key={q.id} data-menu-id={q.id}>
                <PieceView piece={q} w={w} h={h} overlay={fp.overlay} wall={fp.wall} stones={path ? stonesPath(pathStones(path, fp.w, fp.h)) : undefined} dark={path?.dark} selected={selection.has(q.id)} state={stateOf(q.id)} broken={!props.pictures || broken.has(q.name)} onDown={stableDown} onBroken={onBroken} onHover={onHover} />
              </g>
            )
          })}
        </g>
        {ghost && placing?.kind === 'room' && <path className="room-ghost" d={shapePath(ROOM_BY_ID[placing.type].shape, ROOM_BY_ID[placing.type].w, ROOM_BY_ID[placing.type].h)} transform={glyphTransform({ type: placing.type, x: ghost.x, y: ghost.y, rot: placing.rot })} />}
        {ghost && placing?.kind === 'piece' && <rect className="piece-ghost" x={ghost.x} y={ghost.y} width={ghost.w} height={ghost.h} rx={0.15} />}
        {boxRect && <rect className="box-select" x={boxRect.x} y={boxRect.y} width={boxRect.w} height={boxRect.h} />}
      </svg>
    </div>
  )
}
