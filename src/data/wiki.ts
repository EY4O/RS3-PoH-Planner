// Fetch and parse furniture and Grand Exchange price data from the RuneScape Wiki.
// Works in the browser (the wiki API sends CORS headers with origin=*) and in Node 18+.
// Wiki content is CC BY-NC-SA 3.0.

export const WIKI_API = 'https://runescape.wiki/api.php'

export interface Material {
  name: string
  qty: number
}

export interface Furniture {
  name: string
  category: string
  subcategory: string
  /** Construction level, or null if the wiki has no recipe. */
  level: number | null
  xp: number | null
  /** Name of the plans item, if the furniture needs plans. */
  plans: string | null
  materials: Material[]
}

/** Compact row as stored in furniture.json: [name, category, subcategory, level, xp, plans, [[material, qty], ...]] */
export type FurnitureRow = [string, string, string, number | null, number | null, string | null, [string, number][]]

export interface FurnitureFile {
  updated: string
  sample?: boolean
  items: FurnitureRow[]
}

export interface PriceFile {
  /** Unix time (seconds) of the wiki GE price update. */
  updated: number
  sample?: boolean
  prices: Record<string, number>
}

export function rowToFurniture(r: FurnitureRow): Furniture {
  return {
    name: r[0],
    category: r[1],
    subcategory: r[2],
    level: r[3],
    xp: r[4],
    plans: r[5],
    materials: r[6].map(([name, qty]) => ({ name, qty })),
  }
}

export function furnitureToRow(f: Furniture): FurnitureRow {
  return [f.name, f.category, f.subcategory, f.level, f.xp, f.plans, f.materials.map((m) => [m.name, m.qty])]
}

interface BucketRow {
  'furniture.page_name': string
  'furniture.category'?: string
  'furniture.subcategory'?: string
  'furniture.plans'?: string
  'recipe.production_json'?: string
}

interface Production {
  materials?: { name: string; quantity: string }[]
  skills?: { name: string; level: string; experience: string }[]
}

/** Turn raw Bucket API rows into furniture. Keeps the first recipe of each page. */
export function parseBucketRows(rows: BucketRow[]): Furniture[] {
  const seen = new Set<string>()
  const out: Furniture[] = []
  for (const row of rows) {
    const name = row['furniture.page_name']
    // A page about building plans (an item) is not a furniture piece.
    if (!name || seen.has(name) || name.startsWith('Furniture plans:')) continue
    seen.add(name)
    let level: number | null = null
    let xp: number | null = null
    let materials: Material[] = []
    if (row['recipe.production_json']) {
      try {
        const p = JSON.parse(row['recipe.production_json']) as Production
        const skill = p.skills?.find((s) => s.name === 'Construction')
        if (skill) {
          level = Number(skill.level) || null
          xp = Number(skill.experience) || 0
        }
        materials = (p.materials ?? [])
          .map((m) => ({ name: m.name, qty: Number(m.quantity) || 0 }))
          .filter((m) => m.name && m.qty > 0)
      } catch {
        // Bad recipe JSON: keep the item without materials.
      }
    }
    out.push({
      name,
      category: row['furniture.category'] || 'Misc',
      subcategory: row['furniture.subcategory'] || '',
      level,
      xp,
      plans: row['furniture.plans'] || null,
      materials,
    })
  }
  out.sort((a, b) => a.name.localeCompare(b.name))
  return out
}

type FetchFn = typeof fetch

const PAGE = 500

export async function fetchFurniture(fetchFn: FetchFn = fetch, signal?: AbortSignal): Promise<Furniture[]> {
  let rows: BucketRow[] = []
  for (let offset = 0; offset < 5000; offset += PAGE) {
    const query =
      "bucket('furniture').join('recipe','furniture.page_name','recipe.page_name')" +
      ".select('furniture.page_name','furniture.category','furniture.subcategory','furniture.plans','recipe.production_json')" +
      `.where('Category:Furniture').limit(${PAGE}).offset(${offset}).run()`
    const url = `${WIKI_API}?action=bucket&format=json&origin=*&query=${encodeURIComponent(query)}`
    const res = await fetchFn(url, { signal })
    if (!res.ok) throw new Error(`Wiki furniture request failed: HTTP ${res.status}`)
    const json = (await res.json()) as { bucket?: BucketRow[]; error?: unknown }
    if (!Array.isArray(json.bucket)) throw new Error('Wiki furniture request returned no data')
    rows = rows.concat(json.bucket)
    if (json.bucket.length < PAGE) break
  }
  const items = parseBucketRows(rows)
  if (items.length < 100) throw new Error(`Wiki returned only ${items.length} furniture items`)
  return items
}

/** Parse the wiki Module:GEPrices/data.json content. */
export function parseGePrices(raw: Record<string, unknown>): PriceFile {
  const prices: Record<string, number> = {}
  let updated = 0
  for (const [k, v] of Object.entries(raw)) {
    if (k === '%LAST_UPDATE%') updated = Number(v) || 0
    else if (k.startsWith('%')) continue
    else if (typeof v === 'number') prices[k] = v
  }
  return { updated, prices }
}

export async function fetchGePrices(fetchFn: FetchFn = fetch, signal?: AbortSignal): Promise<PriceFile> {
  const url =
    `${WIKI_API}?action=query&prop=revisions&rvprop=content&rvslots=main` +
    '&titles=Module:GEPrices/data.json&format=json&formatversion=2&origin=*'
  const res = await fetchFn(url, { signal })
  if (!res.ok) throw new Error(`Wiki price request failed: HTTP ${res.status}`)
  const json = (await res.json()) as {
    query?: { pages?: { revisions?: { slots?: { main?: { content?: string } } }[] }[] }
  }
  const content = json.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content
  if (!content) throw new Error('Wiki price request returned no data')
  const file = parseGePrices(JSON.parse(content))
  if (Object.keys(file.prices).length < 1000) throw new Error('Wiki price data looks incomplete')
  return file
}

/** Keep only prices for items that some furniture uses (smaller stored file). */
export function pricesForFurniture(prices: PriceFile, items: Furniture[]): PriceFile {
  const names = new Set(items.flatMap((f) => f.materials.map((m) => m.name)))
  for (const f of items) if (f.plans) names.add(f.plans)
  const out: Record<string, number> = {}
  for (const n of [...names].sort()) if (n in prices.prices) out[n] = prices.prices[n]
  return { updated: prices.updated, prices: out }
}

export function wikiUrl(page: string): string {
  return `https://runescape.wiki/w/${encodeURIComponent(page.replace(/ /g, '_'))}`
}

/** Inventory picture of an item on the wiki. File names use "-" where the item name has "/". */
export function wikiImage(name: string): string {
  return `https://runescape.wiki/images/${encodeURIComponent(name.replace(/ /g, '_').replace(/\//g, '-'))}.png`
}

/** Main picture of a furniture page (most are the in-game look): [file name, width, height]. */
export type Picture = [string, number, number]

export interface PictureFile {
  pictures: Record<string, Picture>
}

/** Width of the picture that the hover preview and the details panel ask for (one size, so the browser caches it once). */
export const PICTURE_WIDTH = 300

/** A wiki picture at a display width. The wiki makes the small version; small files are used as they are. */
export function wikiThumb(pic: Picture, width: number): string {
  const file = encodeURIComponent(pic[0])
  return pic[1] <= width ? `https://runescape.wiki/images/${file}` : `https://runescape.wiki/images/thumb/${file}/${width}px-${file}`
}

interface PageImageRow {
  title: string
  pageimage?: string
  original?: { width: number; height: number }
}

/** Get the main picture of each furniture page. Names with no picture are not in the result. */
export async function fetchPictures(names: string[], fetchFn: FetchFn = fetch, signal?: AbortSignal): Promise<Record<string, Picture>> {
  const out: Record<string, Picture> = {}
  const BATCH = 50
  for (let i = 0; i < names.length; i += BATCH) {
    const titles = names.slice(i, i + BATCH).join('|')
    const url = `${WIKI_API}?action=query&prop=pageimages&piprop=name%7Coriginal&pilimit=${BATCH}&redirects=1&format=json&formatversion=2&origin=*&titles=${encodeURIComponent(titles)}`
    const res = await fetchFn(url, { signal })
    if (!res.ok) throw new Error(`Wiki picture request failed: HTTP ${res.status}`)
    const json = (await res.json()) as { query?: { pages?: PageImageRow[]; normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[] } }
    if (!json.query?.pages) throw new Error('Wiki picture request returned no data')
    // The wiki can change a title (normalize it or follow a redirect): map it back to our name.
    const back = new Map<string, string>()
    for (const r of json.query.redirects ?? []) back.set(r.to, r.from)
    for (const n of json.query.normalized ?? []) back.set(n.to, n.from)
    const original = (title: string) => {
      const a = back.get(title) ?? title
      return back.get(a) ?? a
    }
    for (const p of json.query.pages) {
      if (p.pageimage && p.original) out[original(p.title)] = [p.pageimage, p.original.width, p.original.height]
    }
  }
  return out
}
