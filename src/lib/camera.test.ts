import { describe, expect, it } from 'vitest'
import { PLOT_SIZE } from '../data/rooms'
import { MAX_S, MIN_S, fitCamera, zoomCamera, type Camera } from './camera'

describe('fitCamera', () => {
  it('centres on the plot and fits the smaller side with a margin', () => {
    const c = fitCamera(1020, 800)
    expect(c.cx).toBe(PLOT_SIZE / 2)
    expect(c.cy).toBe(PLOT_SIZE / 2)
    expect(c.s).toBeCloseTo(800 / (PLOT_SIZE + 3))
  })

  it('never goes below the minimum scale', () => {
    expect(fitCamera(10, 10).s).toBe(MIN_S)
  })
})

describe('zoomCamera', () => {
  const cam: Camera = { cx: 24, cy: 24, s: 20 }

  it('multiplies the scale by the factor', () => {
    expect(zoomCamera(cam, 2).s).toBe(40)
  })

  it('keeps the point under the pointer fixed on screen', () => {
    const px = 10
    const py = 30
    const z = zoomCamera(cam, 1.5, px, py)
    expect((px - z.cx) * z.s).toBeCloseTo((px - cam.cx) * cam.s)
    expect((py - z.cy) * z.s).toBeCloseTo((py - cam.cy) * cam.s)
  })

  it('zooms about the centre when there is no pointer', () => {
    const z = zoomCamera(cam, 2)
    expect(z.cx).toBeCloseTo(cam.cx)
    expect(z.cy).toBeCloseTo(cam.cy)
  })

  it('clamps to MIN_S and MAX_S', () => {
    expect(zoomCamera(cam, 0.0001).s).toBe(MIN_S)
    expect(zoomCamera(cam, 1000).s).toBe(MAX_S)
  })

  it('keeps the pointer point fixed even when the scale is clamped', () => {
    const z = zoomCamera({ cx: 24, cy: 24, s: 100 }, 5, 10, 10)
    expect(z.s).toBe(MAX_S)
    expect((10 - z.cx) * z.s).toBeCloseTo((10 - 24) * 100)
  })
})
