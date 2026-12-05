import { useMemo, useState } from 'react'
import { FLOOR_NAMES, FLOOR_STYLES, ROOM_BY_ID } from '../data/rooms'
import { wikiUrl, type Furniture } from '../data/wiki'
import { formatGp, pieceCost, shortGp, type PlacedRoom, type Rotation } from '../lib/plan'

interface Props {
  room: PlacedRoom
  furniture: Furniture[]
  byName: Map<string, Furniture>
  prices: Record<string, number>
  level: number
  onChange: (patch: Partial<PlacedRoom>) => void
  onSetFurniture: (name: string, count: number) => void
  onDelete: () => void
  onDuplicate: () => void
}

export default function RoomPanel({ room, furniture, byName, prices, level, onChange, onSetFurniture, onDelete, onDuplicate }: Props) {
  const t = ROOM_BY_ID[room.type]
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [hideHigh, setHideHigh] = useState(false)

  const categories = useMemo(() => [...new Set(furniture.map((f) => f.category))].sort(), [furniture])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return furniture
      .filter((f) => (!category || f.category === category) && (!hideHigh || (f.level ?? 0) <= level))
      .filter((f) => !q || f.name.toLowerCase().includes(q) || f.subcategory.toLowerCase().includes(q))
      .slice(0, 150)
  }, [furniture, query, category, hideHigh, level])

  const entries = Object.entries(room.furniture).filter(([, n]) => n > 0)
  const roomCost = t.price * (room.stairs ? 2 : 1)

  return (
    <div className="panel room-panel">
      <div className="panel-head">
        <input
          className="room-name-input"
          value={room.label ?? ''}
          placeholder={t.name}
          aria-label="Room name"
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <span className="muted">
          {t.name} · {FLOOR_NAMES[room.floor]}
        </span>
      </div>

      <div className="room-facts">
        <span>
          Cost <b>{formatGp(roomCost)}</b> gp
        </span>
        <span>
          Level <b>{t.level}</b>
        </span>
        <span>
          Space {t.usable} tiles
        </span>
        <span>
          Doorways {t.doorways}
        </span>
      </div>

      <div className="row wrap">
        <button onClick={() => onChange({ rot: (((room.rot + 90) % 360) as Rotation) })} title="Rotate (R)">
          ⟳ Rotate
        </button>
        <label className="check" title="Stairs double the room cost">
          <input type="checkbox" checked={room.stairs} disabled={room.floor === 2} onChange={(e) => onChange({ stairs: e.target.checked })} />
          Stairs up (×2 cost)
        </label>
        <button onClick={onDuplicate}>Duplicate</button>
        <button className="danger" onClick={onDelete} title="Delete (Del)">
          Delete
        </button>
      </div>

      <label className="field">
        Floor style
        <select value={room.floorStyle} onChange={(e) => onChange({ floorStyle: e.target.value })}>
          {FLOOR_STYLES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} — {f.price ? `${formatGp(f.price)} gp` : 'free'} · lvl {f.level}
              {f.note ? ` · ${f.note}` : ''}
            </option>
          ))}
        </select>
      </label>

      <h3>Furniture in this room</h3>
      {entries.length === 0 && <p className="muted small">No furniture yet. Add some from the list below.</p>}
      <ul className="furn-list">
        {entries.map(([name, n]) => {
          const f = byName.get(name)
          const c = f ? pieceCost(f, prices) : null
          return (
            <li key={name}>
              <span className="furn-name">
                {f ? (
                  <a href={wikiUrl(name)} target="_blank" rel="noreferrer">
                    {name}
                  </a>
                ) : (
                  <span title="Not in the wiki data">{name} ⚠</span>
                )}
                {f?.plans && <span className="tag plans">plans</span>}
              </span>
              <span className="counter">
                <button onClick={() => onSetFurniture(name, n - 1)} aria-label={`Remove one ${name}`}>
                  −
                </button>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={n}
                  aria-label={`${name} count`}
                  onChange={(e) => onSetFurniture(name, Number(e.target.value))}
                />
                <button onClick={() => onSetFurniture(name, n + 1)} aria-label={`Add one ${name}`}>
                  +
                </button>
              </span>
              <span className="muted small right">{c ? `${shortGp(c.gp * n)}${c.complete ? '' : '+'}` : ''}</span>
            </li>
          )
        })}
      </ul>

      <h3>Add furniture</h3>
      <div className="row wrap">
        <input className="grow" type="search" placeholder={`Search ${furniture.length} items…`} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <label className="check small">
        <input type="checkbox" checked={hideHigh} onChange={(e) => setHideHigh(e.target.checked)} />
        Hide items above my level ({level})
      </label>
      <ul className="search-results">
        {results.map((f) => {
          const c = pieceCost(f, prices)
          const tooHigh = (f.level ?? 0) > level
          return (
            <li key={f.name} className={tooHigh ? 'too-high' : ''}>
              <button className="add" onClick={() => onSetFurniture(f.name, (room.furniture[f.name] ?? 0) + 1)} aria-label={`Add ${f.name}`}>
                +
              </button>
              <span className="grow">
                <span className="furn-name">{f.name}</span>
                {f.plans && <span className="tag plans">plans</span>}
                <span className="muted small block">
                  {f.subcategory || f.category} · lvl {f.level ?? '?'} · {f.materials.map((m) => `${m.qty}× ${m.name}`).join(', ') || 'no recipe'}
                </span>
              </span>
              <span className="muted small right">
                {shortGp(c.gp)}
                {c.complete ? '' : '+'}
              </span>
            </li>
          )
        })}
        {results.length === 0 && <li className="muted small">No furniture matches.</li>}
      </ul>
      <p className="muted small">“+” after a price: some materials have no GE price.</p>
    </div>
  )
}
