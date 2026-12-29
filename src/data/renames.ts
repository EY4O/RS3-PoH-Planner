// Furniture pages that got a new name on the wiki. Saved plans and share links can still have the old name.
// The keys of sizes.json and looks.json use the new names.
const TRIM = /^Flowerbed trim \((stone|wood)\) (\(\d-tile\))$/

/** The name that the wiki uses now. */
export function currentName(name: string): string {
  if (name === 'Banquet') return 'Banquet table'
  return name.replace(TRIM, (_, kind: string, tile: string) => `${kind === 'stone' ? 'Stone' : 'Wood'} trim ${tile}`)
}

/** The name before the change, for files that were made at that time (the game models). */
export function formerName(name: string): string {
  if (name === 'Banquet table') return 'Banquet'
  return name.replace(/^(Stone|Wood) trim (\(\d-tile\))$/, (_, kind: string, tile: string) => `Flowerbed trim (${kind.toLowerCase()}) ${tile}`)
}
