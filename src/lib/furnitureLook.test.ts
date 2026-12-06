import { describe, expect, it } from 'vitest'
import { estimateFootprint } from '../data/sizes'
import type { FurnitureFile } from '../data/wiki'
import furnJson from '../../public/data/furniture.json'
import { furnitureLook, shade, type Kind } from './furnitureLook'

const look = (name: string, category: string, subcategory: string, overlay = false, wall = false) => furnitureLook(name, category, subcategory, overlay, wall)

describe('furnitureLook', () => {
  it('picks the shape from the type and the name', () => {
    const cases: [string, string, string, Kind][] = [
      ['Oak bed', 'Furnishings', 'Beds', 'bed'],
      ['Teak table', 'Furnishings', 'Tables', 'table'],
      ['Oak chair', 'Furnishings', 'Chairs', 'chair'],
      ['Eternal throne', 'Furnishings', 'Chairs', 'throne'],
      ['Mahogany bookcase', 'Furnishings', 'Bookcases', 'bookcase'],
      ['Oak wardrobe', 'Furnishings', 'Storage', 'tallcabinet'],
      ['Oak drawers', 'Furnishings', 'Storage', 'cabinet'],
      ['Oak treasure chest', 'Functional', 'Storage', 'chest'],
      ['Stone fireplace', 'Furnishings', 'Fireplaces', 'fireplace'],
      ['Steel range', 'Functional', 'Cooking Fires & Ranges', 'range'],
      ['Gilded altar', 'Functional', 'Altars & Burners', 'altar'],
      ['Oak incense burners', 'Functional', 'Altars & Burners', 'burner'],
      ['House portal (wood)', 'Teleports', 'Teleport Portals', 'houseportal'],
      ['Marble portal', 'Teleports', 'Teleport Portals', 'portal'],
      ['Portal nexus', 'Teleports', 'Teleport Portals', 'nexus'],
      ['Altar of war (furniture)', 'Functional', 'Miscellaneous', 'warsaltar'],
      ['Combat dummy', 'Functional', 'Skilling Items', 'mat'],
      ['Pile of arcane books (1)', 'Decor', 'Miscellaneous', 'bookpile'],
      ['Magic tree (furniture)', 'Garden', 'Plants & Vegetation', 'tree'],
      ['Tall box hedge (4-tile)', 'Garden', 'Garden Structures', 'hedge'],
      ['Picket fence (4-tile)', 'Garden', 'Garden Structures', 'fence'],
      ['Large fountain', 'Garden', 'Water Source', 'fountain'],
      ['Adamant armour stand', 'Decor', 'Armour Stands', 'stand'],
      ['Blue candles (2 candles)', 'Lighting', 'Miscellaneous', 'candles'],
    ]
    for (const [name, cat, sub, kind] of cases) expect(look(name, cat, sub).kind, name).toBe(kind)
  })

  it('makes floor covers flat and puts wall pieces on the wall', () => {
    expect(look('Air rune rug', 'Decor', 'Rugs', true).kind).toBe('rug')
    expect(look('Grass (full)', 'Garden', 'Plants & Vegetation', true).kind).toBe('ground')
    expect(look('Karamja painting (furniture)', 'Decor', 'Wall Decor', false, true).kind).toBe('painting')
    expect(look('Oak shelves 1', 'Furnishings', 'Shelves', false, true).kind).toBe('shelf')
  })

  it('keeps fences and hedges upright when the size data calls them a floor cover', () => {
    expect(look('Picket fence (4-tile)', 'Garden', 'Garden Structures', true).kind).toBe('fence')
    expect(look('Small box hedge (2-tile)', 'Garden', 'Garden Structures', true).kind).toBe('hedge')
  })

  it('takes the colours from the material and colour words', () => {
    const oak = look('Oak bed', 'Furnishings', 'Beds')
    const mahogany = look('Mahogany gilded bed', 'Furnishings', 'Beds')
    expect(oak.main).not.toBe(mahogany.main)
    expect(mahogany.trim).toBe(0xd9b23c)
    expect(oak.trim).toBe(shade(oak.main, 0.62))
    expect(look('Blue candles (2 candles)', 'Lighting', 'Miscellaneous').accent).toBe(0x3f6fc4)
    expect(look('Tall box hedge (4-tile)', 'Garden', 'Garden Structures').tall).toBe(true)
  })

  it('gives a real shape (not a plain box) to nearly all wiki furniture', () => {
    const rows = (furnJson as unknown as FurnitureFile).items
    const plain = rows.filter(([name, category, subcategory]) => {
      const fp = estimateFootprint({ name, category, subcategory })
      return furnitureLook(name, category, subcategory, fp.overlay, fp.wall).kind === 'box'
    })
    expect(plain.map((r) => r[0])).toEqual([])
  })
})
