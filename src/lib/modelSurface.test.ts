import { describe, expect, it } from 'vitest'
import { refineMesh, surfaceOf, SURFACE, type PlainMesh } from './modelSurface'

/** Two faces that share the edge from (0,0,0) to (1,0,0). `lift`: height of the second face at its far side. */
function fold(lift: number, colour = [120, 80, 40]): PlainMesh {
  return {
    position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, lift, -1]),
    rgba: new Uint8Array(Array.from({ length: 6 }, () => [...colour, 255]).flat()),
    index: new Uint32Array([0, 2, 1, 3, 5, 4]),
  }
}

describe('refineMesh', () => {
  it('makes one smooth normal where two faces are almost level', () => {
    const { normal } = refineMesh('Oak table', fold(-0.2))
    // Corner 0 of the first face and corner 2 of the second face are the same point.
    expect([...normal.slice(0, 3)]).toEqual([...normal.slice(15, 18)])
  })
  it('keeps a sharp corner sharp', () => {
    const { normal } = refineMesh('Oak table', fold(-4))
    expect(normal[1]).toBeCloseTo(1)
    expect(Math.abs(normal[16])).toBeLessThan(0.5)
  })
  it('makes an inner corner darker than an outer edge', () => {
    const inner = refineMesh('Oak table', fold(1)).surface[1]
    const outer = refineMesh('Oak table', fold(-1)).surface[1]
    expect(inner).toBeLessThan(1)
    expect(outer).toBeGreaterThan(inner)
  })
  it('gives colour to white flowers, and leaves other white things alone', () => {
    const white = [248, 248, 248]
    const rose = refineMesh('Roses (furniture)', fold(0.1, white)).rgba
    expect(Math.min(rose[0], rose[1], rose[2])).toBeLessThan(120)
    expect([...refineMesh('White picket fence', fold(0.1, white)).rgba.slice(0, 3)]).toEqual(white)
  })
})

describe('surfaceOf', () => {
  it('finds the material from the name and the colour', () => {
    expect(surfaceOf('Oak table', 120, 80, 40)).toBe(SURFACE.wood)
    expect(surfaceOf('Rune armour stand', 60, 110, 130)).toBe(SURFACE.metal)
    expect(surfaceOf('Large statue', 120, 120, 124)).toBe(SURFACE.stone)
    expect(surfaceOf('Oak tree (furniture)', 70, 110, 50)).toBe(SURFACE.leaf)
    expect(surfaceOf('Eternal armchair', 60, 60, 160)).toBe(SURFACE.cloth)
  })
})
