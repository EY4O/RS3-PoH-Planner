import type { MaterialLine, ShoppingList } from './plan'

export function stillNeed(m: MaterialLine, have: Record<string, number>) {
  return Math.max(0, m.qty - (have[m.name] ?? 0))
}

export function toCsv(list: ShoppingList, have: Record<string, number>): string {
  const rows: (string | number)[][] = [['Item', 'Need', 'Have', 'Still to buy', 'GE price each', 'Cost still to buy']]
  for (const m of list.materials) {
    const left = stillNeed(m, have)
    rows.push([m.name, m.qty, have[m.name] ?? 0, left, m.unitPrice ?? '', left * (m.unitPrice ?? 0)])
  }
  for (const m of list.noPrice) rows.push([m.name, m.qty, have[m.name] ?? 0, stillNeed(m, have), 'no GE price', ''])
  rows.push([])
  rows.push(['Room coins', '', '', '', '', list.roomCoins])
  rows.push(['Floor style coins', '', '', '', '', list.floorStyleCoins])
  rows.push(['Coins in recipes', '', '', '', '', list.furnitureCoins])
  rows.push(['Plans (GE)', '', '', '', '', list.planCoins])
  rows.push(['GE materials', '', '', '', '', list.materialGeTotal])
  rows.push(['Total gold', '', '', '', '', list.totalGold])
  return rows.map((r) => r.map((c) => (typeof c === 'string' && /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n')
}

