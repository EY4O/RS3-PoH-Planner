import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ROOM_TYPES, STAIRS_LEVEL } from '../data/rooms'
import { PICTURE_WIDTH, wikiImage, wikiThumb, wikiUrl, type Furniture, type Picture } from '../data/wiki'
import { DRAG_TYPE, type Placing } from '../lib/camera'
import { loadFavourites, saveFavourites } from '../lib/favourites'
import type { SizeOf } from '../lib/pieces'
import { formatGp, pieceCost, shortGp } from '../lib/plan'
import { shapePath } from '../lib/shapes'
import Icon, { Coins, type IconName } from './Icon'

/** A tab of the build panel: the rooms, all furniture, one furniture category, or the player's own lists. */
export type CatalogTab = 'rooms' | 'all' | 'fav' | 'owned' | (string & {})

interface Props {
  tab: CatalogTab
  onTab: (t: CatalogTab) => void
  furniture: Furniture[]
  /** Wiki picture of each furniture page, for the hover card. */
  pictures: Record<string, Picture>
  prices: Record<string, number>
  level: number
  placing: Placing
  roomsFull: boolean
  furnitureFull: boolean
  /** New rooms get stairs. */
  stairs: boolean
  onStairs: (v: boolean) => void
  sizeOf: SizeOf
  /** How many of each piece are in the plan, as a text list (so this panel draws again only when a count changes). */
  used: string
  /** Furniture that the player has built already. */
  owned: Record<string, number>
  /** Name of the selected room, when "+" adds to it. */
  targetRoom: string | null
  onPickRoom: (type: string) => void
  onPickPiece: (name: string) => void
  onAddToRoom: (name: string) => void
}

/** Order of the category tabs, as in the game. */
const ORDER = ['Furnishings', 'Functional', 'Teleports', 'Decor', 'Lighting', 'Trophies', 'Garden', 'Misc']
const ICONS = new Set<string>(ORDER)

export const RoomIcon = memo(function RoomIcon({ type }: { type: string }) {
  const t = ROOM_TYPES.find((r) => r.id === type)!
  // All rooms are drawn to one scale, except the very large ones.
  const m = Math.max(t.w, t.h, 9)
  return (
    <svg className="room-icon" viewBox={`-1.4 -1.4 ${m + 2.8} ${m + 2.8}`} aria-hidden>
      <g transform={`translate(${(m - t.w) / 2},${(m - t.h) / 2})`}>
        <path className="preview-shape" d={shapePath(t.shape, t.w, t.h)} />
        <path className="preview-doors" d={t.doors.map(([x, y, o]) => (o === 'h' ? `M${x - 1},${y} H${x + 1}` : `M${x},${y - 1} V${y + 1}`)).join(' ')} />
      </g>
    </svg>
  )
})

export default memo(function Catalog(props: Props) {
  const { tab, onTab, furniture } = props
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState(false)
  const [favourites, setFavourites] = useState(loadFavourites)
  const categories = useMemo(() => {
    const has = [...new Set(furniture.map((f) => f.category))]
    return has.sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - ((ORDER.indexOf(b) + 99) % 99))
  }, [furniture])
  const toggleFavourite = (name: string) =>
    setFavourites((cur) => {
      const next = new Set(cur)
      if (!next.delete(name)) next.add(name)
      saveFavourites(next)
      return next
    })
  const rail = (id: CatalogTab, icon: IconName, label: string, fill = false) => (
    <button key={id} role="tab" aria-selected={tab === id} aria-label={label} title={label} className={`rail-btn ${tab === id ? 'on' : ''}`} onClick={() => onTab(id)}>
      <Icon name={icon} size={23} fill={fill} />
    </button>
  )
  return (
    <aside className="catalog frame">
      <div className="catalog-head">
        <label className="search">
          <Icon name="search" size={16} />
          <input
            type="search"
            placeholder="Search furniture or a material…"
            value={query}
            aria-label="Search furniture"
            onChange={(e) => {
              setQuery(e.target.value)
              if (tab === 'rooms' && e.target.value) onTab('all')
            }}
          />
        </label>
        <button className={`icon ${filters ? 'on' : ''}`} onClick={() => { setFilters(!filters); if (tab === 'rooms') onTab('all') }} aria-pressed={filters} aria-label="Filters" title="Filters">
          <Icon name="filter" size={16} />
        </button>
      </div>
      <div className="catalog-main">
        <div className="rail" role="tablist" aria-orientation="vertical" aria-label="Build panel">
          {rail('rooms', 'room', 'Rooms')}
          <hr />
          {rail('all', 'all', 'All furniture')}
          {categories.map((c) => rail(c, (ICONS.has(c) ? c : 'Misc') as IconName, c))}
          <hr />
          {rail('fav', 'star', 'Favourites', tab === 'fav')}
          {rail('owned', 'chest', 'My furniture storage')}
        </div>
        {tab === 'rooms' ? <RoomList {...props} /> : <FurnitureList {...props} query={query} filters={filters} favourites={favourites} onFavourite={toggleFavourite} />}
      </div>
    </aside>
  )
})

function RoomList(props: Props) {
  const { level, placing } = props
  return (
    <div className="catalog-body">
      <label className="check stairs-check" title="As in the game: stairs double the room cost, and the same room is made on the floor above">
        <input type="checkbox" checked={props.stairs} onChange={(e) => props.onStairs(e.target.checked)} /> Add stairs
        {level < STAIRS_LEVEL && <span className="lvl locked">Lvl {STAIRS_LEVEL}</span>}
      </label>
      {props.roomsFull && <p className="limit-note">You are at your room limit. Raise your level or remove a room.</p>}
      <ul className="tiles rooms">
        {ROOM_TYPES.map((t) => {
          const locked = t.level > level
          const active = placing?.kind === 'room' && placing.type === t.id
          const price = t.price * (props.stairs ? 2 : 1)
          return (
            <li key={t.id}>
              <button
                className={`tile room-tile ${active ? 'on' : ''} ${locked ? 'locked' : ''}`}
                draggable
                onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, `room:${t.id}`)}
                onClick={() => props.onPickRoom(t.id)}
                title={`${t.name}: ${t.w}×${t.h} tiles, ${t.usable} usable, ${t.doors.length} doorway marks. Level ${t.level}.`}
              >
                <RoomIcon type={t.id} />
                <span className="tile-price">
                  <Coins /> {price >= 100_000 ? shortGp(price).replace('.0K', 'K') : formatGp(price)}
                </span>
                {locked && (
                  <span className="tile-lock">
                    <Icon name="lock" size={10} /> {t.level}
                  </span>
                )}
              </button>
              <span className="tile-name">{t.name}</span>
            </li>
          )
        })}
      </ul>
      <p className="hint">Click a room, then click the plot. Or click a red doorway in the plan to add a room there.</p>
    </div>
  )
}

const PREVIEW_DELAY = 200
const PREVIEW_HEIGHT = 380
const VIEW_KEY = 'poh-catalog-view'

type ListProps = Props & { query: string; filters: boolean; favourites: Set<string>; onFavourite: (name: string) => void }

function FurnitureList(props: ListProps) {
  const { tab, furniture, pictures, prices, level, placing, furnitureFull, targetRoom, sizeOf, owned, favourites, onPickPiece, onAddToRoom } = props
  // Hover card at the right of the panel, with all facts of the piece. Mouse only.
  const [preview, setPreview] = useState<{ item: Furniture; left: number; top: number } | null>(null)
  const timer = useRef(0)
  const hidePreview = () => {
    window.clearTimeout(timer.current)
    setPreview(null)
  }
  const showPreview = (item: Furniture, row: HTMLElement) => {
    window.clearTimeout(timer.current)
    const r = row.closest('.catalog')!.getBoundingClientRect()
    const top = Math.max(8, Math.min(row.getBoundingClientRect().top - 24, window.innerHeight - PREVIEW_HEIGHT - 8))
    timer.current = window.setTimeout(() => setPreview({ item, left: r.right + 8, top }), PREVIEW_DELAY)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const [view, setView] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'
    } catch {
      return 'grid'
    }
  })
  const changeView = (v: 'grid' | 'list') => {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // The choice works for this visit only.
    }
  }
  const [myLevel, setMyLevel] = useState(false)
  const [plans, setPlans] = useState<'all' | 'no-plans' | 'plans'>('all')
  const [sort, setSort] = useState<'name' | 'level' | 'cost'>('name')
  const query = useDeferredValue(props.query)
  const used = useMemo(() => new Map(props.used ? props.used.split('\n').map((l) => [l.slice(l.indexOf(' ') + 1), Number(l.slice(0, l.indexOf(' ')))] as const) : []), [props.used])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    const hits = furniture
      .filter((f) => tab === 'all' || (tab === 'fav' ? favourites.has(f.name) : tab === 'owned' ? (owned[f.name] ?? 0) > 0 : f.category === tab))
      .filter((f) => !myLevel || (f.level ?? 0) <= level)
      .filter((f) => plans === 'all' || (plans === 'plans' ? !!f.plans : !f.plans))
      .filter((f) => !q || f.name.toLowerCase().includes(q) || f.subcategory.toLowerCase().includes(q) || f.materials.some((m) => m.name.toLowerCase().includes(q)))
    if (sort === 'level') hits.sort((a, b) => (a.level ?? 999) - (b.level ?? 999))
    if (sort === 'cost') hits.sort((a, b) => pieceCost(a, prices).gp - pieceCost(b, prices).gp)
    return hits
  }, [furniture, query, tab, myLevel, plans, level, sort, prices, favourites, owned])
  // One category shows its types under small headings. The other tabs show one list.
  const groups = useMemo(() => {
    const one = ORDER.includes(tab)
    const m = new Map<string, Furniture[]>()
    for (const f of matches) {
      const k = one ? f.subcategory || 'Other' : ''
      const list = m.get(k)
      if (list) list.push(f)
      else m.set(k, [f])
    }
    return [...m]
  }, [matches, tab])
  // Go back to the top when the list is a different one.
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo(0, 0)
  }, [tab, query])

  const card = (f: Furniture) => {
    const c = pieceCost(f, prices)
    const locked = (f.level ?? 0) > level
    const active = placing?.kind === 'piece' && placing.name === f.name
    const n = used.get(f.name) ?? 0
    const star = favourites.has(f.name)
    return (
      <li
        key={f.name}
        className={`furn ${locked ? 'locked' : ''} ${active ? 'on' : ''}`}
        draggable
        onDragStart={(e) => {
          hidePreview()
          e.dataTransfer.setData(DRAG_TYPE, `piece:${f.name}`)
        }}
        onPointerEnter={(e) => e.pointerType === 'mouse' && showPreview(f, e.currentTarget)}
        onPointerLeave={hidePreview}
      >
        <button className="tile furn-tile" onClick={() => onPickPiece(f.name)} aria-label={`${f.name}, level ${f.level ?? 'unknown'}`} aria-pressed={active}>
          <img className="furn-icon" src={wikiImage(f.name)} alt="" loading="lazy" draggable={false} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
          {n > 0 && <span className="tile-count">{n}</span>}
          {view === 'grid' && locked && (
            <span className="tile-lock">
              <Icon name="lock" size={9} /> {f.level}
            </span>
          )}
          {view === 'list' && (
            <>
              <span className="furn-name">
                {f.name}
                {f.plans && <span className="tag plans">plans</span>}
              </span>
              <span className="furn-meta">
                <span className={`lvl ${locked ? 'locked' : ''}`}>Lvl {f.level ?? '?'}</span> {f.subcategory || f.category}
              </span>
              <span className="gp">
                {shortGp(c.gp)}
                {c.complete ? '' : '+'}
              </span>
            </>
          )}
        </button>
        <button className={`star ${star ? 'on' : ''}`} onClick={() => props.onFavourite(f.name)} aria-label={`${star ? 'Remove' : 'Add'} ${f.name} ${star ? 'from' : 'to'} favourites`} aria-pressed={star} title="Favourite">
          <Icon name="star" size={13} fill={star} />
        </button>
        {targetRoom && (
          <button className="add" onClick={() => onAddToRoom(f.name)} aria-label={`Add ${f.name} to ${targetRoom}`} title={`Add to ${targetRoom}`}>
            +
          </button>
        )}
      </li>
    )
  }

  const p = preview?.item
  const pCost = p ? pieceCost(p, prices) : null
  const pSize = p ? sizeOf(p.name) : null
  const title = tab === 'all' ? 'All furniture' : tab === 'fav' ? 'Favourites' : tab === 'owned' ? 'My furniture storage' : tab
  return (
    <div className="catalog-body furniture">
      <div className="list-head">
        <b>{title}</b>
        <span className="muted small">{matches.length}</span>
        <span className="spacer" />
        <button className="icon flat" onClick={() => changeView(view === 'grid' ? 'list' : 'grid')} aria-label={view === 'grid' ? 'Show as a list' : 'Show as tiles'} title={view === 'grid' ? 'Show as a list with names and prices' : 'Show as tiles'}>
          <Icon name={view === 'grid' ? 'list' : 'grid'} size={15} />
        </button>
      </div>
      {props.filters && (
        <div className="filters">
          <label className="check">
            <input type="checkbox" checked={myLevel} onChange={(e) => setMyLevel(e.target.checked)} /> Only level {level} or lower
          </label>
          <div className="row">
            <select value={plans} onChange={(e) => setPlans(e.target.value as typeof plans)} aria-label="Plans filter">
              <option value="all">Any plans</option>
              <option value="no-plans">No plans</option>
              <option value="plans">Needs plans</option>
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
              <option value="name">By name</option>
              <option value="level">By level</option>
              <option value="cost">By cost</option>
            </select>
          </div>
        </div>
      )}
      {furnitureFull && <p className="limit-note">You are at your furniture limit. Raise your level or remove a piece.</p>}
      <div className="tile-scroll" ref={scroller} onScroll={hidePreview}>
        {groups.map(([name, items]) => (
          <section key={name}>
            {name && <h4 className="tile-group">{name}</h4>}
            <ul className={view === 'grid' ? 'tiles' : 'tile-list'}>{items.map(card)}</ul>
          </section>
        ))}
        {matches.length === 0 && (
          <p className="hint">
            {tab === 'fav' && !query ? 'No favourites yet. Point at a piece and click its star.' : tab === 'owned' && !query ? 'Nothing here yet. Open the Furniture tab of the cost panel (or select a piece) and type how many you have built: they come off the shopping list.' : 'No furniture matches.'}
          </p>
        )}
      </div>
      {preview && p && pCost && pSize && (
        <div className="furn-preview frame" style={{ left: preview.left, top: preview.top }} aria-hidden>
          {pictures[p.name] && <img key={p.name} src={wikiThumb(pictures[p.name], PICTURE_WIDTH)} alt="" />}
          <strong>{p.name}</strong>
          <span className="furn-meta">
            {p.category}
            {p.subcategory && ` › ${p.subcategory}`}
          </span>
          <div className="pv-facts">
            <span className={(p.level ?? 0) > level ? 'bad-text' : ''}>
              <small>Level</small> {p.level ?? '?'}
            </span>
            <span>
              <small>Size</small> {pSize.w}×{pSize.h}
            </span>
            <span className="gp">
              <Coins /> {shortGp(pCost.gp)}
              {pCost.complete ? '' : '+'}
            </span>
          </div>
          {p.materials.length > 0 && (
            <ul className="pv-mats">
              {p.materials.slice(0, 6).map((m) => (
                <li key={m.name}>
                  {formatGp(m.qty)} × {m.name}
                </li>
              ))}
            </ul>
          )}
          {p.plans && <span className="tag plans">Needs {p.plans}</span>}
          {(owned[p.name] ?? 0) > 0 && <span className="small ok-text">{owned[p.name]} in your storage</span>}
        </div>
      )}
      {placing?.kind === 'piece' && (
        <a className="wiki-link small" href={wikiUrl(placing.name)} target="_blank" rel="noreferrer">
          {placing.name} on the wiki ↗
        </a>
      )}
    </div>
  )
}
