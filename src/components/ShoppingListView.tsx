import { FURNITURE_LIMITS, ROOM_LIMITS, limitForLevel } from '../data/rooms'
import { FLOOR_NAMES } from '../data/rooms'
import { wikiUrl, type Furniture } from '../data/wiki'
import { countsIn, formatGp, pieceCost, roomName, shortGp, type Plan, type ShoppingList } from '../lib/plan'

interface Props {
  list: ShoppingList
  plan: Plan
  byName: Map<string, Furniture>
  prices: Record<string, number>
  level: number
  priceDate: string
}

function toCsv(list: ShoppingList): string {
  const rows: (string | number)[][] = [['Item', 'Quantity', 'GE price each', 'Total']]
  for (const m of list.materials) rows.push([m.name, m.qty, m.unitPrice ?? '', m.total ?? ''])
  for (const m of list.noPrice) rows.push([m.name, m.qty, 'no GE price', ''])
  rows.push([])
  rows.push(['Room coins', '', '', list.roomCoins])
  rows.push(['Floor style coins', '', '', list.floorStyleCoins])
  rows.push(['Coins used in furniture', '', '', list.furnitureCoins])
  rows.push(['GE materials', '', '', list.materialGeTotal])
  rows.push(['Total gold', '', '', list.totalGold])
  return rows.map((r) => r.map((c) => (typeof c === 'string' && /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n')
}

export default function ShoppingListView({ list, plan, byName, prices, level, priceDate }: Props) {
  const roomLimit = limitForLevel(ROOM_LIMITS, level)
  const furnLimit = limitForLevel(FURNITURE_LIMITS, level)
  const top = list.requirements[0]

  const download = () => {
    const blob = new Blob([toCsv(list)], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'poh-shopping-list.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="shopping">
      <div className="cards">
        <div className="card total">
          <span className="card-label">Total gold</span>
          <span className="card-value">{shortGp(list.totalGold)}</span>
          <span className="muted small">{formatGp(list.totalGold)} gp</span>
        </div>
        <div className="card">
          <span className="card-label">Room coins</span>
          <span className="card-value">{shortGp(list.roomCoins)}</span>
        </div>
        <div className="card">
          <span className="card-label">Floor styles</span>
          <span className="card-value">{shortGp(list.floorStyleCoins)}</span>
        </div>
        <div className="card">
          <span className="card-label">GE materials</span>
          <span className="card-value">{shortGp(list.materialGeTotal)}</span>
        </div>
        {list.furnitureCoins > 0 && (
          <div className="card">
            <span className="card-label">Coins in recipes</span>
            <span className="card-value">{shortGp(list.furnitureCoins)}</span>
          </div>
        )}
        <div className={`card ${list.highestLevel > level ? 'warn' : ''}`}>
          <span className="card-label">Highest level</span>
          <span className="card-value">{Number.isFinite(list.highestLevel) ? list.highestLevel : 'Too many'}</span>
          <span className="muted small">{top?.reason}</span>
        </div>
        <div className="card">
          <span className="card-label">Construction XP</span>
          <span className="card-value">{shortGp(list.xp)}</span>
        </div>
        <div className={`card ${list.roomCount > roomLimit ? 'warn' : ''}`}>
          <span className="card-label">Rooms</span>
          <span className="card-value">
            {list.roomCount} / {roomLimit}
          </span>
        </div>
        <div className={`card ${list.furnitureCount > furnLimit ? 'warn' : ''}`}>
          <span className="card-label">Furniture</span>
          <span className="card-value">
            {list.furnitureCount} / {furnLimit}
          </span>
        </div>
      </div>

      <h3>Furniture by room</h3>
      {plan.rooms.length === 0 ? (
        <p className="muted">No rooms yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Room</th>
              <th>Furniture</th>
              <th className="num">Pieces</th>
              <th className="num">GE cost</th>
            </tr>
          </thead>
          <tbody>
            {[...plan.rooms, null]
              .sort((a, b) => (a?.floor ?? 9) - (b?.floor ?? 9))
              .map((r) => {
                const items = Object.entries(countsIn(plan, r?.id ?? null))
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
                    <td className="num">{items.reduce((a, [, n]) => a + n, 0)}</td>
                    <td className="num">{formatGp(cost)}</td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      )}

      <div className="row space">
        <h3>Materials to buy</h3>
        <span className="muted small">
          GE prices from {priceDate} ·{' '}
          <button className="link" onClick={download}>
            Download CSV
          </button>
        </span>
      </div>
      {list.materials.length === 0 && list.noPrice.length === 0 ? (
        <p className="muted">Add furniture to rooms to see the materials.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Item</th>
              <th className="num">Qty</th>
              <th className="num">GE each</th>
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {list.materials.map((m) => (
              <tr key={m.name}>
                <td>
                  <a href={wikiUrl(m.name)} target="_blank" rel="noreferrer">
                    {m.name}
                  </a>
                </td>
                <td className="num">{formatGp(m.qty)}</td>
                <td className="num">{formatGp(m.unitPrice!)}</td>
                <td className="num">{formatGp(m.total!)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>GE materials total</td>
              <td className="num">{formatGp(list.materialGeTotal)}</td>
            </tr>
          </tfoot>
        </table>
      )}

      {list.noPrice.length > 0 && (
        <>
          <h3>Items with no GE price</h3>
          <p className="muted small">You get these from shops, quests, other skills or by building. They are not in the total.</p>
          <table className="table">
            <tbody>
              {list.noPrice.map((m) => (
                <tr key={m.name}>
                  <td>
                    <a href={wikiUrl(m.name)} target="_blank" rel="noreferrer">
                      {m.name}
                    </a>
                  </td>
                  <td className="num">{formatGp(m.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {list.subBuilds.length > 0 && (
        <>
          <h3>Furniture you build first</h3>
          <p className="muted small">Some furniture is an upgrade of other furniture. Its materials are in the list above.</p>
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
          <p className="muted small">You must unlock these plans first. Most do not come from the GE.</p>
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
                  <td className="num">{p.price != null ? `${formatGp(p.price)} gp` : '—'}</td>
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
            {list.requirements.slice(0, 15).map((r) => (
              <li key={r.reason} className={r.level > level ? 'bad-text' : ''}>
                <b>{Number.isFinite(r.level) ? r.level : '—'}</b> {r.reason}
              </li>
            ))}
          </ul>
        </>
      )}

      {list.unknownFurniture.length > 0 && (
        <p className="warn-text small">Not found in the wiki data (no materials counted): {list.unknownFurniture.join(', ')}</p>
      )}
    </div>
  )
}
