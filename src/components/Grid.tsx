import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { PLOT_SIZE, ROOM_BY_ID } from '../data/rooms'
import { pieceSize, type SizeOf } from '../lib/pieces'
import { roomName, roomSize, type Piece, type PlacedRoom, type Rotation } from '../lib/plan'
import { doorsPath, shapePath } from '../lib/shapes'
import { wikiImage } from '../data/wiki'

interface Props {
  rooms: PlacedRoom[]
  below: PlacedRoom[]
  pieces: Piece[]
  sizeOf: SizeOf
  selectedId: string | null
  selectedPieceId: string | null
  placing: { type: string; rot: Rotation } | null
  badRoomIds: Set<string>
  badPieceIds: Set<string>
  onPlace: (x: number, y: number) => void
  onSelect: (id: string | null) => void
  onSelectPiece: (id: string) => void
  onMove: (id: string, x: number, y: number) => void
  onMovePiece: (id: string, x: number, y: number) => void
  onDragEnd: () => void
  onCancelPlacing: () => void
}

function RoomGlyph({ room, className }: { room: { type: string; x: number; y: number; rot: Rotation }; className: string }) {
  const t = ROOM_BY_ID[room.type]
  const { w: W, h: H } = roomSize(t, room.rot)
  const cx = room.x + W / 2
  const cy = room.y + H / 2
  return (
    <g transform={`translate(${cx - t.w / 2},${cy - t.h / 2}) rotate(${room.rot},${t.w / 2},${t.h / 2})`}>
      <path className={className} d={shapePath(t.shape, t.w, t.h)} />
      {className !== 'room-below' && <path className="doors" d={doorsPath(t.doors)} />}
    </g>
  )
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

type Drag = { kind: 'room' | 'piece'; id: string; dx: number; dy: number; lastX: number; lastY: number }

/** Camera: the visible square of the plot, in tiles. */
interface View {
  x: number
  y: number
  size: number
}
const FULL: View = { x: -1, y: -1, size: PLOT_SIZE + 2 }
const MIN_SIZE = 6
const MAX_SIZE = PLOT_SIZE * 2

export default function Grid(props: Props) {
  const { rooms, below, pieces, sizeOf, selectedId, selectedPieceId, placing, badRoomIds, badPieceIds } = props
  const svgRef = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [brokenImg, setBrokenImg] = useState<Set<string>>(new Set())
  const drag = useRef<Drag | null>(null)
  const toTile = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }

  const [view, setView] = useState<View>(FULL)
  const [panning, setPanning] = useState(false)
  const pan = useRef<{ startX: number; startY: number; view: View } | null>(null)
  const spaceDown = useRef(false)

  const zoomAt = (factor: number, px: number, py: number) => {
    setView((v) => {
      const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, v.size * factor))
      const k = size / v.size
      return { x: px - (px - v.x) * k, y: py - (py - v.y) * k, size }
    })
  }

  // Wheel zoom toward the cursor. A non-passive listener is needed to stop the page from scrolling.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = toTile(e)
      zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) {
        spaceDown.current = e.type === 'keydown'
        if (e.type === 'keydown') e.preventDefault()
      }
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      svg.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
  })

  const startPan = (e: RPointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    pan.current = { startX: e.clientX, startY: e.clientY, view }
    setPanning(true)
    svgRef.current?.setPointerCapture(e.pointerId)
  }
  const wantsPan = (e: RPointerEvent) => e.button === 1 || e.shiftKey || spaceDown.current



  const ghostAt = (pos: { x: number; y: number } | null) => {
    if (!placing || !pos) return null
    const t = ROOM_BY_ID[placing.type]
    const { w, h } = roomSize(t, placing.rot)
    return { type: placing.type, rot: placing.rot, x: Math.round(pos.x - w / 2), y: Math.round(pos.y - h / 2) }
  }
  const ghost = ghostAt(hover)

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (pan.current) {
      const svg = svgRef.current!
      const scale = pan.current.view.size / svg.getBoundingClientRect().width
      const { view: v0, startX, startY } = pan.current
      setView({ ...v0, x: v0.x - (e.clientX - startX) * scale, y: v0.y - (e.clientY - startY) * scale })
      return
    }
    const p = toTile(e)
    setHover(p)
    const d = drag.current
    if (!d) return
    const x = Math.round(p.x - d.dx)
    const y = Math.round(p.y - d.dy)
    if (x === d.lastX && y === d.lastY) return
    d.lastX = x
    d.lastY = y
    if (d.kind === 'room') props.onMove(d.id, x, y)
    else props.onMovePiece(d.id, x, y)
  }

  const onBackgroundDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (wantsPan(e)) return startPan(e)
    if (e.button === 2) return
    const g = ghostAt(toTile(e))
    if (placing && g) {
      props.onPlace(g.x, g.y)
    } else if (e.target === e.currentTarget || (e.target as Element).classList.contains('plot-bg')) {
      props.onSelect(null)
    }
  }

  const startDrag = (e: RPointerEvent, kind: Drag['kind'], id: string, x: number, y: number) => {
    if (wantsPan(e)) return startPan(e)
    if (placing || e.button === 2) return
    e.stopPropagation()
    if (kind === 'room') props.onSelect(id)
    else props.onSelectPiece(id)
    const p = toTile(e)
    drag.current = { kind, id, dx: p.x - x, dy: p.y - y, lastX: x, lastY: y }
    svgRef.current?.setPointerCapture(e.pointerId)
  }

  const endDrag = () => {
    pan.current = null
    setPanning(false)
    if (drag.current) props.onDragEnd()
    drag.current = null
  }

  const lines = []
  for (let i = 0; i <= PLOT_SIZE; i++) {
    const major = i % 8 === 0
    lines.push(<line key={`v${i}`} x1={i} y1={0} x2={i} y2={PLOT_SIZE} className={major ? 'grid-major' : 'grid-minor'} />)
    lines.push(<line key={`h${i}`} x1={0} y1={i} x2={PLOT_SIZE} y2={i} className={major ? 'grid-major' : 'grid-minor'} />)
  }

  const countByRoom = new Map<string, number>()
  for (const p of pieces) if (p.roomId) countByRoom.set(p.roomId, (countByRoom.get(p.roomId) ?? 0) + 1)

  // Floor covers first, then floor furniture, then wall items on top.
  const order = (p: Piece) => {
    const fp = sizeOf(p.name)
    return fp.overlay ? 0 : fp.wall ? 2 : 1
  }
  const sortedPieces = [...pieces].sort((a, b) => order(a) - order(b))

  const zoomPct = Math.round((FULL.size / view.size) * 100)
  const zoomCenter = (factor: number) => zoomAt(factor, view.x + view.size / 2, view.y + view.size / 2)

  return (
    <div className="grid-wrap">
    <div className="zoom-controls" role="group" aria-label="Zoom">
      <button onClick={() => zoomCenter(1.25)} title="Zoom out (wheel)" aria-label="Zoom out">−</button>
      <span className="zoom-pct">{zoomPct}%</span>
      <button onClick={() => zoomCenter(0.8)} title="Zoom in (wheel)" aria-label="Zoom in">+</button>
      <button onClick={() => setView(FULL)} title="Show the whole plot">Center</button>
    </div>
    <svg
      ref={svgRef}
      className={`grid ${placing ? 'is-placing' : ''} ${panning ? 'is-panning' : ''}`}
      viewBox={`${view.x} ${view.y} ${view.size} ${view.size}`}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHover(null)}
      onPointerDown={onBackgroundDown}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onAuxClick={(e) => e.preventDefault()}
      onContextMenu={(e) => {
        if (placing) {
          e.preventDefault()
          props.onCancelPlacing()
        }
      }}
      role="application"
      aria-label="House plot, 48 by 48 tiles"
    >
      <rect className="plot-bg" x={0} y={0} width={PLOT_SIZE} height={PLOT_SIZE} />
      {lines}
      {below.map((r) => (
        <RoomGlyph key={`b${r.id}`} room={r} className="room-below" />
      ))}
      {rooms.map((r) => {
        const t = ROOM_BY_ID[r.type]
        const { w, h } = roomSize(t, r.rot)
        const cls = ['room', r.id === selectedId ? 'selected' : '', badRoomIds.has(r.id) ? 'bad' : ''].join(' ')
        const count = countByRoom.get(r.id) ?? 0
        return (
          <g key={r.id} onPointerDown={(e) => startDrag(e, 'room', r.id, r.x, r.y)} className="room-g">
            <RoomGlyph room={r} className={cls} />
            {r.stairs && (
              <g className="stairs" transform={`translate(${r.x + w / 2},${r.y + h / 2})`}>
                <circle r={1} />
                <path d="M0,-1 L0,0 L0.8,0.6" />
              </g>
            )}
            {count === 0 && (
              <text x={r.x + w / 2} y={r.y + (r.stairs || h < 6 ? 1.3 : h / 2)} className="room-label" textAnchor="middle" dominantBaseline="middle">
                {roomName(r).length > w * 1.6 ? roomName(r).slice(0, Math.max(3, Math.floor(w * 1.5))) + '…' : roomName(r)}
              </text>
            )}
            {count > 0 && (
              <text x={r.x + 0.3} y={r.y - 0.35} className="room-tag" dominantBaseline="auto">
                {roomName(r)} · {count}
              </text>
            )}
          </g>
        )
      })}
      {sortedPieces.map((p) => {
        const fp = sizeOf(p.name)
        const { w, h } = pieceSize(fp, p.rot)
        const sel = p.id === selectedPieceId
        const bad = badPieceIds.has(p.id)
        const cls = ['piece', fp.overlay ? 'overlay' : '', fp.wall ? 'wall' : '', sel ? 'selected' : '', bad ? 'bad' : ''].join(' ')
        const img = !brokenImg.has(p.name)
        const s = Math.min(w, h) * 0.9
        return (
          <g key={p.id} className="piece-g" onPointerDown={(e) => startDrag(e, 'piece', p.id, p.x, p.y)}>
            <title>{`${p.name} (${w}×${h})`}</title>
            <rect className={cls} x={p.x + 0.05} y={p.y + 0.05} width={w - 0.1} height={h - 0.1} rx={0.15} />
            {img ? (
              <image
                href={wikiImage(p.name)}
                x={p.x + (w - s) / 2}
                y={p.y + (h - s) / 2}
                width={s}
                height={s}
                preserveAspectRatio="xMidYMid meet"
                onError={() => setBrokenImg((b) => new Set(b).add(p.name))}
                style={{ pointerEvents: 'none' }}
              />
            ) : (
              <text x={p.x + w / 2} y={p.y + h / 2} className="piece-label" textAnchor="middle" dominantBaseline="middle">
                {initials(p.name)}
              </text>
            )}
            {p.rot !== 0 && <circle className="rot-dot" cx={p.x + 0.25} cy={p.y + 0.25} r={0.12} />}
          </g>
        )
      })}
      {ghost && <RoomGlyph room={ghost} className="room-ghost" />}
    </svg>
    <p className="grid-hint small muted">Wheel: zoom · Middle-drag, Shift-drag or Space-drag: pan · R: rotate · Arrows: move 1 tile</p>
    </div>
  )
}
