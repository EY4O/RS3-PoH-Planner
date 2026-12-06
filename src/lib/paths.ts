// Garden cobblestone paths. A path piece is not a rectangle: the curved piece is a quarter
// ring, the diagonal piece is a triangle, and so on. This file gives the area of each variant
// and a fixed layout of stones in that area. The 2D plot and the 3D view use the same stones.
// The shapes follow the wiki pictures of the game pieces.

export type PathVariant = 'curved' | 'diagonal' | 'edge' | 'end' | 'straight' | 'thin'

export interface PathInfo {
  variant: PathVariant
  dark: boolean
  /** Different stone layouts for pieces with the same area ("diagonal 1" and "diagonal 2"). */
  seed: number
}

const NAME = /^(dark|light) cobblestone path \((curved|diagonal 1|diagonal 2|edge|end|straight|thin)\)$/i

/** The path variant of a furniture name, or null if the name is not a cobblestone path. */
export function pathInfo(name: string): PathInfo | null {
  const m = NAME.exec(name)
  if (!m) return null
  const v = m[2].toLowerCase()
  const variant = (v.startsWith('diagonal') ? 'diagonal' : v) as PathVariant
  return { variant, dark: m[1].toLowerCase() === 'dark', seed: v === 'diagonal 2' ? 2 : 1 }
}

/**
 * Is the point (x, y) on the path? x and y are in tiles in the footprint of the piece
 * before it is turned (0..w, 0..h, y down). The shapes follow an in-game picture with the tile grid.
 * - straight (2x2): all of the footprint.
 * - thin (2x2): a column of stones, 1 tile wide, in the middle.
 * - edge (2x2): a band along the left side.
 * - diagonal (2x2): the bottom-left part, with a slanted right side.
 * - curved (4x4): a quarter ring around the bottom-right corner. It joins the bottom edge to the right edge.
 * - end (1x2): a round end. It is 2 tiles wide at the top, so its stones go over the sides of the footprint.
 */
export function insidePath(variant: PathVariant, x: number, y: number, w: number, h: number): boolean {
  if (y < 0 || y > h) return false
  if (variant === 'end') return ((x - w / 2) / (0.95 * w)) ** 2 + (y / (0.75 * h)) ** 2 <= 1
  if (x < 0 || x > w) return false
  const nx = x / w
  const ny = y / h
  switch (variant) {
    case 'curved': {
      const r = Math.hypot(1 - nx, 1 - ny)
      return r >= 0.5 && r <= 1
    }
    case 'diagonal':
      return nx <= 0.38 + 0.75 * ny
    case 'edge':
      return nx <= 0.6
    case 'thin':
      return Math.abs(nx - 0.5) <= 0.25
    default:
      return true
  }
}

/** The box where a variant can have stones: [x0, x1]. Only the end piece is wider than its footprint. */
function stoneSpan(variant: PathVariant, w: number): [number, number] {
  return variant === 'end' ? [-w / 2, w * 1.5] : [0, w]
}

export interface Stone {
  /** Centre, in tiles in the footprint before it is turned. */
  x: number
  y: number
  /** Mean radius in tiles. */
  r: number
  /** Turn of the stone in radians. */
  turn: number
  /** Width to depth ratio (stones are not round). */
  stretch: number
  /** Outline as points around the centre, for the 2D plot. */
  points: [number, number][]
}

/** Small fixed random-number generator, so each variant always gets the same stones. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const STEP = 0.5
const cache = new Map<string, Stone[]>()

/** The stones of a path piece with footprint w x h (before it is turned). */
export function pathStones(info: PathInfo, w: number, h: number): Stone[] {
  const key = `${info.variant}|${info.seed}|${w}|${h}`
  const hit = cache.get(key)
  if (hit) return hit
  const rand = rng(info.variant.length * 7919 + info.seed * 104729 + w * 31 + h)
  const out: Stone[] = []
  const [x0, x1] = stoneSpan(info.variant, w)
  for (let gy = STEP / 2; gy < h; gy += STEP) {
    for (let gx = x0 + STEP / 2; gx < x1; gx += STEP) {
      const x = gx + (rand() - 0.5) * 0.16
      const y = gy + (rand() - 0.5) * 0.16
      const r = 0.14 + rand() * 0.09
      const turn = rand() * Math.PI
      const stretch = 0.75 + rand() * 0.5
      const sides = 6 + Math.floor(rand() * 3)
      const noise = Array.from({ length: sides }, () => 0.82 + rand() * 0.3)
      // Keep the stone only if all of it is on the path.
      const m = r * 0.8
      const probes: [number, number][] = [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]]
      if (!probes.every(([dx, dy]) => insidePath(info.variant, x + dx, y + dy, w, h))) continue
      const points = noise.map((n, i): [number, number] => {
        const a = (i / sides) * Math.PI * 2
        const px = Math.cos(a) * r * n * stretch
        const py = (Math.sin(a) * r * n) / stretch
        return [x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)]
      })
      out.push({ x, y, r, turn, stretch, points })
    }
  }
  cache.set(key, out)
  return out
}

const dCache = new Map<Stone[], string>()

/** SVG path of the stones, in the footprint before it is turned. */
export function stonesPath(stones: Stone[]): string {
  let d = dCache.get(stones)
  if (d === undefined) {
    d = stones.map((s) => 'M' + s.points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L') + 'Z').join('')
    dCache.set(stones, d)
  }
  return d
}

/**
 * SVG transform that puts the footprint of a piece (before it is turned) at its place on the plot.
 * w and h are the size on the plot (after the turn).
 */
export function turnTransform(x: number, y: number, w: number, h: number, rot: number): string {
  switch (rot) {
    case 90:
      return `translate(${x + w},${y}) rotate(90)`
    case 180:
      return `translate(${x + w},${y + h}) rotate(180)`
    case 270:
      return `translate(${x},${y + h}) rotate(270)`
    default:
      return `translate(${x},${y})`
  }
}
