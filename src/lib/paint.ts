// Painted surfaces: floors, walls, roofs and grass. All are drawn on a small canvas in the browser
// (no picture files, nothing from the game), and both the 2D plan and the 3D view use them.
import type { HouseStyle, RoofFace, WallFace } from '../data/houseStyles'
import { shade } from './furnitureLook'

export const css = (c: number) => '#' + c.toString(16).padStart(6, '0')

/** Main colour of each floor style. */
export const FLOOR_COLOURS: Record<string, number> = {
  wood: 0x8c6243,
  teak: 0xb5713d,
  mahogany: 0x55290f,
  'herringbone-light': 0xc98a52,
  'herringbone-dark': 0x5f3520,
  paving: 0xb29c8a,
  'grey-flagstone': 0x8b8687,
  'red-flagstone': 0xb28a7d,
  'dark-stone': 0x646a73,
  terracotta: 0xb97d5a,
  'kitchen-tile': 0xd9d6cf,
  'temple-tile': 0xc3a67c,
  straw: 0xb08a4c,
  mud: 0x7b4d3c,
}

/** One floor picture covers this many tiles in each direction, then it repeats. */
export const FLOOR_SPAN = 4
/** One wall picture covers this many tiles along the wall. */
export const WALL_SPAN = 4
/** One roof picture covers this many tiles. */
export const ROOF_SPAN = 4

type G = CanvasRenderingContext2D

function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)

function surface(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

/** Fine speckles, so a flat colour does not look like plastic. */
function grain(g: G, w: number, h: number, amount: number, rand: () => number) {
  const img = g.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * amount
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  g.putImageData(img, 0, 0)
}

/** Soft blotches of light and dark. They wrap around the edges, so the picture repeats with no seam. */
function blotches(g: G, w: number, h: number, n: number, strength: number, rand: () => number) {
  for (let i = 0; i < n; i++) {
    const r = (0.06 + rand() * 0.16) * w
    const x = rand() * w
    const y = rand() * h
    const tone = rand() > 0.5 ? '255,245,220' : '20,10,0'
    for (const dx of [-w, 0, w])
      for (const dy of [-h, 0, h]) {
        if (x + dx + r < 0 || x + dx - r > w || y + dy + r < 0 || y + dy - r > h) continue
        const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        grad.addColorStop(0, `rgba(${tone},${strength * rand()})`)
        grad.addColorStop(1, `rgba(${tone},0)`)
        g.fillStyle = grad
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      }
  }
}

/** One board with grain lines, a light edge and a dark edge. */
function board(g: G, x: number, y: number, w: number, h: number, colour: number, rand: () => number, along: 'x' | 'y') {
  g.fillStyle = css(colour)
  g.fillRect(x, y, w, h)
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = `rgba(${rand() > 0.4 ? '30,12,0' : '255,225,180'},${0.05 + rand() * 0.1})`
    g.lineWidth = 0.6 + rand() * 1.4
    const t = rand()
    const bend = (rand() - 0.5) * 7
    g.beginPath()
    if (along === 'x') {
      g.moveTo(x, y + t * h)
      g.quadraticCurveTo(x + w / 2, y + t * h + bend, x + w, y + t * h)
    } else {
      g.moveTo(x + t * w, y)
      g.quadraticCurveTo(x + t * w + bend, y + h / 2, x + t * w, y + h)
    }
    g.stroke()
  }
  g.restore()
  g.fillStyle = 'rgba(255,235,200,0.13)'
  if (along === 'x') g.fillRect(x, y, w, 1.4)
  else g.fillRect(x, y, 1.4, h)
  g.fillStyle = 'rgba(15,6,0,0.42)'
  if (along === 'x') {
    g.fillRect(x, y + h - 1.6, w, 1.6)
    g.fillRect(x + w - 1.4, y, 1.4, h)
  } else {
    g.fillRect(x + w - 1.6, y, 1.6, h)
    g.fillRect(x, y + h - 1.4, w, 1.4)
  }
}

/** Boards side by side over the whole picture, with end joints. */
function boards(g: G, w: number, h: number, width: number, colour: number, spread: number, rand: () => number, along: 'x' | 'y', joints = true) {
  const across = along === 'y' ? w : h
  const long = along === 'y' ? h : w
  for (let p = 0; p < across - 0.5; p += width) {
    const start = joints ? rand() * long : 0
    const cuts = joints ? [0, long * (0.4 + rand() * 0.2)] : [0]
    cuts.forEach((c, i) => {
      const len = (cuts[i + 1] ?? long) - c
      const tone = shade(colour, 1 - spread / 2 + rand() * spread)
      const at = (start + c) % long
      for (const o of [at, at - long]) {
        if (o + len <= 0 || o >= long) continue
        if (along === 'y') board(g, p, o, width, len, tone, rand, 'y')
        else board(g, o, p, len, width, tone, rand, 'x')
      }
    })
  }
}

/** Cut stones in rows, with a mortar line, a light top edge and a dark bottom edge. */
function stones(g: G, x0: number, y0: number, w: number, h: number, row: number, min: number, max: number, colour: number, spread: number, rand: () => number, joint = 2.5) {
  g.fillStyle = css(shade(colour, 0.52))
  g.fillRect(x0, y0, w, h)
  const rows = Math.max(1, Math.round(h / row))
  const rh = h / rows
  for (let r = 0; r < rows; r++) {
    const widths: number[] = []
    let sum = 0
    while (sum < w) {
      const s = min + rand() * (max - min)
      widths.push(s)
      sum += s
    }
    const k = w / sum
    const shift = rand() * w
    let x = 0
    for (const s of widths) {
      const sw = s * k
      const tone = shade(colour, 1 - spread / 2 + rand() * spread)
      const at = (x + shift) % w
      for (const o of [at, at - w]) {
        if (o + sw <= 0 || o >= w) continue
        const a = x0 + Math.max(0, o) + (o >= 0 ? joint / 2 : 0)
        const b = x0 + Math.min(w, o + sw) - (o + sw <= w ? joint / 2 : 0)
        if (b - a < 1) continue
        const y = y0 + r * rh + joint / 2
        const hh = rh - joint
        g.fillStyle = css(tone)
        g.fillRect(a, y, b - a, hh)
        g.fillStyle = 'rgba(255,255,245,0.2)'
        g.fillRect(a, y, b - a, 1.6)
        g.fillStyle = 'rgba(0,0,0,0.2)'
        g.fillRect(a, y + hh - 2, b - a, 2)
      }
      x += sw
    }
  }
}

const cache = new Map<string, HTMLCanvasElement>()
function once(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = cache.get(key)
  if (!c) cache.set(key, (c = make()))
  return c
}

/** The floor of a room, seen from above. It covers FLOOR_SPAN x FLOOR_SPAN tiles. */
export function floorCanvas(style: string): HTMLCanvasElement {
  return once(`floor|${style}`, () => {
    const N = 384
    const T = N / FLOOR_SPAN
    const [c, g] = surface(N, N)
    const rand = random(seedOf(style))
    const base = FLOOR_COLOURS[style] ?? FLOOR_COLOURS.wood
    if (/herringbone/.test(style)) {
      const rows = 12
      const rh = N / rows
      for (let col = 0; col < 4; col++) {
        const up = col % 2 === 0
        for (let r = -3; r < rows + 3; r++) {
          const tone = shade(base, 0.86 + random(seedOf(`${style}${col}|${(r + rows) % rows}`))() * 0.28)
          const x = col * T
          const y = r * rh
          const s = up ? -T * 0.62 : T * 0.62
          const y0 = up ? y + T * 0.62 : y
          g.beginPath()
          g.moveTo(x, y0)
          g.lineTo(x + T, y0 + s)
          g.lineTo(x + T, y0 + s + rh)
          g.lineTo(x, y0 + rh)
          g.closePath()
          g.fillStyle = css(tone)
          g.fill()
          g.strokeStyle = 'rgba(20,8,0,0.38)'
          g.lineWidth = 1.5
          g.stroke()
        }
      }
    } else if (/wood|teak|mahogany/.test(style)) {
      boards(g, N, N, T / 4, base, 0.26, rand, 'y')
    } else if (style === 'kitchen-tile') {
      for (let y = 0; y < 12; y++)
        for (let x = 0; x < 12; x++) {
          g.fillStyle = css(shade((x + y) % 2 ? 0xece9e2 : 0x857a72, 0.95 + rand() * 0.09))
          g.fillRect(x * 32, y * 32, 32, 32)
          g.strokeStyle = 'rgba(40,30,25,0.3)'
          g.lineWidth = 1
          g.strokeRect(x * 32 + 0.5, y * 32 + 0.5, 31, 31)
        }
    } else if (style === 'temple-tile') {
      g.fillStyle = css(shade(base, 0.62))
      g.fillRect(0, 0, N, N)
      const S = 64
      for (let y = 0; y < 6; y++)
        for (let x = 0; x < 6; x++) {
          const k = 13
          const [a, b] = [x * S + 2, y * S + 2]
          const e = S - 4
          g.fillStyle = css(shade(base, 0.94 + rand() * 0.16))
          g.beginPath()
          g.moveTo(a + k, b)
          g.lineTo(a + e - k, b)
          g.lineTo(a + e, b + k)
          g.lineTo(a + e, b + e - k)
          g.lineTo(a + e - k, b + e)
          g.lineTo(a + k, b + e)
          g.lineTo(a, b + e - k)
          g.lineTo(a, b + k)
          g.closePath()
          g.fill()
          g.strokeStyle = 'rgba(255,240,210,0.25)'
          g.lineWidth = 1.5
          g.stroke()
        }
    } else if (style === 'terracotta') {
      stones(g, 0, 0, N, N, 64, 64, 64, base, 0.2, rand, 3)
    } else if (style === 'straw' || style === 'mud') {
      g.fillStyle = css(base)
      g.fillRect(0, 0, N, N)
      if (style === 'mud') {
        for (let i = 0; i < 260; i++) {
          g.fillStyle = css(shade(base, 0.72 + rand() * 0.5))
          g.beginPath()
          g.ellipse(rand() * N, rand() * N, 4 + rand() * 11, 3 + rand() * 7, rand() * 3, 0, 7)
          g.fill()
        }
      } else {
        for (let i = 0; i < 2600; i++) {
          const x = rand() * N
          const y = rand() * N
          const a = rand() * Math.PI
          const l = 8 + rand() * 18
          g.strokeStyle = css(shade(base, 0.68 + rand() * 0.72))
          g.lineWidth = 1 + rand()
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
          g.stroke()
        }
      }
    } else if (style === 'paving') stones(g, 0, 0, N, N, 32, 32, 64, base, 0.13, rand, 2)
    else stones(g, 0, 0, N, N, 48, 40, 96, base, 0.22, rand, 2.5)
    blotches(g, N, N, 14, 0.12, rand)
    grain(g, N, N, 13, rand)
    return c
  })
}

/** Grass, seen from above. */
export function grassCanvas(): HTMLCanvasElement {
  return once('grass', () => {
    const N = 512
    const [c, g] = surface(N, N)
    const rand = random(77)
    g.fillStyle = '#5c7a26'
    g.fillRect(0, 0, N, N)
    blotches(g, N, N, 60, 0.16, rand)
    for (let i = 0; i < 7000; i++) {
      const x = rand() * N
      const y = rand() * N
      const t = rand()
      g.strokeStyle = t < 0.45 ? `rgba(60,88,20,${0.25 + rand() * 0.3})` : t < 0.9 ? `rgba(132,160,52,${0.16 + rand() * 0.28})` : `rgba(176,178,84,${0.2 + rand() * 0.2})`
      g.lineWidth = 0.8 + rand() * 1.2
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (rand() - 0.5) * 7, y - 3 - rand() * 7)
      g.stroke()
    }
    grain(g, N, N, 14, rand)
    return c
  })
}

/** Inside of a wall: plaster, a rail, dark panels and a base board. WALL_SPAN tiles wide. */
export function insideWallCanvas(s: HouseStyle): HTMLCanvasElement {
  return once(`in|${s.id}`, () => {
    const W = 512
    const H = 358
    const [c, g] = surface(W, H)
    const rand = random(seedOf(s.id))
    if (s.ground === 'logs') boards(g, W, H, H / 9, s.plaster, 0.2, rand, 'x')
    else {
      g.fillStyle = css(s.plaster)
      g.fillRect(0, 0, W, H)
      blotches(g, W, H, 34, 0.08, rand)
    }
    const rail = H * 0.7
    // Panels below the rail.
    g.save()
    g.translate(0, rail)
    for (let x = 0; x < 32; x++) board(g, x * 16, 0, 16, H - rail, shade(s.panel, 0.75 + rand() * 0.6), rand, 'y')
    g.restore()
    const beam = (y: number, h: number, tone = 1) => {
      board(g, 0, y, W, h, shade(s.trim, tone), rand, 'x')
      g.fillStyle = 'rgba(0,0,0,0.28)'
      g.fillRect(0, y + h, W, 5)
    }
    beam(rail - 6, 15)
    beam(H - 17, 17)
    beam(0, 26, 0.92)
    grain(g, W, H, 12, rand)
    return c
  })
}

function face(g: G, kind: WallFace, W: number, H: number, s: HouseStyle, rand: () => number) {
  if (kind === 'brick') stones(g, 0, 0, W, H, 20, 34, 52, s.wall, 0.16, rand, 2)
  else if (kind === 'logs') boards(g, W, H, H / 14, s.wall, 0.24, rand, 'x')
  else if (kind === 'planks') {
    boards(g, W, H, 26, s.wall, 0.5, rand, 'y', true)
  } else {
    g.fillStyle = css(s.wall)
    g.fillRect(0, 0, W, H)
    blotches(g, W, H, 30, 0.2, rand)
  }
  if (kind === 'planks' || kind === 'timber') {
    // Posts, beams and braces.
    const post = (x: number, w = 22) => {
      for (const o of [x - w / 2, x - w / 2 + W, x - w / 2 - W]) if (o + w > 0 && o < W) board(g, o, 0, w, H, s.timber, rand, 'y')
    }
    const brace = (x0: number, y0: number, x1: number, y1: number) => {
      g.strokeStyle = 'rgba(10,4,0,0.45)'
      g.lineWidth = 19
      g.beginPath()
      g.moveTo(x0, y0 + 2)
      g.lineTo(x1, y1 + 2)
      g.stroke()
      g.strokeStyle = css(shade(s.timber, 0.95))
      g.lineWidth = 15
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
    }
    brace(0, H * 0.5, W * 0.17, 0)
    brace(W, H * 0.5, W * 0.83, 0)
    if (kind === 'timber') {
      post(W / 2, 18)
      board(g, 0, H * 0.52, W, 15, s.timber, rand, 'x')
    }
    post(0)
    board(g, 0, 0, W, 24, s.timber, rand, 'x')
  }
  if (kind === 'logs') for (const x of [0, W / 2]) for (const o of [x - 12, x - 12 + W]) board(g, o, 0, 24, H, shade(s.timber, 0.9), rand, 'y')
}

/** Outside of a wall, one floor high. The ground floor has a stone base (or is all stone). */
export function outsideWallCanvas(s: HouseStyle, groundFloor: boolean): HTMLCanvasElement {
  return once(`out|${s.id}|${groundFloor}`, () => {
    const W = 512
    const H = 384
    const [c, g] = surface(W, H)
    const rand = random(seedOf(s.id) + (groundFloor ? 1 : 2))
    if (groundFloor && s.ground === 'stone') {
      stones(g, 0, 0, W, H, 30, 40, 84, s.stone, 0.24, rand, 3)
      board(g, 0, 0, W, 24, s.timber, rand, 'x')
    } else {
      face(g, groundFloor ? (s.ground as WallFace) : s.upper, W, H, s, rand)
      if (groundFloor && s.ground !== 'logs') {
        const h = H * 0.24
        stones(g, 0, H - h, W, h, 31, 40, 80, s.stone, 0.26, rand, 3)
        g.fillStyle = 'rgba(0,0,0,0.25)'
        g.fillRect(0, H - h - 3, W, 3)
      }
    }
    // The wall is a little darker near the ground.
    const grad = g.createLinearGradient(0, H * 0.6, 0, H)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(1, 'rgba(0,0,0,0.2)')
    g.fillStyle = grad
    g.fillRect(0, 0, W, H)
    grain(g, W, H, 13, rand)
    return c
  })
}

/** Roof cover. The top of the picture points to the ridge. */
export function roofCanvas(kind: RoofFace, colour: number): HTMLCanvasElement {
  return once(`roof|${kind}|${colour}`, () => {
    const N = 384
    const [c, g] = surface(N, N)
    const rand = random(colour)
    if (kind === 'thatch') {
      g.fillStyle = css(colour)
      g.fillRect(0, 0, N, N)
      for (let i = 0; i < 5200; i++) {
        const x = rand() * N
        const y = rand() * N
        g.strokeStyle = css(shade(colour, 0.66 + rand() * 0.6))
        g.lineWidth = 1 + rand() * 1.4
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + (rand() - 0.5) * 7, y + 12 + rand() * 22)
        g.stroke()
      }
      // Thick layers, as in the game: a light round top and a dark edge below.
      const layers = 4
      for (let i = 0; i < layers; i++) {
        const h = N / layers
        const grad = g.createLinearGradient(0, i * h, 0, (i + 1) * h)
        grad.addColorStop(0, 'rgba(40,20,0,0.55)')
        grad.addColorStop(0.14, 'rgba(60,34,8,0.12)')
        grad.addColorStop(0.55, 'rgba(255,236,180,0.2)')
        grad.addColorStop(1, 'rgba(255,240,190,0.02)')
        g.fillStyle = grad
        g.fillRect(0, i * h, N, h)
      }
    } else if (kind === 'boards') boards(g, N, N, 24, colour, 0.36, rand, 'x', true)
    else {
      const rows = 16
      const rh = N / rows
      const tw = N / 16
      for (let r = 0; r < rows; r++)
        for (let i = -1; i < 17; i++) {
          const x = i * tw + (r % 2 ? tw / 2 : 0)
          const y = r * rh
          const tone = random(seedOf(`${r}|${(i + 16) % 16}`))()
          g.fillStyle = css(shade(colour, 0.76 + tone * 0.46))
          g.fillRect(x, y, tw, rh)
          g.fillStyle = 'rgba(0,0,0,0.42)'
          g.fillRect(x, y + rh - 3.5, tw, 3.5)
          g.fillRect(x, y, 1.4, rh)
          g.fillStyle = 'rgba(255,255,255,0.09)'
          g.fillRect(x + 2, y + rh - 7, tw - 3, 2.5)
        }
    }
    grain(g, N, N, 13, rand)
    return c
  })
}

const urls = new Map<HTMLCanvasElement, string>()
/** A canvas as a picture address, for an SVG pattern or a CSS background. */
export function canvasUrl(c: HTMLCanvasElement): string {
  let u = urls.get(c)
  if (!u) urls.set(c, (u = c.toDataURL('image/jpeg', 0.9)))
  return u
}
