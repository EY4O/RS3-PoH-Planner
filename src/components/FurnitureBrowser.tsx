import { useMemo, useState } from 'react'
import { wikiUrl, type Furniture } from '../data/wiki'
import { pieceCost, shortGp } from '../lib/plan'

interface Props {
  furniture: Furniture[]
  prices: Record<string, number>
  level: number
  /** Leave out to show the list without add buttons (no room selected). */
  onAdd?: (name: string) => void
  tall?: boolean
}

export default function FurnitureBrowser({ furniture, prices, level, onAdd, tall }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [hideHigh, setHideHigh] = useState(false)
  const [plansOnly, setPlansOnly] = useState<'all' | 'no-plans' | 'plans'>('all')

  const categories = useMemo(() => [...new Set(furniture.map((f) => f.category))].sort(), [furniture])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return furniture
      .filter((f) => (!category || f.category === category) && (!hideHigh || (f.level ?? 0) <= level))
      .filter((f) => plansOnly === 'all' || (plansOnly === 'plans' ? !!f.plans : !f.plans))
      .filter((f) => !q || f.name.toLowerCase().includes(q) || f.subcategory.toLowerCase().includes(q) || f.materials.some((m) => m.name.toLowerCase().includes(q)))
  }, [furniture, query, category, hideHigh, plansOnly, level])
  const shown = matches.slice(0, 200)

  return (
    <div className="furniture-browser">
      <div className="row wrap">
        <input className="grow" type="search" placeholder={`Search ${furniture.length} items or a material…`} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="row wrap small">
        <label className="check">
          <input type="checkbox" checked={hideHigh} onChange={(e) => setHideHigh(e.target.checked)} />
          Hide above level {level}
        </label>
        <select value={plansOnly} onChange={(e) => setPlansOnly(e.target.value as typeof plansOnly)} aria-label="Plans filter">
          <option value="all">With and without plans</option>
          <option value="no-plans">No plans needed</option>
          <option value="plans">Needs plans</option>
        </select>
        <span className="muted">{matches.length} found</span>
      </div>
      <ul className={`search-results ${tall ? 'tall' : ''}`}>
        {shown.map((f) => {
          const c = pieceCost(f, prices)
          const tooHigh = (f.level ?? 0) > level
          return (
            <li key={f.name} className={tooHigh ? 'too-high' : ''}>
              {onAdd && (
                <button className="add" onClick={() => onAdd(f.name)} aria-label={`Add ${f.name}`} title="Add to the selected room">
                  +
                </button>
              )}
              <span className="grow">
                <a className="furn-name" href={wikiUrl(f.name)} target="_blank" rel="noreferrer">
                  {f.name}
                </a>
                {f.plans && <span className="tag plans">plans</span>}
                <span className="muted small block">
                  {f.category}
                  {f.subcategory ? ` › ${f.subcategory}` : ''} · lvl {f.level ?? '?'}
                  {f.xp ? ` · ${f.xp.toLocaleString('en-GB')} xp` : ''}
                </span>
                <span className="muted small block">{f.materials.map((m) => `${m.qty.toLocaleString('en-GB')}× ${m.name}`).join(', ') || 'No recipe on the wiki'}</span>
              </span>
              <span className="muted small right">
                {shortGp(c.gp)}
                {c.complete ? '' : '+'}
              </span>
            </li>
          )
        })}
        {matches.length > shown.length && <li className="muted small">Showing {shown.length} of {matches.length}. Search to find more.</li>}
        {matches.length === 0 && <li className="muted small">No furniture matches.</li>}
      </ul>
      <p className="muted small">Price = GE cost of the materials for one piece. “+” = some materials have no GE price.</p>
    </div>
  )
}
