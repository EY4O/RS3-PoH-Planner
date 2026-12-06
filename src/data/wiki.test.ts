import { describe, expect, it } from 'vitest'
import { parseBucketRows, parseGePrices, pricesForFurniture, wikiImage, wikiThumb, type Furniture, type Picture } from './wiki'

const recipe = (level: string, xp: string, mats: [string, string][]) =>
  JSON.stringify({ materials: mats.map(([name, quantity]) => ({ name, quantity })), skills: [{ name: 'Construction', level, experience: xp }] })

describe('wikiImage', () => {
  it('turns spaces into underscores and a slash into a dash', () => {
    expect(wikiImage('Oak table')).toBe('https://runescape.wiki/images/Oak_table.png')
    expect(wikiImage('Gold/silver sink')).toBe('https://runescape.wiki/images/Gold-silver_sink.png')
  })
})

describe('wikiThumb', () => {
  const pic: Picture = ['Oak table built.png', 600, 400]

  it('uses the thumb path when the picture is wider than the width', () => {
    expect(wikiThumb(pic, 300)).toBe('https://runescape.wiki/images/thumb/Oak%20table%20built.png/300px-Oak%20table%20built.png')
  })

  it('uses the plain file when the picture is not wider', () => {
    expect(wikiThumb(pic, 600)).toBe('https://runescape.wiki/images/Oak%20table%20built.png')
    expect(wikiThumb(['Small.png', 100, 100], 300)).toBe('https://runescape.wiki/images/Small.png')
  })
})

describe('parseBucketRows', () => {
  it('reads level, xp and materials', () => {
    const [f] = parseBucketRows([
      { 'furniture.page_name': 'Oak table', 'furniture.category': 'Kitchen', 'furniture.subcategory': 'Tables', 'furniture.plans': 'Oak table plans', 'recipe.production_json': recipe('10', '25.5', [['Plank', '2'], ['Nails', '0']]) },
    ])
    expect(f).toEqual({ name: 'Oak table', category: 'Kitchen', subcategory: 'Tables', level: 10, xp: 25.5, plans: 'Oak table plans', materials: [{ name: 'Plank', qty: 2 }] })
  })

  it('keeps the first recipe of a page', () => {
    const rows = parseBucketRows([
      { 'furniture.page_name': 'Chair', 'recipe.production_json': recipe('5', '10', [['Plank', '1']]) },
      { 'furniture.page_name': 'Chair', 'recipe.production_json': recipe('50', '99', [['Gold', '9']]) },
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0].level).toBe(5)
  })

  it('survives bad recipe JSON and uses defaults', () => {
    const [f] = parseBucketRows([{ 'furniture.page_name': 'Broken', 'recipe.production_json': '{oops' }])
    expect(f).toEqual({ name: 'Broken', category: 'Misc', subcategory: '', level: null, xp: null, plans: null, materials: [] })
  })

  it('sorts by name and skips rows with no name', () => {
    const rows = parseBucketRows([{ 'furniture.page_name': 'Zed' }, { 'furniture.page_name': '' }, { 'furniture.page_name': 'Abe' }])
    expect(rows.map((f) => f.name)).toEqual(['Abe', 'Zed'])
  })
})

describe('parseGePrices', () => {
  it('reads the update time and number prices only', () => {
    const out = parseGePrices({ '%LAST_UPDATE%': 1700000000, '%LAST_UPDATE_F%': 'text', Logs: 100, Weird: 'x', Nothing: null })
    expect(out).toEqual({ updated: 1700000000, prices: { Logs: 100 } })
  })

  it('gives updated 0 when there is no time', () => {
    expect(parseGePrices({ Logs: 1 }).updated).toBe(0)
  })
})

describe('pricesForFurniture', () => {
  const item = (name: string, plans: string | null, mats: string[]): Furniture => ({ name, category: '', subcategory: '', level: 1, xp: 1, plans, materials: mats.map((m) => ({ name: m, qty: 1 })) })

  it('keeps only prices for materials and plans that furniture uses', () => {
    const out = pricesForFurniture({ updated: 7, prices: { Plank: 5, Nails: 1, 'Table plans': 900, Unused: 3 } }, [item('Table', 'Table plans', ['Plank', 'Missing'])])
    expect(out).toEqual({ updated: 7, prices: { Plank: 5, 'Table plans': 900 } })
  })
})
