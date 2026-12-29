import { describe, expect, it } from 'vitest'
import { hiddenFaces, modelFlames, modelLayers, partsOf } from './modelDetails'
import { trueColour, type PlainMesh } from './modelSurface'

/** Boxes from [x0, x1, y0, y1, z0, z1] with one colour each. */
function boxes(...list: { box: number[]; rgb: number[] }[]): PlainMesh {
  const position: number[] = []
  const rgba: number[] = []
  const index: number[] = []
  const quads = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
  for (const { box, rgb } of list) {
    const at = position.length / 3
    for (let i = 0; i < 8; i++) {
      position.push(box[i & 4 ? 1 : 0], box[i & 2 ? 3 : 2], box[i & 1 ? 5 : 4])
      rgba.push(...rgb, 255)
    }
    for (const [a, b, c, d] of quads) index.push(at + a, at + b, at + c, at + a, at + c, at + d)
  }
  return { position: new Float32Array(position), rgba: new Uint8Array(rgba), index: new Uint32Array(index) }
}
const WAX = { box: [-0.06, 0.06, 0, 0.4, -0.06, 0.06], rgb: [176, 152, 120] }
const WICK = { box: [-0.01, 0.01, 0.4, 0.46, -0.01, 0.01], rgb: [0, 0, 0] }

describe('modelDetails', () => {
  it('finds the connected parts', () => {
    const parts = partsOf(boxes(WAX, { box: [0.5, 0.7, 0, 0.2, 0, 0.2], rgb: [10, 20, 30] }))
    expect(parts).toHaveLength(2)
    expect(parts.map((p) => p.faces.length)).toEqual([12, 12])
    expect(parts[1].colour).toEqual([10, 20, 30])
  })

  it('puts a flame on each wick, and none on an unlit candle', () => {
    const two = boxes(WAX, WICK, { box: [0.2, 0.3, 0, 0.2, 0, 0.1], rgb: WAX.rgb }, { box: [0.24, 0.26, 0.2, 0.3, 0.04, 0.06], rgb: [0, 0, 0] })
    const lit = modelFlames('Candles (2 candles)', two)!
    expect(lit).toHaveLength(2)
    expect(lit[0].at[1]).toBeCloseTo(0.46)
    expect(lit[1].at[1]).toBeCloseTo(0.3)
    expect(modelFlames('Blue candles (2 candles)', two)![0].colour).not.toBe(lit[0].colour)
    expect(modelFlames('Chaotic candle (unlit)', two)).toEqual([])
    expect(modelFlames('Oak chair', two)).toBeNull()
  })

  it('puts a painting on the canvas and not on the frame', () => {
    // A wall model: its front is at +x.
    const mesh = boxes({ box: [-0.45, -0.35, 1, 2, -0.5, 0.5], rgb: [60, 40, 20] })
    const [layer] = modelLayers('Lumbridge painting (furniture)', mesh)
    expect(layer.picture?.key).toBeTruthy()
    expect(layer.faces).toHaveLength(2)
    expect(hiddenFaces('Lumbridge painting (furniture)', mesh, [layer]).size).toBe(2)
  })

  it('gives a frame with no field the swirl of the house portal', () => {
    const frame = boxes({ box: [-1, -0.8, 0, 2, -0.1, 0.1], rgb: [120, 120, 120] })
    expect(modelLayers('House portal (marble)', frame)[0].disc?.r).toBeGreaterThan(0.5)
    expect(modelLayers('Marble portal', frame)).toHaveLength(0)
  })
})

describe('trueColour', () => {
  const spot = { pick: 3, y: 0.5, away: 0.1, up: 0, top: 0.8, wide: 0.1, high: 0.4, middle: 0.5 } as Parameters<typeof trueColour>[2]
  it('keeps wood as it is', () => {
    expect(trueColour('oak chair', [120, 80, 50], spot)).toEqual([120, 80, 50])
  })
  it('keeps a pot a pot', () => {
    expect(trueColour('stacked ceramic flower pots (level 8)', [150, 150, 150], spot)).toEqual([150, 150, 150])
  })
  it('paints orange candles orange', () => {
    const [r, , b] = trueColour('orange candles (2 candles)', [184, 160, 128], spot)
    expect(r).toBeGreaterThan(b * 1.5)
  })
})
