// The planner's own drawings for furniture that is mostly a picture: paintings, rugs, signs, maps,
// the dartboard. Each one is drawn on a canvas in the browser, so there are no picture files.
// No three.js here: pictureMaterial.ts makes the materials.

type Ctx = CanvasRenderingContext2D
type Draw = (g: Ctx, w: number, h: number, name: string) => void

export interface Picture {
  /** Pictures with the same key are the same drawing. */
  key: string
  draw: Draw
  /** Some parts are not covered: the edge of a hide, the holes of a web. */
  cut?: boolean
  /** Soft edges (smoke, ash, a shadow): real transparency and not a sharp cut. */
  soft?: boolean
  /** It shines in the dark. */
  glow?: number
}

// ---------------------------------------------------------------- helpers

/** The same numbers on each run, so a picture never changes. */
function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const seedOf = (text: string) => [...text].reduce((s, c) => (Math.imul(s, 31) + c.charCodeAt(0)) >>> 0, 7)

function fade(g: Ctx, h: number, ...stops: string[]) {
  const f = g.createLinearGradient(0, 0, 0, h)
  stops.forEach((c, i) => f.addColorStop(i / Math.max(1, stops.length - 1), c))
  return f
}
function fill(g: Ctx, w: number, h: number, style: string | CanvasGradient) {
  g.fillStyle = style
  g.fillRect(0, 0, w, h)
}
/** A closed shape from points in parts of the size (0 to 1). */
function poly(g: Ctx, w: number, h: number, colour: string, pts: number[]) {
  g.fillStyle = colour
  g.beginPath()
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] * w, pts[i + 1] * h)
  g.closePath()
  g.fill()
}
function disc(g: Ctx, colour: string, x: number, y: number, rx: number, ry = rx, turn = 0) {
  g.fillStyle = colour
  g.beginPath()
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), turn, 0, Math.PI * 2)
  g.fill()
}
function halo(g: Ctx, rgb: string, x: number, y: number, r: number, a = 0.8) {
  const f = g.createRadialGradient(x, y, 0, x, y, r)
  f.addColorStop(0, `rgba(${rgb},${a})`)
  f.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = f
  g.fillRect(x - r, y - r, r * 2, r * 2)
}
function line(g: Ctx, colour: string, width: number, pts: number[]) {
  g.strokeStyle = colour
  g.lineWidth = width
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
  g.stroke()
}
/** A line of hills from the left side to the right side. */
function hills(g: Ctx, w: number, h: number, colour: string, base: number, high: number, seed: number, sharp = false) {
  const r = random(seed)
  const n = sharp ? 9 : 5
  const at = Array.from({ length: n + 1 }, (_, i) => base - high * (sharp ? (i % 2 ? 0.5 + r() * 0.5 : r() * 0.35) : r()))
  g.fillStyle = colour
  g.beginPath()
  g.moveTo(0, h)
  g.lineTo(0, at[0] * h)
  for (let i = 1; i <= n; i++) {
    if (sharp) g.lineTo((i / n) * w, at[i] * h)
    else g.bezierCurveTo(((i - 0.5) / n) * w, at[i - 1] * h, ((i - 0.5) / n) * w, at[i] * h, (i / n) * w, at[i] * h)
  }
  g.lineTo(w, h)
  g.fill()
}
/** Short brush strokes over the whole picture, and darker corners: it looks painted and not printed. */
function brush(g: Ctx, w: number, h: number, seed: number) {
  const r = random(seed)
  for (let i = 0; i < 520; i++) {
    const [x, y, a] = [r() * w, r() * h, r() * 0.8 - 0.4]
    const l = (0.02 + r() * 0.05) * w
    line(g, r() < 0.5 ? 'rgba(255,240,214,0.055)' : 'rgba(20,12,24,0.075)', 1.5 + r() * 4, [x, y, x + Math.cos(a) * l, y + Math.sin(a) * l])
  }
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.56)
  v.addColorStop(0, 'rgba(12,6,10,0)')
  v.addColorStop(1, 'rgba(12,6,10,0.55)')
  fill(g, w, h, v)
}
function tree(g: Ctx, x: number, y: number, s: number, trunk: string, leaf: string | null, seed: number) {
  const r = random(seed)
  const limb = (x0: number, y0: number, a: number, l: number, t: number) => {
    const [x1, y1] = [x0 + Math.cos(a) * l, y0 + Math.sin(a) * l]
    line(g, trunk, t, [x0, y0, x1, y1])
    if (t > 1.2) for (const side of [-1, 1]) limb(x1, y1, a + side * (0.3 + r() * 0.45), l * (0.62 + r() * 0.16), t * 0.58)
    else if (leaf) disc(g, leaf, x1, y1, s * 0.12, s * 0.09)
  }
  limb(x, y, -Math.PI / 2 + (r() - 0.5) * 0.3, s * 0.36, s * 0.09)
}
function house(g: Ctx, x: number, y: number, s: number, wall: string, roof: string, light: string) {
  g.fillStyle = wall
  g.fillRect(x - s * 0.5, y - s * 0.55, s, s * 0.55)
  poly(g, 1, 1, roof, [x - s * 0.64, y - s * 0.5, x - s * 0.36, y - s * 0.98, x + s * 0.36, y - s * 0.98, x + s * 0.64, y - s * 0.5])
  g.fillStyle = light
  g.fillRect(x - s * 0.36, y - s * 0.38, s * 0.2, s * 0.18)
  g.fillRect(x + s * 0.18, y - s * 0.38, s * 0.2, s * 0.18)
  g.fillStyle = 'rgba(20,12,8,0.8)'
  g.fillRect(x - s * 0.09, y - s * 0.36, s * 0.19, s * 0.36)
}

// ---------------------------------------------------------------- paintings

interface Sitter {
  back: [string, string]
  skin: string
  hair: string
  coat: string
  /** Part of the size that the head moves to the side. */
  x?: number
  s?: number
  beard?: boolean
  crown?: boolean
  long?: boolean
  horns?: boolean
}
function sitter(g: Ctx, w: number, h: number, p: Sitter) {
  const s = Math.min(w, h * 0.82) * (p.s ?? 1)
  const [cx, cy] = [w * (p.x ?? 0.5), h * 0.4]
  // Shoulders, neck, hair at the back, face.
  g.fillStyle = p.coat
  g.beginPath()
  g.moveTo(cx - s * 0.5, h)
  g.bezierCurveTo(cx - s * 0.46, h * 0.72, cx - s * 0.2, cy + s * 0.32, cx, cy + s * 0.3)
  g.bezierCurveTo(cx + s * 0.2, cy + s * 0.32, cx + s * 0.46, h * 0.72, cx + s * 0.5, h)
  g.fill()
  if (p.long) disc(g, p.hair, cx, cy + s * 0.1, s * 0.25, s * 0.36)
  poly(g, 1, 1, p.skin, [cx - s * 0.075, cy + s * 0.12, cx + s * 0.075, cy + s * 0.12, cx + s * 0.11, cy + s * 0.36, cx, cy + s * 0.44, cx - s * 0.11, cy + s * 0.36])
  disc(g, p.hair, cx, cy - s * 0.04, s * 0.2, s * 0.24)
  disc(g, p.skin, cx, cy + s * 0.03, s * 0.15, s * 0.2)
  // The light comes from the left: the other side of the face is dark.
  g.save()
  g.beginPath()
  g.ellipse(cx, cy + s * 0.03, s * 0.15, s * 0.2, 0, 0, Math.PI * 2)
  g.clip()
  disc(g, 'rgba(30,12,16,0.36)', cx + s * 0.16, cy + s * 0.05, s * 0.13, s * 0.26)
  disc(g, p.hair, cx - s * 0.02, cy - s * 0.17, s * 0.19, s * 0.09, -0.15)
  if (p.beard) {
    disc(g, p.hair, cx, cy + s * 0.21, s * 0.16, s * 0.12)
  }
  g.restore()
  if (p.beard) disc(g, p.hair, cx, cy + s * 0.25, s * 0.1, s * 0.13)
  for (const e of [-1, 1]) {
    line(g, 'rgba(30,16,14,0.85)', s * 0.014, [cx + e * s * 0.035, cy - s * 0.035, cx + e * s * 0.095, cy - s * 0.04])
    disc(g, 'rgba(24,14,14,0.9)', cx + e * s * 0.063, cy, s * 0.018, s * 0.012)
  }
  line(g, 'rgba(70,28,22,0.5)', s * 0.014, [cx + s * 0.004, cy + s * 0.01, cx + s * 0.018, cy + s * 0.075, cx - s * 0.008, cy + s * 0.08])
  line(g, 'rgba(120,40,36,0.8)', s * 0.016, [cx - s * 0.04, cy + s * 0.125, cx, cy + s * 0.13, cx + s * 0.04, cy + s * 0.12])
  // Collar and the light edge of the coat.
  line(g, 'rgba(255,230,180,0.35)', s * 0.02, [cx - s * 0.2, cy + s * 0.36, cx, cy + s * 0.52, cx + s * 0.2, cy + s * 0.36])
  if (p.crown) {
    const top = cy - s * 0.2
    poly(g, 1, 1, '#d8a83c', [cx - s * 0.17, top + s * 0.06, cx - s * 0.19, top - s * 0.1, cx - s * 0.09, top - s * 0.03, cx, top - s * 0.14, cx + s * 0.09, top - s * 0.03, cx + s * 0.19, top - s * 0.1, cx + s * 0.17, top + s * 0.06])
    for (const x of [-0.1, 0, 0.1]) disc(g, '#9a2430', cx + x * s, top + s * 0.015, s * 0.018)
  }
  if (p.horns) for (const e of [-1, 1]) poly(g, 1, 1, p.skin, [cx + e * s * 0.13, cy - s * 0.02, cx + e * s * 0.27, cy - s * 0.12, cx + e * s * 0.14, cy + s * 0.06])
}
const portrait = (...people: Sitter[]): Draw => (g, w, h, name) => {
  fill(g, w, h, people[0].back[0])
  halo(g, people[0].back[1], w * 0.42, h * 0.36, Math.max(w, h) * 0.62, 0.95)
  for (const p of people) sitter(g, w, h, p)
  brush(g, w, h, seedOf(name))
}
/** A person in a long robe, seen from far away. */
function robed(g: Ctx, x: number, y: number, s: number, robe: string, head: string) {
  g.fillStyle = robe
  g.beginPath()
  g.moveTo(x - s * 0.24, y)
  g.bezierCurveTo(x - s * 0.16, y - s * 0.5, x - s * 0.13, y - s * 0.74, x, y - s * 0.8)
  g.bezierCurveTo(x + s * 0.13, y - s * 0.74, x + s * 0.16, y - s * 0.5, x + s * 0.24, y)
  g.fill()
  disc(g, head, x, y - s * 0.87, s * 0.085, s * 0.11)
}
const purpleScene = (light: string, moon: boolean): Draw => (g, w, h, name) => {
  fill(g, w, h, fade(g, h, '#241050', '#5a1e9a', '#2a1244'))
  const r = random(seedOf(name))
  for (let i = 0; i < 9; i++) {
    const x = r() * w
    poly(g, 1, 1, i % 2 ? 'rgba(170,70,230,0.3)' : 'rgba(18,8,40,0.55)', [x, 0, x + w * 0.12, 0, x + w * (r() - 0.3), h, x + w * (r() - 0.5), h])
  }
  if (moon) {
    disc(g, '#e8e0ff', w * 0.24, h * 0.17, Math.min(w, h) * 0.13)
    disc(g, '#2c1258', w * 0.29, h * 0.15, Math.min(w, h) * 0.115)
  }
  halo(g, light, w * 0.62, h * 0.42, w * 0.42, 0.8)
  const s = Math.min(h * 0.8, w * 0.9)
  robed(g, w * 0.7, h * 1.02, s * 0.95, '#0f3a3a', '#54b88a')
  robed(g, w * 0.45, h * 1.02, s * 0.62, '#1a0c30', '#c89a7a')
  robed(g, w * 0.26, h * 1.02, s * 0.72, '#2a1048', '#b88a70')
  robed(g, w * 0.1, h * 1.02, s * 0.66, '#180a2c', '#b88a70')
  brush(g, w, h, seedOf(name))
}

const PAINTINGS: [RegExp, Draw][] = [
  [/desert/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#4a3a6a', '#c8705a', '#f0b070', '#c88a50'))
    halo(g, '255,226,160', w * 0.55, h * 0.4, w * 0.3)
    disc(g, '#ffeabc', w * 0.55, h * 0.4, h * 0.06)
    poly(g, w, h, '#a86a4a', [0.1, 0.62, 0.27, 0.34, 0.46, 0.62])
    poly(g, w, h, '#74443e', [0.27, 0.34, 0.46, 0.62, 0.32, 0.62])
    hills(g, w, h, '#a8683e', 0.66, 0.1, 4)
    hills(g, w, h, '#6e402e', 0.86, 0.14, 9)
    tree(g, w * 0.84, h * 0.86, h * 0.5, '#3a2420', null, 5)
  }],
  [/isafdar/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#cfe4e0', '#7ab0a8', '#2c5a4a', '#143028'))
    hills(g, w, h, '#8a7a96', 0.5, 0.3, 3, true)
    hills(g, w, h, '#3a6a4c', 0.62, 0.16, 8)
    halo(g, '220,255,220', w * 0.52, h * 0.5, w * 0.22, 0.6)
    disc(g, '#5fa8a0', w * 0.5, h * 0.86, w * 0.28, h * 0.1)
    poly(g, w, h, '#0e2420', [0, 0, 0.3, 0, 0.2, 0.3, 0.26, 0.6, 0.12, 1, 0, 1])
    poly(g, w, h, '#0e2420', [1, 0, 0.72, 0, 0.82, 0.34, 0.76, 0.62, 0.9, 1, 1, 1])
  }],
  [/karamja/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#7ab4dc', '#d8e8e0', '#5ab0a8', '#2a7a80'))
    hills(g, w, h, '#6a7aa0', 0.5, 0.36, 12, true)
    hills(g, w, h, '#4a8a50', 0.58, 0.14, 5)
    poly(g, w, h, '#f0f8f8', [0.56, 0.46, 0.6, 0.46, 0.63, 0.76, 0.54, 0.76])
    hills(g, w, h, '#2c5a34', 0.98, 0.16, 2)
    for (const [x, s] of [[0.16, 0.74], [0.32, 0.5]]) {
      const [tx, ty] = [w * (x + 0.07), h * (1 - s * 0.86)]
      line(g, '#5a3c28', h * 0.03, [w * x, h, w * (x + 0.02), h * (1 - s * 0.5), tx, ty])
      for (let a = 0; a < 7; a++) line(g, a % 2 ? '#2f7a3a' : '#4f9a40', h * 0.032, [tx, ty, tx + Math.cos(a * 0.9) * h * 0.13, ty - h * 0.03, tx + Math.cos(a * 0.9) * h * 0.22, ty + h * 0.07 + Math.sin(a * 0.9) * h * 0.05])
    }
  }],
  [/lumbridge/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#6a9ac8', '#f0dcb0', '#7aa850'))
    hills(g, w, h, '#7a8fa8', 0.5, 0.2, 6, true)
    hills(g, w, h, '#5a8a3c', 0.62, 0.1, 9)
    house(g, w * 0.54, h * 0.76, h * 0.42, '#c8a878', '#b88a3c', '#ffe6a0')
    poly(g, w, h, '#4a86b0', [0, 0.84, 0.35, 0.78, 0.62, 0.84, 1, 0.8, 1, 1, 0, 1])
    line(g, 'rgba(230,246,255,0.6)', h * 0.012, [w * 0.16, h * 0.9, w * 0.4, h * 0.88])
    tree(g, w * 0.16, h * 0.82, h * 0.72, '#4a3424', '#3f7a34', 11)
    tree(g, w * 0.9, h * 0.82, h * 0.6, '#4a3424', '#5a8a30', 21)
  }],
  [/morytania/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#2a4a52', '#6a9a90', '#2f5450', '#14282c'))
    halo(g, '216,240,210', w * 0.62, h * 0.3, w * 0.3, 0.7)
    disc(g, '#e6f0dc', w * 0.62, h * 0.28, h * 0.07)
    hills(g, w, h, '#2a4a48', 0.62, 0.12, 8)
    disc(g, '#7aa89c', w * 0.44, h * 0.84, w * 0.3, h * 0.07)
    tree(g, w * 0.17, h * 0.95, h * 0.95, '#14201e', null, 3)
    tree(g, w * 0.86, h * 0.92, h * 0.82, '#1a2826', null, 14)
    house(g, w * 0.66, h * 0.72, h * 0.17, '#3a3434', '#7a3a34', '#ffb860')
  }],
  [/shattered reign/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#3a3470', '#8a7ac0', '#e8b8a0', '#4a4a80'))
    hills(g, w, h, '#7a6ab0', 0.62, 0.42, 7, true)
    for (const [x, t] of [[0.58, 0.24], [0.66, 0.14], [0.74, 0.28], [0.82, 0.36]]) {
      g.fillStyle = '#4a4070'
      g.fillRect(w * x, h * (t + 0.08), w * 0.05, h)
      poly(g, w, h, '#34305a', [x - 0.012, t + 0.1, x + 0.025, t - 0.06, x + 0.062, t + 0.1])
    }
    hills(g, w, h, '#2a2a4c', 0.9, 0.24, 5, true)
    robed(g, w * 0.22, h * 0.92, h * 0.34, '#7a2430', '#d8a888')
  }],
  [/midnight/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#0a1234', '#1c3a78', '#2a4a80'))
    const r = random(5)
    for (let i = 0; i < 60; i++) disc(g, 'rgba(230,240,255,0.8)', r() * w, r() * h * 0.6, 0.6 + r())
    halo(g, '200,220,255', w * 0.22, h * 0.26, w * 0.2)
    disc(g, '#eef4ff', w * 0.22, h * 0.26, h * 0.09)
    hills(g, w, h, '#1c2c58', 0.74, 0.26, 13)
    hills(g, w, h, '#141c3a', 0.9, 0.12, 6)
    for (const x of [0.62, 0.74, 0.84]) {
      halo(g, '255,170,80', w * x, h * 0.8, h * 0.18, 0.7)
      poly(g, w, h, '#8a5438', [x - 0.045, 0.86, x, 0.68, x + 0.045, 0.86])
    }
  }],
  [/queen falls/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#0c1826', '#2a4a66', '#3a2438', '#8a2430'))
    halo(g, '190,230,250', w * 0.52, h * 0.42, w * 0.34, 0.75)
    for (let i = 0; i < 7; i++) {
      g.strokeStyle = i % 2 ? 'rgba(200,230,245,0.55)' : 'rgba(12,24,40,0.8)'
      g.lineWidth = h * 0.03
      g.beginPath()
      g.ellipse(w * 0.52, h * 0.5, w * (0.08 + i * 0.045), h * (0.1 + i * 0.05), 0.5, i * 0.7, i * 0.7 + 2.6)
      g.stroke()
    }
    robed(g, w * 0.5, h * 0.84, h * 0.46, '#e8eef4', '#d8b8a8')
    hills(g, w, h, '#3a0c18', 0.96, 0.14, 4, true)
  }],
  [/place like home/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#120c0a', '#2a1c14', '#1a120c'))
    halo(g, '200,130,70', w * 0.5, h * 0.6, w * 0.44, 0.6)
    poly(g, w, h, 'rgba(190,180,170,0.4)', [0.64, 0.32, 0.7, 0.1, 0.78, 0.04, 0.7, 0.34])
    house(g, w * 0.5, h * 0.8, h * 0.5, '#9a6238', '#5e3420', '#ffc860')
    poly(g, w, h, '#241810', [0, 0.8, 1, 0.8, 1, 1, 0, 1])
  }],
  [/havenhythe/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#c8b07c', '#b49a66'))
    const ink = '#5a4022'
    for (const [x, t, b] of [[0.2, 0.44, 0.12], [0.34, 0.26, 0.1], [0.46, 0.4, 0.2], [0.68, 0.2, 0.09], [0.78, 0.46, 0.12]]) {
      g.strokeStyle = ink
      g.lineWidth = h * 0.012
      g.strokeRect(w * x, h * t, w * b, h * (0.72 - t))
      for (let y = t + 0.08; y < 0.66; y += 0.12) g.strokeRect(w * (x + b * 0.3), h * y, w * b * 0.34, h * 0.05)
      line(g, ink, h * 0.012, [w * (x - 0.01), h * t, w * (x + b / 2), h * (t - 0.08), w * (x + b + 0.01), h * t])
    }
    line(g, ink, h * 0.014, [w * 0.08, h * 0.72, w * 0.94, h * 0.72])
    for (let i = 0; i < 7; i++) line(g, ink, h * 0.008, [w * (0.16 + i * 0.1), h * 0.74, w * (0.15 + i * 0.1), h * (0.82 + (i % 3) * 0.03)])
  }],
  [/disorder/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#1a0830', '#3a0a4a', '#7a0c3a'))
    const r = random(8)
    for (let i = 0; i < 16; i++) {
      let [x, y] = [r() * w, r() * h]
      const pts = [x, y]
      for (let k = 0; k < 5; k++) pts.push((x += (r() - 0.5) * w * 0.4), (y += (r() - 0.4) * h * 0.14))
      line(g, i % 3 ? '#e0203c' : '#ff6a4a', w * (0.01 + r() * 0.02), pts)
    }
    halo(g, '255,60,120', w * 0.45, h * 0.76, w * 0.5, 0.8)
    disc(g, '#0a0410', w * 0.42, h * 0.78, w * 0.3)
    disc(g, '#0a0410', w * 0.72, h * 0.62, w * 0.12)
  }],
  [/consensus/, purpleScene('190,120,255', false)],
  [/prima legio/, purpleScene('255,70,90', false)],
  [/solem in umbra/, purpleScene('250,230,110', true)],
  [/hallowed/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#3aa0dc', '#9adcf4', '#4ab0dc'))
    const r = random(3)
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2
      disc(g, 'rgba(255,255,255,0.85)', w / 2 + Math.cos(a) * w * (0.4 + r() * 0.1), h / 2 + Math.sin(a) * h * (0.4 + r() * 0.1), h * (0.06 + r() * 0.06))
    }
    poly(g, w, h, '#b8b4c4', [0.22, 0.5, 0.36, 0.3, 0.64, 0.3, 0.78, 0.5, 0.64, 0.7, 0.36, 0.7])
    halo(g, '255,246,200', w / 2, h / 2, h * 0.5, 1)
    star(g, '#fffdf0', w / 2, h / 2, h * 0.46, h * 0.07, 4)
    star(g, '#f4d878', w / 2, h / 2, h * 0.26, h * 0.06, 4, Math.PI / 4)
  }],
  [/padosan/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#1c6ad0', '#8ad0f8', '#5ab04a'))
    for (const [x, y] of [[0.2, 0.3], [0.5, 0.2], [0.8, 0.34]]) disc(g, 'rgba(255,255,255,0.8)', w * x, h * y, w * 0.11, h * 0.06)
    hills(g, w, h, '#3f9a4a', 0.76, 0.16, 10)
    for (const x of [0.62, 0.7, 0.78]) {
      g.fillStyle = '#eef4e8'
      g.fillRect(w * x, h * 0.44, w * 0.035, h * 0.28)
    }
    for (const e of [-1, 1]) poly(g, w, h, '#f4f8ff', [0.3, 0.5, 0.3 + e * 0.16, 0.16, 0.3 + e * 0.1, 0.62])
    robed(g, w * 0.3, h * 0.92, h * 0.6, '#d8ecff', '#e8c0a0')
    hills(g, w, h, '#2c7a3a', 0.96, 0.08, 4)
  }],
  [/lord of light/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#0c1c48', '#1c4a8a', '#0c1c40'))
    halo(g, '255,236,160', w * 0.52, h * 0.24, w * 0.55, 0.85)
    g.strokeStyle = '#f0cc60'
    g.lineWidth = w * 0.03
    g.beginPath()
    g.arc(w * 0.52, h * 0.24, w * 0.22, 0, Math.PI * 2)
    g.stroke()
    robed(g, w * 0.52, h * 1.02, h * 0.86, '#e4ecf6', '#e0b896')
    poly(g, w, h, '#3a7ac0', [0.47, 0.42, 0.57, 0.42, 0.6, 1, 0.44, 1])
    line(g, '#e8c050', w * 0.03, [w * 0.22, h * 0.98, w * 0.22, h * 0.2])
    star(g, '#ffe48a', w * 0.22, h * 0.16, w * 0.12, w * 0.03, 4)
  }],
  [/lake of fire/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#140408', '#5a0c10', '#d8280c', '#ff8a1c'))
    halo(g, '255,90,40', w * 0.5, h * 0.4, h * 0.5)
    poly(g, w, h, '#ff4a24', [0.45, 0, 0.55, 0, 0.56, 0.4, 0.66, 0.6, 0.34, 0.6, 0.44, 0.4])
    poly(g, w, h, '#4a0c10', [0.14, 0.62, 0.4, 0.44, 0.6, 0.44, 0.86, 0.62])
    for (let i = 0; i < 7; i++) line(g, i % 2 ? '#ffd048' : '#7a1408', h * 0.03, [0, h * (0.66 + i * 0.05), w * 0.4, h * (0.7 + i * 0.045), w, h * (0.64 + i * 0.055)])
  }],
  [/massacre/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#3a1a1c', '#a84830', '#4a2424', '#180c10'))
    halo(g, '255,170,90', w * 0.6, h * 0.34, w * 0.5, 0.7)
    for (const x of [0.12, 0.74]) {
      g.fillStyle = '#3a2228'
      g.fillRect(w * x, h * 0.3, w * 0.16, h)
    }
    robed(g, w * 0.48, h * 0.96, h * 0.68, '#1a1014', '#c08a6a')
    line(g, '#d8d4d0', w * 0.025, [w * 0.6, h * 0.6, w * 0.84, h * 0.2])
    for (const e of [-1, 1]) poly(g, w, h, '#2a1418', [0.48, 0.44, 0.48 + e * 0.3, 0.6, 0.48 + e * 0.1, 0.9])
    hills(g, w, h, '#120808', 0.94, 0.1, 6, true)
  }],
  [/elena/, portrait({ back: ['#3a2a22', '176,130,86'], skin: '#dca47c', hair: '#7a3c22', coat: '#5a6a3c', long: true })],
  [/king alvis/, portrait({ back: ['#23261f', '108,110,84'], skin: '#c09a7c', hair: '#a8a498', coat: '#3a4650', beard: true, crown: true })],
  [/king arthur/, portrait({ back: ['#2a0e0e', '160,64,44'], skin: '#cc9470', hair: '#3a2218', coat: '#6a1420', beard: true, crown: true })],
  [/miscellanians/, portrait(
    { back: ['#7a5a6a', '230,176,160'], skin: '#e8b898', hair: '#e0b050', coat: '#3f6a48', x: 0.31, s: 0.84, long: true },
    { back: ['', ''], skin: '#dca888', hair: '#b06a30', coat: '#7a7a8a', x: 0.7, s: 0.88 },
  )],
  [/\(lady\)/, portrait({ back: ['#16141a', '96,88,60'], skin: '#9a7ab0', hair: '#1c1420', coat: '#2a1a34', long: true, horns: true })],
  [/\(lord\)/, portrait({ back: ['#101216', '92,100,104'], skin: '#a8a4b4', hair: '#16161c', coat: '#1c1c24', horns: true })],
  [/\(bob\)/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#3a0a10', '#a02028', '#2a080c'))
    g.strokeStyle = 'rgba(40,6,10,0.8)'
    g.lineWidth = w * 0.03
    g.beginPath()
    g.arc(w / 2, h * 0.42, w * 0.4, Math.PI, 0)
    g.stroke()
    const c = '#120c12'
    disc(g, c, w * 0.5, h * 0.78, w * 0.25, h * 0.26)
    disc(g, c, w * 0.48, h * 0.42, w * 0.17, h * 0.13)
    for (const e of [-1, 1]) poly(g, w, h, c, [0.48 + e * 0.04, 0.33, 0.48 + e * 0.16, 0.22, 0.48 + e * 0.17, 0.42])
    for (const e of [-1, 1]) disc(g, '#e8d048', w * (0.48 + e * 0.065), h * 0.41, w * 0.026, h * 0.016)
    line(g, c, w * 0.06, [w * 0.7, h * 0.9, w * 0.84, h * 0.78, w * 0.8, h * 0.62])
    line(g, '#c8ccd0', w * 0.02, [w * 0.38, h * 0.54, w * 0.48, h * 0.57, w * 0.58, h * 0.54])
  }],
  [/astronomical/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#b8c4ac', '#a4b49c'))
    const ink = '#3f6a74'
    const [cx, cy, r] = [w / 2, h / 2, Math.min(w, h) * 0.38]
    for (const k of [1, 0.82, 0.5, 0.2]) ring(g, ink, h * 0.014, cx, cy, r * k)
    for (let i = 0; i < 12; i++) line(g, ink, h * 0.01, [cx + Math.cos(i * 0.5236) * r * 0.82, cy + Math.sin(i * 0.5236) * r * 0.82, cx + Math.cos(i * 0.5236) * r, cy + Math.sin(i * 0.5236) * r])
    disc(g, ink, cx + r * 0.5, cy, r * 0.1)
    disc(g, ink, cx - r * 0.5, cy + r * 0.44, r * 0.07)
    disc(g, ink, cx, cy, r * 0.12)
    for (const [x, y] of [[0.12, 0.24], [0.88, 0.76], [0.86, 0.2], [0.13, 0.78]]) star(g, ink, w * x, h * y, h * 0.09, h * 0.025, 4)
  }],
  [/certificate/, (g, w, h) => {
    fill(g, w, h, fade(g, h, '#d8c488', '#c4aa68'))
    g.strokeStyle = '#8a6a30'
    g.lineWidth = h * 0.018
    g.strokeRect(w * 0.1, h * 0.12, w * 0.8, h * 0.76)
    g.lineWidth = h * 0.007
    g.strokeRect(w * 0.12, h * 0.15, w * 0.76, h * 0.7)
    const ink = '#4a3418'
    line(g, ink, h * 0.035, [w * 0.24, h * 0.25, w * 0.76, h * 0.25])
    star(g, '#8a6a30', w * 0.5, h * 0.38, h * 0.06, h * 0.03, 6)
    for (let i = 0; i < 4; i++) scrawl(g, ink, w * (0.24 + (i % 2) * 0.03), h * (0.52 + i * 0.075), w * (0.52 - (i % 2) * 0.08), h * 0.02, i + 3)
    disc(g, '#b0903c', w * 0.22, h * 0.74, h * 0.09)
    ring(g, '#7a5c20', h * 0.01, w * 0.22, h * 0.74, h * 0.06)
  }],
  [/\bmaps?\b/, (g, w, h, name) => {
    fill(g, w, h, fade(g, h, '#d4bc84', '#bc9c60'))
    const r = random(seedOf(name))
    for (let k = 0; k < 5; k++) {
      const [cx, cy, s] = [w * (0.18 + r() * 0.64), h * (0.2 + r() * 0.6), Math.min(w, h) * (0.1 + r() * 0.16)]
      g.beginPath()
      for (let i = 0; i <= 18; i++) g.lineTo(cx + Math.cos(i * 0.349) * s * (0.7 + r() * 0.6), cy + Math.sin(i * 0.349) * s * (0.7 + r() * 0.5))
      g.closePath()
      g.fillStyle = '#a07c44'
      g.fill()
      g.strokeStyle = '#5a3f20'
      g.lineWidth = Math.max(1.5, h * 0.008)
      g.stroke()
      for (let i = 0; i < 3; i++) poly(g, 1, 1, '#5a3f20', [cx + (i - 1) * s * 0.4, cy, cx + (i - 0.8) * s * 0.4, cy - s * 0.24, cx + (i - 0.6) * s * 0.4, cy])
    }
    g.setLineDash([w * 0.02, w * 0.018])
    line(g, '#8a2a20', h * 0.012, [w * 0.2, h * 0.7, w * 0.4, h * 0.5, w * 0.62, h * 0.6, w * 0.78, h * 0.3])
    g.setLineDash([])
    for (const e of [-1, 1]) line(g, '#a02a20', h * 0.02, [w * 0.78 - h * 0.035, h * 0.3 - e * h * 0.035, w * 0.78 + h * 0.035, h * 0.3 + e * h * 0.035])
    star(g, '#5a3f20', w * 0.14, h * 0.18, h * 0.09, h * 0.02, 4)
  }],
]

// ---------------------------------------------------------------- signs, marks and cut-outs

function star(g: Ctx, colour: string, x: number, y: number, r: number, inner: number, points: number, turn = 0) {
  g.fillStyle = colour
  g.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / points
    const k = i % 2 ? inner : r
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k)
  }
  g.closePath()
  g.fill()
}
function ring(g: Ctx, colour: string, width: number, x: number, y: number, r: number) {
  g.strokeStyle = colour
  g.lineWidth = width
  g.beginPath()
  g.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2)
  g.stroke()
}
/** A line of writing that you cannot read. */
function scrawl(g: Ctx, colour: string, x: number, y: number, w: number, h: number, seed: number) {
  const r = random(seed)
  const pts: number[] = []
  for (let i = 0; i <= 44; i++) pts.push(x + (i / 44) * w, y + (r() - 0.5) * h * 1.6)
  line(g, colour, Math.max(1.2, h * 0.24), pts)
}
/** A stroke that is thick in the middle and sharp at the two ends. */
function claw(g: Ctx, colour: string, x0: number, y0: number, x1: number, y1: number, thick: number) {
  const [dx, dy] = [x1 - x0, y1 - y0]
  const l = Math.hypot(dx, dy) || 1
  const [nx, ny] = [(-dy / l) * thick, (dx / l) * thick]
  g.fillStyle = colour
  g.beginPath()
  g.moveTo(x0, y0)
  g.quadraticCurveTo(x0 + dx * 0.4 + nx, y0 + dy * 0.4 + ny, x1, y1)
  g.quadraticCurveTo(x0 + dx * 0.4 - nx, y0 + dy * 0.4 - ny, x0, y0)
  g.fill()
}
const RED = '#e02418'
/** A red ring with spikes. `inner`: more rings inside it. */
const chaosRing = (spikes: number, inner: number): Draw => (g, w, h, name) => {
  g.clearRect(0, 0, w, h)
  const r = random(seedOf(name))
  const [cx, cy, s] = [w / 2, h / 2, Math.min(w, h) / 2]
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / spikes) * Math.PI
    const long = i % 2 ? 0.74 : 0.98
    claw(g, RED, cx + Math.cos(a) * s * 0.46, cy + Math.sin(a) * s * 0.46, cx + Math.cos(a) * s * long, cy + Math.sin(a) * s * long, s * 0.07)
  }
  for (let k = 0; k <= inner; k++) {
    const at = s * (0.56 - k * 0.2)
    // The ring is made of brush strokes, so it is not even.
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = i % 3 ? RED : '#b01410'
      g.lineWidth = s * (0.035 + r() * 0.05)
      g.beginPath()
      g.arc(cx, cy, at + (r() - 0.5) * s * 0.03, i * 0.7, i * 0.7 + 0.86)
      g.stroke()
    }
  }
  for (let i = 0; i < 16; i++) disc(g, RED, cx + (r() - 0.5) * s * 1.7, cy + (r() - 0.5) * s * 1.7, s * r() * 0.02)
}
const SIGNS: [RegExp, Draw][] = [
  [/chaos star/, chaosRing(4, 0)],
  [/gatestone ritual/, chaosRing(5, 1)],
  [/power ritual/, chaosRing(6, 1)],
  [/chaotic candle/, chaosRing(5, 0)],
  [/gatestone mural/, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    for (const [a, b, c, d] of [[0.5, 0.02, 0.42, 0.38], [0.42, 0.38, 0.88, 0.62], [0.42, 0.38, 0.1, 0.66], [0.86, 0.22, 0.62, 0.32], [0.14, 0.2, 0.32, 0.36], [0.12, 0.68, 0.9, 0.7], [0.5, 0.74, 0.52, 0.98]]) claw(g, RED, a * w, b * h, c * w, d * h, w * 0.05)
  }],
  [/stalker/, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    const [cx, cy] = [w / 2, h / 2]
    claw(g, RED, cx, cy - h * 0.14, cx, h * 0.02, w * 0.06)
    claw(g, RED, cx, cy + h * 0.16, cx, h * 0.98, w * 0.06)
    for (const e of [-1, 1]) {
      claw(g, RED, cx + e * w * 0.46, cy, cx, cy - h * 0.13, w * 0.07)
      claw(g, RED, cx + e * w * 0.46, cy, cx, cy + h * 0.13, w * 0.07)
    }
    ring(g, RED, w * 0.06, cx, cy, w * 0.13)
    disc(g, RED, cx, cy, w * 0.06)
  }],
]

const dartboard: Draw = (g, w, h) => {
  const [cx, cy, s] = [w / 2, h / 2, Math.min(w, h) / 2]
  fill(g, w, h, '#16120e')
  const sector = (i: number, r0: number, r1: number, colour: string) => {
    const [a, b] = [(i - 0.5) * 0.31416, (i + 0.5) * 0.31416]
    g.fillStyle = colour
    g.beginPath()
    g.arc(cx, cy, r1 * s, a, b)
    g.arc(cx, cy, r0 * s, b, a, true)
    g.fill()
  }
  for (let i = 0; i < 20; i++) {
    const dark = i % 2 === 0
    sector(i, 0.1, 0.78, dark ? '#1c1814' : '#d8b488')
    sector(i, 0.44, 0.5, dark ? '#a02a24' : '#2a6a3a')
    sector(i, 0.73, 0.79, dark ? '#a02a24' : '#2a6a3a')
    disc(g, '#cfc4b0', cx + Math.cos(i * 0.31416) * s * 0.89, cy + Math.sin(i * 0.31416) * s * 0.89, s * 0.03)
  }
  for (const r of [0.1, 0.44, 0.5, 0.73, 0.79]) ring(g, '#8f8a80', s * 0.008, cx, cy, r * s)
  disc(g, '#2a6a3a', cx, cy, s * 0.1)
  disc(g, '#b02c26', cx, cy, s * 0.05)
}

/** Threads that go out from one corner (or from the top centre), with threads across them. */
const cobweb: Draw = (g, w, h, name) => {
  g.clearRect(0, 0, w, h)
  const r = random(seedOf(name))
  const ceiling = /ceiling/i.test(name)
  const [cx, cy, a0, a1] = ceiling ? [w / 2, 0, 0.12, Math.PI - 0.12] : [0, 0, 0.04, Math.PI / 2 - 0.04]
  const n = ceiling ? 9 : 7
  const rays = Array.from({ length: n }, (_, i) => ({ a: a0 + ((a1 - a0) * i) / (n - 1) + (r() - 0.5) * 0.1, l: (0.66 + r() * 0.32) * (ceiling ? h : Math.min(w, h)) }))
  const at = (k: number, t: number): [number, number] => [cx + Math.cos(rays[k].a) * rays[k].l * t, cy + Math.sin(rays[k].a) * rays[k].l * t]
  rays.forEach((_, k) => line(g, 'rgba(232,238,242,0.95)', w * 0.011, [cx, cy, ...at(k, 1)]))
  g.strokeStyle = 'rgba(226,234,238,0.85)'
  g.lineWidth = w * 0.008
  for (let k = 0; k + 1 < n; k++)
    for (let t = 0.16; t < 0.98; t += 0.1 + r() * 0.05) {
      if (r() < 0.1) continue
      const [[x0, y0], [x1, y1]] = [at(k, t), at(k + 1, t)]
      g.beginPath()
      g.moveTo(x0, y0)
      // Each thread hangs a little to the centre of the web.
      g.quadraticCurveTo(cx + ((x0 + x1) / 2 - cx) * 0.86, cy + ((y0 + y1) / 2 - cy) * 0.86, x1, y1)
      g.stroke()
    }
}

const batBunting: Draw = (g, w, h, name) => {
  g.clearRect(0, 0, w, h)
  const sag = (x: number) => h * (0.1 + 0.26 * (1 - (2 * x - 1) ** 2))
  const cord = Array.from({ length: 21 }, (_, i) => [(i / 20) * w, sag(i / 20)]).flat()
  line(g, '#b8a888', h * 0.035, cord)
  for (let i = 1; i < 20; i++) if (i % 2) line(g, 'rgba(210,214,216,0.8)', h * 0.012, [(i / 20) * w, sag(i / 20), ((i + (i < 10 ? -1 : 1)) / 20) * w, sag(i / 20) + h * 0.26])
  const bats = /large/i.test(name) ? [0.24, 0.5, 0.76] : [0.5]
  const s = (/large/i.test(name) ? 0.13 : 0.24) * w
  for (const b of bats) {
    const [x, y] = [b * w, sag(b) + h * 0.24]
    for (const e of [-1, 1]) {
      g.fillStyle = '#201c22'
      g.beginPath()
      g.moveTo(x, y - h * 0.1)
      g.quadraticCurveTo(x + e * s * 0.5, y - h * 0.3, x + e * s, y - h * 0.06)
      g.quadraticCurveTo(x + e * s * 0.8, y + h * 0.02, x + e * s * 0.72, y + h * 0.16)
      g.quadraticCurveTo(x + e * s * 0.5, y + h * 0.02, x + e * s * 0.36, y + h * 0.18)
      g.quadraticCurveTo(x + e * s * 0.2, y + h * 0.06, x, y + h * 0.24)
      g.fill()
      poly(g, 1, 1, '#201c22', [x + e * s * 0.02, y - h * 0.1, x + e * s * 0.1, y - h * 0.24, x + e * s * 0.13, y - h * 0.06])
      disc(g, '#e0a030', x + e * s * 0.045, y - h * 0.06, h * 0.014)
    }
    disc(g, '#2c262e', x, y, s * 0.13, h * 0.17)
  }
}

/** Ropes with knots. The holes are open. */
const net: Draw = (g, w, h) => {
  g.clearRect(0, 0, w, h)
  const s = w / 11
  for (let i = 0; i <= 11; i++) line(g, i % 2 ? '#8a6c44' : '#765a38', s * 0.24, [i * s, 0, i * s + s * 0.2, h * 0.5, i * s, h])
  for (let y = s * 0.4; y < h; y += s) line(g, '#8f7048', s * 0.24, [0, y, w * 0.25, y + s * 0.24, w * 0.75, y + s * 0.24, w, y])
  for (let i = 0; i <= 11; i++) for (let y = s * 0.5; y < h; y += s) disc(g, '#5e4628', i * s + s * 0.1, y + s * 0.06, s * 0.2)
}
/** Words on a joke tombstone. */
const grave: Draw = (g, w, h, name) => {
  fill(g, w, h, fade(g, h, '#7e8a88', '#667270'))
  const words = /game over/i.test(name) ? ['GAME', 'OVER'] : /rent/i.test(name) ? ['FOR', 'RENT'] : ['R I P']
  g.fillStyle = '#2a3230'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `bold ${Math.round(Math.min(h * 0.26, w * 0.3))}px Georgia, serif`
  words.forEach((t, i) => g.fillText(t, w / 2, h * (words.length > 1 ? 0.34 + i * 0.3 : 0.44), w * 0.84))
}

/** An uneven round shape, for soil and hides. */
function blob(g: Ctx, w: number, h: number, seed: number, size: number, rough: number) {
  const r = random(seed)
  g.beginPath()
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2
    const k = size * (1 - rough * (0.5 + 0.5 * Math.sin(a * 3 + seed)) * (0.6 + r() * 0.8))
    g.lineTo(w / 2 + Math.cos(a) * w * 0.5 * k, h / 2 + Math.sin(a) * h * 0.5 * k)
  }
  g.closePath()
}
const soil: Draw = (g, w, h) => {
  g.clearRect(0, 0, w, h)
  const r = random(4)
  blob(g, w, h, 4, 0.98, 0.16)
  g.fillStyle = '#4a3a2a'
  g.fill()
  g.save()
  g.clip()
  for (let i = 0; i < 260; i++) disc(g, ['#3a2c20', '#5c4834', '#443426', '#6a543c'][i % 4], r() * w, r() * h, w * (0.008 + r() * 0.028), w * (0.006 + r() * 0.016), r() * 3)
  g.restore()
}
const softSpot = (rgb: string, alpha: number): Draw => (g, w, h) => {
  g.clearRect(0, 0, w, h)
  halo(g, rgb, w / 2, h / 2, Math.min(w, h) / 2, alpha)
}
const ash: Draw = (g, w, h) => {
  g.clearRect(0, 0, w, h)
  const r = random(6)
  halo(g, '26,22,20', w / 2, h / 2, Math.min(w, h) * 0.48, 0.95)
  for (let i = 0; i < 90; i++) {
    const [a, d] = [r() * 6.3, r() ** 0.7 * w * 0.4]
    disc(g, i % 3 ? 'rgba(60,54,50,0.5)' : 'rgba(110,102,96,0.45)', w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, w * (0.01 + r() * 0.025), w * 0.012, a)
  }
}
const dial: Draw = (g, w, h) => {
  const [cx, cy, s] = [w / 2, h / 2, Math.min(w, h) / 2]
  g.clearRect(0, 0, w, h)
  disc(g, '#8a6a34', cx, cy, s * 0.98)
  disc(g, '#ece4d0', cx, cy, s * 0.86)
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236
    line(g, '#2a2018', s * (i % 3 ? 0.035 : 0.07), [cx + Math.cos(a) * s * 0.66, cy + Math.sin(a) * s * 0.66, cx + Math.cos(a) * s * 0.78, cy + Math.sin(a) * s * 0.78])
  }
  line(g, '#1c1612', s * 0.075, [cx, cy, cx - s * 0.34, cy - s * 0.22])
  line(g, '#1c1612', s * 0.05, [cx, cy, cx + s * 0.32, cy - s * 0.5])
  disc(g, '#8a6a34', cx, cy, s * 0.07)
}

// ---------------------------------------------------------------- rugs

/** The weave of the cloth over a finished rug. It does not paint on the holes. */
function weave(g: Ctx, w: number, h: number, strength = 1) {
  g.save()
  g.globalCompositeOperation = 'source-atop'
  const r = random(9)
  for (let y = 0; y < h; y += 3) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${0.09 * strength})` : `rgba(255,244,220,${0.055 * strength})`
    g.fillRect(0, y, w, 1.6)
  }
  for (let i = 0; i < 90; i++) halo(g, r() < 0.5 ? '0,0,0' : '255,240,220', r() * w, r() * h, w * (0.05 + r() * 0.12), 0.05 * strength)
  g.restore()
}
function frame(g: Ctx, w: number, h: number, colour: string, inset: number, width: number) {
  const m = Math.min(w, h)
  g.strokeStyle = colour
  g.lineWidth = m * width
  g.lineJoin = 'miter'
  g.strokeRect(m * inset, m * inset, w - m * inset * 2, h - m * inset * 2)
}
/** Repeat a small figure on a grid of nearly square cells. */
function tiles(_: Ctx, w: number, h: number, across: number, inset: number, one: (x: number, y: number, s: number, i: number, j: number) => void) {
  const m = Math.min(w, h) * inset
  const s = (w - m * 2) / across
  const down = Math.max(1, Math.round((h - m * 2) / s))
  const sy = (h - m * 2) / down
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) one(m + (i + 0.5) * s, m + (j + 0.5) * sy, Math.min(s, sy), i, j)
}
const rhomb = (g: Ctx, colour: string, x: number, y: number, rx: number, ry = rx) => poly(g, 1, 1, colour, [x, y - ry, x + rx, y, x, y + ry, x - rx, y])

const decorative = (field: string, edge: string, gold: string, extra?: Draw): Draw => (g, w, h, name) => {
  const m = Math.min(w, h)
  fill(g, w, h, edge)
  frame(g, w, h, gold, 0.03, 0.018)
  frame(g, w, h, gold, 0.17, 0.014)
  // A row of leaves on the border.
  const inset = m * 0.1
  for (const [x0, y0, x1, y1] of [[inset, inset, w - inset, inset], [inset, h - inset, w - inset, h - inset], [inset, inset, inset, h - inset], [w - inset, inset, w - inset, h - inset]]) {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / (m * 0.085))
    for (let i = 0; i <= n; i++) disc(g, i % 3 ? gold : '#c8c4bc', x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, m * (i % 3 ? 0.014 : 0.02), m * 0.022, i)
  }
  g.fillStyle = field
  g.fillRect(m * 0.19, m * 0.19, w - m * 0.38, h - m * 0.38)
  tiles(g, w, h, 9, 0.21, (x, y, s, i, j) => rhomb(g, (i + j) % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)', x, y, s * 0.46))
  frame(g, w, h, gold, 0.2, 0.01)
  for (const x of [0.03, 1]) for (const y of [0.03, 1]) disc(g, gold, x === 1 ? w - m * 0.03 : m * 0.03, y === 1 ? h - m * 0.03 : m * 0.03, m * 0.035)
  extra?.(g, w, h, name)
}
/** A long rug with one colour and light lines. */
const plainRug = (colour: string, stripe: string | null, n = 1): Draw => (g, w, h) => {
  fill(g, w, h, colour)
  const long = h >= w
  if (stripe)
    for (let i = 0; i < n; i++)
      for (const e of [-1, 1]) {
        const at = 0.5 + e * (0.4 - i * 0.14)
        line(g, stripe, Math.min(w, h) * 0.022, long ? [w * at, h * (0.07 + i * 0.05), w * at, h * (0.93 - i * 0.05)] : [w * (0.07 + i * 0.05), h * at, w * (0.93 - i * 0.05), h * at])
      }
  frame(g, w, h, 'rgba(0,0,0,0.3)', 0.012, 0.03)
}

/** The figure on each rune rug, in a square from -1 to 1. */
const RUNES: [RegExp, (g: Ctx) => void][] = [
  [/^air/, (g) => { for (const r of [0.32, 0.62, 0.92]) arc(g, '#e8ecf0', 0.13, -0.72, 0, r + 0.42, -0.62, 0.62) }],
  [/^astral/, (g) => star(g, '#c878d8', 0, 0.04, 0.8, 0.34, 5)],
  [/^blood/, (g) => drop(g, '#8a1c18')],
  [/^water/, (g) => drop(g, '#3430b0')],
  [/^body/, (g) => {
    for (let i = 0; i < 8; i++) block(g, '#2430d8', i * 0.7854, 0.76, 0.15, 0.1)
    poly(g, 1, 1, '#16161c', [0, -0.44, 0.4, -0.04, 0.24, 0.12, 0.17, 0.44, -0.17, 0.44, -0.24, 0.12, -0.4, -0.04])
    poly(g, 1, 1, '#84888e', [0, -0.24, 0.17, 0, 0, 0.3, -0.17, 0])
  }],
  [/^mind/, (g) => {
    for (let i = 0; i < 8; i++) block(g, '#c0742c', i * 0.7854 + 0.39, 0.72, 0.18, 0.11)
    star(g, '#2c342c', 0, 0, 0.4, 0.38, 4, 0.39)
    for (const e of [-1, 1]) disc(g, '#a8acb0', e * 0.12, -0.02, 0.06, 0.11)
  }],
  [/^chaos/, (g) => {
    disc(g, '#c0862c', 0, 0.02, 0.6, 0.68)
    disc(g, '#ecebe4', 0, -0.02, 0.44, 0.52)
    for (const e of [-1, 1]) poly(g, 1, 1, '#2a2420', [e * 0.08, -0.12, e * 0.34, -0.28, e * 0.3, -0.02])
    arc(g, '#2a2420', 0.09, 0, 0.46, 0.26, Math.PI + 0.4, -0.4)
  }],
  [/^death/, (g) => {
    for (const e of [-1, 1]) line(g, '#ecebe4', 0.17, [-0.52, 0.42 - e * 0.2, 0.52, 0.42 + e * 0.2])
    disc(g, '#ecebe4', 0, -0.32, 0.38, 0.36)
    poly(g, 1, 1, '#ecebe4', [-0.22, -0.1, 0.22, -0.1, 0.2, 0.18, -0.2, 0.18])
    for (const e of [-1, 1]) disc(g, '#34363a', e * 0.16, -0.28, 0.1, 0.12)
  }],
  [/^cosmic/, (g) => {
    disc(g, '#d0b030', 0.28, 0, 0.62, 0.7)
    disc(g, '#7c8088', 0.08, 0, 0.54, 0.62)
    star(g, '#d0b030', -0.42, 0.04, 0.44, 0.15, 4)
  }],
  [/^earth/, (g) => { for (const y of [-0.24, 0.32]) wave(g, '#5a3a20', 0.24, y) }],
  [/^fire/, (g) => poly(g, 1, 1, '#a01418', [-0.52, 0.2, -0.56, -0.42, -0.28, -0.14, 0, -0.7, 0.28, -0.14, 0.56, -0.42, 0.52, 0.2, 0.3, 0.56, -0.3, 0.56])],
  [/^law/, (g) => {
    line(g, '#2430b0', 0.13, [0, -0.44, 0, 0.5])
    line(g, '#2430b0', 0.13, [-0.6, -0.36, 0, -0.5, 0.6, -0.36])
    for (const e of [-1, 1]) {
      line(g, '#2430b0', 0.05, [e * 0.84, 0.1, e * 0.6, -0.34, e * 0.36, 0.1])
      poly(g, 1, 1, '#2430b0', [e * 0.86, 0.08, e * 0.34, 0.08, e * 0.46, 0.3, e * 0.74, 0.3])
    }
    poly(g, 1, 1, '#2430b0', [-0.34, 0.62, 0, 0.36, 0.34, 0.62])
  }],
  [/^nature/, (g) => { arc(g, '#2a8434', 0.24, 0, -0.18, 0.42, 2.1, 1.04); for (const e of [-1, 1]) line(g, '#2a8434', 0.24, [e * 0.22, 0.2, e * 0.2, 0.66]) }],
  [/^soul/, (g) => { for (const e of [-1, 1]) poly(g, 1, 1, '#64a4dc', [e * 0.7, -0.46, e * 0.76, 0.06, e * 0.56, 0.4, e * 0.22, 0.6, e * 0.12, 0.16, e * 0.46, -0.04]) }],
  [/^time/, (g) => { poly(g, 1, 1, '#c8c088', [-0.44, -0.72, 0.44, -0.72, 0, -0.04]); poly(g, 1, 1, '#c8c088', [-0.4, 0.72, 0.4, 0.72, 0, 0.1]) }],
]
function arc(g: Ctx, colour: string, width: number, x: number, y: number, r: number, a: number, b: number) {
  g.strokeStyle = colour
  g.lineWidth = width
  g.lineCap = 'butt'
  g.beginPath()
  g.arc(x, y, r, a, b)
  g.stroke()
}
function drop(g: Ctx, colour: string) {
  g.fillStyle = colour
  g.beginPath()
  g.moveTo(0, -0.78)
  g.bezierCurveTo(0.16, -0.3, 0.42, 0.06, 0.42, 0.3)
  g.bezierCurveTo(0.42, 0.78, -0.42, 0.78, -0.42, 0.3)
  g.bezierCurveTo(-0.42, 0.06, -0.16, -0.3, 0, -0.78)
  g.fill()
}
function block(g: Ctx, colour: string, a: number, r: number, l: number, t: number) {
  g.save()
  g.rotate(a)
  g.fillStyle = colour
  g.fillRect(r - l, -t, l * 2, t * 2)
  g.restore()
}
function wave(g: Ctx, colour: string, width: number, y: number) {
  g.strokeStyle = colour
  g.lineWidth = width
  g.lineCap = 'butt'
  g.beginPath()
  g.moveTo(-0.66, y)
  g.bezierCurveTo(-0.3, y - 0.3, 0.1, y + 0.3, 0.66, y - 0.08)
  g.stroke()
}
const runeRug: Draw = (g, w, h, name) => {
  g.clearRect(0, 0, w, h)
  const s = Math.min(w, h) / 2
  const r = random(3)
  disc(g, '#7c8088', w / 2, h / 2, s * 0.98)
  g.save()
  g.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 700; i++) {
    const [x, y] = [r() * w, r() * h]
    line(g, r() < 0.5 ? 'rgba(50,54,62,0.16)' : 'rgba(200,206,214,0.12)', 1.6, [x, y, x + s * 0.09, y - s * 0.03])
  }
  g.restore()
  const figure = RUNES.find(([re]) => re.test(name.toLowerCase()))
  g.save()
  g.translate(w / 2, h / 2)
  g.scale(s * 0.84, s * 0.84)
  g.shadowColor = 'rgba(20,20,26,0.6)'
  g.shadowBlur = s * 0.03
  g.shadowOffsetX = g.shadowOffsetY = s * 0.025
  figure?.[1](g)
  g.restore()
  weave(g, w, h, 0.6)
}

/** An animal hide seen from above: a body with four legs. */
function hide(g: Ctx, w: number, h: number, colour: string) {
  g.clearRect(0, 0, w, h)
  g.fillStyle = colour
  g.beginPath()
  const half = [[0.5, 0.02], [0.58, 0.04], [0.62, 0.14], [0.78, 0.16], [0.94, 0.08], [0.98, 0.14], [0.84, 0.3], [0.82, 0.5], [0.84, 0.68], [0.99, 0.86], [0.92, 0.93], [0.74, 0.84], [0.6, 0.9], [0.5, 0.98]]
  for (const [x, y] of half) g.lineTo(x * w, y * h)
  for (const [x, y] of [...half].reverse()) g.lineTo((1 - x) * w, y * h)
  g.closePath()
  g.fill()
}
/** Short hairs from the middle to the outside. */
function fur(g: Ctx, w: number, h: number, light: string, dark: string, n = 2600) {
  g.save()
  g.globalCompositeOperation = 'source-atop'
  const r = random(12)
  for (let i = 0; i < n; i++) {
    const [x, y] = [r() * w, r() * h]
    const a = Math.atan2(y - h / 2, x - w / 2) + (r() - 0.5) * 0.7
    const l = Math.min(w, h) * (0.02 + r() * 0.03)
    line(g, r() < 0.5 ? light : dark, 1.6, [x, y, x + Math.cos(a) * l, y + Math.sin(a) * l])
  }
  g.restore()
}
function catFace(g: Ctx, x: number, y: number, s: number) {
  for (const e of [-1, 1]) poly(g, 1, 1, '#1c1618', [x + e * s * 0.1, y - s * 0.3, x + e * s * 0.46, y - s * 0.62, x + e * s * 0.46, y])
  disc(g, '#1c1618', x, y, s * 0.5, s * 0.42)
  disc(g, '#f0ece4', x, y + s * 0.2, s * 0.26, s * 0.18)
  for (const e of [-1, 1]) {
    disc(g, '#f0c830', x + e * s * 0.2, y - s * 0.06, s * 0.1, s * 0.12)
    disc(g, '#100c0c', x + e * s * 0.18, y - s * 0.05, s * 0.04, s * 0.08)
  }
  disc(g, '#c06a6a', x, y + s * 0.1, s * 0.05, s * 0.035)
  line(g, '#c02c24', s * 0.08, [x - s * 0.34, y + s * 0.4, x, y + s * 0.5, x + s * 0.34, y + s * 0.4])
}
/** Leaves in the four corners. */
function corners(g: Ctx, w: number, h: number, colour: string, s: number) {
  const m = Math.min(w, h) * s
  for (const [x, y, dx, dy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]])
    for (const [a, l] of [[0.25, 1], [0.7854, 1.2], [1.32, 1]]) claw(g, colour, x + dx * m * 0.25, y + dy * m * 0.25, x + dx * Math.cos(a) * m * l * 1.4, y + dy * Math.sin(a) * m * l * 1.4, m * 0.24)
}
const snake = (field: string, line1: string, dark: string): Draw => (g, w, h) => {
  const m = Math.min(w, h)
  fill(g, w, h, dark)
  frame(g, w, h, line1, 0.08, 0.15)
  for (const p of [0, 1]) {
    g.setLineDash([m * 0.075, m * 0.075])
    g.lineDashOffset = p * m * 0.075
    frame(g, w, h, field, 0.05 + p * 0.06, 0.03)
  }
  g.setLineDash([])
  frame(g, w, h, field, 0.17, 0.016)
  g.fillStyle = field
  g.fillRect(w * 0.38, h * 0.3, w * 0.24, h * 0.4)
  tiles(g, w, h, 1, 0.42, (x, y, s) => rhomb(g, line1, x, y, s * 0.36))
}

/** A round mint sweet: eight bent stripes. */
function peppermint(g: Ctx, w: number, h: number, light: string, dark: string, rim: string) {
  const r = Math.min(w, h) / 2
  disc(g, rim, w / 2, h / 2, r * 0.99)
  disc(g, light, w / 2, h / 2, r * 0.92)
  g.fillStyle = dark
  const at = (a: number, k: number) => g.lineTo(w / 2 + Math.cos(a + k * 0.75) * r * 0.92 * k, h / 2 + Math.sin(a + k * 0.75) * r * 0.92 * k)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    g.beginPath()
    for (let k = 0; k <= 12; k++) at(a, k / 12)
    for (let k = 1; k < 6; k++) at(a + (k * Math.PI) / 48, 1)
    for (let k = 12; k >= 0; k--) at(a + Math.PI / 8, k / 12)
    g.closePath()
    g.fill()
  }
}

/** One foot mark in snow: a loose white patch with the mark in the middle. */
function print(g: Ctx, w: number, h: number, x: number, y: number, turn: number, hoof: boolean) {
  const s = Math.min(w, h) * (hoof ? 0.13 : 0.17)
  const r = random(Math.round(x * 100 + y * 1000))
  g.save()
  g.translate(x * w, y * h)
  g.rotate(-turn)
  for (let i = 0; i < 260; i++) {
    const [a, d] = [r() * 6.283, Math.pow(r(), 0.6) * 1.25]
    disc(g, r() < 0.3 ? '#dfe8f0' : '#f8fbff', Math.cos(a) * d * s * 0.72, Math.sin(a) * d * s, s * (0.05 + r() * 0.13) * (1.35 - d * 0.7))
  }
  if (hoof) for (const e of [-1, 1]) disc(g, '#a4b2c0', e * s * 0.14, 0, s * 0.1, s * 0.3, e * 0.2)
  else {
    disc(g, '#a9b7c4', 0, -s * 0.22, s * 0.27, s * 0.4)
    disc(g, '#a9b7c4', 0, s * 0.45, s * 0.21, s * 0.2)
  }
  g.restore()
}

const RUGS: [RegExp, Draw, boolean?][] = [
  [/rune rug/, runeRug, true],
  [/peppermint/, (g, w, h) => {
    peppermint(g, w, h, '#e4ded0', '#b4202c', '#6a4632')
    g.save()
    g.globalCompositeOperation = 'source-atop'
    fur(g, w, h, 'rgba(255,255,255,0.16)', 'rgba(60,20,20,0.12)', 2200)
    g.restore()
  }, true],
  [/boot footprints/, (g, w, h) => {
    for (const [x, y, t] of [[0.2, 0.26, 0.5], [0.56, 0.28, 0.35], [0.38, 0.72, 0.45], [0.76, 0.76, 0.3]]) print(g, w, h, x, y, t, false)
  }, true],
  [/hoof prints/, (g, w, h) => {
    for (const [x, y, t] of [[0.24, 0.2, 0.3], [0.52, 0.36, 0.2], [0.34, 0.66, 0.3], [0.7, 0.8, 0.2]]) print(g, w, h, x, y, t, true)
  }, true],
  [/bearskin/, (g, w, h) => {
    hide(g, w, h, '#6a4a2c')
    fur(g, w, h, 'rgba(150,108,66,0.5)', 'rgba(48,30,18,0.5)')
    disc(g, '#5a3c24', w / 2, h * 0.09, w * 0.1, h * 0.075)
    for (const e of [-1, 1]) disc(g, '#4a3020', w / 2 + e * w * 0.085, h * 0.045, w * 0.035, h * 0.025)
    disc(g, '#241810', w / 2, h * 0.035, w * 0.03, h * 0.016)
  }, true],
  [/cowhide/, (g, w, h) => {
    hide(g, w, h, '#ece8e2')
    g.save()
    g.globalCompositeOperation = 'source-atop'
    const r = random(17)
    for (let i = 0; i < 46; i++) {
      const [x, y, s] = [r() * w, r() * h, w * (0.02 + r() * 0.07)]
      for (let k = 0; k < 4; k++) disc(g, '#4a2a1c', x + (r() - 0.5) * s * 1.6, y + (r() - 0.5) * s * 1.6, s * (0.4 + r() * 0.6), s * (0.4 + r() * 0.6))
    }
    for (const x of [0, w]) for (const y of [0, h]) halo(g, '50,26,18', x, y, w * 0.3, 0.9)
    g.restore()
    fur(g, w, h, 'rgba(255,255,255,0.14)', 'rgba(40,20,14,0.12)', 1500)
  }, true],
  [/fur rug/, (g, w, h) => {
    fill(g, w, h, '#6a58b4')
    fur(g, w, h, 'rgba(154,136,220,0.36)', 'rgba(50,38,104,0.36)', 5200)
  }],
  [/bob rug \(patterned\)/, (g, w, h) => {
    fill(g, w, h, '#b46a34')
    tiles(g, w, h, 3, 0.03, (x, y, s, i, j) => catFace(g, x + (j % 2 ? s * 0.12 : -s * 0.12), y, s * (0.72 + ((i + j) % 2) * 0.1)))
  }],
  [/bob rug/, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    const s = Math.min(w, h)
    for (const e of [-1, 1]) {
      disc(g, '#c07a3c', w / 2 + e * s * 0.34, h / 2 + s * 0.34, s * 0.15)
      disc(g, '#1c1618', w / 2 + e * s * 0.34, h / 2 + s * 0.37, s * 0.06, s * 0.05)
      for (const t of [-1, 0, 1]) disc(g, '#1c1618', w / 2 + e * s * 0.34 + t * s * 0.055, h / 2 + s * 0.28, s * 0.022)
    }
    disc(g, '#c07a3c', w / 2, h / 2 - s * 0.06, s * 0.43, s * 0.42)
    ring(g, '#e8b45c', s * 0.016, w / 2, h / 2 - s * 0.06, s * 0.36)
    catFace(g, w / 2, h / 2 - s * 0.05, s * 0.56)
  }, true],
  [/armadyl/, (g, w, h) => {
    fill(g, w, h, '#e8b05a')
    frame(g, w, h, '#f4dca4', 0.05, 0.05)
    corners(g, w, h, '#f4dca4', 0.16)
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) claw(g, i % 2 ? '#8ab4c8' : '#5a7ea0', w * (0.5 + e * 0.05), h * (0.68 - i * 0.05), w * (0.5 + e * (0.4 - i * 0.04)), h * (0.2 + i * 0.08), w * 0.07)
    disc(g, '#5a7ea0', w / 2, h * 0.68, w * 0.1, h * 0.09)
    disc(g, '#f0d8a0', w / 2, h * 0.68, w * 0.05, h * 0.05)
  }],
  [/bandos/, (g, w, h) => {
    fill(g, w, h, '#7a9a44')
    frame(g, w, h, '#a4b858', 0.03, 0.06)
    const mark = [0.3, 0.12, 0.72, 0.1, 0.86, 0.34, 0.62, 0.44, 0.7, 0.62, 0.56, 0.9, 0.3, 0.88, 0.42, 0.66, 0.24, 0.52, 0.5, 0.36, 0.28, 0.3]
    g.lineJoin = 'round'
    g.strokeStyle = '#e8d080'
    g.lineWidth = w * 0.06
    poly(g, w, h, '#b4622a', mark)
    g.stroke()
    poly(g, w, h, '#b4622a', mark)
    rhomb(g, '#7a9a44', w * 0.54, h * 0.24, w * 0.09)
  }],
  [/guthix/, (g, w, h) => {
    fill(g, w, h, '#a8cc70')
    frame(g, w, h, '#6aa044', 0.04, 0.03)
    corners(g, w, h, '#86b856', 0.2)
    const leaf = (c: string, s: number) => {
      g.save()
      g.translate(w * 0.5, h * 0.54)
      g.scale(w * 0.42 * s, h * 0.42 * s)
      drop(g, c)
      g.restore()
    }
    leaf('#4a9a38', 1.05)
    leaf('#a8cc70', 0.68)
    leaf('#4a9a38', 0.38)
  }],
  [/saradomin/, (g, w, h) => {
    fill(g, w, h, '#4a98ac')
    frame(g, w, h, '#d8b860', 0.06, 0.03)
    corners(g, w, h, '#d8b860', 0.14)
    star(g, '#a8d0d4', w / 2, h / 2, w * 0.32, w * 0.09, 4, Math.PI / 4)
    g.save()
    g.translate(w / 2, h / 2)
    g.scale(1, h / w)
    star(g, '#f0ecd4', 0, 0, w * 0.42, w * 0.08, 4)
    star(g, '#cfc490', 0, 0, w * 0.2, w * 0.05, 4)
    g.restore()
  }],
  [/zamorak/, (g, w, h) => {
    fill(g, w, h, '#a82c1c')
    frame(g, w, h, '#e88a28', 0.05, 0.03)
    corners(g, w, h, '#d8601c', 0.18)
    for (const e of [-1, 1]) {
      claw(g, '#f0a832', w * 0.5, h * 0.84, w * (0.5 + e * 0.36), h * 0.54, w * 0.1)
      claw(g, '#f0a832', w * (0.5 + e * 0.3), h * 0.68, w * (0.5 + e * 0.26), h * 0.16, w * 0.1)
    }
    claw(g, '#f0a832', w * 0.5, h * 0.92, w * 0.5, h * 0.4, w * 0.08)
  }],
  [/zaros/, (g, w, h) => {
    fill(g, w, h, '#2e2a2c')
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236
      poly(g, 1, 1, '#6c7268', [w / 2, h / 2, w / 2 + Math.cos(a) * h, h / 2 + Math.sin(a) * h, w / 2 + Math.cos(a + 0.2) * h, h / 2 + Math.sin(a + 0.2) * h])
    }
    frame(g, w, h, '#c078d8', 0.04, 0.025)
    ring(g, '#c078d8', w * 0.09, w / 2, h / 2, w * 0.23)
    for (const e of [-1, 1]) line(g, '#c078d8', w * 0.06, [w / 2 - w * 0.16, h / 2 - e * w * 0.16, w / 2 + w * 0.16, h / 2 + e * w * 0.16])
    for (let i = 0; i < 4; i++) poly(g, 1, 1, '#c078d8', [w / 2 + Math.cos(i * 1.5708 - 0.2) * w * 0.26, h / 2 + Math.sin(i * 1.5708 - 0.2) * w * 0.26, w / 2 + Math.cos(i * 1.5708 - 0.26) * w * 0.4, h / 2 + Math.sin(i * 1.5708 - 0.26) * w * 0.4, w / 2 + Math.cos(i * 1.5708 + 0.26) * w * 0.4, h / 2 + Math.sin(i * 1.5708 + 0.26) * w * 0.4, w / 2 + Math.cos(i * 1.5708 + 0.2) * w * 0.26, h / 2 + Math.sin(i * 1.5708 + 0.2) * w * 0.26])
  }],
  [/seren/, (g, w, h) => {
    fill(g, w, h, '#e4e4cc')
    frame(g, w, h, '#8ad4b4', 0.05, 0.03)
    corners(g, w, h, '#7accac', 0.2)
    for (const [k, c] of [[1, '#6ac8a4'], [0.74, '#c4ecd8'], [0.5, '#6ac8a4'], [0.3, '#f8fcf4']] as const) rhomb(g, c, w / 2, h / 2, w * 0.36 * k, h * 0.38 * k)
  }],
  [/decorative black/, decorative('#2c2c30', '#1c1c20', '#8a8a90')],
  [/decorative blue/, decorative('#22386c', '#1a2030', '#c89a3c')],
  [/dragon and unicorn/, decorative('#22283c', '#1c2030', '#c89a3c', (g, w, h) => {
    // A red dragon above and a white unicorn below.
    line(g, '#d8382c', w * 0.06, [w * 0.36, h * 0.52, w * 0.5, h * 0.46, w * 0.44, h * 0.36, w * 0.56, h * 0.28])
    poly(g, w, h, '#d8382c', [0.46, 0.34, 0.24, 0.18, 0.3, 0.42])
    poly(g, w, h, '#d8382c', [0.54, 0.32, 0.8, 0.2, 0.68, 0.42])
    poly(g, w, h, '#d8382c', [0.52, 0.3, 0.6, 0.2, 0.72, 0.26, 0.6, 0.31])
    disc(g, '#ecdcc0', w * 0.52, h * 0.7, w * 0.15, h * 0.05)
    line(g, '#ecdcc0', w * 0.05, [w * 0.62, h * 0.69, w * 0.7, h * 0.6])
    disc(g, '#ecdcc0', w * 0.72, h * 0.6, w * 0.06, h * 0.026, 0.5)
    line(g, '#f0c860', w * 0.014, [w * 0.73, h * 0.58, w * 0.79, h * 0.53])
    for (const x of [0.42, 0.48, 0.58, 0.63]) line(g, '#ecdcc0', w * 0.028, [w * x, h * 0.72, w * (x - 0.02), h * 0.81])
  })],
  [/decorative green/, decorative('#1f4a34', '#1a2a24', '#c89a3c')],
  [/decorative purple/, decorative('#38306c', '#221e3a', '#c89a3c')],
  [/decorative red/, decorative('#7a1c2c', '#4a1420', '#d8a03c')],
  [/decorative yellow/, decorative('#a08a14', '#6e5c10', '#e0c040')],
  [/brown patterned/, (g, w, h) => {
    fill(g, w, h, '#7a5a3c')
    for (const x of [0.08, 0.2, 0.76, 0.88]) {
      g.fillStyle = '#9a7650'
      g.fillRect(w * x, 0, w * 0.04, h)
    }
    tiles(g, w, h, 3, 0.02, (x, y, s, i) => i === 1 && [['#a48a74', 0.72], ['#7a5a3c', 0.44], ['#d8c0a4', 0.28]].forEach(([c, k]) => rhomb(g, c as string, x, y, s * (k as number))))
  }],
  [/circular snake/, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    const s = Math.min(w, h) / 2
    disc(g, '#f0d4a4', w / 2, h / 2, s * 0.98)
    ring(g, '#c89a64', s * 0.03, w / 2, h / 2, s * 0.9)
    disc(g, '#dca878', w / 2, h / 2, s * 0.78)
    for (let i = 0; i < 4; i++) {
      const [x, y] = [w / 2 + Math.cos(i * 1.5708) * s * 0.5, h / 2 + Math.sin(i * 1.5708) * s * 0.5]
      for (const [c, k] of [['#a84a34', 0.16], ['#f0d4a4', 0.09]] as const) rhomb(g, c, x, y, s * k)
    }
    for (const [c, k] of [['#a84a34', 0.26], ['#f0d4a4', 0.18], ['#a84a34', 0.1]] as const) rhomb(g, c, w / 2, h / 2, s * k)
    for (let i = 0; i < 16; i++) disc(g, '#a84a34', w / 2 + Math.cos(i * 0.3927) * s * 0.84, h / 2 + Math.sin(i * 0.3927) * s * 0.84, s * 0.03)
  }, true],
  [/clover/, (g, w, h) => {
    fill(g, w, h, '#a87c5c')
    tiles(g, w, h, 4, 0.05, (x, y, s) => {
      for (const [c, k] of [['#5a3c2c', 1.12], ['#f4eee4', 1]] as const) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) disc(g, c, x + dx * s * 0.19, y + dy * s * 0.19, s * 0.2 * k)
      disc(g, '#f4eee4', x, y, s * 0.2)
    })
    frame(g, w, h, '#f4eee4', 0.012, 0.03)
  }],
  [/concentric/, (g, w, h) => {
    fill(g, w, h, '#4a7a34')
    tiles(g, w, h, 5, 0.06, (x, y, s) => {
      disc(g, '#b8dc84', x, y, s * 0.47)
      disc(g, '#4a7a34', x, y, s * 0.36)
      rhomb(g, '#b8dc84', x, y, s * 0.3)
    })
    frame(g, w, h, '#2f5424', 0.02, 0.045)
  }],
  [/diamonds/, (g, w, h) => {
    fill(g, w, h, '#ecdcc8')
    tiles(g, w, h, 5, 0.03, (x, y, s, i, j) => {
      for (const [c, k] of [[(i + j) % 2 ? '#8a5c44' : '#6a4434', 0.5], ['#ecdcc8', 0.34], ['#a87858', 0.2]] as const) rhomb(g, c, x, y, s * k)
    })
    frame(g, w, h, '#8a5c44', 0.012, 0.03)
  }],
  [/tile patterned/, (g, w, h) => {
    fill(g, w, h, '#f0e6d8')
    tiles(g, w, h, 8, 0.03, (x, y, s, i, j) => {
      rhomb(g, (i + j) % 2 ? '#a87c50' : '#c09a70', x, y, s * 0.42)
      rhomb(g, '#f0e6d8', x, y, s * 0.2)
      disc(g, '#8a5c3c', x + s / 2, y + s / 2, s * 0.09)
    })
    frame(g, w, h, '#a87c50', 0.012, 0.03)
  }],
  [/icon blue/, (g, w, h) => {
    fill(g, w, h, '#2f5590')
    disc(g, '#f0ece0', w / 2, h / 2, w * 0.37, h * 0.43)
    disc(g, '#6e5e34', w / 2, h / 2, w * 0.35, h * 0.415)
    for (const x of [0.15, 0.85]) for (const y of [0.12, 0.88]) star(g, '#f4f6fa', w * x, h * y, w * 0.12, w * 0.026, 4)
  }],
  [/large blue patterned/, (g, w, h) => {
    fill(g, w, h, '#3c5e8c')
    tiles(g, w, h, 3, 0.05, (x, y, s) => {
      g.fillStyle = '#d8dce4'
      g.fillRect(x - s * 0.44, y - s * 0.44, s * 0.88, s * 0.88)
      star(g, '#4a6a94', x, y, s * 0.36, s * 0.12, 8)
      disc(g, '#d8dce4', x, y, s * 0.07)
    })
  }],
  [/large red tasseled/, (g, w, h) => {
    fill(g, w, h, '#e4b47c')
    const m = Math.min(w, h)
    g.fillStyle = '#a83a44'
    g.fillRect(m * 0.14, m * 0.14, w - m * 0.28, h - m * 0.28)
    frame(g, w, h, '#a83a44', 0.05, 0.02)
    tiles(g, w, h, 9, 0.02, (x, y, s, i, j) => (i === 0 || i === 8 || y < m * 0.12 || y > h - m * 0.12) && j % 1 === 0 && rhomb(g, '#a83a44', x, y, s * 0.22))
    corners(g, w, h, '#e4b47c', 0.2)
    for (const k of [0.2, 0.12]) rhomb(g, k > 0.15 ? '#e4b47c' : '#a83a44', w / 2, h / 2, w * k, w * k * 1.4)
  }],
  [/large snake/, snake('#ecd4ac', '#b07048', '#8a4a40')],
  [/lobster/, (g, w, h) => {
    fill(g, w, h, '#a8dcd4')
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#ecf4ec' : '#6ab4b0'
      g.fillRect((i / 8) * w, 0, w / 8, h * 0.13)
      g.fillRect((i / 8) * w, h * 0.87, w / 8, h * 0.13)
    }
    tiles(g, w, h, 5, 0.2, (x, y, s) => rhomb(g, 'rgba(255,255,255,0.28)', x, y, s * 0.4))
    const c = '#e85a20'
    for (const e of [-1, 1]) {
      for (let i = 0; i < 4; i++) line(g, c, w * 0.022, [w * 0.5, h * (0.42 + i * 0.045), w * (0.5 + e * 0.26), h * (0.38 + i * 0.06), w * (0.5 + e * 0.34), h * (0.43 + i * 0.07)])
      line(g, c, w * 0.045, [w * (0.5 + e * 0.05), h * 0.62, w * (0.5 + e * 0.26), h * 0.66, w * (0.5 + e * 0.27), h * 0.74])
      claw(g, c, w * (0.5 + e * 0.29), h * 0.72, w * (0.5 + e * 0.18), h * 0.92, w * 0.12)
      line(g, c, w * 0.012, [w * (0.5 + e * 0.03), h * 0.7, w * (0.5 + e * 0.1), h * 0.86, w * (0.5 + e * 0.05), h * 0.95])
    }
    for (let i = 0; i < 6; i++) disc(g, i % 2 ? '#d04a18' : c, w * 0.5, h * (0.22 + i * 0.055), w * (0.08 + i * 0.008), h * 0.036)
    disc(g, c, w * 0.5, h * 0.6, w * 0.12, h * 0.11)
    for (const a of [-0.5, 0, 0.5]) disc(g, c, w * (0.5 + a * 0.2), h * 0.15, w * 0.055, h * 0.05, a)
  }],
  [/long blue/, plainRug('#14305c', '#a8b4c4', 2)],
  [/long green/, plainRug('#2c4a34', '#24402c')],
  [/long red/, plainRug('#a83a3c', '#8a2c30')],
  [/red patterned/, (g, w, h) => {
    fill(g, w, h, '#3a1c18')
    tiles(g, w, h, 7, 0.02, (x, y, s, i, j) => rhomb(g, ['#a83a2c', '#c89a5c', '#6a3424'][(i + j * 2) % 3], x, y, s * 0.48))
    frame(g, w, h, '#a83028', 0.03, 0.06)
    poly(g, w, h, '#f0d8b0', [0.5, 0.17, 0.77, 0.3, 0.77, 0.7, 0.5, 0.83, 0.23, 0.7, 0.23, 0.3])
    poly(g, w, h, '#b8382c', [0.5, 0.19, 0.75, 0.31, 0.75, 0.69, 0.5, 0.81, 0.25, 0.69, 0.25, 0.31])
  }],
  [/semicircular/, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    disc(g, '#d84a38', w / 2, 0, w * 0.49, h * 0.98)
    for (const k of [0.4, 0.3]) {
      g.strokeStyle = '#a82c24'
      g.lineWidth = w * 0.02
      g.beginPath()
      g.ellipse(w / 2, 0, w * k, h * k * 2, 0, 0, Math.PI)
      g.stroke()
    }
  }, true],
  [/shabby blue/, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    const r = random(6)
    fill(g, w, h, '#4f7470')
    for (let i = 0; i < 26; i++) halo(g, i % 2 ? '130,158,148' : '40,62,66', r() * w, r() * h, w * (0.1 + r() * 0.2), 0.4)
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 44; i++) {
      const a = r() * 4
      const [x, y] = a < 1 ? [r() * w, 0] : a < 2 ? [r() * w, h] : a < 3 ? [0, r() * h] : [w, r() * h]
      disc(g, '#000', x, y, w * r() * 0.05, w * r() * 0.05)
    }
    disc(g, '#000', w * 0.2, h * 0.82, w * 0.06, w * 0.04, 0.6)
    disc(g, '#000', w * 0.84, h * 0.3, w * 0.03, w * 0.08)
    g.globalCompositeOperation = 'source-over'
  }, true],
  [/shabby oval/, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    disc(g, '#8a6228', w / 2, h / 2, w * 0.49, h * 0.49)
    disc(g, '#b08438', w / 2, h / 2, w * 0.43, h * 0.44)
    g.save()
    g.beginPath()
    g.ellipse(w / 2, h / 2, w * 0.4, h * 0.41, 0, 0, Math.PI * 2)
    g.clip()
    tiles(g, w, h, 6, 0, (x, y, s, i, j) => line(g, '#8a6228', s * 0.14, (i + j) % 2 ? [x - s * 0.5, y, x + s * 0.5, y] : [x, y - s * 0.5, x, y + s * 0.5]))
    g.restore()
  }, true],
  [/small blue/, (g, w, h) => {
    fill(g, w, h, '#35609c')
    const m = Math.min(w, h)
    for (const [x0, y0, x1, y1] of [[0.1, 0.12, 0.1, 0.88], [0.9, 0.12, 0.9, 0.88], [0.3, 0.09, 0.7, 0.09], [0.3, 0.91, 0.7, 0.91]]) {
      line(g, '#f0f2f6', m * 0.022, [w * x0, h * y0, w * x1, h * y1])
      rhomb(g, '#f0f2f6', w * x0, h * y0, m * 0.035)
      rhomb(g, '#f0f2f6', w * x1, h * y1, m * 0.035)
    }
  }],
]

// ---------------------------------------------------------------- which picture for which piece

const find = <T extends [RegExp, ...unknown[]]>(list: T[], n: string) => list.find(([re]) => re.test(n))

export function rugPicture(name: string): Picture | null {
  const n = name.toLowerCase()
  const hit = find(RUGS, n)
  if (!hit) return null
  const draw = hit[1]
  return { key: `rug|${n}`, cut: hit[2], draw: (g, w, h, s) => {
    draw(g, w, h, s)
    if (draw !== runeRug) weave(g, w, h)
  } }
}

/** What to paint on a wall piece or a free sign. */
export function wallPicture(name: string): Picture | null {
  const n = name.toLowerCase()
  if (/maple|easel/.test(n)) return null
  if (n === 'dartboard') return { key: n, draw: dartboard }
  if (/bat bunting/.test(n)) return { key: n, draw: batBunting, cut: true }
  if (/cobweb/.test(n)) return { key: n, draw: cobweb, soft: true }
  if (/mural|(star|gatestone|power) ritual/.test(n)) return signPicture(name)
  const hit = find(PAINTINGS, n)
  // All certificates have the same text: only the ribbon of the model is different.
  return hit ? { key: /certificate/.test(n) ? 'certificate' : n, draw: hit[1] } : null
}
export function signPicture(name: string): Picture | null {
  const n = name.toLowerCase()
  const hit = find(SIGNS, n)
  return hit ? { key: `sign|${n.replace(/ \((un)?lit\)/, '')}`, draw: hit[1], cut: true, glow: 0.55 } : null
}

export const graveWords = (name: string): Picture => ({ key: `grave|${name}`, draw: grave })
export const SOIL: Picture = { key: 'soil', draw: soil, cut: true }
export const ASH: Picture = { key: 'ash', draw: ash, soft: true }
export const SHADOW: Picture = { key: 'shadow', draw: softSpot('10,10,20', 0.6), soft: true }
export const PEPPERMINT: Picture = { key: 'peppermint', draw: (g, w, h) => peppermint(g, w, h, '#dfe9f2', '#c02430', '#c02430') }
/** The board of the lodge sign, with a point at the right. The back has no words. */
export const lodge = (words: boolean): Picture => ({ key: `lodge|${words}`, cut: true, draw: (g, w, h) => {
  poly(g, w, h, '#b9bec6', [0.02, 0.1, 0.82, 0.1, 0.99, 0.5, 0.82, 0.9, 0.02, 0.9, 0.09, 0.5])
  poly(g, w, h, '#f4f4f6', [0.05, 0.15, 0.81, 0.15, 0.96, 0.5, 0.81, 0.85, 0.05, 0.85, 0.12, 0.5])
  if (!words) return
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#c01c28'
  g.font = `italic bold ${Math.round(h * 0.3)}px Georgia, serif`
  g.fillText("Santa's", w * 0.48, h * 0.36)
  g.fillText('Lodge', w * 0.48, h * 0.66)
  for (const x of [0.17, 0.83]) {
    for (const e of [-1, 1]) disc(g, '#2c8a3c', w * x + e * h * 0.07, h * 0.5, h * 0.085, h * 0.045, e * 0.5)
    disc(g, '#c01c28', w * x, h * 0.5, h * 0.035)
  }
} })
/** The field of a portal: a spiral of light around a bright centre. */
export function swirl(colour: number): Picture {
  const [r, gr, b] = [(colour >> 16) & 255, (colour >> 8) & 255, colour & 255]
  const mix = (k: number, a = 1) => `rgba(${[r, gr, b].map((v) => Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1))).join(',')},${a})`
  return { key: `swirl|${colour}`, glow: 0.85, draw: (g, w, h) => {
    const s = Math.min(w, h) / 2
    fill(g, w, h, mix(0.32))
    const n = random(colour)
    for (let i = 0; i < 260; i++) {
      const [a, d, l] = [n() * 6.283, Math.sqrt(n()) * s, 0.4 + n() * 1.1]
      g.strokeStyle = mix(0.4 + n() * 1.1, 0.34)
      g.lineWidth = s * (0.01 + n() * 0.05)
      g.lineCap = 'round'
      g.beginPath()
      // Each stroke goes round the centre and a little to the inside.
      for (let k = 0; k <= 10; k++) g.lineTo(w / 2 + Math.cos(a + (l * k) / 10) * d * (1 - k * 0.022), h / 2 + Math.sin(a + (l * k) / 10) * d * (1 - k * 0.022))
      g.stroke()
    }
    halo(g, [r, gr, b].map((v) => Math.round(v + (255 - v) * 0.5)).join(','), w / 2, h / 2, s * 0.62, 0.75)
    for (let i = 0; i < 70; i++) {
      const [a, d] = [n() * 6.283, s * (0.2 + n() * 0.76)]
      disc(g, mix(1.7, 0.85), w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, s * (0.004 + n() * 0.012))
    }
    halo(g, '255,255,255', w / 2, h / 2, s * 0.26, 1)
    ring(g, mix(1.5, 0.8), s * 0.05, w / 2, h / 2, s * 0.96)
  } }
}

/** The light in a carved pumpkin. */
export const EMBER: Picture = { key: 'ember', glow: 0.9, draw: (g, w, h) => fill(g, w, h, fade(g, h, '#ffb428', '#ffd860', '#ff9a20')) }
export const NET: Picture = { key: 'net', draw: net, cut: true }
export const DIAL: Picture = { key: 'dial', draw: dial, cut: true }
