import { describe, expect, it } from 'vitest'
import { insidePath, pathInfo, pathStones, stonesPath, turnTransform, type PathInfo, type PathVariant } from './paths'

const info = (variant: PathVariant, seed = 1): PathInfo => ({ variant, dark: false, seed })

describe('pathInfo', () => {
  const variants = ['curved', 'diagonal 1', 'diagonal 2', 'edge', 'end', 'straight', 'thin']
  it('recognises the 14 cobblestone path names', () => {
    for (const shade of ['Dark', 'Light']) {
      for (const v of variants) {
        const i = pathInfo(`${shade} cobblestone path (${v})`)
        expect(i, `${shade} ${v}`).not.toBeNull()
        expect(i!.dark).toBe(shade === 'Dark')
        expect(i!.variant).toBe(v.startsWith('diagonal') ? 'diagonal' : v)
      }
    }
  })

  it('treats diagonal 1 and 2 as the same variant with different seeds', () => {
    const a = pathInfo('Dark cobblestone path (diagonal 1)')!
    const b = pathInfo('Dark cobblestone path (diagonal 2)')!
    expect(a.variant).toBe(b.variant)
    expect(a.seed).not.toBe(b.seed)
  })

  it('gives null for other names', () => {
    expect(pathInfo('Oak table')).toBeNull()
    expect(pathInfo('Dark cobblestone path')).toBeNull()
    expect(pathInfo('Dark cobblestone path (round)')).toBeNull()
  })
})

describe('insidePath', () => {
  it('straight covers the whole footprint', () => {
    for (const [x, y] of [[0, 0], [1, 1], [2, 2], [0.1, 1.9]]) expect(insidePath('straight', x, y, 2, 2)).toBe(true)
    expect(insidePath('straight', 2.1, 1, 2, 2)).toBe(false)
    expect(insidePath('straight', 1, -0.1, 2, 2)).toBe(false)
  })

  it('thin is only the middle column', () => {
    expect(insidePath('thin', 1, 1, 2, 2)).toBe(true)
    expect(insidePath('thin', 0.2, 1, 2, 2)).toBe(false)
    expect(insidePath('thin', 1.8, 1, 2, 2)).toBe(false)
  })

  it('edge is the left part', () => {
    expect(insidePath('edge', 0.5, 1, 2, 2)).toBe(true)
    expect(insidePath('edge', 1.5, 1, 2, 2)).toBe(false)
  })

  it('curved is a quarter ring around the bottom-right corner', () => {
    expect(insidePath('curved', 1, 3.5, 4, 4)).toBe(true)
    expect(insidePath('curved', 3.5, 1, 4, 4)).toBe(true)
    expect(insidePath('curved', 0.5, 0.5, 4, 4)).toBe(false)
    expect(insidePath('curved', 3.5, 3.5, 4, 4)).toBe(false)
  })

  it('end is wider than its 1x2 footprint at the top', () => {
    expect(insidePath('end', -0.3, 0.2, 1, 2)).toBe(true)
    expect(insidePath('end', -0.3, 1.4, 1, 2)).toBe(false)
  })
})

describe('pathStones', () => {
  it('is deterministic', () => {
    const a = pathStones(info('straight'), 2, 2)
    const b = pathStones(info('straight'), 2, 2)
    expect(b).toEqual(a)
    expect(stonesPath(b)).toBe(stonesPath(a))
  })

  it('differs for two diagonal seeds', () => {
    expect(stonesPath(pathStones(info('diagonal', 1), 2, 2))).not.toBe(stonesPath(pathStones(info('diagonal', 2), 2, 2)))
  })

  it('puts every stone centre inside the path', () => {
    const cases: [PathVariant, number, number][] = [['straight', 2, 2], ['thin', 2, 2], ['edge', 2, 2], ['diagonal', 2, 2], ['curved', 4, 4], ['end', 1, 2]]
    for (const [v, w, h] of cases) {
      const stones = pathStones(info(v), w, h)
      expect(stones.length, v).toBeGreaterThan(0)
      for (const s of stones) expect(insidePath(v, s.x, s.y, w, h), v).toBe(true)
    }
  })

  it('gives a 2x2 straight piece between 10 and 20 stones', () => {
    const n = pathStones(info('straight'), 2, 2).length
    expect(n).toBeGreaterThanOrEqual(10)
    expect(n).toBeLessThanOrEqual(20)
  })
})

describe('stonesPath', () => {
  it('starts with M and has one Z per stone', () => {
    const stones = pathStones(info('straight'), 2, 2)
    const d = stonesPath(stones)
    expect(d.startsWith('M')).toBe(true)
    expect(d.split('Z').length - 1).toBe(stones.length)
  })

  it('is an empty string for no stones', () => {
    expect(stonesPath([])).toBe('')
  })
})

describe('turnTransform', () => {
  it('places the footprint for each of the 4 turns', () => {
    expect(turnTransform(5, 6, 2, 3, 0)).toBe('translate(5,6)')
    expect(turnTransform(5, 6, 2, 3, 90)).toBe('translate(7,6) rotate(90)')
    expect(turnTransform(5, 6, 2, 3, 180)).toBe('translate(7,9) rotate(180)')
    expect(turnTransform(5, 6, 2, 3, 270)).toBe('translate(5,9) rotate(270)')
  })
})
