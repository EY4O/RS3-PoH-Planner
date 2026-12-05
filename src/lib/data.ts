import { useCallback, useEffect, useState } from 'react'
import {
  fetchFurniture,
  fetchGePrices,
  pricesForFurniture,
  rowToFurniture,
  furnitureToRow,
  type Furniture,
  type FurnitureFile,
  type PriceFile,
} from '../data/wiki'

export type Source = 'live' | 'cache' | 'stored' | 'loading'

export interface GameData {
  furniture: Furniture[]
  byName: Map<string, Furniture>
  prices: Record<string, number>
  /** Exact furniture sizes from public/data/sizes.json (name -> [w, h]), if any. */
  sizes: Record<string, [number, number]>
  /** Unix seconds of the GE price update. */
  priceUpdated: number
  priceSource: Source
  furnitureSource: Source
  sample: boolean
  error: string | null
  syncing: boolean
}

const CACHE_KEY = 'poh-wiki-cache-v1'
const PRICE_MAX_AGE = 3 * 60 * 60 * 1000 // 3 hours
const FURNITURE_MAX_AGE = 24 * 60 * 60 * 1000 // 1 day

interface Cache {
  furniture?: { at: number; file: FurnitureFile }
  prices?: { at: number; file: PriceFile }
}

function readCache(): Cache {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as Cache
  } catch {
    return {}
  }
}

function writeCache(c: Cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(c))
  } catch {
    // Storage full or blocked: live data still works for this visit.
  }
}

let storedSizes: Record<string, [number, number]> = {}

function build(furn: FurnitureFile, prices: PriceFile, fSrc: Source, pSrc: Source, extra: Partial<GameData> = {}): GameData {
  const furniture = furn.items.map(rowToFurniture)
  return {
    furniture,
    sizes: storedSizes,
    byName: new Map(furniture.map((f) => [f.name, f])),
    prices: prices.prices,
    priceUpdated: prices.updated,
    priceSource: pSrc,
    furnitureSource: fSrc,
    sample: !!furn.sample && fSrc === 'stored',
    error: null,
    syncing: false,
    ...extra,
  }
}

const EMPTY: GameData = {
  furniture: [],
  byName: new Map(),
  prices: {},
  sizes: {},
  priceUpdated: 0,
  priceSource: 'loading',
  furnitureSource: 'loading',
  sample: false,
  error: null,
  syncing: true,
}

async function loadStored(): Promise<{ furn: FurnitureFile; prices: PriceFile }> {
  const base = import.meta.env.BASE_URL
  const [f, p] = await Promise.all([
    fetch(`${base}data/furniture.json`).then((r) => r.json() as Promise<FurnitureFile>),
    fetch(`${base}data/prices.json`).then((r) => r.json() as Promise<PriceFile>),
  ])
  try {
    const res = await fetch(`${base}data/sizes.json`)
    if (res.ok) storedSizes = ((await res.json()) as { sizes?: Record<string, [number, number]> }).sizes ?? {}
  } catch {
    // No exact sizes: estimates are used.
  }
  return { furn: f, prices: p }
}

/**
 * Load game data. Order: stored files (always, fast) -> browser cache -> live wiki sync.
 * If the wiki cannot be reached, the stored or cached data stays in use.
 */
export function useGameData(): { data: GameData; resync: () => void } {
  const [data, setData] = useState<GameData>(EMPTY)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    let cancelled = false
    const force = tick > 0
    ;(async () => {
      let furn: FurnitureFile
      let prices: PriceFile
      let fSrc: Source = 'stored'
      let pSrc: Source = 'stored'
      try {
        ;({ furn, prices } = await loadStored())
      } catch {
        furn = { updated: '', items: [] }
        prices = { updated: 0, prices: {} }
      }
      const cache = readCache()
      const now = Date.now()
      if (cache.furniture && cache.furniture.file.items.length > furn.items.length) {
        furn = cache.furniture.file
        fSrc = 'cache'
      }
      if (cache.prices && cache.prices.file.updated >= prices.updated) {
        prices = { ...prices, ...cache.prices.file, prices: { ...prices.prices, ...cache.prices.file.prices } }
        pSrc = 'cache'
      }
      if (cancelled) return
      setData(build(furn, prices, fSrc, pSrc, { syncing: true }))

      const errors: string[] = []
      const needFurn = force || !cache.furniture || now - cache.furniture.at > FURNITURE_MAX_AGE
      const needPrices = force || !cache.prices || now - cache.prices.at > PRICE_MAX_AGE

      if (needFurn) {
        try {
          const items = await fetchFurniture(fetch, ctrl.signal)
          furn = { updated: new Date().toISOString(), items: items.map(furnitureToRow) }
          fSrc = 'live'
          cache.furniture = { at: Date.now(), file: furn }
        } catch (e) {
          if (cancelled) return
          errors.push(`furniture (${(e as Error).message})`)
        }
      }
      if (needPrices) {
        try {
          const all = await fetchGePrices(fetch, ctrl.signal)
          const small = pricesForFurniture(all, furn.items.map(rowToFurniture))
          prices = { ...prices, updated: all.updated, prices: { ...prices.prices, ...small.prices } }
          pSrc = 'live'
          cache.prices = { at: Date.now(), file: small }
        } catch (e) {
          if (cancelled) return
          errors.push(`prices (${(e as Error).message})`)
        }
      }
      if (cancelled) return
      writeCache(cache)
      setData(
        build(furn, prices, fSrc, pSrc, {
          error: errors.length ? `Could not sync ${errors.join(' and ')} from the wiki. Using saved data.` : null,
        }),
      )
    })()
    return () => {
      cancelled = true
      ctrl.abort()
    }
  }, [tick])

  const resync = useCallback(() => setTick((t) => t + 1), [])
  return { data, resync }
}
