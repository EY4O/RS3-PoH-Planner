import { describe, expect, it } from 'vitest'
import furnJson from '../../public/data/furniture.json'
import sizesJson from '../../public/data/sizes.json'
import { ASH, DIAL, EMBER, graveWords, NET, rugPicture, SHADOW, signPicture, SOIL, swirl, wallPicture, type Picture } from './pictures'

// Only pieces with a known size: a new piece on the wiki must not stop the daily deploy.
const rows = (furnJson.items as unknown as [string, string, string][]).filter(([n]) => n in sizesJson.sizes)
const names = (test: RegExp) => rows.map((r) => r[0]).filter((n) => test.test(n))

/** A canvas that counts what is painted, and refuses a number that is not a number. */
function fakeCanvas() {
  let painted = 0
  const stop = { addColorStop: (at: number, colour: string) => {
    if (!(at >= 0 && at <= 1) || /NaN|undefined/.test(colour)) throw new Error(`colour stop ${at} ${colour}`)
  } }
  const g = new Proxy({} as Record<string | symbol, unknown>, {
    get: (own, key) => {
      if (key in own) return own[key]
      return (...args: unknown[]) => {
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${String(key)} got ${a}`)
        if (/^(fill|stroke|fillRect|fillText|strokeRect)$/.test(String(key))) painted++
        if (/Gradient$/.test(String(key))) return stop
        if (key === 'measureText') return { width: 10 }
        return undefined
      }
    },
    set: (own, key, value) => {
      if (/NaN|undefined/.test(String(value))) throw new Error(`${String(key)} = ${String(value)}`)
      own[key] = value
      return true
    },
  })
  return { g: g as unknown as CanvasRenderingContext2D, count: () => painted }
}
function paints(p: Picture, name: string) {
  for (const [w, h] of [[512, 320], [200, 512]]) {
    const c = fakeCanvas()
    p.draw(c.g, w, h, name)
    expect(c.count(), name).toBeGreaterThan(0)
  }
}

describe('pictures', () => {
  it('has a drawing for each rug', () => {
    const rugs = names(/\brug\b/i)
    expect(rugs.length).toBeGreaterThan(30)
    for (const n of rugs) {
      const p = rugPicture(n)
      if (/bearskin/i.test(n)) continue
      expect(p, n).toBeTruthy()
      paints(p!, n)
    }
  })

  it('has a drawing for the snowy marks and the peppermint rugs', () => {
    for (const n of ['Large peppermint rug', 'Small peppermint rug', 'Snowy boot footprints', 'Snowy reindeer hoof prints']) paints(rugPicture(n)!, n)
  })

  it('has a drawing for each painting, portrait, mural, map and web', () => {
    const all = names(/painting \(|painting$|portrait|mural|\bmaps?\b|cobweb|dartboard|certificate/i)
    expect(all.length).toBeGreaterThan(30)
    for (const n of all) {
      const p = wallPicture(n)
      expect(p, n).toBeTruthy()
      paints(p!, n)
    }
  })

  it('gives different paintings different pictures', () => {
    const all = names(/painting|portrait/i).filter((n) => !/easel/i.test(n))
    expect(new Set(all.map((n) => wallPicture(n)?.key)).size).toBe(all.length)
  })

  it('draws the parts of the models', () => {
    for (const p of [SOIL, ASH, SHADOW, DIAL, EMBER, NET, swirl(0x7a34d0), swirl(0x2cb83c)]) paints(p, 'x')
    for (const n of names(/spooky tombstone/i)) paints(graveWords(n), n)
    for (const n of names(/chaotic candle/i)) paints(signPicture(n)!, n)
  })
})
