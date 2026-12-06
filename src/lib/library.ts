import { newId, starterPlan, sanitizePlan, type Plan } from './plan'

// Saved plans in the browser. One is "current"; each has its own undo history while open.

export interface SavedPlan {
  id: string
  updated: number
  plan: Plan
}

export interface Library {
  current: string
  plans: SavedPlan[]
}

export const LIBRARY_KEY = 'poh-library-v1'
const OLD_KEY = 'poh-plan-v1'

/** Plans that THIS tab deleted. A save must not bring them back from the stored copy. */
const removed = new Set<string>()

/** The library in the browser storage, or null if there is none (or it cannot be read). */
export function readStored(): Library | null {
  try {
    const raw = JSON.parse(localStorage.getItem(LIBRARY_KEY) || 'null') as Library | null
    if (raw && Array.isArray(raw.plans) && raw.plans.length) {
      // One damaged entry must not hide the other plans.
      const plans = raw.plans
        .filter((p) => p && typeof p === 'object')
        .map((p) => ({ id: String(p.id), updated: Number(p.updated) || 0, plan: sanitizePlan(p.plan) }))
        .filter((p): p is SavedPlan => !!p.plan)
      if (plans.length) return { current: plans.some((p) => p.id === raw.current) ? raw.current : plans[0].id, plans }
    }
  } catch {
    // fall through
  }
  return null
}

export function loadLibrary(): Library {
  const stored = readStored()
  if (stored) return stored
  let first = starterPlan()
  try {
    const old = sanitizePlan(JSON.parse(localStorage.getItem(OLD_KEY) || 'null'))
    if (old) first = old
  } catch {
    // ignore
  }
  const id = newId()
  return { current: id, plans: [{ id, updated: Date.now(), plan: first }] }
}

/**
 * Put the plans of the stored library into `lib`, so that a save from this tab does not
 * delete the work of a second tab:
 * - a stored plan that this tab does not have stays (unless this tab deleted it);
 * - for a plan that both have, the newer one stays. The current plan of this tab always wins.
 */
export function mergeLibraries(lib: Library, stored: Library | null): Library {
  if (!stored) return lib
  const byId = new Map(stored.plans.map((p) => [p.id, p]))
  const mine = new Set(lib.plans.map((p) => p.id))
  let changed = false
  const plans = lib.plans.map((p) => {
    const s = byId.get(p.id)
    if (s && p.id !== lib.current && s.updated > p.updated) {
      changed = true
      return s
    }
    return p
  })
  for (const s of stored.plans) {
    if (!mine.has(s.id) && !removed.has(s.id)) {
      plans.push(s)
      changed = true
    }
  }
  return changed ? { current: lib.current, plans } : lib
}

/**
 * Save the library. Returns the library that is now in storage (it can have plans from a
 * second tab) and `ok: false` if the browser did not let us save (storage full or blocked).
 */
export function saveLibrary(lib: Library): { lib: Library; ok: boolean } {
  const out = mergeLibraries(lib, readStored())
  try {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(out))
    return { lib: out, ok: true }
  } catch {
    return { lib: out, ok: false }
  }
}

export function currentPlan(lib: Library): Plan {
  return (lib.plans.find((p) => p.id === lib.current) ?? lib.plans[0]).plan
}

/** Put a plan into the library. Returns the same library if that plan is already there, unchanged. */
export function putPlan(lib: Library, id: string, plan: Plan): Library {
  const old = lib.plans.find((p) => p.id === id)
  if (old?.plan === plan) return lib
  const entry = { id, updated: Date.now(), plan }
  return { ...lib, plans: old ? lib.plans.map((p) => (p.id === id ? entry : p)) : [...lib.plans, entry] }
}

export function addPlan(lib: Library, plan: Plan): { lib: Library; id: string } {
  const id = newId()
  return { lib: { current: id, plans: [...lib.plans, { id, updated: Date.now(), plan }] }, id }
}

export function removePlan(lib: Library, id: string): Library {
  removed.add(id)
  const plans = lib.plans.filter((p) => p.id !== id)
  if (plans.length === 0) {
    const nid = newId()
    return { current: nid, plans: [{ id: nid, updated: Date.now(), plan: starterPlan() }] }
  }
  return { current: lib.current === id ? plans[0].id : lib.current, plans }
}
