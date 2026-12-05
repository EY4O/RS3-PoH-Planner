import { useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { PLOT_SIZE, ROOM_BY_ID } from '../data/rooms'
import { roomName, roomSize, type PlacedRoom, type Rotation } from '../lib/plan'
import { doorsPath, shapePath } from '../lib/shapes'

interface Props {
  rooms: PlacedRoom[]
  below: PlacedRoom[]
  selectedId: string | null
  placing: { type: string; rot: Rotation } | null
  badRoomIds: Set<string>
  onPlace: (x: number, y: number) => void
  onSelect: (id: string | null) => void
  onMove: (id: string, x: number, y: number) => void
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

export default function Grid({ rooms, below, selectedId, placing, badRoomIds, onPlace, onSelect, onMove, onCancelPlacing }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null)

  const toTile = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }

  const ghostAt = (pos: { x: number; y: number } | null) => {
    if (!placing || !pos) return null
    const t = ROOM_BY_ID[placing.type]
    const { w, h } = roomSize(t, placing.rot)
    return { type: placing.type, rot: placing.rot, x: Math.round(pos.x - w / 2), y: Math.round(pos.y - h / 2) }
  }
  const ghost = ghostAt(hover)

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    const p = toTile(e)
    setHover(p)
    const d = drag.current
    if (d) {
      const x = Math.round(p.x - d.dx)
      const y = Math.round(p.y - d.dy)
      const r = rooms.find((r) => r.id === d.id)
      if (r && (r.x !== x || r.y !== y)) {
        d.moved = true
        onMove(d.id, x, y)
      }
    }
  }

  const onBackgroundDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return
    const g = ghostAt(toTile(e))
    if (placing && g) {
      onPlace(g.x, g.y)
    } else if (e.target === e.currentTarget || (e.target as Element).classList.contains('plot-bg')) {
      onSelect(null)
    }
  }

  const onRoomDown = (e: RPointerEvent, r: PlacedRoom) => {
    if (placing) return
    e.stopPropagation()
    onSelect(r.id)
    const p = toTile(e)
    drag.current = { id: r.id, dx: p.x - r.x, dy: p.y - r.y, moved: false }
    svgRef.current?.setPointerCapture(e.pointerId)
  }

  const endDrag = () => {
    drag.current = null
  }

  const lines = []
  for (let i = 0; i <= PLOT_SIZE; i++) {
    const major = i % 8 === 0
    lines.push(<line key={`v${i}`} x1={i} y1={0} x2={i} y2={PLOT_SIZE} className={major ? 'grid-major' : 'grid-minor'} />)
    lines.push(<line key={`h${i}`} x1={0} y1={i} x2={PLOT_SIZE} y2={i} className={major ? 'grid-major' : 'grid-minor'} />)
  }

  return (
    <svg
      ref={svgRef}
      className={`grid ${placing ? 'is-placing' : ''}`}
      viewBox={`-1 -1 ${PLOT_SIZE + 2} ${PLOT_SIZE + 2}`}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHover(null)}
      onPointerDown={onBackgroundDown}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onContextMenu={(e) => {
        if (placing) {
          e.preventDefault()
          onCancelPlacing()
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
        const count = Object.values(r.furniture).reduce((a, b) => a + b, 0)
        return (
          <g key={r.id} onPointerDown={(e) => onRoomDown(e, r)} className="room-g">
            <RoomGlyph room={r} className={cls} />
            {r.stairs && (
              <g className="stairs" transform={`translate(${r.x + w / 2},${r.y + h / 2})`}>
                <circle r={1} />
                <path d="M0,-1 L0,0 L0.8,0.6" />
              </g>
            )}
            <text x={r.x + w / 2} y={r.y + (r.stairs || h < 6 ? 1.3 : h / 2 - 0.6)} className="room-label" textAnchor="middle" dominantBaseline="middle">
              {roomName(r).length > w * 1.6 ? roomName(r).slice(0, Math.max(3, Math.floor(w * 1.5))) + '…' : roomName(r)}
            </text>
            {count > 0 && (
              <text x={r.x + w / 2} y={r.y + (r.stairs || h < 6 ? h - 0.9 : h / 2 + 0.8)} className="room-sub" textAnchor="middle" dominantBaseline="middle">
                {count} furn.
              </text>
            )}
          </g>
        )
      })}
      {ghost && <RoomGlyph room={ghost} className="room-ghost" />}
    </svg>
  )
}
