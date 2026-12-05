import { useCallback, useEffect, useMemo, useState } from 'react'
import FurnitureBrowser from './components/FurnitureBrowser'
import Grid from './components/Grid'
import RoomPanel from './components/RoomPanel'
import ShoppingListView from './components/ShoppingListView'
import { FLOOR_LEVELS, FLOOR_NAMES, FURNITURE_LIMITS, ROOM_LIMITS, ROOM_TYPES, limitForLevel } from './data/rooms'
import { useGameData } from './lib/data'
import {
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

  const updateRoom = useCallback((id: string, patch: Partial<PlacedRoom>) => {
    setPlan((p) => ({ ...p, rooms: p.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
  }, [])

  const deleteRoom = useCallback((id: string) => {
    setPlan((p) => ({ ...p, rooms: p.rooms.filter((r) => r.id !== id) }))
    setSelectedId(null)
  }, [])

  const selected = plan.rooms.find((r) => r.id === selectedId) ?? null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      if (e.key === 'Escape') {
        setPlacing(null)
        setSelectedId(null)
      } else if (e.key === 'r' || e.key === 'R') {
        if (placing) setPlacing({ ...placing, rot: ((placing.rot + 90) % 360) as Rotation })
        else if (selected) updateRoom(selected.id, { rot: ((selected.rot + 90) % 360) as Rotation })
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        deleteRoom(selected.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placing, selected, updateRoom, deleteRoom])

  const issues: Issue[] = useMemo(() => placementIssues(plan), [plan])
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

  const place = (x: number, y: number) => {
    if (!placing) return
    const r: PlacedRoom = { id: newId(), type: placing.type, floor, x, y, rot: placing.rot, stairs: false, floorStyle: 'wood', furniture: {} }
    setPlan((p) => ({ ...p, rooms: [...p.rooms, r] }))
    setSelectedId(r.id)
  }

  const setFurniture = (name: string, count: number) => {
    if (!selected) return
    const n = Math.max(0, Math.min(500, Math.floor(count) || 0))
    const furniture = { ...selected.furniture }
    if (n === 0) delete furniture[name]
    else furniture[name] = n
    updateRoom(selected.id, { furniture })
  }

  const duplicate = () => {
    if (!selected) return
    const r = { ...selected, id: newId(), x: selected.x + 2, y: selected.y + 2, furniture: { ...selected.furniture } }
    setPlan((p) => ({ ...p, rooms: [...p.rooms, r] }))
    setSelectedId(r.id)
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
        setSelectedId(null)
        setToast('Plan loaded.')
      } catch {
        setToast('This file is not a valid plan.')
      }
    }
    input.click()
  }

  const reset = () => {
    if (confirm('Delete all rooms and furniture in this plan?')) {
      setPlan({ ...emptyPlan(), level: plan.level })
      setSelectedId(null)
      history.replaceState(null, '', location.pathname)
    }
  }

  const priceDate = data.priceUpdated ? new Date(data.priceUpdated * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'
  const sourceText = (s: string) => ({ live: 'live from wiki', cache: 'saved in browser', stored: 'stored copy', loading: 'loading' })[s] ?? s
  const floorRooms = plan.rooms.filter((r) => r.floor === floor)
  const belowRooms = floor > 0 ? plan.rooms.filter((r) => r.floor === floor - 1) : []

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
                        setSelectedId(null)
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
                <button key={n} className={floor === i ? 'active' : ''} onClick={() => { setFloor(i); setSelectedId(null) }}>
                  {n}
                  <span className="muted small"> ({plan.rooms.filter((r) => r.floor === i).length})</span>
                  {plan.level < FLOOR_LEVELS[i] && <span className="tag">lvl {FLOOR_LEVELS[i]}</span>}
                </button>
              ))}
            </div>
            <Grid
              rooms={floorRooms}
              below={belowRooms}
              selectedId={selectedId}
              placing={placing}
              badRoomIds={badRoomIds}
              onPlace={place}
              onSelect={setSelectedId}
              onMove={(id, x, y) => updateRoom(id, { x, y })}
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
            {selected ? (
              <RoomPanel
                room={selected}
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
                        <button key={r.id} onClick={() => setSelectedId(r.id)}>
                          {roomName(r)}
                          <span className="muted small"> ({Object.values(r.furniture).reduce((a, b) => a + b, 0)})</span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="small">Place a room on the plot first. Then select it to add furniture to it.</p>
                )}
                <FurnitureBrowser furniture={data.furniture} prices={data.prices} level={plan.level} tall />
                <details className="small help">
                  <summary>How to use</summary>
                  <ol>
                    <li>Set your Construction level at the top.</li>
                    <li>Pick a room on the left and click the plot to place it. Drag a room to move it. R rotates.</li>
                    <li>Click a room to add furniture, stairs and a floor style.</li>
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
