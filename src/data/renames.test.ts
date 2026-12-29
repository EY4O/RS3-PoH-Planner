import { describe, expect, it } from 'vitest'
import looksJson from '../../public/data/looks.json'
import sizesJson from '../../public/data/sizes.json'
import { emptyPlan, sanitizePlan } from '../lib/plan'
import { currentName, formerName } from './renames'
import { parseBucketRows } from './wiki'

describe('renamed furniture', () => {
  it('changes an old name to the new one and back', () => {
    for (const [old, now] of [['Banquet', 'Banquet table'], ['Flowerbed trim (stone) (2-tile)', 'Stone trim (2-tile)'], ['Flowerbed trim (wood) (8-tile)', 'Wood trim (8-tile)']]) {
      expect(currentName(old)).toBe(now)
      expect(currentName(now)).toBe(now)
      expect(formerName(now)).toBe(old)
    }
    for (const n of ['Stone trim', 'Stone trim (corner)', 'Oak chair']) expect([currentName(n), formerName(n)]).toEqual([n, n])
  })

  it('keeps the pieces, sizes and counts of a plan that was made with the old names', () => {
    const p = sanitizePlan({
      ...emptyPlan(),
      pieces: [{ id: 'a', name: 'Banquet', floor: 0, x: 3, y: 4, rot: 90, roomId: null }],
      sizes: { Banquet: [2, 3] },
      owned: { 'Flowerbed trim (wood) (4-tile)': 2 },
    })!
    expect(p.pieces[0]).toMatchObject({ name: 'Banquet table', x: 3, y: 4, rot: 90 })
    expect(p.sizes).toEqual({ 'Banquet table': [2, 3] })
    expect(p.owned).toEqual({ 'Wood trim (4-tile)': 2 })
  })

  it('has only new names in the size and look files', () => {
    for (const n of [...Object.keys(sizesJson.sizes), ...Object.keys(looksJson.looks)]) expect(currentName(n)).toBe(n)
  })

  it('does not take a page about building plans as furniture', () => {
    expect(parseBucketRows([{ 'furniture.page_name': "Furniture plans: Violet's Christmas Tree" }, { 'furniture.page_name': 'Oak chair' }]).map((f) => f.name)).toEqual(['Oak chair'])
  })
})
