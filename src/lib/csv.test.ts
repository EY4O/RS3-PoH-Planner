import { describe, expect, it } from 'vitest'
import { stillNeed, toCsv } from './csv'
import type { MaterialLine, ShoppingList } from './plan'

const line = (name: string, qty: number, unitPrice: number | null = 10): MaterialLine => ({ name, qty, unitPrice, total: unitPrice === null ? null : unitPrice * qty })
const list = (p: Partial<ShoppingList>): ShoppingList =>
  ({
    roomCoins: 1000,
    floorStyleCoins: 200,
    furnitureCoins: 30,
    materials: [],
    materialGeTotal: 4000,
    noPrice: [],
    subBuilds: [],
    plans: [],
    planCoins: 500,
    unknownFurniture: [],
    totalGold: 5730,
    xp: 0,
    roomCount: 0,
    furnitureCount: 0,
    requirements: [],
    highestLevel: 1,
    ...p,
  }) as ShoppingList

describe('stillNeed', () => {
  it('is quantity minus what you have', () => {
    expect(stillNeed(line('Plank', 10), { Plank: 4 })).toBe(6)
    expect(stillNeed(line('Plank', 10), {})).toBe(10)
  })

  it('is never negative when you have more than needed', () => {
    expect(stillNeed(line('Plank', 10), { Plank: 25 })).toBe(0)
  })
})

describe('toCsv', () => {
  it('starts with the header row', () => {
    expect(toCsv(list({}), {}).split('\n')[0]).toBe('Item,Need,Have,Still to buy,GE price each,Cost still to buy')
  })

  it('writes one row per material with the cost still to buy', () => {
    const rows = toCsv(list({ materials: [line('Plank', 10, 5)] }), { Plank: 4 }).split('\n')
    expect(rows[1]).toBe('Plank,10,4,6,5,30')
  })

  it('quotes names with commas and doubles quotes', () => {
    const csv = toCsv(list({ materials: [line('Nails, steel', 1), line('The "big" one', 1)] }), {})
    expect(csv).toContain('"Nails, steel",1,0,1,10,10')
    expect(csv).toContain('"The ""big"" one",1,0,1,10,10')
  })

  it('marks materials that have no GE price', () => {
    const csv = toCsv(list({ noPrice: [line('Quest token', 3, null)] }), { 'Quest token': 1 })
    expect(csv.split('\n')[1]).toBe('Quest token,3,1,2,no GE price,')
  })

  it('ends with a blank row and the totals rows', () => {
    const rows = toCsv(list({}), {}).split('\n')
    expect(rows.slice(-7)).toEqual([
      '',
      'Room coins,,,,,1000',
      'Floor style coins,,,,,200',
      'Coins in recipes,,,,,30',
      'Plans (GE),,,,,500',
      'GE materials,,,,,4000',
      'Total gold,,,,,5730',
    ])
  })
})
