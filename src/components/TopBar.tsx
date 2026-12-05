import { useEffect, useRef, useState } from 'react'
import { FLOOR_LEVELS, FURNITURE_LIMITS, MAX_LEVEL, ROOM_LIMITS, limitForLevel } from '../data/rooms'
import { TEMPLATES } from '../data/templates'
import type { GameData } from '../lib/data'
import type { SavedPlan } from '../lib/library'

interface Props {
  name: string
  level: number
  rooms: number
  pieces: number
  floorsUsed: number
  plans: SavedPlan[]
  currentId: string
  data: GameData
  onName: (s: string) => void
  onLevel: (n: number) => void
  onSwitchPlan: (id: string) => void
  onNewPlan: (template: string | null) => void
  onDuplicatePlan: () => void
  onDeletePlan: () => void
  onImport: () => void
  onExport: () => void
  onShare: () => void
  onHelp: () => void
  onSettings: () => void
  onResync: () => void
}

/** Next level that raises a limit, or null at the top. */
function nextStep(limits: [number, number][], level: number): [number, number] | null {
  return limits.find(([, lvl]) => lvl > level) ?? null
}

function Counter({ label, n, limits, level, max }: { label: string; n: number; limits: [number, number][]; level: number; max: number }) {
  const cap = limitForLevel(limits, level)
  const next = nextStep(limits, level)
  const state = n > cap ? 'over' : n >= cap * 0.9 ? 'near' : ''
  const title = n > max ? `The game allows ${max} at most.` : next ? `Level ${next[1]} raises the limit to ${next[0]}.` : 'This is the highest limit.'
  return (
    <div className={`counter ${state}`} title={title}>
      <span className="counter-label">{label}</span>
      <span className="counter-value">
        {n}
        <span className="muted">/{cap}</span>
      </span>
      <span className="counter-bar">
        <span style={{ width: `${Math.min(100, (n / Math.max(1, cap)) * 100)}%` }} />
      </span>
    </div>
  )
}

export default function TopBar(p: Props) {
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    const close = (e: Event) => ref.current && e.target instanceof Node && !ref.current.contains(e.target) && setMenu(false)
    window.addEventListener('pointerdown', close, true)
    return () => window.removeEventListener('pointerdown', close, true)
  }, [menu])
  const floorsAllowed = FLOOR_LEVELS.filter((l) => p.level >= l).length
  const nextFloor = FLOOR_LEVELS.find((l) => l > p.level)
  const d = p.data
  const syncText = d.syncing ? 'Syncing with the wiki…' : d.error ? d.error : `${d.furniture.length} furniture · prices ${d.priceSource === 'live' ? 'live' : d.priceSource === 'cache' ? 'saved' : 'stored'}`
  const act = (fn: () => void) => () => {
    setMenu(false)
    fn()
  }
  return (
    <header className="topbar">
      <div className="brand" title="RS3 House Planner">
        <span className="logo">⌂</span>
        <span className="brand-name">House Planner</span>
      </div>
      <div className="plans" ref={ref}>
        <input className="plan-name" value={p.name} onChange={(e) => p.onName(e.target.value)} aria-label="Plan name" />
        <button className="icon" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="My plans" title="My plans">
          ▾
        </button>
        {menu && (
          <div className="dropdown" role="menu">
            <div className="dd-label">My plans</div>
            {p.plans.map((s) => (
              <button key={s.id} className={s.id === p.currentId ? 'on' : ''} onClick={act(() => p.onSwitchPlan(s.id))}>
                <span>{s.plan.name || 'Untitled'}</span>
                <span className="muted small">
                  {s.plan.rooms.length} rooms · {new Date(s.updated).toLocaleDateString()}
                </span>
              </button>
            ))}
            <hr />
            <button onClick={act(() => p.onNewPlan(null))}>+ New plan (one room and the portal)</button>
            <div className="dd-label">Start from a template</div>
            {TEMPLATES.map((t) => (
              <button key={t.id} onClick={act(() => p.onNewPlan(t.id))} title={t.about}>
                <span>{t.name}</span>
                <span className="muted small">level {t.level}</span>
              </button>
            ))}
            <hr />
            <button onClick={act(p.onDuplicatePlan)}>Duplicate this plan</button>
            <button onClick={act(p.onImport)}>Import a file…</button>
            <button onClick={act(p.onExport)}>Export to a file</button>
            <button className="danger" onClick={act(p.onDeletePlan)}>
              Delete this plan
            </button>
          </div>
        )}
      </div>
      <label className="level-input" title="Your Construction level">
        <span>Level</span>
        <input type="number" min={1} max={MAX_LEVEL} value={p.level} onChange={(e) => p.onLevel(Math.max(1, Math.min(MAX_LEVEL, Number(e.target.value) || 1)))} />
      </label>
      <div className="counters">
        <Counter label="Rooms" n={p.rooms} limits={ROOM_LIMITS} level={p.level} max={25} />
        <Counter label="Furniture" n={p.pieces} limits={FURNITURE_LIMITS} level={p.level} max={500} />
        <div className={`counter ${p.floorsUsed > floorsAllowed ? 'over' : ''}`} title={nextFloor ? `Level ${nextFloor} gives one more floor.` : 'All 3 floors are open.'}>
          <span className="counter-label">Floors</span>
          <span className="counter-value">
            {p.floorsUsed}
            <span className="muted">/{floorsAllowed}</span>
          </span>
        </div>
      </div>
      <div className="spacer" />
      <button className={`sync-dot ${d.syncing ? 'busy' : d.error ? 'err' : 'ok'}`} onClick={p.onResync} disabled={d.syncing} title={`${syncText}. Click to sync now.`}>
        <span className="dot" />
        <span className="sync-text">{d.syncing ? 'Syncing' : d.error ? 'Offline' : 'Wiki data'}</span>
      </button>
      <button onClick={p.onShare} title="Copy a link to this plan">
        Share
      </button>
      <button className="icon" onClick={p.onSettings} title="Settings and themes" aria-label="Settings">
        ⚙
      </button>
      <button className="icon" onClick={p.onHelp} title="Help (?)" aria-label="Help">
        ?
      </button>
    </header>
  )
}
