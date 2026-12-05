import { memo, useMemo, useState } from 'react'
import { ROOM_TYPES } from '../data/rooms'
import { wikiUrl, type Furniture } from '../data/wiki'
import { formatGp, pieceCost, shortGp } from '../lib/plan'
import { shapePath } from '../lib/shapes'
import { DRAG_TYPE, type Placing } from '../lib/camera'

interface Props {
  tab: 'rooms' | 'furniture'
  onTab: (t: 'rooms' | 'furniture') => void
  furniture: Furniture[]
  prices: Record<string, number>
  level: number
  placing: Placing
  roomsFull: boolean
  furnitureFull: boolean
  /** Name of the selected room, when "+" adds to it. */
  targetRoom: string | null
  onPickRoom: (type: string) => void
  onPickPiece: (name: string) => void
  onAddToRoom: (name: string) => void
}

export const RoomIcon = memo(function RoomIcon({ type }: { type: string }) {
  const t = ROOM_TYPES.find((r) => r.id === type)!
  const m = Math.max(t.w, t.h)
  return (
    <svg className="room-icon" viewBox={`-1 -1 ${m + 2} ${m + 2}`} aria-hidden>
      <g transform={`translate(${(m - t.w) / 2},${(m - t.h) / 2})`}>
        <path className="preview-shape" d={shapePath(t.shape, t.w, t.h)} />
        <path className="preview-doors" d={t.doors.map(([x, y, o]) => (o === 'h' ? `M${x - 1},${y} H${x + 1}` : `M${x},${y - 1} V${y + 1}`)).join(' ')} />
      </g>
    </svg>
  )
})

export default function Catalog(props: Props) {
  const { tab, onTab, furniture, prices, level, placing } = props
  return (
    <aside className="catalog">
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === 'rooms'} className={tab === 'rooms' ? 'on' : ''} onClick={() => onTab('rooms')}>
          Rooms
        </button>
        <button role="tab" aria-selected={tab === 'furniture'} className={tab === 'furniture' ? 'on' : ''} onClick={() => onTab('furniture')}>
          Furniture
        </button>
      </div>
      {tab === 'rooms' ? (
        <div className="catalog-body">
          {props.roomsFull && <p className="limit-note">You are at your room limit. Raise your level or remove a room.</p>}
          <p className="hint">Click a room, then click the plot. Or drag it onto the plot. R turns it.</p>
          <ul className="room-cards">
            {ROOM_TYPES.map((t) => {
              const locked = t.level > level
              const active = placing?.kind === 'room' && placing.type === t.id
              return (
                <li key={t.id}>
                  <button
                    className={`room-card ${active ? 'on' : ''} ${locked ? 'locked' : ''}`}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, `room:${t.id}`)}
                    onClick={() => props.onPickRoom(t.id)}
                    title={`${t.name}: ${t.w}×${t.h} tiles, ${t.usable} usable, ${t.doors.length} doorways${locked ? `. Needs level ${t.level}.` : ''}`}
                  >
                    <RoomIcon type={t.id} />
                    <span className="room-card-name">{t.name}</span>
                    <span className={`lvl ${locked ? 'locked' : ''}`}>Lvl {t.level}</span>
                    <span className="gp">{formatGp(t.price)} gp</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : (
        <FurnitureList {...props} furniture={furniture} prices={prices} level={level} />
      )}
    </aside>
  )
}

function FurnitureList({ furniture, prices, level, placing, furnitureFull, targetRoom, onPickPiece, onAddToRoom }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [myLevel, setMyLevel] = useState(false)
  const [plans, setPlans] = useState<'all' | 'no-plans' | 'plans'>('all')
  const categories = useMemo(() => [...new Set(furniture.map((f) => f.category))].sort(), [furniture])
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return furniture
      .filter((f) => (!category || f.category === category) && (!myLevel || (f.level ?? 0) <= level))
      .filter((f) => plans === 'all' || (plans === 'plans' ? !!f.plans : !f.plans))
      .filter((f) => !q || f.name.toLowerCase().includes(q) || f.subcategory.toLowerCase().includes(q) || f.materials.some((m) => m.name.toLowerCase().includes(q)))
  }, [furniture, query, category, myLevel, plans, level])
  const shown = matches.slice(0, 150)
  return (
    <div className="catalog-body furniture">
      <div className="filters">
        <input type="search" placeholder={`Search ${furniture.length} items or a material`} value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search furniture" />
        <div className="row">
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select value={plans} onChange={(e) => setPlans(e.target.value as typeof plans)} aria-label="Plans filter">
            <option value="all">Any plans</option>
            <option value="no-plans">No plans</option>
            <option value="plans">Needs plans</option>
          </select>
        </div>
        <label className="check">
          <input type="checkbox" checked={myLevel} onChange={(e) => setMyLevel(e.target.checked)} />
          Only what I can build at level {level}
        </label>
      </div>
      {furnitureFull && <p className="limit-note">You are at your furniture limit. Raise your level or remove a piece.</p>}
      <p className="hint">
        Click an item, then click the plot. Or drag it onto the plot.
        {targetRoom ? ` “+” adds it to ${targetRoom}.` : ''}
      </p>
      <ul className="furn-cards">
        {shown.map((f) => {
          const c = pieceCost(f, prices)
          const locked = (f.level ?? 0) > level
          const active = placing?.kind === 'piece' && placing.name === f.name
          return (
            <li key={f.name} className={`furn-card ${locked ? 'locked' : ''} ${active ? 'on' : ''}`} draggable onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, `piece:${f.name}`)}>
              <button className="furn-pick" onClick={() => onPickPiece(f.name)} title={f.materials.map((m) => `${m.qty}× ${m.name}`).join(', ') || 'No recipe on the wiki'}>
                <span className="furn-name">
                  {f.name}
                  {f.plans && <span className="tag plans">plans</span>}
                </span>
                <span className="furn-meta">
                  <span className={`lvl ${locked ? 'locked' : ''}`}>Lvl {f.level ?? '?'}</span> {f.subcategory || f.category}
                </span>
              </button>
              <span className="gp">
                {shortGp(c.gp)}
                {c.complete ? '' : '+'}
              </span>
              <a className="wiki" href={wikiUrl(f.name)} target="_blank" rel="noreferrer" title="Open on the wiki" aria-label={`${f.name} on the wiki`}>
                ↗
              </a>
              {targetRoom && (
                <button className="add" onClick={() => onAddToRoom(f.name)} aria-label={`Add ${f.name} to ${targetRoom}`} title={`Add to ${targetRoom}`}>
                  +
                </button>
              )}
            </li>
          )
        })}
        {matches.length > shown.length && <li className="hint">Showing {shown.length} of {matches.length}. Search to find more.</li>}
        {matches.length === 0 && <li className="hint">No furniture matches.</li>}
      </ul>
    </div>
  )
}
