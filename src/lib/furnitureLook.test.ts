import { describe, expect, it } from 'vitest'
import { estimateFootprint } from '../data/sizes'
import type { FurnitureFile } from '../data/wiki'
import furnJson from '../../public/data/furniture.json'
import sizesJson from '../../public/data/sizes.json'
import looksJson from '../../public/data/looks.json'
import { applyMeasured, furnitureLook, shade, type Kind, type MeasuredRow } from './furnitureLook'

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

  // The wiki gets new pieces at any time, and the daily deploy runs this test. So it checks the pieces
  // with a known size, and the pieces that the planner has a special shape for. A new piece starts as a box.
  it('gives a real shape (not a plain box) to all known furniture', () => {
    const rows = (furnJson as unknown as FurnitureFile).items.filter(([n]) => n in sizesJson.sizes)
    expect(rows.length).toBeGreaterThan(690)
    const plain = rows.filter(([name, category, subcategory]) => {
      const fp = estimateFootprint({ name, category, subcategory })
      return furnitureLook(name, category, subcategory, fp.overlay, fp.wall).kind === 'box'
    })
    expect(plain.map((r) => r[0])).toEqual([])
  })

  it('has shapes for the Christmas pieces', () => {
    const kind = (n: string, sub = 'Miscellaneous') => furnitureLook(n, 'Decor', sub, false, false).kind
    expect(['Snowman (1)', 'Candy cane post', 'Peppermint lollypop post', "Santa's lodge sign", 'Giant christmas present', 'Snowy fir tree'].map((n) => kind(n))).toEqual(['snowman', 'candycane', 'lollipop', 'lodgesign', 'gift', 'fir'])
    expect(furnitureLook('Snowman (3)', 'Decor', 'Miscellaneous', false, false).variant).toBe(3)
  })

  it('gives the game shape to dressers, the lamp post and the bathysphere', () => {
    expect(look('Oak dresser', 'Furnishings', 'Storage').kind).toBe('dresser')
    expect(look('Oak drawers', 'Furnishings', 'Storage').kind).toBe('cabinet')
    expect(look('Lamp post', 'Lighting', 'Miscellaneous').kind).toBe('lamppost')
    expect(look('Bathysphere', 'Functional', 'Aquarium Diving Gear').kind).toBe('pool')
    expect(look('Anniversary architect plaque (floor)', 'Decor', 'Miscellaneous').kind).toBe('mat')
  })
})

describe('applyMeasured', () => {
  const bed = look('Oak bed', 'Furnishings', 'Beds')
  // Box: 1.2 wide, 0.6 high, 2 deep. Colours: light wood 40%, dark wood 30%, blue cloth 20%, white 10%.
  const row: MeasuredRow = [-60, 60, 0, 60, -100, 100, 0xb07a4e, 40, 0x6e4c30, 30, 0x3a5a9a, 20, 0xffffff, 10]

  it('does nothing when there is no measurement', () => {
    expect(applyMeasured(bed, undefined)).toBe(bed)
  })

  it('adds the box of the model in tiles', () => {
    expect(applyMeasured(bed, row).box).toEqual([-0.6, 0.6, 0, 0.6, -1, 1])
  })

  it('moves each colour to the nearest colour of the model', () => {
    const out = applyMeasured(bed, row)
    expect(out.main).toBe(0xb07a4e)
    expect(out.trim).toBe(0x6e4c30)
    // The guess for the cloth is red. The model has no red, so its strongest other colour is used.
    expect(out.accent).toBe(0x3a5a9a)
  })

  it('keeps a gold trim and does not use white for a dark piece', () => {
    const gilded = look('Mahogany gilded bed', 'Furnishings', 'Beds')
    const out = applyMeasured(gilded, [-60, 60, 0, 60, -100, 100, 0xffffff, 60, 0x5a2e1f, 40])
    expect(out.main).toBe(0x5a2e1f)
    expect(out.trim).toBe(0xd9b23c)
  })

  it('keeps the planner colour for light, fire and water', () => {
    const portal = look('Teak portal', 'Teleports', 'Teleport Portals')
    expect(applyMeasured(portal, [-50, 50, 0, 200, -10, 10, 0x6a4a30, 70, 0x32005a, 30]).accent).toBe(portal.accent)
  })

  it('makes a high bed a four-poster bed', () => {
    expect(applyMeasured(bed, [-100, 100, 0, 188, -100, 100]).kind).toBe('fourposter')
    expect(applyMeasured(bed, row).kind).toBe('bed')
  })

  it('reads each row of the stored file', () => {
    const rows = (looksJson as unknown as { looks: Record<string, MeasuredRow> }).looks
    expect(Object.keys(rows).length).toBeGreaterThan(600)
    for (const [name, r] of Object.entries(rows)) {
      const out = applyMeasured({ ...bed }, r)
      expect(out.box, name).toHaveLength(6)
      expect(out.box![1], name).toBeGreaterThanOrEqual(out.box![0])
      expect(r.length % 2, name).toBe(0)
    }
  })
})
