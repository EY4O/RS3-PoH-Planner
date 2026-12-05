import { useCallback, useEffect, useMemo, useState } from 'react'
import FurnitureBrowser from './components/FurnitureBrowser'
import Grid from './components/Grid'
import PiecePanel from './components/PiecePanel'
import RoomPanel from './components/RoomPanel'
import ShoppingListView from './components/ShoppingListView'
import { FLOOR_LEVELS, FLOOR_NAMES, FURNITURE_LIMITS, ROOM_LIMITS, ROOM_TYPES, limitForLevel } from './data/rooms'
import { useGameData } from './lib/data'
import { estimateFootprint, type Footprint } from './data/sizes'
import { findFreeSpot, pieceIssues, pieceRect, roomForRect, rotatePiecesWithRoom, type SizeOf } from './lib/pieces'
import {
  countsIn,
  decodePlan,
  emptyPlan,
  encodePlan,
  formatGp,
  newId,
  placementIssues,
  roomName,
  sanitizePlan,
  shoppingList,
  type Issue,
  type Piece,
  type PlacedRoom,
  type Plan,
  type Rotation,
} from './lib/plan'
import { doorsPath, shapePath } from './lib/shapes'
import './App.css'

const STORAGE_KEY = 'poh-plan-v1'


function loadPlan(): Plan {
  const hash = location.hash.match(/plan=([^&]+)/)
  if (hash) {
    const p = decodePlan(hash[1])
    if (p) return p
  }
  try {
    const p = sanitizePlan(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'))
    if (p) return p
  } catch {
    // ignore
  }
  return emptyPlan()
}

export default function App() {
  const { data, resync } = useGameData()
  const [plan, setPlan] = useState<Plan>(loadPlan)
  const [floor, setFloor] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null)
  const [placing, setPlacing] = useState<{ type: string; rot: Rotation } | null>(null)
  const [view, setView] = useState<'house' | 'list'>('house')
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plan))
  }, [plan])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(t)
  }, [toast])

  /** Footprint of a furniture piece: player size, then exact size, then estimate. */
  const sizeOf: SizeOf = useMemo(() => {
    return (name: string): Footprint => {
      const f = data.byName.get(name)
      const est = estimateFootprint(f ?? { name, category: '', subcategory: '' })
      const exact = data.sizes[name]
      const custom = plan.sizes[name]
      if (custom) return { ...est, w: custom[0], h: custom[1], source: 'custom' }
      if (exact) return { ...est, w: exact[0], h: exact[1], source: 'exact' }
      return est
    }
  }, [data.byName, data.sizes, plan.sizes])

  const select = (id: string | null) => {
    setSelectedId(id)
    setSelectedPieceId(null)
  }
  const selectPiece = (id: string | null) => {
    setSelectedPieceId(id)
    setSelectedId(null)
  }

  const updateRoom = useCallback((id: string, patch: Partial<PlacedRoom>) => {
    setPlan((p) => ({ ...p, rooms: p.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
  }, [])

  /** Move a room and the furniture in it. */
  const moveRoom = useCallback((id: string, x: number, y: number) => {
    setPlan((p) => {
      const room = p.rooms.find((r) => r.id === id)
      if (!room) return p
      const dx = x - room.x
      const dy = y - room.y
      return {
        ...p,
        rooms: p.rooms.map((r) => (r.id === id ? { ...r, x, y } : r)),
        pieces: p.pieces.map((q) => (q.roomId === id ? { ...q, x: q.x + dx, y: q.y + dy } : q)),
      }
    })
  }, [])

  const rotateRoom = useCallback(
    (id: string) => {
      setPlan((p) => {
        const room = p.rooms.find((r) => r.id === id)
        if (!room) return p
        return {
          ...p,
          rooms: p.rooms.map((r) => (r.id === id ? { ...r, rot: ((r.rot + 90) % 360) as Rotation } : r)),
          pieces: rotatePiecesWithRoom(p.pieces, room, sizeOf),
        }
      })
    },
    [sizeOf],
  )

  const deleteRoom = useCallback((id: string) => {
    setPlan((p) => ({ ...p, rooms: p.rooms.filter((r) => r.id !== id), pieces: p.pieces.filter((q) => q.roomId !== id) }))
    setSelectedId(null)
  }, [])

  const updatePiece = useCallback((id: string, patch: Partial<Piece>) => {
    setPlan((p) => ({ ...p, pieces: p.pieces.map((q) => (q.id === id ? { ...q, ...patch } : q)) }))
  }, [])

  /** After a piece moves, find the room that now holds it (or outdoors). */
  const settlePiece = useCallback(
    (id: string) => {
      setPlan((p) => {
        const q = p.pieces.find((x) => x.id === id)
        if (!q) return p
        const room = roomForRect(p, q.floor, pieceRect(q, sizeOf))
        const roomId = room?.id ?? null
        return roomId === q.roomId ? p : { ...p, pieces: p.pieces.map((x) => (x.id === id ? { ...x, roomId } : x)) }
      })
    },
    [sizeOf],
  )

  const deletePiece = useCallback((id: string) => {
    setPlan((p) => ({ ...p, pieces: p.pieces.filter((q) => q.id !== id) }))
    setSelectedPieceId(null)
  }, [])

  const selected = plan.rooms.find((r) => r.id === selectedId) ?? null
  const selectedPiece = plan.pieces.find((q) => q.id === selectedPieceId) ?? null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      if (e.key === 'Escape') {
        setPlacing(null)
        setSelectedId(null)
        setSelectedPieceId(null)
      } else if (e.key === 'r' || e.key === 'R') {
        if (placing) setPlacing({ ...placing, rot: ((placing.rot + 90) % 360) as Rotation })
        else if (selectedPiece) {
          updatePiece(selectedPiece.id, { rot: ((selectedPiece.rot + 90) % 360) as Rotation })
          settlePiece(selectedPiece.id)
        } else if (selected) rotateRoom(selected.id)
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedPiece) deletePiece(selectedPiece.id)
        else if (selected) deleteRoom(selected.id)
      } else if (e.key.startsWith('Arrow') && (selectedPiece || selected)) {
        e.preventDefault()
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
        const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
        if (selectedPiece) {
          updatePiece(selectedPiece.id, { x: selectedPiece.x + dx, y: selectedPiece.y + dy })
          settlePiece(selectedPiece.id)
        } else if (selected) moveRoom(selected.id, selected.x + dx, selected.y + dy)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placing, selected, selectedPiece, updatePiece, settlePiece, rotateRoom, deleteRoom, deletePiece, moveRoom])

  const issues: Issue[] = useMemo(() => [...placementIssues(plan), ...pieceIssues(plan, sizeOf)], [plan, sizeOf])
  const list = useMemo(() => shoppingList(plan, data.byName, data.prices), [plan, data.byName, data.prices])

  const levelIssues: Issue[] = useMemo(() => {
    const out: Issue[] = []
    const roomLimit = limitForLevel(ROOM_LIMITS, plan.level)
    const furnLimit = limitForLevel(FURNITURE_LIMITS, plan.level)
    if (list.roomCount > 25) out.push({ severity: 'error', message: `${list.roomCount} rooms. The game allows 25 rooms at most.` })
    else if (list.roomCount > roomLimit) out.push({ severity: 'warning', message: `${list.roomCount} rooms, but level ${plan.level} allows ${roomLimit}.` })
    if (list.furnitureCount > 500) out.push({ severity: 'error', message: `${list.furnitureCount} furniture pieces. The game allows 500 at most.` })
    else if (list.furnitureCount > furnLimit) out.push({ severity: 'warning', message: `${list.furnitureCount} furniture pieces, but level ${plan.level} allows ${furnLimit}.` })
    for (const f of [1, 2]) {
      if (plan.rooms.some((r) => r.floor === f) && plan.level < FLOOR_LEVELS[f]) {
        out.push({ severity: 'warning', message: `${FLOOR_NAMES[f]} needs level ${FLOOR_LEVELS[f]}.` })
      }
    }
    if (list.highestLevel > plan.level && Number.isFinite(list.highestLevel)) {
      const above = list.requirements.filter((r) => r.level > plan.level).length
      out.push({ severity: 'warning', message: `${above} thing(s) need a level above ${plan.level}. Highest: ${list.highestLevel} (${list.requirements[0]?.reason}).` })
    }
    return out
  }, [plan, list])

  const allIssues = [...issues, ...levelIssues]
  const badRoomIds = new Set(issues.filter((i) => i.severity === 'error' && i.roomId).map((i) => i.roomId!))
  const badPieceIds = new Set(issues.filter((i) => i.severity === 'error' && i.pieceId).map((i) => i.pieceId!))

  const place = (x: number, y: number) => {
    if (!placing) return
    const r: PlacedRoom = { id: newId(), type: placing.type, floor, x, y, rot: placing.rot, stairs: false, floorStyle: 'wood' }
    setPlan((p) => ({ ...p, rooms: [...p.rooms, r] }))
    setSelectedId(r.id)
  }

  /** Add pieces of one furniture to a room (or outdoors), each in the first free space. */
  const addPieces = (name: string, room: PlacedRoom | null, n: number) => {
    let next = plan
    let full = false
    let lastId: string | null = null
    for (let i = 0; i < n; i++) {
      const spot = findFreeSpot(next, room, name, sizeOf)
      if (!spot) full = true
      const base = room ? { x: room.x, y: room.y } : { x: 0, y: 0 }
      const q: Piece = { id: newId(), name, floor: room?.floor ?? 0, x: spot?.x ?? base.x, y: spot?.y ?? base.y, rot: spot?.rot ?? 0, roomId: room?.id ?? null }
      next = { ...next, pieces: [...next.pieces, q] }
      lastId = q.id
    }
    setPlan(next)
    if (full) setToast(`No free space for ${name}. It is in the corner: drag it or make space.`)
    return lastId
  }

  /** Set how many pieces of one furniture are in the selected room. */
  const setFurniture = (name: string, count: number) => {
    if (!selected) return
    const n = Math.max(0, Math.min(500, Math.floor(count) || 0))
    const mine = plan.pieces.filter((q) => q.roomId === selected.id && q.name === name)
    if (n > mine.length) addPieces(name, selected, n - mine.length)
    else if (n < mine.length) {
      const drop = new Set(mine.slice(n).map((q) => q.id))
      setPlan((p) => ({ ...p, pieces: p.pieces.filter((q) => !drop.has(q.id)) }))
    }
  }

  const duplicate = () => {
    if (!selected) return
    const r = { ...selected, id: newId(), x: selected.x + 2, y: selected.y + 2 }
    const copies = plan.pieces.filter((q) => q.roomId === selected.id).map((q) => ({ ...q, id: newId(), x: q.x + 2, y: q.y + 2, roomId: r.id }))
    setPlan((p) => ({ ...p, rooms: [...p.rooms, r], pieces: [...p.pieces, ...copies] }))
    setSelectedId(r.id)
  }

  const duplicatePiece = () => {
    if (!selectedPiece) return
    const room = plan.rooms.find((r) => r.id === selectedPiece.roomId) ?? null
    const id = addPieces(selectedPiece.name, room, 1)
    if (id) selectPiece(id)
  }

  const setSize = (name: string, size: [number, number] | null) => {
    setPlan((p) => {
      const sizes = { ...p.sizes }
      if (size) sizes[name] = size
      else delete sizes[name]
      return { ...p, sizes }
    })
  }

  const share = async () => {
    const url = `${location.origin}${location.pathname}#plan=${encodePlan(plan)}`
    try {
      await navigator.clipboard.writeText(url)
      setToast('Share link copied.')
    } catch {
      prompt('Copy this link:', url)
    }
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${plan.name.replace(/[^\w-]+/g, '_') || 'house'}.poh.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importJson = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      try {
        const p = sanitizePlan(JSON.parse(await file.text()))
        if (!p) throw new Error()
        setPlan(p)
        select(null)
        setToast('Plan loaded.')
      } catch {
        setToast('This file is not a valid plan.')
      }
    }
    input.click()
  }

  const reset = () => {
    if (confirm('Delete all rooms and furniture in this plan?')) {
      setPlan({ ...emptyPlan(), level: plan.level, sizes: plan.sizes })
      select(null)
      history.replaceState(null, '', location.pathname)
    }
  }

  const priceDate = data.priceUpdated ? new Date(data.priceUpdated * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'
  const sourceText = (s: string) => ({ live: 'live from wiki', cache: 'saved in browser', stored: 'stored copy', loading: 'loading' })[s] ?? s
  const floorRooms = plan.rooms.filter((r) => r.floor === floor)
  const belowRooms = floor > 0 ? plan.rooms.filter((r) => r.floor === floor - 1) : []
  const floorPieces = plan.pieces.filter((q) => q.floor === floor)
  const outdoorCounts = countsIn(plan, null)

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="logo">⌂</span>
          <div>
            <h1>RS3 House Planner</h1>
            <input className="plan-name" value={plan.name} onChange={(e) => setPlan({ ...plan, name: e.target.value })} aria-label="Plan name" />
          </div>
        </div>
        <label className="level">
          Construction level
          <input type="number" min={1} max={120} value={plan.level} onChange={(e) => setPlan({ ...plan, level: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })} />
        </label>
        <div className="summary">
          <span className="gold">{formatGp(list.totalGold)} gp</span>
          <span className="muted small">
            {list.roomCount} rooms · {list.furnitureCount} furniture · level {Number.isFinite(list.highestLevel) ? list.highestLevel : '—'}
          </span>
        </div>
        <nav className="actions">
          <button onClick={share}>Share link</button>
          <button onClick={exportJson}>Export</button>
          <button onClick={importJson}>Import</button>
          <button className="danger" onClick={reset}>
            New
          </button>
        </nav>
      </header>

      <div className={`sync ${data.error ? 'sync-error' : ''}`}>
        <span>
          {data.syncing ? '⟳ Syncing with the RuneScape Wiki… ' : ''}
          Furniture: <b>{data.furniture.length}</b> items ({sourceText(data.furnitureSource)}) · GE prices: {sourceText(data.priceSource)}, {priceDate}
          {data.sample && !data.syncing ? ' · Only sample data is stored. Connect to the internet to get all furniture.' : ''}
        </span>
        {data.error && <span> {data.error}</span>}
        <button className="link" onClick={resync} disabled={data.syncing}>
          Sync now
        </button>
      </div>

      <div className="tabs">
        <button className={view === 'house' ? 'active' : ''} onClick={() => setView('house')}>
          House
        </button>
        <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>
          Shopping list
        </button>
      </div>

      {view === 'house' ? (
        <main className="layout">
          <aside className="panel palette">
            <h3>Rooms</h3>
            <p className="muted small">Pick a room, then click the plot. R rotates. Esc or right-click stops.</p>
            <ul className="room-types">
              {ROOM_TYPES.map((t) => {
                const active = placing?.type === t.id
                const m = Math.max(t.w, t.h)
                return (
                  <li key={t.id}>
                    <button
                      className={`room-type ${active ? 'active' : ''} ${t.level > plan.level ? 'too-high' : ''}`}
                      title={`${t.name}: ${t.w}×${t.h} tiles, ${t.usable} usable, ${t.doors.length} doorways`}
                      onClick={() => {
                        setPlacing(active ? null : { type: t.id, rot: 0 })
                        select(null)
                      }}
                    >
                      <span className="room-preview">
                        <svg viewBox={`-1 -1 ${m + 2} ${m + 2}`} aria-hidden>
                          <g transform={`translate(${(m - t.w) / 2},${(m - t.h) / 2})`}>
                            <path className="preview-shape" d={shapePath(t.shape, t.w, t.h)} />
                            <path className="preview-doors" d={doorsPath(t.doors)} />
                          </g>
                        </svg>
                      </span>
                      <span className="room-type-name">
                        {t.name}
                        <span className="lvl">Lvl {t.level}</span>
                      </span>
                      <span className="room-type-price">{formatGp(t.price)} gp</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </aside>

          <section className="board">
            <div className="floor-tabs">
              {FLOOR_NAMES.map((n, i) => (
                <button key={n} className={floor === i ? 'active' : ''} onClick={() => { setFloor(i); select(null) }}>
                  {n}
                  <span className="muted small"> ({plan.rooms.filter((r) => r.floor === i).length})</span>
                  {plan.level < FLOOR_LEVELS[i] && <span className="tag">lvl {FLOOR_LEVELS[i]}</span>}
                </button>
              ))}
            </div>
            <Grid
              rooms={floorRooms}
              below={belowRooms}
              pieces={floorPieces}
              sizeOf={sizeOf}
              selectedId={selectedId}
              selectedPieceId={selectedPieceId}
              placing={placing}
              badRoomIds={badRoomIds}
              badPieceIds={badPieceIds}
              onPlace={place}
              onSelect={select}
              onSelectPiece={selectPiece}
              onMove={moveRoom}
              onMovePiece={(id, x, y) => updatePiece(id, { x, y })}
              onDragEnd={() => selectedPieceId && settlePiece(selectedPieceId)}
              onCancelPlacing={() => setPlacing(null)}
            />
            {allIssues.length > 0 && (
              <ul className="issues">
                {allIssues.map((i, k) => (
                  <li key={k} className={i.severity}>
                    {i.severity === 'error' ? '⛔' : '⚠'} {i.message}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside className="side">
            {selectedPiece ? (
              <PiecePanel
                piece={selectedPiece}
                room={plan.rooms.find((r) => r.id === selectedPiece.roomId) ?? null}
                furniture={data.byName.get(selectedPiece.name)}
                footprint={sizeOf(selectedPiece.name)}
                prices={data.prices}
                sameCount={plan.pieces.filter((q) => q.name === selectedPiece.name).length}
                onRotate={() => {
                  updatePiece(selectedPiece.id, { rot: ((selectedPiece.rot + 90) % 360) as Rotation })
                  settlePiece(selectedPiece.id)
                }}
                onDelete={() => deletePiece(selectedPiece.id)}
                onDuplicate={duplicatePiece}
                onSelectRoom={() => select(selectedPiece.roomId)}
                onSetSize={(size) => setSize(selectedPiece.name, size)}
              />
            ) : selected ? (
              <RoomPanel
                room={selected}
                counts={countsIn(plan, selected.id)}
                onSelectPiece={(name) => {
                  const q = plan.pieces.find((x) => x.roomId === selected.id && x.name === name)
                  if (q) selectPiece(q.id)
                }}
                furniture={data.furniture}
                byName={data.byName}
                prices={data.prices}
                level={plan.level}
                onChange={(patch) => updateRoom(selected.id, patch)}
                onSetFurniture={setFurniture}
                onDelete={() => deleteRoom(selected.id)}
                onDuplicate={duplicate}
              />
            ) : (
              <div className="panel">
                <h3>Furniture list</h3>
                {floorRooms.length > 0 ? (
                  <>
                    <p className="small">To add furniture, select a room:</p>
                    <div className="row wrap">
                      {floorRooms.map((r) => (
                        <button key={r.id} onClick={() => select(r.id)}>
                          {roomName(r)}
                          <span className="muted small"> ({plan.pieces.filter((q) => q.roomId === r.id).length})</span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="small">Place a room on the plot first. Then select it to add furniture to it.</p>
                )}
                {floor === 0 && (
                  <p className="small muted">
                    Or use “+” to put a piece outdoors in the garden (ground floor only)
                    {Object.keys(outdoorCounts).length > 0 ? `. Outdoors now: ${Object.values(outdoorCounts).reduce((a, b) => a + b, 0)} pieces.` : '.'}
                  </p>
                )}
                <FurnitureBrowser
                  furniture={data.furniture}
                  prices={data.prices}
                  level={plan.level}
                  tall
                  onAdd={
                    floor === 0
                      ? (name) => {
                          const id = addPieces(name, null, 1)
                          if (id) selectPiece(id)
                        }
                      : undefined
                  }
                />
                <details className="small help">
                  <summary>How to use</summary>
                  <ol>
                    <li>Set your Construction level at the top.</li>
                    <li>Pick a room on the left and click the plot to place it. Drag a room to move it. R rotates.</li>
                    <li>Click a room to add furniture, stairs and a floor style.</li>
                    <li>Drag furniture to move it. Select it and press R to rotate, arrow keys to move one tile, Delete to remove.</li>
                    <li>Open “Shopping list” to see all materials, GE costs and the total gold.</li>
                  </ol>
                  <p className="muted">The plot is 48×48 tiles. Separate rooms must be at least 2 tiles apart. Stairs double the room cost and make the floor above.</p>
                </details>
              </div>
            )}
          </aside>
        </main>
      ) : (
        <main className="list-view">
          <ShoppingListView list={list} plan={plan} byName={data.byName} prices={data.prices} level={plan.level} priceDate={priceDate} />
        </main>
      )}

      <footer className="foot small muted">
        Data and prices from the{' '}
        <a href="https://runescape.wiki/" target="_blank" rel="noreferrer">
          RuneScape Wiki
        </a>{' '}
        (
        <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noreferrer">
          CC BY-NC-SA 3.0
        </a>
        ). Not made by or connected to Jagex. RuneScape is a trademark of Jagex Ltd.
      </footer>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
