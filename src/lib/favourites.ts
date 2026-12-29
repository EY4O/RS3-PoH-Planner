// Furniture that the player marked with a star. Saved in the browser, for all plans.
import { currentName } from '../data/renames'

const KEY = 'poh-favourites-v1'

export function loadFavourites(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]') as unknown
    return new Set(Array.isArray(raw) ? raw.filter((n): n is string => typeof n === 'string').slice(0, 2000).map(currentName) : [])
  } catch {
    return new Set()
  }
}

export function saveFavourites(names: Set<string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...names]))
  } catch {
    // Storage full or blocked: the stars work for this visit only.
  }
}
