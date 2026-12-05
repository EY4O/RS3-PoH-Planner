import { useState } from 'react'
import { FLOOR_NAMES } from '../data/rooms'
import { wikiUrl, type Furniture } from '../data/wiki'
import { stillNeed, toCsv } from '../lib/csv'
import { countsIn, formatGp, pieceCost, roomName, shortGp, type Issue, type Plan, type ShoppingList } from '../lib/plan'

export type Scope = { kind: 'house' } | { kind: 'floor'; floor: number } | { kind: 'room'; id: string }

interface Props {
  open: boolean
  expanded: boolean
  tab: 'cost' | 'issues'
  onOpen: (open: boolean) => void
  onExpand: (v: boolean) => void
  onTab: (t: 'cost' | 'issues') => void
  scope: Scope
  onScope: (s: Scope) => void
  floor: number
  selectedRoomId: string | null
  selectedRoomName: string | null
  list: ShoppingList
  houseTotal: number
  plan: Plan
  byName: Map<string, Furniture>
  prices: Record<string, number>
  level: number
  priceDate: string
  issues: Issue[]
  onIssue: (i: Issue) => void
  onHave: (name: string, n: number) => void
  onToast: (s: string) => void
}

function toText(list: ShoppingList, have: Record<string, number>): string {
  const lines = list.materials.map((m) => `${formatGp(stillNeed(m, have))} × ${m.name}`)
  for (const m of list.noPrice) lines.push(`${formatGp(stillNeed(m, have))} × ${m.name} (no GE price)`)
  lines.push('', `Total gold: ${formatGp(list.totalGold)} gp`)
  return lines.join('\n')
}

export default function CostDrawer(props: Props) {
  const { open, expanded, tab, list, plan, level, issues, scope } = props
  const have = plan.have
  const [hideDone, setHideDone] = useState(false)
  const errors = issues.filter((i) => i.severity === 'error').length
  const haveGp = list.materials.reduce((s, m) => s + Math.min(m.qty, have[m.name] ?? 0) * (m.unitPrice ?? 0), 0)
  const left = list.totalGold - haveGp

  const download = () => {
    const blob = new Blob([toCsv(list, have)], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${plan.name.replace(/[^\w-]+/g, '_') || 'house'}-shopping-list.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toText(list, have))
      props.onToast('Shopping list copied.')
    } catch {
      props.onToast('Your browser did not let me copy.')
    }
  }
  const scopeValue = scope.kind === 'house' ? 'house' : scope.kind === 'floor' ? 'floor' : 'room'

  return (
    <section className={`drawer ${open ? 'open' : ''} ${expanded ? 'expanded' : ''}`} aria-label="Cost and issues">
      <header className="drawer-head">
        <button className="drawer-toggle" onClick={() => props.onOpen(!open)} aria-expanded={open} title="Show or hide (C)">
          {open ? '▾' : '▴'}
        </button>
        <div className="seg small">
          <button className={tab === 'cost' ? 'on' : ''} onClick={() => { props.onTab('cost'); props.onOpen(true) }}>
            Cost
          </button>
          <button className={tab === 'issues' ? 'on' : ''} onClick={() => { props.onTab('issues'); props.onOpen(true) }}>
            Issues {issues.length > 0 && <span className={`badge ${errors ? 'bad' : 'warn'}`}>{issues.length}</span>}
          </button>
        </div>
        <div className="drawer-sum">
          <span className="gold">{formatGp(props.houseTotal)} gp</span>
          <span className="muted small">
            house total · {list.roomCount} rooms · {list.furnitureCount} pieces
          </span>
        </div>
        {open && tab === 'cost' && (
          <div className="drawer-tools">
            <select
              value={scopeValue}
              aria-label="Cost for"
              onChange={(e) => {
                const v = e.target.value
                props.onScope(v === 'house' ? { kind: 'house' } : v === 'floor' ? { kind: 'floor', floor: props.floor } : { kind: 'room', id: props.selectedRoomId! })
              }}
            >
              <option value="house">Whole house</option>
              <option value="floor">This floor ({FLOOR_NAMES[props.floor]})</option>
              {props.selectedRoomId && <option value="room">Selected room ({props.selectedRoomName})</option>}
            </select>
            <button onClick={copy}>Copy</button>
            <button onClick={download}>CSV</button>
            <button onClick={() => window.print()}>Print</button>
            <button onClick={() => props.onExpand(!expanded)}>{expanded ? 'Smaller' : 'Full list'}</button>
          </div>
        )}
      </header>
      {open && tab === 'issues' && (
        <div className="drawer-body">
          {issues.length === 0 ? (
            <p className="hint">No issues. The game allows this house.</p>
          ) : (
            <ul className="issues">
              {issues.map((i, k) => (
                <li key={k} className={i.severity}>
                  <button className="issue" onClick={() => props.onIssue(i)} disabled={i.ids.length === 0}>
                    <span>{i.severity === 'error' ? '⛔' : '⚠'}</span> {i.message}
                    {i.floor != null && <span className="muted small"> · {FLOOR_NAMES[i.floor]}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {open && tab === 'cost' && (
        <div className="drawer-body">
          <div className="cards">
            <Card label="Total gold" value={shortGp(list.totalGold)} sub={`${formatGp(list.totalGold)} gp`} big />
            <Card label="Still to buy" value={shortGp(left)} sub={haveGp ? `You have ${shortGp(haveGp)}` : 'Tick what you have'} />
            <Card label="Room coins" value={shortGp(list.roomCoins)} />
            <Card label="Floor styles" value={shortGp(list.floorStyleCoins)} />
            <Card label="GE materials" value={shortGp(list.materialGeTotal)} />
            {list.furnitureCoins > 0 && <Card label="Coins in recipes" value={shortGp(list.furnitureCoins)} />}
            {list.planCoins > 0 && <Card label="Plans (GE)" value={shortGp(list.planCoins)} />}
            <Card label="Highest level" value={Number.isFinite(list.highestLevel) ? String(list.highestLevel) : 'Too many'} sub={list.requirements[0]?.reason} warn={list.highestLevel > level} />
            <Card label="Construction XP" value={shortGp(list.xp)} />
          </div>
          <div className="row space">
            <h3>Materials</h3>
            <span className="muted small">
              GE prices: {props.priceDate} ·{' '}
              <label className="check">
                <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Hide what I have
              </label>
            </span>
          </div>
          {list.materials.length + list.noPrice.length === 0 ? (
            <p className="hint">Add furniture to see the materials.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="num">Need</th>
                  <th className="num">I have</th>
                  <th className="num">Still to buy</th>
                  <th className="num">GE each</th>
                  <th className="num">Cost</th>
                </tr>
              </thead>
              <tbody>
                {[...list.materials, ...list.noPrice].map((m) => {
                  const need = stillNeed(m, have)
                  if (hideDone && need === 0) return null
                  return (
                    <tr key={m.name} className={need === 0 ? 'done' : ''}>
                      <td>
                        <input
                          type="checkbox"
                          checked={need === 0}
                          aria-label={`I have all ${m.name}`}
                          onChange={(e) => props.onHave(m.name, e.target.checked ? m.qty : 0)}
                        />{' '}
                        <a href={wikiUrl(m.name)} target="_blank" rel="noreferrer">
                          {m.name}
                        </a>
                      </td>
                      <td className="num">{formatGp(m.qty)}</td>
                      <td className="num">
                        <input className="have" type="number" min={0} value={have[m.name] ?? 0} aria-label={`I have ${m.name}`} onChange={(e) => props.onHave(m.name, Number(e.target.value))} />
                      </td>
                      <td className="num">{formatGp(need)}</td>
                      <td className="num">{m.unitPrice != null ? formatGp(m.unitPrice) : <span className="muted">no GE price</span>}</td>
                      <td className="num">{m.unitPrice != null ? formatGp(need * m.unitPrice) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {expanded && <FullList {...props} />}
        </div>
      )}
    </section>
  )
}

function Card({ label, value, sub, big, warn }: { label: string; value: string; sub?: string; big?: boolean; warn?: boolean }) {
  return (
    <div className={`card ${big ? 'big' : ''} ${warn ? 'warn' : ''}`}>
      <span className="card-label">{label}</span>
      <span className="card-value">{value}</span>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  )
}

function FullList({ list, plan, byName, prices, level, scope }: Props) {
  const rooms = scope.kind === 'house' ? plan.rooms : scope.kind === 'floor' ? plan.rooms.filter((r) => r.floor === scope.floor) : plan.rooms.filter((r) => r.id === scope.id)
  return (
    <>
      <h3>Furniture by room</h3>
      <table className="table">
        <tbody>
          {[...[...rooms].sort((a, b) => a.floor - b.floor), null].map((r) => {
            if (!r && scope.kind === 'room') return null
            const items = Object.entries(countsIn(plan, r?.id ?? null)).filter(() => r || scope.kind === 'house' || (scope.kind === 'floor' && scope.floor === 0))
            if (!r && items.length === 0) return null
            const cost = items.reduce((sum, [name, n]) => {
              const f = byName.get(name)
              return sum + (f ? pieceCost(f, prices).gp * n : 0)
            }, 0)
            return (
              <tr key={r?.id ?? 'outdoors'}>
                <td>
                  {r ? roomName(r) : 'Outdoors'}
                  <span className="muted small block">{r ? FLOOR_NAMES[r.floor] : 'Garden'}</span>
                </td>
                <td className="small">{items.length ? items.map(([name, n]) => `${n}× ${name}`).join(', ') : <span className="muted">None</span>}</td>
                <td className="num">{formatGp(cost)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {list.subBuilds.length > 0 && (
        <>
          <h3>Furniture you build first</h3>
          <p className="hint">Some furniture is an upgrade of other furniture. Its materials are in the list above.</p>
          <ul className="plain">
            {list.subBuilds.map((s) => (
              <li key={s.name}>
                {s.qty}× {s.name}
              </li>
            ))}
          </ul>
        </>
      )}
      {list.plans.length > 0 && (
        <>
          <h3>Plans needed</h3>
          <table className="table">
            <tbody>
              {list.plans.map((p) => (
                <tr key={p.furniture}>
                  <td>{p.furniture}</td>
                  <td>
                    <a href={wikiUrl(p.plans)} target="_blank" rel="noreferrer">
                      {p.plans}
                    </a>
                  </td>
                  <td className="num">{p.price != null ? `${formatGp(p.price)} gp` : 'not on the GE'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {list.requirements.length > 0 && (
        <>
          <h3>Construction levels needed</h3>
          <ul className="plain reqs">
            {list.requirements.slice(0, 20).map((r) => (
              <li key={r.reason} className={r.level > level ? 'bad-text' : ''}>
                <b>{Number.isFinite(r.level) ? r.level : '—'}</b> {r.reason}
              </li>
            ))}
          </ul>
        </>
      )}
      {list.unknownFurniture.length > 0 && <p className="warn-text small">Not in the wiki data (no materials counted): {list.unknownFurniture.join(', ')}</p>}
    </>
  )
}
