// Download furniture and GE prices from the RuneScape Wiki into public/data/.
// The site uses these files as a fallback when the browser cannot reach the wiki.
// If the wiki cannot be reached, the files that are already there stay unchanged.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fetchFurniture, fetchGePrices, furnitureToRow, pricesForFurniture } from '../src/data/wiki.ts'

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
}

main().catch((e) => {
  console.error(`Wiki sync failed: ${e.message}. Keeping the stored data.`)
  process.exit(process.env.SYNC_STRICT ? 1 : 0)
})
