/**
 * Game models for the 3D view, on the developer's PC only.
 *
 * The models belong to Jagex and are not part of this project or its web site. A player can
 * export them from their own copy of the game (scripts/convert-meshes.py) into `local-models/`.
 * Only the dev server serves that folder, and only a dev build looks for it.
 */

/** Furniture name -> number of its model file. */
export type ModelIndex = Record<string, number>

export const MODEL_FOLDER = `${import.meta.env.BASE_URL}local-models/`

/** Read the list of local models. Null when there are none (always null in a production build). */
export async function fetchModelIndex(): Promise<ModelIndex | null> {
  if (!import.meta.env.DEV) return null
  try {
    const r = await fetch(`${MODEL_FOLDER}index.json`)
    if (!r.ok) return null
    const data = (await r.json()) as { models?: unknown }
    return data.models && typeof data.models === 'object' ? (data.models as ModelIndex) : null
  } catch {
    return null
  }
}

const SWITCH_KEY = 'poh-game-models'

/** On until the player turns it off. It does nothing where there is no list of local models. */
export function loadModelSwitch(): boolean {
  try {
    return localStorage.getItem(SWITCH_KEY) !== '0'
  } catch {
    return true
  }
}

export function saveModelSwitch(on: boolean) {
  try {
    localStorage.setItem(SWITCH_KEY, on ? '1' : '0')
  } catch {
    // Storage is not available: the switch works for this visit only.
  }
}
