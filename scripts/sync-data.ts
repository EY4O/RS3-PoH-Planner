// Download furniture and GE prices from the RuneScape Wiki into public/data/.
// The site uses these files as a fallback when the browser cannot reach the wiki.
// If the wiki cannot be reached, the files that are already there stay unchanged.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fetchFurniture, fetchGePrices, fetchPictures, furnitureToRow, pricesForFurniture } from '../src/data/wiki.ts'

const out = (name: string) => fileURLToPath(new URL(`../public/data/${name}`, import.meta.url))
const headers = { 'User-Agent': 'RS3-POH-Planner data sync (github.com/EY4O/RS3-POH-Planner)' }
const fetchWithUa: typeof fetch = (input, init) => fetch(input, { ...init, headers })

async function main() {
  const items = await fetchFurniture(fetchWithUa)
  const all = await fetchGePrices(fetchWithUa)
  const prices = pricesForFurniture(all, items)
  writeFileSync(out('furniture.json'), JSON.stringify({ updated: new Date().toISOString(), items: items.map(furnitureToRow) }) + '\n')
  writeFileSync(out('prices.json'), JSON.stringify(prices, null, 0) + '\n')
  console.log(`Saved ${items.length} furniture items and ${Object.keys(prices.prices).length} prices.`)
  await syncPictures(items.map((f) => f.name))
}

/** Picture file names change rarely: write the file only when the content changes. */
async function syncPictures(names: string[]) {
  try {
    const found = await fetchPictures(names, fetchWithUa)
    const pictures = Object.fromEntries(Object.keys(found).sort().map((n) => [n, found[n]]))
    const text = JSON.stringify({ pictures }) + '\n'
    const file = out('pictures.json')
    if (existsSync(file) && readFileSync(file, 'utf8') === text) return console.log('Pictures: no change.')
    writeFileSync(file, text)
    console.log(`Saved ${Object.keys(pictures).length} furniture pictures.`)
  } catch (e) {
    console.error(`Picture sync failed: ${(e as Error).message}. Keeping the stored pictures.`)
  }
}

main().catch((e) => {
  console.error(`Wiki sync failed: ${e.message}. Keeping the stored data.`)
  process.exit(process.env.SYNC_STRICT ? 1 : 0)
})
